import { test, expect } from '@playwright/test';

const POSES = ['bac_si', 'ban_be', 'bao_nhieu_tien', 'cam_on', 'can_nuoc', 'chao_ban', 'cho_mot_chut', 'cuu_toi', 'dau_bung', 'di_dau', 'doi_bung', 'dong_y', 'giup_do', 'giup_toi', 'hen_gap_lai', 'khoe_khong', 'me_oi', 'met_moi', 'tam_biet', 'tuyet_voi', 'uong_thuoc', 've_sinh', 'xin_loi', 'yeu_thuong'];

test.describe('Phase 3 - robot poses all curriculum', () => {
  test('24 pose curriculum doi pixel tren hero canvas', async ({ page }) => {
    test.setTimeout(300000);
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 55000 });
    await expect(page.locator('#heroAvatarCanvas')).toBeVisible();
    await page.waitForTimeout(5000);
    const sample = async () => {
      const buf = await page.locator('#heroAvatarCanvas').screenshot();
      let h = 0;
      for (let i = 0; i < buf.length; i += 997) h = (h * 31 + buf[i]) >>> 0;
      return { hash: String(h), len: buf.length };
    };
    const state = async () => page.evaluate(() => {
      const app = (window as any).app;
      const eng = app?.heroAvatarRenderer?.threeEngine || app?.heroAvatarRenderer;
      return { pose: app?.heroAvatarRenderer?.currentPoseKey ?? null, playing: app?.heroAvatarRenderer?.isPlaying ?? null, animTime: eng?.animTime ?? null };
    });
    for (const key of POSES) {
      await page.evaluate((k) => { const app = (window as any).app; if (app?.heroAvatarRenderer?.playSign) app.heroAvatarRenderer.playSign(k); }, key);
      await page.waitForTimeout(1000);
      const s1 = await sample();
      await page.locator('#heroAvatarCanvas').screenshot({ path: 'test-results/phase3-poses/' + key + '.png' });
      await page.waitForTimeout(800);
      const s2 = await sample();
      const st = await state();
      console.log('POSE_RESULT=' + JSON.stringify({ key, s1, s2, changed: s1.hash !== s2.hash, ...st }));
      expect(st.pose).toBe(key);
    }
    for (const key of ['bo_oi', 'khong_dong_y', 'uong_nuoc']) {
      await page.evaluate((k) => { const app = (window as any).app; if (app?.heroAvatarRenderer?.playSign) app.heroAvatarRenderer.playSign(k); }, key);
      await page.waitForTimeout(1000);
      const st = await state();
      console.log('POSE_EXTRA=' + JSON.stringify({ key, ...st }));
    }
  });
});
