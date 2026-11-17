'use client';

import { createDocumentSchema, type CreateDocumentInput } from '@kb/shared';
import { useState } from 'react';
import { LazyMarkdown as Markdown } from '@/components/markdown-lazy';
import { Button, ErrorNote, Input, Label, Textarea } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { TagInput } from './tag-input';

interface Props {
  initial?: CreateDocumentInput;
  submitLabel: string;
  saving: boolean;
  onSubmit: (value: CreateDocumentInput) => void;
  onCancel?: () => void;
}

/** Title + tags + markdown body with a live preview. Validated with the API's own schema. */
export function DocumentEditor({ initial, submitLabel, saving, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [content, setContent] = useState(initial?.content ?? '');
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const [error, setError] = useState<string | null>(null);

  const dirty =
    !initial ||
    title !== initial.title ||
    content !== (initial.content ?? '') ||
    tags.join() !== (initial.tags ?? []).join();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = createDocumentSchema.safeParse({ title, content, tags });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Invalid document');
    setError(null);
    onSubmit(parsed.data);
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="title">Title</Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Q3 marketing plan"
          autoFocus={!initial}
          className="text-base font-medium"
        />
      </div>

      <div className="space-y-1.5">
        <Label>Tags</Label>
        <TagInput value={tags} onChange={setTags} />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="content">Content</Label>
          <div className="flex rounded-lg bg-zinc-100 p-0.5 text-xs dark:bg-zinc-800">
            {(['write', 'preview'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={cn(
                  'rounded-md px-2.5 py-1 font-medium capitalize',
                  tab === t ? 'bg-white shadow-sm dark:bg-zinc-900' : 'text-zinc-500',
                )}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {tab === 'write' ? (
          <Textarea
            id="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Write in plain text or Markdown. Use headings (#, ##) to give the AI better context."
            className="min-h-[420px] font-mono text-[13px] leading-relaxed"
          />
        ) : (
          <div className="min-h-[420px] rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            {content.trim() ? (
              <Markdown>{content}</Markdown>
            ) : (
              <p className="text-sm text-zinc-400">Nothing to preview.</p>
            )}
          </div>
        )}
        <p className="text-right text-xs text-zinc-400">
          {content.length.toLocaleString()} characters
        </p>
      </div>

      {error && <ErrorNote>{error}</ErrorNote>}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving} disabled={!dirty}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
