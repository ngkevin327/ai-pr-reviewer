import 'dotenv/config';
import { connectRedis, closeRedis } from '../src/cache/redis';
import { EmbeddingBatchWriter } from '../src/embeddings/batch';
import { closeDb } from '../src/db/knex';

async function main(): Promise<void> {
  const pullRequestId = process.argv[2];
  const batchSize = parseInt(process.argv[3] ?? '20', 10);

  await connectRedis();

  const writer = new EmbeddingBatchWriter();
  console.log('Starting embedding backfill...');

  const result = await writer.backfillFromChangedFiles({
    pullRequestId,
    batchSize,
  });

  console.log(
    `Backfill complete: ${result.processed} processed, ${result.failed} failed, ${result.skipped} skipped`
  );

  await closeRedis();
  await closeDb();
}

main().catch((err) => {
  console.error('Backfill failed:', err);
  process.exit(1);
});
