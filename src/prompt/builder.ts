import { FileDiff, Hunk } from '../diff/types';
import { formatHunkForPrompt, summarizeFileDiff } from '../diff/parser';
import { deduplicateHunks } from './deduplicate';
import {
  buildSystemPrompt,
  buildUserReviewPrompt,
  TemplateVars,
} from './templates';
import { calculateTokenBudget, estimateTokens } from './token-budget';

export interface PromptContext {
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  baseBranch: string;
  headBranch: string;
  historicalContext?: string;
}

export interface BuiltPrompt {
  systemPrompt: string;
  userPrompt: string;
  estimatedTokens: number;
}

function buildFileSection(file: FileDiff): string {
  const dedupedHunks = deduplicateHunks(file.hunks);
  const header = `### File: ${file.path}\n${summarizeFileDiff(file)}\n`;
  const hunks = dedupedHunks
    .map((h: Hunk, idx: number) => {
      return `#### Hunk ${idx + 1}\n\`\`\`diff\n${formatHunkForPrompt(h)}\n\`\`\``;
    })
    .join('\n\n');
  return `${header}\n${hunks}`;
}

export function buildReviewPrompt(
  files: FileDiff[],
  context: PromptContext,
  embeddingContextChars = 0
): BuiltPrompt {
  const budget = calculateTokenBudget(embeddingContextChars);

  const fileSections = files
    .filter((f) => !f.isBinary && f.hunks.length > 0)
    .map(buildFileSection)
    .join('\n\n---\n\n');

  const templateVars: TemplateVars = {
    repoFullName: context.repoFullName,
    prNumber: context.prNumber,
    prTitle: context.prTitle,
    baseBranch: context.baseBranch,
    headBranch: context.headBranch,
    fileSections,
    historicalContext: context.historicalContext,
  };

  const systemPrompt = buildSystemPrompt(templateVars);
  const userPrompt = buildUserReviewPrompt(templateVars);
  const totalText = systemPrompt + userPrompt;

  return {
    systemPrompt,
    userPrompt,
    estimatedTokens: estimateTokens(totalText),
  };
}

export function buildSummaryPrompt(findings: string): BuiltPrompt {
  const userPrompt = `Summarize these code review findings for a PR comment (max 500 words):\n\n${findings}`;
  return {
    systemPrompt: 'You summarize code review findings concisely for developers.',
    userPrompt,
    estimatedTokens: estimateTokens(userPrompt),
  };
}
