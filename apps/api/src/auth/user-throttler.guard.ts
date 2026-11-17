import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { type AuthedRequest } from './auth';

/**
 * Rate limits per user (falls back to IP for unauthenticated routes). Runs after
 * AuthGuard, so `req.auth` is populated. Storage is in-memory — fine for a single
 * instance; swap in a Redis store when running more than one replica.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const r = req as unknown as AuthedRequest;
    return r.auth?.userId ?? r.ip ?? 'anonymous';
  }
}
