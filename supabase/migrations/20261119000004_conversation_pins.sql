-- Pinned chats: pinned ones list first in the sidebar, most recently pinned on top.
alter table public.conversations add column if not exists pinned_at timestamptz;

create index if not exists conversations_user_pinned_idx
  on public.conversations (user_id, pinned_at desc)
  where pinned_at is not null;
