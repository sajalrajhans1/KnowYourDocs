import { createBrowserClient } from '@supabase/ssr';
import { env } from '../env';

let client: ReturnType<typeof createBrowserClient> | undefined;

/** Browser Supabase client (singleton). Used for auth only — data goes through the API. */
export function getSupabase() {
  client ??= createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
  return client;
}
