import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const OUTPUT_SVG = resolve(__dirname, 'BIEUDO-01.svg');

const PALETTE = {
  bg: '#FFFFFF',
  cardBg: '#FAF7F0',
  trackBg: '#F1F5F9',
  border: '#CBD5E1',
  grid: '#E2E8F0',
  ink: '#1F3A5F',
  muted: '#475569',
  primary: '#0E7490',
  pass: '#15803D',
  passBg: '#DCFCE7',
  accent: '#C2410C',
  accentBg: '#FFEDD5',
  primaryBg: '#E0F2FE',
};

const FONT_FAMILY = "'Be Vietnam Pro', sans-serif";

const METRICS = [
  {
    title: 'Kiểm định giải phẫu Robot 3D (Gate 4)',
    subtitle: '612 mẫu kiểm tra · 0 lỗi khớp & trục',
    achieved: 153,
    total: 153,
    pct: 100,
    ratioText: '153/153 pose đạt',
    pctText: '100%',
    color: PALETTE.pass,
    badgeBg: PALETTE.passBg,
  },
  {
    title: 'Giáo trình video VSL cốt lõi',
    subtitle: '24 bài học ngôn ngữ ký hiệu',
    achieved: 24,
    total: 24,
    pct: 100,
    ratioText: '24/24 bài học đạt',
    pctText: '100%',
    color: PALETTE.pass,
    badgeBg: PALETTE.passBg,
  },
  {
    title: 'Bộ kiểm thử tự động (Vitest)',
    subtitle: 'Kiểm thử đơn vị & tích hợp (137 tệp)',
    achieved: 1154,
    total: 1154,
    pct: 100,
    ratioText: '1.154/1.154 đạt',
    pctText: '100%',
    color: PALETTE.primary,
    badgeBg: PALETTE.primaryBg,
  },
  {
    title: 'Độ phủ vật thể hỗ trợ khiếm thị',
    subtitle: 'EfficientDet-Lite0 · vật thể sinh hoạt',
    achieved: 11,
    total: 20,
    pct: 55,
    ratioText: '11/20 nhóm đạt',
    pctText: '55%',
    color: PALETTE.accent,
    badgeBg: PALETTE.accentBg,
  },
];

