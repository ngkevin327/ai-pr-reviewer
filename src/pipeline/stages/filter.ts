import { ReviewFinding } from '../../ai/types';
import { filterFindings } from '../confidence-filter';
import { scoreAllFindings } from '../severity';
import { GenerateResult } from './generate';

export interface FilterResult extends GenerateResult {
  filteredFindings: ReviewFinding[];
  removedCount: number;
}

export class FilterStage {
  execute(generated: GenerateResult): FilterResult {
    const scored = scoreAllFindings(generated.findings);
    const filteredFindings = filterFindings(scored);

    return {
      ...generated,
      findings: scored,
      filteredFindings,
      removedCount: scored.length - filteredFindings.length,
    };
  }
}
