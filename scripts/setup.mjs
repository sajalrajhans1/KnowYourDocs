#!/usr/bin/env node
/**
 * One-command setup: `pnpm bootstrap`
 *   1. checks the Node version
 *   2. installs dependencies
 *   3. creates .env from .env.example (if missing) and reports what still needs filling in
 *   4. builds the shared packages so `pnpm dev` starts instantly
 * Uses only Node built-ins so it runs before anything is installed.
 */
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const c = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
};
const step = (n, msg) => console.log(`\n${c.bold(`[${n}/4]`)} ${msg}`);
const run = (cmd) => execSync(cmd, { cwd: root, stdio: 'inherit' });

step(1, 'Checking Node.js');
const [major] = process.versions.node.split('.').map(Number);
if (major < 22) {
  console.error(
    c.red(
      `Node ${process.versions.node} found; Node >= 22 is required (24 LTS recommended, see .nvmrc).`,
    ),
  );
  process.exit(1);
}
console.log(c.green(`Node ${process.versions.node} ✓`));

step(2, 'Installing dependencies');
run('pnpm install');

step(3, 'Preparing .env');
const envPath = join(root, '.env');
if (!existsSync(envPath)) {
  copyFileSync(join(root, '.env.example'), envPath);
  console.log(c.green('Created .env from .env.example'));
} else {
  console.log('.env already exists, leaving it untouched');
}
const env = Object.fromEntries(
  readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const missing = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'AI_CHAT_API_KEY'].filter((k) => !env[k]);

step(4, 'Building shared packages');
run('pnpm turbo run build --filter=./packages/*');

console.log(`\n${c.bold(c.green('Setup complete.'))}\n`);
if (missing.length) {
  console.log(c.yellow(`Fill in these values in .env before starting: ${missing.join(', ')}`));
  console.log(c.yellow('(AI_CHAT_API_KEY can stay empty if you use a local Ollama provider.)\n'));
}
console.log(`Next steps:
  1. Apply the database schema (once per Supabase project):
       pnpm db:login && pnpm db:link --project-ref <your-project-ref> && pnpm db:push
     or paste supabase/migrations/*.sql into the Supabase SQL editor, in order.
  2. ${c.bold('pnpm dev')}   ->  web http://localhost:3000  ·  api http://localhost:4000/api/health
`);
