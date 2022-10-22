import { Job } from 'bull';
import { ReviewQueueJobData } from '../queue/review-queue';
import { ReviewRepository } from '../db/repositories/review-repository';
import { wrapProcessorWithRateLimitHandling } from '../ai/rate-limit-handler';
import { validatePullRequestForReview } from '../github/pr-validation';
import { IngestStage } from './stages/ingest';
import { EnrichStage } from './stages/enrich';
import { GenerateStage } from './stages/generate';
import { FilterStage } from './stages/filter';
import { PublishStage } from './stages/publish';

export class ReviewPipeline {
  private readonly ingest = new IngestStage();
  private readonly enrich = new EnrichStage();
  private readonly generate = new GenerateStage();
  private readonly filter = new FilterStage();
  private readonly publish = new PublishStage();
  private readonly repo = new ReviewRepository();

  async processJob(job: Job<ReviewQueueJobData>): Promise<void> {
    const data = job.data;

    try {
      const ingested = await this.ingest.execute(job);

      const validation = validatePullRequestForReview(ingested.parsedDiff);
      if (!validation.shouldReview) {
        console.info(
          `PR #${data.prNumber} skipped: ${validation.reason}`
        );
        await this.repo.updateReview(ingested.reviewId, {
          status: 'skipped',
          findings_count: 0,
          completed_at: new Date(),
        });
        return;
      }

      await this.repo.updateReview(ingested.reviewId, {
        status: 'processing',
        started_at: new Date(),
      });

      const enriched = await this.enrich.execute(ingested, {
        repoFullName: data.repoFullName,
        prNumber: data.prNumber,
        title: data.title,
        headSha: data.headSha,
        baseSha: data.baseSha,
      });

      const generated = await this.generate.execute(enriched);
      const filtered = this.filter.execute(generated);
      await this.publish.execute(filtered, ingested.reviewId, data);

      console.log(
        `Review ${ingested.reviewId}: ${filtered.filteredFindings.length} findings posted`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (job.data.reviewDbId) {
        await this.repo.updateReview(job.data.reviewDbId, {
          status: 'failed',
          error_message: message,
          completed_at: new Date(),
        });
      }
      throw err;
    }
  }
}

export function createReviewProcessor(): (
  job: Job<ReviewQueueJobData>
) => Promise<void> {
  const pipeline = new ReviewPipeline();
  return wrapProcessorWithRateLimitHandling((job) => pipeline.processJob(job));
}
