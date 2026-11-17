import { Controller, Get, Global, Logger, Module } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { createAiModels, type AiModels, type ChatModel, type EmbeddingModel } from '@kb/ai';
import { type ModelsResponse } from '@kb/shared';
import { Public } from '../auth/auth';
import { AI_MODELS, CHAT_MODEL, EMBEDDING_MODEL } from './ai.tokens';
import { ChatModelRegistry } from './chat-model-registry';

export { AI_MODELS, CHAT_MODEL, EMBEDDING_MODEL } from './ai.tokens';

/** Public so the model picker can render before anyone signs in. */
@Controller('models')
class ModelsController {
  constructor(private readonly registry: ChatModelRegistry) {}

  @Get()
  @Public()
  @SkipThrottle()
  list(): ModelsResponse {
    return this.registry.list();
  }
}

@Global()
@Module({
  controllers: [ModelsController],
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
        const { fallbackModels, selectableModels } = models.config.chat;
        logger.log(
          `chat=${models.chat.info.id} selectable=[${selectableModels.map((m) => m.id).join(', ')}]` +
            `${fallbackModels.length ? ` fallbacks=[${fallbackModels.join(', ')}]` : ''} ` +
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
    ChatModelRegistry,
  ],
  exports: [AI_MODELS, CHAT_MODEL, EMBEDDING_MODEL, ChatModelRegistry],
})
export class AiModule {}
