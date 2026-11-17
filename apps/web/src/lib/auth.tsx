'use client';

import { type Session, type User } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getSupabase } from './supabase/client';

/**
 * Three kinds of visitor:
 *  - `anonymous`: no session yet (just landed). Nothing is stored for them.
 *  - `guest`: a Supabase *anonymous* user, created the first time they do
 *    something (send a message, create a document). They get real, RLS-scoped
 *    data, which carries over when they sign up.
 *  - `member`: signed up with email and password.
 */
export type Viewer = 'loading' | 'anonymous' | 'guest' | 'member';

interface AuthState {
  viewer: Viewer;
  user: User | null;
  /** True once the visitor has any session (guest or member): data queries may run. */
  hasSession: boolean;
}

const AuthContext = createContext<AuthState>({ viewer: 'loading', user: null, hasSession: false });

function viewerFor(session: Session | null): Viewer {
  if (!session) return 'anonymous';
  return session.user.is_anonymous ? 'guest' : 'member';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const supabase = getSupabase();
    void supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession((previous) => {
        // A different person (sign-in, sign-out): never show the last one's cached data.
        if (previous?.user.id !== next?.user.id) qc.clear();
        return next;
      });
      if (event === 'SIGNED_OUT') qc.clear();
    });
    return () => data.subscription.unsubscribe();
  }, [qc]);

  const value = useMemo<AuthState>(
    () => ({
      viewer: session === undefined ? 'loading' : viewerFor(session),
      user: session?.user ?? null,
      hasSession: Boolean(session),
    }),
    [session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** Thrown when an action needs an account and guest sessions are unavailable. */
export class AccountRequiredError extends Error {
  constructor() {
    super('Create a free account to continue.');
  }
}

let pendingGuest: Promise<Session> | null = null;

/**
 * Returns the current session, creating a guest (anonymous) one on first use.
 * Called by actions, never on page load, so drive-by visitors and bots don't
 * create accounts. If anonymous sign-ins are disabled in Supabase, the caller
 * gets an AccountRequiredError and should send the visitor to sign up.
 */
export async function ensureSession(): Promise<Session> {
  const supabase = getSupabase();
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;

  pendingGuest ??= supabase.auth
    .signInAnonymously()
    .then(({ data: created, error }) => {
      if (error || !created.session) throw new AccountRequiredError();
      return created.session;
    })
    .finally(() => {
      pendingGuest = null;
    });
  return pendingGuest;
}

export function initialsFor(user: User | null): string {
  const source = (user?.user_metadata?.full_name as string | undefined) || user?.email || '';
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?';
}
