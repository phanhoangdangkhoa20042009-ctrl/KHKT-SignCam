import { test, expect } from '@playwright/test';

test('Phase3 robot pixel - tutorAvatarCanvas co doi pixel khong', async ({ page }) => {
  test.setTimeout(120000);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e)));
  await page.goto('/app/hoc-ky-hieu');
  await page.waitForTimeout(4000);
  const sample = async () => {
    const loc = page.locator('#tutorAvatarCanvas');
    const box = await loc.boundingBox();
    if (!box) return { exists: false, hash: '', w: 0, h: 0 };
    const buf = await loc.screenshot();
    let h = 0;
    for (let i = 0; i < buf.length; i += 997) h = (h * 31 + buf[i]) >>> 0;
    return { exists: true, hash: String(h), len: buf.length, w: Math.round(box.width), h: Math.round(box.height) };
  };
  const s1: any = await sample();
  await page.waitForTimeout(1500);
  const s2: any = await sample();
  await page.waitForTimeout(1500);
  const s3: any = await sample();
  console.log('ROBOT_PIXEL=' + JSON.stringify({ s1, s2, s3, changed12: s1.hash !== s2.hash, changed23: s2.hash !== s3.hash }));
  console.log('ROBOT_LOGS=' + JSON.stringify(logs.filter((l) => l.includes('SignNet') || l.includes('Three') || l.includes('pageerror')).slice(0, 20)));
  expect(s1.exists).toBe(true);
});
