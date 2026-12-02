import { test, expect } from '@playwright/test';

test.describe('Phase 1 - live check camera that POV', () => {
  test('POV mo dung, SignNet REAL, camera streaming', async ({ page, context }) => {
    test.setTimeout(180000);
    await context.grantPermissions(['camera']);
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 55000 });
    // SignNet nap lazy, khong await o init() (main.js:245) nen cho bang dieu kien that, khong cho co dinh 10s
    await page.waitForFunction(() => (window as any).app?.signNetInference?.isReady?.() === true, { timeout: 90000 }).catch(() => {});
    const state: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const video = document.getElementById('cameraVideo') as HTMLVideoElement | null;
      return {
        mode: app?.currentMode ?? null,
        isTranslating: app?.isTranslating ?? null,
        signNetReady: app?.signNetInference?.isReady?.() ?? null,
        stripAiStatus: document.getElementById('stripAiStatus')?.textContent ?? null,
        cameraStreaming: app?.cameraMgr?.isStreaming ?? null,
        videoWidth: video?.videoWidth ?? 0,
        videoHeight: video?.videoHeight ?? 0,
        videoReadyState: video?.readyState ?? 0,
        detectedText: document.getElementById('detectedText')?.textContent ?? null,
        handReady: app?.handEngine?.isReady ?? null,
        handLoading: app?.handEngine?.isLoading ?? null,
        cameraOverlay: document.getElementById('cameraStandbyDesc')?.textContent ?? null,
      };
    });
    console.log('PHASE1_LIVE=' + JSON.stringify(state));
    expect(state.mode).toBe('pov-speak');
    expect(state.isTranslating).toBe(true);
    expect(state.signNetReady).toBe(true);
    // Camera: headless khong co camera that nen chi log, khong fail o day. Do tay that can headed + camera that.
    console.log('PHASE1_CAMERA_HEADLESS_NOTE cameraStreaming=' + state.cameraStreaming + ' videoWidth=' + state.videoWidth);
  });
});
