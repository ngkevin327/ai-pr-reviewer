import { FileDiff, Hunk } from '../diff/types';
import { formatHunkForPrompt, summarizeFileDiff } from '../diff/parser';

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

const SYSTEM_PROMPT = `You are an expert code reviewer. Analyze the provided diff and return actionable feedback.
Focus on bugs, security issues, performance problems, and maintainability concerns.
Ignore style-only nitpicks unless they indicate a real problem.
Respond with a JSON block containing findings array with fields: file, line, severity, category, message, suggestion, confidence.`;

function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

function buildFileSection(file: FileDiff): string {
  const header = `### File: ${file.path}\n${summarizeFileDiff(file)}\n`;
  const hunks = file.hunks
    .map((h: Hunk, idx: number) => {
      return `#### Hunk ${idx + 1}\n\`\`\`diff\n${formatHunkForPrompt(h)}\n\`\`\``;
    })
    .join('\n\n');
  return `${header}\n${hunks}`;
}

export function buildReviewPrompt(
  files: FileDiff[],
  context: PromptContext
): BuiltPrompt {
  const contextBlock = [
    `Repository: ${context.repoFullName}`,
    `Pull Request #${context.prNumber}: ${context.prTitle}`,
    `Branches: ${context.baseBranch} → ${context.headBranch}`,
  ].join('\n');

  const fileSections = files
    .filter((f) => !f.isBinary && f.hunks.length > 0)
    .map(buildFileSection)
    .join('\n\n---\n\n');

  let userPrompt = `# Pull Request Review\n\n${contextBlock}\n\n## Changed Files\n\n${fileSections}`;

  if (context.historicalContext) {
    userPrompt += `\n\n## Historical Context\n\n${context.historicalContext}`;
  }

  userPrompt += `\n\n## Instructions\nReview each changed file. Return findings as JSON.`;

  const totalText = SYSTEM_PROMPT + userPrompt;

  return {
    systemPrompt: SYSTEM_PROMPT,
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
