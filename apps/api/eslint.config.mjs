import globals from 'globals';
import nest from '@kb/eslint-config/nest';

export default [
  ...nest,
  {
    // Plain Node scripts (CommonJS) run outside TypeScript: require() and
    // console output are the point.
    files: ['scripts/**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': 'off',
    },
  },
];
