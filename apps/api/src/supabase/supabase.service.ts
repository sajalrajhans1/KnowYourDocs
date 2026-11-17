import { Injectable } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppConfig } from '../config/app-config.service';

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
} as const;

export interface VerifiedUser {
  id: string;
  email: string | null;
}

/**
 * The API never uses the service-role key. Every query runs through a client
 * bound to the caller's JWT, so Postgres RLS — not application code — is what
 * keeps one user's data away from another's.
 */
@Injectable()
export class SupabaseService {
  private readonly anon: SupabaseClient;

  constructor(private readonly config: AppConfig) {
    this.anon = createClient(
      config.get('SUPABASE_URL'),
      config.get('SUPABASE_ANON_KEY'),
      clientOptions,
    );
  }

  /** Verifies a Supabase access token. Uses the project's JWKS when keys are asymmetric (no network hop). */
  async verifyAccessToken(token: string): Promise<VerifiedUser | null> {
    const { data, error } = await this.anon.auth.getClaims(token);
    if (error || !data?.claims?.sub) return null;
    const email = typeof data.claims.email === 'string' ? data.claims.email : null;
    return { id: data.claims.sub, email };
  }

  /** A client that acts as the given user (RLS applies). Cheap: no connection pool, just fetch. */
  forUser(accessToken: string): SupabaseClient {
    return createClient(this.config.get('SUPABASE_URL'), this.config.get('SUPABASE_ANON_KEY'), {
      ...clientOptions,
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
  }
}
