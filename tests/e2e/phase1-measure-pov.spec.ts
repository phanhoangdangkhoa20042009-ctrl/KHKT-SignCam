import { test, expect } from '@playwright/test';

test.describe('Phase 1 - do camera that POV headed', () => {
  test('ghi nhan dich POV khi nguoi that lam cu chi', async ({ page, context }) => {
    test.setTimeout(600000);
    await context.grantPermissions(['camera']);
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 55000 });
    await page.waitForFunction(() => (window as any).app?.signNetInference?.isReady?.() === true, { timeout: 90000 });
    let last = '';
    for (let i = 0; i < 600; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        return {
          text: document.getElementById('detectedText')?.textContent ?? '',
          conf: document.getElementById('confidenceGauge')?.textContent ?? '',
          margin: document.getElementById('marginVal')?.textContent ?? '',
          cam: app?.cameraMgr?.isStreaming ?? null,
        };
      });
      if (s.text && s.text !== last) { last = s.text; console.log('DETECT=' + JSON.stringify(s)); }
      await page.waitForTimeout(500);
    }
  });
});
