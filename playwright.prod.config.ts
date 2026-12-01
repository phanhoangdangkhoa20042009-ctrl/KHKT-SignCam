import { defineConfig } from '@playwright/test';

/**
 * Playwright config cho BAN DEPLOY (Firebase Hosting).
 * Khong chay webServer vi da co san production.
 * Dung: npx playwright test --config=playwright.prod.config.ts
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90000,
  expect: { timeout: 20000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'https://suachuadanhda-bnh.web.app',
    trace: 'retain-on-failure',
    permissions: ['camera'],
    ignoreHTTPSErrors: true
  }
});
