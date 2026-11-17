'use client';

import { useEffect, useRef, useState } from 'react';

const TICK_MS = 32;

/**
 * Model output arrives in uneven bursts. This reveals `target` at a steady,
 * adaptive pace (faster when it falls behind) and only ever on word boundaries,
 * so streaming reads smoothly instead of jumping a sentence at a time.
 *
 * Driven by a timer rather than requestAnimationFrame: animation frames pause in
 * background windows and some embedded views, and the text must never get stuck
 * half-revealed. Text that is already complete when first seen (history) shows
 * immediately.
 */
export function useSmoothText(target: string, streaming: boolean): string {
  const [shown, setShown] = useState(() => (streaming ? '' : target));
  const shownRef = useRef(shown);
  const animatingRef = useRef(streaming);
  if (streaming) animatingRef.current = true;

  useEffect(() => {
    // Never animated (loaded from history), or target shrank (new message): mirror it.
    if (!animatingRef.current || !target.startsWith(shownRef.current)) {
      shownRef.current = target;
      setShown(target);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;
    const step = () => {
      const current = shownRef.current;
      if (current.length >= target.length) return;
      const backlog = target.length - current.length;
      // A few characters when close, many when far behind: never lags for long.
      let next = current.length + Math.max(3, Math.ceil(backlog / 8));
      // Finish the word we're in, so half-words never flash on screen.
      while (next < target.length && !/\s/.test(target[next]!)) next++;
      shownRef.current = target.slice(0, next);
      setShown(shownRef.current);
      timer = setTimeout(step, TICK_MS);
    };
    timer = setTimeout(step, 0);
    return () => clearTimeout(timer);
  }, [target]);

  return shown;
}
