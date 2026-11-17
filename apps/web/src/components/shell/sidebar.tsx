'use client';

import {
  BarChart3,
  Library,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  SquarePen,
  Trash2,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { LogoMark, Wordmark } from '@/components/logo';
import { initialsFor, useAuth } from '@/lib/auth';
import { displayName } from '@/lib/profile';
import { useConversations, useDeleteConversation } from '@/lib/queries';
import { getSupabase } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

/**
 * Sidebar that collapses like ChatGPT's: the panel's width animates while the
 * content keeps a fixed 260px layout and is clipped, so nothing re-wraps mid-way.
 * Every icon sits on the same vertical line (x = RAIL / 2) in both states, so
 * icons stay put and only labels fade.
 */
const PANEL = 260;
const RAIL = 56;
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)';

const NAV = [
  { href: '/', label: 'New chat', icon: SquarePen, match: (p: string) => p === '/' },
  {
    href: '/documents',
    label: 'Your documents',
    icon: Library,
    match: (p: string) => p.startsWith('/documents'),
  },
];

/** Fades labels and panel-only content in/out with the width animation. */
const fade = (open: boolean) =>
  cn(
    'transition-opacity duration-200 motion-reduce:transition-none',
    open ? 'opacity-100 delay-75' : 'pointer-events-none opacity-0',
  );

