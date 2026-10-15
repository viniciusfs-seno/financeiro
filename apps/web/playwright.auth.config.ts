import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e-auth', workers: 1, fullyParallel: false, timeout: 90000,
  reporter: 'list', outputDir: '../../test-results/auth',
  // Auth artifacts must never contain passwords, tokens or network bodies.
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'off', video: 'off', screenshot: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: { command: 'npm --workspace apps/web run preview', cwd: '../..',
    url: 'http://127.0.0.1:4173', reuseExistingServer: false, timeout: 120000 },
});
