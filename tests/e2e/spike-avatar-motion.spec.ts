import { test, expect } from '@playwright/test';

test('tutor avatar phai chuyen dong lien tuc sau khi bam bai 1', async ({ page }) => {
  await page.goto('/app/hoc-ky-hieu');
  await expect(page.locator('#workspaceTutor')).toBeVisible();
  const chips = page.locator('#curriculumChipsList .curriculum-chip-btn');
  await expect(chips.first()).toBeVisible();
  await chips.first().click();
  await page.waitForTimeout(800);
  const snap = async () => page.locator('#tutorAvatarCanvas').screenshot();
  const b1 = await snap();
  await page.waitForTimeout(600);
  const b2 = await snap();
  await page.waitForTimeout(600);
  const b3 = await snap();
  const state = await page.evaluate(() => {
    const app = (window as any).app;
    const tutor = app?.tutorAvatarRenderer;
    const ctrlTutor = app?.tutorCtrl?.tutorAvatarRenderer;
    return {
      hasApp: !!app,
      tutorIsPlaying: tutor?.isPlaying,
      tutorPose: tutor?.currentPoseKey,
      tutorThree: !!tutor?.threeEngine,
      threeIsPlaying: tutor?.threeEngine?.isPlaying,
      threeIsRendering: tutor?.threeEngine?.isRendering,
      threeRaf: tutor?.threeEngine?.rafId,
      threeAnimTime: tutor?.threeEngine?.animTime,
      sameInstance: tutor === ctrlTutor,
      hasCtrlTutor: !!ctrlTutor,
    };
  });
  console.log('AVATAR_MOTION_TUTOR bytes=' + b1.length + '/' + b2.length + '/' + b3.length + ' changed12=' + !b1.equals(b2) + ' changed23=' + !b2.equals(b3) + ' state=' + JSON.stringify(state));
  expect(state.sameInstance).toBe(true);
  expect(state.tutorThree).toBe(true);
  expect(state.threeIsRendering).toBe(true);
  expect(!b1.equals(b2) || !b2.equals(b3)).toBe(true);
});

test('hero avatar phai chay sequence khi dich cau', async ({ page }) => {
  await page.goto('/app/robot-avatar');
  await expect(page.locator('#workspaceAvatarHero')).toBeVisible();
  await page.fill('#inputAvatarSpeechTranslate', 'Tôi đói bụng muốn ăn cơm');
  await page.click('#btnTranslateToAvatar');
  await page.waitForTimeout(800);
  const pose1 = await page.locator('#heroAvatarCurrentPose').textContent();
  await page.waitForTimeout(1800);
  const pose2 = await page.locator('#heroAvatarCurrentPose').textContent();
  const state = await page.evaluate(() => {
    const app = (window as any).app;
    const hero = app?.heroAvatarRenderer;
    const ctrlHero = app?.avatarCtrl?.heroAvatarRenderer;
    return {
      heroIsPlaying: hero?.isPlaying,
      heroPose: hero?.currentPoseKey,
      heroThree: !!hero?.threeEngine,
      threeIsPlaying: hero?.threeEngine?.isPlaying,
      threeIsRendering: hero?.threeEngine?.isRendering,
      threeSeqLen: hero?.threeEngine?.sequenceQueue?.length,
      threeSeqIdx: hero?.threeEngine?.sequenceIndex,
      sameInstance: hero === ctrlHero,
    };
  });
  console.log('AVATAR_MOTION_HERO pose1=' + pose1 + ' pose2=' + pose2 + ' state=' + JSON.stringify(state));
  expect(state.sameInstance).toBe(true);
  expect(pose1).not.toEqual(pose2);
});