export function Sidebar({
  open,
  onToggle,
  animate,
  offscreen = false,
}: {
  open: boolean;
  onToggle: () => void;
  /** Off for the very first paint, so a remembered "closed" state doesn't animate. */
  animate: boolean;
  /** Phones: the closed panel is off-screen, so take it out of tab order and the a11y tree. */
  offscreen?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside
      inert={offscreen}
      style={{
        width: open ? PANEL : RAIL,
        transition: animate ? `width 200ms ${EASE}, translate 200ms ${EASE}` : 'none',
      }}
      className={cn(
        'enter-left relative z-40 h-full shrink-0 overflow-hidden border-r border-line bg-sidebar motion-reduce:transition-none',
        // Phones: a full-width panel that slides over the page instead of a rail.
        'max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:!w-[260px]',
        !open && 'max-md:-translate-x-full',
      )}
    >
      <div className="flex h-full flex-col" style={{ width: PANEL }}>
        {/* Header: the logo is the toggle; in the rail it turns into an "open" icon on hover */}
        <div className="relative flex h-14 shrink-0 items-center px-2">
          <button
            onClick={onToggle}
            aria-label={open ? 'Close sidebar' : 'Open sidebar'}
            title={open ? undefined : 'Open sidebar'}
            className="group flex h-10 items-center gap-2 rounded-lg text-zinc-100 hover:bg-hover"
          >
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
              <LogoMark
                className={cn('transition-opacity duration-150', !open && 'group-hover:opacity-0')}
              />
              {!open && (
                <PanelLeftOpen className="absolute h-[18px] w-[18px] text-zinc-300 opacity-0 transition-opacity duration-150 group-hover:opacity-100" />
              )}
            </span>
            <Wordmark className={cn('pr-2', fade(open))} />
          </button>
          <button
            onClick={onToggle}
            aria-label="Close sidebar"
            tabIndex={open ? 0 : -1}
            className={cn(
              'absolute right-2 flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-hover hover:text-zinc-100',
              fade(open),
            )}
          >
            <PanelLeftClose className="h-[18px] w-[18px]" />
          </button>
        </div>

        <nav className="flex flex-col gap-0.5 px-2">
          {NAV.map(({ href, label, icon: Icon, match }) => (
            <Link
              key={href}
              href={href}
              title={open ? undefined : label}
              aria-label={label}
              className={cn(
                'flex h-10 items-center rounded-lg text-sm text-zinc-100 transition-colors hover:bg-hover',
                open ? 'w-full' : 'w-10',
                match(pathname) && 'bg-hover',
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center">
                <Icon className="h-[18px] w-[18px]" />
              </span>
              <span className={cn('whitespace-nowrap', fade(open))}>{label}</span>
            </Link>
          ))}
        </nav>

        <div className={cn('min-h-0 flex-1 overflow-y-auto', fade(open))} inert={!open}>
          <ChatHistory />
        </div>

        <SidebarFooter open={open} />
      </div>
    </aside>
  );
}

function ChatHistory() {
  const pathname = usePathname();
  const router = useRouter();
  const { hasSession } = useAuth();
  const { data: conversations } = useConversations();
  const remove = useDeleteConversation();

  if (!hasSession || !conversations?.length) return null;

  return (
    <div className="mt-5 px-2 pb-3">
      <p className="px-2.5 pb-1.5 text-xs font-medium text-zinc-400">Chats</p>
      <ul className="space-y-px">
        {conversations.map((c) => {
          const href = `/chat/${c.id}`;
          const active = pathname === href;
          return (
            <li key={c.id} className="group relative">
              <Link
                href={href}
                title={c.title}
                className={cn(
                  'block truncate rounded-lg py-2 pr-8 pl-2.5 text-sm transition-colors',
                  active
                    ? 'bg-hover text-zinc-50'
                    : 'text-zinc-300 hover:bg-hover hover:text-zinc-100',
                )}
              >
                {c.title}
              </Link>
              <button
                aria-label={`Delete "${c.title}"`}
                onClick={() =>
                  remove.mutate(c.id, {
                    onSuccess: () => active && router.replace('/'),
                    onError: (e) => toast.error(e.message),
                  })
                }
                className="absolute top-1/2 right-1.5 hidden -translate-y-1/2 rounded-md p-1 text-zinc-400 group-hover:block hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function SidebarFooter({ open }: { open: boolean }) {
  const { viewer } = useAuth();

  if (viewer === 'member') return <ProfileButton open={open} />;
  if (viewer === 'loading') return null;

  return (
    <div className={cn('border-t border-line p-4', fade(open))} inert={!open}>
      <p className="text-[15px] leading-snug font-semibold text-zinc-50">
        {viewer === 'guest' ? 'Keep what you’ve added' : 'Your docs, your answers'}
      </p>
      <p className="mt-1.5 text-[13px] leading-relaxed text-zinc-400">
        {viewer === 'guest'
          ? 'You’re using a guest session. Create a free account so you never lose your documents and chats.'
          : 'Create a free account to save your documents and never lose access to your chats.'}
      </p>
      <Link
        href="/login?mode=signup"
        className="mt-4 flex h-10 items-center justify-center rounded-full bg-hover text-sm font-medium text-zinc-50 transition-colors hover:bg-zinc-700"
      >
        Sign up for free
      </Link>
    </div>
  );
}

function ProfileButton({ open }: { open: boolean }) {
  const { user } = useAuth();
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const name = displayName(user);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  async function signOut() {
    setMenu(false);
    await getSupabase().auth.signOut();
    router.replace('/');
    router.refresh();
  }

  return (
    <div ref={ref} className="px-2 py-2">
      {menu && (
        // Fixed, so the collapsing panel's clipping can't cut the menu off.
        <div className="animate-fade-up fixed bottom-16 left-2 z-50 w-56 overflow-hidden rounded-xl border border-line bg-raised p-1 shadow-2xl shadow-black/40">
          <div className="px-3 py-2">
            {name && <p className="truncate text-sm font-medium text-zinc-50">{name}</p>}
            <p className="truncate text-xs text-zinc-400">{user?.email}</p>
          </div>
          <Link
            href="/usage"
            onClick={() => setMenu(false)}
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-100 hover:bg-hover"
          >
            <BarChart3 className="h-4 w-4" /> Usage
          </Link>
          <button
            onClick={signOut}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-100 hover:bg-hover"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      )}
      <button
        onClick={() => setMenu((v) => !v)}
        aria-label="Account menu"
        aria-expanded={menu}
        title={open ? undefined : (name ?? user?.email)}
        className={cn(
          'flex h-10 items-center rounded-lg text-left hover:bg-hover',
          open ? 'w-full' : 'w-10',
        )}
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-600 text-xs font-semibold text-zinc-50">
            {initialsFor(user)}
          </span>
        </span>
        <span className={cn('min-w-0 pr-2 leading-tight', fade(open))}>
          <span className="block truncate text-sm text-zinc-100">{name ?? user?.email}</span>
          {name && <span className="block truncate text-xs text-zinc-500">{user?.email}</span>}
        </span>
      </button>
    </div>
  );
}
