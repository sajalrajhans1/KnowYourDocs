'use client';

import { FileText, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import { ErrorNote, Spinner } from '@/components/ui/primitives';
import { useChat } from '@/hooks/use-chat';
import { useAuth } from '@/lib/auth';
import { useConversation, useDocument, useDocuments } from '@/lib/queries';
import { Composer } from './composer';
import { MessageBubble } from './message-bubble';
import { ModelPicker, useSelectedModel } from './model-picker';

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
  const { modelId, models, select } = useSelectedModel();

  const conversation = useConversation(conversationId);
  const chat = useChat(conversationId, conversation.data?.messages);

  // "New chat" pressed while a freshly created conversation is open: start over.
  const { reset, conversationId: activeId, isStreaming } = chat;
  useEffect(() => {
    if (pathname === '/' && activeId && !conversationId && !isStreaming) reset();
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
      <div className="mx-auto max-w-3xl px-6 pt-20">
        <ErrorNote>{conversation.error.message}</ErrorNote>
      </div>
    );
  }

  const send = (text: string) =>
    void chat.send(text, { documentIds: scopedDocId ? [scopedDocId] : undefined, model: modelId });

  const composer = (
    <div className="space-y-1.5">
      {scopedDocId && (
        <div className="flex items-center gap-2 px-3 text-xs text-zinc-400">
          <FileText className="h-3.5 w-3.5" />
          Only searching
          <Link
            href={`/documents/${scopedDocId}`}
            className="font-medium text-zinc-200 hover:underline"
          >
            {scopedDoc?.title ?? 'this document'}
          </Link>
          <button
            onClick={() => router.replace(pathname)}
            className="rounded p-0.5 hover:bg-hover"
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
        autoFocus
        placeholder={
          scopedDoc ? `Ask about “${scopedDoc.title}”` : 'Ask anything about your documents'
        }
      />
      <ModelPicker modelId={modelId} models={models} onSelect={select} />
    </div>
  );

  if (chat.messages.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 pb-24">
        <HeroGlow />
        <div className="relative w-full max-w-[720px]">
          <h1 className="mb-8 text-center font-serif text-[28px] leading-tight font-normal text-zinc-50 sm:text-[32px]">
            What do you want to know?
          </h1>
          {composer}
          <DocumentsHint />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-8 px-4 pt-16 pb-8 sm:px-6">
          {chat.messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}
          <div ref={bottomRef} />
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pb-3 sm:px-6">
        {composer}
        <p className="pb-1 text-center text-[11px] text-zinc-500">
          Answers come from your documents and can still be wrong. Check the sources.
        </p>
      </div>
    </div>
  );
}

/** A soft blue aurora behind the hero, echoing the brand reference. */
function HeroGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute bottom-[-30%] left-1/2 h-[70%] w-[120%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(75_139_245/0.16),transparent)]" />
      <div className="absolute top-[-20%] left-[-10%] h-[50%] w-[50%] rounded-full bg-[radial-gradient(closest-side,rgb(150_160_255/0.06),transparent)]" />
    </div>
  );
}

/** Nudges new visitors to add something to ask about. */
function DocumentsHint() {
  const { hasSession, viewer } = useAuth();
  const { data: documents, isLoading } = useDocuments({});
  const hasDocuments = Boolean(documents?.length);

  if (viewer === 'loading' || (hasSession && (isLoading || hasDocuments))) {
    return <div className="h-10" />;
  }
  return (
    <div className="mt-6 flex justify-center">
      <Link
        href="/documents/new"
        className="group flex items-center gap-2 rounded-full border border-line px-4 py-2 text-sm text-zinc-300 transition-colors hover:border-zinc-600 hover:text-zinc-50"
      >
        <Plus className="h-4 w-4 text-accent" />
        Add your first document. Answers come from what you add.
      </Link>
    </div>
  );
}
