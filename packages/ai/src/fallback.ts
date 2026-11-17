import { type AiError, isAiError } from './errors';
import type { ChatModel, ChatRequest, ChatResult, ChatStreamChunk, ModelInfo } from './types';

export interface FallbackEvent {
  failed: ModelInfo;
  next: ModelInfo;
  error: AiError;
}

/**
 * A `ChatModel` that tries a list of models in order.
 *
 * It falls through only on *retryable* failures (rate limited, overloaded,
 * timed out) and only before the first token has been streamed. Once text
 * has reached the user, switching models mid-answer would produce a garbled
 * reply, so later errors propagate. Auth and bad-request errors propagate too:
 * another model wouldn't fix them.
 *
 * Because it implements the same interface, the app neither knows nor cares
 * whether it is talking to one model or a chain.
 */
export class FallbackChatModel implements ChatModel {
  readonly info: ModelInfo;

  constructor(
    private readonly models: [ChatModel, ...ChatModel[]],
    private readonly onFallback?: (event: FallbackEvent) => void,
  ) {
    this.info = models[0].info;
  }

  async complete(request: ChatRequest): Promise<ChatResult> {
    for (let i = 0; ; i++) {
      try {
        return await this.models[i]!.complete(request);
      } catch (error) {
        if (!this.shouldFallBack(error, i)) throw error;
      }
    }
  }

  async *stream(request: ChatRequest): AsyncIterable<ChatStreamChunk> {
    for (let i = 0; ; i++) {
      let started = false;
      try {
        for await (const chunk of this.models[i]!.stream(request)) {
          started = true;
          yield chunk;
        }
        return;
      } catch (error) {
        if (started || !this.shouldFallBack(error, i)) throw error;
      }
    }
  }

  private shouldFallBack(error: unknown, index: number): boolean {
    const next = this.models[index + 1];
    if (!next || !isAiError(error) || !error.retryable) return false;
    this.onFallback?.({ failed: this.models[index]!.info, next: next.info, error });
    return true;
  }
}
