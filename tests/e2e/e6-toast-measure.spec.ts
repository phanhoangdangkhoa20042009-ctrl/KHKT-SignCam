import { test, expect } from '@playwright/test';

const ROUTES = ['/app/dich-pov', '/app/robot-avatar', '/app/quan-sat-doi-dien', '/app/hoc-ky-hieu', '/app/luyen-phat-am', '/app/dan-duong-khiem-thi', '/app/tro-thinh', '/app/cai-dat'];
const VPS = [{ width: 360, height: 640 }, { width: 1280, height: 800 }];

test('E6 - measure toast box + video placeholder bang code', async ({ page }) => {
  test.setTimeout(300000);
  for (const route of ROUTES) {
    for (const vp of VPS) {
      await page.setViewportSize(vp);
      await page.goto(route);
      await page.waitForTimeout(3000);
      const m: any = await page.evaluate(() => {
        const toast = document.querySelector('#appToast') as HTMLElement | null;
        const r = toast?.getBoundingClientRect();
        const nav = document.querySelector('.mobile-nav, #mobileNav, nav') as HTMLElement | null;
        const navR = nav?.getBoundingClientRect();
        const video = document.querySelector('#cameraVideo') as HTMLVideoElement | null;
        return {
          toastVisible: !!document.querySelector('#appToast.show'),
          toastText: document.querySelector('#appToastText')?.textContent || '',
          toastBox: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) } : null,
          vpW: window.innerWidth,
          vpH: window.innerHeight,
          navBox: navR ? { y: Math.round(navR.y), h: Math.round(navR.height) } : null,
          scrollW: document.documentElement.scrollWidth,
          videoParentText: (video?.parentElement?.textContent || '').replace(/\s+/g, ' ').slice(0, 200)
        };
      });
      console.log('E6MEASURE ' + route + ' @' + vp.width + ' ' + JSON.stringify(m));
    }
  }
  expect(true).toBe(true);
});
