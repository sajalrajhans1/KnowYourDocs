'use client';

import { ArrowLeft, MessageSquare, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { DocumentEditor } from '@/components/documents/document-editor';
import { StatusBadge, TagPill } from '@/components/documents/status-badge';
import { LazyMarkdown as Markdown } from '@/components/markdown-lazy';
import { ConfirmDialog, Quoted } from '@/components/ui/confirm-dialog';
import { Button, ErrorNote, Spinner } from '@/components/ui/primitives';
import {
  useDeleteDocument,
  useDocument,
  useReindexDocument,
  useUpdateDocument,
} from '@/lib/queries';
import { timeAgo } from '@/lib/utils';

export default function DocumentPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: doc, isLoading, error } = useDocument(id);
  const update = useUpdateDocument(id);
  const remove = useDeleteDocument();
  const reindex = useReindexDocument(id);
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (isLoading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  }
  if (error || !doc) {
    return (
      <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6">
        <ErrorNote>{error?.message ?? 'Document not found'}</ErrorNote>
      </div>
    );
  }

  function handleDelete() {
    setConfirmingDelete(false);
    remove.mutate(id, {
      onSuccess: () => {
        toast.success('Document deleted');
        router.replace('/documents');
      },
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <div className="mx-auto max-w-3xl px-4 pt-16 pb-12 sm:px-6">
      {confirmingDelete && (
        <ConfirmDialog
          title="Delete document?"
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={handleDelete}
        >
          Are you sure you want to delete <Quoted>{doc.title}</Quoted>? It will be removed from your
          knowledge base, so answers can no longer use it. It can’t be undone.
        </ConfirmDialog>
      )}
      <Link
        href="/documents"
        className="mb-4 inline-flex items-center gap-1 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" /> Documents
      </Link>

      {editing ? (
        <>
          <h1 className="mb-6 font-serif text-[30px] leading-tight text-zinc-50">Edit document</h1>
          <DocumentEditor
            initial={{ title: doc.title, content: doc.content, tags: doc.tags }}
            submitLabel="Save changes"
            saving={update.isPending}
            onCancel={() => setEditing(false)}
            onSubmit={(value) =>
              update.mutate(value, {
                onSuccess: (saved) => {
                  setEditing(false);
                  toast.success(
                    saved.ingestionStatus === 'ready'
                      ? 'Saved'
                      : 'Saved. Re-indexing in the background…',
                  );
                },
                onError: (e) => toast.error(e.message),
              })
            }
          />
        </>
      ) : (
        <article>
          <header className="mb-6 border-b border-zinc-200 pb-5 dark:border-zinc-800">
            <div className="flex items-start justify-between gap-4">
              <h1 className="font-serif text-[30px] leading-tight text-zinc-50">{doc.title}</h1>
              <div className="flex shrink-0 gap-1">
                <Link href={`/?doc=${doc.id}`}>
                  <Button variant="secondary" size="sm">
                    <MessageSquare className="h-4 w-4" /> Ask
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  loading={remove.isPending}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <StatusBadge status={doc.ingestionStatus} error={doc.ingestionError} />
              {doc.ingestionStatus === 'ready' && (
                <span>
                  {doc.chunkCount} {doc.chunkCount === 1 ? 'chunk' : 'chunks'} ·{' '}
                  {doc.embeddingModel}
                </span>
              )}
              <span>Updated {timeAgo(doc.updatedAt)}</span>
              {doc.tags.map((t) => (
                <TagPill key={t} tag={t} />
              ))}
            </div>
            {doc.ingestionStatus === 'failed' && (
              <div className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
                <span className="min-w-0 truncate">{doc.ingestionError ?? 'Indexing failed'}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={reindex.isPending}
                  onClick={() => reindex.mutate()}
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Retry
                </Button>
              </div>
            )}
          </header>
          {doc.content.trim() ? (
            <Markdown className="prose-base">{doc.content}</Markdown>
          ) : (
            <p className="text-sm text-zinc-400">This document is empty.</p>
          )}
        </article>
      )}
    </div>
  );
}
