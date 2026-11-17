import { type User } from '@supabase/supabase-js';
import { getSupabase } from './supabase/client';

/**
 * Lightweight profile kept in Supabase Auth `user_metadata` (no extra table):
 *   full_name  - what the app calls the user
 *   onboarded  - finished (or skipped) the /welcome flow
 * It's display-only data the user owns, so it never drives authorization.
 */
export const NAME_MAX = 50;

export function displayName(user: User | null | undefined): string | null {
  const name = user?.user_metadata?.full_name;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

/** Short form for greetings: "Sajal Rajhans" -> "Sajal". */
export function firstName(user: User | null | undefined): string | null {
  return displayName(user)?.split(/\s+/)[0] ?? null;
}

export function needsOnboarding(user: User | null | undefined): boolean {
  return Boolean(user && !user.is_anonymous && user.user_metadata?.onboarded !== true);
}

export async function updateProfile(data: { full_name?: string; onboarded?: boolean }) {
  const { error } = await getSupabase().auth.updateUser({ data });
  if (error) throw error;
}
