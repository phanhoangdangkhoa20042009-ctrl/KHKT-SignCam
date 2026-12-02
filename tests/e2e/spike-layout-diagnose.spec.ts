import { test } from '@playwright/test';

const CASES = [
  { route: '/app/dich-pov', width: 360, height: 800 },
  { route: '/app/hoc-ky-hieu', width: 360, height: 800 },
  { route: '/app/dan-duong-khiem-thi', width: 360, height: 800 },
  { route: '/app/luyen-phat-am', width: 360, height: 800 },
  { route: '/app/hoc-ky-hieu', width: 768, height: 1024 },
];

for (const c of CASES) {
  test('diagnose ' + c.route + ' @' + c.width, async ({ page }) => {
    await page.setViewportSize({ width: c.width, height: c.height });
    await page.goto(c.route);
    await page.waitForTimeout(1500);
    const rows = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('body *').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.right <= window.innerWidth + 1) return;
        if (r.left >= window.innerWidth) return;
        if (el.closest('.ambient-mesh-canvas')) return;
        const chain = [];
        let p = el.parentElement;
        while (p && chain.length < 5) {
          const cs = getComputedStyle(p);
          chain.push(p.tagName + '.' + String(p.className || '').slice(0, 50) + ' ox=' + cs.overflowX + ' sw=' + p.scrollWidth + ' cw=' + p.clientWidth);
          p = p.parentElement;
        }
        out.push({ tag: el.tagName, cls: String(el.className || '').slice(0, 80), id: el.id || '', txt: String(el.textContent || '').trim().slice(0, 40), right: Math.round(r.right), left: Math.round(r.left), chain });
      });
      return out.slice(0, 25);
    });
    console.log('DIAGNOSE ' + c.route + ' @' + c.width + ' ' + JSON.stringify(rows));
  });
}
