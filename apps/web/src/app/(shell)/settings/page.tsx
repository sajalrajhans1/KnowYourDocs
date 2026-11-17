'use client';

import {
  type AiSettingsResponse,
  BYOK_PROVIDERS,
  type ByokProviderId,
  saveAiSettingsSchema,
} from '@kb/shared';
import { ExternalLink, KeyRound, Lock, Settings as SettingsIcon } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Field, PrimaryButton } from '@/components/auth/field';
import { Button, EmptyState, Spinner } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import { displayName, NAME_MAX, updateProfile } from '@/lib/profile';
import { useAiSettings, useRemoveAiSettings, useSaveAiSettings } from '@/lib/queries';
import { cn } from '@/lib/utils';

const providerById = (id: ByokProviderId) => BYOK_PROVIDERS.find((p) => p.id === id)!;

export default function SettingsPage() {
  const { viewer } = useAuth();

  return (
    <div className="mx-auto max-w-2xl px-4 pt-16 pb-16 sm:px-6">
      <header className="mb-10">
        <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Settings</h1>
        <p className="mt-1 text-sm text-zinc-400">Your profile and the AI behind your answers.</p>
      </header>

      {viewer === 'loading' ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : viewer === 'anonymous' ? (
        <EmptyState
          icon={<SettingsIcon className="h-6 w-6" />}
          title="Sign in to manage settings"
          description="Create a free account to save your name and use your own AI key."
          action={
            <Link href="/login?mode=signup">
              <Button>Sign up for free</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-10">
          {viewer === 'member' && <ProfileSection />}
          <AiProviderSection />
        </div>
      )}
    </div>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="text-[17px] font-semibold tracking-tight text-zinc-50">{title}</h2>
      <p className="mt-1 mb-5 text-sm leading-relaxed text-zinc-400">{description}</p>
      {children}
    </section>
  );
}

function ProfileSection() {
  const { user } = useAuth();
  const current = displayName(user) ?? '';
  const [name, setName] = useState(current);
  const [saving, setSaving] = useState(false);
  useEffect(() => setName(current), [current]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ full_name: name.trim() });
      toast.success('Name updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save your name.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section title="Profile" description="How KnowYourDocs greets you.">
      <form onSubmit={save} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="flex-1">
          <Field
            label="Your name"
            autoComplete="given-name"
            maxLength={NAME_MAX}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <PrimaryButton
          type="submit"
          className="h-14 sm:w-32"
          disabled={!name.trim() || name.trim() === current}
          loading={saving}
        >
          Save
        </PrimaryButton>
      </form>
    </Section>
  );
}

function AiProviderSection() {
  const { data, isLoading, error } = useAiSettings();

  return (
    <Section
      title="AI provider"
      description="Answers use KnowYourDocs’ shared key by default, with a daily limit. Add your own key for unlimited answers on the provider and model you choose."
    >
      {isLoading || !data ? (
        error ? (
          <p className="text-sm text-red-300">{error.message}</p>
        ) : (
          <div className="flex justify-center py-8">
            <Spinner />
          </div>
        )
      ) : (
        <div className="space-y-5">
          <KeyStatus data={data} />
          {data.byokEnabled ? (
            <KeyForm data={data} />
          ) : (
            <p className="rounded-2xl bg-white/[0.03] px-4 py-3 text-sm text-zinc-400">
              Adding your own key isn’t enabled on this server yet.
            </p>
          )}
        </div>
      )}
    </Section>
  );
}

function KeyStatus({ data }: { data: AiSettingsResponse }) {
  const remove = useRemoveAiSettings();

  if (data.own) {
    const provider = providerById(data.own.provider);
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
          <KeyRound className="h-[18px] w-[18px]" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] text-zinc-50">
            Using your {provider.label} key{' '}
            <span className="font-mono text-sm text-zinc-400">••••{data.own.keyLast4}</span>
          </p>
          <p className="truncate text-[13px] text-zinc-500">Model: {data.own.model}</p>
        </div>
        <button
          onClick={() =>
            remove.mutate(undefined, {
              onSuccess: () => toast.success('Key removed. Back to the shared key.'),
              onError: (e) => toast.error(e.message),
            })
          }
          disabled={remove.isPending}
          className="shrink-0 rounded-full px-3 py-1.5 text-sm text-red-300 transition-colors hover:bg-red-500/10 disabled:opacity-50"
        >
          {remove.isPending ? 'Removing…' : 'Remove'}
        </button>
      </div>
    );
  }

  const { dailyLimit, usedToday, model } = data.shared;
  const pct = dailyLimit ? Math.min(100, Math.round((usedToday / dailyLimit) * 100)) : 0;
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-4">
      <p className="text-[15px] text-zinc-50">Using the shared key</p>
      <p className="text-[13px] text-zinc-500">Model: {model}</p>
      {dailyLimit !== null && (
        <div className="mt-4">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-500',
                pct >= 100 ? 'bg-red-400' : 'bg-accent',
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            {usedToday} of {dailyLimit} free answers used today · resets at midnight UTC
          </p>
        </div>
      )}
    </div>
  );
}

function KeyForm({ data }: { data: AiSettingsResponse }) {
  const save = useSaveAiSettings();
  const [provider, setProvider] = useState<ByokProviderId>(data.own?.provider ?? 'openai');
  const [model, setModel] = useState(data.own?.model ?? providerById('openai').defaultModel);
  const [modelTouched, setModelTouched] = useState(Boolean(data.own));
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const current = providerById(provider);

  function choose(id: ByokProviderId) {
    setProvider(id);
    // Suggest the provider's default model unless the user typed their own.
    if (!modelTouched) setModel(providerById(id).defaultModel);
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = saveAiSettingsSchema.safeParse({ provider, model, apiKey });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check the form');
    setError(null);
    save.mutate(parsed.data, {
      onSuccess: () => {
        setApiKey('');
        toast.success(`Key verified with ${current.label} and saved.`);
      },
      onError: (err) => setError(err.message),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm font-medium text-zinc-300">
        {data.own ? 'Replace your key' : 'Use your own key'}
      </p>

      <div role="radiogroup" aria-label="Provider" className="flex flex-wrap gap-2">
        {BYOK_PROVIDERS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={provider === p.id}
            onClick={() => choose(p.id)}
            className={cn(
              'rounded-full border px-3.5 py-1.5 text-sm transition-colors',
              provider === p.id
                ? 'border-accent/60 bg-accent-soft text-zinc-50'
                : 'border-white/[0.08] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-100',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      <Field
        label="Model"
        value={model}
        onChange={(e) => {
          setModel(e.target.value);
          setModelTouched(true);
        }}
        autoComplete="off"
        spellCheck={false}
      />
      <Field
        label={`${current.label} API key${current.keyHint ? ` (${current.keyHint})` : ''}`}
        type="password"
        value={apiKey}
        onChange={(e) => setApiKey(e.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
      <a
        href={current.keyUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 px-1 text-xs text-accent hover:text-accent-hover"
      >
        Get your {current.label} key <ExternalLink className="h-3 w-3" />
      </a>

      {error && <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <PrimaryButton type="submit" loading={save.isPending} disabled={!apiKey.trim()}>
        Save &amp; test key
      </PrimaryButton>

      <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-zinc-500">
        <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        We test the key with one tiny request, then store it encrypted. It’s never shown again, only
        its last four characters. Your documents are always indexed with the shared embedding model,
        so search stays consistent.
      </p>
    </form>
  );
}
