'use client';

import { FileText, KeyRound, Loader2, PenLine, Plus, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { CHAT_LIMITS } from '@kb/shared';
import { PromptInput } from '@/components/ui/ai-chat-input';
import { preloadMarkdown } from '@/components/markdown-lazy';
import { ErrorNote, Spinner } from '@/components/ui/primitives';
import { useChat } from '@/hooks/use-chat';
import { useFileUpload } from '@/hooks/use-file-upload';
import { useAuth } from '@/lib/auth';
import { pickGreeting } from '@/lib/greeting';
import { firstName } from '@/lib/profile';
import { useAiSettings, useConversation, useDocument, useDocuments } from '@/lib/queries';
import { cn } from '@/lib/utils';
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
  const searchParams = useSearchParams();
  const scopedDocId = searchParams.get('doc') ?? undefined;
  // A suggested first question (from onboarding), pre-filled but not sent.
  const suggested = searchParams.get('q') ?? '';
  const { data: scopedDoc } = useDocument(scopedDocId);
  const { modelId, models, select } = useSelectedModel();
  const { data: aiSettings } = useAiSettings();
  const ownKey = aiSettings?.own;
  // "+" in the input: upload a file, then scope this chat to it.
  const fileUpload = useFileUpload({
    onUploaded: (doc) => router.replace(`${pathname}?doc=${doc.id}`),
  });

  const conversation = useConversation(conversationId);
  const chat = useChat(conversationId, conversation.data?.messages);

  // "New chat" pressed while a freshly created conversation is open: start over.
  const { reset, conversationId: activeId, isStreaming } = chat;
  useEffect(() => {
    if (pathname === '/' && activeId && !conversationId && !isStreaming) reset();
  }, [pathname, activeId, conversationId, isStreaming, reset]);

  // Answers render markdown: fetch that chunk while the visitor is still typing.
  useEffect(preloadMarkdown, []);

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
    void chat.send(text, {
      documentIds: scopedDocId ? [scopedDocId] : undefined,
      model: modelId,
    });

  const placeholder = scopedDoc
    ? `Ask about “${scopedDoc.title}”`
    : 'Ask anything about your documents';

  // Always-visible "+" at the left of the input: upload a file to ask about.
  const attach = (
    <>
      <input {...fileUpload.input} />
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={fileUpload.openPicker}
        disabled={fileUpload.isUploading}
        aria-label="Upload a file to ask about"
        title="Upload a PDF, TXT or Markdown file"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-hover hover:text-zinc-100 disabled:opacity-50"
      >
        {fileUpload.isUploading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Plus className="h-4 w-4" />
        )}
      </button>
    </>
  );

  // Bottom-left of the open input: attach a file, the model picker, and the
  // document scope if any.
  const scopedIndexing =
    scopedDoc?.ingestionStatus === 'pending' || scopedDoc?.ingestionStatus === 'processing';
  const hint = (
    <div className="flex min-w-0 items-center gap-1">
      {ownKey ? (
        <Link
          href="/settings"
          title="Answering with your own API key"
          className="flex h-8 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-hover hover:text-zinc-100"
        >
          <KeyRound className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate">Your key · {ownKey.model}</span>
        </Link>
      ) : (
        <ModelPicker modelId={modelId} models={models} onSelect={select} />
      )}
      {scopedDocId && (
        <span className="flex min-w-0 items-center gap-1.5 border-l border-line pl-2.5 text-zinc-400">
          <FileText className="h-3.5 w-3.5 shrink-0" />
          <Link
            href={`/documents/${scopedDocId}`}
            className="truncate font-medium text-zinc-200 hover:underline"
          >
            {scopedDoc?.title ?? 'this document'}
          </Link>
          {scopedIndexing && (
            <span className="flex shrink-0 items-center gap-1 text-zinc-500">
              <Loader2 className="h-3 w-3 animate-spin" /> indexing…
            </span>
          )}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => router.replace(pathname)}
            className="shrink-0 rounded p-0.5 hover:bg-hover"
            aria-label="Search all documents"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      )}
    </div>
  );

  if (chat.messages.length === 0) {
    return (
      <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 pb-24">
        <HeroGlow />
        <div className="relative w-full max-w-[720px]">
          <Greeting />
          <div
            className="enter-up flex justify-center"
            style={{ '--enter-delay': '140ms' } as React.CSSProperties}
          >
            <PromptInput
              key={suggested}
              defaultValue={suggested}
              onSubmit={send}
              onStop={chat.stop}
              isStreaming={chat.isStreaming}
              placeholder={placeholder}
              hint={hint}
              leading={attach}
              maxLength={CHAT_LIMITS.messageMax}
            />
          </div>
          <DocumentsHint onUpload={fileUpload.openPicker} isUploading={fileUpload.isUploading} />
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
        <PromptInput
          onSubmit={send}
          onStop={chat.stop}
          isStreaming={chat.isStreaming}
          placeholder={placeholder}
          hint={hint}
          leading={attach}
          maxLength={CHAT_LIMITS.messageMax}
          collapsedWidth={768}
          expandedWidth={768}
        />
        <p className="pt-2 pb-1 text-center text-[11px] text-zinc-500">
          Answers come from your documents and can still be wrong. Check the sources.
        </p>
      </div>
    </div>
  );
}

