import { describe, expect, it } from 'vitest';
import { validateEnv } from './env';

const valid = {
  SUPABASE_URL: 'https://abc.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_abcdefghijklmnop',
};

describe('validateEnv', () => {
  it('applies defaults', () => {
    const env = validateEnv(valid);
    expect(env.API_PORT).toBe(4000);
    expect(env.WEB_ORIGIN).toEqual(['http://localhost:3000']);
    expect(env.RAG_MATCH_COUNT).toBe(6);
  });

  it('parses a comma-separated CORS allow-list', () => {
    expect(
      validateEnv({ ...valid, WEB_ORIGIN: 'http://a.test, http://b.test' }).WEB_ORIGIN,
    ).toEqual(['http://a.test', 'http://b.test']);
  });

  it('fails fast with a readable message', () => {
    expect(() => validateEnv({ SUPABASE_URL: 'not-a-url' })).toThrow(
      /SUPABASE_URL[\s\S]*SUPABASE_ANON_KEY/,
    );
  });
});

describe('validateEnv passthrough', () => {
  it('keeps variables owned by other modules (AI_*)', () => {
    const env = validateEnv({ ...valid, AI_CHAT_PROVIDER: 'gemini' }) as Record<string, unknown>;
    expect(env.AI_CHAT_PROVIDER).toBe('gemini');
  });
});

describe('validateEnv port', () => {
  it('falls back to PORT (set by hosting platforms)', () => {
    expect(validateEnv({ ...valid, PORT: '10000' }).API_PORT).toBe(10000);
    expect(validateEnv({ ...valid, PORT: '10000', API_PORT: '4001' }).API_PORT).toBe(4001);
  });
});
