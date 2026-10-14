import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/test-results/**', '**/playwright-report/**', 'supabase/.temp/**', '.supabase/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['apps/web/src/**/*.{ts,tsx}'], plugins: { 'react-hooks': reactHooks }, rules: reactHooks.configs.recommended.rules },
  { files: ['**/*.js', '**/*.mjs'], languageOptions: { globals: {
    console: 'readonly', process: 'readonly', fetch: 'readonly', URL: 'readonly',
    setTimeout: 'readonly', Buffer: 'readonly', AbortSignal: 'readonly',
  } } },
);
