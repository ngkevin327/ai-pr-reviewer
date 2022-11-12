import { ReviewRepository } from '../../db/repositories/review-repository';
import { GitHubClient } from '../../github/client';
import { FilterResult } from './filter';
import { ReviewQueueJobData } from '../../queue/review-queue';

export class PublishStage {
  constructor(private readonly repo = new ReviewRepository()) {}

  async execute(
    filtered: FilterResult,
    reviewId: string,
    job: ReviewQueueJobData
  ): Promise<void> {
    await this.repo.updateReview(reviewId, {
      status: 'completed',
      findings_count: filtered.filteredFindings.length,
      tokens_used: filtered.tokensUsed,
      raw_response: filtered.rawContent,
      completed_at: new Date(),
    });

    const [owner, repo] = job.repoFullName.split('/');

    if (job.installationId && filtered.filteredFindings.length > 0) {
      const client = new GitHubClient(job.installationId);
      await client.submitPullRequestReview({
        owner,
        repo,
        pullNumber: job.prNumber,
        commitSha: job.headSha,
        findings: filtered.filteredFindings,
        summary: filtered.summary,
      });
    }
  }
}
