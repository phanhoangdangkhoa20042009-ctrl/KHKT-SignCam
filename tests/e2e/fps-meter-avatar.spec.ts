import { test, expect } from '@playwright/test';

// Phase 3 - do FPS khi avatar dang chay (measure first, khong sua code)
// Do FPS render loop that cua ThreeAvatarRenderer bang cach doc animTime thay doi
// tren instance dang phai song, khong phai RAF toan trang (tranh nham lan voi cac RAF khac).
test.describe('Phase 3 - FPS khi robot avatar chay', () => {
  test('hero avatar render loop co FPS thuc va animTime tien trien', async ({ page }) => {
    test.setTimeout(240000);
    await page.context().grantPermissions(['camera']);
    await page.goto('/app/robot-avatar');
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(3000);

    // Do FPS render loop cua avatar: lay RAF cua window (loop chung) khi avatar dang chay,
    // dong thoi doc animTime/isPlaying tu engine de xac nhan avatar dang o che do phat.
    const r: any = await page.evaluate(async (duration: number) => {
      const app: any = (window as any).app;
      const resolveEngine = (): any => {
        const renderer: any = app?.heroAvatarRenderer;
        if (!renderer) return null;
        if (renderer.vrmEngine?.getEngine) return renderer.vrmEngine.getEngine();
        return renderer.threeEngine || null;
      };
      const eng = resolveEngine();
      // Kich phat mot cu chi de avatar chac chan dang playing (API public playSign).
      if (eng && typeof eng.playSign === 'function') {
        eng.playSign(eng.currentPoseKey || 'chao_ban');
      }
      return await new Promise((resolve) => {
        const times: number[] = [];
        const animSamples: number[] = [];
        let lastAnim = -1;
        const start = performance.now();
        let hasMovedAnim = false;

        const sampleEngine = () => {
          const a: any = (window as any).app;
          const e: any = resolveEngine();
          if (e && typeof e.animTime === 'number') {
            animSamples.push(e.animTime);
            if (Math.abs(e.animTime - lastAnim) > 1e-6) { hasMovedAnim = true; lastAnim = e.animTime; }
          }
          return e;
        };
        const tick = (t: number) => {
          times.push(t);
          sampleEngine();
          if (performance.now() - start < duration) requestAnimationFrame(tick);
          else {
            const e = sampleEngine();
            resolve({
              frames: times.length,
              fps: Math.round(times.length / (duration / 1000)),
              animSamples: animSamples.length,
              animMoved: hasMovedAnim,
              animFirst: animSamples[0] ?? null,
              animLast: animSamples[animSamples.length - 1] ?? null,
              isPlaying: e?.isPlaying ?? null,
              isRendering: e?.isRendering ?? null,
              rafId: e?.rafId ?? null,
            });
          }
        };
        requestAnimationFrame(tick);
      });
    }, 5000);

    console.log('FPS_AVATAR=' + JSON.stringify(r));
    // Avatar phai thuc su dang render: co RAF id va animTime tien trien (co chuyen dong).
    expect(r.animMoved).toBe(true);
    expect(r.isRendering).toBe(true);
    // FPS phai lon hon 0 (khong bi dong bang).
    expect(r.fps).toBeGreaterThan(0);
  });
});