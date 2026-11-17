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
  const streamingRef = useRef(false);
  /**
   * Bumped whenever this view stops owning the in-flight answer (another chat
   * opened, the page left). The request keeps running so the server still saves
   * the full answer, but its updates no longer touch this view.
   */
  const generation = useRef(0);

  // Switching conversations: show its history and let any in-flight answer
  // finish in the background (it is saved server-side and shows up on return).
  useEffect(() => {
    generation.current++;
    streamingRef.current = false;
    setStreaming(false);
    setActiveId(conversationId);
    setMessages(initialMessages ?? []);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on a conversation switch
  }, [conversationId]);

  // Fresh history from the server (first load, or after returning to the chat).
  // Never while an answer is streaming: that would wipe the answer in progress.
  useEffect(() => {
    if (initialMessages && !streamingRef.current) setMessages(initialMessages);
  }, [initialMessages]);

  // Leaving the page detaches the answer instead of cancelling it.
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const send = useCallback(
    async (text: string, options: { documentIds?: string[]; model?: string } = {}) => {
      const content = text.trim();
      if (!content || streamingRef.current) return;

      const gen = generation.current;
      const owned = () => generation.current === gen;
      const patch = (id: string, update: (m: UiMessage) => UiMessage) => {
        if (owned()) setMessages((list) => list.map((m) => (m.id === id ? update(m) : m)));
      };

      const user = draft('user', content);
      const assistant = { ...draft('assistant', ''), pending: true };
      setMessages((list) => [...list, user, assistant]);
      streamingRef.current = true;
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;
      let assistantId = assistant.id;
      let streamConversationId = activeId;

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
              streamConversationId = event.conversationId;
              patch(user.id, (m) => ({ ...m, id: event.userMessageId }));
              patch(assistantId, (m) => ({ ...m, sources: event.sources }));
              if (!activeId && owned()) {
                setActiveId(event.conversationId);
                // Update the URL without remounting the page mid-stream. Keep the
                // query string so a document scope (?doc=) survives.
                window.history.replaceState(
                  null,
                  '',
                  `/chat/${event.conversationId}${window.location.search}`,
                );
              }
              // The sidebar list only; the open chat's history is refreshed when the answer ends.
              void qc.invalidateQueries({ queryKey: keys.conversations, exact: true });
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
        if (!aborted && error instanceof ApiError && owned()) {
          setMessages((list) => list.filter((m) => m.id !== user.id));
        }
      } finally {
        patch(assistantId, (m) => ({ ...m, pending: false }));
        if (owned()) {
          streamingRef.current = false;
          setStreaming(false);
        }
        if (abortRef.current === controller) abortRef.current = null;
        // Whoever opens this chat next (this view, or a later visit) loads the saved answer.
        if (streamConversationId) {
          void qc.invalidateQueries({
            queryKey: keys.conversation(streamConversationId),
            exact: true,
          });
        }
      }
    },
    [activeId, qc],
  );

  const stop = useCallback(() => abortRef.current?.abort(), []);

  const reset = useCallback(() => {
    abortRef.current?.abort();
    generation.current++;
    streamingRef.current = false;
    setStreaming(false);
    setActiveId(undefined);
    setMessages([]);
  }, []);

  return { messages, send, stop, reset, isStreaming, conversationId: activeId };
}
