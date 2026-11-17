export type AiErrorKind =
  | 'config' // our configuration is invalid
  | 'auth' // provider rejected the API key
  | 'rate_limit' // provider throttled us (after SDK retries)
  | 'invalid_request' // bad model name, payload, context too long...
  | 'unavailable' // network failure, timeout or provider 5xx
  | 'aborted' // caller cancelled
  | 'unknown';

/** Provider-neutral error. Callers branch on `kind`, never on provider-specific shapes. */
export class AiError extends Error {
  override readonly name = 'AiError';

  constructor(
    readonly kind: AiErrorKind,
    message: string,
    readonly details: { provider?: string; model?: string; status?: number; cause?: unknown } = {},
  ) {
    super(message, { cause: details.cause });
  }

  get retryable(): boolean {
    return this.kind === 'rate_limit' || this.kind === 'unavailable';
  }
}

export function isAiError(error: unknown): error is AiError {
  return error instanceof AiError;
}
