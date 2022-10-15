import { createCompletion } from '../../ai/openai-client';
import { parseReviewResponse, ReviewFinding } from '../../ai/types';
import { buildReviewPrompt } from '../../prompt/builder';
import { EnrichResult } from './enrich';

export interface GenerateResult {
  findings: ReviewFinding[];
  rawContent: string;
  tokensUsed: number;
  summary?: string;
}

export class GenerateStage {
  async execute(enriched: EnrichResult): Promise<GenerateResult> {
    const prompt = buildReviewPrompt(enriched.parsedDiff.files, enriched.promptContext);

    const completion = await createCompletion({
      systemPrompt: prompt.systemPrompt,
      userPrompt: prompt.userPrompt,
    });

    const parsed = parseReviewResponse(completion.content);

    return {
      findings: parsed.findings,
      rawContent: completion.content,
      tokensUsed: completion.totalTokens,
      summary: parsed.summary,
    };
  }
}
