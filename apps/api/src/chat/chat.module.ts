import { Module } from '@nestjs/common';
import { AiSettingsModule } from '../ai-settings/ai-settings.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { ConversationsService } from './conversations.service';
import { RetrievalService } from './retrieval.service';

@Module({
  imports: [AiSettingsModule],
  controllers: [ChatController],
  providers: [ChatService, ConversationsService, RetrievalService],
})
export class ChatModule {}
