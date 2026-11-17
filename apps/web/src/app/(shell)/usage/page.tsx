'use client';

import { useMemo, useState } from 'react';
import { ErrorNote, Spinner } from '@/components/ui/primitives';
import { useUsage } from '@/lib/queries';
import { cn } from '@/lib/utils';

const RANGES = [7, 30, 90];
const fmt = new Intl.NumberFormat('en');

export default function UsagePage() {
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useUsage(days);

  // Collapse per-model rows into one bar per day.
  const perDay = useMemo(() => {
    const map = new Map<string, { prompt: number; completion: number }>();
    for (const row of data?.byDay ?? []) {
      const d = map.get(row.day) ?? { prompt: 0, completion: 0 };
      d.prompt += row.promptTokens;
      d.completion += row.completionTokens;
      map.set(row.day, d);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [data]);
  const max = Math.max(1, ...perDay.map(([, d]) => d.prompt + d.completion));

  return (
    <div className="mx-auto max-w-4xl px-4 pt-16 pb-12 sm:px-6">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Usage</h1>
          <p className="text-sm text-zinc-500">
            Tokens used by chat answers, as reported by the provider.
          </p>
        </div>
        <div className="flex rounded-lg bg-zinc-100 p-0.5 text-sm dark:bg-zinc-800">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setDays(r)}
              className={cn(
                'rounded-md px-3 py-1',
                days === r ? 'bg-white shadow-sm dark:bg-zinc-900' : 'text-zinc-500',
              )}
            >
              {r}d
            </button>
          ))}
        </div>
      </header>

      {error && <ErrorNote>{error.message}</ErrorNote>}
      {isLoading || !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Answers" value={fmt.format(data.totals.messages)} />
            <Stat label="Prompt tokens" value={fmt.format(data.totals.promptTokens)} />
            <Stat label="Completion tokens" value={fmt.format(data.totals.completionTokens)} />
            <Stat
              label="Avg tokens / answer"
              value={
                data.totals.messages
                  ? fmt.format(
                      Math.round(
                        (data.totals.promptTokens + data.totals.completionTokens) /
                          data.totals.messages,
                      ),
                    )
                  : '—'
              }
            />
          </div>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-4 text-sm font-medium">Tokens per day</h2>
            {perDay.length === 0 ? (
              <p className="py-8 text-center text-sm text-zinc-400">
                No chat activity in this period.
              </p>
            ) : (
              <div className="flex h-40 items-end gap-1">
                {perDay.map(([day, d]) => (
                  <div
                    key={day}
                    className="group relative flex flex-1 flex-col justify-end"
                    style={{ height: '100%' }}
                    title={`${day}: ${fmt.format(d.prompt)} prompt + ${fmt.format(d.completion)} completion`}
                  >
                    <div
                      className="rounded-t bg-zinc-800 dark:bg-zinc-300"
                      style={{ height: `${(d.completion / max) * 100}%` }}
                    />
                    <div
                      className="bg-zinc-300 dark:bg-zinc-600"
                      style={{ height: `${(d.prompt / max) * 100}%` }}
                    />
                  </div>
                ))}
              </div>
            )}
            <div className="mt-3 flex gap-4 text-xs text-zinc-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-zinc-300 dark:bg-zinc-600" /> Prompt
                (incl. retrieved context)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-zinc-800 dark:bg-zinc-300" /> Completion
              </span>
            </div>
          </section>

          <section className="rounded-xl border border-zinc-200 bg-white p-5 text-sm dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="mb-3 font-medium">Active providers</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5">
              <dt className="text-zinc-500">Chat</dt>
              <dd className="font-mono text-xs">{data.providers.chat}</dd>
              <dt className="text-zinc-500">Embeddings</dt>
              <dd className="font-mono text-xs">{data.providers.embedding}</dd>
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
