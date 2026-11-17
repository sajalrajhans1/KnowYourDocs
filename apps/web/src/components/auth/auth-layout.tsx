'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/logo';

/**
 * 50/50 layout for login, sign-up and onboarding: a calm image on the left
 * (hidden on phones), the form on the right.
 *
 * The image is a CSS background layered over a soft gradient, so the panel
 * looks finished before an image is added (or if it fails to load), and never
 * shows a broken-image icon. Images live in /public/auth/.
 */
export function AuthLayout({
  image,
  caption,
  back = true,
  children,
}: {
  /** e.g. "/auth/login.webp" */
  image: string;
  caption: string;
  back?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className="grid min-h-full bg-canvas md:grid-cols-2">
      <aside className="relative hidden p-3 md:block">
        <div
          className="enter-fade relative h-full overflow-hidden rounded-[28px]"
          style={{
            backgroundImage:
              'radial-gradient(120% 90% at 20% 15%, #3b4a63 0%, transparent 60%), radial-gradient(90% 80% at 85% 90%, #2f3d55 0%, transparent 55%), linear-gradient(160deg, #2d3240 0%, #23262d 100%)',
          }}
        >
          <CrossFadeImage src={image} />
          {/* Soft fades top and bottom so the logo and caption read on any image. */}
          <div className="absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/45 to-transparent" />
          <div className="absolute top-6 left-6 flex items-center gap-2 text-zinc-50">
            <LogoMark className="h-8 w-8" />
            <span className="text-[15px] font-semibold tracking-tight">KnowYourDocs</span>
          </div>
          <p
            key={caption}
            className="auth-caption absolute right-8 bottom-7 left-6 max-w-sm text-[15px] leading-relaxed text-zinc-100/90"
          >
            {caption}
          </p>
        </div>
      </aside>

      <section className="relative flex min-h-full flex-col px-6 py-6 sm:px-10">
        <div className="flex h-10 items-center justify-between">
          {back ? (
            <Link
              href="/"
              className="-ml-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-hover hover:text-zinc-100"
            >
              <ArrowLeft className="h-4 w-4" /> Back
            </Link>
          ) : (
            <span />
          )}
          {/* On phones the image panel is hidden, so the brand lives here. */}
          <LogoMark className="h-8 w-8 md:hidden" />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="auth-form-in w-full max-w-[380px]">{children}</div>
        </div>
      </section>
    </main>
  );
}

/**
 * The side image. A new `src` fades in over the previous one, which is
 * dropped once covered, so switching sign-in / sign-up never flashes.
 */
function CrossFadeImage({ src }: { src: string }) {
  const [layers, setLayers] = useState([src]);

  useEffect(() => {
    setLayers((current) => (current.at(-1) === src ? current : [...current, src]));
    const timer = window.setTimeout(() => setLayers((current) => current.slice(-1)), 800);
    return () => window.clearTimeout(timer);
  }, [src]);

  return layers.map((layer) => (
    <div
      key={layer}
      aria-hidden="true"
      className="auth-image-layer absolute inset-0 bg-cover"
      style={{ backgroundImage: `url(${layer})`, backgroundPosition: 'center 30%' }}
    />
  ));
}

/** Calm heading block used at the top of each auth/onboarding step. */
export function AuthHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-zinc-50">
        {title}
      </h1>
      {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-zinc-400">{subtitle}</p>}
    </div>
  );
}
