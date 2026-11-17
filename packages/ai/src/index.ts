import { loadAiConfig, type AiConfig, type ChatModelConfig } from './config';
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
  /** The default chat model (`AI_CHAT_MODEL`). */
  chat: ChatModel;
  /** Every user-selectable chat model, keyed by model id (`AI_CHAT_MODELS`). */
  chatModels: ReadonlyMap<string, ChatModel>;
  embedding: EmbeddingModel;
  config: AiConfig;
}

export interface CreateAiModelsOptions extends AdapterOptions {
  /** Called when a chat chain skips an overloaded model (for logging/metrics). */
  onChatFallback?: (event: FallbackEvent) => void;
}

/** Single entry point: environment in, ready-to-use models out. */
export function createAiModels(
  env: Record<string, string | undefined>,
  options: CreateAiModelsOptions = {},
): AiModels {
  const config = loadAiConfig(env);

  const chatModels = new Map(
    config.chat.selectableModels.map(({ id }) => [id, buildChatChain(config.chat, id, options)]),
  );

  return {
    config,
    chat: chatModels.get(config.chat.model)!,
    chatModels,
    embedding: new OpenAICompatibleEmbeddingModel(config.embedding, options),
  };
}

/** The chosen model first, then the configured fallbacks (minus itself). */
function buildChatChain(
  base: ChatModelConfig,
  model: string,
  options: CreateAiModelsOptions,
): ChatModel {
  const create = (m: string): ChatModel =>
    new OpenAICompatibleChatModel({ ...base, model: m }, options);
  const fallbacks = base.fallbackModels.filter((m) => m !== model).map(create);
  const primary = create(model);
  return fallbacks.length
    ? new FallbackChatModel([primary, ...fallbacks], options.onChatFallback)
    : primary;
}
