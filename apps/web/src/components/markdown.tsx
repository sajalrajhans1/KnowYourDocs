import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { rehypeFadeWords } from '@/lib/rehype-fade-words';
import { cn } from '@/lib/utils';

const STREAMING_PLUGINS = [rehypeFadeWords];

export function Markdown({
  children,
  className,
  components,
  streaming = false,
}: {
  children: string;
  className?: string;
  components?: Components;
  /** Fade each new word in (only while an answer is arriving). */
  streaming?: boolean;
}) {
  return (
    <div
      className={cn(
        'prose prose-sm max-w-none prose-invert prose-p:my-3 prose-pre:rounded-xl prose-pre:border prose-pre:border-line prose-pre:bg-sidebar prose-code:font-mono prose-code:rounded-md prose-code:bg-hover prose-code:px-1.5 prose-code:py-0.5 prose-code:text-[0.88em] prose-code:font-normal prose-code:before:content-none prose-code:after:content-none prose-pre:prose-code:bg-transparent prose-pre:prose-code:p-0 prose-a:text-accent prose-strong:text-zinc-50 prose-li:my-1',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={streaming ? STREAMING_PLUGINS : undefined}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
