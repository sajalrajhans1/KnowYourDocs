'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Matches `.step-out` in globals.css. */
const OUT_MS = 170;

/**
 * Animates between steps of a flow: the current step slides and fades out,
 * then the next one slides in from the side it comes from (forward from the
 * right, back from the left). The wrapper's height eases to the new step's
 * height so the layout around it never jumps.
 */
export function StepTransition<T extends string>({
  step,
  order,
  render,
}: {
  step: T;
  /** Steps in flow order, to tell forward from back. */
  order: readonly T[];
  render: (step: T) => React.ReactNode;
}) {
  const [shown, setShown] = useState(step);
  const [leaving, setLeaving] = useState(false);
  const direction = useRef(1);

  useEffect(() => {
    if (step === shown) return;
    direction.current = order.indexOf(step) >= order.indexOf(shown) ? 1 : -1;
    setLeaving(true);
    const timer = window.setTimeout(() => {
      setShown(step);
      setLeaving(false);
    }, OUT_MS);
    return () => window.clearTimeout(timer);
  }, [step, shown, order]);

  return (
    <AutoHeight>
      <div
        key={shown}
        className={leaving ? 'step-out' : 'step-in'}
        style={{ '--step-dir': direction.current } as React.CSSProperties}
      >
        {render(shown)}
      </div>
    </AutoHeight>
  );
}

/** Eases its height to fit its content whenever the content resizes. */
export function AutoHeight({ children }: { children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="auto-height" style={height === null ? undefined : { height }}>
      <div ref={inner}>{children}</div>
    </div>
  );
}
