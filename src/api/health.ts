import { Router, Request, Response } from 'express';
import { getDb } from '../db/knex';
import { pingRedis } from '../cache/redis';
import { getQueueStats } from '../queue/review-queue';

export interface HealthStatus {
  status: 'ok' | 'degraded' | 'unhealthy';
  service: string;
  timestamp: string;
  checks: Record<string, { status: string; latencyMs?: number; error?: string }>;
}

async function checkPostgres(): Promise<{ status: string; latencyMs?: number; error?: string }> {
  const start = Date.now();
  try {
    await getDb().raw('SELECT 1');
    return { status: 'up', latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: 'down',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function checkRedis(): Promise<{ status: string; latencyMs?: number; error?: string }> {
  const start = Date.now();
  try {
    const ok = await pingRedis();
    return {
      status: ok ? 'up' : 'down',
      latencyMs: Date.now() - start,
    };
  } catch (err) {
    return {
      status: 'down',
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function checkQueue(): Promise<{ status: string; error?: string }> {
  try {
    const stats = await getQueueStats();
    return {
      status: stats.paused ? 'paused' : 'up',
    };
  } catch (err) {
    return {
      status: 'down',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function aggregateStatus(
  checks: HealthStatus['checks']
): HealthStatus['status'] {
  const statuses = Object.values(checks).map((c) => c.status);
  if (statuses.every((s) => s === 'up')) return 'ok';
  if (statuses.some((s) => s === 'down')) return 'unhealthy';
  return 'degraded';
}

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', async (_req: Request, res: Response) => {
    const checks = {
      postgres: await checkPostgres(),
      redis: await checkRedis(),
    };
    const status = aggregateStatus(checks);

    res.status(status === 'unhealthy' ? 503 : 200).json({
      status,
      service: 'diff-review',
      timestamp: new Date().toISOString(),
      checks,
    } satisfies HealthStatus);
  });

  router.get('/ready', async (_req: Request, res: Response) => {
    const checks = {
      postgres: await checkPostgres(),
      redis: await checkRedis(),
      queue: await checkQueue(),
    };
    const status = aggregateStatus(checks);
    const ready = status !== 'unhealthy';

    res.status(ready ? 200 : 503).json({
      ready,
      status,
      service: 'diff-review',
      timestamp: new Date().toISOString(),
      checks,
    });
  });

  return router;
}
