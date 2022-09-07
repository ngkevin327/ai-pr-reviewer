import { createHash } from 'crypto';

const PREFIX = 'diffreview';

export const CacheKeys = {
  reviewJob: (jobId: string): string => `${PREFIX}:job:${jobId}`,
  reviewJobStatus: (jobId: string): string => `${PREFIX}:job:${jobId}:status`,
  prReviewLock: (repoId: number, prNumber: number): string =>
    `${PREFIX}:lock:pr:${repoId}:${prNumber}`,
  prReviewResult: (repoId: number, prNumber: number, sha: string): string =>
    `${PREFIX}:result:pr:${repoId}:${prNumber}:${sha}`,
  embeddingCache: (contentHash: string): string =>
    `${PREFIX}:embedding:${contentHash}`,
  similarityCache: (contentHash: string): string =>
    `${PREFIX}:similarity:${contentHash}`,
  rateLimitPause: (): string => `${PREFIX}:ratelimit:pause`,
} as const;

export function hashContent(content: string): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 16);
}

export interface ReviewJobMetadata {
  jobId: string;
  pullRequestId: string;
  reviewId: string;
  repoFullName: string;
  prNumber: number;
  enqueuedAt: string;
  attempts: number;
}

export async function setReviewJobMetadata(
  redis: import('ioredis').default,
  jobId: string,
  metadata: ReviewJobMetadata,
  ttlSeconds = 86400
): Promise<void> {
  const key = CacheKeys.reviewJob(jobId);
  await redis.setex(key, ttlSeconds, JSON.stringify(metadata));
}

export async function getReviewJobMetadata(
  redis: import('ioredis').default,
  jobId: string
): Promise<ReviewJobMetadata | null> {
  const raw = await redis.get(CacheKeys.reviewJob(jobId));
  if (!raw) return null;
  return JSON.parse(raw) as ReviewJobMetadata;
}

export async function acquirePrLock(
  redis: import('ioredis').default,
  repoId: number,
  prNumber: number,
  ttlSeconds = 300
): Promise<boolean> {
  const key = CacheKeys.prReviewLock(repoId, prNumber);
  const result = await redis.set(key, '1', 'EX', ttlSeconds, 'NX');
  return result === 'OK';
}

export async function releasePrLock(
  redis: import('ioredis').default,
  repoId: number,
  prNumber: number
): Promise<void> {
  await redis.del(CacheKeys.prReviewLock(repoId, prNumber));
}
