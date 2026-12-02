import { test, expect } from '@playwright/test';

test('blind mo phong phai gan co ro rang, khong hien AN TOAN gia', async ({ page }) => {
  await page.goto('/app/dan-duong-khiem-thi');
  await expect(page.locator('#workspaceBlind')).toBeVisible();
  await page.waitForFunction(() => {
    const el = document.getElementById('radarSafetyStatus');
    return !!el && (el.textContent || '').includes('MÔ PHỎNG');
  }, null, { timeout: 15000 });
  const info = await page.evaluate(() => {
    const txt = (id: string) => { const el = document.getElementById(id); return el ? (el.textContent || '').trim() : null; };
    const blindEl = document.getElementById('workspaceBlind');
    const blindText = blindEl ? (blindEl.textContent || '') : '';
    return {
      status: txt('radarSafetyStatus'),
      transcript: txt('blindVoiceTranscript'),
      count: txt('blindTrackedCountText'),
      dist: txt('radarNearestDist'),
      nearest: txt('nearestDistVal'),
      nearestLabel: txt('blindNearestObjectLabel'),
      safety: txt('safetyLevelBadge'),
      finderDist: txt('finderLiveDist'),
      obstacles: txt('blindObstaclesList'),
      hasModelInfo: blindText.includes('EfficientDet Lite0') && blindText.includes('Chưa có số đo accuracy'),
    };
  });
  console.log('BLIND_SIMULATED ' + JSON.stringify(info));
  expect(info.status || '').toContain('MÔ PHỎNG');
  expect(info.status || '').not.toContain('AN TOÀN');
  expect(info.transcript || '').toContain('mô phỏng');
  expect(info.count || '').toContain('Mô phỏng');
  expect(info.dist).toBe('--');
  expect(info.nearest).toBe('--');
  expect(info.nearestLabel).toBe('Gần nhất: --');
  expect(info.safety || '').toContain('MÔ PHỎNG');
  expect(info.finderDist).toBe('Chưa thấy');
  expect(info.obstacles || '').toContain('Mô phỏng');
  expect(info.obstacles || '').not.toContain('1.8m');
  expect(info.obstacles || '').not.toContain('3.2m');
  expect(info.hasModelInfo).toBe(true);
});
