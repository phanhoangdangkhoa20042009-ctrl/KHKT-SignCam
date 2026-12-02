import { test, expect } from '@playwright/test';

test.describe('Phase 3 - profile Learn bottleneck', () => {
  test('hoc-ky-hieu profile RAF + avatar loop + budget', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const r: any = await page.evaluate(async (duration: number) => {
      return await new Promise((resolve) => {
        const times: number[] = [];
        const start = performance.now();
        const tick = (t: number) => {
          times.push(t);
          if (performance.now() - start < duration) requestAnimationFrame(tick);
          else {
            const diffs: number[] = [];
            for (let i = 1; i < times.length; i++) diffs.push(times[i] - times[i - 1]);
            diffs.sort((a, b) => a - b);
            const p = (q: number) => diffs[Math.floor(q * diffs.length)] || 0;
            resolve({ frames: times.length, fps: Math.round(times.length / (duration / 1000)), p50: parseFloat(p(0.5).toFixed(1)), p95: parseFloat(p(0.95).toFixed(1)) });
          }
        };
        requestAnimationFrame(tick);
      });
    }, 5000);
    const state: any = await page.evaluate(() => {
      const a: any = (window as any).app;
      if (!a) return { app: false };
      const t = a.tutorAvatarRenderer;
      const te = t?.threeEngine;
      return { app: true, mode: a.currentMode, loopRafId: a._loopRafId != null, fpsMeterRafId: a._fpsMeterRafId != null, tutorIsPlaying: t?.isPlaying, tutorThree: !!te, tutorThreeIsPlaying: te?.isPlaying, tutorThreeIsRendering: te?.isRendering, tutorThreeRaf: te?.rafId != null, tutorThreeAnimTime: te?.animTime, avatarThreeIsRendering: a.avatarRenderer?.threeEngine?.isRendering, heroThreeIsRendering: a.heroAvatarRenderer?.threeEngine?.isRendering, budget: a.budgetController?.getPerformanceProfile?.(), handReady: a.handEngine?.isReady, handLoading: a.handEngine?.isLoading, faceReady: a.faceEngine?.isReady, poseReady: a.poseEngine?.isReady, isSpeechPracticing: a.isSpeechPracticing, speechListening: a.speechPracticeEngine?.isListening, camStreaming: a.cameraMgr?.isStreaming, camStream: !!a.cameraMgr?.stream };
    });
    const meter = await page.locator('#fpsMeter').textContent().catch(() => '');
    console.log('P3_PROFILE_LEARN=' + JSON.stringify({ raf: r, meter, state }));
    expect(r.frames).toBeGreaterThan(0);
    expect(state.tutorThreeIsRendering).toBe(true);
    expect(state.avatarThreeIsRendering).toBe(false);
    expect(state.heroThreeIsRendering).toBe(false);
  });
});
