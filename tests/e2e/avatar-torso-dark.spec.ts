import { test, expect } from '@playwright/test';

test.describe('E1 - robot avatar torso khong bi tam den che', () => {
  test('chestMesh khong dung titanium den 0x1e293b', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 55000 });
    await expect(page.locator('#heroAvatarCanvas')).toBeVisible();
    await page.waitForTimeout(5000);
    const info: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const eng = app?.heroAvatarRenderer?.threeEngine || null;
      const chest = eng?.chestMesh;
      return {
        hasThree: !!eng,
        hasChest: !!chest,
        chestHex: chest?.material?.color?.getHexString?.() ?? null,
      };
    });
    console.log('AVATAR_CHEST=' + JSON.stringify(info));
    await page.locator('#heroAvatarCanvas').screenshot({ path: 'test-results/avatar-torso-before.png' });
    expect(info.hasThree).toBe(true);
    expect(info.hasChest).toBe(true);
    expect(info.chestHex).not.toBe('1e293b');
  });
});
