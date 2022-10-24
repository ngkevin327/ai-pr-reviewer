import { getDb } from '../db/knex';
import { EmbeddingService } from './service';

export interface SimilarSnippet {
  id: string;
  filePath: string;
  content: string;
  similarity: number;
  pullRequestId: string;
}

export interface RetrievalOptions {
  topK?: number;
  minSimilarity?: number;
  excludePullRequestId?: string;
}

const DEFAULT_TOP_K = 5;
const DEFAULT_MIN_SIMILARITY = 0.75;

export class EmbeddingRetrieval {
  constructor(
    private readonly db = getDb(),
    private readonly embeddingService = new EmbeddingService()
  ) {}

  async findSimilar(
    queryText: string,
    options: RetrievalOptions = {}
  ): Promise<SimilarSnippet[]> {
    const topK = options.topK ?? DEFAULT_TOP_K;
    const minSimilarity = options.minSimilarity ?? DEFAULT_MIN_SIMILARITY;

    const queryEmbedding = await this.embeddingService.generateEmbedding(queryText);
    const vectorStr = `[${queryEmbedding.join(',')}]`;

    let query = this.db('snippet_embeddings as se')
      .join('code_snippets as cs', 'cs.id', 'se.snippet_id')
      .select(
        'cs.id',
        'cs.file_path',
        'cs.content',
        'cs.pull_request_id',
        this.db.raw('1 - (se.embedding <=> ?::vector) as similarity', [vectorStr])
      )
      .whereRaw('1 - (se.embedding <=> ?::vector) >= ?', [vectorStr, minSimilarity])
      .orderByRaw('se.embedding <=> ?::vector', [vectorStr])
      .limit(topK);

    if (options.excludePullRequestId) {
      query = query.whereNot('cs.pull_request_id', options.excludePullRequestId);
    }

    const rows = await query;

    return rows.map((row: Record<string, unknown>) => ({
      id: row.id as string,
      filePath: row.file_path as string,
      content: row.content as string,
      similarity: parseFloat(String(row.similarity)),
      pullRequestId: row.pull_request_id as string,
    }));
  }

  formatContextBlock(snippets: SimilarSnippet[]): string {
    if (snippets.length === 0) return '';

    const sections = snippets.map(
      (s, i) =>
        `### Prior snippet ${i + 1} (${s.filePath}, similarity: ${s.similarity.toFixed(2)})\n\`\`\`\n${s.content}\n\`\`\``
    );

    return sections.join('\n\n');
  }

  async retrieveContextForDiff(
    diffContent: string,
    pullRequestId: string,
    options?: RetrievalOptions
  ): Promise<string> {
    const similar = await this.findSimilar(diffContent, {
      ...options,
      excludePullRequestId: pullRequestId,
    });
    return this.formatContextBlock(similar);
  }
}
