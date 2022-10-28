/** Token budget constants for gpt-3.5-turbo (4096 context window). */
export const MODEL_CONTEXT_WINDOW = 4096;
export const COMPLETION_RESERVE = 2048;
export const SYSTEM_PROMPT_RESERVE = 400;
export const EMBEDDING_CONTEXT_RESERVE = 600;
export const SAFETY_MARGIN = 150;

export interface TokenBudget {
  maxDiffTokens: number;
  maxFileTokens: number;
  maxEmbeddingContextTokens: number;
  maxTotalPromptTokens: number;
}

export function calculateTokenBudget(
  embeddingContextLength = 0
): TokenBudget {
  const embeddingTokens = Math.min(
    estimateTokensFromChars(embeddingContextLength),
    EMBEDDING_CONTEXT_RESERVE
  );

  const maxTotalPromptTokens =
    MODEL_CONTEXT_WINDOW - COMPLETION_RESERVE - SAFETY_MARGIN;

  const maxDiffTokens =
    maxTotalPromptTokens -
    SYSTEM_PROMPT_RESERVE -
    embeddingTokens;

  return {
    maxDiffTokens: Math.max(maxDiffTokens, 500),
    maxFileTokens: Math.floor(maxDiffTokens / 3),
    maxEmbeddingContextTokens: EMBEDDING_CONTEXT_RESERVE,
    maxTotalPromptTokens,
  };
}

export function estimateTokensFromChars(charCount: number): number {
  return Math.ceil(charCount / 4);
}

export function estimateTokens(text: string): number {
  return estimateTokensFromChars(text.length);
}

export function fitsWithinBudget(
  text: string,
  budgetTokens: number
): boolean {
  return estimateTokens(text) <= budgetTokens;
}

export function truncateToTokenBudget(
  text: string,
  budgetTokens: number
): string {
  const maxChars = budgetTokens * 4;
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars) + '\n\n[... truncated for token budget]';
}