/** A soft blue aurora behind the hero, echoing the brand reference. */
function HeroGlow() {
  return (
    <div aria-hidden className="enter-fade pointer-events-none absolute inset-0">
      <div className="absolute bottom-[-30%] left-1/2 h-[70%] w-[120%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(75_139_245/0.16),transparent)]" />
      <div className="absolute top-[-20%] left-[-10%] h-[50%] w-[50%] rounded-full bg-[radial-gradient(closest-side,rgb(150_160_255/0.06),transparent)]" />
    </div>
  );
}

/** Nudges new visitors to add something to ask about: write a document or upload one. */
function DocumentsHint({ onUpload, isUploading }: { onUpload: () => void; isUploading: boolean }) {
  const { hasSession, viewer } = useAuth();
  const { data: documents, isLoading } = useDocuments({});
  const hasDocuments = Boolean(documents?.length);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (viewer === 'loading' || (hasSession && (isLoading || hasDocuments))) {
    return <div className="h-10" />;
  }

  const option =
    'flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-hover focus-visible:bg-hover outline-none';

  return (
    <div
      className="enter-up mt-6 flex justify-center"
      style={{ '--enter-delay': '280ms' } as React.CSSProperties}
    >
      <div ref={ref} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={open}
          className={cn(
            'flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition-colors',
            open
              ? 'border-zinc-600 text-zinc-50'
              : 'border-line text-zinc-300 hover:border-zinc-600 hover:text-zinc-50',
          )}
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin text-accent" />
          ) : (
            <Plus className={cn('h-4 w-4 text-accent transition-transform', open && 'rotate-45')} />
          )}
          Add your first document. Answers come from what you add.
        </button>

        {open && (
          <div
            role="menu"
            className="menu-pop absolute top-full left-1/2 z-20 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-line bg-raised p-1.5 shadow-2xl shadow-black/40"
            style={{ transformOrigin: 'top center' }}
          >
            <Link
              href="/documents/new"
              role="menuitem"
              onClick={() => setOpen(false)}
              className={option}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <PenLine className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-medium text-zinc-50">Make a document</span>
                <span className="block text-xs text-zinc-400">Type or paste your own text</span>
              </span>
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onUpload();
              }}
              className={option}
            >
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <Upload className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-medium text-zinc-50">Upload a document</span>
                <span className="block text-xs text-zinc-400">
                  PDF, TXT or Markdown, up to 10 MB
                </span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Time-of-day greeting. Picked after mount so it uses the visitor's own clock;
 * an invisible placeholder holds the same height so nothing shifts when it appears.
 */
function Greeting() {
  const { viewer, user } = useAuth();
  const name = firstName(user);
  const [text, setText] = useState<string | null>(null);

  // Wait until we know who it is, so a named greeting doesn't replace a plain one.
  useEffect(() => {
    if (viewer !== 'loading') setText(pickGreeting({ name }));
  }, [viewer, name]);

  return (
    <h1
      className={cn(
        'mb-8 text-center font-serif text-[28px] leading-tight font-normal text-zinc-50 transition-opacity duration-300 sm:text-[32px]',
        text ? 'enter-up opacity-100' : 'opacity-0',
      )}
    >
      {text ?? 'What do you want to know?'}
    </h1>
  );
}
