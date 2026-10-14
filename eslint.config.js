import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules/**', 'supabase/.temp/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['**/*.js', '**/*.mjs'], languageOptions: { globals: {
    console: 'readonly', process: 'readonly', fetch: 'readonly', URL: 'readonly',
    setTimeout: 'readonly', Buffer: 'readonly', AbortSignal: 'readonly',
  } } },
);
