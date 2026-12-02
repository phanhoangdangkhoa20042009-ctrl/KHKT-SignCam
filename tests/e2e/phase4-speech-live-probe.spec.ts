import { test, expect } from '@playwright/test';

test.describe('Phase 4 - live probe Speech mirror + viseme', () => {
  test('guong co hinh that + FaceEngine + mouth landmarks', async ({ page, context }) => {
    test.setTimeout(420000);
    await context.grantPermissions(['camera', 'microphone']);
    await page.goto('/app/luyen-phat-am');
    await expect(page.locator('#workspaceSpeechTutor')).toBeVisible({ timeout: 55000 });
    await page.waitForTimeout(5000);
    console.log('PROBE_READY guong + FaceEngine ready, hay bam Bat Dau Luyen Am roi mo to mieng A, chu O, mim cuoi E/I, ngam mieng M/B/P');
    let lastKey = '';
    for (let i = 0; i < 180; i++) {
      const s: any = await page.evaluate(() => {
        const app: any = (window as any).app;
        const mirror: any = document.getElementById('speechMirrorVideo');
        const viseme: any = document.getElementById('speechVisemeSvg');
        const eng: any = app ? app.speechPracticeEngine : null;
        return {
          cam: app && app.cameraMgr ? app.cameraMgr.isStreaming : null,
          mirrorStream: mirror ? !!mirror.srcObject : false,
          mirrorW: mirror ? mirror.videoWidth : 0,
          mirrorH: mirror ? mirror.videoHeight : 0,
          mirrorState: mirror ? mirror.readyState : 0,
          mirrorPaused: mirror ? mirror.paused : null,
          faceReady: app && app.faceEngine ? app.faceEngine.isReady : null,
          faceLoading: app && app.faceEngine ? app.faceEngine.isLoading : null,
          mouthOnnx: app && app.mouthShapeInference ? app.mouthShapeInference.isReady() : null,
          speechOnnxLoaded: app ? app._speechOnnxLoaded : null,
          practicing: app ? app.isSpeechPracticing : null,
          listening: eng ? eng.isListening : null,
          hasLandmarks: eng ? !!eng.lastLandmarks : false,
          landmarksLen: eng && eng.lastLandmarks ? eng.lastLandmarks.length : 0,
          mouthEval: eng && eng.latestMouthEval ? JSON.stringify(eng.latestMouthEval).slice(0, 300) : null,
          visemeLen: viseme ? viseme.innerHTML.length : 0,
          lesson: app && app.activeSpeechLesson ? app.activeSpeechLesson.id : null,
          lessonViseme: app && app.activeSpeechLesson ? app.activeSpeechLesson.visemeType : null,
          score: document.getElementById('speechLiveScoreVal') ? (document.getElementById('speechLiveScoreVal') as any).textContent : null
        };
      }).catch(() => null);
      const key = JSON.stringify(s);
      if (key !== lastKey) { lastKey = key; console.log('SPEECH_PROBE=' + key); }
      await page.waitForTimeout(1000);
    }
  });
});
