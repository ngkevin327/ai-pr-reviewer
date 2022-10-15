import { EmbeddingRetrieval } from '../../embeddings/retrieval';
import { IngestResult } from './ingest';
import { PromptContext } from '../../prompt/builder';

export interface EnrichResult extends IngestResult {
  historicalContext: string;
  promptContext: PromptContext;
}

export class EnrichStage {
  constructor(private readonly retrieval = new EmbeddingRetrieval()) {}

  async execute(
    ingest: IngestResult,
    jobMeta: { repoFullName: string; prNumber: number; title: string; headSha: string; baseSha: string }
  ): Promise<EnrichResult> {
    const diffSummary = ingest.parsedDiff.files
      .map((f) => `${f.path}: +${f.additions}/-${f.deletions}`)
      .join('\n');

    const historicalContext = await this.retrieval.retrieveContextForDiff(
      diffSummary,
      ingest.pullRequestId
    );

    const promptContext: PromptContext = {
      repoFullName: jobMeta.repoFullName,
      prNumber: jobMeta.prNumber,
      prTitle: jobMeta.title,
      baseBranch: jobMeta.baseSha,
      headBranch: jobMeta.headSha,
      historicalContext: historicalContext || undefined,
    };

    return {
      ...ingest,
      historicalContext,
      promptContext,
    };
  }
}
