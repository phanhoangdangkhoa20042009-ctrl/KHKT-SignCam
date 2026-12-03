
import { test, expect } from '@playwright/test';

const viewports = [
  { name: 'mobile', width: 375, height: 667 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
];

for (const vp of viewports) {
  test(`Responsive layout — ${vp.name} (${vp.width}x${vp.height})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto('http://localhost:5173/');
    await page.waitForTimeout(1000);

    // Verify app shell renders
    await expect(page.locator('.app-shell')).toBeVisible();
    await expect(page.locator('#pageTitle')).toBeVisible();

    // Verify sidebar or mobile nav is present
    const sidebar = page.locator('#appSidebar');
    const mobileNav = page.locator('#mobileBottomNav');
    const hasNavigation = await sidebar.isVisible() || await mobileNav.isVisible();
    expect(hasNavigation).toBe(true);

    // Switch to a mode and verify layout doesn't break
    await page.click('button[data-mode="learn"]');
    await page.waitForTimeout(500);
    await expect(page.locator('#workspaceTutor')).toBeVisible();
  });
}
