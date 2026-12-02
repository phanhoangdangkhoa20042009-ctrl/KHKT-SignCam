import { test, expect } from '@playwright/test';

test.describe('SignCam live routes', () => {
  test('dich-pov mo dung workspaceTranslate', async ({ page }) => {
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible();
  });

  test('hoc-ky-hieu mo workspaceTutor va co dung 24 bai ky hieu', async ({ page }) => {
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible();
    await expect(page.locator('#curriculumChipsList .curriculum-chip-btn')).toHaveCount(24);
  });

  test('luyen-phat-am mo workspaceSpeechTutor va co dung 46 bai qua 5 category', async ({ page }) => {
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible();
    const cards = page.locator('#workspaceSpeechTutor .candy-card');
    await expect(cards).toHaveCount(5);
    const perCategory: Record<string, number> = {};
    let total = 0;
    const cardCount = await cards.count();
    for (let i = 0; i < cardCount; i++) {
      const card = cards.nth(i);
      const cat = await card.getAttribute('data-cat');
      await card.click();
      const chips = page.locator('#speechLessonChipsList .curriculum-chip-btn');
      await expect(chips.first()).toBeVisible();
      const count = await chips.count();
      expect(count).toBeGreaterThan(0);
      if (cat) perCategory[cat] = count;
      total += count;
    }
    expect(perCategory).toEqual({ alphabet: 29, words: 5, sentences: 5, tones: 3, kids: 4 });
    expect(total).toBe(46);
  });

  test('dan-duong-khiem-thi mo dung workspaceBlind', async ({ page }) => {
    await page.goto('/app/dan-duong-khiem-thi');
    await expect(page.locator('#workspaceBlind')).toBeVisible();
  });

  test('robot-avatar mo dung workspaceAvatarHero', async ({ page }) => {
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible();
  });

  test('quan-sat-doi-dien mo dung workspaceTranslate', async ({ page }) => {
    await page.goto('/app/quan-sat-doi-dien');
    await expect(page.locator('#workspaceTranslate')).toBeVisible();
  });

  test('tro-thinh mo dung workspaceHearing', async ({ page }) => {
    await page.goto('/app/tro-thinh');
    await expect(page.locator('#workspaceHearing')).toBeVisible();
  });

  test('cai-dat mo dung workspaceSettings', async ({ page }) => {
    await page.goto('/app/cai-dat');
    await expect(page.locator('#workspaceSettings')).toBeVisible();
  });
});
