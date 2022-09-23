export const TEMPLATE_VERSION = '1.1.0';

export interface TemplateVars {
  repoFullName: string;
  prNumber: number;
  prTitle: string;
  baseBranch: string;
  headBranch: string;
  fileSections: string;
  historicalContext?: string;
  severityThreshold?: string;
}

export const PromptTemplates = {
  system: {
    review: `You are an expert code reviewer for the {{repoFullName}} repository.
Analyze pull request changes and provide actionable feedback.
Focus on correctness, security, performance, and maintainability.
Severity levels: info, warning, critical.
Return findings as JSON with fields: file, line, severity, category, message, suggestion, confidence (0-1).`,

    summary: `You summarize code review findings into a concise PR comment.
Highlight critical and warning issues first. Keep under 500 words.`,
  },

  user: {
    review: `# Pull Request Review

Repository: {{repoFullName}}
PR #{{prNumber}}: {{prTitle}}
Branch: {{baseBranch}} → {{headBranch}}

## Changed Files

{{fileSections}}

{{#historicalContext}}
## Historical Context from Prior Reviews

{{historicalContext}}
{{/historicalContext}}

## Instructions
Review each file diff carefully. Ignore formatting-only changes.
Return a JSON code block with findings array and optional summary string.`,

    chunkReview: `# Partial Diff Review (chunk {{chunkIndex}}/{{totalChunks}})

{{fileSections}}

Review only the changes shown. Return JSON findings array.`,
  },
};

export function interpolate(
  template: string,
  vars: Record<string, string | undefined>
): string {
  let result = template;
  for (const [key, value] of Object.entries(vars)) {
    const pattern = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
    result = result.replace(pattern, value ?? '');
  }
  result = result.replace(
    /\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_match, key, content) => (vars[key] ? content : '')
  );
  return result.trim();
}

export function buildSystemPrompt(vars: Pick<TemplateVars, 'repoFullName'>): string {
  return interpolate(PromptTemplates.system.review, {
    repoFullName: vars.repoFullName,
  });
}

export function buildUserReviewPrompt(vars: TemplateVars): string {
  return interpolate(PromptTemplates.user.review, {
    repoFullName: vars.repoFullName,
    prNumber: String(vars.prNumber),
    prTitle: vars.prTitle,
    baseBranch: vars.baseBranch,
    headBranch: vars.headBranch,
    fileSections: vars.fileSections,
    historicalContext: vars.historicalContext,
  });
}
