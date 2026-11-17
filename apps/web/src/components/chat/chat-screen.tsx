'use client';

import { FileText, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { ErrorNote, Spinner } from '@/components/ui/primitives';
import { useChat } from '@/hooks/use-chat';
import { useConversation, useDocument } from '@/lib/queries';
import { Composer } from './composer';
import { MessageBubble } from './message-bubble';

const SUGGESTIONS = [
  'Summarise my most recent notes',
  'What decisions have I written down?',
  'List any open questions or TODOs',
];

export function ChatScreen(props: { conversationId?: string }) {
  return (
    <Suspense>
      <ChatScreenInner {...props} />
    </Suspense>
  );
}

function ChatScreenInner({ conversationId }: { conversationId?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const scopedDocId = useSearchParams().get('doc') ?? undefined;
  const { data: scopedDoc } = useDocument(scopedDocId);

  const conversation = useConversation(conversationId);
  const chat = useChat(conversationId, conversation.data?.messages);

  // "New chat" pressed while a freshly created conversation is open: start over.
  const { reset, conversationId: activeId, isStreaming } = chat;
  useEffect(() => {
    if (pathname === '/chat' && activeId && !conversationId && !isStreaming) reset();
  }, [pathname, activeId, conversationId, isStreaming, reset]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const lastContent = chat.messages.at(-1)?.content;
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [chat.messages.length, lastContent]);

  if (conversationId && conversation.isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (conversation.error) {
    return (
      <div className="p-8">
        <ErrorNote>{conversation.error.message}</ErrorNote>
      </div>
    );
  }

  const send = (text: string) => void chat.send(text, scopedDocId ? [scopedDocId] : undefined);
  const empty = chat.messages.length === 0;

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-6 py-8">
          {empty ? (
            <div className="flex flex-col items-center pt-16 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 dark:bg-zinc-800">
                <Sparkles className="h-6 w-6 text-zinc-500" />
              </div>
              <h1 className="text-xl font-semibold">Ask your knowledge base</h1>
              <p className="mt-1 max-w-md text-sm text-zinc-500">
                Answers are grounded in your documents, with numbered citations you can click to
                open the source.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {chat.messages.map((m) => (
                <MessageBubble key={m.id} message={m} />
              ))}
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      <div className="border-t border-zinc-200 bg-zinc-50/80 px-6 py-4 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
        <div className="mx-auto max-w-3xl space-y-2">
          {scopedDocId && (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <FileText className="h-3.5 w-3.5" />
              Only searching
              <Link
                href={`/documents/${scopedDocId}`}
                className="font-medium text-zinc-800 hover:underline dark:text-zinc-200"
              >
                {scopedDoc?.title ?? 'this document'}
              </Link>
              <button
                onClick={() => router.replace(pathname)}
                className="rounded p-0.5 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                aria-label="Search all documents"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          )}
          <Composer
            onSend={send}
            onStop={chat.stop}
            isStreaming={chat.isStreaming}
            placeholder={
              scopedDoc ? `Ask about "${scopedDoc.title}"…` : 'Ask a question about your documents…'
            }
          />
          <p className="text-center text-[11px] text-zinc-400">
            Enter to send · Shift+Enter for a new line
          </p>
        </div>
      </div>
    </div>
  );
}
