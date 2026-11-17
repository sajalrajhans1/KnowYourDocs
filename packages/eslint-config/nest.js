import globals from 'globals';
import tseslint from 'typescript-eslint';
import base from './base.js';

/**
 * NestJS relies on emitDecoratorMetadata: constructor-injected classes must be
 * value imports, so `consistent-type-imports` is turned off here.
 */
export default tseslint.config(...base, {
  languageOptions: { globals: { ...globals.node } },
  rules: {
    '@typescript-eslint/consistent-type-imports': 'off',
    '@typescript-eslint/no-extraneous-class': 'off',
  },
});
