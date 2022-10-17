import { ReviewFinding } from '../ai/types';

const CRITICAL_KEYWORDS = [
  'security', 'vulnerability', 'injection', 'xss', 'sqli',
  'secret', 'password', 'credential', 'auth bypass', 'rce',
  'memory leak', 'race condition', 'deadlock',
];

const WARNING_KEYWORDS = [
  'bug', 'error', 'null', 'undefined', 'exception',
  'performance', 'n+1', 'deprecated', 'unsafe',
  'missing validation', 'unhandled',
];

const CATEGORY_SEVERITY: Record<string, ReviewFinding['severity']> = {
  security: 'critical',
  performance: 'warning',
  correctness: 'warning',
  maintainability: 'info',
  style: 'info',
  documentation: 'info',
};

export function scoreSeverity(finding: ReviewFinding): ReviewFinding {
  const text = `${finding.message} ${finding.category} ${finding.suggestion ?? ''}`.toLowerCase();

  if (CATEGORY_SEVERITY[finding.category]) {
    return { ...finding, severity: CATEGORY_SEVERITY[finding.category] };
  }

  if (CRITICAL_KEYWORDS.some((kw) => text.includes(kw))) {
    return { ...finding, severity: 'critical' };
  }

  if (WARNING_KEYWORDS.some((kw) => text.includes(kw))) {
    return { ...finding, severity: 'warning' };
  }

  if (finding.confidence >= 0.85 && finding.severity === 'info') {
    return { ...finding, severity: 'warning' };
  }

  return finding;
}

export function scoreAllFindings(findings: ReviewFinding[]): ReviewFinding[] {
  return findings.map(scoreSeverity);
}

export function groupBySeverity(
  findings: ReviewFinding[]
): Record<ReviewFinding['severity'], ReviewFinding[]> {
  return {
    critical: findings.filter((f) => f.severity === 'critical'),
    warning: findings.filter((f) => f.severity === 'warning'),
    info: findings.filter((f) => f.severity === 'info'),
  };
}
