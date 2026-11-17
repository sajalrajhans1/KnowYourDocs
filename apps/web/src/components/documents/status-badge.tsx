import { type IngestionStatus } from '@kb/shared';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const STYLES: Record<IngestionStatus, { label: string; className: string; icon: React.ReactNode }> =
  {
    pending: {
      label: 'Queued',
      className: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    processing: {
      label: 'Indexing',
      className: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    ready: {
      label: 'Indexed',
      className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    failed: {
      label: 'Indexing failed',
      className: 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
      icon: <AlertCircle className="h-3 w-3" />,
    },
  };

/** Shows where a document is in the chunk -> embed -> store pipeline. */
export function StatusBadge({ status, error }: { status: IngestionStatus; error?: string | null }) {
  const s = STYLES[status];
  return (
    <span
      title={error ?? undefined}
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
        s.className,
      )}
    >
      {s.icon}
      {s.label}
    </span>
  );
}

export function TagPill({
  tag,
  onClick,
  active,
}: {
  tag: string;
  onClick?: () => void;
  active?: boolean;
}) {
  const className = cn(
    'inline-flex items-center rounded-md px-1.5 py-0.5 text-xs',
    active
      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
      : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400',
    onClick && 'cursor-pointer hover:bg-zinc-200 dark:hover:bg-zinc-700',
  );
  return onClick ? (
    <button type="button" className={className} onClick={onClick}>
      #{tag}
    </button>
  ) : (
    <span className={className}>#{tag}</span>
  );
}
