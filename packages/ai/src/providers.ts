/**
 * Provider presets. A preset is pure data: a default base URL plus the handful
 * of capability flags where OpenAI-compatible APIs genuinely differ. Adding a
 * provider = adding an entry here (or using `custom` with a base URL) — no new
 * classes, no `if (provider === ...)` anywhere in the code.
 */
export interface ProviderPreset {
  /** Default OpenAI-compatible base URL. */
  baseURL?: string;
  /** Whether requests fail without an API key. */
  requiresApiKey: boolean;
  /** Whether the provider offers an embeddings endpoint at all. */
  supportsEmbeddings: boolean;
  /** Whether `dimensions` is accepted on embeddings requests (Matryoshka models). */
  supportsEmbeddingDimensions: boolean;
  /** Whether `stream_options.include_usage` is accepted on streamed chat. */
  supportsStreamUsage: boolean;
  /** Max inputs per embeddings request. */
  embeddingBatchSize: number;
}

export const PROVIDER_IDS = [
  'openai',
  'gemini',
  'groq',
  'together',
  'openrouter',
  'ollama',
  'custom',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export const PROVIDER_PRESETS: Record<ProviderId, ProviderPreset> = {
  openai: {
    baseURL: 'https://api.openai.com/v1',
    requiresApiKey: true,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: true,
    supportsStreamUsage: true,
    embeddingBatchSize: 256,
  },
  gemini: {
    baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    requiresApiKey: true,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: true,
    supportsStreamUsage: true,
    embeddingBatchSize: 100,
  },
  groq: {
    baseURL: 'https://api.groq.com/openai/v1',
    requiresApiKey: true,
    supportsEmbeddings: false,
    supportsEmbeddingDimensions: false,
    supportsStreamUsage: true,
    embeddingBatchSize: 0,
  },
  together: {
    baseURL: 'https://api.together.xyz/v1',
    requiresApiKey: true,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: false,
    supportsStreamUsage: true,
    embeddingBatchSize: 64,
  },
  openrouter: {
    baseURL: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: true,
    supportsStreamUsage: true,
    embeddingBatchSize: 64,
  },
  ollama: {
    baseURL: 'http://localhost:11434/v1',
    requiresApiKey: false,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: false,
    supportsStreamUsage: true,
    embeddingBatchSize: 32,
  },
  custom: {
    requiresApiKey: false,
    supportsEmbeddings: true,
    supportsEmbeddingDimensions: false,
    supportsStreamUsage: false,
    embeddingBatchSize: 32,
  },
};
