import { z } from 'zod';

export const CHAT_LIMITS = {
  messageMax: 4_000,
} as const;

export const chatRequestSchema = z.object({
  /** Omit to start a new conversation. */
  conversationId: z.uuid().optional(),
  message: z.string().trim().min(1, 'Message is required').max(CHAT_LIMITS.messageMax),
  /** Optionally restrict retrieval to these documents. */
  documentIds: z.array(z.uuid()).max(50).optional(),
  /** One of the ids from `GET /api/models`; omit for the server default. */
  model: z.string().trim().min(1).max(120).optional(),
});
export type ChatRequest = z.output<typeof chatRequestSchema>;

export const renameConversationSchema = z.object({
  title: z.string().trim().min(1).max(200),
});
export type RenameConversationBody = z.output<typeof renameConversationSchema>;

export const pinConversationSchema = z.object({ pinned: z.boolean() });
export type PinConversationBody = z.output<typeof pinConversationSchema>;

/** A retrieved chunk that was placed in the prompt; `index` matches the [n] marker. */
export interface Citation {
  index: number;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  snippet: string;
  heading: string | null;
  similarity: number;
}

export type MessageRole = 'user' | 'assistant';

export interface ChatMessageDto {
  id: string;
  role: MessageRole;
  content: string;
  sources: Citation[];
  model: string | null;
  promptTokens: number | null;
  completionTokens: number | null;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** When the user pinned it; null when not pinned. */
  pinnedAt: string | null;
}

export interface ConversationDetail extends ConversationSummary {
  messages: ChatMessageDto[];
}

/**
 * Server-Sent Events emitted by `POST /api/chat`, in order:
 *   meta -> delta* -> done   (or `error` at any point)
 */
export type ChatStreamEvent =
  | {
      type: 'meta';
      conversationId: string;
      conversationTitle: string;
      userMessageId: string;
      sources: Citation[];
    }
  | { type: 'delta'; text: string }
  | { type: 'done'; message: ChatMessageDto }
  | { type: 'error'; code: string; message: string };

/** `GET /api/models`: the chat models a user may pick. */
export interface ChatModelOption {
  id: string;
  label: string;
}

export interface ModelsResponse {
  defaultModel: string;
  models: ChatModelOption[];
}
