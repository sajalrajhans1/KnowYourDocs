'use client';

import { type ConversationSummary } from '@kb/shared';
import { MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import {
  useConversations,
  useDeleteConversation,
  usePinConversation,
  useRenameConversation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Matches the `.chat-row` collapse in globals.css. */
const REMOVE_ANIMATION_MS = 380;
const MENU_HEIGHT = 124;

interface MenuState {
  chat: ConversationSummary;
  top: number;
  left: number;
}

const byPinnedAt = (a: ConversationSummary, b: ConversationSummary) =>
  (b.pinnedAt ?? '').localeCompare(a.pinnedAt ?? '');

export function ChatHistory() {
  const pathname = usePathname();
  const router = useRouter();
  const { hasSession } = useAuth();
  const { data: conversations } = useConversations();
  const rename = useRenameConversation();
  const pin = usePinConversation();
  const remove = useDeleteConversation();

  const [menu, setMenu] = useState<MenuState | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<ConversationSummary | null>(null);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());

  if (!hasSession || !conversations?.length) return null;

  const pinned = conversations.filter((c) => c.pinnedAt).sort(byPinnedAt);
  const recent = conversations.filter((c) => !c.pinnedAt);

  function openMenu(chat: ConversationSummary, button: HTMLElement) {
    if (menu?.chat.id === chat.id) return setMenu(null);
    const rect = button.getBoundingClientRect();
    const below = rect.bottom + 4;
    setMenu({
      chat,
      left: rect.left,
      top: below + MENU_HEIGHT > window.innerHeight ? rect.top - 4 - MENU_HEIGHT : below,
    });
  }

  function commitRename(chat: ConversationSummary, value: string) {
    setRenamingId(null);
    const title = value.trim();
    if (!title || title === chat.title) return;
    rename.mutate(
      { id: chat.id, title },
      { onError: (e) => toast.error(`Couldn’t rename: ${e.message}`) },
    );
  }

  function togglePin(chat: ConversationSummary) {
    const next = !chat.pinnedAt;
    pin.mutate(
      { id: chat.id, pinned: next },
      { onError: (e) => toast.error(`Couldn’t ${next ? 'pin' : 'unpin'}: ${e.message}`) },
    );
  }

  function confirmDelete(chat: ConversationSummary) {
    setConfirming(null);
    if (pathname === `/chat/${chat.id}`) router.replace('/');
    setRemoving((s) => new Set(s).add(chat.id));
    // Let the row collapse first; the mutation then drops it from the cache.
    window.setTimeout(() => {
      remove.mutate(chat.id, {
        onSettled: () =>
          setRemoving((s) => {
            const next = new Set(s);
            next.delete(chat.id);
            return next;
          }),
        onError: (e) => toast.error(`Couldn’t delete: ${e.message}`),
      });
    }, REMOVE_ANIMATION_MS);
  }

  const row = (c: ConversationSummary) => (
    <ChatRow
      key={c.id}
      chat={c}
      active={pathname === `/chat/${c.id}`}
      menuOpen={menu?.chat.id === c.id}
      renaming={renamingId === c.id}
      removing={removing.has(c.id)}
      onMenu={(button) => openMenu(c, button)}
      onRename={(value) => commitRename(c, value)}
      onCancelRename={() => setRenamingId(null)}
    />
  );

  return (
    <div className="mt-5 px-2 pb-3">
      {pinned.length > 0 && (
        <>
          <p className="px-2.5 pb-1.5 text-xs font-medium text-zinc-400">Pinned</p>
          <ul className="mb-4">{pinned.map(row)}</ul>
        </>
      )}
      {recent.length > 0 && (
        <>
          <p className="px-2.5 pb-1.5 text-xs font-medium text-zinc-400">Chats</p>
          <ul>{recent.map(row)}</ul>
        </>
      )}

      {menu && (
        <ChatMenu
          state={menu}
          onClose={() => setMenu(null)}
          onRename={() => {
            setRenamingId(menu.chat.id);
            setMenu(null);
          }}
          onPin={() => {
            togglePin(menu.chat);
            setMenu(null);
          }}
          onDelete={() => {
            setConfirming(menu.chat);
            setMenu(null);
          }}
        />
      )}

      {confirming && (
        <ConfirmDelete
          chat={confirming}
          onCancel={() => setConfirming(null)}
          onConfirm={() => confirmDelete(confirming)}
        />
      )}
    </div>
  );
}

function ChatRow({
  chat,
  active,
  menuOpen,
  renaming,
  removing,
  onMenu,
  onRename,
  onCancelRename,
}: {
  chat: ConversationSummary;
  active: boolean;
  menuOpen: boolean;
  renaming: boolean;
  removing: boolean;
  onMenu: (button: HTMLElement) => void;
  onRename: (value: string) => void;
  onCancelRename: () => void;
}) {
  return (
    <li className="chat-row" data-removing={removing ? '' : undefined} aria-hidden={removing}>
      <div>
        <div className="group relative py-px">
          {renaming ? (
            <RenameInput initial={chat.title} onCommit={onRename} onCancel={onCancelRename} />
          ) : (
            <Link
              href={`/chat/${chat.id}`}
              title={chat.title}
              className={cn(
                'chat-row-link block truncate rounded-lg py-2 pr-9 pl-2.5 text-sm transition-colors',
                active || menuOpen
                  ? 'bg-hover text-zinc-50'
                  : 'text-zinc-300 hover:bg-hover hover:text-zinc-100',
              )}
            >
              {chat.title}
            </Link>
          )}
          {!renaming && (
            <button
              type="button"
              aria-label={`Options for "${chat.title}"`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={(e) => onMenu(e.currentTarget)}
              className={cn(
                'absolute top-1/2 right-1.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 transition-opacity hover:bg-white/[0.06] hover:text-zinc-100 focus-visible:opacity-100',
                menuOpen || active
                  ? 'opacity-100'
                  : 'opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
              )}
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function RenameInput({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit: (value: string) => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    if (commit) onCommit(ref.current?.value ?? initial);
    else onCancel();
  };

  return (
    <input
      ref={ref}
      defaultValue={initial}
      maxLength={200}
      aria-label="Chat name"
      onBlur={() => finish(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish(true);
        if (e.key === 'Escape') finish(false);
      }}
      className="block w-full rounded-lg border border-accent/60 bg-raised py-[7px] pr-2 pl-2.5 text-sm text-zinc-50 outline-none"
    />
  );
}

function ChatMenu({
  state,
  onClose,
  onRename,
  onPin,
  onDelete,
}: {
  state: MenuState;
  onClose: () => void;
  onRename: () => void;
  onPin: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onClose = () => closeRef.current();
    ref.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onDown = (e: MouseEvent) => {
      const target = e.target as Element;
      // The row's own "…" button toggles the menu itself.
      if (ref.current?.contains(target) || target.closest('[aria-haspopup="menu"]')) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onClose);
    document.addEventListener('scroll', onClose, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onClose);
      document.removeEventListener('scroll', onClose, true);
    };
  }, []);

  const item =
    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors outline-none';

  return createPortal(
    <div
      ref={ref}
      role="menu"
      style={{ top: state.top, left: state.left }}
      className="menu-pop fixed z-50 w-48 rounded-xl border border-line bg-raised p-1 shadow-2xl shadow-black/40"
    >
      <button
        role="menuitem"
        onClick={onRename}
        className={cn(item, 'text-zinc-100 hover:bg-hover focus-visible:bg-hover')}
      >
        <Pencil className="h-4 w-4" /> Rename
      </button>
      <button
        role="menuitem"
        onClick={onPin}
        className={cn(item, 'text-zinc-100 hover:bg-hover focus-visible:bg-hover')}
      >
        {state.chat.pinnedAt ? (
          <>
            <PinOff className="h-4 w-4" /> Unpin chat
          </>
        ) : (
          <>
            <Pin className="h-4 w-4" /> Pin chat
          </>
        )}
      </button>
      <div className="mx-2 my-1 h-px bg-line" />
      <button
        role="menuitem"
        onClick={onDelete}
        className={cn(item, 'text-red-400 hover:bg-red-500/10 focus-visible:bg-red-500/10')}
      >
        <Trash2 className="h-4 w-4" /> Delete
      </button>
    </div>,
    document.body,
  );
}

/** Matches `.dialog-*[data-closing]` in globals.css. */
const DIALOG_CLOSE_MS = 150;

function ConfirmDelete({
  chat,
  onCancel,
  onConfirm,
}: {
  chat: ConversationSummary;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [closing, setClosing] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const close = (then: () => void) => {
    if (closing) return;
    setClosing(true);
    window.setTimeout(then, DIALOG_CLOSE_MS);
  };

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(onCancel);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      data-closing={closing ? '' : undefined}
    >
      <div
        className="dialog-backdrop absolute inset-0 bg-black/60 backdrop-blur-[2px]"
        onClick={() => close(onCancel)}
      />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-chat-title"
        aria-describedby="delete-chat-body"
        className="dialog-panel relative w-full max-w-[400px] rounded-2xl border border-line bg-raised p-6 shadow-2xl shadow-black/50"
      >
        <h2 id="delete-chat-title" className="text-lg font-semibold text-zinc-50">
          Delete chat?
        </h2>
        <p id="delete-chat-body" className="mt-2 text-sm leading-relaxed text-zinc-400">
          Are you sure you want to delete{' '}
          <span className="font-medium break-words text-zinc-100">“{chat.title}”</span>? This
          removes the chat and all its messages. It can’t be undone.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <button
            ref={cancelRef}
            onClick={() => close(onCancel)}
            className="h-10 rounded-full px-5 text-sm font-medium text-zinc-100 transition-colors hover:bg-hover"
          >
            Cancel
          </button>
          <button
            onClick={() => close(onConfirm)}
            className="h-10 rounded-full bg-red-600 px-5 text-sm font-medium text-white transition-colors hover:bg-red-500 active:scale-[0.98]"
          >
            Delete
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
