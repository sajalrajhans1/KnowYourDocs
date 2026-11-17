'use client';

import { FileText, FileUp, Plus, Search, Upload, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { StatusBadge, TagPill } from '@/components/documents/status-badge';
import { Button, EmptyState, ErrorNote, Input, Spinner } from '@/components/ui/primitives';
import { useFileUpload } from '@/hooks/use-file-upload';
import { useDocuments } from '@/lib/queries';
import { cn, timeAgo } from '@/lib/utils';

export default function DocumentsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState<string | undefined>();
  const q = useDeferredValue(search.trim()) || undefined;
  const { data: documents, isLoading, error } = useDocuments({ q, tag });
  const { uploadFile, openPicker, input, isUploading } = useFileUpload();

  const allTags = useMemo(
    () => [...new Set((documents ?? []).flatMap((d) => d.tags))].sort(),
    [documents],
  );
  const filtering = Boolean(q || tag);

  // Drag-and-drop anywhere on the page. A counter, because dragenter/leave
  // also fire for every child element the pointer crosses.
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files');

  async function onDrop(e: React.DragEvent) {
    e.preventDefault();
    depth.current = 0;
    setDragging(false);
    const files = [...e.dataTransfer.files];
    let last: string | undefined;
    // One at a time: keeps the API's rate limit and the toasts readable.
    for (const file of files) last = (await uploadFile(file))?.id ?? last;
    if (files.length === 1 && last) router.push(`/documents/${last}`);
  }

  return (
    <div
      className="relative min-h-full"
      onDragEnter={(e) => {
        if (!hasFiles(e)) return;
        depth.current += 1;
        setDragging(true);
      }}
      onDragLeave={() => {
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
      }}
      onDragOver={(e) => hasFiles(e) && e.preventDefault()}
      onDrop={(e) => void onDrop(e)}
    >
      <input {...input} />

      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-6 backdrop-blur-[2px]">
          <div className="animate-fade-up flex w-full max-w-lg flex-col items-center rounded-3xl border-2 border-dashed border-accent/60 bg-raised/90 px-8 py-14 text-center">
            <FileUp className="h-10 w-10 text-accent" />
            <p className="mt-4 text-lg font-medium text-zinc-50">Drop to upload</p>
            <p className="mt-1 text-sm text-zinc-400">PDF, TXT or Markdown, up to 10 MB</p>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-4xl px-4 pt-16 pb-12 sm:px-6">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Your documents</h1>
            <p className="text-sm text-zinc-500">
              Write, paste or upload. Everything here can be searched from chat.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={openPicker} loading={isUploading}>
              {!isUploading && <Upload className="h-4 w-4" />} Upload file
            </Button>
            <Link href="/documents/new">
              <Button>
                <Plus className="h-4 w-4" /> New document
              </Button>
            </Link>
          </div>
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
          <ul className="divide-y divide-zinc-800 overflow-hidden rounded-2xl border border-line bg-raised">
            {documents.map((doc) => (
              <li key={doc.id}>
                <Link
                  href={`/documents/${doc.id}`}
                  className="block px-4 py-3.5 transition-colors hover:bg-hover"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="flex min-w-0 items-center gap-2 font-medium text-zinc-50">
                      {doc.source === 'upload' && (
                        <FileUp
                          className="h-4 w-4 shrink-0 text-zinc-500"
                          aria-label="Uploaded file"
                        />
                      )}
                      <span className="truncate">{doc.title}</span>
                    </h2>
                    <StatusBadge status={doc.ingestionStatus} error={doc.ingestionError} />
                  </div>
                  {doc.excerpt && (
                    <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{doc.excerpt}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400">
                    {doc.tags.map((t) => (
                      <TagPill key={t} tag={t} />
                    ))}
                    <span>
                      {doc.source === 'upload' ? 'Uploaded' : 'Updated'} {timeAgo(doc.updatedAt)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : filtering ? (
          <EmptyState
            icon={<Search className="h-6 w-6" />}
            title="No matches"
            description="Try a different search term or clear the tag filter."
          />
        ) : (
          <EmptyState
            icon={<FileText className="h-6 w-6" />}
            title="No documents yet"
            description="Write one, or drop a PDF, TXT or Markdown file anywhere on this page. It’s indexed automatically so you can ask questions about it."
            action={
              <div className={cn('flex flex-wrap justify-center gap-2')}>
                <Button variant="secondary" onClick={openPicker} loading={isUploading}>
                  {!isUploading && <Upload className="h-4 w-4" />} Upload file
                </Button>
                <Link href="/documents/new">
                  <Button>
                    <Plus className="h-4 w-4" /> New document
                  </Button>
                </Link>
              </div>
            }
          />
        )}
      </div>
    </div>
  );
}
