import { test, expect } from '@playwright/test';

test.describe('Phase 5 - diag Blind detector', () => {
  test('poll EfficientDet ready 60s', async ({ page, context }) => {
    test.setTimeout(120000);
    const logs: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
    await context.grantPermissions(['camera']);
    await page.goto('/app/dan-duong-khiem-thi');
    await expect(page.locator('#workspaceBlind')).toBeVisible({ timeout: 55000 });
    for (let i = 0; i < 30; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        const det = app?.mobilityAssistant?.objectDetector;
        return { detReady: det?.isReady ?? null, detLoading: det?.isLoading ?? null, detStarted: app?.mobilityAssistant?._objectDetectorInitStarted ?? null, active: app?.mobilityAssistant?.isActive ?? null, simulated: app?.mobilityAssistant?.isSimulated ?? null, latest: app?.mobilityAssistant?.latestDetections?.length ?? null, radar: app?.mobilityAssistant?.radarObstacles?.length ?? null, safety: app?.mobilityAssistant?.safetyStatus ?? null, cam: app?.cameraMgr?.isStreaming ?? null, status: document.getElementById('radarSafetyStatus')?.textContent ?? null };
      }).catch(() => null);
      console.log('DIAG_BLIND=' + JSON.stringify(s));
      if (s?.detReady) break;
      await page.waitForTimeout(2000);
    }
    console.log('DIAG_BLIND_LOGS=' + JSON.stringify(logs.slice(0, 30)));
  });
});
