import { z } from 'zod';

/**
 * API process configuration (AI settings are validated separately by @kb/ai).
 * Validated once at boot: a misconfigured server fails fast with a readable
 * message instead of failing on the first request.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(4000),
  WEB_ORIGIN: z
    .string()
    .default('http://localhost:3000')
    .transform((v) => v.split(',').map((s) => s.trim())),

  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(20, 'SUPABASE_ANON_KEY looks wrong'),

  RAG_MATCH_COUNT: z.coerce.number().int().min(1).max(20).default(6),
  RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0),
  INGESTION_CONCURRENCY: z.coerce.number().int().min(1).max(16).default(2),

  // Bring your own key: secret used to encrypt users' API keys at rest. Optional;
  // without it, users simply can't add keys and everyone uses the shared key.
  AI_KEY_ENCRYPTION_SECRET: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.string().min(32, 'AI_KEY_ENCRYPTION_SECRET must be at least 32 characters').optional()),
  // Answers per user per day on the shared (operator's) key; 0 = unlimited.
  SHARED_DAILY_ANSWER_LIMIT: z.coerce.number().int().min(0).default(30),
});

export type AppEnv = z.output<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  // Hosts like Render/Railway/Fly assign the port via PORT.
  const result = envSchema.safeParse({ ...raw, API_PORT: raw.API_PORT ?? raw.PORT });
  if (!result.success) {
    const problems = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(
      `Invalid environment configuration:\n${problems.join('\n')}\nSee .env.example.`,
    );
  }
  // Keep variables this schema doesn't own (AI_*): Nest writes the returned object
  // back to process.env, where @kb/ai validates them with its own schema.
  return { ...raw, ...result.data };
}
