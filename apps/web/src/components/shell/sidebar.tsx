'use client';

import { BarChart3, Library, LogOut, PanelLeftClose, SquarePen, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { LogoMark, Wordmark } from '@/components/logo';
import { initialsFor, useAuth } from '@/lib/auth';
import { useConversations, useDeleteConversation } from '@/lib/queries';
import { getSupabase } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

const NAV = [
  { href: '/', label: 'New chat', icon: SquarePen, match: (p: string) => p === '/' },
  {
    href: '/documents',
    label: 'Your documents',
    icon: Library,
    match: (p: string) => p.startsWith('/documents'),
  },
];

export function Sidebar({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const pathname = usePathname();

  return (
    <aside
      className={cn(
        'z-40 flex h-full shrink-0 flex-col border-r border-line bg-sidebar transition-[width] duration-200 ease-out',
        open ? 'w-[260px] max-md:fixed max-md:inset-y-0 max-md:left-0' : 'w-[60px] max-md:hidden',
      )}
    >
      {/* Header: the logo doubles as the open/close toggle */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center',
          open ? 'justify-between px-3' : 'justify-center',
        )}
      >
        <button
          onClick={onToggle}
          aria-label={open ? 'Close sidebar' : 'Open sidebar'}
          title={open ? 'Close sidebar' : 'Open sidebar'}
          className="flex h-9 items-center gap-2 rounded-lg px-1.5 text-zinc-100 hover:bg-hover"
        >
          <LogoMark />
          {open && <Wordmark />}
        </button>
        {open && (
          <button
            onClick={onToggle}
            aria-label="Close sidebar"
            title="Close sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-hover hover:text-zinc-100"
          >
            <PanelLeftClose className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      <nav className={cn('flex flex-col gap-0.5', open ? 'px-2' : 'items-center px-0')}>
        {NAV.map(({ href, label, icon: Icon, match }) => (
          <Link
            key={href}
            href={href}
            title={open ? undefined : label}
            aria-label={label}
            className={cn(
              'flex items-center gap-3 rounded-lg text-sm text-zinc-100 transition-colors hover:bg-hover',
              open ? 'h-9 px-2.5' : 'h-10 w-10 justify-center',
              match(pathname) && 'bg-hover',
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            {open && label}
          </Link>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto">{open && <ChatHistory />}</div>

      <SidebarFooter open={open} />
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
  if (viewer === 'loading' || !open) return <div className="h-3" />;

  return (
    <div className="border-t border-line p-4">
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

  const avatar = (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-zinc-600 text-xs font-semibold text-zinc-50">
      {initialsFor(user)}
    </span>
  );

  return (
    <div ref={ref} className={cn('relative p-2', !open && 'flex justify-center')}>
      {menu && (
        <div className="animate-fade-up absolute bottom-full left-2 z-50 mb-1 w-56 overflow-hidden rounded-xl border border-line bg-raised p-1 shadow-2xl shadow-black/40">
          <p className="truncate px-3 py-2 text-xs text-zinc-400">{user?.email}</p>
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
        className={cn(
          'flex items-center gap-2.5 rounded-lg text-left hover:bg-hover',
          open ? 'w-full px-2 py-1.5' : 'p-1',
        )}
      >
        {avatar}
        {open && <span className="min-w-0 truncate text-sm text-zinc-100">{user?.email}</span>}
      </button>
    </div>
  );
}
