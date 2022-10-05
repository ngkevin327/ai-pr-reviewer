import { Hunk } from '../diff/types';

function hunkContextKey(hunk: Hunk): string {
  const contextLines = hunk.lines
    .filter((l) => l.type === 'context')
    .map((l) => l.content)
    .join('\n');
  return `${hunk.oldStart}:${hunk.newStart}:${contextLines.slice(0, 200)}`;
}

function hunksOverlap(a: Hunk, b: Hunk): boolean {
  const aOldEnd = a.oldStart + a.oldLines;
  const bOldEnd = b.oldStart + b.oldLines;
  const aNewEnd = a.newStart + a.newLines;
  const bNewEnd = b.newStart + b.newLines;

  const oldOverlap = a.oldStart <= bOldEnd && b.oldStart <= aOldEnd;
  const newOverlap = a.newStart <= bNewEnd && b.newStart <= aNewEnd;
  return oldOverlap && newOverlap;
}

function mergeHunks(a: Hunk, b: Hunk): Hunk {
  const lineMap = new Map<string, typeof a.lines[0]>();

  for (const line of [...a.lines, ...b.lines]) {
    const key = `${line.type}:${line.oldLineNumber ?? ''}:${line.newLineNumber ?? ''}:${line.content}`;
    lineMap.set(key, line);
  }

  const mergedLines = Array.from(lineMap.values());
  const additions = mergedLines.filter((l) => l.type === 'add').length;
  const deletions = mergedLines.filter((l) => l.type === 'remove').length;

  return {
    oldStart: Math.min(a.oldStart, b.oldStart),
    oldLines: Math.max(a.oldStart + a.oldLines, b.oldStart + b.oldLines) - Math.min(a.oldStart, b.oldStart),
    newStart: Math.min(a.newStart, b.newStart),
    newLines: Math.max(a.newStart + a.newLines, b.newStart + b.newLines) - Math.min(a.newStart, b.newStart),
    header: a.header || b.header,
    lines: mergedLines,
  };
}

export function deduplicateHunks(hunks: Hunk[]): Hunk[] {
  if (hunks.length <= 1) return hunks;

  const result: Hunk[] = [];
  const seen = new Set<string>();

  for (const hunk of hunks) {
    const key = hunkContextKey(hunk);
    if (seen.has(key)) continue;

    const last = result[result.length - 1];
    if (last && hunksOverlap(last, hunk) && hunkContextKey(last) === key) {
      result[result.length - 1] = mergeHunks(last, hunk);
    } else {
      result.push(hunk);
      seen.add(key);
    }
  }

  return result;
}

export function deduplicateFileHunks(
  files: { path: string; hunks: Hunk[] }[]
): { path: string; hunks: Hunk[] }[] {
  return files.map((file) => ({
    ...file,
    hunks: deduplicateHunks(file.hunks),
  }));
}
