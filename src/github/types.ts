export interface GitHubWebhookPayload {
  action: string;
  number?: number;
  pull_request?: GitHubPullRequest;
  repository?: GitHubRepository;
  installation?: { id: number };
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  state: string;
  head: { sha: string; ref: string };
  base: { sha: string; ref: string };
  diff_url: string;
  changed_files: number;
  additions: number;
  deletions: number;
}

export interface GitHubRepository {
  id: number;
  full_name: string;
  name: string;
  owner: { login: string };
}

export type PullRequestEventAction =
  | 'opened'
  | 'synchronize'
  | 'reopened'
  | 'closed'
  | 'ready_for_review';

export interface PullRequestReviewJob {
  installationId: number;
  repoFullName: string;
  repoId: number;
  prNumber: number;
  prId: number;
  title: string;
  headSha: string;
  baseSha: string;
  action: string;
}
