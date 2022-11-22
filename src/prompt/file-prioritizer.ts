import { FileDiff } from '../diff/types';
import { estimateTokens } from './token-budget';

const PRIORITY_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'py', 'go', 'rs', 'java', 'rb',
]);

const LOW_PRIORITY_PATTERNS = [
  /^docs\//,
  /\.md$/,
  /\.txt$/,
  /__tests__\//,
  /\.test\./,
  /\.spec\./,
];

export interface PrioritizedFiles {
  included: FileDiff[];
  excluded: FileDiff[];
  truncated: boolean;
}

function scoreFile(file: FileDiff): number {
  let score = file.additions + file.deletions;

  const ext = file.path.split('.').pop()?.toLowerCase() ?? '';
  if (PRIORITY_EXTENSIONS.has(ext)) score += 50;

  if (LOW_PRIORITY_PATTERNS.some((p) => p.test(file.path))) {
    score -= 30;
  }

  if (file.path.includes('migration') || file.path.includes('schema')) {
    score += 20;
  }

  return score;
}

export function prioritizeFilesForPrompt(
  files: FileDiff[],
  maxTokens: number
): PrioritizedFiles {
  const sorted = [...files].sort((a, b) => scoreFile(b) - scoreFile(a));
  const included: FileDiff[] = [];
  const excluded: FileDiff[] = [];
  let usedTokens = 0;
  let truncated = false;

  for (const file of sorted) {
    const fileTokens = estimateTokens(
      file.hunks.map((h) => h.lines.map((l) => l.content).join('\n')).join('\n')
    );

    if (usedTokens + fileTokens <= maxTokens) {
      included.push(file);
      usedTokens += fileTokens;
    } else {
      excluded.push(file);
      truncated = true;
    }
  }

  return { included, excluded, truncated };
}
