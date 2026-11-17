-- =============================================================================
-- Usage ledger that outlives chats.
--
-- Usage used to be computed from `messages`, so deleting a chat erased its
-- token usage, and also reset the shared key's daily answer count. Every AI
-- answer now also writes a row here (via a trigger on `messages`), and this
-- table has no link to conversations, so deleting a chat leaves usage intact.
-- =============================================================================

create table public.ai_usage (
  id                bigint generated always as identity primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  model             text not null,
  prompt_tokens     integer,
  completion_tokens integer,
  key_source        text not null default 'shared' check (key_source in ('shared', 'own')),
  created_at        timestamptz not null default now()
);

create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

alter table public.ai_usage enable row level security;

create policy "ai_usage: read own"
  on public.ai_usage for select to authenticated
  using (user_id = (select auth.uid()));

create policy "ai_usage: insert own"
  on public.ai_usage for insert to authenticated
  with check (user_id = (select auth.uid()));

-- No update/delete policies: the ledger is append-only for users.

-- Record every AI answer (model set; fixed replies have none). Runs as the
-- inserting user, so the insert policy above applies.
create or replace function public.record_ai_usage()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.role = 'assistant' and new.model is not null then
    insert into public.ai_usage (user_id, model, prompt_tokens, completion_tokens, key_source, created_at)
    values (new.user_id, new.model, new.prompt_tokens, new.completion_tokens, new.key_source, new.created_at);
  end if;
  return new;
end;
$$;

create trigger messages_record_ai_usage
  after insert on public.messages
  for each row execute function public.record_ai_usage();

-- Backfill from the answers that still exist.
insert into public.ai_usage (user_id, model, prompt_tokens, completion_tokens, key_source, created_at)
select user_id, model, prompt_tokens, completion_tokens, key_source, created_at
from public.messages
where role = 'assistant' and model is not null;

-- usage_summary now reads the ledger. Same signature and columns.
create or replace function public.usage_summary(p_days integer default 30)
returns table (
  day               date,
  model             text,
  messages          bigint,
  prompt_tokens     bigint,
  completion_tokens bigint
)
language sql
stable
set search_path = public
as $$
  select
    (u.created_at at time zone 'utc')::date as day,
    u.model                                 as model,
    count(*)                                as messages,
    coalesce(sum(u.prompt_tokens), 0)       as prompt_tokens,
    coalesce(sum(u.completion_tokens), 0)   as completion_tokens
  from ai_usage u
  where u.user_id = (select auth.uid())
    and u.created_at >= now() - make_interval(days => least(greatest(p_days, 1), 365))
  group by 1, 2
  order by 1 desc, 2;
$$;
