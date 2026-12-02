import { test, expect } from '@playwright/test';

const ROUTES = [
  '/app/dich-pov',
  '/app/robot-avatar',
  '/app/quan-sat-doi-dien',
  '/app/hoc-ky-hieu',
  '/app/luyen-phat-am',
  '/app/dan-duong-khiem-thi',
  '/app/tro-thinh',
  '/app/cai-dat',
];

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 768, height: 1024 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    test(`layout ${route} @ ${vp.width}x${vp.height} khong tran ngang`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.goto(route);
      await page.waitForTimeout(1500);
      const res = await page.evaluate(() => {
        const de = document.documentElement;
        const wide: string[] = [];
        document.querySelectorAll('body *:not(.ambient-mesh-canvas):not(.ambient-mesh-canvas *)').forEach((el) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          let p: HTMLElement | null = el.parentElement;
          let inScroll = false;
          while (p) {
            const ox = getComputedStyle(p).overflowX;
            if (ox === 'auto' || ox === 'scroll') { inScroll = true; break; }
            p = p.parentElement;
          }
          if (inScroll) return;
          if ((r.right > window.innerWidth + 1 && r.left < window.innerWidth) || (r.left < -1 && r.right > 0)) {
            const t = (el as HTMLElement).tagName + '.' + ((el as HTMLElement).className || '').toString().slice(0, 60) + ' right=' + Math.round(r.right) + ' left=' + Math.round(r.left);
            if (!wide.includes(t)) wide.push(t);
          }
        });
        return { scrollWidth: de.scrollWidth, innerWidth: window.innerWidth, wide: wide.slice(0, 8) };
      });
      console.log(`LAYOUT ${route} @${vp.width} scrollWidth=${res.scrollWidth} innerWidth=${res.innerWidth} wide=${JSON.stringify(res.wide)}`);
      expect(res.scrollWidth).toBeLessThanOrEqual(res.innerWidth + 1);
    });
  }
}
