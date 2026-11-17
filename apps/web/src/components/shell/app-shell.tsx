'use client';

import { PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { needsOnboarding } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { Sidebar } from './sidebar';

const STORAGE_KEY = 'kyd.sidebar-open';

function readStoredOpen(): boolean | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === null ? null : value === '1';
  } catch {
    return null;
  }
}

/**
 * Layout for every page: a collapsible sidebar (full panel or icon rail) and a
 * main column with the account buttons in the top-right corner.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { viewer, user } = useAuth();
  const [open, setOpen] = useState(true);

  // New members finish onboarding (name + first document) before using the app.
  useEffect(() => {
    if (viewer === 'member' && needsOnboarding(user)) router.replace('/welcome');
  }, [viewer, user, router]);
  const [isMobile, setIsMobile] = useState(false);
  const [animate, setAnimate] = useState(false);

  // Restore the user's choice (closed by default on small screens), then turn
  // on animations, so a remembered state is applied instantly, not animated.
  useEffect(() => {
    const mobile = window.matchMedia('(max-width: 767px)').matches;
    setIsMobile(mobile);
    setOpen(mobile ? false : (readStoredOpen() ?? true));
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // On mobile the panel overlays the page, so close it after navigating.
  useEffect(() => {
    if (isMobile) setOpen(false);
  }, [pathname, isMobile]);

  const toggle = useCallback(() => {
    setOpen((value) => {
      const next = !value;
      if (!isMobile) {
        try {
          localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
        } catch {
          // Private mode: the preference just isn't remembered.
        }
      }
      return next;
    });
  }, [isMobile]);

  // Same shortcut as ChatGPT: Ctrl/Cmd + Shift + S toggles the sidebar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);

  return (
    <div className="flex h-full overflow-hidden bg-canvas">
      <Sidebar open={open} onToggle={toggle} animate={animate} offscreen={isMobile && !open} />
      {isMobile && open && (
        <button
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-black/50"
          onClick={toggle}
        />
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <TopBar showLogo={isMobile && !open} onOpenSidebar={toggle} />
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}

function TopBar({ showLogo, onOpenSidebar }: { showLogo: boolean; onOpenSidebar: () => void }) {
  const { viewer } = useAuth();
  const showAuthButtons = viewer === 'anonymous' || viewer === 'guest';

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex h-14 items-center justify-between px-3">
      <div className="pointer-events-auto">
        {showLogo && (
          <button
            onClick={onOpenSidebar}
            aria-label="Open sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-200 hover:bg-hover"
          >
            <PanelLeftOpen className="h-5 w-5" />
          </button>
        )}
      </div>
      {showAuthButtons && (
        <div
          className="enter-fade pointer-events-auto flex items-center gap-2"
          style={{ '--enter-delay': '200ms' } as React.CSSProperties}
        >
          <Link
            href="/login"
            className="rounded-full px-4 py-2 text-sm font-medium text-zinc-100 transition-colors hover:bg-hover"
          >
            Log in
          </Link>
          <Link
            href="/login?mode=signup"
            className={cn(
              'rounded-full bg-zinc-50 px-4 py-2 text-sm font-medium text-zinc-950 transition-colors hover:bg-zinc-200',
            )}
          >
            Sign up for free
          </Link>
        </div>
      )}
    </header>
  );
}
