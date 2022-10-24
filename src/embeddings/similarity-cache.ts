import { getRedis } from '../cache/redis';
import { CacheKeys, hashContent } from '../cache/keys';
import { SimilarSnippet } from './retrieval';

const DEFAULT_TTL_SECONDS = 3600;

export class SimilarityCache {
  private readonly redis = getRedis();

  async get(contentHash: string): Promise<SimilarSnippet[] | null> {
    const raw = await this.redis.get(CacheKeys.similarityCache(contentHash));
    if (!raw) return null;
    return JSON.parse(raw) as SimilarSnippet[];
  }

  async set(
    content: string,
    snippets: SimilarSnippet[],
    ttlSeconds = DEFAULT_TTL_SECONDS
  ): Promise<void> {
    const hash = hashContent(content);
    await this.redis.setex(
      CacheKeys.similarityCache(hash),
      ttlSeconds,
      JSON.stringify(snippets)
    );
  }

  async getOrCompute(
    content: string,
    compute: () => Promise<SimilarSnippet[]>,
    ttlSeconds = DEFAULT_TTL_SECONDS
  ): Promise<SimilarSnippet[]> {
    const hash = hashContent(content);
    const cached = await this.get(hash);
    if (cached) return cached;

    const result = await compute();
    await this.set(content, result, ttlSeconds);
    return result;
  }

  async invalidate(content: string): Promise<void> {
    const hash = hashContent(content);
    await this.redis.del(CacheKeys.similarityCache(hash));
  }
}
