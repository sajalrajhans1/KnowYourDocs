import { Controller, Get, Inject } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { type ChatModel, type EmbeddingModel } from '@kb/ai';
import { Public } from '../auth/auth';
import { CHAT_MODEL, EMBEDDING_MODEL } from '../ai/ai.module';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(CHAT_MODEL) private readonly chat: ChatModel,
    @Inject(EMBEDDING_MODEL) private readonly embedding: EmbeddingModel,
  ) {}

  @Get()
  @Public()
  @SkipThrottle()
  check() {
    return { status: 'ok', ai: { chat: this.chat.info.id, embedding: this.embedding.info.id } };
  }
}
