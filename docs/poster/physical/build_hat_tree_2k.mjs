/**
 * Render 4200x1880 (4.2K Wide) Full-Width Enlarged SignCam Hat Diagram (v3)
 * Per user feedback:
 * - Full width across Center Panel (comparison table removed)
 * - Maximized font sizes for print readability from 2-3m
 * - ONLY state component names (+ concise spec chip) — ZERO mounting position descriptions!
 * - Also captures >= 3K authentic Object-Finder UI screenshots from dist/app.html for Cluster 2.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '..', '..', '..');
const DIST = path.join(REPO, 'dist');
const VENV_PY = path.join(REPO, '.venv', 'Scripts', 'python.exe');
const FONTS = path.resolve(__dirname, '..', 'fonts');
const PARTS = path.join(__dirname, 'assets', 'parts');
const FINAL_V2 = path.join(__dirname, 'assets', 'final_v2');
const ELEC_V2 = path.resolve(__dirname, '..', 'electronic', 'assets_v2');
const OUT_PNG = path.join(__dirname, 'assets', 'hat_tree_rpi4_2k.png');

fs.mkdirSync(FINAL_V2, { recursive: true });
fs.mkdirSync(ELEC_V2, { recursive: true });

const b64 = (p, mime = 'image/jpeg') => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
const fontFace = (f, w) =>
  `@font-face{font-family:'Be Vietnam Pro';font-weight:${w};src:url(${b64(path.join(FONTS, f), 'font/ttf')}) format('truetype')}`;

const P = {
  rpi: b64(path.join(PARTS, 'rpi4_real.jpg')),
  cam: b64(path.join(PARTS, 'camera_real.jpg')),
  tft: b64(path.join(PARTS, 'tft.jpg')),
  mic: b64(path.join(PARTS, 'mic.jpg')),
  amp: b64(path.join(PARTS, 'amp.jpg')),
};

function calloutCard({ x, y, num, accent, tint, line1, line2, chip, img }) {
  const thumb = img
    ? `<rect x="${x + 20}" y="${y + 18}" width="184" height="184" rx="22" fill="#FFFFFF" stroke="${accent}" stroke-width="3"/>
       <image href="${img}" x="${x + 28}" y="${y + 26}" width="168" height="168" preserveAspectRatio="xMidYMid meet"/>`
    : `<rect x="${x + 20}" y="${y + 18}" width="184" height="184" rx="22" fill="${tint}" stroke="${accent}" stroke-width="3"/>
       <g transform="translate(${x + 64}, ${y + 62}) scale(1.12)">
         <rect x="4" y="18" width="76" height="46" rx="11" fill="#FFFFFF" stroke="${accent}" stroke-width="5"/>
         <rect x="80" y="30" width="9" height="22" rx="3" fill="${accent}"/>
         <path d="M45 25 L32 43 H44 L40 58 L56 39 H44 Z" fill="${accent}"/>
         <path d="M16 3 C31 -8, 55 -8, 70 3" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linecap="round"/>
         <path d="M26 12 C36 5, 50 5, 60 12" fill="none" stroke="${accent}" stroke-width="4.5" stroke-linecap="round"/>
       </g>`;

  const tx = x + 224;
  const twoLines = Boolean(line2);
  return `
  <g>
    <rect x="${x}" y="${y}" width="664" height="220" rx="28" fill="#FFFFFF" stroke="${accent}" stroke-width="4"/>
    <rect x="${x}" y="${y}" width="14" height="220" rx="7" fill="${accent}"/>
    ${thumb}
    <circle cx="${x + 28}" cy="${y + 28}" r="28" fill="${accent}" stroke="#FFFFFF" stroke-width="4.5"/>
    <text x="${x + 28}" y="${y + 39}" text-anchor="middle" class="num">${num}</text>
    ${
      twoLines
        ? `<text x="${tx}" y="${y + 68}" class="ct" fill="${accent}">${line1}</text>
           <text x="${tx}" y="${y + 116}" class="ct" fill="${accent}">${line2}</text>
           <rect x="${tx}" y="${y + 138}" width="414" height="50" rx="25" fill="${tint}"/>
           <text x="${tx + 207}" y="${y + 172}" text-anchor="middle" class="csub" fill="${accent}">${chip}</text>`
        : `<text x="${tx}" y="${y + 92}" class="ct" fill="${accent}">${line1}</text>
           <rect x="${tx}" y="${y + 122}" width="414" height="54" rx="27" fill="${tint}"/>
           <text x="${tx + 207}" y="${y + 158}" text-anchor="middle" class="csub" fill="${accent}">${chip}</text>`
    }
  </g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2100 940" width="2100" height="940">
<defs>
  <style>
    ${fontFace('BeVietnamPro-Regular.ttf', 400)}
    ${fontFace('BeVietnamPro-Bold.ttf', 700)}
    ${fontFace('BeVietnamPro-ExtraBold.ttf', 800)}
    text { font-family: 'Be Vietnam Pro', sans-serif; }
    .num { font-size: 31px; font-weight: 800; fill: #FFFFFF; }
    .ct { font-size: 37px; font-weight: 800; }
    .csub { font-size: 25px; font-weight: 800; }
    .pill-t { font-size: 26px; font-weight: 800; fill: #FFFFFF; }
  </style>
  <pattern id="grid" width="36" height="36" patternUnits="userSpaceOnUse">
    <path d="M 36 0 L 0 0 0 36" fill="none" stroke="#E2E8F0" stroke-width="1.2"/>
  </pattern>
  <linearGradient id="capCrown" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#1E40AF"/>
    <stop offset="55%" stop-color="#1E3A8A"/>
    <stop offset="100%" stop-color="#0F2557"/>
  </linearGradient>
  <linearGradient id="capVisor" x1="0" y1="0" x2="1" y2="0.6">
    <stop offset="0%" stop-color="#0F2557"/>
    <stop offset="100%" stop-color="#1D4ED8"/>
  </linearGradient>
  <linearGradient id="fovBeam" x1="0.5" y1="0" x2="0.5" y2="1">
    <stop offset="0%" stop-color="#0EA5E9" stop-opacity="0.40"/>
    <stop offset="100%" stop-color="#0EA5E9" stop-opacity="0.05"/>
  </linearGradient>
</defs>

<rect width="2100" height="940" rx="30" fill="#F8FBFF"/>
<rect x="14" y="14" width="2072" height="912" rx="26" fill="url(#grid)" stroke="#BFDBFE" stroke-width="3"/>

<!-- ================= ENLARGED CENTER ARCHITECTURAL CAP (x=720..1380) ================= -->
<g id="smart-cap" transform="translate(150, -35) scale(1.0)">
  <circle cx="900" cy="485" r="285" fill="#EFF6FF" stroke="#93C5FD" stroke-width="3" stroke-dasharray="12 9"/>
  <circle cx="900" cy="485" r="236" fill="#DBEAFE" fill-opacity="0.5"/>

  <!-- Camera Field-of-View Cone -->
  <path d="M 692 555 L 615 790 L 875 790 Z" fill="url(#fovBeam)" stroke="#0284C7" stroke-width="3.2" stroke-dasharray="10 7"/>

  <!-- Cap Crown (enlarged 1.18x around center 900,465) -->
  <g transform="translate(900, 465) scale(1.20) translate(-900, -465)">
    <path d="M 738 518
             C 744 374, 822 310, 922 310
             C 1026 310, 1094 378, 1102 516
             C 1030 534, 828 536, 738 518 Z"
          fill="url(#capCrown)" stroke="#0F172A" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M 922 310 C 908 372, 902 446, 902 528" fill="none" stroke="#60A5FA" stroke-width="2.5" stroke-dasharray="7 5" opacity="0.85"/>
    <path d="M 838 334 C 812 392, 800 456, 796 524" fill="none" stroke="#60A5FA" stroke-width="2.2" opacity="0.7"/>
    <path d="M 1004 334 C 1026 392, 1036 456, 1038 522" fill="none" stroke="#60A5FA" stroke-width="2.2" opacity="0.7"/>
    <ellipse cx="922" cy="307" rx="17" ry="8" fill="#0F172A" stroke="#93C5FD" stroke-width="2.2"/>
    <path d="M 744 514 C 830 530, 1020 530, 1096 512" fill="none" stroke="#38BDF8" stroke-width="5.2" stroke-dasharray="11 6"/>

    <!-- Visor -->
    <path d="M 746 508
             C 696 514, 638 532, 608 552
             C 598 559, 604 572, 620 572
             C 666 571, 718 555, 762 530 Z"
          fill="url(#capVisor)" stroke="#0F172A" stroke-width="4.5" stroke-linejoin="round"/>

    <!-- [1] Camera OV5647 -->
    <g id="node-cam">
      <rect x="676" y="552" width="50" height="36" rx="8" fill="#0F172A" stroke="#38BDF8" stroke-width="3.2" transform="rotate(22 700 569)"/>
      <circle cx="695" cy="570" r="11" fill="#0284C7" stroke="#E0F2FE" stroke-width="2.5"/>
      <circle cx="716" cy="575" r="5.5" fill="#F43F5E"/>
    </g>

    <!-- [2] TFT ST7735 1.44" -->
    <g id="node-tft" transform="rotate(-11 764 432)">
      <rect x="740" y="396" width="50" height="66" rx="9" fill="#FFFFFF" stroke="#0EA5E9" stroke-width="3.5"/>
      <rect x="747" y="405" width="36" height="48" rx="4" fill="#0F172A"/>
      <text x="765" y="427" text-anchor="middle" font-size="11.5" font-weight="800" fill="#38BDF8">XIN</text>
      <text x="765" y="443" text-anchor="middle" font-size="11.5" font-weight="800" fill="#FACC15">CHÀO</text>
    </g>

    <!-- [3] Mic INMP441 -->
    <g id="node-mic">
      <circle cx="776" cy="508" r="17" fill="#0F172A" stroke="#22C55E" stroke-width="3.8"/>
      <circle cx="776" cy="508" r="6.5" fill="#22C55E"/>
    </g>

    <!-- [5] Speaker MAX98357A -->
    <g id="node-spk">
      <rect x="908" y="436" width="70" height="50" rx="12" fill="#FFFBEB" stroke="#D97706" stroke-width="3.8"/>
      <circle cx="934" cy="461" r="15" fill="#1E293B"/>
      <circle cx="934" cy="461" r="5.5" fill="#F59E0B"/>
      <path d="M 956 450 A 14 14 0 0 1 956 472" fill="none" stroke="#D97706" stroke-width="3" stroke-linecap="round"/>
      <path d="M 965 444 A 22 22 0 0 1 965 478" fill="none" stroke="#D97706" stroke-width="2.6" stroke-linecap="round"/>
    </g>

    <!-- [4] Raspberry Pi 4B -->
    <g id="node-rpi">
      <rect x="1034" y="396" width="70" height="86" rx="12" fill="#ECFDF5" stroke="#0F766E" stroke-width="3.8"/>
      <rect x="1046" y="409" width="46" height="35" rx="5" fill="#16A34A"/>
      <rect x="1056" y="417" width="18" height="18" rx="3" fill="#CBD5E1"/>
      <line x1="1046" y1="456" x2="1092" y2="456" stroke="#0F766E" stroke-width="3.2"/>
      <line x1="1046" y1="468" x2="1092" y2="468" stroke="#0F766E" stroke-width="3.2"/>
    </g>

    <!-- [6] 5V Power & Wireless -->
    <g id="node-pwr">
      <rect x="1020" y="500" width="78" height="46" rx="11" fill="#F5F3FF" stroke="#7C3AED" stroke-width="3.8"/>
      <text x="1059" y="531" text-anchor="middle" font-size="21" font-weight="800" fill="#6D28D9">5V</text>
    </g>
  </g>

  <rect x="655" y="838" width="490" height="62" rx="31" fill="#1E3A8A"/>
  <text x="900" y="879" text-anchor="middle" class="pill-t">SIGNCAM HAT · ĐÔI TAY TỰ DO</text>
</g>

<!-- ================= BRANCHING CALLOUT CURVES ================= -->
<g fill="none" stroke-width="5" stroke-linecap="round">
  <!-- 1 -> Cam (approx 816, 550) -->
  <path d="M 700 162 C 765 162, 745 530, 812 552" stroke="#0284C7"/>
  <circle cx="700" cy="162" r="9" fill="#0284C7"/><circle cx="812" cy="552" r="10" fill="#0284C7" stroke="#FFFFFF" stroke-width="3"/>

  <!-- 2 -> TFT (approx 854, 386) -->
  <path d="M 700 468 C 775 468, 790 386, 854 386" stroke="#0EA5E9"/>
  <circle cx="700" cy="468" r="9" fill="#0EA5E9"/><circle cx="854" cy="386" r="10" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="3"/>

  <!-- 3 -> Mic (approx 905, 486) -->
  <path d="M 700 774 C 795 774, 835 520, 898 492" stroke="#16A34A"/>
  <circle cx="700" cy="774" r="9" fill="#16A34A"/><circle cx="898" cy="492" r="10" fill="#16A34A" stroke="#FFFFFF" stroke-width="3"/>

  <!-- 4 -> RPi4 (approx 1265, 396) -->
  <path d="M 1400 162 C 1320 162, 1325 388, 1268 398" stroke="#0F766E"/>
  <circle cx="1400" cy="162" r="9" fill="#0F766E"/><circle cx="1268" cy="398" r="10" fill="#0F766E" stroke="#FFFFFF" stroke-width="3"/>

  <!-- 5 -> Speaker (approx 1126, 428) -->
  <path d="M 1400 468 C 1285 468, 1215 428, 1134 428" stroke="#D97706"/>
  <circle cx="1400" cy="468" r="9" fill="#D97706"/><circle cx="1134" cy="428" r="10" fill="#D97706" stroke="#FFFFFF" stroke-width="3"/>

  <!-- 6 -> 5V Power (approx 1260, 505) -->
  <path d="M 1400 774 C 1320 774, 1315 520, 1262 508" stroke="#7C3AED"/>
  <circle cx="1400" cy="774" r="9" fill="#7C3AED"/><circle cx="1262" cy="508" r="10" fill="#7C3AED" stroke="#FFFFFF" stroke-width="3"/>
</g>

<!-- ================= 6 COMPONENT-NAME-ONLY CARDS (MAXIMIZED TEXT) ================= -->
${calloutCard({
  x: 36, y: 52, num: 1, accent: '#0284C7', tint: '#E0F2FE',
  line1: 'Camera góc rộng',
  line2: 'OV5647',
  chip: '5MP · Hồng ngoại đêm',
  img: P.cam,
})}
${calloutCard({
  x: 36, y: 358, num: 2, accent: '#0EA5E9', tint: '#E0F2FE',
  line1: 'Màn hình màu',
  line2: 'TFT ST7735 1,44"',
  chip: 'Hiển thị chữ Việt có dấu',
  img: P.tft,
})}
${calloutCard({
  x: 36, y: 664, num: 3, accent: '#16A34A', tint: '#DCFCE7',
  line1: 'Micro thu âm số',
  line2: 'INMP441',
  chip: 'Thu giọng nói tiếng Việt',
  img: P.mic,
})}

${calloutCard({
  x: 1400, y: 52, num: 4, accent: '#0F766E', tint: '#CCFBF1',
  line1: 'Raspberry Pi 4',
  line2: 'Model B',
  chip: '4GB RAM · Bộ xử lý AI',
  img: P.rpi,
})}
${calloutCard({
  x: 1400, y: 358, num: 5, accent: '#D97706', tint: '#FEF3C7',
  line1: 'Mạch khuếch đại',
  line2: 'Loa MAX98357A',
  chip: 'Phát giọng nói tiếng Việt',
  img: P.amp,
})}
${calloutCard({
  x: 1400, y: 664, num: 6, accent: '#7C3AED', tint: '#EDE9FE',
  line1: 'Nguồn 5V &',
  line2: 'Kết nối không dây',
  chip: 'Wi-Fi · Bluetooth',
  img: null,
})}
</svg>`;

// Start local static server on dist/ to also capture >= 3K Object-Finder UI cards
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
};
const srv = await new Promise((resolve) => {
  const s = http.createServer((req, res) => {
    let u = decodeURIComponent((req.url || '/').split('?')[0]);
    if (u === '/' || u.startsWith('/app/')) u = '/app.html';
    const fp = path.join(DIST, u);
    if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(fp).pipe(res);
    } else {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  s.listen(5189, '127.0.0.1', () => resolve(s));
});

const browser = await chromium.launch();
try {
  // 1) Render 4200x1880 Hat Tree Diagram
  const pHat = await browser.newPage({ viewport: { width: 2100, height: 940 }, deviceScaleFactor: 2 });
  await pHat.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F8FBFF;">${svg}</body></html>`, {
    waitUntil: 'load',
  });
  await pHat.evaluate(() => document.fonts.ready);
  await pHat.screenshot({ path: OUT_PNG, fullPage: true });
  await pHat.close();

  // 2) Capture >= 3K Object-Finder UI cards from dist/app.html (#workspaceBlind)
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 4, permissions: [] });
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('http://127.0.0.1:5189') || u.startsWith('data:') || u.startsWith('blob:')) return route.continue();
    return route.abort();
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await page.goto('http://127.0.0.1:5189/app.html', { waitUntil: 'load', timeout: 30000 });
  await page.addStyleTag({
    content: `${fontFace('BeVietnamPro-Regular.ttf', 400)} ${fontFace('BeVietnamPro-Bold.ttf', 700)}
      .toast, .toast-container, [class*="toast"], #permissionOverlay { display: none !important; }`,
  });
  await page.waitForTimeout(1500);
  await page.locator('#navHubBlind').click();
  await page.waitForTimeout(1500);

  // Click a quick chip ("Chai nước") to display active object-finding state cleanly
  const chipWater = page.locator('.finder-quick-chip[data-name="chai nước"]').first();
  if (await chipWater.count()) {
    await chipWater.click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);
  }

  const voiceFinder = page.locator('.finder-voice-container').first();
  const voicePng = path.join(__dirname, 'assets', 'ui2k', 'finder_voice_4k.png');
  await voiceFinder.screenshot({ path: voicePng });

  const smartFinder = page.locator('#blindGeminiLivePanel').first();
  const smartPng = path.join(__dirname, 'assets', 'ui2k', 'finder_smart_4k.png');
  await smartFinder.screenshot({ path: smartPng });
  await ctx.close();
} finally {
  await browser.close();
  srv.close();
}

// Convert to physical >= 2K-4K JPEGs and electronic <= 2000px JPEGs
execFileSync(
  VENV_PY,
  [
    '-c',
    `
import os
from PIL import Image

hat_png = r"${OUT_PNG}"
im_hat = Image.open(hat_png).convert("RGB")
im_hat.save(r"${path.join(FINAL_V2, 'hat_tree.jpg')}", "JPEG", quality=92, optimize=True)
im_hat_e = im_hat.copy()
im_hat_e.thumbnail((2000, 2000), Image.Resampling.LANCZOS)
im_hat_e.save(r"${path.join(ELEC_V2, 'hat_tree.jpg')}", "JPEG", quality=88, optimize=True)
print("hat_tree:", im_hat.size, "-> elec:", im_hat_e.size)

for src_name, dst_name in [("finder_voice_4k.png", "ui_finder_voice_4k.jpg"), ("finder_smart_4k.png", "ui_finder_smart_4k.jpg")]:
    p = os.path.join(r"${path.join(__dirname, 'assets', 'ui2k')}", src_name)
    im = Image.open(p).convert("RGB")
    if max(im.size) < 2048:
        sc = 2048 / max(im.size)
        im = im.resize((int(round(im.width * sc)), int(round(im.height * sc))), Image.Resampling.LANCZOS)
    im.save(os.path.join(r"${FINAL_V2}", dst_name), "JPEG", quality=91, optimize=True)
    ime = im.copy()
    ime.thumbnail((2000, 2000), Image.Resampling.LANCZOS)
    ime.save(os.path.join(r"${ELEC_V2}", dst_name), "JPEG", quality=87, optimize=True)
    print(dst_name, "phys:", im.size, "elec:", ime.size)
`,
  ],
  { stdio: 'inherit' }
);
