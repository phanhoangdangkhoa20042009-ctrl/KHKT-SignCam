import { test, expect } from '@playwright/test';

test.describe('E1 - robot avatar VRM loads correctly', () => {
  test('vrmEngine initializes and avatar renders', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 55000 });
    await expect(page.locator('#heroAvatarCanvas')).toBeVisible();
    
    // Wait for VRM engine to initialize
    await page.waitForFunction(() => {
      const app = (window as any).app;
      const renderer = app?.heroAvatarRenderer;
      return !!renderer && !!renderer.vrmEngine;
    }, { timeout: 90000 });
    
    const info: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const renderer = app?.heroAvatarRenderer || null;
      const vrmEngine = renderer?.vrmEngine;
      return {
        hasRenderer: !!renderer,
        hasVrmEngine: !!vrmEngine,
      };
    });
    console.log('AVATAR_VRM=' + JSON.stringify(info));
    await page.locator('#heroAvatarCanvas').screenshot({ path: 'test-results/avatar-vrm-init.png' });
    expect(info.hasRenderer).toBe(true);
    expect(info.hasVrmEngine).toBe(true);
  });
});
