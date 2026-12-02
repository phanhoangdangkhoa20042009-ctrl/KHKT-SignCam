import { test, expect } from '@playwright/test';

test.describe('Phase 3 - mic bi tu choi', () => {
  test('luyen-phat-am mic bi tu choi: khong crash, isListening=false, toast trung thuc', async ({ page }) => {
    test.setTimeout(120000);
    await page.addInitScript(() => {
      const md: any = navigator.mediaDevices as any;
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = async (constraints: any) => {
        if (constraints && constraints.audio) {
          throw new DOMException('Permission denied by test', 'NotAllowedError');
        }
        return orig(constraints);
      };
    });
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(2000);
    await page.locator('#btnToggleSpeechPractice').click();
    await page.waitForTimeout(2000);
    const state: any = await page.evaluate(() => {
      const a: any = (window as any).app;
      return {
        app: !!a,
        mode: a?.currentMode,
        isSpeechPracticing: a?.isSpeechPracticing,
        ctrlPracticing: a?.speechCtrl?.isSpeechPracticing,
        isListening: a?.speechPracticeEngine?.isListening,
        feedback: a?.speechPracticeEngine?.feedbackText
      };
    });
    const toast = await page.locator('#appToastText').textContent().catch(() => '');
    const badge = await page.locator('#speechMicStatusBadge').textContent().catch(() => '');
    console.log('P3_MIC_DENIED_SPEECH=' + JSON.stringify(state) + ' TOAST=' + toast + ' BADGE=' + badge);
    expect(state.app).toBe(true);
    expect(state.isSpeechPracticing).toBe(false);
    expect(state.isListening).toBe(false);
    expect(toast).toContain('Không thể kích hoạt microphone');
  });

  test('tro-thinh mic bi tu choi: dsp.isActive=false, khong bao DSP dang chay', async ({ page }) => {
    test.setTimeout(120000);
    await page.addInitScript(() => {
      const md: any = navigator.mediaDevices as any;
      const orig = md.getUserMedia.bind(md);
      md.getUserMedia = async (constraints: any) => {
        if (constraints && constraints.audio) {
          throw new DOMException('Permission denied by test', 'NotAllowedError');
        }
        return orig(constraints);
      };
    });
    await page.goto('/app/tro-thinh');
    await expect(page.locator('#workspaceHearing')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);
    const state: any = await page.evaluate(() => {
      const a: any = (window as any).app;
      return {
        app: !!a,
        mode: a?.currentMode,
        dspActive: a?.dsp?.isActive,
        dspMic: !!a?.dsp?.micStream
      };
    });
    const toast = await page.locator('#appToastText').textContent().catch(() => '');
    console.log('P3_MIC_DENIED_HEARING=' + JSON.stringify(state) + ' TOAST=' + toast);
    expect(state.app).toBe(true);
    expect(state.dspActive).toBe(false);
    expect(state.dspMic).toBe(false);
    // Phase 3 RED: mic bi tu choi thi tro-thinh phai bao nguoi dung, khong duoc im lang nhu dsp.start().catch(()=>{}) hien tai.
    expect(toast).toContain('microphone');
  });
});
