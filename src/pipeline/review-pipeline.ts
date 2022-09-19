import { Job } from 'bull';
import { ReviewQueueJobData } from '../queue/review-queue';
import { ReviewRepository } from '../db/repositories/review-repository';
import { parseUnifiedDiff } from '../diff/parser';
import { buildReviewPrompt } from '../prompt/builder';
import { createCompletion } from '../ai/openai-client';
import { parseReviewResponse } from '../ai/types';
import { loadOpenAIConfig } from '../ai/openai-client';

export class ReviewPipeline {
  constructor(
    private readonly repo = new ReviewRepository()
  ) {}

  async processJob(job: Job<ReviewQueueJobData>): Promise<void> {
    const data = job.data;
    const config = loadOpenAIConfig();

    const pr = await this.repo.upsertPullRequest({
      github_pr_id: data.prId,
      github_repo_id: data.repoId,
      repo_full_name: data.repoFullName,
      pr_number: data.prNumber,
      title: data.title,
      head_sha: data.headSha,
      base_sha: data.baseSha,
      state: 'open',
    });

    const review = await this.repo.createReview(pr.id, config.defaultModel);
    job.data.pullRequestDbId = pr.id;
    job.data.reviewDbId = review.id;

    await this.repo.updateReview(review.id, {
      status: 'processing',
      started_at: new Date(),
    });

    try {
      const rawDiff = pr.raw_diff ?? '';
      const parsed = parseUnifiedDiff(rawDiff);

      await this.repo.insertChangedFiles(
        pr.id,
        parsed.files.map((f) => ({
          file_path: f.path,
          status: f.status,
          additions: f.additions,
          deletions: f.deletions,
          language: f.language,
        }))
      );

      const prompt = buildReviewPrompt(parsed.files, {
        repoFullName: data.repoFullName,
        prNumber: data.prNumber,
        prTitle: data.title,
        baseBranch: data.baseSha,
        headBranch: data.headSha,
      });

      const completion = await createCompletion({
        systemPrompt: prompt.systemPrompt,
        userPrompt: prompt.userPrompt,
        model: config.defaultModel,
      });

      const parsedResponse = parseReviewResponse(completion.content);

      await this.repo.updateReview(review.id, {
        status: 'completed',
        findings_count: parsedResponse.findings.length,
        tokens_used: completion.totalTokens,
        raw_response: completion.content,
        completed_at: new Date(),
      });

      console.log(
        `Review ${review.id} completed: ${parsedResponse.findings.length} findings`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.repo.updateReview(review.id, {
        status: 'failed',
        error_message: message,
        completed_at: new Date(),
      });
      throw err;
    }
  }
}

export function createReviewProcessor(): (
  job: Job<ReviewQueueJobData>
) => Promise<void> {
  const pipeline = new ReviewPipeline();
  return (job) => pipeline.processJob(job);
}
