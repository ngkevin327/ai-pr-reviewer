import { request } from 'undici';
import { getInstallationToken } from './auth';
import { ReviewFinding } from '../ai/types';

export interface ReviewCommentInput {
  path: string;
  line: number;
  side: 'LEFT' | 'RIGHT';
  body: string;
}

export interface SubmitReviewOptions {
  installationId: number;
  owner: string;
  repo: string;
  pullNumber: number;
  commitSha: string;
  findings: ReviewFinding[];
  summary?: string;
}

function findingToComment(finding: ReviewFinding): ReviewCommentInput {
  const severityEmoji =
    finding.severity === 'critical' ? '🔴' :
    finding.severity === 'warning' ? '🟡' : 'ℹ️';

  let body = `${severityEmoji} **${finding.severity.toUpperCase()}** (${finding.category})\n\n${finding.message}`;
  if (finding.suggestion) {
    body += `\n\n**Suggestion:** ${finding.suggestion}`;
  }
  body += `\n\n*Confidence: ${(finding.confidence * 100).toFixed(0)}%*`;

  return {
    path: finding.file,
    line: finding.line,
    side: 'RIGHT',
    body,
  };
}

export async function submitPullRequestReview(
  options: SubmitReviewOptions
): Promise<{ reviewId: number; commentCount: number }> {
  const token = await getInstallationToken(options.installationId);
  const comments = options.findings.map(findingToComment);

  const event = comments.length > 0 ? 'COMMENT' : 'COMMENT';
  const body = {
    commit_id: options.commitSha,
    body: options.summary ?? generateSummary(options.findings),
    event,
    comments: comments.map((c) => ({
      path: c.path,
      line: c.line,
      side: c.side,
      body: c.body,
    })),
  };

  const url = `https://api.github.com/repos/${options.owner}/${options.repo}/pulls/${options.pullNumber}/reviews`;

  const response = await request(url, {
    method: 'POST',
    headers: {
      Authorization: `token ${token}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'diff-review-app',
    },
    body: JSON.stringify(body),
  });

  if (response.statusCode !== 200) {
    const text = await response.body.text();
    throw new Error(`Failed to submit PR review: ${response.statusCode} ${text}`);
  }

  const result = (await response.body.json()) as { id: number };
  return { reviewId: result.id, commentCount: comments.length };
}

function generateSummary(findings: ReviewFinding[]): string {
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const warning = findings.filter((f) => f.severity === 'warning').length;
  const info = findings.filter((f) => f.severity === 'info').length;

  return `## diff-review Summary\n\n` +
    `Found ${findings.length} issue(s): ${critical} critical, ${warning} warning, ${info} info.\n\n` +
    `_Automated review powered by diff-review_`;
}

export function mapFindingsToComments(
  findings: ReviewFinding[],
  minConfidence = 0.5
): ReviewCommentInput[] {
  return findings
    .filter((f) => f.confidence >= minConfidence)
    .map(findingToComment);
}
