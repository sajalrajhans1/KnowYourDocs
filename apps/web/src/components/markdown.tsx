import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

export function Markdown({
  children,
  className,
  components,
}: {
  children: string;
  className?: string;
  components?: Components;
}) {
  return (
    <div
      className={cn(
        'prose prose-sm max-w-none prose-invert prose-p:my-3 prose-pre:rounded-xl prose-pre:border prose-pre:border-line prose-pre:bg-sidebar prose-code:font-mono prose-code:rounded-md prose-code:bg-hover prose-code:px-1.5 prose-code:py-0.5 prose-code:text-[0.88em] prose-code:font-normal prose-code:before:content-none prose-code:after:content-none prose-pre:prose-code:bg-transparent prose-pre:prose-code:p-0 prose-a:text-accent prose-strong:text-zinc-50 prose-li:my-1',
        className,
      )}
    >
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  );
}
