import { test, expect } from '@playwright/test';

test.describe('Task 1.4 - fpsMeter tach khoi main loop', () => {
  test('speech-tutor fpsMeter khong dung 0 FPS', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const r: any = await page.evaluate(async (duration: number) => {
      return await new Promise((resolve) => {
        const times: number[] = [];
        const start = performance.now();
        const tick = (t: number) => {
          times.push(t);
          if (performance.now() - start < duration) requestAnimationFrame(tick);
          else resolve({ frames: times.length, fps: Math.round(times.length / (duration / 1000)) });
        };
        requestAnimationFrame(tick);
      });
    }, 5000);
    const meter = await page.locator('#fpsMeter').textContent().catch(() => '');
    console.log('FPS_RAF=' + JSON.stringify(r) + ' FPSMETER=' + meter);
    expect(meter).not.toMatch(/^0 FPS/); // Phase 6: '60 FPS' chua '0 FPS' nen toContain bao sai
    expect(meter).not.toBe('-- FPS');
    expect(meter).toMatch(/\d+ FPS/);
  });
});
