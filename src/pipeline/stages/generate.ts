import { parseReviewResponse, ReviewFinding } from '../../ai/types';
import { EnrichResult } from './enrich';
import { reviewFilesInParallel } from '../parallel-review';
import { prioritizeFilesForPrompt } from '../../prompt/file-prioritizer';
import { calculateTokenBudget } from '../../prompt/token-budget';
import { applyStyleFilterToPrompt } from '../../prompt/style-filter';
import { buildReviewPrompt } from '../../prompt/builder';

export interface GenerateResult {
  findings: ReviewFinding[];
  rawContent: string;
  tokensUsed: number;
  summary?: string;
}

export class GenerateStage {
  async execute(enriched: EnrichResult): Promise<GenerateResult> {
    const budget = calculateTokenBudget(enriched.historicalContext.length);
    const { included, truncated } = prioritizeFilesForPrompt(
      enriched.parsedDiff.files,
      budget.maxDiffTokens
    );

    if (truncated) {
      console.info(
        `Diff truncated to fit token budget: ${included.length}/${enriched.parsedDiff.files.length} files`
      );
    }

    const parallelResult = await reviewFilesInParallel(
      included,
      enriched.promptContext
    );

    const basePrompt = buildReviewPrompt(
      included,
      enriched.promptContext,
      enriched.historicalContext.length
    );
    applyStyleFilterToPrompt(included, basePrompt.systemPrompt);

    return {
      findings: parallelResult.findings,
      rawContent: parallelResult.rawContents.join('\n---\n'),
      tokensUsed: parallelResult.tokensUsed,
    };
  }
}
