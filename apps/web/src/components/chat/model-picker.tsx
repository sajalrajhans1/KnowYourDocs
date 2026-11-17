'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useModels } from '@/lib/queries';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'kyd.model';

/**
 * The model the user picked, remembered per browser. Falls back to the
 * server's default if the stored id is no longer offered.
 */
export function useSelectedModel() {
  const { data } = useModels();
  const [stored, setStored] = useState<string | null>(null);

  useEffect(() => {
    try {
      setStored(localStorage.getItem(STORAGE_KEY));
    } catch {
      // Storage unavailable: use the default.
    }
  }, []);

  const valid = data?.models.some((m) => m.id === stored);
  const modelId = valid ? stored! : data?.defaultModel;

  const select = useCallback((id: string) => {
    setStored(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Not remembered, but still used for this session.
    }
  }, []);

  return { modelId, models: data?.models ?? [], select };
}

export function ModelPicker({
  modelId,
  models,
  onSelect,
}: {
  modelId: string | undefined;
  models: { id: string; label: string }[];
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = models.find((m) => m.id === modelId);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!current) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={models.length < 2}
        onMouseDown={(e) => e.preventDefault()}
        className={cn(
          'flex h-8 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-hover hover:text-zinc-100 disabled:hover:bg-transparent',
          open && 'bg-hover text-zinc-100',
        )}
      >
        <Sparkle />
        {current.label}
        {models.length > 1 && <ChevronDown className="h-3.5 w-3.5" />}
      </button>
      {open && (
        <ul
          role="listbox"
          className="animate-fade-up absolute bottom-full left-0 z-30 mb-2 min-w-60 rounded-xl border border-line bg-sidebar p-1 shadow-2xl shadow-black/50"
        >
          {models.map((m) => (
            <li key={m.id}>
              <button
                role="option"
                onMouseDown={(e) => e.preventDefault()}
                aria-selected={m.id === modelId}
                onClick={() => {
                  onSelect(m.id);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm',
                  'text-zinc-100 hover:bg-hover',
                )}
              >
                {m.label}
                {m.id === modelId && <Check className="h-4 w-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Small spark, echoing the logo. */
function Sparkle() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" className="text-accent">
      <path
        d="M6 0.5C6.4 3.6 8.4 5.6 11.5 6C8.4 6.4 6.4 8.4 6 11.5C5.6 8.4 3.6 6.4 0.5 6C3.6 5.6 5.6 3.6 6 0.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
