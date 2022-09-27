const GENERATED_PATTERNS = [
  /package-lock\.json$/,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
  /\.min\.js$/,
  /\.min\.css$/,
  /\.map$/,
  /dist\//,
  /build\//,
  /node_modules\//,
  /\.generated\./,
  /_gen\./,
  /\.pb\.go$/,
  /\.pb\.ts$/,
];

const BINARY_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'ico', 'webp', 'pdf',
  'zip', 'tar', 'gz', 'woff', 'woff2', 'ttf', 'eot',
  'exe', 'dll', 'so', 'dylib', 'bin', 'pyc',
]);

export function isGeneratedFile(filePath: string): boolean {
  return GENERATED_PATTERNS.some((pattern) => pattern.test(filePath));
}

export function isBinaryExtension(filePath: string): boolean {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  return BINARY_EXTENSIONS.has(ext);
}

export function shouldSkipFile(filePath: string, isBinary: boolean): boolean {
  if (isBinary) return true;
  if (isBinaryExtension(filePath)) return true;
  if (isGeneratedFile(filePath)) return true;
  return false;
}

export function filterReviewableFiles<T extends { path: string; isBinary: boolean }>(
  files: T[]
): T[] {
  return files.filter((f) => !shouldSkipFile(f.path, f.isBinary));
}
