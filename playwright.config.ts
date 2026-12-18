import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.pw.ts',
  timeout: 40000,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.TEST_BASE_URL || 'http://127.0.0.1:4328',
    ...(process.env.TEST_CHROME ? { launchOptions: { executablePath: process.env.TEST_CHROME } } : {}),
    viewport: { width: 1360, height: 880 },
    screenshot: 'only-on-failure',
  },
})
