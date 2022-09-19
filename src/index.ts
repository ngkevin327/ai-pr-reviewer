import 'dotenv/config';
import { createApp } from './app';
import { connectRedis } from './cache/redis';
import { registerReviewProcessor } from './queue/review-queue';
import { createReviewProcessor } from './pipeline/review-pipeline';

const PORT = parseInt(process.env.PORT ?? '3000', 10);

async function main(): Promise<void> {
  await connectRedis();
  registerReviewProcessor(createReviewProcessor(), 2);

  const app = createApp();

  app.listen(PORT, () => {
    console.log(`diff-review listening on port ${PORT}`);
  });
}

main().catch((err: unknown) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
