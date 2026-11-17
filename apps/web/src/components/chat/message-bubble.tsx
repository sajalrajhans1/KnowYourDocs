'use client';

import { type Citation } from '@kb/shared';
import { AlertCircle, ChevronDown, FileText } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { LazyMarkdown as Markdown } from '@/components/markdown-lazy';
import { type UiMessage } from '@/hooks/use-chat';
import { useSmoothText } from '@/hooks/use-smooth-text';
import { cn } from '@/lib/utils';

const CITE_RE = /\[(\d{1,2})\](?!\()/g;

/** Turns "[2]" markers into links the markdown renderer can intercept. */
function linkCitations(text: string, sources: Citation[]): string {
  const valid = new Set(sources.map((s) => s.index));
  return placePunctuationBeforeCitations(text).replace(CITE_RE, (match, n: string) =>
    valid.has(Number(n)) ? `[${n}](#cite-${n})` : match,
  );
}

/**
 * "the dashboard [1][3]." -> "the dashboard. [1][3]": footnote style. Otherwise
 * the line can break between the last chip and the full stop, stranding it.
 */
const CITATION_GROUP_THEN_PUNCT = /((?:[ \t]*\[\d{1,2}\])+)([.,;:!?])(?=[ \t\n]|$)/g;

export function placePunctuationBeforeCitations(text: string): string {
  return text.replace(
    CITATION_GROUP_THEN_PUNCT,
    (_, group: string, punct: string) => `${punct} ${group.trim()}`,
  );
}

export function MessageBubble({ message }: { message: UiMessage }) {
  if (message.role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="animate-fade-up max-w-[80%] rounded-3xl bg-hover px-5 py-2.5 text-[15px] leading-6 whitespace-pre-wrap text-zinc-50">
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
  // Smooth, word-by-word reveal while the answer streams in.
  const shown = useSmoothText(message.content, Boolean(message.pending));
  const revealing = Boolean(message.pending) || shown.length < message.content.length;
  const thinking = message.pending && !shown;

  return (
    <div className="flex flex-col gap-3">
      {thinking ? (
        <ThinkingIndicator
          label={
            message.sources.length > 0
              ? `Reading ${message.sources.length} ${message.sources.length === 1 ? 'passage' : 'passages'} from your documents`
              : 'Searching your documents'
          }
        />
      ) : (
        shown && (
          <Markdown
            className="prose-answer"
            streaming={revealing}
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
                    className="mx-0.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-soft px-1 align-[2px] font-sans text-[10.5px] font-semibold text-accent no-underline transition-colors hover:bg-accent hover:text-white"
                  >
                    {n}
                  </Link>
                );
              },
            }}
          >
            {linkCitations(shown, message.sources)}
          </Markdown>
        )
      )}

      {message.error && (
        <div className="flex items-center gap-2 text-sm text-red-400">
          <AlertCircle className="h-4 w-4" /> {message.error}
        </div>
      )}

      {!revealing && cited.length > 0 && <Sources sources={cited} />}
    </div>
  );
}

function Sources({ sources }: { sources: Citation[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="text-sm">
      <button
        onClick={() => setOpen(!open)}
        className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-medium text-zinc-400 transition-colors hover:border-zinc-600 hover:text-zinc-100"
      >
        {sources.length} {sources.length === 1 ? 'source' : 'sources'}
        <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-2 space-y-2">
          {sources.map((s) => (
            <li
              key={s.chunkId}
              className="animate-fade-up rounded-xl border border-line bg-raised p-3.5"
            >
              <Link
                href={`/documents/${s.documentId}`}
                className="flex items-center gap-1.5 text-xs font-medium text-zinc-100 hover:underline"
              >
                <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-accent-soft px-1 text-[10.5px] font-semibold text-accent">
                  {s.index}
                </span>
                <FileText className="h-3.5 w-3.5 text-zinc-400" />
                {s.documentTitle}
                {s.heading && <span className="font-normal text-zinc-400">› {s.heading}</span>}
                <span className="ml-auto font-normal text-zinc-400">
                  {Math.round(s.similarity * 100)}% match
                </span>
              </Link>
              <p className="mt-2 line-clamp-4 text-xs leading-relaxed whitespace-pre-wrap text-zinc-400">
                {s.snippet}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * "Thinking" state: a 3×3 grid of dots with a soft wave of light sweeping
 * diagonally across it, like a page being scanned, next to a label with a
 * gentle shimmer. CSS only (see globals.css); each dot's delay is set by its
 * diagonal (row + column), which is what makes the wave travel.
 */
function ThinkingIndicator({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2.5 py-1" role="status" aria-live="polite">
      <span className="thinking-dots" aria-hidden="true">
        {Array.from({ length: 9 }, (_, i) => (
          <span
            key={i}
            style={{ '--dot-delay': `${(Math.floor(i / 3) + (i % 3)) * 110}ms` } as React.CSSProperties}
          />
        ))}
      </span>
      <span className="thinking-shimmer text-sm">{label}</span>
    </div>
  );
}
