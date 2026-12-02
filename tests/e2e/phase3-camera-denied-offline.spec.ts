import { test, expect } from '@playwright/test';

test.describe('Phase 3 - camera bi tu choi + offline', () => {
  test('camera bi tu choi NotAllowedError: app khong crash, workspace van hien', async ({ page }) => {
    test.setTimeout(120000);
    await page.addInitScript(() => {
      const md: any = navigator.mediaDevices as any;
      if (md) {
        md.getUserMedia = async () => {
          throw new DOMException('Permission denied by test', 'NotAllowedError');
        };
      }
    });
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const state: any = await page.evaluate(() => {
      const a: any = (window as any).app;
      return {
        app: !!a,
        mode: a?.currentMode,
        hasStream: !!a?.cameraMgr?.stream,
        tutorThreeRendering: a?.tutorAvatarRenderer?.threeEngine?.isRendering
      };
    });
    const toast = await page.locator('#appToastText').textContent().catch(() => '');
    console.log('P3_CAM_DENIED=' + JSON.stringify(state) + ' TOAST=' + toast);
    expect(state.app).toBe(true);
    expect(state.hasStream).toBe(false);
  });

  test('offline: app van chay bang model local, avatar van rendering', async ({ page }) => {
    test.setTimeout(120000);
    await page.goto('/app/hoc-ky-hieu');
    await expect(page.locator('#workspaceTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    await page.context().setOffline(true);
    await page.waitForTimeout(2000);
    const state: any = await page.evaluate(() => {
      const a: any = (window as any).app;
      return {
        app: !!a,
        online: navigator.onLine,
        mode: a?.currentMode,
        tutorThreeRendering: a?.tutorAvatarRenderer?.threeEngine?.isRendering,
        handReady: a?.handEngine?.isReady
      };
    });
    const meter = await page.locator('#fpsMeter').textContent().catch(() => '');
    console.log('P3_OFFLINE=' + JSON.stringify(state) + ' FPSMETER=' + meter);
    await page.context().setOffline(false);
    expect(state.online).toBe(false);
    expect(state.app).toBe(true);
    expect(state.tutorThreeRendering).toBe(true);
  });
});
