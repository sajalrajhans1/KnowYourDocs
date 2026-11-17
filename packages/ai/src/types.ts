/**
 * The application depends ONLY on these interfaces. Nothing outside this package
 * imports the OpenAI SDK, knows a base URL, or branches on a provider name.
 */

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  temperature?: number;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export type FinishReason = 'stop' | 'length' | 'content_filter' | 'other';

export interface ChatResult {
  content: string;
  model: string;
  finishReason: FinishReason;
  usage: TokenUsage | null;
}

export type ChatStreamChunk =
  | { type: 'delta'; text: string }
  | { type: 'done'; model: string; finishReason: FinishReason; usage: TokenUsage | null };

/** Identifies which provider/model is behind an interface — for logs, storage and UI. */
export interface ModelInfo {
  provider: string;
  model: string;
  /** Stable id, e.g. `gemini/gemini-2.5-flash`. */
  id: string;
}

export interface ChatModel {
  readonly info: ModelInfo;
  complete(request: ChatRequest): Promise<ChatResult>;
  /** Yields text deltas, then exactly one `done` chunk. Aborts with `request.signal`. */
  stream(request: ChatRequest): AsyncIterable<ChatStreamChunk>;
}

export interface EmbeddingModel {
  readonly info: ModelInfo;
  /** Length of every vector returned; must match the database column. */
  readonly dimensions: number;
  /** Embeds passages for storage. Batches internally; output order matches input. */
  embedDocuments(texts: string[], signal?: AbortSignal): Promise<number[][]>;
  /** Embeds a search query (some models expect a different prefix for queries). */
  embedQuery(text: string, signal?: AbortSignal): Promise<number[]>;
}
