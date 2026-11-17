'use client';

import { PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import { needsOnboarding } from '@/lib/profile';
import { cn } from '@/lib/utils';
import { Sidebar } from './sidebar';

/** Must match the key read by the inline script in app/layout.tsx. */
const STORAGE_KEY = 'kyd.sidebar-open';

const root = () => document.documentElement;

/**
 * Layout for every page: a collapsible sidebar (full panel or icon rail) and a
 * main column with the account buttons in the top-right corner.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { viewer, user } = useAuth();
  // Desktop: mirrors <html data-sidebar>, which the <head> script already set
  // from the saved preference before the first paint. Phones: separate state
  // that always starts closed.
  const [desktopOpen, setDesktopOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  // New members finish onboarding (name + first document) before using the app.
  useEffect(() => {
    if (viewer === 'member' && needsOnboarding(user)) router.replace('/welcome');
  }, [viewer, user, router]);

  useEffect(() => {
    setDesktopOpen(root().dataset.sidebar !== 'closed');
    const query = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobile(query.matches);
    sync();
    query.addEventListener('change', sync);
    // Enable the slide transition only after the restored state has painted.
    const frame = requestAnimationFrame(() => (root().dataset.sidebarReady = ''));
    return () => {
      query.removeEventListener('change', sync);
      cancelAnimationFrame(frame);
    };
  }, []);

  // On phones the panel overlays the page, so close it after navigating.
  useEffect(() => setMobileOpen(false), [pathname]);

  const toggle = useCallback(() => {
    if (isMobile) {
      setMobileOpen((v) => !v);
      return;
    }
    setDesktopOpen((value) => {
      const next = !value;
      root().dataset.sidebar = next ? 'open' : 'closed';
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Private mode: the preference just isn't remembered.
      }
      return next;
    });
  }, [isMobile]);

  const open = isMobile ? mobileOpen : desktopOpen;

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
      <Sidebar
        open={open}
        onToggle={toggle}
        mobileOpen={mobileOpen}
        offscreen={isMobile && !mobileOpen}
      />
      {isMobile && mobileOpen && (
        <button
          aria-label="Close sidebar"
          className="fixed inset-0 z-30 bg-black/50"
          onClick={toggle}
        />
      )}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <TopBar showLogo={isMobile && !mobileOpen} onOpenSidebar={toggle} />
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
