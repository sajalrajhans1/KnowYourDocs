import { FlatCompat } from '@eslint/eslintrc';
import tseslint from 'typescript-eslint';
import base from './base.js';

const compat = new FlatCompat({ baseDirectory: import.meta.dirname });

// Next's preset first: it swaps in its own parser, and the shared TypeScript
// config must come after it so @typescript-eslint/parser wins for .ts/.tsx.
export default tseslint.config(...compat.extends('next/core-web-vitals'), ...base, {
  ignores: ['next-env.d.ts'],
});
