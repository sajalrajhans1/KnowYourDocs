import { loadAiConfig, type AiConfig } from './config';
import { FallbackChatModel, type FallbackEvent } from './fallback';
import {
  OpenAICompatibleChatModel,
  OpenAICompatibleEmbeddingModel,
  type AdapterOptions,
} from './openai-compatible';
import type { ChatModel, EmbeddingModel } from './types';

export * from './types';
export * from './errors';
export * from './providers';
export * from './config';
export * from './fallback';
export * from './openai-compatible';

export interface AiModels {
  chat: ChatModel;
  embedding: EmbeddingModel;
  config: AiConfig;
}

export interface CreateAiModelsOptions extends AdapterOptions {
  /** Called when the chat chain skips an overloaded model (for logging/metrics). */
  onChatFallback?: (event: FallbackEvent) => void;
}

/** Single entry point: environment in, ready-to-use models out. */
export function createAiModels(
  env: Record<string, string | undefined>,
  options: CreateAiModelsOptions = {},
): AiModels {
  const config = loadAiConfig(env);
  const primary = new OpenAICompatibleChatModel(config.chat, options);
  const fallbacks = config.chat.fallbackModels.map(
    (model) => new OpenAICompatibleChatModel({ ...config.chat, model }, options),
  );

  return {
    config,
    chat: fallbacks.length
      ? new FallbackChatModel([primary, ...fallbacks], options.onChatFallback)
      : primary,
    embedding: new OpenAICompatibleEmbeddingModel(config.embedding, options),
  };
}
