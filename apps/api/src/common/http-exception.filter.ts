import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { isAiError, type AiError } from '@kb/ai';
import { type ApiErrorBody } from '@kb/shared';
import { type Response } from 'express';

/** Turns every error into the `ApiErrorBody` shape from @kb/shared. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toResponse(exception);

    if (status >= 500) {
      this.logger.error(
        body.error.message,
        exception instanceof Error ? exception.stack : undefined,
      );
    }
    if (res.headersSent) {
      // Streaming already started; the chat controller reports errors in-band.
      res.end();
      return;
    }
    res.status(status).json(body);
  }

  private toResponse(exception: unknown): { status: number; body: ApiErrorBody } {
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const r =
        typeof response === 'object' && response !== null
          ? (response as Record<string, unknown>)
          : {};
      return {
        status,
        body: {
          error: {
            code: typeof r.code === 'string' ? r.code : httpCode(status),
            message: typeof r.message === 'string' ? r.message : exception.message,
            ...(r.details !== undefined && { details: r.details }),
          },
        },
      };
    }
    if (isAiError(exception)) return aiErrorResponse(exception);
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: 'internal_error', message: 'Something went wrong' } },
    };
  }
}

export function aiErrorResponse(
  error: AiError,
  keySource: 'shared' | 'own' = 'shared',
): { status: number; body: ApiErrorBody } {
  if (keySource === 'own') {
    const own: Partial<Record<AiError['kind'], string>> = {
      auth: 'Your API key was rejected by the provider. Update it in Settings.',
      rate_limit: 'Your API key hit the provider’s rate limit. Try again shortly.',
      invalid_request: 'The provider rejected the request. Check the model in Settings.',
    };
    const message = own[error.kind];
    if (message) return { status: 502, body: { error: { code: `ai_${error.kind}`, message } } };
  }
  const map: Record<AiError['kind'], [number, string]> = {
    config: [500, 'The AI provider is misconfigured on the server.'],
    auth: [502, 'The AI provider rejected our credentials.'],
    rate_limit: [429, 'The AI provider is rate limiting requests. Try again in a moment.'],
    invalid_request: [502, 'The AI provider rejected the request.'],
    unavailable: [503, 'The AI provider is unavailable right now.'],
    aborted: [499, 'Request cancelled.'],
    unknown: [502, 'The AI provider returned an unexpected error.'],
  };
  const [status, message] = map[error.kind];
  return { status, body: { error: { code: `ai_${error.kind}`, message } } };
}

function httpCode(status: number): string {
  return (HttpStatus[status] ?? 'error').toString().toLowerCase();
}
