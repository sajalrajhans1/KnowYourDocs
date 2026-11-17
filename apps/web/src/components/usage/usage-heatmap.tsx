'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

const DAY_MS = 86_400_000;
const WEEKS = 53;
const CELL = 12;
const GAP = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Five steps from "no activity" to "busiest days", in the app accent. */
const LEVEL_CLASSES = [
  'bg-zinc-800',
  'bg-[rgb(75_139_245/0.28)]',
  'bg-[rgb(75_139_245/0.5)]',
  'bg-[rgb(75_139_245/0.75)]',
  'bg-accent',
];

export interface DayTotal {
  /** UTC date, YYYY-MM-DD */
  day: string;
  tokens: number;
  answers: number;
}

interface Cell {
  date: Date;
  key: string;
  tokens: number;
  answers: number;
  level: number;
  future: boolean;
}

const fmt = new Intl.NumberFormat('en');
const dateLabel = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** Levels relative to the busiest day, like GitHub: any activity is at least level 1. */
function levelFor(tokens: number, max: number): number {
  if (tokens <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((tokens / max) * 4)));
}

/**
 * GitHub-style contribution grid of tokens used per day over the last year.
 * Columns are weeks (Sunday first), rows are weekdays; dates are UTC to match
 * how the API buckets usage.
 */
export function UsageHeatmap({ days }: { days: DayTotal[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{
    cell: Cell;
    x: number;
    y: number;
    below: boolean;
    align: 'start' | 'center' | 'end';
  } | null>(null);

  const { weeks, monthLabels, total, activeDays } = useMemo(() => {
    const byDay = new Map(days.map((d) => [d.day, d]));
    const today = new Date(`${isoDay(new Date())}T00:00:00Z`);
    // Start on the Sunday WEEKS-1 weeks before this week's Sunday.
    const start = new Date(today.getTime() - (today.getUTCDay() + (WEEKS - 1) * 7) * DAY_MS);
    const max = Math.max(0, ...days.map((d) => d.tokens));

    const weeks: Cell[][] = [];
    const monthLabels: { week: number; label: string }[] = [];
    let total = 0;
    let activeDays = 0;

    for (let w = 0; w < WEEKS; w++) {
      const column: Cell[] = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(start.getTime() + (w * 7 + d) * DAY_MS);
        const key = isoDay(date);
        const entry = byDay.get(key);
        const tokens = entry?.tokens ?? 0;
        total += tokens;
        if (tokens > 0) activeDays++;
        column.push({
          date,
          key,
          tokens,
          answers: entry?.answers ?? 0,
          level: levelFor(tokens, max),
          future: date > today,
        });
      }
      // Label a column when a new month starts in its first week-row.
      const first = column[0]!.date;
      const prev = weeks.at(-1)?.[0]?.date;
      if (!prev || prev.getUTCMonth() !== first.getUTCMonth()) {
        monthLabels.push({ week: w, label: MONTHS[first.getUTCMonth()]! });
      }
      weeks.push(column);
    }
    // Drop a label squeezed against the left edge.
    if (monthLabels.length > 1 && monthLabels[1]!.week - monthLabels[0]!.week < 3) {
      monthLabels.shift();
    }
    return { weeks, monthLabels, total, activeDays };
  }, [days]);

  // Most recent weeks matter most: start scrolled to the right on narrow screens.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [weeks]);

  const step = CELL + GAP;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-zinc-300">
          <span className="font-semibold text-zinc-50">{fmt.format(total)}</span> tokens in the last
          year
        </p>
        <p className="text-xs text-zinc-500">
          Active on {activeDays} {activeDays === 1 ? 'day' : 'days'}
        </p>
      </div>

      <div ref={scrollRef} className="relative overflow-x-auto pb-1">
        <div
          ref={mapRef}
          className="relative inline-flex gap-2"
          onMouseLeave={() => setHover(null)}
        >
          {/* Weekday labels */}
          <div
            className="grid shrink-0 pt-5 text-[10px] leading-none text-zinc-500"
            style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, rowGap: GAP }}
          >
            {['', 'Mon', '', 'Wed', '', 'Fri', ''].map((label, i) => (
              <span key={i} className="flex items-center">
                {label}
              </span>
            ))}
          </div>

          <div>
            {/* Month labels */}
            <div className="relative h-5 text-[10px] text-zinc-500">
              {monthLabels.map(({ week, label }) => (
                <span
                  key={`${week}-${label}`}
                  className="absolute top-0"
                  style={{ left: week * step }}
                >
                  {label}
                </span>
              ))}
            </div>

            {/* Grid */}
            <div className="flex" style={{ gap: GAP }} role="grid" aria-label="Tokens used per day">
              {weeks.map((column, w) => (
                <div key={w} className="flex flex-col" style={{ gap: GAP }} role="row">
                  {column.map((cell) => (
                    <div
                      key={cell.key}
                      role="gridcell"
                      aria-label={`${fmt.format(cell.tokens)} tokens on ${dateLabel.format(cell.date)}`}
                      onMouseEnter={(e) => {
                        if (cell.future) return setHover(null);
                        const box = e.currentTarget.getBoundingClientRect();
                        const root = mapRef.current!.getBoundingClientRect();
                        // Top rows show the tooltip underneath so it isn't clipped.
                        const below = cell.date.getUTCDay() < 3;
                        const x = box.left - root.left + CELL / 2;
                        // Keep the tooltip inside the card near either edge.
                        const align = x < 90 ? 'start' : x > root.width - 90 ? 'end' : 'center';
                        setHover({
                          cell,
                          below,
                          align,
                          x,
                          y: below ? box.bottom - root.top + 6 : box.top - root.top - 6,
                        });
                      }}
                      className={cn(
                        'rounded-[3px] transition-[outline-color] duration-100',
                        cell.future ? 'bg-transparent' : LEVEL_CLASSES[cell.level],
                        hover?.cell.key === cell.key && 'outline outline-1 outline-zinc-300',
                      )}
                      style={{ width: CELL, height: CELL }}
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>

          {/* Tooltip, positioned relative to the map */}
          <div className="pointer-events-none absolute inset-0">
            {hover && (
              <div
                className={cn(
                  'absolute z-10 rounded-lg border border-line bg-sidebar px-2.5 py-1.5 text-xs whitespace-nowrap shadow-xl shadow-black/40',
                  hover.below ? 'translate-y-0' : '-translate-y-full',
                  hover.align === 'center' && '-translate-x-1/2',
                  hover.align === 'end' && '-translate-x-full',
                  hover.align === 'start' && '-translate-x-3',
                )}
                style={{ left: hover.x, top: hover.y }}
              >
                <span className="font-semibold text-zinc-50">
                  {hover.cell.tokens ? `${fmt.format(hover.cell.tokens)} tokens` : 'No activity'}
                </span>
                {hover.cell.answers > 0 && (
                  <span className="text-zinc-400">
                    {' '}
                    · {hover.cell.answers} {hover.cell.answers === 1 ? 'answer' : 'answers'}
                  </span>
                )}
                <span className="block text-zinc-500">{dateLabel.format(hover.cell.date)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 text-[11px] text-zinc-500">
        Less
        {LEVEL_CLASSES.map((c) => (
          <span key={c} className={cn('rounded-[3px]', c)} style={{ width: CELL, height: CELL }} />
        ))}
        More
      </div>
    </div>
  );
}
