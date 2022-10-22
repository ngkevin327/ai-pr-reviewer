import { ParsedDiff } from '../diff/types';

export interface PrValidationResult {
  shouldReview: boolean;
  reason?: string;
}

export function validatePullRequestForReview(
  parsed: ParsedDiff,
  changedFilesCount?: number
): PrValidationResult {
  if (changedFilesCount === 0) {
    return {
      shouldReview: false,
      reason: 'Pull request has zero changed files according to GitHub metadata',
    };
  }

  if (parsed.files.length === 0) {
    return {
      shouldReview: false,
      reason: 'No reviewable files after filtering binary and generated paths',
    };
  }

  const totalChanges = parsed.totalAdditions + parsed.totalDeletions;
  if (totalChanges === 0) {
    return {
      shouldReview: false,
      reason: 'Diff contains no line changes in reviewable files',
    };
  }

  return { shouldReview: true };
}
