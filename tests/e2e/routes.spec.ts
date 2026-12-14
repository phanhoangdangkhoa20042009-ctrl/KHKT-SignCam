import { test, expect } from '@playwright/test';

test.describe('SignCam live routes', () => {
  test('dich-pov mo dung workspaceTranslate', async ({ page }) => {
    await page.goto('/app/dich-pov');
    await expect(page.locator('#workspaceTranslate')).toBeVisible();
  });

  test('hoc-ky-hieu mo workspaceTutor va co it nhat 24 bai ky hieu', async ({ page }) => {
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible();
    const curriculumChips = page.locator('#curriculumChipsList .curriculum-chip-btn');
    await expect(curriculumChips.first()).toBeVisible();
    expect(await curriculumChips.count()).toBeGreaterThanOrEqual(24);
  });

  test('luyen-phat-am mo workspaceSpeechTutor va co it nhat 46 bai qua >= 5 category', async ({ page }) => {
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible();
    const cards = page.locator('#workspaceSpeechTutor .candy-card');
    await expect(cards.first()).toBeVisible();
    const perCategory: Record<string, number> = {};
    let total = 0;
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThanOrEqual(5);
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
    expect(perCategory).toMatchObject({ alphabet: 29, words: 5, sentences: 5, tones: 3, kids: 4 });
    expect(total).toBeGreaterThanOrEqual(46);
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

  test('cai-dat mo dung workspaceSettings va hien thi huong dan PWA + ESP32-S3 khong bi modal chan', async ({ page }) => {
    await page.goto('/app/cai-dat');
    await expect(page.locator('#workspaceSettings')).toBeVisible();
    await expect(page.locator('#mixedContentNoticeModal')).toHaveCount(0);
    await expect(page.locator('.modal-overlay.active')).toHaveCount(0);
    await expect(page.locator('#settingsConnectionGuideCard')).toBeVisible();
    await expect(page.locator('#btnInstallPwa')).toBeVisible();
    await page.locator('#btnInstallPwa').click();
    await expect(page.locator('#appToast')).toBeVisible();
  });

  test('robot-avatar va dich-pov khong bi mixedContentNoticeModal chan', async ({ page }) => {
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible();
    await expect(page.locator('#mixedContentNoticeModal')).toHaveCount(0);
    await expect(page.locator('.modal-overlay.active')).toHaveCount(0);
  });

  test('spa cung co huong dan PWA & ESP32-S3 trong Cai dat', async ({ page }) => {
    await page.goto('/spa');
    await expect(page.locator('#mixedContentNoticeModal')).toHaveCount(0);
    await page.locator('.sidebar-nav-item[data-mode="settings"]').click();
    await expect(page.locator('#workspaceSettings')).toBeVisible();
    await expect(page.locator('#settingsConnectionGuideCard')).toBeVisible();
    await expect(page.locator('#btnInstallPwa')).toBeVisible();
  });
});
