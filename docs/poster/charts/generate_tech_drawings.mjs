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
      title: 'Camera OV5647',
      sub1: '5MP góc rộng 3.6mm',
      sub2: 'Gắn mép trước vành mũ',
    },
    {
      x: 36, y: 266, w: 274, h: 102, num: '2', color: TOKENS.primary,
      title: 'Màn hình ST7735',
      sub1: '1.44" · Chữ tiếng Việt',
      sub2: 'Gắn mặt trước mũ',
    },
    {
      x: 36, y: 392, w: 274, h: 102, num: '3', color: TOKENS.pass,
      title: 'Micro INMP441',
      sub1: 'Thu lời nói rõ nét',
      sub2: 'Gắn vành trước mũ',
    },
  ];

  const rightBoxes = [
    {
      x: 650, y: 140, w: 274, h: 102, num: '4', color: TOKENS.accent,
      title: 'Loa MAX98357A',
      sub1: 'Phát giọng nói tiếng Việt',
      sub2: 'Gắn bên hông mũ',
    },
    {
      x: 650, y: 266, w: 274, h: 102, num: '5', color: TOKENS.ink,
      title: 'Raspberry Pi 4B',
      sub1: 'Gắn trực tiếp trên mũ',
      sub2: 'Truyền không dây Wi-Fi',
    },
    {
      x: 650, y: 392, w: 274, h: 102, num: '6', color: TOKENS.accent,
      title: 'Nguồn cấp trên mũ',
      sub1: 'Cấp nguồn ổn định',
      sub2: 'Gắn gọn trên mũ',
    },
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 720" width="960" height="720" role="img" aria-labelledby="anh01-title anh01-desc">
  <title id="anh01-title">Bản vẽ kỹ thuật lắp ráp Mũ Thông Minh SignCam</title>
  <desc id="anh01-desc">Bản vẽ mặt bên bố trí các thiết bị gắn trực tiếp trên mũ thông minh SignCam Hat gồm Raspberry Pi 4 Model B, Camera OV5647, màn hình ST7735, micro INMP441, loa MAX98357A và nguồn cấp, kết nối không dây với điện thoại.</desc>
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
  <text x="24" y="110" class="t-sub" font-size="16">Bố trí trực tiếp Raspberry Pi 4 Model B + Camera OV5647 &amp; các ngoại vi trên mũ · Kết nối không dây</text>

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

    <!-- [1] OV5647 Camera Module under Visor Tip (MIPI CSI-2) -->
    <g id="mod-ov5647">
      <path d="M 350 368 L 362 368 L 362 380 L 350 380 Z" fill="${TOKENS.ink}" />
      <g transform="translate(354, 388) rotate(32)">
        <rect x="-13" y="-10" width="26" height="20" rx="3" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="2" />
        <circle cx="-11" cy="0" r="6.5" fill="${TOKENS.ink}" />
        <circle cx="-11" cy="0" r="2.8" fill="#38BDF8" />
      </g>
      <!-- POV Field of View Cone -->
      <path d="M 344 398 L 316 492 L 424 504 Z" fill="${TOKENS.primary}" fill-opacity="0.10" stroke="${TOKENS.primary}" stroke-width="1.4" stroke-dasharray="5 3" />
      <rect x="330" y="510" width="224" height="24" rx="4" fill="${TOKENS.surface}" fill-opacity="0.92" />
      <text x="442" y="527" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">OV5647 Full FoV 4:3 (58.9fps)</text>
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

    <!-- [5] Raspberry Pi 4 Model B (4GB) Belt/Pocket Enclosure (Split-Wearable) -->
    <g id="mod-sbc">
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
    <text x="38" y="680" class="t-muted" font-size="16">OV5647 CSI-2 640×480 @ 58.9fps</text>

    <rect x="333" y="630" width="294" height="66" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="347" y="655" class="t-card-h" font-size="16" fill="${TOKENS.pass}">Âm thanh I2S Full-Duplex</text>
    <text x="347" y="680" class="t-muted" font-size="16">INMP441 (3.3V) &amp; MAX98357A (5V)</text>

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
  <title id="anh02-title">Bản vẽ kỹ thuật sơ đồ chân Raspberry Pi 4 Model B (4GB RAM)</title>
  <desc id="anh02-desc">Sơ đồ đấu nối chi tiết giữa Raspberry Pi 4 Model B (4GB RAM) với Camera OV5647 MIPI CSI-2 15-pin, màn hình TFT ST7735 Hardware SPI0, micro INMP441 và loa MAX98357A I2S Full-Duplex.</desc>
  ${sharedDefs()}

  <!-- Outer Canvas -->
  <rect x="0" y="0" width="840" height="840" fill="${TOKENS.bg}" />
  <rect x="12" y="12" width="816" height="816" rx="12" fill="none" stroke="${TOKENS.border}" stroke-width="1.5" />

  <!-- Header -->
  <rect x="20" y="22" width="180" height="32" rx="6" fill="${TOKENS.primary}" />
  <text x="110" y="43.5" text-anchor="middle" class="t-badge" font-size="16">Bản vẽ kỹ thuật</text>

  <rect x="510" y="22" width="310" height="32" rx="6" fill="${TOKENS.passSoft}" stroke="${TOKENS.pass}" stroke-width="1.3" />
  <text x="665" y="43.5" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.pass}">Header 40-pin BCM + MIPI CSI-2</text>

  <text x="20" y="80" class="t-title" font-size="22">Sơ Đồ Chân Raspberry Pi 4 Model B (4GB RAM)</text>
  <text x="20" y="104" class="t-sub" font-size="16">Broadcom BCM2711 4 nhân 1.5GHz · Tách biệt CSI-2 (0 GPIO), SPI0 và I2S Full-Duplex</text>

  <!-- ==================== TOP-LEFT: OV5647 CAMERA ==================== -->
  <g id="card-ov5647">
    <rect x="20" y="118" width="270" height="324" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.primary}" stroke-width="1.8" />
    <rect x="20" y="118" width="270" height="38" rx="9" fill="${TOKENS.primary}" />
    <rect x="20" y="144" width="270" height="12" fill="${TOKENS.primary}" />
    <text x="32" y="143" class="t-badge" font-size="16">Camera OV5647 (MIPI CSI-2)</text>

    <rect x="32" y="166" width="42" height="36" rx="4" fill="#F1F5F9" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <circle cx="53" cy="184" r="10" fill="${TOKENS.ink}" />
    <circle cx="53" cy="184" r="4" fill="#38BDF8" />
    <text x="84" y="182" class="t-card-h" font-size="16">5MP · Ống kính 3.6mm</text>
    <text x="84" y="202" class="t-muted" font-size="16">Góc rộng 130°–160°</text>

    <line x1="30" y1="214" x2="280" y2="214" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="32" y="238" class="t-body" font-size="16">Cáp FFC: 15-pin CSI-2</text>
    <text x="32" y="262" class="t-body" font-size="16">Cổng cắm: CAMERA Pi 4B</text>
    <text x="32" y="286" class="t-pin" font-size="16" fill="${TOKENS.pass}">Chiếm 0 chân GPIO</text>

    <line x1="30" y1="300" x2="280" y2="300" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="32" y="324" class="t-pin" font-size="16" fill="${TOKENS.ink}">Mode khóa POV (4:3):</text>
    <text x="32" y="348" class="t-body" font-size="16">640×480 @ 58.9 FPS</text>
    <text x="32" y="372" class="t-body" font-size="16">hoặc 1296×972 @ 46 FPS</text>

    <rect x="30" y="384" width="250" height="46" rx="6" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1" />
    <text x="40" y="405" class="t-pin" font-size="16" fill="${TOKENS.primary}">dtoverlay=ov5647</text>
    <text x="40" y="424" class="t-body" font-size="16">Full FoV · DMA Zero-Copy</text>
  </g>

  <!-- ==================== BOTTOM-LEFT: INMP441 MIC ==================== -->
  <g id="card-mic">
    <rect x="20" y="454" width="270" height="250" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.pass}" stroke-width="1.8" />
    <rect x="20" y="454" width="270" height="38" rx="9" fill="${TOKENS.pass}" />
    <rect x="20" y="480" width="270" height="12" fill="${TOKENS.pass}" />
    <text x="32" y="479" class="t-badge" font-size="16">Micro INMP441 (I2S · 3.3V)</text>

    <circle cx="54" cy="518" r="18" fill="#1E293B" stroke="${TOKENS.pass}" stroke-width="1.8" />
    <circle cx="54" cy="518" r="5" fill="#94A3B8" />
    <text x="82" y="514" class="t-card-h" font-size="16">I2S Full-Duplex · 16 kHz</text>
    <text x="82" y="534" class="t-muted" font-size="16">L/R = GND · VDD = 3.3V</text>

    <line x1="30" y1="546" x2="280" y2="546" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="32" y="569" class="t-pin" font-size="16" fill="${TOKENS.pass}">BCLK = GPIO 18 (Pin 12)</text>
    <text x="32" y="593" class="t-pin" font-size="16" fill="${TOKENS.pass}">WS = GPIO 19 (Pin 35)</text>
    <text x="32" y="617" class="t-pin" font-size="16" fill="${TOKENS.pass}">DIN = GPIO 20 (Pin 38)</text>

    <rect x="30" y="632" width="250" height="60" rx="6" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="40" y="655" class="t-pin" font-size="16" fill="${TOKENS.accent}">Cảnh báo: Tối đa 3.6V</text>
    <text x="40" y="679" class="t-body" font-size="16">Cấp 3.3V (Pin 17) · Cấm 5V</text>
  </g>

  <!-- ==================== TOP-RIGHT: TFT ST7735 ==================== -->
  <g id="card-tft">
    <rect x="550" y="118" width="270" height="284" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.primary}" stroke-width="1.8" />
    <rect x="550" y="118" width="270" height="38" rx="9" fill="${TOKENS.primary}" />
    <rect x="550" y="144" width="270" height="12" fill="${TOKENS.primary}" />
    <text x="562" y="143" class="t-badge" font-size="16">TFT ST7735 1.44" (SPI0)</text>

    <rect x="560" y="166" width="34" height="36" rx="4" fill="#E2E8F0" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <rect x="565" y="171" width="24" height="26" rx="2" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1.2" />
    <text x="604" y="182" class="t-card-h" font-size="16">128×128 px · 65K</text>
    <text x="604" y="202" class="t-muted" font-size="16">Hardware SPI0 (spidev)</text>

    <line x1="560" y1="214" x2="810" y2="214" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="562" y="238" class="t-pin" font-size="16" fill="${TOKENS.primary}">SCLK = GPIO 11 (Pin 23)</text>
    <text x="562" y="262" class="t-pin" font-size="16" fill="${TOKENS.primary}">MOSI = GPIO 10 (Pin 19)</text>
    <text x="562" y="286" class="t-pin" font-size="16" fill="${TOKENS.ink}">CE0 = GPIO 8 (Pin 24)</text>
    <text x="562" y="310" class="t-pin" font-size="16" fill="${TOKENS.primary}">DC = 25 · RST = 27</text>

    <rect x="560" y="328" width="250" height="62" rx="6" fill="${TOKENS.primarySoft}" stroke="${TOKENS.primary}" stroke-width="1" />
    <text x="570" y="352" class="t-body" font-size="16">VCC, BLK: 3.3V · GND</text>
    <text x="570" y="376" class="t-muted" font-size="16">Tiếng Việt Unicode (Pillow)</text>
  </g>

  <!-- ==================== BOTTOM-RIGHT: MAX98357A SPEAKER ==================== -->
  <g id="card-spk">
    <rect x="550" y="414" width="270" height="290" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.accent}" stroke-width="1.8" />
    <rect x="550" y="414" width="270" height="38" rx="9" fill="${TOKENS.accent}" />
    <rect x="550" y="440" width="270" height="12" fill="${TOKENS.accent}" />
    <text x="562" y="439" class="t-badge" font-size="16">Loa MAX98357A (I2S · 5V)</text>

    <rect x="562" y="462" width="36" height="32" rx="4" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.5" />
    <circle cx="580" cy="478" r="8.5" fill="#FFFFFF" stroke="${TOKENS.ink}" stroke-width="1.4" />
    <circle cx="580" cy="478" r="3" fill="${TOKENS.ink}" />
    <text x="608" y="476" class="t-card-h" font-size="16">Amp Class-D 4Ω 3W</text>
    <text x="608" y="496" class="t-muted" font-size="16">Mặc định 30% + Jack 3.5mm</text>

    <line x1="560" y1="506" x2="810" y2="506" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="562" y="530" class="t-pin" font-size="16" fill="${TOKENS.accent}">BCLK = GPIO 18 (Pin 12)</text>
    <text x="562" y="554" class="t-pin" font-size="16" fill="${TOKENS.accent}">LRC = GPIO 19 (Pin 35)</text>
    <text x="562" y="578" class="t-pin" font-size="16" fill="${TOKENS.accent}">DOUT = GPIO 21 (Pin 40)</text>
    <text x="562" y="602" class="t-body" font-size="16">VIN = 5V (Pin 2/4) · GND</text>

    <rect x="560" y="618" width="250" height="76" rx="6" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="570" y="641" class="t-pin" font-size="16" fill="${TOKENS.accent}">Nguồn 5V tách biệt:</text>
    <text x="570" y="664" class="t-body" font-size="16">Gắn tụ lọc 1000µF/6.3V;</text>
    <text x="570" y="687" class="t-body" font-size="16">cấm nối 5V sang TFT/Mic.</text>
  </g>

  <!-- ==================== CENTER: RASPBERRY PI 4 MODEL B (4GB) ==================== -->
  <g id="center-sbc">
    <rect x="304" y="122" width="232" height="516" rx="10" fill="#FFFFFF" stroke="${TOKENS.ink}" stroke-width="2.4" />
    <rect x="304" y="122" width="232" height="54" rx="10" fill="${TOKENS.ink}" />
    <rect x="304" y="156" width="232" height="20" fill="${TOKENS.ink}" />
    <text x="420" y="146" text-anchor="middle" class="t-badge" font-size="16">RASPBERRY PI 4</text>
    <text x="420" y="168" text-anchor="middle" class="t-badge" font-size="16" fill="#BAE6FD">MODEL B (4GB RAM)</text>

    <rect x="314" y="184" width="212" height="82" rx="6" fill="#F1F5F9" stroke="${TOKENS.border}" stroke-width="1.4" />
    <text x="420" y="207" text-anchor="middle" class="t-card-h" font-size="16">BCM2711 · 4×1.5 GHz</text>
    <text x="420" y="231" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">4GB LPDDR4 · VideoCore VI</text>
    <text x="420" y="255" text-anchor="middle" class="t-muted" font-size="16">Wi-Fi 5GHz · BLE 5.0</text>

    <rect x="314" y="274" width="212" height="34" rx="6" fill="${TOKENS.passSoft}" stroke="${TOKENS.pass}" stroke-width="1.3" />
    <text x="420" y="296.5" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.pass}">IP: 192.168.4.1 / .local</text>

    <rect x="314" y="316" width="212" height="60" rx="5" fill="#F8FAFC" stroke="${TOKENS.primary}" stroke-width="1.1" />
    <text x="420" y="339" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.primary}">Cổng CAMERA CSI-2</text>
    <text x="420" y="363" text-anchor="middle" class="t-body" font-size="16">OV5647 · 0 chân GPIO</text>

    <rect x="314" y="384" width="212" height="60" rx="5" fill="#F8FAFC" stroke="${TOKENS.accent}" stroke-width="1.1" />
    <text x="420" y="407" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.accent}">Header 40-pin BCM</text>
    <text x="420" y="431" text-anchor="middle" class="t-body" font-size="16">SPI0 + I2S Full-Duplex</text>

    <rect x="314" y="452" width="212" height="84" rx="7" fill="${TOKENS.accentSoft}" stroke="${TOKENS.accent}" stroke-width="1.8" />
    <text x="420" y="476" text-anchor="middle" class="t-pin" font-size="16" fill="${TOKENS.accent}">BẢO VỆ LOGIC 3.3V</text>
    <text x="420" y="500" text-anchor="middle" class="t-card-h" font-size="16">GPIO BCM chỉ 3.3V</text>
    <text x="420" y="524" text-anchor="middle" class="t-body" font-size="16">Cấm đưa 5V vào GPIO</text>

    <rect x="314" y="544" width="212" height="84" rx="6" fill="#F8FAFC" stroke="${TOKENS.ink}" stroke-width="1.2" />
    <text x="420" y="568" text-anchor="middle" class="t-card-h" font-size="16">Kiến trúc AI Biên Kép</text>
    <text x="420" y="592" text-anchor="middle" class="t-muted" font-size="16">WS :81 Streamer +</text>
    <text x="420" y="616" text-anchor="middle" class="t-muted" font-size="16">On-Board ONNX ARM64</text>

    <rect x="304" y="646" width="232" height="58" rx="8" fill="${TOKENS.surface}" stroke="${TOKENS.ink}" stroke-width="1.5" />
    <text x="420" y="670" text-anchor="middle" class="t-card-h" font-size="16">Powerbank USB-C 5V/3A</text>
    <text x="420" y="693" text-anchor="middle" class="t-body" font-size="16">Đeo hông · Tản nhiệt nhôm</text>
  </g>

  <!-- ==================== ORTHOGONAL BUS ROUTING WIRES ==================== -->
  <path d="M 290 250 L 297 250 L 297 338 L 304 338" fill="none" stroke="${TOKENS.primary}" stroke-width="2.4" marker-end="url(#arrowPrimary)" />
  <circle cx="290" cy="250" r="3.5" fill="${TOKENS.primary}" />

  <path d="M 290 582 L 297 582 L 297 410 L 304 410" fill="none" stroke="${TOKENS.pass}" stroke-width="2.4" marker-end="url(#arrowPass)" />
  <circle cx="290" cy="582" r="3.5" fill="${TOKENS.pass}" />

  <path d="M 536 400 L 543 400 L 543 264 L 550 264" fill="none" stroke="${TOKENS.primary}" stroke-width="2.4" marker-end="url(#arrowPrimary)" />
  <circle cx="536" cy="400" r="3.5" fill="${TOKENS.primary}" />

  <path d="M 536 426 L 543 426 L 543 554 L 550 554" fill="none" stroke="${TOKENS.accent}" stroke-width="2.4" marker-end="url(#arrowAccent)" />
  <circle cx="536" cy="426" r="3.5" fill="${TOKENS.accent}" />

  <!-- ==================== FOOTER STRIP ==================== -->
  <g id="footer-notes">
    <rect x="20" y="716" width="800" height="100" rx="9" fill="${TOKENS.surface}" stroke="${TOKENS.border}" stroke-width="1.4" />

    <text x="34" y="742" class="t-card-h" font-size="16" fill="${TOKENS.pass}">1. Mạng &amp; Dịch vụ</text>
    <text x="34" y="768" class="t-body" font-size="16">• Hotspot 5GHz: 192.168.4.1</text>
    <text x="34" y="794" class="t-body" font-size="16">• mDNS: signcam.local</text>

    <line x1="278" y1="728" x2="278" y2="804" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="292" y="742" class="t-card-h" font-size="16" fill="${TOKENS.accent}">2. Công thái học &amp; An toàn</text>
    <text x="292" y="768" class="t-body" font-size="16">• Split-Wearable (&lt;35g mũ)</text>
    <text x="292" y="794" class="t-body" font-size="16">• Nguồn USB-C PD 5V / 3A</text>

    <line x1="556" y1="728" x2="556" y2="804" stroke="${TOKENS.border}" stroke-width="1" />

    <text x="570" y="742" class="t-card-h" font-size="16" fill="${TOKENS.primary}">3. Cấu hình Bookworm</text>
    <text x="570" y="768" class="t-body" font-size="16">• dtoverlay=ov5647</text>
    <text x="570" y="794" class="t-body" font-size="16">• spi=on · i2s=on</text>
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
