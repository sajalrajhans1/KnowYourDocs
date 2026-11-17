'use client';

import { DOCUMENT_LIMITS } from '@kb/shared';
import { ArrowLeft, ArrowRight, FileText, FileUp, PenLine, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LogoMark } from '@/components/logo';
import { Button, ErrorNote, Input, Label, Spinner, Textarea } from '@/components/ui/primitives';
import { useFileUpload } from '@/hooks/use-file-upload';
import { useAuth } from '@/lib/auth';
import { displayName, NAME_MAX, needsOnboarding, updateProfile } from '@/lib/profile';
import { useCreateDocument } from '@/lib/queries';
import { SAMPLE_DOCUMENT, SAMPLE_QUESTION } from '@/lib/sample-document';
import { cn } from '@/lib/utils';

type Step = 'name' | 'document';

/**
 * Two-step onboarding for new accounts: a name (used in greetings and the
 * sidebar), then an optional first document. Finishing or skipping marks the
 * profile as onboarded so it never shows again.
 */
export default function WelcomePage() {
  const router = useRouter();
  const { viewer, user } = useAuth();
  const [step, setStep] = useState<Step>('name');

  // Only members onboard; anyone who already has, goes home.
  useEffect(() => {
    if (viewer === 'anonymous' || viewer === 'guest') router.replace('/login?mode=signup');
    else if (viewer === 'member' && !needsOnboarding(user)) router.replace('/');
  }, [viewer, user, router]);

  async function finish(next: string) {
    try {
      await updateProfile({ onboarded: true });
    } catch {
      // Not fatal: worst case they see onboarding again next time.
    }
    router.replace(next);
  }

  if (viewer !== 'member') {
    return (
      <div className="flex min-h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }

  return (
    <main className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[-35%] left-1/2 h-[70%] w-[120%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(75_139_245/0.14),transparent)]"
      />
      <div className="enter-up relative w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <LogoMark className="h-9 w-9" />
          <Progress step={step} />
        </div>

        {step === 'name' ? (
          <NameStep initial={displayName(user) ?? ''} onDone={() => setStep('document')} />
        ) : (
          <DocumentStep onBack={() => setStep('name')} onFinish={finish} />
        )}
      </div>
    </main>
  );
}

function Progress({ step }: { step: Step }) {
  return (
    <div className="flex items-center gap-3 text-xs text-zinc-500">
      <span>Step {step === 'name' ? 1 : 2} of 2</span>
      <div className="flex gap-1.5">
        {(['name', 'document'] as const).map((s, i) => (
          <span
            key={s}
            className={cn(
              'h-1.5 w-8 rounded-full transition-colors duration-300',
              i <= (step === 'name' ? 0 : 1) ? 'bg-accent' : 'bg-zinc-700',
            )}
          />
        ))}
      </div>
    </div>
  );
}

function NameStep({ initial, onDone }: { initial: string; onDone: () => void }) {
  const [name, setName] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!trimmed) return;
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ full_name: trimmed });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your name.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="animate-fade-up">
      <h1 className="font-serif text-[30px] leading-tight text-zinc-50">
        Welcome! What should we call you?
      </h1>
      <p className="mt-2 text-sm text-zinc-400">
        We’ll use it to greet you. You can change it later.
      </p>

      <div className="mt-8 space-y-1.5">
        <Label htmlFor="name">Your name</Label>
        <Input
          id="name"
          autoFocus
          autoComplete="given-name"
          maxLength={NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Sajal"
        />
      </div>

      {error && (
        <div className="mt-4">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}

      <Button type="submit" className="mt-6 h-11 w-full" disabled={!trimmed} loading={saving}>
        Continue <ArrowRight className="h-4 w-4" />
      </Button>
    </form>
  );
}

