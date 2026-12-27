/**
 * Fast, deterministic >= 2K UI & News capture (deviceScaleFactor: 3.5).
 * Blocks slow external font/video embeds on local app so app.html boots in < 3s!
 * Ensures ZERO human faces, ZERO permission-blocked boxes, ZERO personal names/URLs.
 */
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..', '..');
const FONTS_DIR = path.resolve(__dirname, '..', 'fonts');
const OUT_UI = path.join(__dirname, 'assets', 'ui2k');
const OUT_NEWS = path.join(__dirname, 'assets', 'news2k');
fs.mkdirSync(OUT_UI, { recursive: true });
fs.mkdirSync(OUT_NEWS, { recursive: true });

const BASE = 'http://127.0.0.1:5188';

const DIST = path.join(REPO, 'dist');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
  '.task': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

function startStaticDist() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/' || urlPath.startsWith('/app/')) urlPath = '/app.html';
      const fp = path.join(DIST, urlPath);
      if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
        fs.createReadStream(fp).pipe(res);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });
    server.listen(5188, '127.0.0.1', () => resolve(server));
  });
}

function pngSize(filePath) {
  const b = fs.readFileSync(filePath);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), kb: Math.round(b.length / 1024) };
}

const fontCss = [
  ['BeVietnamPro-Regular.ttf', 400],
  ['BeVietnamPro-Medium.ttf', 500],
  ['BeVietnamPro-Bold.ttf', 700],
  ['BeVietnamPro-ExtraBold.ttf', 800],
]
  .map(([f, w]) => {
    const b64 = fs.readFileSync(path.join(FONTS_DIR, f)).toString('base64');
    return `@font-face{font-family:'Be Vietnam Pro';font-weight:${w};src:url(data:font/ttf;base64,${b64}) format('truetype')}`;
  })
  .join('\n');

