import { defineConfig, devices } from '@playwright/test';
import './utils/env'; // loads .env

export default defineConfig({
  testDir: './tests',
  /* Dynamics 365 pages load slowly, so allow more time per test and per assertion. */
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  /* One retry locally: a slow UAT page load then shows as "flaky" in the report, not as a failure. */
  retries: process.env.CI ? 2 : 1,
  /* UAT slows down under many parallel sessions, which makes pages load in stages and tests flaky. */
  workers: process.env.CI ? 1 : 2,
  reporter: 'html',
  use: {
    baseURL: process.env.CRM_BASE_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    /* Signs in by hand once and saves auth/user.json. Runs before the tests. */
    {
      name: 'setup',
      testMatch: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], headless: false },
    },
    {
      name: 'chromium',
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], storageState: 'auth/user.json' },
    },
    /* UI_05: the UI tests also run in the installed Chrome and Edge browsers. */
    {
      name: 'chrome',
      dependencies: ['setup'],
      testMatch: /ui\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], channel: 'chrome', storageState: 'auth/user.json' },
    },
    {
      name: 'edge',
      dependencies: ['setup'],
      testMatch: /ui\.spec\.ts/,
      use: { ...devices['Desktop Edge'], channel: 'msedge', storageState: 'auth/user.json' },
    },
  ],
});
