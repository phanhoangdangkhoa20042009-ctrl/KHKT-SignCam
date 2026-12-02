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

test.describe('Phase B - FPS headed tren may that', () => {
  test('hoc-ky-hieu FPS headed 5s', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'reports/baseline-learn.png' });
    const r = await measureFrameTimes(page, 5000);
    const meter = await page.locator('#fpsMeter').textContent().catch(() => '');
    console.log('FPS_HEADED_LEARN=' + JSON.stringify(r) + ' FPSMETER=' + meter);
    expect(r.frames).toBeGreaterThan(0);
  });

  test('luyen-phat-am FPS headed 5s', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const r = await measureFrameTimes(page, 5000);
    const meter = await page.locator('#fpsMeter').textContent().catch(() => '');
    console.log('FPS_HEADED_SPEECH=' + JSON.stringify(r) + ' FPSMETER=' + meter);
    expect(r.frames).toBeGreaterThan(0);
  });

  test('robot-avatar FPS headed 5s', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    await page.screenshot({ path: 'reports/baseline-avatar.png' });
    const r = await measureFrameTimes(page, 5000);
    console.log('FPS_HEADED_AVATAR=' + JSON.stringify(r));
    expect(r.frames).toBeGreaterThan(0);
  });
});
