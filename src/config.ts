export interface AppConfig {
  port: number;
  nodeEnv: string;
  reviewNoiseThreshold: number;
  reviewMinConfidence: number;
  reviewMinSeverity: 'info' | 'warning' | 'critical';
  maxFindingsPerReview: number;
  openaiModel: string;
}

function parseSeverity(value: string): AppConfig['reviewMinSeverity'] {
  const valid = ['info', 'warning', 'critical'] as const;
  if (valid.includes(value as AppConfig['reviewMinSeverity'])) {
    return value as AppConfig['reviewMinSeverity'];
  }
  return 'info';
}

function requireInRange(
  name: string,
  value: number,
  min: number,
  max: number
): number {
  if (value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}, got ${value}`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  const noiseThreshold = parseFloat(
    process.env.REVIEW_NOISE_THRESHOLD ?? '0.65'
  );
  const minConfidence = parseFloat(
    process.env.REVIEW_MIN_CONFIDENCE ?? '0.6'
  );

  return {
    port: parseInt(process.env.PORT ?? '3000', 10),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    reviewNoiseThreshold: requireInRange(
      'REVIEW_NOISE_THRESHOLD',
      noiseThreshold,
      0,
      1
    ),
    reviewMinConfidence: requireInRange(
      'REVIEW_MIN_CONFIDENCE',
      minConfidence,
      0,
      1
    ),
    reviewMinSeverity: parseSeverity(
      process.env.REVIEW_MIN_SEVERITY ?? 'info'
    ),
    maxFindingsPerReview: parseInt(
      process.env.REVIEW_MAX_FINDINGS ?? '50',
      10
    ),
    openaiModel: process.env.OPENAI_MODEL ?? 'gpt-3.5-turbo',
  };
}

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}