const ROBOT_LIBRARY_STATS = [
  { value: '379', label: 'ký hiệu VSL', color: PALETTE.primary, width: 156 },
  { value: '3.032', label: 'khung khóa', color: PALETTE.ink, width: 156 },
  { value: '14.712', label: 'quaternion', color: PALETTE.ink, width: 156 },
  { value: '0', label: 'vi phạm ROM', color: PALETTE.pass, width: 164 },
  { value: '56 FPS', label: 'trình duyệt headless', color: PALETTE.accent, width: 224 },
];

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function buildSvg() {
  const width = 920;
  const height = 520;

  // Plot geometry (all text >= 18px)
  const labelX = 20;
  const barX = 406;
  const barW = 240;
  const barH = 28;
  const badgeX = barX + barW + 14; // 660
  const badgeW = 240; // 660 + 240 = 900
  const plotTop = 114;
  const plotBottom = 352;
  const rowStep = 60;
  const firstRowY = 122;

  const ticks = [0, 25, 50, 75, 100];

  const gridLines = ticks
    .map((tick) => {
      const x = (barX + (barW * tick) / 100).toFixed(1);
      const isZero = tick === 0;
      const stroke = isZero ? PALETTE.ink : PALETTE.grid;
      const dash = isZero ? '' : ' stroke-dasharray="4 4"';
      return [
        `<line x1="${x}" y1="${plotTop}" x2="${x}" y2="${plotBottom}" stroke="${stroke}" stroke-width="${isZero ? 1.5 : 1}"${dash} />`,
        `<text x="${x}" y="${plotBottom + 23}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.muted}">${tick}%</text>`,
      ].join('\n    ');
    })
    .join('\n    ');

  const bars = METRICS.map((item, idx) => {
    const rowY = firstRowY + idx * rowStep;
    const fillW = ((barW * item.pct) / 100).toFixed(1);
    const titleY = rowY + 14;
    const subY = rowY + 38;
    const barTop = rowY + 4;
    const badgeTop = rowY + 1;
    const badgeH = 34;
    const badgeTextY = badgeTop + 23;

    return `
    <!-- Row ${idx + 1}: ${escapeXml(item.title)} -->
    <g>
      <text x="${labelX}" y="${titleY}" font-size="18.5" font-weight="700" fill="${PALETTE.ink}">${escapeXml(item.title)}</text>
      <text x="${labelX}" y="${subY}" font-size="18" font-weight="400" fill="${PALETTE.muted}">${escapeXml(item.subtitle)}</text>

      <rect x="${barX}" y="${barTop}" width="${barW}" height="${barH}" rx="6" fill="${PALETTE.trackBg}" stroke="${PALETTE.border}" stroke-width="1" />
      <rect x="${barX}" y="${barTop}" width="${fillW}" height="${barH}" rx="6" fill="${item.color}" />

      <rect x="${badgeX}" y="${badgeTop}" width="${badgeW}" height="${badgeH}" rx="6" fill="${item.badgeBg}" stroke="${item.color}" stroke-width="1" />
      <text x="${badgeX + 10}" y="${badgeTextY}" font-size="18" font-weight="800" fill="${item.color}">${escapeXml(item.pctText)}</text>
      <text x="${badgeX + badgeW - 10}" y="${badgeTextY}" text-anchor="end" font-size="18" font-weight="600" fill="${PALETTE.ink}">${escapeXml(item.ratioText)}</text>
    </g>`;
  }).join('\n');

  // Robot 3D sub-caption card at bottom
  const cardX = 20;
  const cardY = 390;
  const cardW = 880;
  const cardH = 114;

  let curX = cardX + 14;
  const statCols = ROBOT_LIBRARY_STATS.map((stat, idx) => {
    const colLeft = curX;
    const cx = (colLeft + stat.width / 2).toFixed(1);
    curX += stat.width;
    const divider =
      idx > 0
        ? `<line x1="${colLeft.toFixed(1)}" y1="${cardY + 44}" x2="${colLeft.toFixed(1)}" y2="${cardY + 100}" stroke="${PALETTE.border}" stroke-width="1" />`
        : '';
    return `
      ${divider}
      <text x="${cx}" y="${cardY + 69}" text-anchor="middle" font-size="24" font-weight="800" fill="${stat.color}">${escapeXml(stat.value)}</text>
      <text x="${cx}" y="${cardY + 95}" text-anchor="middle" font-size="18" font-weight="500" fill="${PALETTE.muted}">${escapeXml(stat.label)}</text>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="bieudo01-title bieudo01-desc">
  <title id="bieudo01-title">Biểu đồ 01: Chỉ số kiểm chứng hệ thống và độ phủ dữ liệu đã đo</title>
  <desc id="bieudo01-desc">Biểu đồ thanh ngang trình bày các chỉ số kiểm định giải phẫu Robot 3D, giáo trình video VSL cốt lõi, bộ kiểm thử Vitest, độ phủ vật thể hỗ trợ khiếm thị và quy mô thư viện Robot 3D.</desc>
  <style>
    text { font-family: ${FONT_FAMILY}; }
  </style>

  <!-- Outer Card Background -->
  <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${PALETTE.bg}" />
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="8" fill="none" stroke="${PALETTE.border}" stroke-width="1.5" />

  <!-- Header -->
  <rect x="20" y="16" width="140" height="32" rx="6" fill="${PALETTE.primary}" />
  <text x="90" y="38.5" text-anchor="middle" font-size="18" font-weight="700" fill="#FFFFFF" letter-spacing="0.4">BIỂU ĐỒ 01</text>

  <text x="172" y="39.5" font-size="23" font-weight="800" fill="${PALETTE.ink}">Chỉ Số Kiểm Chứng Hệ Thống &amp; Độ Phủ Dữ Liệu</text>
  <text x="20" y="72" font-size="18" font-weight="500" fill="${PALETTE.muted}">Số liệu kiểm định đã đo trực tiếp trên hệ thống</text>

  <!-- Legend pills (right aligned) -->
  <g transform="translate(534, 56)">
    <rect x="0" y="1" width="14" height="14" rx="3" fill="${PALETTE.pass}" />
    <text x="20" y="15" font-size="18" font-weight="600" fill="${PALETTE.ink}">Đạt 100%</text>
    <rect x="120" y="1" width="14" height="14" rx="3" fill="${PALETTE.primary}" />
    <text x="140" y="15" font-size="18" font-weight="600" fill="${PALETTE.ink}">Kiểm thử</text>
    <rect x="236" y="1" width="14" height="14" rx="3" fill="${PALETTE.accent}" />
    <text x="256" y="15" font-size="18" font-weight="600" fill="${PALETTE.ink}">Độ phủ</text>
  </g>

  <line x1="20" y1="86" x2="${width - 20}" y2="86" stroke="${PALETTE.border}" stroke-width="1" />

  <!-- Column headers -->
  <text x="${labelX}" y="106" font-size="18" font-weight="700" fill="${PALETTE.muted}">HẠNG MỤC KIỂM ĐỊNH</text>
  <text x="${barX + barW / 2}" y="106" text-anchor="middle" font-size="18" font-weight="700" fill="${PALETTE.muted}">TỶ LỆ (%)</text>
  <text x="${badgeX + badgeW / 2}" y="106" text-anchor="middle" font-size="18" font-weight="700" fill="${PALETTE.muted}">KẾT QUẢ ĐÃ ĐO</text>

  <!-- Gridlines & X-Axis -->
  <g>
    ${gridLines}
  </g>

  <!-- Data Bars -->
  <g>
    ${bars}
  </g>

  <!-- Sub-caption Card: Quy mô thư viện Robot 3D -->
  <g>
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="8" fill="${PALETTE.cardBg}" stroke="${PALETTE.border}" stroke-width="1.5" />
    <rect x="${cardX}" y="${cardY}" width="6" height="${cardH}" rx="3" fill="${PALETTE.primary}" />
    <text x="${cardX + 18}" y="${cardY + 28}" font-size="18" font-weight="700" fill="${PALETTE.ink}">Quy mô thư viện chuyển động Robot 3D &amp; Hiệu năng kết xuất (đã đo)</text>
    ${statCols}
  </g>
</svg>
`;
}

mkdirSync(dirname(OUTPUT_SVG), { recursive: true });
writeFileSync(OUTPUT_SVG, buildSvg(), 'utf8');
console.log(`Generated ${OUTPUT_SVG}`);
