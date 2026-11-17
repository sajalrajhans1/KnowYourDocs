import { createBrowserClient } from '@supabase/ssr';
import { type SupabaseClient } from '@supabase/supabase-js';
import { env } from '../env';

let client: SupabaseClient | undefined;

/** Browser Supabase client (singleton). Used for auth only: data goes through the API. */
export function getSupabase(): SupabaseClient {
  client ??= createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
  return client;
}