function DocumentStep({
  onBack,
  onFinish,
}: {
  onBack: () => void;
  onFinish: (next: string) => Promise<void>;
}) {
  const create = useCreateDocument();
  const [mode, setMode] = useState<'choose' | 'write'>('choose');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [skipping, setSkipping] = useState(false);
  // Uploaded files open a chat scoped to that document.
  const fileUpload = useFileUpload({
    onUploaded: (doc) => void onFinish(`/?doc=${doc.id}`),
  });

  function addSample() {
    create.mutate(SAMPLE_DOCUMENT, {
      onSuccess: () => {
        toast.success('Sample added. Try the question below.');
        void onFinish(`/?q=${encodeURIComponent(SAMPLE_QUESTION)}`);
      },
      onError: (e) => toast.error(e.message),
    });
  }

  function addOwn(e: React.FormEvent) {
    e.preventDefault();
    create.mutate(
      { title: title.trim(), content, tags: [] },
      {
        onSuccess: () => {
          toast.success('Document added. It’s being indexed now.');
          void onFinish('/');
        },
        onError: (err) => toast.error(err.message),
      },
    );
  }

  return (
    <div className="animate-fade-up">
      <h1 className="font-serif text-[30px] leading-tight text-zinc-50">Add your first document</h1>
      <p className="mt-2 text-sm text-zinc-400">
        Answers come from what you add. Upload a file, paste some notes, or start with a sample.
      </p>

      {mode === 'choose' ? (
        <div className="mt-8 grid gap-3">
          <input {...fileUpload.input} />
          <ChoiceCard
            icon={<FileUp className="h-5 w-5" />}
            title="Upload a file"
            description="A PDF, TXT or Markdown file up to 10 MB. We’ll pull out the text."
            onClick={fileUpload.openPicker}
            loading={fileUpload.isUploading}
          />
          <ChoiceCard
            icon={<PenLine className="h-5 w-5" />}
            title="Write or paste a document"
            description="Notes, a policy, meeting minutes, anything in plain text or Markdown."
            onClick={() => setMode('write')}
          />
          <ChoiceCard
            icon={<Sparkles className="h-5 w-5 text-accent" />}
            title="Use a sample document"
            description="A short company handbook to see how answers and citations work."
            onClick={addSample}
            loading={create.isPending}
          />
        </div>
      ) : (
        <form onSubmit={addOwn} className="mt-8 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="doc-title">Title</Label>
            <Input
              id="doc-title"
              autoFocus
              maxLength={DOCUMENT_LIMITS.titleMax}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Team handbook"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="doc-content">Content</Label>
            <Textarea
              id="doc-content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Paste or write your text here…"
              className="min-h-[200px] text-[13px] leading-relaxed"
            />
          </div>
          {create.error && <ErrorNote>{create.error.message}</ErrorNote>}
          <div className="flex gap-2">
            <Button type="button" variant="secondary" onClick={() => setMode('choose')}>
              Back
            </Button>
            <Button
              type="submit"
              className="flex-1"
              disabled={!title.trim() || !content.trim()}
              loading={create.isPending}
            >
              <FileText className="h-4 w-4" /> Add document
            </Button>
          </div>
        </form>
      )}

      <div className="mt-8 flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-4 w-4" /> Back
        </button>
        <button
          type="button"
          disabled={skipping}
          onClick={() => {
            setSkipping(true);
            void onFinish('/');
          }}
          className="text-zinc-400 underline-offset-4 hover:text-zinc-100 hover:underline"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}

function ChoiceCard({
  icon,
  title,
  description,
  onClick,
  loading,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  onClick: () => void;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="flex items-start gap-4 rounded-2xl border border-line bg-raised p-4 text-left transition-colors hover:border-zinc-600 hover:bg-hover disabled:opacity-60"
    >
      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-hover text-zinc-200">
        {loading ? <Spinner className="h-5 w-5" /> : icon}
      </span>
      <span>
        <span className="block font-medium text-zinc-50">{title}</span>
        <span className="mt-1 block text-sm leading-relaxed text-zinc-400">{description}</span>
      </span>
    </button>
  );
}
