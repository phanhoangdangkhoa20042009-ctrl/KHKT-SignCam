import { test, expect } from '@playwright/test';

test.describe('Phase 1 - diag HandEngine load', () => {
  test('thu console + poll HandEngine 60s', async ({ page, context }) => {
    test.setTimeout(120000);
    const logs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
    await context.grantPermissions(['camera']);
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 55000 });
    for (let i = 0; i < 30; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        return { handReady: app?.handEngine?.isReady ?? null, handLoading: app?.handEngine?.isLoading ?? null, hasLandmarker: !!app?.handEngine?.landmarker, signNetReady: app?.signNetInference?.isReady?.() ?? null, cam: app?.cameraMgr?.isStreaming ?? null, detected: document.getElementById('detectedText')?.textContent ?? null };
      }).catch(() => null);
      console.log('DIAG_HAND=' + JSON.stringify(s));
      if (s?.handReady) break;
      await page.waitForTimeout(2000);
    }
    console.log('DIAG_HAND_LOGS=' + JSON.stringify(logs.slice(0, 30)));
  });
});
