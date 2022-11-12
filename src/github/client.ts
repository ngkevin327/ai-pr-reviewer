import { Octokit } from '@octokit/rest';
import { createAppAuth } from '@octokit/auth-app';
import { ReviewFinding } from '../ai/types';
import { loadGitHubAppConfig } from './auth';

export interface PullRequestReviewPayload {
  owner: string;
  repo: string;
  pullNumber: number;
  commitSha: string;
  findings: ReviewFinding[];
  summary?: string;
}

export class GitHubClient {
  private octokit: Octokit | null = null;

  constructor(private readonly installationId: number) {}

  async authenticate(): Promise<void> {
    const config = loadGitHubAppConfig();
    const auth = createAppAuth({
      appId: config.appId,
      privateKey: config.privateKey,
    });

    const installationAuth = await auth({
      type: 'installation',
      installationId: this.installationId,
    });

    this.octokit = new Octokit({ auth: installationAuth.token });
  }

  private async getOctokit(): Promise<Octokit> {
    if (!this.octokit) {
      await this.authenticate();
    }
    return this.octokit!;
  }

  async submitPullRequestReview(
    payload: PullRequestReviewPayload
  ): Promise<{ reviewId: number; commentCount: number }> {
    const octokit = await this.getOctokit();
    const comments = payload.findings.map((finding) => ({
      path: finding.file,
      line: finding.line,
      side: 'RIGHT' as const,
      body: formatFindingBody(finding),
    }));

    const response = await octokit.pulls.createReview({
      owner: payload.owner,
      repo: payload.repo,
      pull_number: payload.pullNumber,
      commit_id: payload.commitSha,
      event: 'COMMENT',
      body: payload.summary ?? buildSummary(payload.findings),
      comments,
    });

    return {
      reviewId: response.data.id,
      commentCount: comments.length,
    };
  }

  async getPullRequestDiff(
    owner: string,
    repo: string,
    pullNumber: number
  ): Promise<string> {
    const octokit = await this.getOctokit();
    const response = await octokit.pulls.get({
      owner,
      repo,
      pull_number: pullNumber,
      mediaType: { format: 'diff' },
    });
    return response.data as unknown as string;
  }

  async createIssueComment(
    owner: string,
    repo: string,
    issueNumber: number,
    body: string
  ): Promise<void> {
    const octokit = await this.getOctokit();
    await octokit.issues.createComment({
      owner,
      repo,
      issue_number: issueNumber,
      body,
    });
  }
}

function formatFindingBody(finding: ReviewFinding): string {
  const emoji =
    finding.severity === 'critical' ? '🔴' :
    finding.severity === 'warning' ? '🟡' : 'ℹ️';
  let body = `${emoji} **${finding.severity.toUpperCase()}** (${finding.category})\n\n${finding.message}`;
  if (finding.suggestion) {
    body += `\n\n**Suggestion:** ${finding.suggestion}`;
  }
  return body;
}

function buildSummary(findings: ReviewFinding[]): string {
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const warning = findings.filter((f) => f.severity === 'warning').length;
  return `## diff-review Summary\n\nFound ${findings.length} issue(s): ${critical} critical, ${warning} warning.`;
}
