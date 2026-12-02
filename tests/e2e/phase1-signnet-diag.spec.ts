import { test, expect } from '@playwright/test';

test.describe('Phase 1 - diag SignNet load', () => {
  test('thu console + poll SignNet 60s', async ({ page, context }) => {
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
        return { hasOrt: !!(window as any).ort, hasInferenceSession: !!(window as any).ort?.InferenceSession, signNetReady: app?.signNetInference?.isReady?.() ?? null, signNetSession: !!app?.signNetInference?.session, strip: document.getElementById('stripAiStatus')?.textContent ?? null, detected: document.getElementById('detectedText')?.textContent ?? null };
      }).catch(() => null);
      console.log('DIAG_SIGNNET=' + JSON.stringify(s));
      if (s?.signNetReady) break;
      await page.waitForTimeout(2000);
    }
    console.log('DIAG_LOGS=' + JSON.stringify(logs.slice(0, 30)));
  });
});
