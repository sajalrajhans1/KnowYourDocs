import { Controller, DefaultValuePipe, Get, Inject, ParseIntPipe, Query } from '@nestjs/common';
import { type ChatModel, type EmbeddingModel } from '@kb/ai';
import { type UsageSummary } from '@kb/shared';
import { Auth, type AuthContext } from '../auth/auth';
import { CHAT_MODEL, EMBEDDING_MODEL } from '../ai/ai.module';
import { unwrap } from '../supabase/db';

interface UsageRow {
  day: string;
  model: string;
  messages: number;
  prompt_tokens: number;
  completion_tokens: number;
}

@Controller('usage')
export class UsageController {
  constructor(
    @Inject(CHAT_MODEL) private readonly chat: ChatModel,
    @Inject(EMBEDDING_MODEL) private readonly embedding: EmbeddingModel,
  ) {}

  @Get()
  async summary(
    @Auth() { db }: AuthContext,
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
  ): Promise<UsageSummary> {
    const rows = unwrap(await db.rpc('usage_summary', { p_days: days })) as UsageRow[];
    const byDay = rows.map((r) => ({
      day: r.day,
      model: r.model,
      messages: Number(r.messages),
      promptTokens: Number(r.prompt_tokens),
      completionTokens: Number(r.completion_tokens),
    }));
    return {
      days,
      totals: byDay.reduce(
        (t, d) => ({
          messages: t.messages + d.messages,
          promptTokens: t.promptTokens + d.promptTokens,
          completionTokens: t.completionTokens + d.completionTokens,
        }),
        { messages: 0, promptTokens: 0, completionTokens: 0 },
      ),
      byDay,
      providers: { chat: this.chat.info.id, embedding: this.embedding.info.id },
    };
  }
}
