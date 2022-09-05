import express, { Express, Request, Response } from 'express';

export function createApp(): Express {
  const app = express();

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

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
