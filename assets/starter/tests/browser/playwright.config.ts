import { defineConfig } from 'playwright/test';

const baseURL = process.env.LAYRI_TEST_URL;
if (!baseURL || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(baseURL).hostname)) {
  throw new Error('Set LAYRI_TEST_URL to the built app on a local, disposable test server.');
}

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  reporter: 'list',
  outputDir: process.env.LAYRI_TEST_OUTPUT ?? '../../test-results/browser',
  use: {
    baseURL,
    viewport: { width: 390, height: 844 },
    locale: 'ar-SA',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    launchOptions: process.env.LAYRI_CHROME_PATH ? { executablePath: process.env.LAYRI_CHROME_PATH } : {},
  },
});
