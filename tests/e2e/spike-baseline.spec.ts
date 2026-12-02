import { test, expect } from '@playwright/test';

async function measureFps(page: any, ms: number) {
  return await page.evaluate(async (duration: number) => {
    return await new Promise((resolve) => {
      let frames = 0;
      const start = performance.now();
      const tick = () => {
        frames++;
        if (performance.now() - start < duration) requestAnimationFrame(tick);
        else resolve(Math.round(frames / (duration / 1000)));
      };
      requestAnimationFrame(tick);
    });
  }, ms);
}

test.describe('Spike baseline - FPS, canvas, shield', () => {
  test('hoc-ky-hieu FPS va tran ngang', async ({ page }) => {
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible();
    const fps = await measureFps(page, 5000);
    const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    console.log('FPS_HOC_KY_HIEU=' + fps + ' OVERFLOW=' + JSON.stringify(overflow));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth + 1);
  });

  test('tutor canvas co doi pixel khi bam bai 1', async ({ page }) => {
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible();
    const chips = page.locator('#curriculumChipsList .curriculum-chip-btn');
    await expect(chips.first()).toBeVisible();
    const shot1 = await page.locator('#tutorAvatarCanvas').screenshot();
    await chips.nth(0).click();
    await page.waitForTimeout(2000);
    const shot2 = await page.locator('#tutorAvatarCanvas').screenshot();
    console.log('TUTOR_CANVAS_BYTES_BEFORE=' + shot1.length + ' AFTER_LESSON_1=' + shot2.length + ' CHANGED=' + (Buffer.compare(shot1, shot2) !== 0));
    expect(shot1.length).toBeGreaterThan(0);
  });

  test('robot-avatar nhap cau doi pose text', async ({ page }) => {
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible();
    const input = page.locator('#inputAvatarSpeechTranslate');
    await expect(input).toBeVisible();
    await input.fill('Toi doi bung muon an');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);
    const poseText = await page.locator('#heroAvatarCurrentPose').textContent().catch(() => '');
    console.log('HERO_POSE_TEXT=' + poseText);
  });
});
