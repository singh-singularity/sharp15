import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      // Local stand-in for the Google Sheet web app (e2e/mock-sheet.mjs).
      command: 'node e2e/mock-sheet.mjs',
      url: 'http://127.0.0.1:3199/exec',
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: 'pnpm exec next dev -p 3100 -H 127.0.0.1',
      url: 'http://127.0.0.1:3100',
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { NEXT_PUBLIC_SHEET_URL: 'http://127.0.0.1:3199/exec' },
    },
  ],
});
