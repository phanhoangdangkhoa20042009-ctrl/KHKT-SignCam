import { test, expect } from '@playwright/test';

test.describe('Phase 5 - live probe Blind detector', () => {
  test('poll detection khi dua vat that truoc camera', async ({ page, context }) => {
    test.setTimeout(420000);
    await context.grantPermissions(['camera']);
    await page.goto('/app/dan-duong-khiem-thi');
    await expect(page.locator('#workspaceBlind')).toBeVisible({ timeout: 55000 });
    await page.waitForFunction(() => (window as any).app?.mobilityAssistant?.objectDetector?.isReady === true, { timeout: 90000 });
    console.log('PROBE_READY detector ready, hay dua vat that truoc camera o 0.5/1/2/3m');
    let lastKey = '';
    for (let i = 0; i < 180; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        const m = app?.mobilityAssistant;
        return {
          detReady: m?.objectDetector?.isReady ?? null,
          cam: app?.cameraMgr?.isStreaming ?? null,
          simulated: m?.isSimulated ?? null,
          latest: m?.latestDetections ?? [],
          radar: m?.radarObstacles?.length ?? null,
          nearest: m?.nearestDistance ?? null,
          safety: m?.safetyStatus ?? null,
          status: document.getElementById('radarSafetyStatus')?.textContent ?? '',
          count: document.getElementById('blindTrackedCountText')?.textContent ?? '',
          nearestLabel: document.getElementById('blindNearestObjectLabel')?.textContent ?? '',
          finderDist: document.getElementById('finderLiveDist')?.textContent ?? '',
        };
      }).catch(() => null);
      const key = JSON.stringify(s);
      if (key !== lastKey) { lastKey = key; console.log('BLIND_PROBE=' + key); }
      await page.waitForTimeout(1000);
    }
  });
});
