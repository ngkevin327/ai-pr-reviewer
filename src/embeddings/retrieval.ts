import { getDb } from '../db/knex';
import { EmbeddingService } from './service';
import { SimilarityCache } from './similarity-cache';
import {
  EMBEDDING_CONTEXT_RESERVE,
  estimateTokens,
  truncateToTokenBudget,
} from '../prompt/token-budget';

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
  maxContextTokens?: number;
}

const DEFAULT_TOP_K = 5;
const DEFAULT_MIN_SIMILARITY = 0.75;

export class EmbeddingRetrieval {
  constructor(
    private readonly db = getDb(),
    private readonly embeddingService = new EmbeddingService(),
    private readonly similarityCache = new SimilarityCache()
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

  truncateSnippetsToBudget(
    snippets: SimilarSnippet[],
    maxTokens = EMBEDDING_CONTEXT_RESERVE
  ): SimilarSnippet[] {
    const sorted = [...snippets].sort((a, b) => b.similarity - a.similarity);
    const result: SimilarSnippet[] = [];
    let usedTokens = 0;

    for (const snippet of sorted) {
      const snippetTokens = estimateTokens(snippet.content);
      if (usedTokens + snippetTokens > maxTokens) break;
      result.push(snippet);
      usedTokens += snippetTokens;
    }

    return result;
  }

  formatContextBlock(snippets: SimilarSnippet[]): string {
    if (snippets.length === 0) return '';

    const sections = snippets.map(
      (s, i) =>
        `### Prior snippet ${i + 1} (${s.filePath}, similarity: ${s.similarity.toFixed(2)})\n\`\`\`\n${s.content}\n\`\`\``
    );

    const block = sections.join('\n\n');
    return truncateToTokenBudget(block, EMBEDDING_CONTEXT_RESERVE);
  }

  async retrieveContextForDiff(
    diffContent: string,
    pullRequestId: string,
    options?: RetrievalOptions
  ): Promise<string> {
    const maxTokens = options?.maxContextTokens ?? EMBEDDING_CONTEXT_RESERVE;

    const similar = await this.similarityCache.getOrCompute(
      diffContent,
      () =>
        this.findSimilar(diffContent, {
          ...options,
          excludePullRequestId: pullRequestId,
        })
    );

    const trimmed = this.truncateSnippetsToBudget(similar, maxTokens);
    return this.formatContextBlock(trimmed);
  }
}
