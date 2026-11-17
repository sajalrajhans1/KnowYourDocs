import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type SupabaseClient } from '@supabase/supabase-js';
import { type Request } from 'express';
import { SupabaseService } from '../supabase/supabase.service';

/** Per-request identity plus a database client scoped to that identity. */
export interface AuthContext {
  userId: string;
  email: string | null;
  db: SupabaseClient;
}

export type AuthedRequest = Request & { auth?: AuthContext };

const IS_PUBLIC = 'isPublic';
/** Opt a route out of authentication (health checks). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Global guard: every route requires a valid Supabase access token unless
 * marked @Public(). On success it attaches an RLS-scoped client to the request,
 * so services receive "the database as this user" explicitly.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly supabase: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? '')?.[1];
    if (!token)
      throw new UnauthorizedException({ code: 'unauthenticated', message: 'Sign in required' });

    const user = await this.supabase.verifyAccessToken(token);
    if (!user) {
      throw new UnauthorizedException({
        code: 'invalid_token',
        message: 'Session expired. Sign in again.',
      });
    }

    req.auth = { userId: user.id, email: user.email, db: this.supabase.forUser(token) };
    return true;
  }
}

/** Injects the AuthContext set by AuthGuard. */
export const Auth = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => {
  const auth = ctx.switchToHttp().getRequest<AuthedRequest>().auth;
  if (!auth) throw new UnauthorizedException();
  return auth;
});
