import { FileDiff, Hunk } from './types';

import { calculateTokenBudget } from '../prompt/token-budget';

const DEFAULT_MAX_TOKENS_PER_CHUNK = calculateTokenBudget().maxFileTokens;
const CHARS_PER_TOKEN = 4;

export interface DiffChunk {
  filePath: string;
  chunkIndex: number;
  totalChunks: number;
  hunks: Hunk[];
  estimatedTokens: number;
}

function estimateHunkTokens(hunk: Hunk): number {
  const text = hunk.lines.map((l) => l.content).join('\n');
  return Math.ceil(text.length / CHARS_PER_TOKEN);
}

function estimateFileTokens(file: FileDiff): number {
  return file.hunks.reduce((sum, h) => sum + estimateHunkTokens(h), 0);
}

export function chunkFileDiff(
  file: FileDiff,
  maxTokensPerChunk = DEFAULT_MAX_TOKENS_PER_CHUNK
): DiffChunk[] {
  if (estimateFileTokens(file) <= maxTokensPerChunk) {
    return [
      {
        filePath: file.path,
        chunkIndex: 0,
        totalChunks: 1,
        hunks: file.hunks,
        estimatedTokens: estimateFileTokens(file),
      },
    ];
  }

  const chunks: DiffChunk[] = [];
  let currentHunks: Hunk[] = [];
  let currentTokens = 0;

  for (const hunk of file.hunks) {
    const hunkTokens = estimateHunkTokens(hunk);

    if (currentTokens + hunkTokens > maxTokensPerChunk && currentHunks.length > 0) {
      chunks.push({
        filePath: file.path,
        chunkIndex: chunks.length,
        totalChunks: 0,
        hunks: currentHunks,
        estimatedTokens: currentTokens,
      });
      currentHunks = [];
      currentTokens = 0;
    }

    currentHunks.push(hunk);
    currentTokens += hunkTokens;
  }

  if (currentHunks.length > 0) {
    chunks.push({
      filePath: file.path,
      chunkIndex: chunks.length,
      totalChunks: 0,
      hunks: currentHunks,
      estimatedTokens: currentTokens,
    });
  }

  const total = chunks.length;
  return chunks.map((c) => ({ ...c, totalChunks: total }));
}

export function chunkAllFiles(
  files: FileDiff[],
  maxTokensPerChunk = DEFAULT_MAX_TOKENS_PER_CHUNK
): DiffChunk[] {
  return files.flatMap((file) => chunkFileDiff(file, maxTokensPerChunk));
}
