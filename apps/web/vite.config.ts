import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { publicPwa } from './pwa-build.ts';
import { parseHeadersFile } from './security-headers.ts';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (env.VITE_FINANCEIRO_PROFILE === 'homologacao' || env.VITE_FINANCEIRO_PROFILE === 'piloto') {
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(env.VITE_SUPABASE_URL ?? '') ||
        !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(env.VITE_FINANCEIRO_WEB_ORIGIN ?? '') ||
        !/^sb_publishable_[A-Za-z0-9_-]+$/.test(env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '')) {
      throw Error('Homologação HTTPS exige origens explícitas e uma chave publicável. Configuração omitida.');
    }
  }
  return {
  plugins: [react(), tailwind(), publicPwa()],
  build: { target: 'es2022' },
  preview: { headers: existsSync('dist/_headers') ? parseHeadersFile(readFileSync('dist/_headers', 'utf8')) : {} },
  test: {
    environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'],
    // Component journeys exercise several real user interactions on Windows/CI.
    testTimeout: 15000,
  },
  };
});
