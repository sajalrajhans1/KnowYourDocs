import { Injectable, Logger } from '@nestjs/common';
import { type ChatMessage, type ChatModel, isAiError } from '@kb/ai';
import { buildRagMessages, buildRetrievalQuery } from '@kb/rag';
import {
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

/** Everything needed to stream an answer, resolved before any bytes are sent. */
export interface PreparedTurn {
  conversation: ConversationSummary;
  userMessage: ChatMessageDto;
  citations: Citation[];
  prompt: ChatMessage[];
  /** The model the user picked (or the default), resolved against the allow-list. */
  model: ChatModel;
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
    // Reject an unknown model before doing any work.
    const { model, keySource } = await this.aiSettings.resolveChatModel(auth, request.model);
    const existing = request.conversationId
      ? await this.conversations.getSummary(auth, request.conversationId)
      : null;
    const history: ChatMessage[] = existing
      ? await this.conversations.recentMessages(auth, existing.id, HISTORY_MESSAGES)
      : [];

    const chunks = await this.retrieval.retrieve(
      auth,
      buildRetrievalQuery(request.message, history),
      {
        documentIds: request.documentIds,
        signal,
      },
    );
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
    });

    return { conversation, userMessage, citations, prompt, model, keySource };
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

    let answer = '';
    try {
      for await (const chunk of turn.model.stream({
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
            model: turn.model.info.id,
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
