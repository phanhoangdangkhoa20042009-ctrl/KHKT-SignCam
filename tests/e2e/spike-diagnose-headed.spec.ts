import { test } from '@playwright/test';

test('diagnose headed hoc-ky-hieu: deep-link vs click sidebar', async ({ page }) => {
  test.setTimeout(120000);
  page.on('console', (m) => console.log('BROWSER_CONSOLE=' + m.type() + ':' + m.text().slice(0, 300)));
  page.on('pageerror', (e) => console.log('PAGE_ERROR=' + String(e).slice(0, 300)));
  await page.goto('/app/hoc-ky-hieu');
  await page.waitForTimeout(12000);
  const state1 = await page.evaluate(() => {
    const ids = ['workspaceTranslate', 'workspaceAvatarHero', 'workspaceTutor', 'workspaceSpeechTutor', 'workspaceBlind', 'workspaceHearing', 'workspaceSettings'];
    const out: any = { url: location.pathname, heading: document.querySelector('h2')?.textContent, fps: document.getElementById('fpsMeter')?.textContent };
    ids.forEach((id) => { const el = document.getElementById(id); out[id] = el ? getComputedStyle(el).display + '/' + el.style.display : 'missing'; });
    return out;
  });
  console.log('DIAG_DIRECT=' + JSON.stringify(state1));
  await page.goto('/app/dich-pov');
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /Học Ký Hiệu/ }).first().click().catch(() => { console.log('CLICK_SIDEBAR_FAILED'); });
  await page.waitForTimeout(8000);
  const state2 = await page.evaluate(() => {
    const el = document.getElementById('workspaceTutor');
    return { url: location.pathname, heading: document.querySelector('h2')?.textContent, tutor: el ? getComputedStyle(el).display + '/' + el.style.display : 'missing' };
  });
  console.log('DIAG_CLICK=' + JSON.stringify(state2));
});
