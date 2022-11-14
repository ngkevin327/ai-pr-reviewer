import { FileDiff } from '../diff/types';

export function isFormattingOnlyDiff(file: FileDiff): boolean {
  if (file.hunks.length === 0) return false;

  let contextLines = 0;
  let changeLines = 0;

  for (const hunk of file.hunks) {
    for (const line of hunk.lines) {
      if (line.type === 'context') {
        contextLines++;
      } else {
        changeLines++;
        if (line.type === 'add' || line.type === 'remove') {
          const trimmed = line.content.trim();
          if (trimmed.length > 0 && !isWhitespaceOnlyChange(line.content)) {
            return false;
          }
        }
      }
    }
  }

  return changeLines > 0 && changeLines >= contextLines * 0.1;
}

function isWhitespaceOnlyChange(content: string): boolean {
  return content.trim().length === 0;
}

export function applyStyleFilterToPrompt(
  files: FileDiff[],
  systemPrompt: string
): string {
  const formattingOnly = files.filter(isFormattingOnlyDiff);
  if (formattingOnly.length === 0) return systemPrompt;

  const paths = formattingOnly.map((f) => f.path).join(', ');
  return (
    systemPrompt +
    `\n\nNote: The following files appear to contain formatting-only changes (${paths}). ` +
    `Do not report style, spacing, or indentation nitpicks for these files. ` +
    `Focus only on substantive logic or security issues if present.`
  );
}
