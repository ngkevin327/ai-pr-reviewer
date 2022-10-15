import { Job } from 'bull';
import { ReviewQueueJobData } from '../../queue/review-queue';
import { ReviewRepository } from '../../db/repositories/review-repository';
import { parseUnifiedDiff } from '../../diff/parser';
import { chunkAllFiles } from '../../diff/chunker';

export interface IngestResult {
  pullRequestId: string;
  reviewId: string;
  parsedDiff: ReturnType<typeof parseUnifiedDiff>;
  chunks: ReturnType<typeof chunkAllFiles>;
}

export class IngestStage {
  constructor(private readonly repo = new ReviewRepository()) {}

  async execute(job: Job<ReviewQueueJobData>): Promise<IngestResult> {
    const data = job.data;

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

    const review = await this.repo.createReview(
      pr.id,
      process.env.OPENAI_MODEL ?? 'gpt-3.5-turbo'
    );

    job.data.pullRequestDbId = pr.id;
    job.data.reviewDbId = review.id;

    const rawDiff = pr.raw_diff ?? '';
    const parsedDiff = parseUnifiedDiff(rawDiff);
    const chunks = chunkAllFiles(parsedDiff.files);

    await this.repo.insertChangedFiles(
      pr.id,
      parsedDiff.files.map((f) => ({
        file_path: f.path,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        language: f.language,
      }))
    );

    return {
      pullRequestId: pr.id,
      reviewId: review.id,
      parsedDiff,
      chunks,
    };
  }
}
