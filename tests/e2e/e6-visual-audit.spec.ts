import { test, expect } from '@playwright/test';
import * as fs from 'node:fs';
const ROUTES = ['/app/dich-pov', '/app/robot-avatar', '/app/quan-sat-doi-dien', '/app/hoc-ky-hieu', '/app/luyen-phat-am', '/app/dan-duong-khiem-thi', '/app/tro-thinh', '/app/cai-dat'];
const VIEWPORTS = [{ width: 360, height: 640 }, { width: 768, height: 1024 }, { width: 1280, height: 800 }, { width: 1440, height: 900 }];
test('E6 - audit bang mat 8 mode x 4 viewport', async ({ page }) => {
  test.setTimeout(600000);
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(page.url() + ' ' + m.text()); });
  page.on('pageerror', (e) => errors.push(page.url() + ' ' + String(e)));
  fs.mkdirSync('test-results/e6', { recursive: true });
  for (const route of ROUTES) {
    for (const vp of VIEWPORTS) {
      await page.setViewportSize(vp);
      await page.goto(route);
      await page.waitForTimeout(2500);
      const name = route.replace('/app/', '') + '-' + vp.width + '.png';
      await page.screenshot({ path: 'test-results/e6/' + name, fullPage: false });
      console.log('E6 ' + route + ' ' + vp.width + ' done');
    }
  }
  fs.writeFileSync('test-results/e6/console-errors.txt', errors.join('\n'), 'utf8');
  console.log('E6_ERRORS=' + errors.length);
  console.log('E6_ERRORS_LIST=' + JSON.stringify(errors.slice(0, 20)));
  expect(true).toBe(true);
});
