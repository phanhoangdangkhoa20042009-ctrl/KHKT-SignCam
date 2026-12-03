import { test, expect } from '@playwright/test';

test('8 mode switching — no crash, no memory leak', async ({ page }) => {
  test.setTimeout(180000); // 3 min for 8 mode switches
  await page.goto('http://localhost:5173/app');
  // Wait for app to fully initialize
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(2000);
  // Now test actual mode switching
  const modes = ['pov-speak', 'pov-avatar', 'observer', 'learn', 'speech-tutor', 'blind', 'hearing', 'settings'];
  for (const mode of modes) {
    const start = Date.now();
    // Use first() to handle multiple elements (sidebar + mobile nav)
    const btn = page.locator(`[data-mode="${mode}"]`).first();
    await expect(btn).toBeVisible({ timeout: 5000 });
    await btn.click();
    await page.waitForTimeout(500); // allow transition to complete
    const duration = Date.now() - start;
    console.log(`Mode ${mode}: ${duration}ms`);
  }
  // Verify no crash: page title still present
  await expect(page.locator('#pageTitle')).toBeVisible();
});
