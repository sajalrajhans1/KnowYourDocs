'use client';

import { type ChatMessageDto, noDocumentsReply } from '@kb/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from '@/lib/api';
import { AccountRequiredError } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase/client';
import { keys } from '@/lib/queries';

export interface UiMessage extends ChatMessageDto {
  /** Assistant message still streaming. */
  pending?: boolean;
  error?: string;
}

const draft = (role: UiMessage['role'], content: string): UiMessage => ({
  id: `local-${crypto.randomUUID()}`,
  role,
  content,
  sources: [],
  model: null,
  promptTokens: null,
  completionTokens: null,
  createdAt: new Date().toISOString(),
});

/**
 * Owns the message list of the open conversation and drives the streaming
 * request. Server state (conversation list) stays in TanStack Query; the
 * in-flight stream is local UI state.
 */
export function useChat(
  conversationId: string | undefined,
  initialMessages: ChatMessageDto[] | undefined,
) {
  const qc = useQueryClient();
  const [messages, setMessages] = useState<UiMessage[]>(initialMessages ?? []);
  const [activeId, setActiveId] = useState(conversationId);
  const [isStreaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  // Switching conversations: load its history and cancel any in-flight answer.
  useEffect(() => {
    abortRef.current?.abort();
    setActiveId(conversationId);
    setMessages(initialMessages ?? []);
  }, [conversationId, initialMessages]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const patch = (id: string, update: (m: UiMessage) => UiMessage) =>
    setMessages((list) => list.map((m) => (m.id === id ? update(m) : m)));

  const send = useCallback(
    async (text: string, options: { documentIds?: string[]; model?: string } = {}) => {
      const content = text.trim();
      if (!content || isStreaming) return;

      const user = draft('user', content);
      const assistant = { ...draft('assistant', ''), pending: true };
      setMessages((list) => [...list, user, assistant]);
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let assistantId = assistant.id;

      // Visitors without a session have no documents, so there is nothing to
      // search: answer locally instead of creating an account or asking them to.
      const answerWithoutDocuments = async () => {
        await new Promise((r) => setTimeout(r, 600));
        patch(assistantId, (m) => ({ ...m, content: noDocumentsReply(content) }));
      };

      try {
        const { data } = await getSupabase().auth.getSession();
        if (!data.session) return await answerWithoutDocuments();

        for await (const event of api.chat(
          {
            conversationId: activeId,
            message: content,
            documentIds: options.documentIds,
            model: options.model,
          },
          controller.signal,
        )) {
          switch (event.type) {
            case 'meta':
              patch(user.id, (m) => ({ ...m, id: event.userMessageId }));
              patch(assistantId, (m) => ({ ...m, sources: event.sources }));
              if (!activeId) {
                setActiveId(event.conversationId);
                // Update the URL without remounting the page mid-stream. Keep the
                // query string so a document scope (?doc=) survives.
                window.history.replaceState(
                  null,
                  '',
                  `/chat/${event.conversationId}${window.location.search}`,
                );
              }
              void qc.invalidateQueries({ queryKey: keys.conversations });
              break;
            case 'delta':
              patch(assistantId, (m) => ({ ...m, content: m.content + event.text }));
              break;
            case 'done':
              patch(assistantId, () => event.message);
              assistantId = event.message.id;
              break;
            case 'error':
              patch(assistantId, (m) => ({ ...m, pending: false, error: event.message }));
              break;
          }
        }
      } catch (error) {
        if (error instanceof AccountRequiredError) return await answerWithoutDocuments();
        const aborted = error instanceof DOMException && error.name === 'AbortError';
        patch(assistantId, (m) => ({
          ...m,
          pending: false,
          error: aborted
            ? undefined
            : error instanceof ApiError
              ? error.message
              : 'Something went wrong. Please try again.',
        }));
        // A request rejected before streaming never stored the user message: drop the
        // optimistic copy so the transcript matches the server.
        if (!aborted && error instanceof ApiError) {
          setMessages((list) => list.filter((m) => m.id !== user.id));
        }
      } finally {
        patch(assistantId, (m) => ({ ...m, pending: false }));
        setStreaming(false);
        abortRef.current = null;
      }
    },
    [activeId, isStreaming, qc],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    setActiveId(undefined);
    setMessages([]);
  }, []);

  return { messages, send, stop, reset, isStreaming, conversationId: activeId };
}
