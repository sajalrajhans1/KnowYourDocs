import { Injectable, Logger } from '@nestjs/common';
import { type ChatMessage, type ChatModel, isAiError } from '@kb/ai';
import { buildRagMessages, buildRetrievalQuery } from '@kb/rag';
import {
  classifySmallTalk,
  noDocumentsReply,
  stillIndexingReply,
  type ChatMessageDto,
  type ChatRequest,
  type ChatStreamEvent,
  type Citation,
  type ConversationSummary,
} from '@kb/shared';
import { type AuthContext } from '../auth/auth';
import { AiSettingsService, type KeySource } from '../ai-settings/ai-settings.service';
import { ConversationsService } from './conversations.service';
import { RetrievalService, toCitations } from './retrieval.service';

const HISTORY_MESSAGES = 12;
const ANSWER_TEMPERATURE = 0.2;
/** Document titles listed in the prompt so the model can suggest questions. */
const LIBRARY_TITLES = 20;

/** Everything needed to stream an answer, resolved before any bytes are sent. */
export interface PreparedTurn {
  conversation: ConversationSummary;
  userMessage: ChatMessageDto;
  citations: Citation[];
  prompt: ChatMessage[];
  /**
   * A fixed reply that needs no model (e.g. the knowledge base is empty). It
   * isn't an AI answer, so it doesn't count toward the daily limit.
   */
  fixedReply: string | null;
  /** The model the user picked (or the default), resolved against the allow-list. */
  model: ChatModel | null;
  /** Whose key answers this turn: the shared one (daily-limited) or the user's own. */
  keySource: KeySource;
}

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly aiSettings: AiSettingsService,
    private readonly retrieval: RetrievalService,
    private readonly conversations: ConversationsService,
  ) {}

  /**
   * Phase 1 — may throw (404, AI errors…) and is surfaced as a normal HTTP error.
   * Retrieval happens before anything is written, so a failed embedding call
   * doesn't leave an orphaned user message behind.
   */
  async prepare(
    auth: AuthContext,
    request: ChatRequest,
    signal: AbortSignal,
  ): Promise<PreparedTurn> {
    const library = await this.library(auth);
    const fixedReply =
      library.total === 0
        ? noDocumentsReply(request.message)
        : library.total > 0 && library.ready.length === 0 && !request.documentIds?.length
          ? stillIndexingReply(request.message)
          : null;

    // Reject an unknown model (or a spent daily limit) before doing any work.
    const { model, keySource } = fixedReply
      ? { model: null, keySource: 'shared' as const }
      : await this.aiSettings.resolveChatModel(auth, request.model);
    const existing = request.conversationId
      ? await this.conversations.getSummary(auth, request.conversationId)
      : null;
    const history: ChatMessage[] = existing
      ? await this.conversations.recentMessages(auth, existing.id, HISTORY_MESSAGES)
      : [];

    // Greetings and thanks have nothing to look up; skip the embedding call.
    const needsSearch = !fixedReply && !classifySmallTalk(request.message);
    const chunks = needsSearch
      ? await this.retrieval.retrieve(auth, buildRetrievalQuery(request.message, history), {
          documentIds: request.documentIds,
          signal,
        })
      : [];
    const citations = toCitations(chunks);

    const conversation =
      existing ?? (await this.conversations.create(auth, titleFrom(request.message)));
    const userMessage = await this.conversations.addMessage(auth, conversation.id, {
      role: 'user',
      content: request.message,
    });

    const prompt = buildRagMessages({
      question: request.message,
      context: chunks.map((c) => ({
        documentTitle: c.documentTitle,
        heading: c.heading,
        content: c.content,
      })),
      history,
      library: library.ready,
    });

    return { conversation, userMessage, citations, prompt, fixedReply, model, keySource };
  }

  /**
   * How many documents the user has, and the titles of those ready to search.
   * `total` is -1 when unknown.
   */
  private async library({ db }: AuthContext): Promise<{ total: number; ready: string[] }> {
    const [all, ready] = await Promise.all([
      db.from('documents').select('id', { count: 'exact', head: true }),
      db
        .from('documents')
        .select('title')
        .eq('ingestion_status', 'ready')
        .order('updated_at', { ascending: false })
        .limit(LIBRARY_TITLES),
    ]);
    if (all.error || ready.error) {
      // Don't block chatting on a stats query; fall back to the normal RAG path.
      this.logger.warn(`Couldn't load the library: ${(all.error ?? ready.error)!.message}`);
      return { total: -1, ready: [] };
    }
    return {
      total: all.count ?? 0,
      ready: (ready.data as { title: string }[]).map((d) => d.title),
    };
  }

  /** Phase 2 — streams the answer, then persists it with citations and token usage. */
  async *stream(
    auth: AuthContext,
    turn: PreparedTurn,
    signal: AbortSignal,
  ): AsyncGenerator<ChatStreamEvent> {
    yield {
      type: 'meta',
      conversationId: turn.conversation.id,
      conversationTitle: turn.conversation.title,
      userMessageId: turn.userMessage.id,
      sources: turn.citations,
    };

    if (turn.fixedReply || !turn.model) {
      const content = turn.fixedReply ?? '';
      yield { type: 'delta', text: content };
      const message = await this.conversations.addMessage(auth, turn.conversation.id, {
        role: 'assistant',
        content,
        model: null,
      });
      yield { type: 'done', message };
      return;
    }
    const model = turn.model;

    let answer = '';
    try {
      for await (const chunk of model.stream({
        messages: turn.prompt,
        temperature: ANSWER_TEMPERATURE,
        signal,
      })) {
        if (chunk.type === 'delta') {
          answer += chunk.text;
          yield { type: 'delta', text: chunk.text };
          continue;
        }
        const message = await this.conversations.addMessage(auth, turn.conversation.id, {
          role: 'assistant',
          content: answer,
          sources: turn.citations,
          // The model that actually answered (may be a fallback).
          model: chunk.model,
          keySource: turn.keySource,
          promptTokens: chunk.usage?.promptTokens ?? null,
          completionTokens: chunk.usage?.completionTokens ?? null,
        });
        yield { type: 'done', message };
      }
    } catch (error) {
      // Keep whatever was generated before a disconnect or provider failure.
      if (answer) {
        await this.conversations
          .addMessage(auth, turn.conversation.id, {
            role: 'assistant',
            content: `${answer}\n\n_(response interrupted)_`,
            sources: turn.citations,
            model: model.info.id,
            keySource: turn.keySource,
          })
          .catch((e: unknown) => this.logger.error('Failed to save partial answer', e));
      }
      if (isAiError(error) && error.kind === 'aborted') return;
      throw error;
    }
  }
}

function titleFrom(message: string): string {
  const oneLine = message.replace(/\s+/g, ' ').trim();
  return oneLine.length > 60 ? `${oneLine.slice(0, 57)}…` : oneLine;
}
