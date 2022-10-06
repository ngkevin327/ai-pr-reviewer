import { RateLimitError } from './openai-client';
import { pauseReviewQueue, resumeReviewQueue } from '../queue/review-queue';
import { getRedis } from '../cache/redis';
import { CacheKeys } from '../cache/keys';

const DEFAULT_COOLDOWN_MS = 60000;

export async function handleRateLimitError(err: RateLimitError): Promise<void> {
  const redis = getRedis();
  const cooldownMs = err.retryAfterMs ?? DEFAULT_COOLDOWN_MS;
  const resumeAt = Date.now() + cooldownMs;

  console.warn(
    `OpenAI rate limit hit. Pausing queue for ${cooldownMs}ms`
  );

  await redis.set(
    CacheKeys.rateLimitPause(),
    String(resumeAt),
    'PX',
    cooldownMs
  );

  await pauseReviewQueue();

  setTimeout(async () => {
    try {
      await redis.del(CacheKeys.rateLimitPause());
      await resumeReviewQueue();
      console.log('Review queue resumed after rate limit cooldown');
    } catch (resumeErr) {
      console.error('Failed to resume queue:', resumeErr);
    }
  }, cooldownMs);
}

export async function isQueuePausedForRateLimit(): Promise<boolean> {
  const redis = getRedis();
  const resumeAt = await redis.get(CacheKeys.rateLimitPause());
  if (!resumeAt) return false;
  return Date.now() < parseInt(resumeAt, 10);
}

export function wrapProcessorWithRateLimitHandling<T>(
  processor: (job: T) => Promise<void>
): (job: T) => Promise<void> {
  return async (job: T) => {
    if (await isQueuePausedForRateLimit()) {
      throw new Error('Queue paused due to rate limiting');
    }
    try {
      await processor(job);
    } catch (err) {
      if (err instanceof RateLimitError) {
        await handleRateLimitError(err);
      }
      throw err;
    }
  };
}
