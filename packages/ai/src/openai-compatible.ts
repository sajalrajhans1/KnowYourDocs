import OpenAI from 'openai';
import type { ChatModelConfig, EmbeddingModelConfig, EndpointConfig } from './config';
import { AiError } from './errors';
import type {
  ChatModel,
  ChatRequest,
  ChatResult,
  ChatStreamChunk,
  EmbeddingModel,
  FinishReason,
  ModelInfo,
  TokenUsage,
} from './types';

/** Test seam: inject a fake `fetch` to exercise the adapters without a network. */
export interface AdapterOptions {
  fetch?: typeof fetch;
}

function createClient(config: EndpointConfig, options: AdapterOptions): OpenAI {
  return new OpenAI({
    // Some local servers (Ollama) need no key, but the SDK insists on a value.
    apiKey: config.apiKey ?? 'not-required',
    baseURL: config.baseURL,
    defaultHeaders: config.headers,
    timeout: config.timeoutMs,
    // The SDK already retries 408/409/429/5xx with exponential backoff + Retry-After.
    maxRetries: config.maxRetries,
    fetch: options.fetch,
  });
}

function modelInfo(config: EndpointConfig): ModelInfo {
  return {
    provider: config.provider,
    model: config.model,
    id: `${config.provider}/${config.model}`,
  };
}

/** Translates SDK/transport errors into provider-neutral `AiError`s. */
function toAiError(error: unknown, info: ModelInfo): AiError {
  if (error instanceof AiError) return error;
  const details = { provider: info.provider, model: info.model, cause: error };

  if (error instanceof OpenAI.APIUserAbortError) {
    return new AiError('aborted', 'Request was cancelled', details);
  }
  if (error instanceof OpenAI.APIConnectionError) {
    return new AiError(
      'unavailable',
      `Could not reach ${info.provider}: ${error.message}`,
      details,
    );
  }
  if (error instanceof OpenAI.APIError) {
    const status = error.status;
    const withStatus = { ...details, status };
    const message = `${info.provider} (${info.model}) returned ${status ?? 'an error'}: ${error.message}`;
    if (status === 401 || status === 403) return new AiError('auth', message, withStatus);
    if (status === 429) return new AiError('rate_limit', message, withStatus);
    if (status !== undefined && status >= 400 && status < 500) {
      return new AiError('invalid_request', message, withStatus);
    }
    return new AiError('unavailable', message, withStatus);
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return new AiError('aborted', 'Request was cancelled', details);
  }
  return new AiError('unknown', error instanceof Error ? error.message : String(error), details);
}

function mapFinishReason(reason: string | null | undefined): FinishReason {
  switch (reason) {
    case 'stop':
    case 'length':
    case 'content_filter':
      return reason;
    default:
      return 'other';
  }
}

function mapUsage(usage: OpenAI.CompletionUsage | null | undefined): TokenUsage | null {
  if (!usage) return null;
  return {
    promptTokens: usage.prompt_tokens,
    completionTokens: usage.completion_tokens,
    totalTokens: usage.total_tokens,
  };
}

/** Chat over any OpenAI-compatible `/chat/completions` endpoint. */
export class OpenAICompatibleChatModel implements ChatModel {
  readonly info: ModelInfo;
  private readonly client: OpenAI;

  constructor(
    private readonly config: ChatModelConfig,
    options: AdapterOptions = {},
  ) {
    this.info = modelInfo(config);
    this.client = createClient(config, options);
  }

  private baseParams(request: ChatRequest) {
    return {
      model: this.config.model,
      messages: request.messages,
      ...(request.temperature !== undefined && { temperature: request.temperature }),
      ...(request.maxOutputTokens !== undefined && { max_tokens: request.maxOutputTokens }),
      // Standard OpenAI field; only sent when configured, since not every provider accepts it.
      ...(this.config.reasoningEffort && { reasoning_effort: this.config.reasoningEffort }),
    };
  }

  async complete(request: ChatRequest): Promise<ChatResult> {
    try {
      const response = await this.client.chat.completions.create(this.baseParams(request), {
        signal: request.signal,
      });
      const choice = response.choices[0];
      return {
        content: choice?.message?.content ?? '',
        model: this.info.id,
        finishReason: mapFinishReason(choice?.finish_reason),
        usage: mapUsage(response.usage),
      };
    } catch (error) {
      throw toAiError(error, this.info);
    }
  }

