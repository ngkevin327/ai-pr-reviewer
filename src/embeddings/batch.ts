import { getDb } from '../db/knex';
import { EmbeddingService, CodeSnippet } from './service';

export interface BatchEmbedOptions {
  batchSize?: number;
  pullRequestId?: string;
}

export interface BatchEmbedResult {
  processed: number;
  failed: number;
  skipped: number;
}

export class EmbeddingBatchWriter {
  constructor(
    private readonly db = getDb(),
    private readonly embeddingService = new EmbeddingService()
  ) {}

  async embedSnippetsBatch(
    snippets: CodeSnippet[],
    batchSize = 20
  ): Promise<BatchEmbedResult> {
    let processed = 0;
    let failed = 0;
    let skipped = 0;

    for (let i = 0; i < snippets.length; i += batchSize) {
      const batch = snippets.slice(i, i + batchSize);

      await this.db.transaction(async (trx) => {
        for (const snippet of batch) {
          try {
            if (!snippet.content.trim()) {
              skipped++;
              continue;
            }
            await this.embeddingService.embedSnippet(snippet);
            processed++;
          } catch (err) {
            failed++;
            console.error(
              `Failed to embed snippet ${snippet.filePath}:${snippet.startLine}:`,
              err instanceof Error ? err.message : err
            );
          }
        }
      });
    }

    return { processed, failed, skipped };
  }

  async backfillFromChangedFiles(
    options: BatchEmbedOptions = {}
  ): Promise<BatchEmbedResult> {
    const batchSize = options.batchSize ?? 20;

    let query = this.db('changed_files as cf')
      .join('pull_requests as pr', 'pr.id', 'cf.pull_request_id')
      .select(
        'cf.pull_request_id',
        'cf.file_path',
        'cf.patch',
        'cf.id as file_id'
      )
      .whereNotNull('cf.patch');

    if (options.pullRequestId) {
      query = query.where('cf.pull_request_id', options.pullRequestId);
    }

    const files = await query;
    const snippets: CodeSnippet[] = [];

    for (const file of files) {
      if (!file.patch) continue;
      const extracted = this.embeddingService.extractSnippetsFromPatch(
        file.file_path,
        file.patch,
        file.pull_request_id
      );
      snippets.push(...extracted);
    }

    return this.embedSnippetsBatch(snippets, batchSize);
  }
}
