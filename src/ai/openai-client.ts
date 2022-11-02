import OpenAI, { APIError } from 'openai';

export interface OpenAIConfig {
  apiKey: string;
  organization?: string;
  defaultModel: string;
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  temperature: number;
  topP: number;
}

export function loadOpenAIConfig(): OpenAIConfig {
  return {
    apiKey: process.env.OPENAI_API_KEY ?? '',
    organization: process.env.OPENAI_ORG_ID,
    defaultModel: process.env.OPENAI_MODEL ?? 'gpt-3.5-turbo',
    maxRetries: parseInt(process.env.OPENAI_MAX_RETRIES ?? '5', 10),
    baseDelayMs: parseInt(process.env.OPENAI_RETRY_DELAY_MS ?? '1000', 10),
    maxDelayMs: parseInt(process.env.OPENAI_MAX_RETRY_DELAY_MS ?? '30000', 10),
    temperature: parseFloat(process.env.OPENAI_TEMPERATURE ?? '0.2'),
    topP: parseFloat(process.env.OPENAI_TOP_P ?? '0.9'),
  };
}

export interface CompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  model?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
}

export interface CompletionResult {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export class RateLimitError extends Error {
  constructor(
    message: string,
    public readonly retryAfterMs?: number
  ) {
    super(message);
    this.name = 'RateLimitError';
  }
}

let clientInstance: OpenAI | null = null;

export function getOpenAIClient(): OpenAI {
  if (!clientInstance) {
    const config = loadOpenAIConfig();
    if (!config.apiKey) {
      throw new Error('OPENAI_API_KEY is required');
    }
    clientInstance = new OpenAI({
      apiKey: config.apiKey,
      organization: config.organization,
      maxRetries: 0,
    });
  }
  return clientInstance;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err: unknown): boolean {
  if (err instanceof APIError) {
    return err.status === 429;
  }
  if (err && typeof err === 'object' && 'status' in err) {
    return (err as { status: number }).status === 429;
  }
  return false;
}

function getRetryAfterMs(err: unknown): number | undefined {
  if (err instanceof APIError && err.headers) {
    const retryAfter = err.headers['retry-after'];
    if (retryAfter) {
      const seconds = parseInt(String(retryAfter), 10);
      return Number.isNaN(seconds) ? undefined : seconds * 1000;
    }
  }
  return undefined;
}

export async function createCompletion(
  request: CompletionRequest
): Promise<CompletionResult> {
  const config = loadOpenAIConfig();
  const client = getOpenAIClient();
  const model = request.model ?? config.defaultModel;

  let lastError: unknown;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      const response = await client.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: request.systemPrompt },
          { role: 'user', content: request.userPrompt },
        ],
        max_tokens: request.maxTokens ?? 2048,
        temperature: request.temperature ?? config.temperature,
        top_p: request.topP ?? config.topP,
      });

      const choice = response.choices[0];
      const usage = response.usage;

      return {
        content: choice?.message?.content ?? '',
        model: response.model,
        promptTokens: usage?.prompt_tokens ?? 0,
        completionTokens: usage?.completion_tokens ?? 0,
        totalTokens: usage?.total_tokens ?? 0,
      };
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err)) {
        const retryAfter = getRetryAfterMs(err);
        throw new RateLimitError('OpenAI rate limit exceeded', retryAfter);
      }
      if (attempt < config.maxRetries) {
        const delay = Math.min(
          config.baseDelayMs * Math.pow(2, attempt),
          config.maxDelayMs
        );
        await sleep(delay);
        continue;
      }
    }
  }

  throw lastError;
}

export async function createEmbedding(
  input: string | string[],
  model = 'text-embedding-ada-002'
): Promise<number[][]> {
  const client = getOpenAIClient();
  const config = loadOpenAIConfig();
  let lastError: unknown;

  for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
    try {
      const response = await client.embeddings.create({ model, input });
      return response.data.map((d) => d.embedding);
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err)) {
        throw new RateLimitError('OpenAI embedding rate limit', getRetryAfterMs(err));
      }
      if (attempt < config.maxRetries) {
        await sleep(config.baseDelayMs * Math.pow(2, attempt));
      }
    }
  }

  throw lastError;
}
