import { Global, Logger, Module } from '@nestjs/common';
import { createAiModels, type AiModels, type ChatModel, type EmbeddingModel } from '@kb/ai';

/**
 * DI tokens. Services inject the *interfaces* (`ChatModel`, `EmbeddingModel`) via
 * these tokens and never learn which provider is behind them.
 */
export const AI_MODELS = Symbol('AI_MODELS');
export const CHAT_MODEL = Symbol('CHAT_MODEL');
export const EMBEDDING_MODEL = Symbol('EMBEDDING_MODEL');

@Global()
@Module({
  providers: [
    {
      provide: AI_MODELS,
      // ConfigModule has already loaded the root .env into process.env.
      useFactory: (): AiModels => {
        const logger = new Logger('AI');
        const models = createAiModels(process.env, {
          onChatFallback: ({ failed, next, error }) =>
            logger.warn(`${failed.id} unavailable (${error.kind}); falling back to ${next.id}`),
        });
        const fallbacks = models.config.chat.fallbackModels;
        logger.log(
          `chat=${models.chat.info.id}${fallbacks.length ? ` (fallbacks: ${fallbacks.join(', ')})` : ''} ` +
            `embedding=${models.embedding.info.id}`,
        );
        return models;
      },
    },
    { provide: CHAT_MODEL, useFactory: (m: AiModels): ChatModel => m.chat, inject: [AI_MODELS] },
    {
      provide: EMBEDDING_MODEL,
      useFactory: (m: AiModels): EmbeddingModel => m.embedding,
      inject: [AI_MODELS],
    },
  ],
  exports: [CHAT_MODEL, EMBEDDING_MODEL],
})
export class AiModule {}
