'use client';

import { MessageSquarePlus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Spinner } from '@/components/ui/primitives';
import { useConversations, useDeleteConversation } from '@/lib/queries';
import { cn, timeAgo } from '@/lib/utils';

export function ConversationList() {
  const pathname = usePathname();
  const router = useRouter();
  const { data: conversations, isLoading } = useConversations();
  const remove = useDeleteConversation();

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-zinc-200 bg-white/60 dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className="p-3">
        <Link
          href="/chat"
          className="flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
        >
          <MessageSquarePlus className="h-4 w-4" /> New chat
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3">
        {isLoading && (
          <div className="flex justify-center py-6">
            <Spinner className="h-4 w-4" />
          </div>
        )}
        {conversations?.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-zinc-400">
            Your conversations will appear here.
          </p>
        )}
        <ul className="space-y-0.5">
          {conversations?.map((c) => {
            const href = `/chat/${c.id}`;
            const active = pathname === href;
            return (
              <li key={c.id} className="group relative">
                <Link
                  href={href}
                  className={cn(
                    'block rounded-lg px-3 py-2 pr-8 text-sm',
                    active
                      ? 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-600 hover:bg-zinc-50 dark:text-zinc-400 dark:hover:bg-zinc-800/50',
                  )}
                >
                  <span className="block truncate">{c.title}</span>
                  <span className="text-xs text-zinc-400">{timeAgo(c.updatedAt)}</span>
                </Link>
                <button
                  aria-label="Delete conversation"
                  onClick={() =>
                    remove.mutate(c.id, {
                      onSuccess: () => active && router.replace('/chat'),
                      onError: (e) => toast.error(e.message),
                    })
                  }
                  className="absolute top-2 right-2 hidden rounded p-1 text-zinc-400 group-hover:block hover:bg-zinc-200 hover:text-red-600 dark:hover:bg-zinc-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
