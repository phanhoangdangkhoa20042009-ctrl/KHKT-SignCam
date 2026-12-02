import { test, expect } from '@playwright/test';

async function measureFrameTimes(page: any, ms: number) {
  return await page.evaluate(async (duration: number) => {
    return await new Promise((resolve) => {
      const times: number[] = [];
      const start = performance.now();
      const tick = (t: number) => {
        times.push(t);
        if (performance.now() - start < duration) requestAnimationFrame(tick);
        else {
          const intervals: number[] = [];
          for (let i = 1; i < times.length; i++) intervals.push(times[i] - times[i - 1]);
          intervals.sort((a, b) => a - b);
          const pct = (p: number) => intervals.length ? intervals[Math.min(intervals.length - 1, Math.floor(p / 100 * intervals.length))] : 0;
          const avg = intervals.reduce((s, v) => s + v, 0) / Math.max(1, intervals.length);
          resolve({ frames: times.length, fps: Math.round(times.length / (duration / 1000)), p50: Number(pct(50).toFixed(2)), p95: Number(pct(95).toFixed(2)), avgMs: Number(avg.toFixed(2)) });
        }
      };
      requestAnimationFrame(tick);
    });
  }, ms);
}

test.describe('Phase 6 - profile Learn: RAF thuan khi dung app loop', () => {
  test('learn loop on vs loop stopped 5s', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const on = await measureFrameTimes(page, 5000);
    console.log('PROFILE_LEARN_LOOP_ON=' + JSON.stringify(on));
    await page.evaluate(() => {
      const a: any = (window as any).app;
      a?.tutorAvatarRenderer?.stop();
      a?.avatarRenderer?.stop();
      a?.heroAvatarRenderer?.stop();
      a._loopStopped = true;
      if (a._loopRafId) { cancelAnimationFrame(a._loopRafId); a._loopRafId = null; }
      if (a._fpsMeterRafId) { cancelAnimationFrame(a._fpsMeterRafId); a._fpsMeterRafId = null; }
    });
    await page.waitForTimeout(1000);
    const stopped = await measureFrameTimes(page, 5000);
    console.log('PROFILE_LEARN_LOOP_STOPPED=' + JSON.stringify(stopped));
    expect(stopped.frames).toBeGreaterThan(0);
  });
});
