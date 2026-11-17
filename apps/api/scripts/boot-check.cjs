/**
 * Boots the compiled API's whole dependency-injection graph (no HTTP listener,
 * no network calls) and fails if Nest can't wire it. Unit tests run under
 * esbuild without decorator metadata, so they can't catch a provider that
 * isn't exported; this catches it before a deploy does.
 */
require('reflect-metadata');
const { NestFactory } = require('@nestjs/core');

const env = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'boot-check-anon-key-0000000000000000',
  AI_CHAT_PROVIDER: 'openai',
  AI_CHAT_MODEL: 'boot-check',
  AI_CHAT_API_KEY: 'sk-boot-check',
  AI_EMBEDDING_PROVIDER: 'openai',
  AI_EMBEDDING_MODEL: 'boot-check',
  AI_EMBEDDING_DIMENSIONS: '768',
  AI_KEY_ENCRYPTION_SECRET: 'boot-check-secret-that-is-at-least-32-chars',
};
// Real values (e.g. a local .env) are not needed and must not leak in.
Object.assign(process.env, env);

(async () => {
  const { AppModule } = require('../dist/app.module');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  await app.close();
  console.log('API boot check: dependency graph OK');
})().catch((error) => {
  console.error('API boot check FAILED:', error.message);
  process.exit(1);
});
