import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { publicPwa } from './pwa-build.ts';

export default defineConfig({
  plugins: [react(), tailwind(), publicPwa()],
  build: { target: 'es2022' },
  test: {
    environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], include: ['src/**/*.test.{ts,tsx}'],
    // Component journeys exercise several real user interactions on Windows/CI.
    testTimeout: 15000,
  },
});
