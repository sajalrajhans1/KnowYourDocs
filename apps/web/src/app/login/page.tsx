'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { LogoMark } from '@/components/logo';
import { Button, ErrorNote, Input, Label } from '@/components/ui/primitives';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase/client';

type Mode = 'signin' | 'signup';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { viewer } = useAuth();
  const [mode, setMode] = useState<Mode>(params.get('mode') === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get('error') ? 'That confirmation link is invalid or has expired.' : null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const isGuest = viewer === 'guest';

  useEffect(() => {
    setMode(params.get('mode') === 'signup' ? 'signup' : 'signin');
  }, [params]);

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
      ? 'Log in to your documents and chats.'
      : isGuest
        ? 'Keep the documents and chats from this guest session.'
        : 'Free, and your documents stay private to you.';

  return (
    <>
      <div className="mb-8 text-center">
        <h1 className="font-serif text-[28px] text-zinc-50">{title}</h1>
        <p className="mt-2 text-sm text-zinc-400">{subtitle}</p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'signup' ? 'At least 6 characters' : undefined}
          />
        </div>

        {error && <ErrorNote>{error}</ErrorNote>}
        {notice && (
          <div className="rounded-xl border border-emerald-900 bg-emerald-950/60 px-3.5 py-2.5 text-sm text-emerald-300">
            {notice}
          </div>
        )}
        {mode === 'signin' && isGuest && (
          <p className="text-xs leading-relaxed text-zinc-500">
            Logging in to an existing account leaves this guest session behind. To keep what you’ve
            added, create a new account instead.
          </p>
        )}

        <Button type="submit" className="h-11 w-full rounded-full" loading={loading}>
          {mode === 'signin' ? 'Log in' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-400">
        {mode === 'signin' ? 'New to KnowYourDocs?' : 'Already have an account?'}{' '}
        <button
          type="button"
          className="font-medium text-zinc-50 underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === 'signin' ? 'signup' : 'signin');
            setError(null);
            setNotice(null);
          }}
        >
          {mode === 'signin' ? 'Sign up for free' : 'Log in'}
        </button>
      </p>
    </>
  );
}

export default function LoginPage() {
  return (
    <main className="relative flex min-h-full flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[-35%] left-1/2 h-[70%] w-[120%] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgb(75_139_245/0.14),transparent)]"
      />
      <Link
        href="/"
        className="absolute top-4 left-4 flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm text-zinc-400 hover:bg-hover hover:text-zinc-100"
      >
        <ArrowLeft className="h-4 w-4" /> Back
      </Link>
      <div className="relative w-full max-w-sm">
        <Link
          href="/"
          className="enter-up mb-8 flex items-center justify-center gap-2 text-zinc-50"
        >
          <LogoMark className="h-8 w-8" />
          <span className="text-lg font-semibold tracking-tight">KnowYourDocs</span>
        </Link>
        <div className="enter-up" style={{ '--enter-delay': '120ms' } as React.CSSProperties}>
          <Suspense>
            <LoginForm />
          </Suspense>
        </div>
      </div>
    </main>
  );
}
