import { chunkAllFiles, DiffChunk } from '../diff/chunker';
import { FileDiff } from '../diff/types';
import { buildReviewPrompt, PromptContext } from '../prompt/builder';
import { createCompletion } from '../ai/openai-client';
import { parseReviewResponse, ReviewFinding } from '../ai/types';
import { calculateTokenBudget } from '../prompt/token-budget';

const DEFAULT_CONCURRENCY = 3;

export interface ParallelReviewResult {
  findings: ReviewFinding[];
  rawContents: string[];
  tokensUsed: number;
}

async function reviewChunk(
  chunk: DiffChunk,
  file: FileDiff,
  context: PromptContext
): Promise<{ findings: ReviewFinding[]; raw: string; tokens: number }> {
  const partialFile: FileDiff = { ...file, hunks: chunk.hunks };
  const prompt = buildReviewPrompt([partialFile], context);

  const completion = await createCompletion({
    systemPrompt: prompt.systemPrompt,
    userPrompt: prompt.userPrompt,
  });

  const parsed = parseReviewResponse(completion.content);
  return {
    findings: parsed.findings,
    raw: completion.content,
    tokens: completion.totalTokens,
  };
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;

  async function worker(): Promise<void> {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current]);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, items.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

export async function reviewFilesInParallel(
  files: FileDiff[],
  context: PromptContext,
  concurrency = DEFAULT_CONCURRENCY
): Promise<ParallelReviewResult> {
  const budget = calculateTokenBudget(
    context.historicalContext?.length ?? 0
  );
  const chunks = chunkAllFiles(files, budget.maxFileTokens);

  const fileMap = new Map(files.map((f) => [f.path, f]));
  const tasks = chunks.map((chunk) => ({
    chunk,
    file: fileMap.get(chunk.filePath)!,
  }));

  const chunkResults = await runWithConcurrency(
    tasks,
    concurrency,
    ({ chunk, file }) => reviewChunk(chunk, file, context)
  );

  const findings: ReviewFinding[] = [];
  const rawContents: string[] = [];
  let tokensUsed = 0;

  for (const result of chunkResults) {
    findings.push(...result.findings);
    rawContents.push(result.raw);
    tokensUsed += result.tokens;
  }

  return { findings, rawContents, tokensUsed };
}
