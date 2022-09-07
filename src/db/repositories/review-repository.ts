import { Knex } from 'knex';
import { getDb } from '../knex';

export interface PullRequestRow {
  id: string;
  github_pr_id: number;
  github_repo_id: number;
  repo_full_name: string;
  pr_number: number;
  title: string;
  head_sha: string;
  base_sha: string;
  state: string;
  raw_diff?: string;
}

export interface ReviewRow {
  id: string;
  pull_request_id: string;
  status: string;
  model: string;
  findings_count: number;
  tokens_used: number;
  raw_response?: string;
  error_message?: string;
}

export interface ChangedFileRow {
  id: string;
  pull_request_id: string;
  file_path: string;
  status: string;
  additions: number;
  deletions: number;
  patch?: string;
  language?: string;
}

export class ReviewRepository {
  constructor(private readonly db: Knex = getDb()) {}

  async upsertPullRequest(
    data: Omit<PullRequestRow, 'id'> & { id?: string }
  ): Promise<PullRequestRow> {
    const existing = await this.db<PullRequestRow>('pull_requests')
      .where({
        github_repo_id: data.github_repo_id,
        pr_number: data.pr_number,
      })
      .first();

    if (existing) {
      const [updated] = await this.db<PullRequestRow>('pull_requests')
        .where({ id: existing.id })
        .update({ ...data, updated_at: this.db.fn.now() })
        .returning('*');
      return updated;
    }

    const [created] = await this.db<PullRequestRow>('pull_requests')
      .insert(data)
      .returning('*');
    return created;
  }

  async createReview(
    pullRequestId: string,
    model: string
  ): Promise<ReviewRow> {
    const [review] = await this.db<ReviewRow>('reviews')
      .insert({
        pull_request_id: pullRequestId,
        status: 'pending',
        model,
        findings_count: 0,
        tokens_used: 0,
      })
      .returning('*');
    return review;
  }

  async updateReview(
    id: string,
    patch: Partial<ReviewRow>
  ): Promise<ReviewRow> {
    const [updated] = await this.db<ReviewRow>('reviews')
      .where({ id })
      .update({ ...patch, updated_at: this.db.fn.now() })
      .returning('*');
    return updated;
  }

  async insertChangedFiles(
    pullRequestId: string,
    files: Omit<ChangedFileRow, 'id' | 'pull_request_id'>[]
  ): Promise<ChangedFileRow[]> {
    const rows = files.map((f) => ({
      ...f,
      pull_request_id: pullRequestId,
    }));
    return this.db<ChangedFileRow>('changed_files').insert(rows).returning('*');
  }

  async getPullRequestById(id: string): Promise<PullRequestRow | undefined> {
    return this.db<PullRequestRow>('pull_requests').where({ id }).first();
  }

  async getChangedFiles(pullRequestId: string): Promise<ChangedFileRow[]> {
    return this.db<ChangedFileRow>('changed_files').where({
      pull_request_id: pullRequestId,
    });
  }
}
