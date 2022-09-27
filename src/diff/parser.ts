import { FileDiff, ParsedDiff, Hunk, DiffLine, FileStatus } from './types';
import { shouldSkipFile } from './filters';

const LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  py: 'python',
  go: 'go',
  rs: 'rust',
  java: 'java',
  rb: 'ruby',
  php: 'php',
  cs: 'csharp',
  cpp: 'cpp',
  c: 'c',
  sql: 'sql',
  md: 'markdown',
  yml: 'yaml',
  yaml: 'yaml',
  json: 'json',
};

function detectLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGE_MAP[ext] ?? 'text';
}

function parseFileStatus(raw: string): FileStatus {
  if (raw.includes('new file')) return 'added';
  if (raw.includes('deleted file')) return 'deleted';
  if (raw.includes('rename')) return 'renamed';
  return 'modified';
}

function parseHunkHeader(line: string): Partial<Hunk> {
  const match = line.match(
    /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/
  );
  if (!match) return {};
  return {
    oldStart: parseInt(match[1], 10),
    oldLines: parseInt(match[2] ?? '1', 10),
    newStart: parseInt(match[3], 10),
    newLines: parseInt(match[4] ?? '1', 10),
    header: match[5]?.trim() ?? '',
  };
}

function parseHunkLines(lines: string[], startIdx: number): { hunk: Hunk; nextIdx: number } {
  const headerLine = lines[startIdx];
  const header = parseHunkHeader(headerLine);
  const diffLines: DiffLine[] = [];
  let oldLine = header.oldStart ?? 0;
  let newLine = header.newStart ?? 0;
  let additions = 0;
  let deletions = 0;
  let i = startIdx + 1;

  while (i < lines.length) {
    const line = lines[i];
    if (line.startsWith('@@')) break;
    if (line.startsWith('\\')) {
      i++;
      continue;
    }

    const prefix = line[0];
    const content = line.slice(1);

    if (prefix === '+') {
      diffLines.push({ type: 'add', content, newLineNumber: newLine });
      newLine++;
      additions++;
    } else if (prefix === '-') {
      diffLines.push({ type: 'remove', content, oldLineNumber: oldLine });
      oldLine++;
      deletions++;
    } else if (prefix === ' ') {
      diffLines.push({
        type: 'context',
        content,
        oldLineNumber: oldLine,
        newLineNumber: newLine,
      });
      oldLine++;
      newLine++;
    }
    i++;
  }

  return {
    hunk: {
      oldStart: header.oldStart ?? 0,
      oldLines: header.oldLines ?? 0,
      newStart: header.newStart ?? 0,
      newLines: header.newLines ?? 0,
      header: header.header ?? '',
      lines: diffLines,
    },
    nextIdx: i,
  };
}

function parseSingleFile(lines: string[], startIdx: number): { file: FileDiff; nextIdx: number } {
  const diffLine = lines[startIdx];
  const match = diffLine.match(/^diff --git a\/(.+?) b\/(.+)$/);
  const path = match?.[2] ?? 'unknown';
  let status: FileStatus = 'modified';
  let isBinary = false;
  let i = startIdx + 1;

  while (i < lines.length && !lines[i].startsWith('diff --git')) {
    const line = lines[i];
    if (line.startsWith('new file')) status = 'added';
    if (line.startsWith('deleted file')) status = 'deleted';
    if (line.includes('Binary files')) isBinary = true;
    if (line.startsWith('@@')) break;
    i++;
  }

  const hunks: Hunk[] = [];
  let additions = 0;
  let deletions = 0;

  while (i < lines.length && lines[i].startsWith('@@')) {
    const { hunk, nextIdx } = parseHunkLines(lines, i);
    hunks.push(hunk);
    additions += hunk.lines.filter((l) => l.type === 'add').length;
    deletions += hunk.lines.filter((l) => l.type === 'remove').length;
    i = nextIdx;
  }

  return {
    file: {
      path,
      status,
      language: detectLanguage(path),
      isBinary,
      hunks,
      additions,
      deletions,
    },
    nextIdx: i,
  };
}

export function parseUnifiedDiff(rawDiff: string): ParsedDiff {
  const lines = rawDiff.split('\n');
  const files: FileDiff[] = [];
  let i = 0;

  while (i < lines.length) {
    if (lines[i].startsWith('diff --git')) {
      const { file, nextIdx } = parseSingleFile(lines, i);
      files.push(file);
      i = nextIdx;
    } else {
      i++;
    }
  }

  const reviewableFiles = files.filter(
    (f) => !shouldSkipFile(f.path, f.isBinary)
  );

  return {
    files: reviewableFiles,
    totalAdditions: reviewableFiles.reduce((sum, f) => sum + f.additions, 0),
    totalDeletions: reviewableFiles.reduce((sum, f) => sum + f.deletions, 0),
  };
}

export function formatHunkForPrompt(hunk: Hunk): string {
  const lines = hunk.lines.map((l) => {
    const prefix = l.type === 'add' ? '+' : l.type === 'remove' ? '-' : ' ';
    return prefix + l.content;
  });
  return `@@ ${hunk.header} @@\n${lines.join('\n')}`;
}

export function summarizeFileDiff(file: FileDiff): string {
  return `${file.path} (${file.status}): +${file.additions}/-${file.deletions}, ${file.hunks.length} hunks`;
}
