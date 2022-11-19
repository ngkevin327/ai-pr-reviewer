import { Job } from 'bull';
import { ReviewQueueJobData } from '../queue/review-queue';
import { ReviewRepository } from '../db/repositories/review-repository';
import { wrapProcessorWithRateLimitHandling } from '../ai/rate-limit-handler';
import { validatePullRequestForReview } from '../github/pr-validation';
import { logReviewMetrics } from '../observability/logger';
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
    const startTime = Date.now();

    try {
      const ingested = await this.ingest.execute(job);

      const validation = validatePullRequestForReview(ingested.parsedDiff);
      if (!validation.shouldReview) {
        await this.repo.updateReview(ingested.reviewId, {
          status: 'skipped',
          findings_count: 0,
          completed_at: new Date(),
        });
        logReviewMetrics({
          event: 'review_skipped',
          reviewId: ingested.reviewId,
          pullRequestId: ingested.pullRequestId,
          repoFullName: data.repoFullName,
          prNumber: data.prNumber,
          durationMs: Date.now() - startTime,
          status: 'skipped',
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

      const filterRate =
        generated.findings.length > 0
          ? filtered.removedCount / generated.findings.length
          : 0;

      logReviewMetrics({
        event: 'review_completed',
        reviewId: ingested.reviewId,
        pullRequestId: ingested.pullRequestId,
        repoFullName: data.repoFullName,
        prNumber: data.prNumber,
        durationMs: Date.now() - startTime,
        tokensUsed: filtered.tokensUsed,
        findingsCount: filtered.filteredFindings.length,
        filteredCount: filtered.removedCount,
        filterRate,
        status: 'completed',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (job.data.reviewDbId) {
        await this.repo.updateReview(job.data.reviewDbId, {
          status: 'failed',
          error_message: message,
          completed_at: new Date(),
        });
      }
      logReviewMetrics({
        event: 'review_failed',
        reviewId: job.data.reviewDbId ?? 'unknown',
        pullRequestId: job.data.pullRequestDbId ?? 'unknown',
        repoFullName: data.repoFullName,
        prNumber: data.prNumber,
        durationMs: Date.now() - startTime,
        status: 'failed',
        error: message,
      });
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
