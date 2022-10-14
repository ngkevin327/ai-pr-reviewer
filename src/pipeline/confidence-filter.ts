import { ReviewFinding } from '../ai/types';

export interface ConfidenceFilterConfig {
  minConfidence: number;
  minSeverity: ReviewFinding['severity'];
}

const SEVERITY_ORDER: Record<ReviewFinding['severity'], number> = {
  info: 0,
  warning: 1,
  critical: 2,
};

export function loadConfidenceFilterConfig(): ConfidenceFilterConfig {
  return {
    minConfidence: parseFloat(process.env.REVIEW_MIN_CONFIDENCE ?? '0.6'),
    minSeverity: (process.env.REVIEW_MIN_SEVERITY ?? 'info') as ReviewFinding['severity'],
  };
}

export function passesConfidenceFilter(
  finding: ReviewFinding,
  config: ConfidenceFilterConfig
): boolean {
  if (finding.confidence < config.minConfidence) return false;
  if (SEVERITY_ORDER[finding.severity] < SEVERITY_ORDER[config.minSeverity]) {
    return false;
  }
  return true;
}

export function filterFindings(
  findings: ReviewFinding[],
  config?: ConfidenceFilterConfig
): ReviewFinding[] {
  const cfg = config ?? loadConfidenceFilterConfig();
  return findings.filter((f) => passesConfidenceFilter(f, cfg));
}

export function filterStats(
  original: ReviewFinding[],
  filtered: ReviewFinding[]
): { removed: number; removalRate: number } {
  const removed = original.length - filtered.length;
  return {
    removed,
    removalRate: original.length > 0 ? removed / original.length : 0,
  };
}
