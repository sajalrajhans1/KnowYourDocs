'use client';

import { DOCUMENT_LIMITS } from '@kb/shared';
import { ChevronRight, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AuthHeading, AuthLayout } from '@/components/auth/auth-layout';
import { Field, PrimaryButton, TextAreaField } from '@/components/auth/field';
import { StepTransition } from '@/components/auth/step-transition';
import { SampleGlyph, UploadGlyph, WriteGlyph } from '@/components/chat/doc-glyphs';
import { Spinner } from '@/components/ui/primitives';
import { useFileUpload } from '@/hooks/use-file-upload';
import { useAuth } from '@/lib/auth';
import { displayName, NAME_MAX, needsOnboarding, updateProfile } from '@/lib/profile';
import { useCreateDocument } from '@/lib/queries';
import { SAMPLE_DOCUMENT, SAMPLE_QUESTION } from '@/lib/sample-document';

type Step = 'name' | 'document';
const STEPS = ['name', 'document'] as const;
const MODES = ['choose', 'write'] as const;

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
    <AuthLayout
      image="/auth/welcome.webp"
      back={false}
      caption={
        step === 'name'
          ? 'A quiet place for everything you need to know.'
          : 'Start with one document. You can always add more later.'
      }
    >
      <StepDots step={step} />
      <StepTransition
        step={step}
        order={STEPS}
        render={(shown) =>
          shown === 'name' ? (
            <NameStep initial={displayName(user) ?? ''} onDone={() => setStep('document')} />
          ) : (
            <DocumentStep onBack={() => setStep('name')} onFinish={finish} />
          )
        }
      />
    </AuthLayout>
  );
}

/** macOS-style page dots: the current step stretches into a pill. */
function StepDots({ step }: { step: Step }) {
  const current = STEPS.indexOf(step);
  return (
    <div
      className="mb-10 flex items-center gap-1.5"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={current + 1}
      aria-label={`Step ${current + 1} of ${STEPS.length}`}
    >
      {STEPS.map((s, i) => (
        <span
          key={s}
          className="step-dot"
          data-state={i === current ? 'current' : i < current ? 'done' : 'todo'}
        />
      ))}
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
    <form onSubmit={submit}>
      <AuthHeading
        title="What should we call you?"
        subtitle="We’ll use your name to greet you. You can change it any time."
      />
      <Field
        label="Your name"
        autoFocus
        autoComplete="given-name"
        maxLength={NAME_MAX}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      {error && (
        <p className="mt-3 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
      )}
      <div className="mt-6">
        <PrimaryButton type="submit" disabled={!trimmed} loading={saving}>
          Continue
        </PrimaryButton>
      </div>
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
    <div>
      <AuthHeading
        title="Add your first document"
        subtitle="Answers come from what you add. Choose how you’d like to start."
      />

      <StepTransition
        step={mode}
        order={MODES}
        render={(shown) =>
          shown === 'choose' ? (
            <>
              <input {...fileUpload.input} />
              {/* Apple-style grouped list: one soft panel, quiet dividers. */}
              <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
                <ChoiceRow
                  icon={<UploadGlyph />}
                  title="Upload a file"
                  description="PDF, TXT or Markdown, up to 10 MB"
                  onClick={fileUpload.openPicker}
                  loading={fileUpload.isUploading}
                />
                <ChoiceRow
                  icon={<WriteGlyph />}
                  title="Write or paste"
                  description="Notes, a policy, meeting minutes"
                  onClick={() => setMode('write')}
                />
                <ChoiceRow
                  icon={<SampleGlyph />}
                  title="Try a sample"
                  description="A short handbook to see how it works"
                  onClick={addSample}
                  loading={create.isPending}
                />
              </div>
            </>
          ) : (
            <form onSubmit={addOwn} className="space-y-3">
              <Field
                label="Title"
                autoFocus
                maxLength={DOCUMENT_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <TextAreaField
                label="Paste or write your text"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
              {create.error && (
                <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {create.error.message}
                </p>
              )}
              <div className="pt-3">
                <PrimaryButton
                  type="submit"
                  disabled={!title.trim() || !content.trim()}
                  loading={create.isPending}
                >
                  Add document
                </PrimaryButton>
              </div>
              <button
                type="button"
                onClick={() => setMode('choose')}
                className="w-full py-2 text-sm text-zinc-500 transition-colors hover:text-zinc-200"
              >
                Choose another way
              </button>
            </form>
          )
        }
      />

      <div className="mt-10 flex items-center justify-between text-sm">
        <button
          type="button"
          onClick={onBack}
          className="text-zinc-500 transition-colors hover:text-zinc-200"
        >
          Back
        </button>
        <button
          type="button"
          disabled={skipping}
          onClick={() => {
            setSkipping(true);
            void onFinish('/');
          }}
          className="text-zinc-500 transition-colors hover:text-zinc-200"
        >
          Skip for now
        </button>
      </div>
    </div>
  );
}

function ChoiceRow({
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
      className="group flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.04] disabled:opacity-60"
    >
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <span className={loading ? 'opacity-30' : undefined}>{icon}</span>
        {loading && <Loader2 className="absolute h-4 w-4 animate-spin text-accent" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] text-zinc-50">{title}</span>
        <span className="block text-[13px] text-zinc-500">{description}</span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-600 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
