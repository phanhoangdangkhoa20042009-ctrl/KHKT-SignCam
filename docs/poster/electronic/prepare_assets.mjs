/**
 * Prepare compressed JPEG assets (<= 2000 px long edge, JPEG quality 85%)
 * in docs/poster/electronic/assets/ without modifying any original poster files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTER_DIR = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(__dirname, 'assets');
const FONTS_DIR = path.join(POSTER_DIR, 'fonts');
const CHARTS_DIR = path.join(POSTER_DIR, 'charts');
const SHOTS_DIR = path.join(POSTER_DIR, 'screenshots');
const VENV_PY = path.resolve(POSTER_DIR, '..', '..', '.venv', 'Scripts', 'python.exe');

fs.mkdirSync(ASSETS_DIR, { recursive: true });

// 1. Create a jargon-free, palette-harmonized SVG copy of ANH-01 in memory and render to PNG via Chromium
let svg = fs.readFileSync(path.join(CHARTS_DIR, 'ANH-01.svg'), 'utf8');

// Replace technical bus jargon with plain Vietnamese (while keeping real hardware model names)
const replacements = [
  ['#FAF7F0', '#F8FAFF'],
  ['#0E7490', '#2563EB'],
  ['#1F3A5F', '#1E3A8A'],
  ['#ECFEFF', '#EFF6FF'],
  ['#C2410C', '#0284C7'],
  ['#FFF7ED', '#F0F9FF'],
  ['Kiến trúc Split-Wearable (&lt; 35g trên vành mũ) · Hộp Raspberry Pi 4B + nguồn 5V/3A đeo hông',
   'Thiết kế đeo tách khối (&lt; 35g trên vành mũ) · Hộp Raspberry Pi 4B + nguồn 5V/3A đeo hông'],
  ['Cáp âm vành (SPI · I2S)', 'Dây tín hiệu âm vành mũ'],
  ['OV5647 Full FoV 4:3 (58.9fps)', 'OV5647 Góc rộng 4:3 (58,9fps)'],
  ['5MP 3.6mm · MIPI CSI-2', '5MP góc rộng 3,6mm · CSI-2'],
  ['640×480@58.9fps Full FoV', '640×480 @ 58,9fps · Full FoV'],
  ['1.44&quot; · 128×128 · SPI0', '1,44 inch · Chữ tiếng Việt'],
  ['Mặt trước · Nguồn 3.3V', 'Hiển thị cho người đối diện'],
  ['I2S Full-Duplex · 3.3V', 'Thu lời nói định hướng'],
  ['Vành trước · Cấm 5V', 'Gắn vành trước · Nguồn 3,3V'],
  ['I2S · Class-D 4Ω 3W', 'Đọc giọng nói tiếng Việt 3W'],
  ['Bên hông · Nguồn 5V riêng', 'Gắn bên hông · Âm thanh rõ'],
  ['BCM2711 · 4GB RAM', 'Máy tính nhúng 4GB RAM'],
  ['Đeo hông · Wi-Fi 5GHz', 'Hộp đeo hông · Wi-Fi 5GHz'],
  ['Split-Wearable (&lt;35g mũ)', 'Đeo tách khối (&lt;35g trên mũ)'],
  ['Ghi hình POV &amp; Đối diện', 'Camera hai góc nhìn'],
  ['OV5647 CSI-2 640×480 @ 58.9fps', 'OV5647 640×480 @ 58,9fps'],
  ['Âm thanh I2S Full-Duplex', 'Âm thanh hai chiều rõ nét'],
  ['INMP441 (3.3V) &amp; MAX98357A (5V)', 'Micro INMP441 &amp; Loa MAX98357A'],
  ['Xử lý cục bộ trên thiết bị', 'Xử lý cục bộ · Bảo vệ riêng tư'],
];
for (const [from, to] of replacements) {
  svg = svg.replaceAll(from, to);
}

// Inline local Be Vietnam Pro fonts into HTML wrapper so Chromium renders crisp Vietnamese diacritics
const fontFiles = [
  ['BeVietnamPro-Regular.ttf', 400],
  ['BeVietnamPro-Medium.ttf', 500],
  ['BeVietnamPro-Bold.ttf', 700],
  ['BeVietnamPro-ExtraBold.ttf', 800],
];
const fontCss = fontFiles.map(([fname, weight]) => {
  const b64 = fs.readFileSync(path.join(FONTS_DIR, fname)).toString('base64');
  return `@font-face { font-family: 'Be Vietnam Pro'; font-weight: ${weight}; src: url(data:font/ttf;base64,${b64}) format('truetype'); }`;
}).join('\n');

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
${fontCss}
* { margin:0; padding:0; box-sizing:border-box; }
body { width: 960px; height: 720px; overflow: hidden; background: #F8FAFF; }
svg { display: block; width: 960px; height: 720px; }
</style></head><body>${svg}</body></html>`;

const tmpAnh01Png = path.join(ASSETS_DIR, '_tmp_anh01.png');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 }, deviceScaleFactor: 2 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: tmpAnh01Png, type: 'png' });
} finally {
  await browser.close();
}

// 2. Compress ANH-01 and screenshots ANH-03, ANH-04, ANH-05 to JPEG ~85%, long edge <= 1600 px
const pyScript = `
import os, json
from PIL import Image

assets = r"${ASSETS_DIR}"
shots = r"${SHOTS_DIR}"
jobs = [
    (os.path.join(assets, "_tmp_anh01.png"), os.path.join(assets, "anh-01-mu-signcam.jpg"), 1600, 86),
    (os.path.join(shots, "ANH-03.png"), os.path.join(assets, "anh-03-pov.jpg"), 1500, 85),
    (os.path.join(shots, "ANH-04.png"), os.path.join(assets, "anh-04-robot.jpg"), 1500, 85),
    (os.path.join(shots, "ANH-05.png"), os.path.join(assets, "anh-05-khiemthi.jpg"), 1500, 85),
]
meta = {}
for src, dst, max_edge, q in jobs:
    im = Image.open(src).convert("RGB")
    w, h = im.size
    if max(w, h) > max_edge:
        scale = max_edge / float(max(w, h))
        im = im.resize((int(round(w * scale)), int(round(h * scale))), Image.Resampling.LANCZOS)
    im.save(dst, format="JPEG", quality=q, optimize=True, subsampling=1)
    kb = os.path.getsize(dst) / 1024.0
    meta[os.path.basename(dst)] = {"width": im.size[0], "height": im.size[1], "kb": round(kb, 1)}
    print(f"{os.path.basename(dst)}: {im.size[0]}x{im.size[1]} ({kb:.1f} KB)")

with open(os.path.join(assets, "assets_manifest.json"), "w", encoding="utf-8") as f:
    json.dump(meta, f, indent=2)
`;

execFileSync(VENV_PY, ['-c', pyScript], { stdio: 'inherit' });
fs.unlinkSync(tmpAnh01Png);
console.log('Assets prepared successfully.');
