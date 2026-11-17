-- =============================================================================
-- Knowledge base schema: documents, chunks (pgvector), conversations, messages.
--
-- Security model: every table carries `user_id` and has RLS enabled. The API
-- talks to Postgres *as the end user* (it forwards the user's Supabase JWT), so
-- these policies are the single source of truth for data isolation — the API
-- never holds a key that can bypass them.
-- =============================================================================

create extension if not exists vector with schema extensions;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- documents
-- -----------------------------------------------------------------------------
create table public.documents (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 300),
  content          text not null default '' check (char_length(content) <= 500000),
  tags             text[] not null default '{}',
  source           text not null default 'manual' check (source in ('manual', 'upload')),

  -- Ingestion bookkeeping. `content_hash` lets us skip re-embedding when only
  -- the title/tags change, and guards against out-of-order ingestion jobs.
  content_hash     text,
  ingestion_status text not null default 'pending'
                   check (ingestion_status in ('pending', 'processing', 'ready', 'failed')),
  ingestion_error  text,
  embedding_model  text,
  indexed_at       timestamptz,

  -- Cheap list views: the documents list never has to ship full bodies.
  excerpt          text generated always as (left(content, 280)) stored,

  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index documents_user_updated_idx on public.documents (user_id, updated_at desc);
create index documents_tags_idx on public.documents using gin (tags);

create trigger documents_set_updated_at
  before update of title, content, tags on public.documents
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- document_chunks
--
-- The embedding dimension is fixed at the column level (pgvector requires it
-- for indexing). 768 works for gemini-embedding-001 / text-embedding-3-* (via
-- the `dimensions` param, Matryoshka truncation) and nomic-embed-text natively.
-- Changing it = new migration + `POST /documents/reindex`.
-- -----------------------------------------------------------------------------
create table public.document_chunks (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chunk_index  integer not null,
  content      text not null,
  token_count  integer not null,
  metadata     jsonb not null default '{}'::jsonb,
  embedding    extensions.vector(768) not null,
  fts          tsvector generated always as (to_tsvector('english', content)) stored,
  created_at   timestamptz not null default now(),
  unique (document_id, chunk_index)
);

-- HNSW over cosine distance: good recall without the training step IVFFlat needs,
-- and it stays accurate as data is inserted incrementally.
create index document_chunks_embedding_idx
  on public.document_chunks using hnsw (embedding extensions.vector_cosine_ops);
create index document_chunks_fts_idx on public.document_chunks using gin (fts);
create index document_chunks_user_idx on public.document_chunks (user_id);
create index document_chunks_document_idx on public.document_chunks (document_id);

-- -----------------------------------------------------------------------------
-- conversations + messages
-- -----------------------------------------------------------------------------
create table public.conversations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null default 'New conversation' check (char_length(title) <= 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index conversations_user_updated_idx on public.conversations (user_id, updated_at desc);

create table public.messages (
  id                uuid primary key default gen_random_uuid(),
  conversation_id   uuid not null references public.conversations (id) on delete cascade,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role              text not null check (role in ('user', 'assistant')),
  content           text not null,
  -- Citations: snapshot of the chunks that were placed in the prompt.
  sources           jsonb not null default '[]'::jsonb,
  -- Usage tracking (assistant messages only).
  model             text,
  prompt_tokens     integer,
  completion_tokens integer,
  created_at        timestamptz not null default now()
);

create index messages_conversation_created_idx on public.messages (conversation_id, created_at);
create index messages_user_created_idx on public.messages (user_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- `(select auth.uid())` is wrapped in a sub-select so Postgres evaluates it once
-- per statement instead of once per row (Supabase performance guidance).
-- -----------------------------------------------------------------------------
alter table public.documents       enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations   enable row level security;
alter table public.messages        enable row level security;

create policy "documents: owner full access" on public.documents
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "chunks: owner full access" on public.document_chunks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.documents d
      where d.id = document_id and d.user_id = (select auth.uid())
    )
  );

create policy "conversations: owner full access" on public.conversations
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "messages: owner full access" on public.messages
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = (select auth.uid())
    )
  );
