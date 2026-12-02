import { test, expect } from '@playwright/test';

test('E5 mic diagnose - SpeechRecognition start thu cong + bam nut that', async ({ page }) => {
  test.setTimeout(120000);
  const logs: string[] = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', (e) => logs.push('pageerror: ' + String(e)));
  await page.goto('/app/robot-avatar');
  await page.waitForTimeout(1500);
  const probe: any = await page.evaluate(async () => {
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return { hasSR: false };
    try {
      const rec = new SR();
      rec.lang = 'vi-VN';
      rec.continuous = false;
      rec.interimResults = false;
      const events: string[] = [];
      rec.onstart = () => events.push('onstart');
      rec.onerror = (e: any) => events.push('onerror:' + (e.error || e.message || ''));
      rec.onend = () => events.push('onend');
      rec.start();
      await new Promise((r) => setTimeout(r, 2000));
      return { hasSR: true, events };
    } catch (e: any) { return { hasSR: true, threw: String(e) }; }
  });
  console.log('MIC_DIAG_MANUAL=' + JSON.stringify(probe));
  await page.locator('#btnMicAvatarTranslate').click();
  await page.waitForTimeout(3000);
  const after: any = await page.evaluate(() => ({ icon: document.querySelector('#iconMicAvatar')?.textContent || '', text: document.querySelector('#textMicAvatar')?.textContent || '', toast: document.querySelector('#appToastText')?.textContent || '', cls: document.querySelector('#btnMicAvatarTranslate')?.className || '' }));
  console.log('MIC_DIAG_AFTER_CLICK=' + JSON.stringify(after));
  console.log('MIC_DIAG_LOGS=' + JSON.stringify(logs.slice(0, 30)));
  expect(probe.hasSR).toBe(true);
});
