#!/usr/bin/env node
/**
 * Generate clean, publication-grade technical vector SVGs for SignCam Smart Hat:
 *   - docs/poster/charts/ANH-01.svg (4:3, viewBox="0 0 960 720")
 *   - docs/poster/charts/ANH-02.svg (1:1, viewBox="0 0 840 840")
 *
 * Typography & Glyph Guarantees:
 *   - Minimum <text> font-size >= 16 across both SVGs (ensures >= 14 pt when placed on 100x150 cm poster)
 *   - Zero Unicode U+2190 / U+2192 arrow characters (uses SVG <path> arrows or Vietnamese words so Be Vietnam Pro embeds with zero ArialMT fallback)
 *
 * Palette & Typography tokens:
 *   Canvas: #FAF7F0 | Surface: #FFFFFF | Border: #CBD5E1
 *   Ink: #1F3A5F | Primary: #0E7490 | Accent: #C2410C | Pass: #15803D
 *   Font: 'Be Vietnam Pro', sans-serif
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TOKENS = {
  bg: '#FAF7F0',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#CBD5E1',
  ink: '#1F3A5F',
  primary: '#0E7490',
  primarySoft: '#ECFEFF',
  accent: '#C2410C',
  accentSoft: '#FFF7ED',
  pass: '#15803D',
  passSoft: '#F0FDF4',
  muted: '#475569',
  font: "'Be Vietnam Pro', sans-serif",
};

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sharedDefs() {
  return `
  <defs>
    <style>
      .t-font { font-family: ${TOKENS.font}; }
      .t-title { font-family: ${TOKENS.font}; font-weight: 800; fill: ${TOKENS.ink}; }
      .t-sub { font-family: ${TOKENS.font}; font-weight: 500; fill: ${TOKENS.muted}; }
      .t-badge { font-family: ${TOKENS.font}; font-weight: 700; fill: #FFFFFF; }
      .t-card-h { font-family: ${TOKENS.font}; font-weight: 700; fill: ${TOKENS.ink}; }
      .t-body { font-family: ${TOKENS.font}; font-weight: 500; fill: ${TOKENS.ink}; }
      .t-muted { font-family: ${TOKENS.font}; font-weight: 500; fill: ${TOKENS.muted}; }
      .t-pin { font-family: ${TOKENS.font}; font-weight: 700; }
    </style>
    <pattern id="techGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" stroke-width="0.7" />
    </pattern>
    <marker id="arrowPrimary" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${TOKENS.primary}" />
    </marker>
    <marker id="arrowInk" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${TOKENS.ink}" />
    </marker>
    <marker id="arrowAccent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${TOKENS.accent}" />
    </marker>
    <marker id="arrowPass" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${TOKENS.pass}" />
    </marker>
    <clipPath id="clipDrawingArea">
      <rect x="24" y="122" width="912" height="492" rx="10" />
    </clipPath>
  </defs>`;
}

function renderCalloutBox({ x, y, w, h, num, title, sub1, sub2, color }) {
  return `
  <g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${TOKENS.surface}" stroke="${color}" stroke-width="1.8" />
    <rect x="${x}" y="${y}" width="6" height="${h}" rx="3" fill="${color}" />
    <circle cx="${x + 26}" cy="${y + 26}" r="13" fill="${color}" />
    <text x="${x + 26}" y="${y + 31.5}" text-anchor="middle" class="t-badge" font-size="16">${esc(num)}</text>
    <text x="${x + 47}" y="${y + 31.5}" class="t-card-h" font-size="16">${esc(title)}</text>
    <text x="${x + 15}" y="${y + 59}" class="t-body" font-size="16">${esc(sub1)}</text>
    <text x="${x + 15}" y="${y + 84}" class="t-muted" font-size="16">${esc(sub2)}</text>
  </g>`;
}

function buildAnh01() {
  const leftBoxes = [
    {
      x: 36, y: 140, w: 274, h: 102, num: '1', color: TOKENS.primary,
      title: 'Camera OV2640',
      sub1: 'VGA 640×480 · DVP 8-bit',
      sub2: 'Gắn vành · POV / Thẳng',
    },
    {
      x: 36, y: 266, w: 274, h: 102, num: '2', color: TOKENS.primary,
      title: 'Màn hình ST7735',
      sub1: '1.44" · 128×128 px · SPI',
      sub2: 'Mặt trước · Nguồn 3.3V',
    },
    {
      x: 36, y: 392, w: 274, h: 102, num: '3', color: TOKENS.pass,
      title: 'Micro INMP441',
      sub1: 'I2S1 · Thu định hướng',
      sub2: 'Vành trước · Nguồn 3.3V',
    },
  ];

  const rightBoxes = [
    {
      x: 650, y: 140, w: 274, h: 102, num: '4', color: TOKENS.accent,
      title: 'Loa MAX98357A',
      sub1: 'I2S0 · Class-D công suất 3W',
      sub2: 'Bên hông · Nguồn 5V riêng',
    },
    {
      x: 650, y: 266, w: 274, h: 102, num: '5', color: TOKENS.ink,
      title: 'ESP32-S3 N16R8',
      sub1: '16MB Flash · 8MB PSRAM',
      sub2: 'Hộp sau gáy · WiFi / BLE',
    },
    {
      x: 650, y: 392, w: 274, h: 102, num: '6', color: TOKENS.accent,
      title: 'Nguồn USB-C 5V',
      sub1: 'Ngõ vào 5V ổn áp kép',
      sub2: 'Tách ray 5V (Loa) & 3.3V',
    },
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 720" width="960" height="720" role="img" aria-labelledby="anh01-title anh01-desc">
  <title id="anh01-title">Bản vẽ kỹ thuật lắp ráp Mũ Thông Minh SignCam</title>
  <desc id="anh01-desc">Bản vẽ mặt bên mô tả vị trí gắn Camera OV2640, màn hình TFT ST7735 1.44 inch, micro INMP441, loa MAX98357A, bo mạch ESP32-S3 N16R8 và khối nguồn USB-C 5V trên mũ lưỡi trai.</desc>
  ${sharedDefs()}

  <!-- Outer Canvas -->
  <rect x="0" y="0" width="960" height="720" fill="${TOKENS.bg}" />
  <rect x="12" y="12" width="936" height="696" rx="12" fill="none" stroke="${TOKENS.border}" stroke-width="1.5" />

  <!-- Header -->
  <rect x="24" y="24" width="180" height="32" rx="6" fill="${TOKENS.primary}" />
  <text x="114" y="45.5" text-anchor="middle" class="t-badge" font-size="16">Bản vẽ kỹ thuật</text>

  <rect x="652" y="24" width="284" height="32" rx="6" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.2" />
  <text x="794" y="45.5" text-anchor="middle" class="t-muted" font-size="16">Mặt cắt lắp ráp · Minh họa</text>

  <text x="24" y="84" class="t-title" font-size="24">Mũ Thông Minh SignCam — Bản Vẽ Lắp Ráp Tổng Thể</text>
  <text x="24" y="110" class="t-sub" font-size="16">Phân bổ linh kiện cân bằng trước – sau · Hỗ trợ góc nhìn POV &amp; quan sát đối diện</text>

  <!-- Main Technical Drawing Panel -->
  <rect x="24" y="122" width="912" height="492" rx="10" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.5" />
  <rect x="24" y="122" width="912" height="492" rx="10" fill="url(#techGrid)" clip-path="url(#clipDrawingArea)" />

  <!-- Orientation Tags centered in open blueprint zone (x=320..640) with SVG path arrows -->
  <rect x="322" y="132" width="152" height="28" rx="5" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.1" />
  <path d="M 342 146 L 330 146 M 335 141 L 330 146 L 335 151" fill="none" stroke="${TOKENS.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
  <text x="406" y="151.5" text-anchor="middle" class="t-muted" font-size="16" font-weight="700">PHÍA TRƯỚC</text>

  <rect x="492" y="132" width="144" height="28" rx="5" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.1" />
  <text x="554" y="151.5" text-anchor="middle" class="t-muted" font-size="16" font-weight="700">PHÍA SAU</text>
  <path d="M 610 146 L 622 146 M 617 141 L 622 146 L 617 151" fill="none" stroke="${TOKENS.muted}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />

  <!-- Center Cap Side-Profile Engineering Illustration (x=326..636) -->
  <g id="cap-assembly">
    <!-- Center axis line -->
    <line x1="494" y1="170" x2="494" y2="540" stroke="#94A3B8" stroke-width="1" stroke-dasharray="6 4" />

    <!-- Cap Crown (dome) -->
    <path d="M 412 346
             C 416 244, 462 198, 520 198
             C 578 198, 616 246, 620 344
             L 612 356
             C 558 362, 466 362, 412 346 Z"
          fill="#F8FAFC" stroke="${TOKENS.ink}" stroke-width="2.6" stroke-linejoin="round" />

    <!-- Crown panel seam curves -->
    <path d="M 520 198 C 512 248, 510 302, 510 356" fill="none" stroke="${TOKENS.border}" stroke-width="1.4" stroke-dasharray="5 3" />
    <path d="M 470 214 C 456 260, 450 308, 448 352" fill="none" stroke="${TOKENS.border}" stroke-width="1.2" />
    <path d="M 564 214 C 576 260, 582 308, 584 352" fill="none" stroke="${TOKENS.border}" stroke-width="1.2" />

    <!-- Top Button on Crown -->
    <rect x="512" y="190" width="16" height="8" rx="4" fill="${TOKENS.ink}" />

    <!-- Inner Headband / Cable Conduit Channel -->
    <path d="M 416 344 C 470 354, 558 354, 614 344" fill="none" stroke="${TOKENS.primary}" stroke-width="3" stroke-dasharray="7 4" />
    <rect x="438" y="366" width="184" height="24" rx="4" fill="${TOKENS.surface}" fill-opacity="0.95" />
    <text x="530" y="384" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">Cáp âm vành (SPI · I2S)</text>

    <!-- Front Visor (Peak extending Left to x=324) -->
    <path d="M 416 342
             C 380 344, 344 352, 326 361
             C 322 364, 324 371, 333 372
             C 364 372, 396 365, 420 354 Z"
          fill="#E2E8F0" stroke="${TOKENS.ink}" stroke-width="2.6" stroke-linejoin="round" />

    <!-- Rear Adjustment Strap -->
    <path d="M 608 342 L 628 342 C 633 342, 635 356, 628 358 L 604 358 Z" fill="#E2E8F0" stroke="${TOKENS.ink}" stroke-width="2" />

    <!-- [1] OV2640 Camera Module under Visor Tip -->
    <g id="mod-ov2640">
      <path d="M 350 368 L 362 368 L 362 380 L 350 380 Z" fill="${TOKENS.ink}" />
      <g transform="translate(354, 388) rotate(32)">
        <rect x="-13" y="-10" width="26" height="20" rx="3" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="2" />
        <circle cx="-11" cy="0" r="6.5" fill="${TOKENS.ink}" />
        <circle cx="-11" cy="0" r="2.8" fill="#38BDF8" />
      </g>
      <!-- POV Field of View Cone -->
      <path d="M 344 398 L 316 492 L 424 504 Z" fill="${TOKENS.primary}" fill-opacity="0.10" stroke="${TOKENS.primary}" stroke-width="1.4" stroke-dasharray="5 3" />
      <rect x="330" y="510" width="224" height="24" rx="4" fill="${TOKENS.surface}" fill-opacity="0.92" />
      <text x="442" y="527" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">Vùng POV (VGA 640×480)</text>
      <!-- Marker badge -->
      <circle cx="378" cy="392" r="12" fill="${TOKENS.primary}" />
      <text x="378" y="397.5" text-anchor="middle" class="t-badge" font-size="16">1</text>
    </g>

    <!-- [2] TFT ST7735 1.44" Display (Front Crown) -->
    <g id="mod-tft">
      <rect x="410" y="266" width="22" height="42" rx="4" fill="#FFFFFF" stroke="${TOKENS.primary}" stroke-width="2.2" transform="rotate(-10 421 287)" />
      <rect x="414" y="272" width="14" height="30" rx="2" fill="${TOKENS.primarySoft}" stroke="${TOKENS.ink}" stroke-width="1.2" transform="rotate(-10 421 287)" />
      <circle cx="394" cy="276" r="12" fill="${TOKENS.primary}" />
      <text x="394" y="281.5" text-anchor="middle" class="t-badge" font-size="16">2</text>
    </g>

    <!-- [3] INMP441 I2S Mic (Front Temple Rim) -->
    <g id="mod-mic">
      <circle cx="426" cy="340" r="11" fill="${TOKENS.passSoft}" stroke="${TOKENS.pass}" stroke-width="2" />
      <circle cx="426" cy="340" r="3.8" fill="${TOKENS.ink}" />
      <path d="M 408 332 A 16 16 0 0 0 408 348" fill="none" stroke="${TOKENS.pass}" stroke-width="1.4" />
      <path d="M 402 328 A 22 22 0 0 0 402 352" fill="none" stroke="${TOKENS.pass}" stroke-width="1.2" />
      <circle cx="446" cy="322" r="12" fill="${TOKENS.pass}" />
      <text x="446" y="327.5" text-anchor="middle" class="t-badge" font-size="16">3</text>
    </g>

    <!-- [4] MAX98357A Speaker (Side Crown) -->
    <g id="mod-spk">
      <rect x="502" y="288" width="42" height="32" rx="6" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="2" />
      <circle cx="523" cy="304" r="10" fill="#FFFFFF" stroke="${TOKENS.accent}" stroke-width="1.5" />
      <circle cx="523" cy="304" r="4" fill="${TOKENS.ink}" />
      <path d="M 550 295 A 13 13 0 0 1 550 313" fill="none" stroke="${TOKENS.accent}" stroke-width="1.5" />
      <path d="M 556 290 A 19 19 0 0 1 556 318" fill="none" stroke="${TOKENS.accent}" stroke-width="1.3" />
      <circle cx="523" cy="268" r="12" fill="${TOKENS.accent}" />
      <text x="523" y="273.5" text-anchor="middle" class="t-badge" font-size="16">4</text>
    </g>

    <!-- [5] ESP32-S3-WROOM-1 CAM N16R8 Enclosure (Rear Crown) -->
    <g id="mod-mcu">
      <rect x="598" y="270" width="34" height="58" rx="5" fill="#F1F5F9" stroke="${TOKENS.ink}" stroke-width="2.2" />
      <rect x="604" y="278" width="22" height="20" rx="2" fill="#CBD5E1" stroke="${TOKENS.ink}" stroke-width="1.2" />
      <line x1="604" y1="306" x2="626" y2="306" stroke="${TOKENS.ink}" stroke-width="1.5" />
      <line x1="604" y1="313" x2="626" y2="313" stroke="${TOKENS.ink}" stroke-width="1.5" />
      <line x1="604" y1="320" x2="626" y2="320" stroke="${TOKENS.ink}" stroke-width="1.5" />
      <circle cx="615" cy="248" r="12" fill="${TOKENS.ink}" />
      <text x="615" y="253.5" text-anchor="middle" class="t-badge" font-size="16">5</text>
    </g>

    <!-- [6] 5V USB-C Power Unit (Rear Nape) -->
    <g id="mod-pwr">
      <rect x="598" y="394" width="36" height="42" rx="5" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="2" />
      <rect x="608" y="432" width="16" height="7" rx="2" fill="${TOKENS.ink}" />
      <text x="616" y="420" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.accent}">5V</text>
      <circle cx="616" cy="458" r="12" fill="${TOKENS.accent}" />
      <text x="616" y="463.5" text-anchor="middle" class="t-badge" font-size="16">6</text>
    </g>

    <!-- CAD Overall Dimension Line (pill placed AFTER line so line never cuts through text) -->
    <line x1="324" y1="572" x2="634" y2="572" stroke="${TOKENS.ink}" stroke-width="1.5" marker-start="url(#arrowInk)" marker-end="url(#arrowInk)" />
    <line x1="324" y1="378" x2="324" y2="584" stroke="#94A3B8" stroke-width="1" stroke-dasharray="3 3" />
    <line x1="634" y1="364" x2="634" y2="584" stroke="#94A3B8" stroke-width="1" stroke-dasharray="3 3" />
    <rect x="366" y="556" width="226" height="30" rx="5" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.2" />
    <text x="479" y="576.5" text-anchor="middle" class="t-body" font-size="16">Dài ~28 cm · Cân bằng tải</text>
  </g>

  <!-- Leader Lines from Left Callouts to Hat Modules -->
  <polyline points="310,191 318,191 318,388 338,388" fill="none" stroke="${TOKENS.primary}" stroke-width="1.7" marker-end="url(#arrowPrimary)" />
  <polyline points="310,317 368,317 368,287 404,287" fill="none" stroke="${TOKENS.primary}" stroke-width="1.7" marker-end="url(#arrowPrimary)" />
  <polyline points="310,443 426,443 426,356" fill="none" stroke="${TOKENS.pass}" stroke-width="1.7" marker-end="url(#arrowPass)" />

  <!-- Leader Lines from Right Callouts to Hat Modules -->
  <polyline points="650,191 564,191 564,268 538,268" fill="none" stroke="${TOKENS.accent}" stroke-width="1.7" marker-end="url(#arrowAccent)" />
  <polyline points="650,317 642,317 642,300 636,300" fill="none" stroke="${TOKENS.ink}" stroke-width="1.7" marker-end="url(#arrowInk)" />
  <polyline points="650,443 642,443 642,415 636,415" fill="none" stroke="${TOKENS.accent}" stroke-width="1.7" marker-end="url(#arrowAccent)" />

  <!-- Render Left & Right Callout Cards -->
  ${leftBoxes.map(renderCalloutBox).join('\n')}
  ${rightBoxes.map(renderCalloutBox).join('\n')}

  <!-- Footer Summary Strips -->
  <g id="footer-specs">
    <rect x="24" y="630" width="294" height="66" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="38" y="655" class="t-card-h" font-size="16" fill="${TOKENS.primary}">Ghi hình POV &amp; Đối diện</text>
    <text x="38" y="680" class="t-muted" font-size="16">OV2640 VGA 640×480 (RGB565)</text>

    <rect x="333" y="630" width="294" height="66" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="347" y="655" class="t-card-h" font-size="16" fill="${TOKENS.pass}">Âm thanh 2 chiều độc lập</text>
    <text x="347" y="680" class="t-muted" font-size="16">Mic I2S1 (3.3V) &amp; Loa I2S0 (5V)</text>

    <rect x="642" y="630" width="294" height="66" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="656" y="655" class="t-card-h" font-size="16" fill="${TOKENS.accent}">An toàn nguồn &amp; Riêng tư</text>
    <text x="656" y="680" class="t-muted" font-size="16">Xử lý cục bộ trên thiết bị</text>
  </g>
</svg>
`;
}

function buildAnh02() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 840" width="840" height="840" role="img" aria-labelledby="anh02-title anh02-desc">
  <title id="anh02-title">Bản vẽ kỹ thuật sơ đồ chân ESP32-S3-WROOM-1 CAM N16R8</title>
  <desc id="anh02-desc">Sơ đồ đấu nối chi tiết giữa bo mạch ESP32-S3-WROOM-1 CAM N16R8 với Camera OV2640 DVP, màn hình TFT ST7735 1.44 inch, micro INMP441, loa MAX98357A, LED RGB GPIO 48 và vùng cấm PSRAM GPIO 33-37.</desc>
  ${sharedDefs()}

  <!-- Outer Canvas -->
  <rect x="0" y="0" width="840" height="840" fill="${TOKENS.bg}" />
  <rect x="12" y="12" width="816" height="816" rx="12" fill="none" stroke="${TOKENS.border}" stroke-width="1.5" />

  <!-- Header -->
  <rect x="20" y="22" width="180" height="32" rx="6" fill="${TOKENS.primary}" />
  <text x="110" y="43.5" text-anchor="middle" class="t-badge" font-size="16">Bản vẽ kỹ thuật</text>

  <rect x="524" y="22" width="296" height="32" rx="6" fill="${TOKENS.passSoft}" stroke="${TOKENS.pass}" stroke-width="1.3" />
  <text x="672" y="43.5" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.pass}">Xác thực 4/4 ngoại vi hoạt động</text>

  <text x="20" y="80" class="t-title" font-size="22">Sơ Đồ Chân ESP32-S3-WROOM-1 CAM N16R8</text>
  <text x="20" y="104" class="t-sub" font-size="16">16MB Flash / 8MB OPI PSRAM · Phân tách bus Camera DVP, SPI và 2 kênh I2S</text>

  <!-- ==================== TOP-LEFT: OV2640 CAMERA ==================== -->
  <g id="card-ov2640">
    <rect x="20" y="118" width="270" height="324" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.primary}" stroke-width="1.8" />
    <rect x="20" y="118" width="270" height="38" rx="9" fill="${TOKENS.primary}" />
    <rect x="20" y="144" width="270" height="12" fill="${TOKENS.primary}" />
    <text x="32" y="143" class="t-badge" font-size="16">OV2640 DVP (VGA 640×480)</text>

    <!-- Mini Camera Visual -->
    <rect x="32" y="166" width="42" height="36" rx="4" fill="#F1F5F9" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <circle cx="53" cy="184" r="10" fill="${TOKENS.ink}" />
    <circle cx="53" cy="184" r="4" fill="#38BDF8" />
    <text x="84" y="182" class="t-card-h" font-size="16">DVP 8-bit · 10 MHz</text>
    <text x="84" y="202" class="t-muted" font-size="16">RGB565 sang JPEG</text>

    <line x1="30" y1="214" x2="280" y2="214" stroke="${TOKENS.border}" stroke-width="1" />

    <!-- Control & Sync Pins -->
    <text x="32" y="236" class="t-body" font-size="16">SIOD = 4  ·  SIOC = 5</text>
    <text x="32" y="260" class="t-body" font-size="16">VSYNC = 6  ·  HREF = 7</text>
    <text x="32" y="284" class="t-body" font-size="16">PCLK = 13  ·  XCLK = 15</text>

    <line x1="30" y1="298" x2="280" y2="298" stroke="${TOKENS.border}" stroke-width="1" />

    <!-- Data Bus D0..D7 -->
    <text x="32" y="320" class="t-pin" font-size="16" fill="${TOKENS.ink}">Bus D0..D7:</text>
    <text x="32" y="344" class="t-body" font-size="16">D0..D3 = 11, 9, 8, 10</text>
    <text x="32" y="368" class="t-body" font-size="16">D4..D7 = 12, 18, 17, 16</text>

    <rect x="30" y="382" width="250" height="48" rx="6" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1" />
    <text x="40" y="403" class="t-pin" font-size="16" fill="${TOKENS.primary}">D0..D7: 11, 9, 8, 10,</text>
    <text x="40" y="423" class="t-body" font-size="16">12, 18, 17, 16</text>
  </g>

  <!-- ==================== BOTTOM-LEFT: INMP441 MIC ==================== -->
  <g id="card-mic">
    <rect x="20" y="454" width="270" height="250" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.pass}" stroke-width="1.8" />
    <rect x="20" y="454" width="270" height="38" rx="9" fill="${TOKENS.pass}" />
    <rect x="20" y="480" width="270" height="12" fill="${TOKENS.pass}" />
    <text x="32" y="479" class="t-badge" font-size="16">Micro INMP441 (I2S1 · 3.3V)</text>

    <!-- Round Black Mic PCB -->
    <circle cx="54" cy="518" r="18" fill="#1E293B" stroke="${TOKENS.pass}" stroke-width="1.8" />
    <circle cx="54" cy="518" r="5" fill="#94A3B8" />
    <circle cx="45" cy="507" r="2" fill="#FBBF24" />
    <circle cx="54" cy="505" r="2" fill="#FBBF24" />
    <circle cx="63" cy="507" r="2" fill="#FBBF24" />
    <circle cx="45" cy="529" r="2" fill="#FBBF24" />
    <circle cx="54" cy="531" r="2" fill="#FBBF24" />
    <circle cx="63" cy="529" r="2" fill="#FBBF24" />

    <text x="82" y="514" class="t-card-h" font-size="16">Thu âm I2S1 · 16 kHz</text>
    <text x="82" y="534" class="t-muted" font-size="16">L/R = GND · VDD = 3.3V</text>

    <line x1="30" y1="546" x2="280" y2="546" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="32" y="569" class="t-pin" font-size="16" fill="${TOKENS.pass}">SCK = GPIO 40</text>
    <text x="32" y="593" class="t-pin" font-size="16" fill="${TOKENS.pass}">WS = GPIO 41</text>
    <text x="32" y="617" class="t-pin" font-size="16" fill="${TOKENS.pass}">SD = GPIO 42</text>

    <rect x="30" y="632" width="250" height="60" rx="6" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="40" y="655" class="t-pin" font-size="16" fill="${TOKENS.accent}">Cảnh báo: Tối đa 3.6V</text>
    <text x="40" y="679" class="t-body" font-size="16">Dùng 3.3V · Cấm nối 5V</text>
  </g>

  <!-- ==================== TOP-RIGHT: TFT ST7735 ==================== -->
  <g id="card-tft">
    <rect x="550" y="118" width="270" height="284" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.primary}" stroke-width="1.8" />
    <rect x="550" y="118" width="270" height="38" rx="9" fill="${TOKENS.primary}" />
    <rect x="550" y="144" width="270" height="12" fill="${TOKENS.primary}" />
    <text x="562" y="143" class="t-badge" font-size="16">TFT ST7735 1.44" (3.3V)</text>

    <!-- Mini TFT Icon -->
    <rect x="560" y="166" width="34" height="36" rx="4" fill="#E2E8F0" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <rect x="565" y="171" width="24" height="26" rx="2" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1.2" />
    <text x="604" y="182" class="t-card-h" font-size="16">128×128 px · 65K</text>
    <text x="604" y="202" class="t-muted" font-size="16">SPI độc lập 100%</text>

    <line x1="560" y1="214" x2="810" y2="214" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="562" y="238" class="t-pin" font-size="16" fill="${TOKENS.primary}">SCLK = GPIO 21</text>
    <text x="562" y="262" class="t-pin" font-size="16" fill="${TOKENS.primary}">MOSI = GPIO 47</text>
    <text x="562" y="286" class="t-pin" font-size="16" fill="${TOKENS.ink}">CS = -1 (Nối GND)</text>
    <text x="562" y="310" class="t-pin" font-size="16" fill="${TOKENS.primary}">DC = 38 · RST = 14</text>

    <rect x="560" y="328" width="250" height="62" rx="6" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1" />
    <text x="570" y="352" class="t-body" font-size="16">VCC, BLK: 3.3V · GND</text>
    <text x="570" y="376" class="t-muted" font-size="16">Tách bus Cam &amp; PSRAM</text>
  </g>

  <!-- ==================== BOTTOM-RIGHT: MAX98357A SPEAKER ==================== -->
  <g id="card-spk">
    <rect x="550" y="414" width="270" height="290" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.accent}" stroke-width="1.8" />
    <rect x="550" y="414" width="270" height="38" rx="9" fill="${TOKENS.accent}" />
    <rect x="550" y="440" width="270" height="12" fill="${TOKENS.accent}" />
    <text x="562" y="439" class="t-badge" font-size="16">Loa MAX98357A (I2S0 · 5V)</text>

    <!-- Mini Amp + Speaker Icon -->
    <rect x="562" y="462" width="36" height="32" rx="4" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.5" />
    <circle cx="580" cy="478" r="8.5" fill="#FFFFFF" stroke="${TOKENS.ink}" stroke-width="1.4" />
    <circle cx="580" cy="478" r="3" fill="${TOKENS.ink}" />
    <text x="608" y="476" class="t-card-h" font-size="16">Amp Class-D 3W</text>
    <text x="608" y="496" class="t-muted" font-size="16">Phát I2S0 · 16 kHz</text>

    <line x1="560" y1="506" x2="810" y2="506" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="562" y="530" class="t-pin" font-size="16" fill="${TOKENS.accent}">DIN = GPIO 1</text>
    <text x="562" y="554" class="t-pin" font-size="16" fill="${TOKENS.accent}">BCLK = GPIO 2</text>
    <text x="562" y="578" class="t-pin" font-size="16" fill="${TOKENS.accent}">LRC = GPIO 39</text>
    <text x="562" y="602" class="t-body" font-size="16">VIN = 5V · GND = GND</text>

    <rect x="560" y="618" width="250" height="76" rx="6" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="570" y="641" class="t-pin" font-size="16" fill="${TOKENS.accent}">Nguồn 5V độc lập:</text>
    <text x="570" y="664" class="t-body" font-size="16">Đạt 3W; không nối 5V</text>
    <text x="570" y="687" class="t-body" font-size="16">sang màn hình &amp; micro.</text>
  </g>

  <!-- ==================== CENTER: ESP32-S3-WROOM-1 CAM N16R8 ==================== -->
  <g id="center-mcu">
    <!-- Main PCB Body -->
    <rect x="304" y="122" width="232" height="516" rx="10" fill="#FFFFFF" stroke="${TOKENS.ink}" stroke-width="2.4" />
    <!-- PCB Top Header -->
    <rect x="304" y="122" width="232" height="54" rx="10" fill="${TOKENS.ink}" />
    <rect x="304" y="156" width="232" height="20" fill="${TOKENS.ink}" />
    <text x="420" y="146" text-anchor="middle" class="t-badge" font-size="16">ESP32-S3-WROOM-1</text>
    <text x="420" y="168" text-anchor="middle" class="t-badge" font-size="16" fill="#BAE6FD">CAM N16R8</text>

    <!-- Shield & Core Specs -->
    <rect x="314" y="184" width="212" height="82" rx="6" fill="#F1F5F9" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="420" y="207" text-anchor="middle" class="t-card-h" font-size="16">LX7 Dual · 240 MHz</text>
    <text x="420" y="231" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">16MB Flash · 8MB OPI</text>
    <text x="420" y="255" text-anchor="middle" class="t-muted" font-size="16">PSRAM · WiFi / BLE 5</text>

    <!-- LED RGB Status Pill -->
    <rect x="314" y="274" width="212" height="34" rx="6" fill="${TOKENS.passSoft}" stroke="${TOKENS.pass}" stroke-width="1.3" />
    <circle cx="334" cy="291" r="6" fill="${TOKENS.pass}" />
    <circle cx="334" cy="291" r="3" fill="#86EFAC" />
    <text x="348" y="296.5" class="t-pin" font-size="16" fill="${TOKENS.ink}">LED RGB: GPIO 48</text>

    <!-- Full-width Bus Summary Cards inside MCU (guarantees 16px text fits cleanly) -->
    <rect x="314" y="316" width="212" height="60" rx="5" fill="#F8FAFC" stroke="${TOKENS.primary}" stroke-width="1.1" />
    <text x="420" y="339" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">Trái: Cam DVP + Mic</text>
    <text x="420" y="363" text-anchor="middle" class="t-body" font-size="16">4–18 · 40, 41, 42</text>

    <rect x="314" y="384" width="212" height="60" rx="5" fill="#F8FAFC" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="420" y="407" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.accent}">Phải: TFT SPI + Loa</text>
    <text x="420" y="431" text-anchor="middle" class="t-body" font-size="16">21,47,38,14 · 1,2,39</text>

    <!-- PSRAM KEEP-OUT WARNING BOX -->
    <rect x="314" y="452" width="212" height="84" rx="7" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.8" />
    <text x="420" y="476" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.accent}">GIỮ TRỐNG PSRAM</text>
    <text x="420" y="500" text-anchor="middle" class="t-card-h" font-size="16">GPIO 33–37 (OPI)</text>
    <text x="420" y="524" text-anchor="middle" class="t-body" font-size="16">Cấm nối ngoại vi</text>

    <!-- USB Native & Power Split -->
    <rect x="314" y="544" width="212" height="84" rx="6" fill="#F8FAFC" stroke="${TOKENS.ink}" stroke-width="1.2" />
    <text x="420" y="568" text-anchor="middle" class="t-card-h" font-size="16">USB Native: 19, 20</text>
    <text x="420" y="592" text-anchor="middle" class="t-muted" font-size="16">USB-C 5V: Loa</text>
    <text x="420" y="616" text-anchor="middle" class="t-muted" font-size="16">Ổn áp 3.3V: TFT, Mic</text>

    <!-- Power Rail Split Badge below MCU -->
    <rect x="304" y="646" width="232" height="58" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <text x="420" y="670" text-anchor="middle" class="t-card-h" font-size="16">Tách ray 5V &amp; 3.3V</text>
    <text x="420" y="693" text-anchor="middle" class="t-body" font-size="16">5V: Loa | 3.3V: TFT, Mic</text>
  </g>

  <!-- ==================== ORTHOGONAL BUS ROUTING WIRES ==================== -->
  <!-- OV2640 -> MCU Left -->
  <path d="M 290 250 L 297 250 L 297 338 L 304 338" fill="none" stroke="${TOKENS.primary}" stroke-width="2.4" marker-end="url(#arrowPrimary)" />
  <circle cx="290" cy="250" r="3.5" fill="${TOKENS.primary}" />

  <!-- INMP441 -> MCU Left -->
  <path d="M 290 582 L 297 582 L 297 362 L 304 362" fill="none" stroke="${TOKENS.pass}" stroke-width="2.4" marker-end="url(#arrowPass)" />
  <circle cx="290" cy="582" r="3.5" fill="${TOKENS.pass}" />

  <!-- MCU Right -> TFT ST7735 -->
  <path d="M 536 406 L 543 406 L 543 264 L 550 264" fill="none" stroke="${TOKENS.primary}" stroke-width="2.4" marker-end="url(#arrowPrimary)" />
  <circle cx="536" cy="406" r="3.5" fill="${TOKENS.primary}" />

  <!-- MCU Right -> MAX98357A Speaker -->
  <path d="M 536 430 L 543 430 L 543 554 L 550 554" fill="none" stroke="${TOKENS.accent}" stroke-width="2.4" marker-end="url(#arrowAccent)" />
  <circle cx="536" cy="430" r="3.5" fill="${TOKENS.accent}" />

  <!-- ==================== FOOTER STRIP ==================== -->
  <g id="footer-notes">
    <rect x="20" y="716" width="800" height="100" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />

    <!-- Column 1 (x=20..286) -->
    <text x="34" y="742" class="t-card-h" font-size="16" fill="${TOKENS.pass}">1. Trạng thái &amp; USB</text>
    <text x="34" y="768" class="t-body" font-size="16">• LED RGB: GPIO 48</text>
    <text x="34" y="794" class="t-body" font-size="16">• USB: GPIO 19, 20</text>

    <line x1="278" y1="728" x2="278" y2="804" stroke="${TOKENS.border}" stroke-width="1" />

    <!-- Column 2 (x=278..552) -->
    <text x="292" y="742" class="t-card-h" font-size="16" fill="${TOKENS.accent}">2. Vùng cấm &amp; Chống nhiễu</text>
    <text x="292" y="768" class="t-body" font-size="16">• Giữ trống GPIO 33–37</text>
    <text x="292" y="794" class="t-body" font-size="16">• Tách SPI khỏi bus DVP</text>

    <line x1="556" y1="728" x2="556" y2="804" stroke="${TOKENS.border}" stroke-width="1" />

    <!-- Column 3 (x=556..820) -->
    <text x="570" y="742" class="t-card-h" font-size="16" fill="${TOKENS.primary}">3. Kiểm chứng mạch</text>
    <text x="570" y="768" class="t-body" font-size="16">• I2S0 Loa + I2S1 Mic</text>
    <text x="570" y="794" class="t-body" font-size="16">• 2 buffer VGA trong PSRAM</text>
  </g>
</svg>
`;
}

function main() {
  fs.mkdirSync(__dirname, { recursive: true });
  const anh01Path = path.join(__dirname, 'ANH-01.svg');
  const anh02Path = path.join(__dirname, 'ANH-02.svg');

  const svg1 = buildAnh01();
  const svg2 = buildAnh02();

  fs.writeFileSync(anh01Path, svg1, 'utf8');
  fs.writeFileSync(anh02Path, svg2, 'utf8');

  console.log(`Generated ${anh01Path} (${Buffer.byteLength(svg1, 'utf8')} bytes)`);
  console.log(`Generated ${anh02Path} (${Buffer.byteLength(svg2, 'utf8')} bytes)`);
}

main();
