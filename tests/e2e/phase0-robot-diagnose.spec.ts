import { test, expect } from '@playwright/test';

test('Phase0 robot diagnose - canvas co chuyen dong khong', async ({ page }) => {
  test.setTimeout(120000);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e)));
  await page.goto('/app/hoc-ky-hieu');
  await page.waitForTimeout(3500);
  const canvases: any = await page.evaluate(() => Array.from(document.querySelectorAll('canvas')).map((c: any) => ({ id: c.id || '', cls: String(c.className || '').slice(0, 80), w: c.width, h: c.height })));
  console.log('ROBOT_CANVASES=' + JSON.stringify(canvases));
  const s1 = await page.screenshot();
  await page.waitForTimeout(1500);
  const s2 = await page.screenshot();
  await page.waitForTimeout(1500);
  const s3 = await page.screenshot();
  console.log('ROBOT_SHOT changed12=' + String(!s1.equals(s2)) + ' changed23=' + String(!s2.equals(s3)) + ' len=' + s1.length + '/' + s2.length + '/' + s3.length);
  console.log('ROBOT_LOGS=' + JSON.stringify(logs.slice(0, 30)));
  expect(canvases.length).toBeGreaterThan(0);
});
