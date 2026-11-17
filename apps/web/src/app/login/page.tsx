'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { AuthHeading, AuthLayout } from '@/components/auth/auth-layout';
import { Field, PrimaryButton } from '@/components/auth/field';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase/client';

type Mode = 'signin' | 'signup';

function LoginForm({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  const router = useRouter();
  const params = useSearchParams();
  const { viewer } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get('error') ? 'That confirmation link is invalid or has expired.' : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const isGuest = viewer === 'guest';

  /** New accounts go through onboarding; returning ones go home. */
  function done(next = '/') {
    router.replace(next);
    router.refresh();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setNotice(null);
    const supabase = getSupabase();

    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return setError(error.message);
        return done();
      }

      if (isGuest) {
        // Upgrade the guest account in place: same user id, so their
        // documents and chats stay theirs.
        const { data, error } = await supabase.auth.updateUser(
          { email, password },
          { emailRedirectTo: `${window.location.origin}/auth/callback` },
        );
        if (error) return setError(error.message);
        if (data.user?.email === email) return done('/welcome');
        return setNotice('Check your inbox to confirm your email. Your documents are kept.');
      }

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
      });
      if (error) return setError(error.message);
      if (!data.session) {
        setNotice('Check your inbox to confirm your email, then log in.');
        setMode('signin');
        return;
      }
      done('/welcome');
    } finally {
      setLoading(false);
    }
  }

  const title =
    mode === 'signin' ? 'Welcome back' : isGuest ? 'Save your work' : 'Create your account';
  const subtitle =
    mode === 'signin'
      ? 'Sign in to your documents and conversations.'
      : isGuest
        ? 'Keep the documents and chats from this guest session.'
        : 'It’s free, and your documents stay private to you.';

  return (
    <>
      {/* Switching sign-in / sign-up keeps what was typed; only the heading animates. */}
      <div key={mode} className="step-in">
        <AuthHeading title={title} subtitle={subtitle} />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <Field
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field
          label="Password"
          type="password"
          autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
          required
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={mode === 'signup' ? 'At least 6 characters.' : undefined}
        />

        {error && (
          <p className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>
        )}
        {notice && (
          <p className="rounded-2xl bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {notice}
          </p>
        )}
        {mode === 'signin' && isGuest && (
          <p className="px-1 text-xs leading-relaxed text-zinc-500">
            Signing in to another account leaves this guest session behind. To keep what you’ve
            added, create an account instead.
          </p>
        )}

        <div className="pt-3">
          <PrimaryButton type="submit" loading={loading}>
            {mode === 'signin' ? 'Continue' : 'Create account'}
          </PrimaryButton>
        </div>
      </form>

      <p className="mt-8 text-center text-sm text-zinc-500">
        {mode === 'signin' ? 'New to KnowYourDocs?' : 'Already have an account?'}{' '}
        <button
          type="button"
          className="font-medium text-accent transition-colors hover:text-accent-hover"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setError(null);
            setNotice(null);
          }}
        >
          {mode === 'signin' ? 'Create an account' : 'Sign in'}
        </button>
      </p>
    </>
  );
}

function LoginScreen() {
  const params = useSearchParams();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin');

  useEffect(() => {
    setMode(params.get('mode') === 'signup' ? 'signup' : 'signin');
  }, [params]);

  return (
    <AuthLayout
      image={mode === 'signup' ? '/auth/signup.webp' : '/auth/login.webp'}
      caption={
        mode === 'signup'
          ? 'Bring your notes, policies and PDFs. Ask anything, and see exactly where each answer came from.'
          : 'Your documents, ready when you are.'
      }
    >
      <LoginForm mode={mode} setMode={setMode} />
    </AuthLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginScreen />
    </Suspense>
  );
}
