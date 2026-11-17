import path from 'node:path';
import { loadEnvConfig } from '@next/env';
import type { NextConfig } from 'next';

// One .env at the monorepo root is shared by every app. Next later reloads env
// for apps/web only (resetting process.env), so capture the root values here
// and pass them explicitly instead of relying on process.env surviving.
const { combinedEnv } = loadEnvConfig(path.resolve(__dirname, '../..'), undefined, undefined, true);
const read = (key: string) => process.env[key] || combinedEnv[key] || undefined;

// Browser-visible names derived from the shared server-side ones, so the root
// .env doesn't need every value twice.
const publicEnv = {
  NEXT_PUBLIC_SUPABASE_URL: read('NEXT_PUBLIC_SUPABASE_URL') ?? read('SUPABASE_URL') ?? '',
  NEXT_PUBLIC_SUPABASE_ANON_KEY:
    read('NEXT_PUBLIC_SUPABASE_ANON_KEY') ?? read('SUPABASE_ANON_KEY') ?? '',
  NEXT_PUBLIC_API_URL: read('NEXT_PUBLIC_API_URL') ?? 'http://localhost:4000/api',
};
Object.assign(process.env, publicEnv);

const nextConfig: NextConfig = {
  // Inlined into every bundle: client, server and middleware (edge).
  env: publicEnv,
  transpilePackages: ['@kb/shared'],
  // Keep the dev badge out of screenshots and recordings.
  devIndicators: false,
};

export default nextConfig;
