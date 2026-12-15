import { defineConfig } from '@playwright/test';

export default defineConfig({
  outputDir: './TOOLS/test-results',
  projects: [
    { name: 'api', testDir: './backend/tests' },
    { name: 'web', testDir: './frontend/tests' },
  ],
  globalSetup: './TOOLS/test-target.mjs',
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.ATOMS_TEST_URL,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
});
