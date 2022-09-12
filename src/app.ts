import express, { Express, Request, Response } from 'express';
import { createGitHubWebhookRouter } from './github/webhook';
import { PullRequestReviewJob } from './github/types';
import { enqueueReviewJob } from './queue/review-queue';

export function createApp(
  onReviewJob?: (job: PullRequestReviewJob) => Promise<void>
): Express {
  const app = express();

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  const handleReviewJob =
    onReviewJob ??
    (async (job: PullRequestReviewJob) => {
      await enqueueReviewJob(job);
    });

  app.use(
    '/webhooks',
    createGitHubWebhookRouter(handleReviewJob)
  );

  app.get('/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'diff-review',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/', (_req: Request, res: Response) => {
    res.json({
      name: 'diff-review',
      description: 'Automated LLM-powered pull request code reviews',
      version: '0.1.0',
    });
  });

  app.use(
    (
      err: Error,
      _req: Request,
      res: Response,
      _next: express.NextFunction
    ): void => {
      console.error('Unhandled error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  return app;
}
