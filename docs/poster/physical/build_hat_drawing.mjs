/**
 * New SignCam hat design drawing (split-wearable version) with REAL component photos.
 * Output: docs/poster/physical/assets/hat_design.png (3200 x 2200 px)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.resolve(__dirname, '..', 'fonts');
const PARTS = path.join(__dirname, 'assets', 'parts');
const OUT = path.join(__dirname, 'assets', 'hat_design.png');

const b64 = (p, mime) => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
const font = (f, w) => `@font-face{font-family:'BVP';font-weight:${w};src:url(${b64(path.join(FONTS, f), 'font/ttf')})}`;
const P = {
  cam: b64(path.join(PARTS, 'cam.jpg'), 'image/jpeg'),
  tft: b64(path.join(PARTS, 'tft.jpg'), 'image/jpeg'),
  mic: b64(path.join(PARTS, 'mic.jpg'), 'image/jpeg'),
  amp: b64(path.join(PARTS, 'amp.jpg'), 'image/jpeg'),
};

// Callout card: number badge + real photo (or icon) + title + one-line role
function card(x, y, n, color, title, line1, line2, img) {
  const photo = img
    ? `<rect x="${x + 18}" y="${y + 18}" width="150" height="150" rx="14" fill="#fff" stroke="#BFDBFE" stroke-width="3"/>
       <image href="${img}" x="${x + 24}" y="${y + 24}" width="138" height="138" preserveAspectRatio="xMidYMid meet"/>`
    : '';
  const tx = img ? x + 190 : x + 30;
  return `<g>
    <rect x="${x}" y="${y}" width="560" height="186" rx="22" fill="#fff" stroke="${color}" stroke-width="4"/>
    ${photo}
    <circle cx="${x + 2}" cy="${y + 2}" r="30" fill="${color}" stroke="#fff" stroke-width="5"/>
    <text x="${x + 2}" y="${y + 14}" text-anchor="middle" class="badge">${n}</text>
    <text x="${tx}" y="${y + 62}" class="ct" fill="${color}">${title}</text>
    <text x="${tx}" y="${y + 112}" class="cb">${line1}</text>
    <text x="${tx}" y="${y + 154}" class="cb">${line2}</text>
  </g>`;
}

const OX = 190, OY = 40; // figure offset into center column
const at = (x, y) => `${x + OX},${y + OY}`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1800 1100" width="1800" height="1100">
<defs>
  <style>
    ${font('BeVietnamPro-Regular.ttf', 400)}${font('BeVietnamPro-Bold.ttf', 700)}${font('BeVietnamPro-ExtraBold.ttf', 800)}
    text{font-family:'BVP',sans-serif}
    .badge{font-size:34px;font-weight:800;fill:#fff}
    .ct{font-size:31px;font-weight:800}
    .cb{font-size:26px;font-weight:400;fill:#0F172A}
    .lbl{font-size:26px;font-weight:700;fill:#1E3A8A}
    .zone{font-size:28px;font-weight:800;fill:#fff}
  </style>
  <marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 L9 5 L0 9 z" fill="#2563EB"/></marker>
  <linearGradient id="skin" x1="0" x2="1"><stop offset="0" stop-color="#F3D2B5"/><stop offset="1" stop-color="#E7B995"/></linearGradient>
</defs>
<rect width="1800" height="1100" fill="#F8FBFF"/>
<g transform="translate(${OX} ${OY})">
<!-- ===== PERSON (side view, facing left) ===== -->
<g id="person">
  <!-- torso -->
  <path d="M640 520 C700 505 780 505 830 530 C870 560 880 640 880 720 L880 1010 L600 1010 L600 700 C600 610 605 545 640 520 Z" fill="#2563EB" opacity="0.92"/>
  <!-- neck -->
  <path d="M700 450 L760 450 L770 530 L690 530 Z" fill="url(#skin)"/>
  <!-- head -->
  <ellipse cx="735" cy="370" rx="98" ry="112" fill="url(#skin)"/>
  <path d="M640 390 C630 405 628 425 640 432 L652 420 Z" fill="#E7B995"/>
  <circle cx="676" cy="362" r="7" fill="#0F172A"/>
  <ellipse cx="790" cy="380" rx="16" ry="26" fill="#E2B08C"/>
  <!-- arm + hands in front of chest (signing zone) -->
  <path d="M650 560 C610 610 590 660 585 720 C583 745 600 760 625 752 C640 700 660 650 690 610 Z" fill="#1E40AF"/>
  <path d="M600 735 C560 728 515 712 488 690 C474 678 482 660 500 664 C530 672 565 688 610 700 Z" fill="url(#skin)"/>
  <path d="M478 640 C470 615 486 600 500 612 L520 650 L510 690 C495 690 482 668 478 640 Z" fill="url(#skin)"/>
  <!-- belt -->
  <rect x="600" y="840" width="280" height="30" fill="#1E3A8A"/>
</g>

<!-- ===== CAP ===== -->
<g id="cap">
  <path d="M632 330 C640 248 700 210 760 214 C822 218 850 268 846 336 Z" fill="#1E3A8A"/>
  <path d="M640 332 C600 334 548 344 506 360 C496 366 502 378 514 377 C560 372 610 362 650 352 Z" fill="#0F2A6B"/>
  <path d="M640 334 L846 336" stroke="#93C5FD" stroke-width="5"/>
</g>

<!-- 1 camera at visor tip, angled down -->
<g>
  <rect x="510" y="374" width="44" height="34" rx="8" fill="#0F172A" transform="rotate(35 532 391)"/>
  <circle cx="530" cy="400" r="11" fill="#38BDF8"/>
  <path d="M528 410 L430 700 L640 700 Z" fill="#0EA5E9" opacity="0.16" stroke="#0EA5E9" stroke-width="3" stroke-dasharray="10 7"/>
</g>
<!-- 5 IR + status LED next to camera -->
<circle cx="566" cy="368" r="9" fill="#F43F5E" stroke="#fff" stroke-width="3"/>
<circle cx="586" cy="362" r="7" fill="#22C55E" stroke="#fff" stroke-width="3"/>
<!-- 2 screen on front of crown -->
<rect x="652" y="262" width="40" height="52" rx="6" fill="#fff" stroke="#0EA5E9" stroke-width="5" transform="rotate(-12 672 288)"/>
<!-- 3 mic on front rim -->
<circle cx="660" cy="344" r="11" fill="#22C55E" stroke="#fff" stroke-width="4"/>
<!-- 4 speaker at side of crown -->
<rect x="760" y="270" width="54" height="40" rx="10" fill="#F59E0B" stroke="#fff" stroke-width="4"/>

<!-- cable from cap down the back to waist unit -->
<path d="M846 330 C905 360 920 470 905 600 C895 700 900 790 880 850" fill="none" stroke="#0F172A" stroke-width="7" stroke-dasharray="16 9"/>
<!-- 6/7 waist unit -->
<rect x="860" y="810" width="120" height="110" rx="16" fill="#0F172A" stroke="#38BDF8" stroke-width="5"/>
<rect x="878" y="830" width="84" height="34" rx="6" fill="#16A34A"/>
<rect x="878" y="874" width="84" height="30" rx="6" fill="#F59E0B"/>


<!-- zone labels -->
<rect x="560" y="955" width="440" height="50" rx="25" fill="#0F766E"/>
<text x="780" y="991" text-anchor="middle" class="zone">ĐEO HÔNG: xử lý + pin</text>
</g>
<rect x="30" y="800" width="560" height="60" rx="30" fill="#0EA5E9"/>
<text x="310" y="842" text-anchor="middle" class="zone">TRÊN MŨ: cảm biến siêu nhẹ</text>
<path d="M40 905 L90 905" stroke="#0EA5E9" stroke-width="5" stroke-dasharray="10 7"/>
<text x="104" y="914" class="lbl">Vùng camera nhìn: bàn tay &amp; lối đi</text>
<path d="M40 965 L90 965" stroke="#0F172A" stroke-width="6" stroke-dasharray="14 8"/>
<text x="104" y="974" class="lbl">Dây nối mềm từ mũ xuống hộp đeo hông</text>
<path d="M40 1025 L90 1025" stroke="#7C3AED" stroke-width="5" stroke-dasharray="10 8"/>
<text x="104" y="1034" class="lbl">Kết nối không dây với điện thoại</text>

<!-- ===== CALLOUT CARDS with REAL photos ===== -->
${card(30, 40, 1, '#0284C7', 'Camera góc rộng 160°', 'Nhìn bàn tay khi ra ký hiệu', 'và quan sát lối đi phía trước', P.cam)}
${card(30, 260, 2, '#0EA5E9', 'Màn hình 1,44 inch', 'Hiện chữ tiếng Việt có dấu', 'cho người đối diện đọc', P.tft)}
${card(30, 480, 3, '#16A34A', 'Micro thu âm', 'Nghe lời người đối diện', 'để đổi thành chữ &amp; ký hiệu', P.mic)}
${card(1210, 40, 4, '#D97706', 'Loa nhỏ trên vành', 'Đọc to câu đã dịch', 'bằng giọng tiếng Việt', P.amp)}
${card(1210, 260, 5, '#E11D48', 'Đèn hồng ngoại &amp; đèn báo', 'Hỗ trợ camera khi trời tối,', 'báo trạng thái máy bằng màu', null)}
${card(1210, 480, 6, '#0F766E', 'Bộ xử lý AI đeo hông', 'Bản 1: ESP32-S3 (đã chạy thử)', 'Bản nâng cấp: Raspberry Pi 4', null)}
${card(1210, 700, 7, '#7C3AED', 'Điện thoại &amp; tai nghe', 'Kết nối WiFi / Bluetooth,', 'pin sạc USB-C 5V đeo hông', null)}

<!-- leader lines (figure coords shifted by OX/OY) -->
<polyline points="590,133 640,133 ${at(532, 395)}" fill="none" stroke="#0284C7" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="590,353 640,353 ${at(664, 300)}" fill="none" stroke="#0EA5E9" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="590,573 640,573 ${at(656, 358)}" fill="none" stroke="#16A34A" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="1210,133 1120,133 ${at(800, 270)}" fill="none" stroke="#D97706" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="1210,353 1080,353 ${at(592, 362)}" fill="none" stroke="#E11D48" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="1210,573 1190,573 ${at(982, 830)}" fill="none" stroke="#0F766E" stroke-width="4" marker-end="url(#ar)"/>
<polyline points="${at(985, 865)} 1210,793" fill="none" stroke="#7C3AED" stroke-width="5" stroke-dasharray="10 8" marker-end="url(#ar)"/>
</svg>`;

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#F8FBFF}svg{display:block}</style></head><body>${svg}</body></html>`;
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1800, height: 1100 }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: OUT });
} finally {
  await browser.close();
}
console.log('Hat design:', OUT);
