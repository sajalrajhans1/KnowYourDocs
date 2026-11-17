import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { type AiModels, type ChatModel } from '@kb/ai';
import { type ModelsResponse } from '@kb/shared';
import { AI_MODELS } from './ai.tokens';

/**
 * The chat models end users may choose from. Clients send a model id; only ids
 * in the configured allow-list (`AI_CHAT_MODELS`) are accepted, so a request
 * can never point the server at an arbitrary (expensive) model.
 */
@Injectable()
export class ChatModelRegistry {
  constructor(@Inject(AI_MODELS) private readonly ai: AiModels) {}

  list(): ModelsResponse {
    return {
      defaultModel: this.ai.config.chat.model,
      models: this.ai.config.chat.selectableModels,
    };
  }

  /** The requested model, or the default when none is given. */
  resolve(modelId?: string): ChatModel {
    if (!modelId) return this.ai.chat;
    const model = this.ai.chatModels.get(modelId);
    if (!model) {
      throw new BadRequestException({
        code: 'unknown_model',
        message: `Model "${modelId}" is not available. Choose one from GET /api/models.`,
      });
    }
    return model;
  }
}
