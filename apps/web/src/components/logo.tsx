import { cn } from '@/lib/utils';

/**
 * KnowYourDocs mark: a page whose corner peels away into a spark, the moment
 * a document turns into an answer. Vector, so it stays crisp at any size; the
 * tile version lives in app/icon.svg (favicon).
 *
 * The viewBox is centred on the *page*, not the whole drawing: the spark pokes
 * above it, so centring the full bounds made the page sit low and any text
 * beside the mark looked too high. The spark still fits inside the frame.
 */
export function LogoMark({ className }: { className?: string }) {
  // Fixed ids: every copy uses identical gradients, so sharing them is safe and
  // keeps server and client markup identical (no hydration mismatch).
  const spark = 'kyd-logo-spark';
  const band = 'kyd-logo-band';

  return (
    <svg viewBox="215 245 880 880" aria-hidden="true" className={cn('h-8 w-8 shrink-0', className)}>
      <defs>
        <linearGradient
          id={spark}
          x1="650"
          y1="360"
          x2="960"
          y2="510"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#b3d8fe" />
          <stop offset="0.45" stopColor="#5f9ef7" />
          <stop offset="1" stopColor="#3b7cf1" />
        </linearGradient>
        <linearGradient
          id={band}
          x1="630"
          y1="430"
          x2="818"
          y2="665"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#3d7ef2" />
          <stop offset="0.55" stopColor="#5d9cf7" />
          <stop offset="1" stopColor="#a6d0fc" />
        </linearGradient>
      </defs>
      <path
        d="M417 395H640C615 420 610 470 650 515C700 570 790 600 818 665V903Q818 975 746 975H417Q345 975 345 903V467Q345 395 417 395Z"
        fill="#ece9e3"
      />
      <rect x="427" y="680" width="320" height="40" rx="20" fill="#a9a49f" />
      <rect x="427" y="762" width="262" height="40" rx="20" fill="#a9a49f" />
      <rect x="427" y="844" width="202" height="40" rx="20" fill="#a9a49f" />
      <path
        d="M640 395C615 420 610 470 650 515C700 570 790 600 818 665C814 628 798 602 775 580C728 535 678 498 672 458C668 432 656 410 640 395Z"
        fill={`url(#${band})`}
      />
      <path
        d="M640 395C730 395 800 372 812 330C818 300 824 262 828 248C835 330 882 380 964 388C882 396 835 442 828 530C822 462 792 422 750 408C712 396 680 410 672 458C664 430 652 410 640 395Z"
        fill={`url(#${spark})`}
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
