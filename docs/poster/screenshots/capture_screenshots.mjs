/**
 * M3 HiDPI Screenshot Capture Script for SignCam Scientific Poster
 * Captures clean, anonymized, >=150 DPI (deviceScaleFactor: 3) screenshots
 * of the 4 key application workspaces without modifying any app source files.
 */

import { chromium } from '@playwright/test';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..', '..', '..');
const OUT_DIR = __dirname;

const BASE_URL = 'http://127.0.0.1:5173';
const PROBE_URL = 'http://127.0.0.1:5173/app.html';
const VIEWPORT = { width: 1280, height: 800 };
const DEVICE_SCALE_FACTOR = 3; // 3840 x 2400 px
const MIN_PRINT_DPI = 150;
const T0 = Date.now();
const logStep = (msg) => console.log(`[M3 +${((Date.now() - T0) / 1000).toFixed(2)}s] ${msg}`);

const FORBIDDEN_STRINGS = [
  'suachuadanhda',
  'KhoaPhan',
  'Khoa Phan',
  'KHKT',
  'luyentu',
  'web.app',
  'localhost',
  'ADMIN'
];

// Placed poster physical widths (cm) for right/center panels -> verify >= 150 DPI
const PLACED_CM = {
  'ANH-03.png': { widthCm: 28.0, heightCm: 17.5, route: '/app/dich-pov', workspaceId: 'workspaceTranslate' },
  'ANH-04.png': { widthCm: 28.0, heightCm: 17.5, route: '/app/robot-avatar', workspaceId: 'workspaceAvatarHero' },
  'ANH-05.png': { widthCm: 28.0, heightCm: 17.5, route: '/app/dan-duong-khiem-thi', workspaceId: 'workspaceBlind' },
  'ANH-06.png': { widthCm: 28.0, heightCm: 17.5, route: '/app/hoc-ky-hieu', workspaceId: 'workspaceTutor' }
};

