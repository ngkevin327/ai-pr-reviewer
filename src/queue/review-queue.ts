import Bull, { Job, Queue, JobOptions } from 'bull';
import { PullRequestReviewJob } from '../github/types';
import { loadRedisConfig } from '../cache/redis';

export interface ReviewQueueJobData extends PullRequestReviewJob {
  pullRequestDbId?: string;
  reviewDbId?: string;
}

export type ReviewJobProcessor = (job: Job<ReviewQueueJobData>) => Promise<void>;

const QUEUE_NAME = 'review-jobs';

let reviewQueue: Queue<ReviewQueueJobData> | null = null;

function getRedisUrl(): string {
  const config = loadRedisConfig();
  const auth = config.password ? `:${config.password}@` : '';
  return `redis://${auth}${config.host}:${config.port}/${config.db}`;
}

export function getReviewQueue(): Queue<ReviewQueueJobData> {
  if (!reviewQueue) {
    reviewQueue = new Bull<ReviewQueueJobData>(QUEUE_NAME, getRedisUrl(), {
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 100,
        removeOnFail: 50,
        timeout: 300000,
      },
    });

    reviewQueue.on('failed', (job, err) => {
      console.error(`Review job ${job?.id} failed:`, err.message);
    });

    reviewQueue.on('completed', (job) => {
      console.log(`Review job ${job.id} completed for PR #${job.data.prNumber}`);
    });
  }
  return reviewQueue;
}

export async function enqueueReviewJob(
  data: ReviewQueueJobData,
  options?: JobOptions
): Promise<Job<ReviewQueueJobData>> {
  const queue = getReviewQueue();
  const jobId = `${data.repoId}-${data.prNumber}-${data.headSha.slice(0, 8)}`;
  return queue.add(data, { ...options, jobId });
}

export function registerReviewProcessor(
  processor: ReviewJobProcessor,
  concurrency = 2
): void {
  const queue = getReviewQueue();
  queue.process(concurrency, processor);
}

export async function pauseReviewQueue(): Promise<void> {
  await getReviewQueue().pause(true);
}

export async function resumeReviewQueue(): Promise<void> {
  await getReviewQueue().resume(true);
}

export async function getQueueStats(): Promise<{
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
}> {
  const queue = getReviewQueue();
  const [waiting, active, completed, failed, delayed, paused] =
    await Promise.all([
      queue.getWaitingCount(),
      queue.getActiveCount(),
      queue.getCompletedCount(),
      queue.getFailedCount(),
      queue.getDelayedCount(),
      queue.isPaused(),
    ]);
  return { waiting, active, completed, failed, delayed, paused };
}

export async function closeReviewQueue(): Promise<void> {
  if (reviewQueue) {
    await reviewQueue.close();
    reviewQueue = null;
  }
}
