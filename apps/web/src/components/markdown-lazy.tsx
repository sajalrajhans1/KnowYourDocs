'use client';

import { type ComponentProps, lazy, Suspense } from 'react';
import { cn } from '@/lib/utils';
import { type Markdown as MarkdownComponent } from './markdown';

type MarkdownProps = ComponentProps<typeof MarkdownComponent>;

const loadMarkdown = () => import('./markdown');
const MarkdownInner = lazy(() => loadMarkdown().then((m) => ({ default: m.Markdown })));

/**
 * The markdown stack (react-markdown + remark-gfm) is ~60 kB, so it lives in its
 * own chunk instead of shipping with every page. Until it arrives the same text
 * renders as plain pre-wrapped text, so nothing is ever blank.
 */
export function LazyMarkdown(props: MarkdownProps) {
  return (
    <Suspense
      fallback={<div className={cn('whitespace-pre-wrap', props.className)}>{props.children}</div>}
    >
      <MarkdownInner {...props} />
    </Suspense>
  );
}

/** Warm the chunk when the browser is idle, so the first answer renders formatted. */
export function preloadMarkdown() {
  if (typeof window === 'undefined') return;
  const load = () => void loadMarkdown();
  if ('requestIdleCallback' in window) window.requestIdleCallback(load, { timeout: 4000 });
  else setTimeout(load, 2000);
}
