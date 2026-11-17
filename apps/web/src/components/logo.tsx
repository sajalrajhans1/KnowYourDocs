import { cn } from '@/lib/utils';

/**
 * KnowYourDocs mark: a page with a folded corner, and a spark where the text
 * would be. Drawn with currentColor so it inherits the surrounding text colour.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={cn('h-6 w-6', className)}>
      <path
        d="M6 3.75h7.4L18.25 8.6V19a1.25 1.25 0 0 1-1.25 1.25H6A1.25 1.25 0 0 1 4.75 19V5A1.25 1.25 0 0 1 6 3.75Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M13.25 3.9V8.75h4.85"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M11.5 10.5c.28 1.62 1.13 2.47 2.75 2.75-1.62.28-2.47 1.13-2.75 2.75-.28-1.62-1.13-2.47-2.75-2.75 1.62-.28 2.47-1.13 2.75-2.75Z"
        fill="#4b8bf5"
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('text-[15px] font-semibold tracking-tight text-zinc-50', className)}>
      KnowYourDocs
    </span>
  );
}