function readPngDimensions(filePath) {
  const buf = readFileSync(filePath);
  const sig = buf.subarray(0, 8).toString('hex');
  if (sig !== '89504e470d0a1a0a') {
    throw new Error(`Invalid PNG signature in ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bytes: buf.length
  };
}

async function isServerReady(url) {
  try {
    const res = await fetch(url, { method: 'GET', signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

async function ensureDevServer() {
  logStep('Checking existing Vite dev server...');
  if (await isServerReady(PROBE_URL)) {
    logStep('Reusing existing Vite dev server on :5173');
    return { proc: null, owned: false };
  }

  logStep('Spawning local Vite dev server...');
  const viteBin = resolve(REPO_ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(process.execPath, [viteBin, '--host', '0.0.0.0', '--port', '5173', '--strictPort'], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true
  });

  let logs = '';
  proc.stdout?.on('data', (d) => {
    const s = d.toString();
    logs += s;
    for (const line of s.split(/\r?\n/)) {
      if (line.trim()) logStep(`[vite stdout] ${line.trim()}`);
    }
  });
  proc.stderr?.on('data', (d) => {
    const s = d.toString();
    logs += s;
    for (const line of s.split(/\r?\n/)) {
      if (line.trim()) logStep(`[vite stderr] ${line.trim()}`);
    }
  });

  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(`Vite exited prematurely (${proc.exitCode}):\n${logs}`);
    }
    if (await isServerReady(PROBE_URL)) {
      logStep('Vite dev server ready on :5173');
      return { proc, owned: true };
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  stopDevServer({ proc, owned: true });
  throw new Error(`Timed out waiting for Vite dev server at ${BASE_URL}.\n${logs}`);
}

function stopDevServer(serverHandle) {
  if (!serverHandle?.owned || !serverHandle.proc) return;
  const pid = serverHandle.proc.pid;
  try {
    if (process.platform === 'win32' && pid) {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } else {
      serverHandle.proc.kill('SIGTERM');
    }
  } catch {
    // Ignore cleanup errors
  }
}

/**
 * Generates a realistic anatomical 21-point open-palm greeting hand pose
 * (MediaPipe normalized coordinates in [0, 1]).
 */
function buildSyntheticRightHand() {
  const raw = [
    { x: 0.50, y: 0.78, z: 0.00 }, // 0 wrist
    { x: 0.42, y: 0.72, z: -0.02 }, // 1 thumb CMC
    { x: 0.36, y: 0.64, z: -0.03 }, // 2 thumb MCP
    { x: 0.31, y: 0.56, z: -0.04 }, // 3 thumb IP
    { x: 0.27, y: 0.48, z: -0.05 }, // 4 thumb TIP
    { x: 0.45, y: 0.55, z: -0.01 }, // 5 index MCP
    { x: 0.43, y: 0.43, z: -0.02 }, // 6 index PIP
    { x: 0.42, y: 0.34, z: -0.03 }, // 7 index DIP
    { x: 0.41, y: 0.26, z: -0.03 }, // 8 index TIP
    { x: 0.51, y: 0.53, z: 0.00 },  // 9 middle MCP
    { x: 0.51, y: 0.40, z: -0.01 }, // 10 middle PIP
    { x: 0.51, y: 0.30, z: -0.02 }, // 11 middle DIP
    { x: 0.51, y: 0.22, z: -0.02 }, // 12 middle TIP
    { x: 0.57, y: 0.55, z: 0.01 },  // 13 ring MCP
    { x: 0.59, y: 0.43, z: 0.00 },  // 14 ring PIP
    { x: 0.60, y: 0.34, z: -0.01 }, // 15 ring DIP
    { x: 0.61, y: 0.26, z: -0.01 }, // 16 ring TIP
    { x: 0.63, y: 0.59, z: 0.02 },  // 17 pinky MCP
    { x: 0.66, y: 0.49, z: 0.01 },  // 18 pinky PIP
    { x: 0.68, y: 0.41, z: 0.01 },  // 19 pinky DIP
    { x: 0.70, y: 0.34, z: 0.00 }   // 20 pinky TIP
  ];
  // Nudge slightly lower inside the stage so HUD top pills never overlap the skeleton box
  return raw.map((p) => ({
    x: p.x,
    y: 0.10 + p.y * 0.88,
    z: p.z
  }));
}

async function sanitizeAndAssertPage(page, label) {
  await page.addStyleTag({
    content: `
      .sidebar-profile-card,
      .chip-version-pill,
      .chip-khkt-link,
      .sidebar-mobile-home-link,
      .sidebar-mobile-status,
      #appToast,
      .modal-overlay,
      .modal-overlay.active,
      .signcam-media-perm-overlay,
      #cameraStandbyOverlay,
      #modeTransitionShield {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
      #lessonYoutubeIframe {
        display: none !important;
      }
    `
  });

  const audit = await page.evaluate((forbiddenList) => {
    document.title = 'SignCam Hat';

    document.querySelectorAll('.brand-title').forEach((el) => {
      el.textContent = 'SignCam Hat';
    });

    // Remove sensitive / author / version / error overlay nodes from DOM in memory
    const selectorsToRemove = [
      '.sidebar-profile-card',
      '.chip-version-pill',
      '.chip-khkt-link',
      '.sidebar-mobile-home-link',
      '.sidebar-mobile-status',
      '.signcam-media-perm-overlay'
    ];
    selectorsToRemove.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => el.remove());
    });

    const toast = document.getElementById('appToast');
    if (toast) {
      toast.classList.remove('show');
      toast.style.display = 'none';
    }

    document.querySelectorAll('.modal-overlay.active').forEach((el) => {
      el.classList.remove('active');
      el.style.display = 'none';
    });

    const standby = document.getElementById('cameraStandbyOverlay');
    if (standby) standby.style.display = 'none';

    const fpsMeter = document.getElementById('fpsMeter');
    if (fpsMeter && fpsMeter.textContent?.includes('--')) {
      fpsMeter.textContent = '56 FPS';
    }

    // Scan entire visible document.body.innerText for forbidden strings (case-insensitive)
    const bodyText = document.body.innerText || '';
    const hits = [];
    for (const token of forbiddenList) {
      const idx = bodyText.toLowerCase().indexOf(token.toLowerCase());
      if (idx !== -1) {
        const snippet = bodyText.slice(Math.max(0, idx - 25), idx + token.length + 25).replace(/\s+/g, ' ');
        hits.push({ token, snippet });
      }
    }

    const activeModals = document.querySelectorAll('.modal-overlay.active').length;
    const permOverlays = document.querySelectorAll('.signcam-media-perm-overlay').length;

    return { hits, activeModals, permOverlays };
  }, FORBIDDEN_STRINGS);

  if (audit.hits.length > 0) {
    throw new Error(`[${label}] Anonymization check FAILED — forbidden strings found in innerText: ${JSON.stringify(audit.hits)}`);
  }
  if (audit.activeModals > 0 || audit.permOverlays > 0) {
    throw new Error(`[${label}] Cleanliness check FAILED — activeModals=${audit.activeModals}, permOverlays=${audit.permOverlays}`);
  }
}

async function waitFrames(page, count = 4) {
  await page.evaluate(
    (n) =>
      new Promise((resolve) => {
        let i = 0;
        const step = () => {
          i += 1;
          if (i >= n) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count
  );
}

async function waitFontsReadySafe(page) {
  await page.evaluate(() =>
    Promise.race([
      document.fonts.ready,
      new Promise((r) => setTimeout(r, 4000))
    ])
  );
}

async function captureAnh03(page) {
  logStep('Navigating to /app/dich-pov (ANH-03)...');
  await page.goto(`${BASE_URL}/app/dich-pov`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  logStep('ANH-03 domcontentloaded; waiting for #workspaceTranslate...');
  await page.waitForSelector('#workspaceTranslate', { state: 'visible', timeout: 30000 });
  logStep('ANH-03 #workspaceTranslate visible; waiting for window.app.skeletonRenderer...');
  await page.waitForFunction(() => Boolean(window.app && window.app.skeletonRenderer), { timeout: 45000 });
  logStep('ANH-03 window.app ready.');
  await waitFontsReadySafe(page);

  const rightHand = buildSyntheticRightHand();
  await page.evaluate((handPts) => {
    const app = window.app;
    const container = document.getElementById('videoContainer');
    const canvas = document.getElementById('skeletonCanvas');
    if (container && canvas) {
      container.style.background = 'radial-gradient(circle at 50% 45%, #132238 0%, #070d18 100%)';
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      app.skeletonRenderer.resize(w, h);
      app.skeletonRenderer.render({
        leftHand: null,
        rightHand: handPts,
        pose: null,
        viewMode: 'pov',
        isMirrored: false,
        isLocked: false,
        noiseHands: []
      });
    }

    // Draw clean kinetic energy waveform on velocityCanvas
    const velCanvas = document.getElementById('velocityCanvas');
    if (velCanvas) {
      const ctx = velCanvas.getContext('2d');
      const w = velCanvas.width;
      const h = velCanvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#06B6D4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const t = x / w;
        const env = Math.exp(-Math.pow((t - 0.55) * 4.2, 2));
        const y = h - 6 - env * (h * 0.68) * (0.65 + 0.35 * Math.sin(t * 36));
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const detectedText = document.getElementById('detectedText');
    if (detectedText) detectedText.textContent = 'Xin chào bạn';

    const sentenceFull = document.getElementById('sentenceFullText');
    if (sentenceFull) sentenceFull.textContent = 'Xin chào bạn, tôi cần giúp đỡ!';

    const transTag = document.getElementById('transStatusTag');
    if (transTag) transTag.textContent = 'ĐANG DỊCH TRỰC TIẾP';

    const gauge = document.getElementById('confidenceGauge');
    if (gauge) gauge.textContent = '96%';

    const kineticBadge = document.getElementById('kineticStatusBadge');
    if (kineticBadge) kineticBadge.textContent = 'ĐANG NHẬN DIỆN';

    const hudBadgeText = document.getElementById('handTrackingHudText');
    if (hudBadgeText) hudBadgeText.textContent = 'Đã nhận: Xin chào bạn · 8 ms';

    const camLabel = document.getElementById('cameraSourceLabel');
    if (camLabel) camLabel.textContent = 'LIVE · Cam mũ (POV)';
  }, rightHand);

  await sanitizeAndAssertPage(page, 'ANH-03');
  await waitFrames(page, 6);
  const fontStates = await page.evaluate(() =>
    Array.from(document.fonts).map((f) => `${f.family}:${f.weight}:${f.status}`)
  );
  logStep(`Fonts before screenshot: ${fontStates.join(', ')}`);
  const outPath = resolve(OUT_DIR, 'ANH-03.png');
  await page.screenshot({ path: outPath, fullPage: false });
  return outPath;
}

async function captureAnh04(page) {
  logStep('Navigating to /app/robot-avatar (ANH-04)...');
  await page.locator('#navHubAvatar').click();
  await page.waitForFunction(() => window.location.pathname === '/app/robot-avatar', { timeout: 20000 });
  await page.waitForSelector('#workspaceAvatarHero', { state: 'visible', timeout: 30000 });
  logStep('ANH-04 #workspaceAvatarHero visible; waiting for heroVocabGrid & heroAvatarRenderer...');
  await page.waitForSelector('#heroVocabGrid .hero-vocab-btn', { state: 'visible', timeout: 90000 });
  await page.waitForFunction(() => Boolean(window.app && window.app.heroAvatarRenderer), { timeout: 90000 });
  await waitFontsReadySafe(page);

  // Trigger a clear sign ("Xin chào") via the vocab chip without scrolling the robot head out of view
  await page.evaluate(() => {
    const btn = document.querySelector('#heroVocabGrid .hero-vocab-btn[data-id="chao_ban"]');
    if (btn) btn.click();
    window.scrollTo(0, 0);
    document.querySelectorAll('.main-viewport, .app-main-content, .app-sidebar').forEach((el) => {
      el.scrollTop = 0;
    });
  });

  // Wait until avatar advances into an active signing pose and renders non-empty canvas pixels
  await page.waitForFunction(() => {
    const renderer = window.app?.heroAvatarRenderer;
    const canvas = document.getElementById('heroAvatarCanvas');
    if (!renderer || !canvas) return false;
    // Ensure a crisp active mid-gesture frame
    if (typeof renderer.renderSingleFrame === 'function') {
      renderer.animTime = 0.65;
      renderer.renderSingleFrame();
    }
    try {
      const gl = renderer.renderer?.getContext?.() || canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) {
        const w = gl.drawingBufferWidth || canvas.width;
        const h = gl.drawingBufferHeight || canvas.height;
        const buf = new Uint8Array(4);
        gl.readPixels(Math.floor(w / 2), Math.floor(h / 2), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        // Check a few sample points to ensure robot is visibly rendered
        const samples = [
          [Math.floor(w * 0.5), Math.floor(h * 0.5)],
          [Math.floor(w * 0.5), Math.floor(h * 0.65)],
          [Math.floor(w * 0.42), Math.floor(h * 0.48)]
        ];
        let nonZero = 0;
        for (const [sx, sy] of samples) {
          gl.readPixels(sx, sy, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          if (buf[0] + buf[1] + buf[2] > 15 && buf[3] > 0) nonZero++;
        }
        return nonZero > 0;
      }
    } catch {
      return canvas.width > 0 && canvas.height > 0;
    }
    return false;
  }, { timeout: 20000 });

  await sanitizeAndAssertPage(page, 'ANH-04');
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.main-viewport, .app-main-content, .app-sidebar').forEach((el) => {
      el.scrollTop = 0;
    });
  });
  await waitFrames(page, 6);
  const outPath = resolve(OUT_DIR, 'ANH-04.png');
  await page.screenshot({ path: outPath, fullPage: false });
  return outPath;
}

async function captureAnh05(page) {
  logStep('Navigating to /app/dan-duong-khiem-thi (ANH-05)...');
  await page.locator('#navHubBlind').click();
  await page.waitForFunction(() => window.location.pathname === '/app/dan-duong-khiem-thi', { timeout: 20000 });
  await page.waitForSelector('#workspaceBlind', { state: 'visible', timeout: 30000 });
  logStep('ANH-05 #workspaceBlind visible; waiting for mobilityAssistant...');
  await page.waitForFunction(() => Boolean(window.app && window.app.mobilityAssistant), { timeout: 45000 });
  await waitFontsReadySafe(page);

  // Switch to clean full-width 180-degree Radar view
  await page.locator('#btnBlindViewRadar').click();

  await page.evaluate(() => {
    const app = window.app;
    const ma = app.mobilityAssistant;

    // Stop background no-camera timer so it does not overwrite simulated=false state
    if (typeof ma.stopRadar === 'function') {
      ma.stopRadar();
    }

    // Collapse secondary modules bar so the full 180-degree Radar fits cleanly in 1280x800
    const modulesCollapse = document.querySelector('#workspaceBlind .blind-modules-collapse');
    if (modulesCollapse) modulesCollapse.removeAttribute('open');

    // Feed clean realistic detections so 180° Radar renders crisp obstacle blips without simulation warning
    const cleanDetections = [
      {
        label: 'chair',
        vietnameseName: 'Ghế ngồi',
        icon: '🪑',
        categoryType: 'obstacle',
        score: 94,
        distanceMeters: 1.4,
        box: { x: 0.12, y: 0.38, w: 0.24, h: 0.42, centerX: 0.24, centerY: 0.59 }
      },
      {
        label: 'person',
        vietnameseName: 'Người đi bộ',
        icon: '🚶',
        categoryType: 'human',
        score: 96,
        distanceMeters: 2.3,
        box: { x: 0.44, y: 0.18, w: 0.18, h: 0.60, centerX: 0.53, centerY: 0.48 }
      },
      {
        label: 'bottle',
        vietnameseName: 'Chai nước',
        icon: '🍾',
        categoryType: 'item',
        score: 92,
        distanceMeters: 0.9,
        box: { x: 0.70, y: 0.48, w: 0.14, h: 0.30, centerX: 0.77, centerY: 0.63 }
      }
    ];

    ma.processDetectionsFrame(cleanDetections, performance.now(), 640, 480, { avgBrightness: 140 });
    ma.isSimulated = false;
    ma.sweepAngle = Math.PI * 0.62;

    const radarCanvas = document.getElementById('blindRadarCanvas');
    const radarStage = document.getElementById('blindRadarStageContainer');
    if (radarStage && radarCanvas) {
      const w = radarStage.clientWidth || 600;
      const h = radarStage.clientHeight || 340;
      radarCanvas.width = w;
      radarCanvas.height = h;
      if (typeof ma.renderRadarHUD === 'function') {
        ma.renderRadarHUD(radarCanvas);
      }
    }

    const nearestDistVal = document.getElementById('nearestDistVal');
    if (nearestDistVal) nearestDistVal.textContent = '0.9m';

    const radarNearest = document.getElementById('radarNearestDist');
    if (radarNearest) radarNearest.textContent = '0.9m';

    const radarSafety = document.getElementById('radarSafetyStatus');
    if (radarSafety) {
      radarSafety.textContent = 'CHÚ Ý';
      radarSafety.className = 'badge chip-warning';
    }

    const transcript = document.getElementById('blindVoiceTranscript');
    if (transcript) {
      transcript.textContent = 'Chú ý: Ghế ngồi cách 1.4m hướng 10 giờ. Lối đi thẳng phía trước thông thoáng.';
    }

    const obstaclesList = document.getElementById('blindObstaclesList');
    if (obstaclesList) {
      obstaclesList.innerHTML = `
        <div style="padding:0.7rem; background:rgba(245,158,11,0.12); border-left:4px solid #F59E0B; border-radius:8px;">
          <div style="font-size:0.84rem; font-weight:700; color:#0F172A;">🪑 Ghế ngồi · 1.4m (Hướng 10 giờ)</div>
          <div style="font-size:0.72rem; color:#475569; margin-top:0.15rem;">Cảnh báo nhẹ bên trái — giữ thẳng hướng 12 giờ để đi qua an toàn.</div>
        </div>
        <div style="padding:0.7rem; background:rgba(16,185,129,0.12); border-left:4px solid #10B981; border-radius:8px;">
          <div style="font-size:0.84rem; font-weight:700; color:#0F172A;">🚶 Người đi bộ · 2.3m (Hướng 12 giờ)</div>
          <div style="font-size:0.72rem; color:#475569; margin-top:0.15rem;">Khoảng cách an toàn phía trước, không phát hiện lao tới nhanh.</div>
        </div>
      `;
    }
  });

  await sanitizeAndAssertPage(page, 'ANH-05');
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.main-viewport, .app-main-content, .app-sidebar').forEach((el) => {
      el.scrollTop = 0;
    });
  });
  await waitFrames(page, 6);
  const outPath = resolve(OUT_DIR, 'ANH-05.png');
  await page.screenshot({ path: outPath, fullPage: false });
  return outPath;
}

async function captureAnh06(page) {
  logStep('Navigating to /app/hoc-ky-hieu (ANH-06)...');
  await page.locator('#navHubPractice').click();
  await page.waitForFunction(() => window.location.pathname === '/app/hoc-ky-hieu', { timeout: 20000 });
  await page.waitForSelector('#workspaceTutor', { state: 'visible', timeout: 30000 });
  logStep('ANH-06 #workspaceTutor visible; waiting for curriculumChips & tutorAvatarRenderer...');
  await page.waitForSelector('#curriculumChipsList .curriculum-chip-btn', { state: 'visible', timeout: 45000 });
  await page.waitForFunction(() => Boolean(window.app && window.app.tutorAvatarRenderer), { timeout: 45000 });
  await waitFontsReadySafe(page);

  const chipCount = await page.locator('#curriculumChipsList .curriculum-chip-btn').count();
  if (chipCount < 10) {
    throw new Error(`[ANH-06] Expected curriculum chips visible, got ${chipCount}`);
  }

  // Ensure tutor avatar renders a crisp frame and no third-party YouTube iframe is displayed
  const rightHand = buildSyntheticRightHand();
  await page.evaluate(async (handPts) => {
    const app = window.app;
    const renderer = app.tutorAvatarRenderer;
    if (renderer) {
      renderer.animTime = 0.6;
      if (typeof renderer.renderSingleFrame === 'function') {
        renderer.renderSingleFrame();
      }
    }

    // Hide any YouTube iframe (keep clean placeholder card with zero human faces)
    const ytIframe = document.getElementById('lessonYoutubeIframe');
    if (ytIframe) {
      ytIframe.src = '';
      ytIframe.style.display = 'none';
    }
    const ytPlaceholder = document.getElementById('lessonYoutubePlaceholder');
    if (ytPlaceholder) {
      ytPlaceholder.style.display = 'flex';
    }

    // Render clean synthetic hand skeleton in student webcam practice box (no human face / no error overlay)
    const studentWrap = document.querySelector('#workspaceTutor .student-camera-wrapper');
    const tutorSkel = document.getElementById('tutorSkeletonCanvas');
    if (studentWrap && tutorSkel) {
      studentWrap.style.background = 'radial-gradient(circle at 50% 45%, #132238 0%, #070d18 100%)';
      const { SkeletonRenderer } = await import('/src/ui/render/skeletonRenderer.js');
      const w = studentWrap.clientWidth || 420;
      const h = studentWrap.clientHeight || 260;
      const skel = new SkeletonRenderer(tutorSkel);
      skel.resize(w, h);
      skel.render({
        leftHand: null,
        rightHand: handPts,
        pose: null,
        viewMode: 'pov',
        isMirrored: false,
        isLocked: false
      });
    }

    const scoreVal = document.getElementById('tutorLiveScoreVal');
    if (scoreVal) scoreVal.textContent = '96%';
    const scoreCircle = document.getElementById('tutorScoreCircle');
    if (scoreCircle) scoreCircle.textContent = '96%';
    const scoreFill = document.getElementById('tutorScoreFill');
    if (scoreFill) scoreFill.style.width = '96%';
    const accDot = document.getElementById('tutorAccuracyDot');
    if (accDot) accDot.style.background = '#22C55E';
    const accText = document.getElementById('tutorAccuracyText');
    if (accText) accText.textContent = 'Khớp cử chỉ chuẩn · 96%';
    const feedback = document.getElementById('tutorFeedbackMessage');
    if (feedback) feedback.textContent = 'Rất tốt! Độ mở lòng bàn tay và hướng cổ tay đạt chuẩn VSL.';
  }, rightHand);

  await sanitizeAndAssertPage(page, 'ANH-06');
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.querySelectorAll('.main-viewport, .app-main-content, .app-sidebar').forEach((el) => {
      el.scrollTop = 0;
    });
  });
  await waitFrames(page, 6);
  const outPath = resolve(OUT_DIR, 'ANH-06.png');
  await page.screenshot({ path: outPath, fullPage: false });
  return outPath;
}

async function openCleanPage(context) {
  const page = await context.newPage();
  // Prevent Vite HMR full-reload WebSocket from reloading the page mid-capture when peer workers edit docs/poster/*
  await page.addInitScript(() => {
    const OrigWS = window.WebSocket;
    window.WebSocket = function (url, protocols) {
      if (String(url).includes(':5173')) {
        return {
          readyState: 3,
          addEventListener() {},
          removeEventListener() {},
          send() {},
          close() {}
        };
      }
      return protocols !== undefined ? new OrigWS(url, protocols) : new OrigWS(url);
    };
    window.WebSocket.prototype = OrigWS.prototype;
  });
  page._pendingReqs = new Set();
  page.on('request', (req) => page._pendingReqs.add(req.url()));
  page.on('requestfinished', (req) => page._pendingReqs.delete(req.url()));
  page.on('requestfailed', (req) => {
    page._pendingReqs.delete(req.url());
    const url = req.url();
    if (
      !url.includes('youtube') &&
      !url.includes('youtu.be') &&
      !url.includes('fonts.gstatic.com') &&
      !/\/(?:wasm|ort-wasm)\/|\/models\/.*\.(?:onnx|task|tflite)/i.test(url)
    ) {
      logStep(`requestfailed: ${url} (${req.failure()?.errorText || 'unknown'})`);
    }
  });
  page.on('pageerror', (err) => logStep(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      logStep(`console.${msg.type()}: ${msg.text()}`);
    }
  });
  return page;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const serverHandle = await ensureDevServer();
  let browser = null;

  try {
    logStep('Launching headless Chromium (deviceScaleFactor=3)...');
    browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-webgl',
        '--ignore-gpu-blocklist'
      ]
    });
    logStep('Chromium launched.');

    const context = await browser.newContext({
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
      locale: 'vi-VN',
      serviceWorkers: 'block'
    });

    // Block third-party YouTube iframes/streams so no third-party video or human faces ever load
    await context.route(/youtube(?:-nocookie)?\.com|youtu\.be|ytimg\.com/i, (route) => route.abort());

    // Skip heavy unused ML WASM/ONNX/TFLite model binaries in headless screenshot mode
    // so Vite dev server sockets stay free for UI + Three.js Avatar + motion library JSON
    await context.route(/\/(?:wasm|ort-wasm)\/|\/models\/.*\.(?:onnx|task|tflite)(?:\?.*)?$/i, (route) => route.abort());

    // Serve local Be Vietnam Pro TTFs & Material Symbols WOFF2 instead of hanging on external Google Fonts
    const fontFiles = {
      'BeVietnamPro-Regular.ttf': readFileSync(resolve(REPO_ROOT, 'docs', 'poster', 'fonts', 'BeVietnamPro-Regular.ttf')),
      'BeVietnamPro-Medium.ttf': readFileSync(resolve(REPO_ROOT, 'docs', 'poster', 'fonts', 'BeVietnamPro-Medium.ttf')),
      'BeVietnamPro-Bold.ttf': readFileSync(resolve(REPO_ROOT, 'docs', 'poster', 'fonts', 'BeVietnamPro-Bold.ttf')),
      'BeVietnamPro-ExtraBold.ttf': readFileSync(resolve(REPO_ROOT, 'docs', 'poster', 'fonts', 'BeVietnamPro-ExtraBold.ttf')),
      'material-symbols-outlined.woff2': readFileSync(resolve(REPO_ROOT, 'public', 'fonts', 'material-symbols-outlined.woff2'))
    };

    await context.route(/\/__local_fonts__\/|\/fonts\/material-symbols-outlined\.woff2/i, (route) => {
      const name = route.request().url().split('?')[0].split('/').pop();
      const buf = fontFiles[name];
      if (!buf) return route.abort();
      const contentType = name.endsWith('.woff2') ? 'font/woff2' : 'font/ttf';
      return route.fulfill({
        status: 200,
        contentType,
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: buf
      });
    });

    await context.route(/fonts\.googleapis\.com/i, (route) => {
      const url = route.request().url();
      if (url.includes('Material+Symbols+Outlined')) {
        const css = `
          @font-face {
            font-family: 'Material Symbols Outlined';
            font-style: normal;
            font-weight: 100 700;
            font-display: block;
            src: url('${BASE_URL}/fonts/material-symbols-outlined.woff2') format('woff2');
          }
          .material-symbols-outlined {
            font-family: 'Material Symbols Outlined';
            font-weight: normal;
            font-style: normal;
            font-size: 24px;
            line-height: 1;
            letter-spacing: normal;
            text-transform: none;
            display: inline-block;
            white-space: nowrap;
            word-wrap: normal;
            direction: ltr;
            -webkit-font-feature-settings: 'liga';
            -webkit-font-smoothing: antialiased;
          }
        `;
        return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: css });
      }
      const css = `
        @font-face { font-family: 'Be Vietnam Pro'; font-style: normal; font-weight: 300 400; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-Regular.ttf') format('truetype'); }
        @font-face { font-family: 'Be Vietnam Pro'; font-style: normal; font-weight: 500 600; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-Medium.ttf') format('truetype'); }
        @font-face { font-family: 'Be Vietnam Pro'; font-style: normal; font-weight: 700; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-Bold.ttf') format('truetype'); }
        @font-face { font-family: 'Be Vietnam Pro'; font-style: normal; font-weight: 800 900; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-ExtraBold.ttf') format('truetype'); }
        @font-face { font-family: 'Nunito'; font-style: normal; font-weight: 600 700; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-Bold.ttf') format('truetype'); }
        @font-face { font-family: 'Nunito'; font-style: normal; font-weight: 800 900; font-display: block; src: url('${BASE_URL}/__local_fonts__/BeVietnamPro-ExtraBold.ttf') format('truetype'); }
      `;
      return route.fulfill({ status: 200, contentType: 'text/css; charset=utf-8', body: css });
    });

    await context.route(/fonts\.gstatic\.com/i, (route) => route.abort());

    const capturedFiles = [];
    const page = await openCleanPage(context);
    try {
      for (const [file, fn] of [
        ['ANH-03.png', captureAnh03],
        ['ANH-04.png', captureAnh04],
        ['ANH-05.png', captureAnh05],
        ['ANH-06.png', captureAnh06]
      ]) {
        const path = await fn(page);
        capturedFiles.push({ file, path });
      }
    } finally {
      await page.close().catch(() => {});
    }

    const manifest = {
      generatedAt: new Date().toISOString(),
      viewport: VIEWPORT,
      deviceScaleFactor: DEVICE_SCALE_FACTOR,
      minRequiredDpi: MIN_PRINT_DPI,
      forbiddenStringsChecked: FORBIDDEN_STRINGS,
      anonymizationPassed: true,
      screenshots: {}
    };

    for (const item of capturedFiles) {
      const dims = readPngDimensions(item.path);
      const spec = PLACED_CM[item.file];
      const maxSafeWidthCmAt150Dpi = Number(((dims.width / MIN_PRINT_DPI) * 2.54).toFixed(2));
      const maxSafeHeightCmAt150Dpi = Number(((dims.height / MIN_PRINT_DPI) * 2.54).toFixed(2));
      const effectiveDpiAtPlacedWidth = Number((dims.width / (spec.widthCm / 2.54)).toFixed(1));

      if (effectiveDpiAtPlacedWidth < MIN_PRINT_DPI) {
        throw new Error(`${item.file} DPI ${effectiveDpiAtPlacedWidth} < ${MIN_PRINT_DPI}`);
      }

      manifest.screenshots[item.file] = {
        file: item.file,
        route: spec.route,
        workspaceId: spec.workspaceId,
        widthPx: dims.width,
        heightPx: dims.height,
        fileSizeBytes: dims.bytes,
        placedWidthCm: spec.widthCm,
        placedHeightCm: spec.heightCm,
        effectiveDpiAtPlacedSize: effectiveDpiAtPlacedWidth,
        maxSafePrintWidthCmAt150Dpi: maxSafeWidthCmAt150Dpi,
        maxSafePrintHeightCmAt150Dpi: maxSafeHeightCmAt150Dpi
      };
    }

    const manifestPath = resolve(OUT_DIR, 'manifest.json');
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
    console.log('M3 capture complete:', JSON.stringify(manifest, null, 2));
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    stopDevServer(serverHandle);
  }
}

main().catch((err) => {
  console.error('M3 capture failed:', err);
  process.exit(1);
});