  async *stream(request: ChatRequest): AsyncIterable<ChatStreamChunk> {
    let finishReason: FinishReason = 'other';
    let usage: TokenUsage | null = null;
    try {
      const stream = await this.client.chat.completions.create(
        {
          ...this.baseParams(request),
          stream: true,
          ...(this.config.streamUsage && { stream_options: { include_usage: true } }),
        },
        { signal: request.signal },
      );

      for await (const chunk of stream) {
        if (chunk.usage) usage = mapUsage(chunk.usage);
        const choice = chunk.choices[0];
        if (choice?.finish_reason) finishReason = mapFinishReason(choice.finish_reason);
        const text = choice?.delta?.content;
        if (text) yield { type: 'delta', text };
      }
    } catch (error) {
      throw toAiError(error, this.info);
    }

    yield { type: 'done', model: this.info.id, finishReason, usage };
  }
}

/**
 * Embeddings over any OpenAI-compatible `/embeddings` endpoint.
 *
 * Guarantees vectors of exactly `config.dimensions` length so they always fit
 * the pgvector column: if the provider ignores/doesn't support `dimensions` and
 * returns longer vectors, they are truncated and re-normalised (valid for
 * Matryoshka-trained models such as gemini-embedding-001 and text-embedding-3-*).
 */
export class OpenAICompatibleEmbeddingModel implements EmbeddingModel {
  readonly info: ModelInfo;
  readonly dimensions: number;
  private readonly client: OpenAI;

  constructor(
    private readonly config: EmbeddingModelConfig,
    options: AdapterOptions = {},
  ) {
    this.info = {
      ...modelInfo(config),
      id: `${config.provider}/${config.model}@${config.dimensions}`,
    };
    this.dimensions = config.dimensions;
    this.client = createClient(config, options);
  }

  async embedDocuments(texts: string[], signal?: AbortSignal): Promise<number[][]> {
    const inputs = texts.map((t) => this.config.documentPrefix + t);
    const vectors: number[][] = [];
    const batchSize = Math.max(1, this.config.batchSize);
    for (let i = 0; i < inputs.length; i += batchSize) {
      vectors.push(...(await this.embedBatch(inputs.slice(i, i + batchSize), signal)));
    }
    return vectors;
  }

  async embedQuery(text: string, signal?: AbortSignal): Promise<number[]> {
    const [vector] = await this.embedBatch([this.config.queryPrefix + text], signal);
    return vector!;
  }

  private async embedBatch(input: string[], signal?: AbortSignal): Promise<number[][]> {
    if (input.length === 0) return [];
    try {
      const response = await this.client.embeddings.create(
        {
          model: this.config.model,
          input,
          // The SDK defaults to base64, which not every compatible provider supports.
          encoding_format: 'float',
          ...(this.config.sendDimensions && { dimensions: this.config.dimensions }),
        },
        { signal },
      );
      if (response.data.length !== input.length) {
        throw new AiError(
          'unknown',
          `Expected ${input.length} embeddings, received ${response.data.length}`,
          { provider: this.info.provider, model: this.info.model },
        );
      }
      return [...response.data]
        .sort((a, b) => a.index - b.index)
        .map((item) => fitDimensions(item.embedding, this.dimensions, this.info));
    } catch (error) {
      throw toAiError(error, this.info);
    }
  }
}

export function fitDimensions(vector: number[], dimensions: number, info?: ModelInfo): number[] {
  if (vector.length === dimensions) return vector;
  if (vector.length < dimensions) {
    throw new AiError(
      'config',
      `Embedding model returned ${vector.length} dimensions but AI_EMBEDDING_DIMENSIONS=${dimensions}. ` +
        'Set AI_EMBEDDING_DIMENSIONS to the model size and migrate the vector column.',
      { provider: info?.provider, model: info?.model },
    );
  }
  const truncated = vector.slice(0, dimensions);
  const norm = Math.hypot(...truncated);
  return norm === 0 ? truncated : truncated.map((v) => v / norm);
}
