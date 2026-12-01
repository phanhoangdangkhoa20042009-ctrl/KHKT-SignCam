import { defineConfig } from '@playwright/test';

/**
 * Config CALIBRATION — chay tren CAMERA THAT cua may (Chrome headful + quyen camera).
 * Muc dich: thu thap phan bo gia tri quality flags (stability / edge proximity / cloth confusion)
 * de hieu chinh nguong chan frame cua Quality Gate 3 bang du lieu thuc, khong phai uoc luong.
 * Dung: npx playwright test --config=playwright.calibration.config.ts tests/e2e/quality-calibration.spec.ts
 */
export default defineConfig({
  testDir: './tests/e2e',
  timeout: 180000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    headless: false,
    permissions: ['camera'],
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 }
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173/app.html',
    reuseExistingServer: true,
    timeout: 120000
  }
});
