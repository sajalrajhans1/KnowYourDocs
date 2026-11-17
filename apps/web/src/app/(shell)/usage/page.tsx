'use client';

import { type UsageDay } from '@kb/shared';
import { useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import Link from 'next/link';
import { Button, EmptyState, ErrorNote, Spinner } from '@/components/ui/primitives';
import { type DayTotal, UsageHeatmap } from '@/components/usage/usage-heatmap';
import { useAuth } from '@/lib/auth';
import { useUsage } from '@/lib/queries';
import { cn } from '@/lib/utils';

const RANGES = [7, 30, 90] as const;
const fmt = new Intl.NumberFormat('en');
const DAY_MS = 86_400_000;

/** First UTC day included in a range of `days` days ending today. */
function rangeStart(days: number): string {
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  return new Date(today.getTime() - (days - 1) * DAY_MS).toISOString().slice(0, 10);
}

function summarise(rows: UsageDay[]) {
  return rows.reduce(
    (t, r) => ({
      answers: t.answers + r.messages,
      prompt: t.prompt + r.promptTokens,
      completion: t.completion + r.completionTokens,
    }),
    { answers: 0, prompt: 0, completion: 0 },
  );
}

export default function UsagePage() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  // One request for the year: the heatmap needs it, and ranges are just filters.
  const { data, isLoading, error } = useUsage(365);
  const { viewer } = useAuth();

  const heatmapDays = useMemo<DayTotal[]>(() => {
    const map = new Map<string, DayTotal>();
    for (const row of data?.byDay ?? []) {
      const d = map.get(row.day) ?? { day: row.day, tokens: 0, answers: 0 };
      d.tokens += row.promptTokens + row.completionTokens;
      d.answers += row.messages;
      map.set(row.day, d);
    }
    return [...map.values()];
  }, [data]);

  const inRange = useMemo(() => {
    const from = rangeStart(range);
    return (data?.byDay ?? []).filter((r) => r.day >= from);
  }, [data, range]);

  const totals = summarise(inRange);

  const byModel = useMemo(() => {
    const map = new Map<string, ReturnType<typeof summarise>>();
    for (const row of inRange) {
      const t = map.get(row.model) ?? { answers: 0, prompt: 0, completion: 0 };
      map.set(row.model, addTotals(t, row));
    }
    return [...map.entries()].sort(
      ([, a], [, b]) => b.prompt + b.completion - (a.prompt + a.completion),
    );
  }, [inRange]);

  return (
    <div className="mx-auto max-w-4xl px-4 pt-16 pb-12 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Usage</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Tokens used by chat answers, as reported by the AI provider.
          </p>
        </div>
        <div className="flex rounded-full border border-line bg-raised p-1 text-sm">
          {RANGES.map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              aria-pressed={range === r}
              className={cn(
                'rounded-full px-3.5 py-1 transition-colors',
                range === r ? 'bg-hover text-zinc-50' : 'text-zinc-400 hover:text-zinc-100',
              )}
            >
              {r}d
            </button>
          ))}
        </div>
      </header>

      {error && <ErrorNote>{error.message}</ErrorNote>}
      {viewer === 'anonymous' ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="Nothing to show yet"
          description="Usage appears here once you start asking questions about your documents."
          action={
            <Link href="/">
              <Button>Start a chat</Button>
            </Link>
          }
        />
      ) : isLoading || !data ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Answers" value={fmt.format(totals.answers)} />
            <Stat label="Prompt tokens" value={fmt.format(totals.prompt)} />
            <Stat label="Completion tokens" value={fmt.format(totals.completion)} />
            <Stat
              label="Avg tokens / answer"
              value={
                totals.answers
                  ? fmt.format(Math.round((totals.prompt + totals.completion) / totals.answers))
                  : '—'
              }
            />
          </div>

          <section className="rounded-2xl border border-line bg-raised p-5">
            <h2 className="mb-4 text-sm font-medium text-zinc-100">Activity</h2>
            <UsageHeatmap days={heatmapDays} />
          </section>

          <section className="rounded-2xl border border-line bg-raised p-5 text-sm">
            <h2 className="mb-3 font-medium text-zinc-100">Models</h2>
            {byModel.length === 0 ? (
              <p className="text-zinc-500">No answers in the last {range} days.</p>
            ) : (
              <table className="w-full text-left">
                <thead className="text-xs text-zinc-500">
                  <tr>
                    <th className="pb-2 font-normal">Model</th>
                    <th className="pb-2 text-right font-normal">Answers</th>
                    <th className="pb-2 text-right font-normal">Tokens</th>
                  </tr>
                </thead>
                <tbody>
                  {byModel.map(([model, t]) => (
                    <tr key={model} className="border-t border-line">
                      <td className="py-2 font-mono text-xs text-zinc-200">{model}</td>
                      <td className="py-2 text-right text-zinc-300 tabular-nums">
                        {fmt.format(t.answers)}
                      </td>
                      <td className="py-2 text-right text-zinc-300 tabular-nums">
                        {fmt.format(t.prompt + t.completion)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="mt-4 text-xs text-zinc-500">
              Embeddings: <span className="font-mono">{data.providers.embedding}</span>
            </p>
          </section>
        </div>
      )}
    </div>
  );
}

function addTotals(t: ReturnType<typeof summarise>, row: UsageDay) {
  return {
    answers: t.answers + row.messages,
    prompt: t.prompt + row.promptTokens,
    completion: t.completion + row.completionTokens,
  };
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-raised p-4">
      <p className="text-xs text-zinc-400">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold text-zinc-50 tabular-nums">{value}</p>
    </div>
  );
}
