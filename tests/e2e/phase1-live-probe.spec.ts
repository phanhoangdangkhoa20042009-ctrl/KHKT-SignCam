import { test, expect } from '@playwright/test';

test.describe('Phase 1 - live probe POV pipeline', () => {
  test('poll tay + segmenter + gate khi nguoi that lam cu chi', async ({ page, context }) => {
    test.setTimeout(420000);
    await context.grantPermissions(['camera']);
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 55000 });
    await page.waitForFunction(() => (window as any).app?.handEngine?.isReady === true && (window as any).app?.signNetInference?.isReady?.() === true, { timeout: 90000 });
    console.log('PROBE_READY hand+signnet ready, hay lam chao_ban 5 lan');
    let lastKey = '';
    for (let i = 0; i < 180; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        const seg = app?.povPipeline?.segmenter;
        const gate = app?.povPipeline?.gate;
        return {
          cam: app?.cameraMgr?.isStreaming ?? null,
          handReady: app?.handEngine?.isReady ?? null,
          locked: app?.isSignerLocked ?? null,
          noiseHands: app?.currentNoiseHands?.length ?? null,
          segState: seg?.state ?? null,
          segBuffer: seg?.buffer?.length ?? null,
          segStill: seg?.stillCounter ?? null,
          segEnergy: seg?.lastEnergy ?? null,
          gesturing: seg?.isGesturing?.() ?? null,
          stationary: seg?.isStationary?.() ?? null,
          gateLatched: gate?.isLatched ?? null,
          gateLastLabel: gate?.lastEmittedLabel ?? null,
          detected: document.getElementById('detectedText')?.textContent ?? '',
          conf: document.getElementById('confidenceGauge')?.textContent ?? '',
        };
      }).catch(() => null);
      const key = JSON.stringify(s);
      if (key !== lastKey) { lastKey = key; console.log('PROBE=' + key); }
      await page.waitForTimeout(1000);
    }
  });
});
