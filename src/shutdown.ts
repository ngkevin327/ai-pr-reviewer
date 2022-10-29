import { closeDb } from './db/knex';
import { closeRedis } from './cache/redis';
import { closeReviewQueue } from './queue/review-queue';

let shuttingDown = false;

export function isShuttingDown(): boolean {
  return shuttingDown;
}

export async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log(`Received ${signal}, starting graceful shutdown...`);

  try {
    console.log('Draining review queue...');
    await closeReviewQueue();
    console.log('Review queue closed');
  } catch (err) {
    console.error('Error closing review queue:', err);
  }

  try {
    console.log('Closing PostgreSQL pool...');
    await closeDb();
    console.log('PostgreSQL pool closed');
  } catch (err) {
    console.error('Error closing database:', err);
  }

  try {
    console.log('Closing Redis connection...');
    await closeRedis();
    console.log('Redis connection closed');
  } catch (err) {
    console.error('Error closing Redis:', err);
  }

  console.log('Graceful shutdown complete');
  process.exit(0);
}

export function registerShutdownHandlers(): void {
  process.on('SIGTERM', () => {
    gracefulShutdown('SIGTERM').catch((err) => {
      console.error('Shutdown failed:', err);
      process.exit(1);
    });
  });

  process.on('SIGINT', () => {
    gracefulShutdown('SIGINT').catch((err) => {
      console.error('Shutdown failed:', err);
      process.exit(1);
    });
  });
}
