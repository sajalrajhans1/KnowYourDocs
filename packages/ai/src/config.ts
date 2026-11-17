import { z } from 'zod';
import { AiError } from './errors';
import { PROVIDER_IDS, PROVIDER_PRESETS, type ProviderId } from './providers';

/**
 * Resolved, validated configuration for one OpenAI-compatible endpoint.
 * Chat and embeddings are configured independently: they are often best served
 * by different providers (e.g. Groq has fast chat but no embeddings).
 */
export interface EndpointConfig {
  provider: ProviderId;
  baseURL: string;
  apiKey: string | undefined;
  model: string;
  headers: Record<string, string>;
  timeoutMs: number;
  maxRetries: number;
}

export const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high'] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export interface ChatModelConfig extends EndpointConfig {
  streamUsage: boolean;
  /** For "thinking" models: trades answer depth for latency. Omitted from requests when unset. */
  reasoningEffort: ReasoningEffort | undefined;
  /** Same endpoint, other models: tried in order when the primary is overloaded. */
  fallbackModels: string[];
  /** Models end users may pick (an allow-list). The first one is `model`, the default. */
  selectableModels: SelectableModel[];
}

export interface SelectableModel {
  id: string;
  label: string;
}

export interface EmbeddingModelConfig extends EndpointConfig {
  dimensions: number;
  sendDimensions: boolean;
  batchSize: number;
  queryPrefix: string;
  documentPrefix: string;
}

export interface AiConfig {
  chat: ChatModelConfig;
  embedding: EmbeddingModelConfig;
}

type Env = Record<string, string | undefined>;

const optionalString = z
  .string()
  .trim()
  .transform((value) => (value === '' ? undefined : value))
  .optional();

const headersSchema = optionalString.transform((value, ctx) => {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return z.record(z.string(), z.string()).parse(parsed);
  } catch {
    ctx.addIssue({ code: 'custom', message: 'must be a JSON object of string headers' });
    return z.NEVER;
  }
});

const envSchema = z.object({
  AI_CHAT_PROVIDER: z.enum(PROVIDER_IDS),
  AI_CHAT_MODEL: z.string().trim().min(1),
  AI_CHAT_API_KEY: optionalString,
  AI_CHAT_BASE_URL: optionalString.pipe(z.url().optional()),
  AI_CHAT_HEADERS: headersSchema,
  AI_CHAT_STREAM_USAGE: optionalString.pipe(z.stringbool().optional()),
  AI_CHAT_REASONING_EFFORT: optionalString.pipe(z.enum(REASONING_EFFORTS).optional()),
  // "id" or "id=Label", comma separated.
  AI_CHAT_MODELS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean)
        .map((entry): SelectableModel => {
          const [id = '', label] = entry.split('=').map((s) => s.trim());
          return { id, label: label || prettifyModelId(id) };
        }),
    ),
  AI_CHAT_FALLBACK_MODELS: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
    ),

  AI_EMBEDDING_PROVIDER: z.enum(PROVIDER_IDS),
  AI_EMBEDDING_MODEL: z.string().trim().min(1),
  AI_EMBEDDING_API_KEY: optionalString,
  AI_EMBEDDING_BASE_URL: optionalString.pipe(z.url().optional()),
  AI_EMBEDDING_HEADERS: headersSchema,
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().max(4000),
  AI_EMBEDDING_SEND_DIMENSIONS: optionalString.pipe(z.stringbool().optional()),
  AI_EMBEDDING_BATCH_SIZE: optionalString
    .transform((v) => (v === undefined ? undefined : Number(v)))
    .pipe(z.number().int().positive().optional()),
  AI_EMBEDDING_QUERY_PREFIX: z.string().optional().default(''),
  AI_EMBEDDING_DOCUMENT_PREFIX: z.string().optional().default(''),

  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(2),
});

/**
 * Builds the AI configuration from environment variables, filling gaps from the
 * provider preset. Throws an `AiError('config')` listing every problem at once.
 */
