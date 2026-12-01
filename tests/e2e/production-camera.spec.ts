import { test, expect } from '@playwright/test';

/**
 * Kiem tra ban DEPLOY tren HTTPS (Firebase Hosting).
 * Trong tam: app boot, KHONG loi Mixed Content, camera fallback dung, Quality Gate 3 hoat dong.
 */
test.describe('Production HTTPS - camera & quality control', () => {
  test('app boot tren HTTPS va khong co loi Mixed Content', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto('/app/dich-pov', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 45000 });

    const state: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      return {
        mode: app?.currentMode ?? null,
        isTranslating: app?.isTranslating ?? null,
        hasHandEngine: Boolean(app?.handEngine),
        hasQualityChecker: Boolean(app?.handEngine?.getFrameQualityChecker?.()),
        hasQualityGateHook: typeof app?._isFrameQualityBlocked === 'function',
        isSecureContext: (window as any).isSecureContext === true
      };
    });

    console.log('PROD_STATE=' + JSON.stringify(state));
    expect(state.mode).toBe('pov-speak');
    expect(state.isSecureContext).toBe(true);
    expect(state.hasHandEngine).toBe(true);
    expect(state.hasQualityChecker).toBe(true);
    expect(state.hasQualityGateHook).toBe(true);

    // Mixed Content: Chrome bao loi dang "Mixed Content" khi truy cap http:// tu trang https://
    const mixedContentErrors = consoleErrors.filter((e) => /mixed content/i.test(e));
    console.log('PROD_MIXED_CONTENT_ERRORS=' + JSON.stringify(mixedContentErrors));
    expect(mixedContentErrors).toHaveLength(0);

    // Khong duoc co loi JS nghiem trong (undici/TypeError) khi boot
    const fatalErrors = pageErrors.filter((e) => !/MIXED_CONTENT/i.test(e));
    console.log('PROD_PAGE_ERRORS=' + JSON.stringify(fatalErrors));
    expect(fatalErrors).toHaveLength(0);
  });

  test('nut tai APK tro dung trang Release (khong phai duong dan 404)', async ({ page }) => {
    await page.goto('/app/cai-dat', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceSettings')).toBeVisible({ timeout: 45000 });

    const href: string | null = await page.evaluate(() => {
      const btn = document.getElementById('btnInstallApk') as HTMLButtonElement | null;
      if (!btn) return null;
      // Controller gan href vao phan tử <a> tam khi bam -> doc tu source de tranh phu thuoc thu tu DOM
      return btn.getAttribute('data-apk-url') || btn.getAttribute('href');
    });

    console.log('APK_LINK=' + String(href));
    // Duong dan cu /SignCamHat.apk tra 404 (APK 101MB > gioi han 5MB cua Firebase Hosting goi Spark)
    expect(href).not.toBe('/SignCamHat.apk');
    // Phai tro ve GitHub Release (repo PRIVATE => can dang nhap de tai)
    expect(href).toContain('github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam/releases');
  });

  test('tat ca route chinh load duoc tren production', async ({ page }) => {
    const routes = [
      '/app/dich-pov',
      '/app/robot-avatar',
      '/app/quan-sat-doi-dien',
      '/app/hoc-ky-hieu',
      '/app/luyen-phat-am',
      '/app/dan-duong-khiem-thi',
      '/app/tro-thinh',
      '/app/cai-dat'
    ];
    for (const route of routes) {
      const res = await page.goto(route, { waitUntil: 'domcontentloaded' });
      expect(res?.status(), `route ${route}`).toBeLessThan(400);
      const hasApp = await page.evaluate(() => Boolean((window as any).app));
      expect(hasApp, `app boot tren ${route}`).toBe(true);
    }
  });
});
