export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface ReviewMetricsEvent {
  event: 'review_completed' | 'review_failed' | 'review_skipped';
  reviewId: string;
  pullRequestId: string;
  repoFullName: string;
  prNumber: number;
  durationMs: number;
  tokensUsed?: number;
  findingsCount?: number;
  filteredCount?: number;
  filterRate?: number;
  status: string;
  error?: string;
}

export function logReviewMetrics(metrics: ReviewMetricsEvent): void {
  const entry = {
    timestamp: new Date().toISOString(),
    level: metrics.event === 'review_failed' ? 'error' : 'info',
    service: 'diff-review',
    ...metrics,
  };
  console.log(JSON.stringify(entry));
}

export function logStructured(
  level: LogLevel,
  message: string,
  fields: Record<string, unknown> = {}
): void {
  console.log(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      service: 'diff-review',
      ...fields,
    })
  );
}
