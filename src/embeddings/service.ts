import { createEmbedding } from '../ai/openai-client';
import { getDb } from '../db/knex';

export interface CodeSnippet {
  id?: string;
  pullRequestId: string;
  filePath: string;
  content: string;
  startLine: number;
  endLine: number;
}

export interface StoredEmbedding {
  id: string;
  snippet_id: string;
  embedding: number[];
  model: string;
  content_hash: string;
}

const EMBEDDING_MODEL = 'text-embedding-ada-002';
const EMBEDDING_DIMENSION = 1536;

function normalizeVector(vec: number[]): number[] {
  const magnitude = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (magnitude === 0) return vec;
  return vec.map((v) => v / magnitude);
}

function hashContent(content: string): string {
  const crypto = require('crypto') as typeof import('crypto');
  return crypto.createHash('sha256').update(content).digest('hex');
}

export class EmbeddingService {
  private readonly db = getDb();

  async generateEmbedding(text: string): Promise<number[]> {
    const [embedding] = await createEmbedding(text, EMBEDDING_MODEL);
    return normalizeVector(embedding);
  }

  async embedSnippet(snippet: CodeSnippet): Promise<StoredEmbedding> {
    const contentHash = hashContent(snippet.content);
    const embedding = await this.generateEmbedding(snippet.content);

    const [stored] = await this.db('code_snippets')
      .insert({
        pull_request_id: snippet.pullRequestId,
        file_path: snippet.filePath,
        content: snippet.content,
        start_line: snippet.startLine,
        end_line: snippet.endLine,
        content_hash: contentHash,
      })
      .returning('id');

    const [record] = await this.db('snippet_embeddings')
      .insert({
        snippet_id: stored.id,
        embedding: JSON.stringify(embedding),
        model: EMBEDDING_MODEL,
        dimension: EMBEDDING_DIMENSION,
        content_hash: contentHash,
      })
      .returning('*');

    return {
      id: record.id,
      snippet_id: record.snippet_id,
      embedding,
      model: record.model,
      content_hash: contentHash,
    };
  }

  async embedFileSnippets(
    pullRequestId: string,
    filePath: string,
    hunks: { content: string; startLine: number; endLine: number }[]
  ): Promise<StoredEmbedding[]> {
    const results: StoredEmbedding[] = [];
    for (const hunk of hunks) {
      const stored = await this.embedSnippet({
        pullRequestId,
        filePath,
        content: hunk.content,
        startLine: hunk.startLine,
        endLine: hunk.endLine,
      });
      results.push(stored);
    }
    return results;
  }

  extractSnippetsFromPatch(
    filePath: string,
    patch: string,
    pullRequestId: string
  ): CodeSnippet[] {
    const lines = patch.split('\n');
    const snippets: CodeSnippet[] = [];
    let chunk: string[] = [];
    let startLine = 1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('+') && !line.startsWith('+++')) {
        chunk.push(line.slice(1));
      } else if (chunk.length > 0) {
        snippets.push({
          pullRequestId,
          filePath,
          content: chunk.join('\n'),
          startLine,
          endLine: startLine + chunk.length,
        });
        chunk = [];
        startLine = i + 1;
      }
    }

    if (chunk.length > 0) {
      snippets.push({
        pullRequestId,
        filePath,
        content: chunk.join('\n'),
        startLine,
        endLine: startLine + chunk.length,
      });
    }

    return snippets;
  }
}
