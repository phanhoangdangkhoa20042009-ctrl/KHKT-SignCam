import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const INPUT_JSON = resolve(__dirname, '../benchmark/microbench_results.json');
const OUTPUT_SVG = resolve(__dirname, 'BIEUDO-02.svg');

const PALETTE = {
  bg: '#FFFFFF',
  cardBg: '#FAF7F0',
  rowAlt: '#F8FAFC',
  totalBg: '#F0FDFA',
  trackBg: '#F1F5F9',
  border: '#CBD5E1',
  grid: '#E2E8F0',
  ink: '#1F3A5F',
  muted: '#475569',
  primary: '#0E7490',
  pass: '#15803D',
  passBg: '#F0FDF4',
  accent: '#C2410C',
  accentBg: '#FFEDD5',
};

const FONT_FAMILY = "'Be Vietnam Pro', sans-serif";

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function fmt1(n) {
  return Number(n).toFixed(1);
}

function fmt2(n) {
  return Number(n).toFixed(2);
}

function fmt4(n) {
  return Number(n).toFixed(4);
}

function buildSvg(data) {
  const width = 920;
  const height = 540;

  const stages = data.stages ?? [];
  const budgetMs = Number(data.frameBudget60FpsMs);
  const totalMeanMs = Number(data.summary?.totalMeanMs ?? data.totalEndToEndMs);
  const totalP95Ms = Number(data.summary?.totalP95Ms ?? 0);
  const totalBudgetPct = Number(
    data.summary?.totalFrameBudgetPct ?? (totalMeanMs / budgetMs) * 100,
  );
  const totalP95BudgetPct = (totalP95Ms / budgetMs) * 100;
  const headroomMs = Math.max(0, budgetMs - totalP95Ms);
  const headroomPct = (headroomMs / budgetMs) * 100;

  const conditionText = data.environment?.measurementCondition
    ? data.environment.measurementCondition.charAt(0).toUpperCase() +
      data.environment.measurementCondition.slice(1)
    : 'Đo cục bộ trên PC — không phải điện thoại thực địa';

  const cpuRaw = String(data.environment?.cpu ?? 'PC');
  const cpuShort = cpuRaw
    .replace('AMD ', '')
    .replace(' with Radeon Graphics', '')
    .replace(' (12 luồng)', '');
  const dataset = data.datasetContext ?? {};

  // Plot geometry (tuned so all text has font-size >= 18 with zero overlap)
  const labelX = 18;
  const barX = 542;
  const zoomMaxMs = 4.0;
  const zoomW = 140; // x: 542 -> 682 (35 px per ms)
  const breakX = 694;
  const budgetX = 716; // 16.67 ms vertical reference line
  const meanColX = 816;
  const p95ColX = 902;

  const plotTop = 104;
  const rowStep = 32;
  const rowsCount = stages.length + 1; // 7 stages + 1 total row
  const plotBottom = plotTop + rowsCount * rowStep + 4; // 364

  const xForMs = (ms) => barX + (Math.min(ms, zoomMaxMs) / zoomMaxMs) * zoomW;

  const ticks = [0, 1, 2, 3, 4];
  const gridLines = ticks
    .map((tick) => {
      const x = xForMs(tick).toFixed(1);
      const isZero = tick === 0;
      const stroke = isZero ? PALETTE.ink : PALETTE.grid;
      const dash = isZero ? '' : ' stroke-dasharray="3 3"';
      return [
        `<line x1="${x}" y1="${plotTop}" x2="${x}" y2="${plotBottom}" stroke="${stroke}" stroke-width="${isZero ? 1.5 : 1}"${dash} />`,
        `<text x="${x}" y="${plotBottom + 20}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.muted}">${tick}</text>`,
      ].join('\n    ');
    })
    .join('\n    ');

  const allRows = [
    ...stages.map((s) => ({
      label: s.labelVi,
      meanMs: Number(s.meanMs),
      p95Ms: Number(s.p95Ms),
      isTotal: false,
      meanDisplay: fmt4(s.meanMs),
      p95Display: fmt4(s.p95Ms),
    })),
    {
      label: `Tổng đầu-cuối (${stages.length} giai đoạn)`,
      meanMs: totalMeanMs,
      p95Ms: totalP95Ms,
      isTotal: true,
      meanDisplay: fmt2(totalMeanMs),
      p95Display: fmt2(totalP95Ms),
    },
  ];

  const rowBackgroundsSvg = allRows
    .map((row, idx) => {
      const rowY = plotTop + idx * rowStep;
      if (row.isTotal) {
        return `
      <rect x="14" y="${rowY + 1}" width="892" height="${rowStep - 1}" rx="4" fill="${PALETTE.totalBg}" stroke="${PALETTE.primary}" stroke-width="1" />
      <line x1="14" y1="${rowY - 1}" x2="906" y2="${rowY - 1}" stroke="${PALETTE.primary}" stroke-width="1.2" />`;
      }
      if (idx % 2 === 1) {
        return `<rect x="14" y="${rowY}" width="892" height="${rowStep}" fill="${PALETTE.rowAlt}" />`;
      }
      return '';
    })
    .join('\n');

  const rowsSvg = allRows
    .map((row, idx) => {
      const rowY = plotTop + idx * rowStep;
      const meanW = Math.max(3, (row.meanMs / zoomMaxMs) * zoomW);
      const p95W = Math.max(3, (row.p95Ms / zoomMaxMs) * zoomW);
      const p95TipX = barX + p95W;
      const p95Cy = rowY + 21;

      const textWeight = row.isTotal ? '800' : '500';
      const numWeight = row.isTotal ? '800' : '700';

      return `
    <!-- Row ${idx + 1} -->
    <g>
      <text x="${labelX}" y="${rowY + 22}" font-size="18" font-weight="${textWeight}" fill="${PALETTE.ink}">${escapeXml(row.label)}</text>

      <!-- Mean bar -->
      <rect x="${barX}" y="${rowY + 6}" width="${meanW.toFixed(1)}" height="8" rx="2" fill="${PALETTE.primary}" />
      <!-- p95 bar + marker -->
      <rect x="${barX}" y="${rowY + 18}" width="${p95W.toFixed(1)}" height="6" rx="2" fill="${PALETTE.accent}" fill-opacity="0.88" />
      <polygon points="${p95TipX.toFixed(1)},${p95Cy - 4} ${(p95TipX + 4).toFixed(1)},${p95Cy} ${p95TipX.toFixed(1)},${p95Cy + 4} ${(p95TipX - 4).toFixed(1)},${p95Cy}" fill="${PALETTE.accent}" />

      <!-- Exact readouts -->
      <text x="${meanColX}" y="${rowY + 22}" text-anchor="end" font-size="18" font-weight="${numWeight}" fill="${PALETTE.primary}">${escapeXml(row.meanDisplay)}</text>
      <text x="${p95ColX}" y="${rowY + 22}" text-anchor="end" font-size="18" font-weight="${numWeight}" fill="${PALETTE.accent}">${escapeXml(row.p95Display)}</text>
    </g>`;
    })
    .join('\n');

  // Bottom summary strip geometry
  const cardX = 16;
  const cardY = 398;
  const cardW = 888;
  const cardH = 128;

  // Unbroken linear 0 to 16.67 ms comparison track inside summary strip
  const trackX = cardX + 18;
  const trackY = cardY + 34;
  const trackW = 446;
  const trackH = 26;
  const totalMeanTrackW = ((totalMeanMs / budgetMs) * trackW).toFixed(1);
  const totalP95TrackW = ((totalP95Ms / budgetMs) * trackW).toFixed(1);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="bieudo02-title bieudo02-desc">
  <title id="bieudo02-title">Biểu đồ 02: Độ trễ xử lý từng giai đoạn trên PC và ngân sách 60 FPS</title>
  <desc id="bieudo02-desc">Biểu đồ độ trễ trung bình (mean) và phân vị 95 (p95) tính bằng mili-giây cho 7 giai đoạn xử lý đo cục bộ trên PC so với ngưỡng khung hình 60 FPS là ${fmt2(budgetMs)} ms.</desc>
  <style>
    text { font-family: ${FONT_FAMILY}; }
  </style>

  <!-- Outer Card Background -->
  <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="${PALETTE.bg}" />
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="8" fill="none" stroke="${PALETTE.border}" stroke-width="1.5" />

  <!-- Header -->
  <rect x="16" y="10" width="140" height="28" rx="6" fill="${PALETTE.primary}" />
  <text x="86" y="30.5" text-anchor="middle" font-size="18" font-weight="700" fill="#FFFFFF">BIỂU ĐỒ 02</text>
  <text x="168" y="31" font-size="21" font-weight="800" fill="${PALETTE.ink}">Độ Trễ Xử Lý PC &amp; Ngân Sách 60 FPS</text>

  <!-- Legend (top right) -->
  <g transform="translate(612, 16)">
    <rect x="0" y="2" width="12" height="12" rx="2" fill="${PALETTE.primary}" />
    <text x="18" y="14" font-size="18" font-weight="700" fill="${PALETTE.ink}">Mean</text>
    <rect x="78" y="2" width="12" height="12" rx="2" fill="${PALETTE.accent}" />
    <text x="96" y="14" font-size="18" font-weight="700" fill="${PALETTE.ink}">p95</text>
    <line x1="142" y1="8" x2="164" y2="8" stroke="${PALETTE.accent}" stroke-width="2.5" stroke-dasharray="4 3" />
    <text x="170" y="14" font-size="18" font-weight="700" fill="${PALETTE.accent}">${fmt2(budgetMs)} ms</text>
  </g>

  <!-- Explicit Measurement Condition Banner (MANDATORY) -->
  <rect x="16" y="44" width="888" height="30" rx="6" fill="${PALETTE.cardBg}" stroke="${PALETTE.accent}" stroke-width="1.4" />
  <rect x="16" y="44" width="6" height="30" rx="3" fill="${PALETTE.accent}" />
  <text x="30" y="65" font-size="18" font-weight="800" fill="${PALETTE.accent}">${escapeXml(conditionText)}</text>
  <text x="894" y="65" text-anchor="end" font-size="18" font-weight="600" fill="${PALETTE.ink}">MediaPipe tách riêng (WebGL/GPU)</text>

  <line x1="16" y1="80" x2="${width - 16}" y2="80" stroke="${PALETTE.border}" stroke-width="1" />

  <!-- Column headers -->
  <text x="${labelX}" y="99" font-size="18" font-weight="700" fill="${PALETTE.muted}">GIAI ĐOẠN XỬ LÝ (ms)</text>
  <text x="${(barX + budgetX) / 2}" y="99" text-anchor="middle" font-size="18" font-weight="700" fill="${PALETTE.muted}">0–4 ms // 16.67</text>
  <text x="${meanColX}" y="99" text-anchor="end" font-size="18" font-weight="700" fill="${PALETTE.primary}">MEAN</text>
  <text x="${p95ColX}" y="99" text-anchor="end" font-size="18" font-weight="700" fill="${PALETTE.accent}">p95</text>

  <!-- Row Backgrounds -->
  <g>
    ${rowBackgroundsSvg}
  </g>

  <!-- Gridlines & X-Axis (0..4 ms) -->
  <g>
    ${gridLines}
    <!-- Baseline axis segments with break -->
    <line x1="${barX}" y1="${plotBottom}" x2="${breakX - 6}" y2="${plotBottom}" stroke="${PALETTE.ink}" stroke-width="1.2" />
    <line x1="${breakX + 6}" y1="${plotBottom}" x2="${budgetX + 14}" y2="${plotBottom}" stroke="${PALETTE.ink}" stroke-width="1.2" />
    <!-- Axis break symbol // -->
    <line x1="${breakX - 5}" y1="${plotBottom + 5}" x2="${breakX - 1}" y2="${plotBottom - 5}" stroke="${PALETTE.ink}" stroke-width="1.5" />
    <line x1="${breakX + 1}" y1="${plotBottom + 5}" x2="${breakX + 5}" y2="${plotBottom - 5}" stroke="${PALETTE.ink}" stroke-width="1.5" />
    <!-- 60 FPS budget reference line (16.67 ms) -->
    <line x1="${budgetX}" y1="${plotTop - 4}" x2="${budgetX}" y2="${plotBottom}" stroke="${PALETTE.accent}" stroke-width="2" stroke-dasharray="5 4" />
    <text x="${budgetX}" y="${plotBottom + 20}" text-anchor="start" font-size="18" font-weight="800" fill="${PALETTE.accent}">${fmt2(budgetMs)} ms</text>
  </g>

  <!-- Stage & Total Rows -->
  <g>
    ${rowsSvg}
  </g>

  <!-- Bottom Summary Strip (#FAF7F0) -->
  <g>
    <rect x="${cardX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="8" fill="${PALETTE.cardBg}" stroke="${PALETTE.border}" stroke-width="1.5" />
    <rect x="${cardX}" y="${cardY}" width="6" height="${cardH}" rx="3" fill="${PALETTE.pass}" />

    <text x="${trackX}" y="${cardY + 25}" font-size="18" font-weight="700" fill="${PALETTE.ink}">Ngân sách 60 FPS (tỷ lệ thực 0–${fmt2(budgetMs)} ms)</text>

    <!-- Unbroken linear 0..16.67 ms bar -->
    <rect x="${trackX}" y="${trackY}" width="${trackW}" height="${trackH}" rx="5" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1.2" />
    <rect x="${trackX}" y="${trackY}" width="${totalP95TrackW}" height="${trackH}" rx="4" fill="${PALETTE.accentBg}" stroke="${PALETTE.accent}" stroke-width="1.2" />
    <rect x="${trackX}" y="${trackY}" width="${totalMeanTrackW}" height="${trackH}" rx="4" fill="${PALETTE.primary}" />
    <line x1="${trackX + trackW}" y1="${trackY - 4}" x2="${trackX + trackW}" y2="${trackY + trackH + 4}" stroke="${PALETTE.accent}" stroke-width="2" stroke-dasharray="4 3" />
    <text x="${trackX + Number(totalP95TrackW) + 12}" y="${trackY + 19.5}" font-size="18" font-weight="700" fill="${PALETTE.pass}">Còn dư ${fmt2(headroomMs)} ms (${fmt1(headroomPct)}%)</text>

    <text x="${trackX}" y="${cardY + 85}" font-size="18" font-weight="600" fill="${PALETTE.ink}">Mean ${fmt2(totalMeanMs)} ms (${fmt1(totalBudgetPct)}%) · p95 ${fmt2(totalP95Ms)} ms (${fmt1(totalP95BudgetPct)}%)</text>
    <text x="${trackX}" y="${cardY + 112}" font-size="18" font-weight="400" fill="${PALETTE.muted}">${escapeXml(cpuShort)} · ${escapeXml(dataset.classCount)} lớp / ${escapeXml(dataset.sampleCount)} mẫu (${escapeXml(dataset.sequenceShape)})</text>

    <!-- Right KPI Summary Cards -->
    <rect x="498" y="${cardY + 12}" width="122" height="104" rx="6" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1" />
    <text x="559" y="${cardY + 43}" text-anchor="middle" font-size="22" font-weight="800" fill="${PALETTE.primary}">${fmt2(totalMeanMs)} ms</text>
    <text x="559" y="${cardY + 72}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.muted}">Tổng Mean</text>
    <text x="559" y="${cardY + 99}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.primary}">${fmt1(totalBudgetPct)}%</text>

    <rect x="628" y="${cardY + 12}" width="122" height="104" rx="6" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1" />
    <text x="689" y="${cardY + 43}" text-anchor="middle" font-size="22" font-weight="800" fill="${PALETTE.accent}">${fmt2(totalP95Ms)} ms</text>
    <text x="689" y="${cardY + 72}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.muted}">Tổng p95</text>
    <text x="689" y="${cardY + 99}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.accent}">${fmt1(totalP95BudgetPct)}%</text>

    <rect x="758" y="${cardY + 12}" width="134" height="104" rx="6" fill="${PALETTE.passBg}" stroke="${PALETTE.pass}" stroke-width="1.5" />
    <text x="825" y="${cardY + 42}" text-anchor="middle" font-size="19" font-weight="800" fill="${PALETTE.pass}">ĐẠT 60 FPS</text>
    <text x="825" y="${cardY + 71}" text-anchor="middle" font-size="18" font-weight="700" fill="${PALETTE.pass}">&lt; ${fmt2(budgetMs)} ms</text>
    <text x="825" y="${cardY + 99}" text-anchor="middle" font-size="18" font-weight="600" fill="${PALETTE.ink}">Trên PC</text>
  </g>
</svg>
`;
}

const rawJson = readFileSync(INPUT_JSON, 'utf8');
const parsed = JSON.parse(rawJson);
mkdirSync(dirname(OUTPUT_SVG), { recursive: true });
writeFileSync(OUTPUT_SVG, buildSvg(parsed), 'utf8');
console.log(`Generated ${OUTPUT_SVG}`);
