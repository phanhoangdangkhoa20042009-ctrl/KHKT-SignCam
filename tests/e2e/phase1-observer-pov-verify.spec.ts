import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ARTIFACT_DIR = 'C:/Users/ADMIN/.gemini/antigravity/brain/2578bf6d-0513-4af9-a363-de059b1d9920';
const BANH_MI_VIDEO = path.resolve(process.cwd(), 'data/raw/online_vsl/banh_mi/W00137N.mp4');

test.use({
  channel: 'chrome',
  viewport: { width: 1280, height: 800 }
});

async function setupMockCameraFromMp4(page: import('@playwright/test').Page, mp4Path: string) {
  const videoBytes = fs.readFileSync(mp4Path);

  await page.route('**/__test_video__/feed.mp4', async (route) => {
    const req = route.request();
    const rangeHeader = req.headers()['range'];
    if (rangeHeader) {
      const m = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      const start = m ? Number(m[1]) : 0;
      const end = m && m[2] ? Math.min(Number(m[2]), videoBytes.length - 1) : videoBytes.length - 1;
      const chunk = videoBytes.subarray(start, end + 1);
      await route.fulfill({
        status: 206,
        headers: {
          'Content-Type': 'video/mp4',
          'Content-Range': `bytes ${start}-${end}/${videoBytes.length}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': String(chunk.length)
        },
        body: chunk
      });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: {
        'Content-Type': 'video/mp4',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(videoBytes.length)
      },
      body: videoBytes
    });
  });

  await page.addInitScript(() => {
    const state = {
      videoEl: null as HTMLVideoElement | null,
      canvasEl: null as HTMLCanvasElement | null,
      stream: null as MediaStream | null,
      started: false,
      ended: false,
      rafId: 0
    };
    (window as any).__mockCamState = state;
    (window as any).__startMockVideoPlayback = async () => {
      if (!state.videoEl) return false;
      state.ended = false;
      state.started = true;
      state.videoEl.currentTime = 0;
      await state.videoEl.play();
      return true;
    };

    const ensureStream = async () => {
      if (state.stream) return state.stream;
      const video = document.createElement('video');
      video.src = '/__test_video__/feed.mp4';
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.style.display = 'none';
      document.documentElement.appendChild(video);

      await new Promise<void>((resolve, reject) => {
        if (video.readyState >= 2) { resolve(); return; }
        const onReady = () => { cleanup(); resolve(); };
        const onErr = () => { cleanup(); reject(new Error('Mock video failed to load')); };
        const cleanup = () => {
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('error', onErr);
        };
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('error', onErr);
      });

      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext('2d')!;
      // Draw initial frame (frame 0) continuously so captureStream stays active
      const drawLoop = () => {
        if (video.readyState >= 2) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
        state.rafId = requestAnimationFrame(drawLoop);
      };
      video.addEventListener('ended', () => {
        state.ended = true;
      });
      drawLoop();

      state.videoEl = video;
      state.canvasEl = canvas;
      state.stream = canvas.captureStream(30);
      return state.stream;
    };

    const fakeDevices = [
      {
        deviceId: 'mock-cam-1',
        groupId: 'mock-group',
        kind: 'videoinput',
        label: 'Mock SignCam Video Feed',
        toJSON() { return this; }
      }
    ];

    if (navigator.mediaDevices) {
      navigator.mediaDevices.enumerateDevices = async () => fakeDevices as MediaDeviceInfo[];
      navigator.mediaDevices.getUserMedia = async () => ensureStream();
    }
  });
}

test.describe('Phase 1 - Browser Observer & POV Verification', () => {
  test('Observer mode feeds banh_mi/W00137N.mp4 and predicts Bánh mì', async ({ page }) => {
    test.setTimeout(150000);
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    await setupMockCameraFromMp4(page, BANH_MI_VIDEO);

    await page.goto('/app.html', { waitUntil: 'domcontentloaded' });
    const observerBtn = page.locator('#navHubObserver');
    await expect(observerBtn).toBeVisible({ timeout: 45000 });
    await observerBtn.click();

    await page.waitForFunction(
      () => {
        const app = (window as any).app;
        return (
          app?.currentMode === 'observer' &&
          app?.handEngine?.isReady === true &&
          app?.poseEngine?.isReady === true &&
          app?.signNetInference?.isReady?.() === true
        );
      },
      { timeout: 90000 }
    );

    const permBtn = page.locator('.signcam-media-perm-btn-primary');
    if (await permBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await permBtn.click();
    }

    await page.waitForFunction(
      () => {
        const v = document.getElementById('cameraVideo') as HTMLVideoElement | null;
        return Boolean((window as any).app?.cameraMgr?.isStreaming && v && v.videoWidth > 0 && v.readyState >= 2);
      },
      { timeout: 30000 }
    );

    // Let a couple idle frames pass, then start MP4 playback
    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__startMockVideoPlayback());

    const observedTexts: string[] = [];
    let matchedBanhMi = false;
    for (let i = 0; i < 60; i++) {
      const snap = await page.evaluate(() => {
        const app = (window as any).app;
        const dialogueItems = Array.from(document.querySelectorAll('#dialogueList .dialogue-item, #dialogueList li, #dialogueList > div'))
          .map((el) => el.textContent?.trim() || '')
          .filter(Boolean);
        return {
          detectedText: document.getElementById('detectedText')?.textContent?.trim() || '',
          sentenceText: document.getElementById('sentenceFullText')?.textContent?.trim() || '',
          confidence: document.getElementById('confidenceGauge')?.textContent?.trim() || '',
          segState: app?.observerPipeline?.segmenter?.state ?? null,
          segBuffer: app?.observerPipeline?.segmenter?.buffer?.length ?? 0,
          mockEnded: Boolean((window as any).__mockCamState?.ended),
          mockTime: (window as any).__mockCamState?.videoEl?.currentTime ?? 0,
          dialogueItems
        };
      });
      if (snap.detectedText && !observedTexts.includes(snap.detectedText)) {
        observedTexts.push(snap.detectedText);
        console.log('OBSERVER_TEXT=' + JSON.stringify(snap));
      }
      if (/bánh mì|banh_mi/i.test(snap.detectedText) || snap.dialogueItems.some((d) => /bánh mì/i.test(d))) {
        matchedBanhMi = true;
        await page.waitForTimeout(300);
        break;
      }
      await page.waitForTimeout(400);
    }

    const screenshotPath = path.join(ARTIFACT_DIR, 'phase1-observer-banh-mi.png');
    await page.screenshot({ path: screenshotPath, fullPage: false });
    console.log(`OBSERVER_OBSERVED=${JSON.stringify(observedTexts)}`);
    console.log(`SCREENSHOT_PATH=${screenshotPath}`);

    expect(matchedBanhMi, `Expected "Bánh mì" in Observer mode, observed: ${JSON.stringify(observedTexts)}`).toBe(true);
  });

  test('POV webcam mode produces zero junk Letter W / Số 8 triggers', async ({ page }) => {
    test.setTimeout(150000);
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    await setupMockCameraFromMp4(page, BANH_MI_VIDEO);

    await page.goto('/app.html', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspaceTranslate')).toBeVisible({ timeout: 45000 });

    await page.waitForFunction(
      () => {
        const app = (window as any).app;
        return (
          app?.currentMode === 'pov-speak' &&
          app?.handEngine?.isReady === true &&
          app?.signNetInference?.isReady?.() === true
        );
      },
      { timeout: 90000 }
    );

    const permBtn = page.locator('.signcam-media-perm-btn-primary');
    if (await permBtn.isVisible({ timeout: 5000 }).catch(() => false)) {
      await permBtn.click();
    }

    await page.waitForFunction(
      () => {
        const v = document.getElementById('cameraVideo') as HTMLVideoElement | null;
        return Boolean((window as any).app?.cameraMgr?.isStreaming && v && v.videoWidth > 0 && v.readyState >= 2);
      },
      { timeout: 30000 }
    );

    await page.waitForTimeout(400);
    await page.evaluate(() => (window as any).__startMockVideoPlayback());

    const observedTexts: string[] = [];
    const junkHits: string[] = [];
    const junkRegex = /letter\s*w|chữ\s*w|số\s*8|\bso_8\b|\bletter_w\b|gương|\bguong\b/i;

    for (let i = 0; i < 40; i++) {
      const snap = await page.evaluate(() => {
        const dialogueItems = Array.from(document.querySelectorAll('#dialogueList .dialogue-item, #dialogueList li, #dialogueList > div'))
          .map((el) => el.textContent?.trim() || '')
          .filter(Boolean);
        return {
          detectedText: document.getElementById('detectedText')?.textContent?.trim() || '',
          sentenceText: document.getElementById('sentenceFullText')?.textContent?.trim() || '',
          dialogueItems
        };
      });
      if (snap.detectedText && !observedTexts.includes(snap.detectedText)) {
        observedTexts.push(snap.detectedText);
        console.log('POV_TEXT=' + JSON.stringify(snap));
      }
      if (junkRegex.test(snap.detectedText)) {
        junkHits.push(`detectedText:${snap.detectedText}`);
      }
      for (const item of snap.dialogueItems) {
        if (junkRegex.test(item)) {
          junkHits.push(`dialogue:${item}`);
        }
      }
      await page.waitForTimeout(400);
    }

    const screenshotPath = path.join(ARTIFACT_DIR, 'phase1-pov-no-junk.png');
    await page.screenshot({ path: screenshotPath, fullPage: false });
    console.log(`POV_OBSERVED=${JSON.stringify(observedTexts)}`);
    console.log(`POV_JUNK_HITS=${JSON.stringify(junkHits)}`);
    console.log(`SCREENSHOT_PATH=${screenshotPath}`);

    expect(junkHits, `Unexpected junk triggers in POV mode: ${JSON.stringify(junkHits)}`).toEqual([]);
  });
});
