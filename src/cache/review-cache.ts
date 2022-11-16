import { getRedis } from './redis';
import { CacheKeys, ReviewJobMetadata, setReviewJobMetadata, getReviewJobMetadata } from './keys';

export class ReviewCache {
  private readonly redis = getRedis();

  async storeJobMetadata(
    jobId: string,
    metadata: ReviewJobMetadata
  ): Promise<void> {
    await setReviewJobMetadata(this.redis, jobId, metadata);
  }

  async getJobMetadata(jobId: string): Promise<ReviewJobMetadata | null> {
    return getReviewJobMetadata(this.redis, jobId);
  }

  async setJobStatus(
    jobId: string,
    status: string,
    ttlSeconds = 3600
  ): Promise<void> {
    await this.redis.setex(
      CacheKeys.reviewJobStatus(jobId),
      ttlSeconds,
      status
    );
  }

  async getJobStatus(jobId: string): Promise<string | null> {
    return this.redis.get(CacheKeys.reviewJobStatus(jobId));
  }

  async cacheReviewResult(
    repoId: number,
    prNumber: number,
    sha: string,
    result: unknown,
    ttlSeconds = 86400
  ): Promise<void> {
    const key = CacheKeys.prReviewResult(repoId, prNumber, sha);
    await this.redis.setex(key, ttlSeconds, JSON.stringify(result));
  }

  async getCachedReviewResult(
    repoId: number,
    prNumber: number,
    sha: string
  ): Promise<unknown | null> {
    const key = CacheKeys.prReviewResult(repoId, prNumber, sha);
    const raw = await this.redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  }

  async invalidatePrReviewCache(
    repoId: number,
    prNumber: number
  ): Promise<void> {
    const pattern = `diffreview:result:pr:${repoId}:${prNumber}:*`;
    const stream = this.redis.scanStream({ match: pattern, count: 100 });
    const pipeline = this.redis.pipeline();

    for await (const keys of stream) {
      if (keys.length > 0) {
        pipeline.del(...keys);
      }
    }

    await pipeline.exec();
  }
}
