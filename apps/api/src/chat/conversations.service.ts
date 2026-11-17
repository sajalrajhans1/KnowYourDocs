import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  type ChatMessageDto,
  type Citation,
  type ConversationDetail,
  type ConversationSummary,
  type MessageRole,
} from '@kb/shared';
import { type AuthContext } from '../auth/auth';
import { unwrap } from '../supabase/db';

interface ConversationRow {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  pinned_at?: string | null;
}

interface MessageRow {
  id: string;
  role: MessageRole;
  content: string;
  sources: Citation[];
  model: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  created_at: string;
}

const MESSAGE_COLUMNS =
  'id, role, content, sources, model, prompt_tokens, completion_tokens, created_at';
const NOT_FOUND = 'Conversation not found';
const COLUMNS = 'id, title, created_at, updated_at, pinned_at';
/** Columns before the pins migration; used so the app keeps working until it's applied. */
const LEGACY_COLUMNS = 'id, title, created_at, updated_at';
/** Postgres "undefined column" / PostgREST "column not in schema cache". */
const isMissingColumn = (error: { code?: string } | null) =>
  error?.code === '42703' || error?.code === 'PGRST204';

const toConversation = (r: ConversationRow): ConversationSummary => ({
  id: r.id,
  title: r.title,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  pinnedAt: r.pinned_at ?? null,
});

const toMessage = (r: MessageRow): ChatMessageDto => ({
  id: r.id,
  role: r.role,
  content: r.content,
  sources: r.sources ?? [],
  model: r.model,
  promptTokens: r.prompt_tokens,
  completionTokens: r.completion_tokens,
  createdAt: r.created_at,
});

export interface NewMessage {
  role: MessageRole;
  content: string;
  sources?: Citation[];
  model?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  /** Assistant answers: which key produced them (counts toward the daily limit). */
  keySource?: 'shared' | 'own';
}

/** Persistence for conversations and messages (all queries run as the user). */
@Injectable()
export class ConversationsService {
  async list({ db }: AuthContext): Promise<ConversationSummary[]> {
    const query = (columns: string) =>
      db.from('conversations').select(columns).order('updated_at', { ascending: false }).limit(100);
    let result = await query(COLUMNS);
    if (isMissingColumn(result.error)) result = await query(LEGACY_COLUMNS);
    return (unwrap(result) as unknown as ConversationRow[]).map(toConversation);
  }

  async setPinned({ db }: AuthContext, id: string, pinned: boolean): Promise<ConversationSummary> {
    const result = await db
      .from('conversations')
      .update({ pinned_at: pinned ? new Date().toISOString() : null })
      .eq('id', id)
      .select(COLUMNS)
      .single();
    if (isMissingColumn(result.error)) {
      throw new ServiceUnavailableException('Pinning needs the latest database migration.');
    }
    return toConversation(unwrap(result, NOT_FOUND) as unknown as ConversationRow);
  }

  async get(auth: AuthContext, id: string): Promise<ConversationDetail> {
    const conversation = await this.getSummary(auth, id);
    const messages = unwrap(
      await auth.db
        .from('messages')
        .select(MESSAGE_COLUMNS)
        .eq('conversation_id', id)
        .order('created_at', { ascending: true }),
    );
    return { ...conversation, messages: (messages as MessageRow[]).map(toMessage) };
  }

  async getSummary({ db }: AuthContext, id: string): Promise<ConversationSummary> {
    const row = unwrap(
      await db
        .from('conversations')
        .select(LEGACY_COLUMNS)
        .eq('id', id)
        .single(),
      NOT_FOUND,
    );
    return toConversation(row as ConversationRow);
  }

  async create({ db, userId }: AuthContext, title: string): Promise<ConversationSummary> {
    const row = unwrap(
      await db
        .from('conversations')
        .insert({ user_id: userId, title })
        .select(LEGACY_COLUMNS)
        .single(),
    );
    return toConversation(row as ConversationRow);
  }

  async rename({ db }: AuthContext, id: string, title: string): Promise<ConversationSummary> {
    const row = unwrap(
      await db
        .from('conversations')
        .update({ title })
        .eq('id', id)
        .select(LEGACY_COLUMNS)
        .single(),
      NOT_FOUND,
    );
    return toConversation(row as ConversationRow);
  }

  async remove({ db }: AuthContext, id: string): Promise<void> {
    unwrap(await db.from('conversations').delete().eq('id', id).select('id').single(), NOT_FOUND);
  }

  /** Most recent `limit` messages, returned oldest first. */
  async recentMessages({ db }: AuthContext, conversationId: string, limit: number) {
    const rows = unwrap(
      await db
        .from('messages')
        .select('role, content')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: false })
        .limit(limit),
    ) as Pick<MessageRow, 'role' | 'content'>[];
    return rows.reverse();
  }

  async addMessage(
    { db, userId }: AuthContext,
    conversationId: string,
    message: NewMessage,
  ): Promise<ChatMessageDto> {
    const row = unwrap(
      await db
        .from('messages')
        .insert({
          conversation_id: conversationId,
          user_id: userId,
          role: message.role,
          content: message.content,
          sources: message.sources ?? [],
          model: message.model ?? null,
          prompt_tokens: message.promptTokens ?? null,
          completion_tokens: message.completionTokens ?? null,
          key_source: message.keySource ?? 'shared',
        })
        .select(MESSAGE_COLUMNS)
        .single(),
    );
    // Bump the conversation so it sorts to the top of the sidebar.
    await db
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);
    return toMessage(row as MessageRow);
  }
}
