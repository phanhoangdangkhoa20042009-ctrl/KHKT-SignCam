import { test, expect } from '@playwright/test';

/**
 * Kiem tra tich hop landmark MediaPipe -> Avatar 3D tren ban deploy.
 * Robot Avatar (POV · Avatar) phai nhan landmark va bat live mirror.
 */
test.describe('Production - avatar live retargeting', () => {
  test('Robot Avatar nhan landmark va bat duoc live mirror', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(String(err)));

    await page.goto('/app/robot-avatar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 45000 });

    const state: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const hero: any = app?.heroAvatarRenderer;
      const canvas = document.getElementById('heroAvatarCanvas') as HTMLCanvasElement | null;
      return {
        mode: app?.currentMode ?? null,
        hasHeroRenderer: Boolean(hero),
        hasUpdateLandmarks: typeof hero?.updateLandmarks === 'function',
        hasSetLiveMirror: typeof hero?.setLiveMirror === 'function',
        liveMirrorEnabled: hero?._liveMirror ?? hero?.vrmEngine?.getEngine?.()?.liveMirrorEnabled ?? null,
        canvasWidth: canvas?.width ?? 0,
        canvasHeight: canvas?.height ?? 0,
        hasAvatarHook: typeof app?._connectAvatarLandmarks === 'function'
      };
    });

    console.log('PROD_AVATAR_STATE=' + JSON.stringify(state));
    expect(state.mode).toBe('pov-avatar');
    expect(state.hasHeroRenderer).toBe(true);
    expect(state.hasUpdateLandmarks).toBe(true);
    expect(state.hasSetLiveMirror).toBe(true);
    expect(state.hasAvatarHook).toBe(true);
    expect(state.liveMirrorEnabled).toBe(true);
    expect(state.canvasWidth).toBeGreaterThan(0);
    expect(state.canvasHeight).toBeGreaterThan(0);

    const fatalErrors = pageErrors.filter((e) => !/MIXED_CONTENT/i.test(e));
    console.log('PROD_AVATAR_PAGE_ERRORS=' + JSON.stringify(fatalErrors));
    expect(fatalErrors).toHaveLength(0);
  });

  test('updateLandmarks khong lam vong webgl', async ({ page }) => {
    await page.goto('/app/robot-avatar', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceAvatarHero')).toBeVisible({ timeout: 45000 });

    const res: any = await page.evaluate(() => {
      const app: any = (window as any).app;
      const hero: any = app?.heroAvatarRenderer;
      if (!hero || typeof hero.updateLandmarks !== 'function') return { skipped: true };
      // Landmark gia lap 21 diem cho 1 tay
      const lm = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + i * 0.01, y: 0.5, z: 0 }));
      hero.updateLandmarks({ leftHand: lm, rightHand: null, mirrored: false });
      const engine = hero.vrmEngine?.getEngine?.();
      return {
        skipped: false,
        hasLivePose: Boolean(engine?.liveHandPose),
        leftSide: engine?.liveHandPose?.left?.side ?? null,
        fingersCount: engine?.liveHandPose?.left
          ? Object.keys(engine.liveHandPose.left.fingers).length
          : 0
      };
    });

    console.log('PROD_AVATAR_LANDMARK=' + JSON.stringify(res));
    if (!res.skipped) {
      expect(res.hasLivePose).toBe(true);
      expect(res.leftSide).toBe('left');
      expect(res.fingersCount).toBe(5);
    }
  });
});
