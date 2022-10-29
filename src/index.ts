import 'dotenv/config';
import { getConfig } from './config';
import { createApp } from './app';
import { connectRedis } from './cache/redis';
import { registerReviewProcessor } from './queue/review-queue';
import { createReviewProcessor } from './pipeline/review-pipeline';
import { registerShutdownHandlers } from './shutdown';

async function main(): Promise<void> {
  const config = getConfig();
  registerShutdownHandlers();
  await connectRedis();
  registerReviewProcessor(createReviewProcessor(), 2);

  const app = createApp();

  app.listen(config.port, () => {
    console.log(`diff-review listening on port ${config.port}`);
  });
}

main().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
