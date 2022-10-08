import * as core from '@actions/core';
import * as fs from 'fs';
import { validateModel, validateSeverity, validateMaxFindings } from './validate';

async function run(): Promise<void> {
  const diffPath = core.getInput('diff-path', { required: true });
  const apiUrl = core.getInput('api-url', { required: true });
  const apiToken = core.getInput('api-token', { required: true });
  const model = validateModel(core.getInput('model') || 'gpt-3.5-turbo');
  const minSeverity = validateSeverity(core.getInput('min-severity') || 'warning');
  const maxFindings = validateMaxFindings(
    parseInt(core.getInput('max-findings') || '25', 10)
  );

  if (!fs.existsSync(diffPath)) {
    core.setFailed(`Diff file not found: ${diffPath}`);
    return;
  }

  const diff = fs.readFileSync(diffPath, 'utf-8');

  if (diff.trim().length === 0) {
    core.info('Empty diff - skipping review');
    return;
  }

  const response = await fetch(`${apiUrl}/api/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiToken}`,
    },
    body: JSON.stringify({
      diff,
      model,
      minSeverity,
      maxFindings,
    }),
  });

  if (!response.ok) {
    core.setFailed(`Review API returned ${response.status}`);
    return;
  }

  const result = await response.json() as {
    findingsCount: number;
    reviewUrl?: string;
  };

  fs.writeFileSync('review-output.json', JSON.stringify(result, null, 2));
  core.setOutput('findings-count', String(result.findingsCount));
  if (result.reviewUrl) {
    core.setOutput('review-url', result.reviewUrl);
  }

  core.info(`Review complete: ${result.findingsCount} findings`);
}

run().catch((err) => core.setFailed(err.message));
