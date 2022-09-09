export interface ReviewFinding {
  file: string;
  line: number;
  endLine?: number;
  severity: 'info' | 'warning' | 'critical';
  category: string;
  message: string;
  suggestion?: string;
  confidence: number;
}

export interface ParsedReviewResponse {
  findings: ReviewFinding[];
  summary?: string;
  rawContent: string;
}

export function parseReviewResponse(content: string): ParsedReviewResponse {
  try {
    const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[1]) as {
        findings?: ReviewFinding[];
        summary?: string;
      };
      return {
        findings: parsed.findings ?? [],
        summary: parsed.summary,
        rawContent: content,
      };
    }
  } catch {
    // fall through to heuristic parser
  }

  const findings: ReviewFinding[] = [];
  const lines = content.split('\n');
  let currentFile = '';

  for (const line of lines) {
    const fileMatch = line.match(/^##\s+(.+)$/);
    if (fileMatch) {
      currentFile = fileMatch[1].trim();
      continue;
    }
    const issueMatch = line.match(/^-\s+\[(\w+)\]\s+Line\s+(\d+):\s+(.+)$/i);
    if (issueMatch && currentFile) {
      findings.push({
        file: currentFile,
        line: parseInt(issueMatch[2], 10),
        severity: mapSeverity(issueMatch[1]),
        category: 'general',
        message: issueMatch[3],
        confidence: 0.7,
      });
    }
  }

  return { findings, rawContent: content };
}

function mapSeverity(label: string): ReviewFinding['severity'] {
  const lower = label.toLowerCase();
  if (lower === 'critical' || lower === 'error') return 'critical';
  if (lower === 'warning' || lower === 'warn') return 'warning';
  return 'info';
}
