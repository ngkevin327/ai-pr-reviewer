export interface AppConfig {
  port: number;
  nodeEnv: string;
  reviewNoiseThreshold: number;
  reviewMinConfidence: number;
  reviewMinSeverity: 'info' | 'warning' | 'critical';
  maxFindingsPerReview: number;
  openaiModel: string;
}

const PRODUCTION_DEFAULTS = {
  reviewNoiseThreshold: 0.7,
  reviewMinConfidence: 0.65,
  reviewMinSeverity: 'warning' as const,
  maxFindingsPerReview: 30,
  openaiModel: 'gpt-3.5-turbo',
};

function parseSeverity(value: string): AppConfig['reviewMinSeverity'] {
  const valid = ['info', 'warning', 'critical'] as const;
  if (valid.includes(value as AppConfig['reviewMinSeverity'])) {
    return value as AppConfig['reviewMinSeverity'];
  }
  return PRODUCTION_DEFAULTS.reviewMinSeverity;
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
  const isProduction = process.env.NODE_ENV === 'production';
  const defaults = isProduction ? PRODUCTION_DEFAULTS : {
    ...PRODUCTION_DEFAULTS,
    reviewMinSeverity: 'info' as const,
    maxFindingsPerReview: 50,
  };

  const noiseThreshold = parseFloat(
    process.env.REVIEW_NOISE_THRESHOLD ??
      String(defaults.reviewNoiseThreshold)
  );
  const minConfidence = parseFloat(
    process.env.REVIEW_MIN_CONFIDENCE ??
      String(defaults.reviewMinConfidence)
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
      process.env.REVIEW_MIN_SEVERITY ?? defaults.reviewMinSeverity
    ),
    maxFindingsPerReview: parseInt(
      process.env.REVIEW_MAX_FINDINGS ?? String(defaults.maxFindingsPerReview),
      10
    ),
    openaiModel: process.env.OPENAI_MODEL ?? defaults.openaiModel,
  };
}

let cachedConfig: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (!cachedConfig) {
    cachedConfig = loadConfig();
  }
  return cachedConfig;
}

export function getProductionDefaults(): typeof PRODUCTION_DEFAULTS {
  return { ...PRODUCTION_DEFAULTS };
}
