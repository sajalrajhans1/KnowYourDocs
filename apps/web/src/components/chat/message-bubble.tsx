'use client';

import { type Citation } from '@kb/shared';
import { AlertCircle, ChevronDown, FileText } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Markdown } from '@/components/markdown';
import { type UiMessage } from '@/hooks/use-chat';
import { cn } from '@/lib/utils';

const CITE_RE = /\[(\d{1,2})\](?!\()/g;

/** Turns "[2]" markers into links the markdown renderer can intercept. */
function linkCitations(text: string, sources: Citation[]): string {
  const valid = new Set(sources.map((s) => s.index));
  return text.replace(CITE_RE, (match, n: string) =>
    valid.has(Number(n)) ? `[${n}](#cite-${n})` : match,
  );
}

export function MessageBubble({ message }: { message: UiMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2.5 text-sm whitespace-pre-wrap text-white dark:bg-zinc-100 dark:text-zinc-900">
          {message.content}
        </div>
      </div>
    );
  }
  return <AssistantMessage message={message} />;
}

function AssistantMessage({ message }: { message: UiMessage }) {
  const cited = useMemo(() => {
    const used = new Set([...message.content.matchAll(CITE_RE)].map((m) => Number(m[1])));
    return message.sources.filter((s) => used.has(s.index));
  }, [message.content, message.sources]);

  const byIndex = useMemo(
    () => new Map(message.sources.map((s) => [s.index, s])),
    [message.sources],
  );
  const thinking = message.pending && !message.content;

  return (
    <div className="flex flex-col gap-2">
      {thinking ? (
        <div className="flex items-center gap-1.5 py-2 text-sm text-zinc-500">
          <span className="flex gap-1">
            {[0, 150, 300].map((delay) => (
              <span
                key={delay}
                className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400"
                style={{ animationDelay: `${delay}ms` }}
              />
            ))}
          </span>
          {message.sources.length > 0
            ? `Reading ${message.sources.length} passages from your documents…`
            : 'Searching your documents…'}
        </div>
      ) : (
        message.content && (
          <Markdown
            components={{
              a: ({ href, children }) => {
                const n = href?.startsWith('#cite-') ? Number(href.slice(6)) : null;
                const source = n ? byIndex.get(n) : undefined;
                if (!source) {
                  return (
                    <a href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  );
                }
                return (
                  <Link
                    href={`/documents/${source.documentId}`}
                    title={`${source.documentTitle}${source.heading ? ` › ${source.heading}` : ''}\n\n${source.snippet}`}
                    className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-zinc-200 px-1 align-text-top text-[10px] font-semibold text-zinc-700 no-underline hover:bg-zinc-900 hover:text-white dark:bg-zinc-700 dark:text-zinc-200"
                  >
                    {n}
                  </Link>
                );
              },
            }}
          >
            {linkCitations(message.content, message.sources) + (message.pending ? ' ▍' : '')}
          </Markdown>
        )
      )}

      {message.error && (
        <div className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400">
          <AlertCircle className="h-4 w-4" /> {message.error}
        </div>
      )}

      {!message.pending && cited.length > 0 && <Sources sources={cited} />}
    </div>
  );
}

function Sources({ sources }: { sources: Citation[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-sm">
      <button
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
      >
        {sources.length} {sources.length === 1 ? 'source' : 'sources'}
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {sources.map((s) => (
            <li
              key={s.chunkId}
              className="rounded-lg border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <Link
                href={`/documents/${s.documentId}`}
                className="flex items-center gap-1.5 text-xs font-medium hover:underline"
              >
                <span className="flex h-4 min-w-4 items-center justify-center rounded bg-zinc-200 px-1 text-[10px] dark:bg-zinc-700">
                  {s.index}
                </span>
                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                {s.documentTitle}
                {s.heading && <span className="font-normal text-zinc-400">› {s.heading}</span>}
                <span className="ml-auto font-normal text-zinc-400">
                  {Math.round(s.similarity * 100)}% match
                </span>
              </Link>
              <p className="mt-1.5 line-clamp-4 text-xs whitespace-pre-wrap text-zinc-500">
                {s.snippet}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
