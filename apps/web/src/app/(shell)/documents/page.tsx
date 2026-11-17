'use client';

import { FileText, Plus, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { StatusBadge, TagPill } from '@/components/documents/status-badge';
import { Button, EmptyState, ErrorNote, Input, Spinner } from '@/components/ui/primitives';
import { useDocuments } from '@/lib/queries';
import { timeAgo } from '@/lib/utils';

export default function DocumentsPage() {
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState<string | undefined>();
  const q = useDeferredValue(search.trim()) || undefined;
  const { data: documents, isLoading, error } = useDocuments({ q, tag });

  const allTags = useMemo(
    () => [...new Set((documents ?? []).flatMap((d) => d.tags))].sort(),
    [documents],
  );
  const filtering = Boolean(q || tag);

  return (
    <div className="mx-auto max-w-4xl px-4 pt-16 pb-12 sm:px-6">
      <header className="mb-6 flex items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Your documents</h1>
          <p className="text-sm text-zinc-500">
            Everything you write here can be searched from chat.
          </p>
        </div>
        <Link href="/documents/new">
          <Button>
            <Plus className="h-4 w-4" /> New document
          </Button>
        </Link>
      </header>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search titles and content…"
            className="pl-9"
          />
        </div>
        {tag && (
          <Button variant="secondary" size="sm" onClick={() => setTag(undefined)}>
            #{tag} <X className="h-3 w-3" />
          </Button>
        )}
      </div>

      {!tag && allTags.length > 0 && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          {allTags.map((t) => (
            <TagPill key={t} tag={t} onClick={() => setTag(t)} />
          ))}
        </div>
      )}

      {error && <ErrorNote>{error.message}</ErrorNote>}

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : documents && documents.length > 0 ? (
        <ul className="divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
          {documents.map((doc) => (
            <li key={doc.id}>
              <Link
                href={`/documents/${doc.id}`}
                className="block px-4 py-3.5 transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-800/50"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="truncate font-medium">{doc.title}</h2>
                  <StatusBadge status={doc.ingestionStatus} error={doc.ingestionError} />
                </div>
                {doc.excerpt && (
                  <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{doc.excerpt}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                  {doc.tags.map((t) => (
                    <TagPill key={t} tag={t} />
                  ))}
                  <span>Updated {timeAgo(doc.updatedAt)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : filtering ? (
        <EmptyState
          icon={<Search className="h-8 w-8" />}
          title="No matches"
          description="Try a different search term or clear the tag filter."
        />
      ) : (
        <EmptyState
          icon={<FileText className="h-8 w-8" />}
          title="No documents yet"
          description="Create your first document. It will be chunked and embedded automatically so you can ask questions about it."
          action={
            <Link href="/documents/new">
              <Button>
                <Plus className="h-4 w-4" /> New document
              </Button>
            </Link>
          }
        />
      )}
    </div>
  );
}
