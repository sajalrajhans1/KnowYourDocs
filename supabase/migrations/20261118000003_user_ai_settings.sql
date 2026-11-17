-- =============================================================================
-- Bring your own key: per-user AI provider settings.
--
-- The API key is stored only as AES-256-GCM ciphertext produced by the API with
-- a secret that lives in the API's environment (never in the database), so a
-- database leak alone doesn't expose anyone's key. RLS keeps each row private
-- to its owner, like every other table.
-- =============================================================================

create table public.user_ai_settings (
  user_id            uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  provider           text not null check (provider in ('openai', 'gemini', 'groq', 'openrouter', 'together')),
  model              text not null check (char_length(model) between 1 and 120),
  api_key_ciphertext text not null,
  key_last4          text not null check (char_length(key_last4) <= 4),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create trigger user_ai_settings_set_updated_at
  before update on public.user_ai_settings
  for each row execute function public.set_updated_at();

alter table public.user_ai_settings enable row level security;

create policy "ai settings: owner full access" on public.user_ai_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Which key produced each answer: the app's shared key (subject to a daily
-- fair-use limit) or the user's own. Existing rows are shared-key answers.
alter table public.messages
  add column key_source text not null default 'shared' check (key_source in ('shared', 'own'));

-- Counting today's shared-key answers is a hot path on every chat turn.
create index messages_user_shared_today_idx
  on public.messages (user_id, created_at desc)
  where role = 'assistant' and key_source = 'shared';