export function loadAiConfig(env: Env): AiConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new AiError('config', `Invalid AI configuration:\n${problems.join('\n')}`);
  }
  const e = parsed.data;
  const problems: string[] = [];

  const chatPreset = PROVIDER_PRESETS[e.AI_CHAT_PROVIDER];
  const embeddingPreset = PROVIDER_PRESETS[e.AI_EMBEDDING_PROVIDER];

  // One key is enough when chat and embeddings use the same provider.
  const embeddingApiKey =
    e.AI_EMBEDDING_API_KEY ??
    (e.AI_EMBEDDING_PROVIDER === e.AI_CHAT_PROVIDER ? e.AI_CHAT_API_KEY : undefined);

  const chatBaseURL = e.AI_CHAT_BASE_URL ?? chatPreset.baseURL;
  const embeddingBaseURL = e.AI_EMBEDDING_BASE_URL ?? embeddingPreset.baseURL;

  if (!chatBaseURL) problems.push('AI_CHAT_BASE_URL is required for provider "custom"');
  if (!embeddingBaseURL) problems.push('AI_EMBEDDING_BASE_URL is required for provider "custom"');
  if (chatPreset.requiresApiKey && !e.AI_CHAT_API_KEY) {
    problems.push(`AI_CHAT_API_KEY is required for provider "${e.AI_CHAT_PROVIDER}"`);
  }
  if (embeddingPreset.requiresApiKey && !embeddingApiKey) {
    problems.push(`AI_EMBEDDING_API_KEY is required for provider "${e.AI_EMBEDDING_PROVIDER}"`);
  }
  if (!embeddingPreset.supportsEmbeddings) {
    problems.push(
      `Provider "${e.AI_EMBEDDING_PROVIDER}" has no embeddings endpoint; pick another AI_EMBEDDING_PROVIDER`,
    );
  }
  if (problems.length > 0) {
    throw new AiError(
      'config',
      `Invalid AI configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
  }

  const shared = { timeoutMs: e.AI_TIMEOUT_MS, maxRetries: e.AI_MAX_RETRIES };

  return {
    chat: {
      ...shared,
      provider: e.AI_CHAT_PROVIDER,
      baseURL: chatBaseURL!,
      apiKey: e.AI_CHAT_API_KEY,
      model: e.AI_CHAT_MODEL,
      headers: e.AI_CHAT_HEADERS,
      streamUsage: e.AI_CHAT_STREAM_USAGE ?? chatPreset.supportsStreamUsage,
      reasoningEffort: e.AI_CHAT_REASONING_EFFORT,
      fallbackModels: e.AI_CHAT_FALLBACK_MODELS.filter((m) => m !== e.AI_CHAT_MODEL),
      selectableModels: dedupeModels([
        e.AI_CHAT_MODELS.find((m) => m.id === e.AI_CHAT_MODEL) ?? {
          id: e.AI_CHAT_MODEL,
          label: prettifyModelId(e.AI_CHAT_MODEL),
        },
        ...e.AI_CHAT_MODELS,
      ]),
    },
    embedding: {
      ...shared,
      provider: e.AI_EMBEDDING_PROVIDER,
      baseURL: embeddingBaseURL!,
      apiKey: embeddingApiKey,
      model: e.AI_EMBEDDING_MODEL,
      headers: e.AI_EMBEDDING_HEADERS,
      dimensions: e.AI_EMBEDDING_DIMENSIONS,
      sendDimensions: e.AI_EMBEDDING_SEND_DIMENSIONS ?? embeddingPreset.supportsEmbeddingDimensions,
      batchSize: e.AI_EMBEDDING_BATCH_SIZE ?? embeddingPreset.embeddingBatchSize,
      queryPrefix: e.AI_EMBEDDING_QUERY_PREFIX,
      documentPrefix: e.AI_EMBEDDING_DOCUMENT_PREFIX,
    },
  };
}

/** "gemini-3.5-flash-lite" -> "Gemini 3.5 Flash Lite"; "meta-llama/llama-3.3-70b" -> "Llama 3.3 70b". */
export function prettifyModelId(id: string): string {
  const name = id.split('/').at(-1) ?? id;
  return name
    .split(/[-_]/)
    .filter(Boolean)
    .map((part) => (/^[a-z]/.test(part) ? part[0]!.toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function dedupeModels(models: SelectableModel[]): SelectableModel[] {
  const seen = new Set<string>();
  return models.filter((m) => !seen.has(m.id) && Boolean(seen.add(m.id)));
}