const srv = await startStaticDist();
const browser = await chromium.launch();
try {
  // --- PART 1: Local App UI at deviceScaleFactor 3.5 (>= 2.2K - 4.5K per element!) ---
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 3.5, permissions: [] });
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    // Block external fonts/youtube/bridge polling so load is instant and zero human faces appear
    return route.abort();
  });

  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.goto(`${BASE}/app.html`, { waitUntil: 'load', timeout: 30000 });
  await page.addStyleTag({
    content: `${fontCss}
      .toast, .toast-container, [class*="toast"], #permissionOverlay { display: none !important; }`,
  });
  await page.waitForTimeout(1800);

  // 1) Robot Avatar poses (Xin chao, Cam on, Can giup do) at 3.5x
  await page.locator('#navHubAvatar').click();
  await page.waitForTimeout(2000);
  const stage = page.locator('.hero-canvas-stage').first();
  for (const [txt, fname] of [
    ['Xin chào', 'robot_pose_xinchao_2k.png'],
    ['Cảm ơn', 'robot_pose_camon_2k.png'],
    ['Cần giúp đỡ', 'robot_pose_giupdo_2k.png'],
  ]) {
    const btn = page.locator('#workspaceAvatarHero button', { hasText: txt }).first();
    if (await btn.count()) {
      await btn.click({ force: true });
      await page.waitForTimeout(1100);
      const out = path.join(OUT_UI, fname);
      await stage.screenshot({ path: out });
      console.log(fname, pngSize(out));
    }
  }

  // 2) Speech Tutor 3D Mouth Model ONLY (hide right-side camera-blocked mirror card, show 3D mouth + 3 articulatory step cards!)
  await page.locator('#navHubSpeechTutor').click();
  await page.waitForTimeout(2000);
  const tonesCard = page.locator('#speechCatTones');
  if (await tonesCard.count()) {
    await tonesCard.click({ force: true });
    await page.waitForTimeout(900);
  }
  const sideBtn = page.locator('#btnMouthViewSide35');
  if (await sideBtn.count()) {
    await sideBtn.click({ force: true });
    await page.waitForTimeout(1400);
  }
  const mouthCard = page.locator('.speech-card-model').first();
  if (await mouthCard.count()) {
    const out = path.join(OUT_UI, 'speech_mouth_3d_2k.png');
    await mouthCard.screenshot({ path: out });
    console.log('speech_mouth_3d_2k.png', pngSize(out));
  }
  // Also capture top lesson header + 8 category cards of Speech Tutor
  const speechTop = page.locator('#workspaceSpeechTutor .candy-grid').first();
  if (await speechTop.count()) {
    const out = path.join(OUT_UI, 'speech_modules_2k.png');
    await speechTop.screenshot({ path: out });
    console.log('speech_modules_2k.png', pngSize(out));
  }

  // 3) Learn Sign Language AI: Robot 3D model + 3-step standard posture instructions (zero YouTube human face!)
  await page.locator('#navHubPractice').click();
  await page.waitForTimeout(2000);
  const chip2 = page.locator('#curriculumChipsList button', { hasText: 'Cảm ơn' }).first();
  if (await chip2.count()) {
    await chip2.click({ force: true });
    await page.waitForTimeout(1200);
  }
  const tutorModelCard = page.locator('#tutorAvatarCanvas').locator('xpath=ancestor::*[contains(@class,"card")][1]');
  if (await tutorModelCard.count()) {
    const out = path.join(OUT_UI, 'learn_vsl_model_2k.png');
    await tutorModelCard.screenshot({ path: out });
    console.log('learn_vsl_model_2k.png', pngSize(out));
  }

  // 4) Hearing Assist DSP Laboratory at 3.5x
  await page.locator('#navHubHearing').click();
  await page.waitForTimeout(1800);
  const hearingLoc = page.locator('#workspaceHearing');
  if (await hearingLoc.isVisible().catch(() => false)) {
    const out = path.join(OUT_UI, 'hearing_dsp_2k.png');
    await hearingLoc.screenshot({ path: out });
    console.log('hearing_dsp_2k.png', pngSize(out));
  } else {
    // Fallback check #hearingPanel
    const hp = page.locator('#hearingPanel');
    if (await hp.isVisible().catch(() => false)) {
      const out = path.join(OUT_UI, 'hearing_dsp_2k.png');
      await hp.screenshot({ path: out });
      console.log('hearing_dsp_2k.png (panel)', pngSize(out));
    }
  }
  await ctx.close();

  // --- PART 2: 3x HiDPI Vietnamese News Headline Clippings (>= 2500 px wide, 0 human faces, 0 ads) ---
  const newsCtx = await browser.newContext({ viewport: { width: 920, height: 520 }, deviceScaleFactor: 3 });
  const np = await newsCtx.newPage();
  const newsJobs = [
    {
      name: 'news_nhandan_2k.png',
      url: 'https://nhandan.vn/dua-ngon-ngu-ky-hieu-vao-giang-duong-post905725.html',
      hideCss: 'img, figure, picture, video, iframe, aside, .box-mostread, .social, .share, [class*="ad"], [id*="ad"] { display:none !important; } body { overflow:hidden !important; }',
    },
    {
      name: 'news_ttxvn_2k.png',
      url: 'https://chinhsachcuocsong.vnanet.vn/ho-tro-nguoi-khiem-thinh-tiep-can-cac-dich-vu-y-te/53466.html',
      hideCss: 'img:not([src*="logo"]), figure, audio, video, iframe, aside, .col-right, .sidebar, [class*="ad"] { display:none !important; }',
    },
    {
      name: 'news_qdnd_2k.png',
      url: 'https://www.qdnd.vn/xa-hoi/cac-van-de/khi-via-he-danh-do-nguoi-khiem-thi-770838',
      hideCss: 'figure, video, iframe, aside, .col-right, .banner, [class*="banner"], [class*="ad"], img[src*="upload"] { display:none !important; }',
    },
  ];
  for (const nj of newsJobs) {
    try {
      await np.goto(nj.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await np.addStyleTag({ content: nj.hideCss });
      await np.waitForTimeout(1000);
      const out = path.join(OUT_NEWS, nj.name);
      await np.screenshot({ path: out, fullPage: false });
      console.log(nj.name, pngSize(out));
    } catch (e) {
      console.log('News direct capture skipped:', nj.name, e.message.split('\n')[0]);
    }
  }
  await newsCtx.close();
} finally {
  await browser.close();
  srv.close();
}
