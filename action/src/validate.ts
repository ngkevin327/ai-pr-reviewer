const VALID_MODELS = ['gpt-3.5-turbo', 'gpt-4', 'gpt-4-turbo-preview'];
const VALID_SEVERITIES = ['info', 'warning', 'critical'];

export function validateModel(model: string): string {
  if (!VALID_MODELS.includes(model)) {
    throw new Error(
      `Invalid model "${model}". Must be one of: ${VALID_MODELS.join(', ')}`
    );
  }
  return model;
}

export function validateSeverity(severity: string): string {
  if (!VALID_SEVERITIES.includes(severity)) {
    throw new Error(
      `Invalid min-severity "${severity}". Must be one of: ${VALID_SEVERITIES.join(', ')}`
    );
  }
  return severity;
}

export function validateMaxFindings(value: number): number {
  if (value < 1 || value > 100) {
    throw new Error('max-findings must be between 1 and 100');
  }
  return value;
}
