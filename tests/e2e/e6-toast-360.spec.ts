import { test, expect } from '@playwright/test';

test.describe('E6 - toast camera khong vo layout o 360px va khong hien o mode khong can camera', () => {
  test('tro-thinh 360px khong hien toast loi camera', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/app/tro-thinh');
    await page.waitForTimeout(3000);
    const toastText = await page.locator('#appToastText').textContent().catch(() => '');
    const toastVisible = await page.locator('#appToast.show').count();
    console.log('E6_TOAST_HEARING text=' + toastText + ' visible=' + toastVisible);
    expect(toastText).not.toContain('Không truy cập được camera');
  });

  test('cai-dat 360px khong hien toast loi camera', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/app/cai-dat');
    await page.waitForTimeout(3000);
    const toastText = await page.locator('#appToastText').textContent().catch(() => '');
    console.log('E6_TOAST_SETTINGS text=' + toastText);
    expect(toastText).not.toContain('Không truy cập được camera');
  });

  test('dich-pov 360px toast khong thanh khoi tron che man hinh', async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width: 360, height: 640 });
    await page.goto('/app/dich-pov');
    await page.waitForTimeout(3000);
    const box = await page.locator('#appToast').boundingBox();
    console.log('E6_TOAST_POV box=' + JSON.stringify(box));
    expect(box).not.toBeNull();
    if (box) {
      expect(box.height).toBeLessThanOrEqual(120);
      expect(box.height / box.width).toBeLessThan(0.5);
    }
  });
});
