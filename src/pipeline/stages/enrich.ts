import { EmbeddingRetrieval } from '../../embeddings/retrieval';
import { IngestResult } from './ingest';
import { PromptContext } from '../../prompt/builder';
import { logStructured } from '../../observability/logger';

export interface EnrichResult extends IngestResult {
  historicalContext: string;
  promptContext: PromptContext;
  embeddingDegraded: boolean;
}

const warnedPullRequests = new Set<string>();

export class EnrichStage {
  constructor(private readonly retrieval = new EmbeddingRetrieval()) {}

  async execute(
    ingest: IngestResult,
    jobMeta: { repoFullName: string; prNumber: number; title: string; headSha: string; baseSha: string }
  ): Promise<EnrichResult> {
    const diffSummary = ingest.parsedDiff.files
      .map((f) => `${f.path}: +${f.additions}/-${f.deletions}`)
      .join('\n');

    let historicalContext = '';
    let embeddingDegraded = false;

    try {
      historicalContext = await this.retrieval.retrieveContextForDiff(
        diffSummary,
        ingest.pullRequestId
      );
    } catch (err) {
      embeddingDegraded = true;
      if (!warnedPullRequests.has(ingest.pullRequestId)) {
        logStructured('warn', 'Embedding service unavailable, using diff-only prompts', {
          pullRequestId: ingest.pullRequestId,
          error: err instanceof Error ? err.message : String(err),
        });
        warnedPullRequests.add(ingest.pullRequestId);
      }
    }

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
      embeddingDegraded,
    };
  }
}
