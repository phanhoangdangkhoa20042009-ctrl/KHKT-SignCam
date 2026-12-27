import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PALETTE = {
  bg: '#FAF7F0',
  card: '#FFFFFF',
  border: '#CBD5E1',
  ink: '#1F3A5F',
  muted: '#475569',
  primary: '#0E7490',
  primarySoft: '#ECFEFF',
  primaryBorder: '#A5F3FC',
  accent: '#C2410C',
  accentSoft: '#FFF7ED',
  accentBorder: '#FED7AA',
  pass: '#15803D',
  passSoft: '#F0FDF4',
  passBorder: '#BBF7D0',
  slateSoft: '#F1F5F9',
  danger: '#B91C1C',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
};

const FONT_STACK = "'Be Vietnam Pro', sans-serif";

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function svgShell(width, height, title, desc, styleRules, body) {
  // CSS rules set typography only (no `fill`), so XML `fill="..."` attributes always apply predictably.
  // Only weights 400, 500, 700, 800 are used to match local Be Vietnam Pro font faces.
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="svg-title svg-desc">
  <title id="svg-title">${esc(title)}</title>
  <desc id="svg-desc">${esc(desc)}</desc>
  <defs>
    <style>
      text { font-family: ${FONT_STACK}; }
${styleRules}
    </style>
    <marker id="arrow-primary" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${PALETTE.primary}" />
    </marker>
    <marker id="arrow-accent" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${PALETTE.accent}" />
    </marker>
    <marker id="arrow-pass" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${PALETTE.pass}" />
    </marker>
    <marker id="arrow-ink" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="${PALETTE.ink}" />
    </marker>
  </defs>
  <rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="${PALETTE.bg}" />
${body}
</svg>
`;
}

function linesText(x, y, lines, { lineHeight = 24, className = 'body', anchor = 'start', fill = PALETTE.ink } = {}) {
  const tspans = lines
    .map((line, idx) => `<tspan x="${x}" dy="${idx === 0 ? 0 : lineHeight}">${esc(line)}</tspan>`)
    .join('');
  return `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${className}" fill="${fill}">${tspans}</text>`;
}

function buildSodo01() {
  const width = 1120;
  const height = 830;

  const styleRules = `
      .title { font-size: 24px; font-weight: 800; }
      .subtitle { font-size: 20px; font-weight: 500; }
      .sec-title { font-size: 21px; font-weight: 700; }
      .card-title { font-size: 21px; font-weight: 700; }
      .body { font-size: 20px; font-weight: 400; }
      .muted { font-size: 20px; font-weight: 500; }
      .badge { font-size: 20px; font-weight: 700; }`;

  const steps = [
    {
      num: '1',
      title: 'Thu hình & âm thanh',
      lines: ['Camera 640×480 & micro', 'thu tín hiệu cục bộ'],
      color: PALETTE.primary,
      soft: PALETTE.primarySoft,
    },
    {
      num: '2',
      title: 'Kiểm soát & làm mượt',
      lines: ['Cân bằng ánh sáng,', 'lọc nhiễu rung tay'],
      color: PALETTE.primary,
      soft: PALETTE.primarySoft,
    },
    {
      num: '3',
      title: 'Tách khung góc nhìn',
      lines: ['21 khớp tay & vai/khuỷu', 'chuẩn hóa 162 chiều'],
      color: PALETTE.primary,
      soft: PALETTE.primarySoft,
    },
    {
      num: '4',
      title: 'Suy luận & quyết định',
      lines: ['Phân đoạn, đối sánh mẫu', '& lọc ngưỡng tin cậy'],
      color: PALETTE.accent,
      soft: PALETTE.accentSoft,
    },
    {
      num: '5',
      title: 'Ghép câu tiếng Việt',
      lines: ['Chuẩn hóa chuỗi ký hiệu', 'đúng ngữ pháp tiếng Việt'],
      color: PALETTE.pass,
      soft: PALETTE.passSoft,
    },
    {
      num: '6',
      title: 'Xuất đa phương thức',
      lines: ['Loa mũ/điện thoại, TFT', 'chữ lớn & Avatar 3D'],
      color: PALETTE.pass,
      soft: PALETTE.passSoft,
    },
  ];

  // 2x3 grid inside Luong 1 card (x=24..1096)
  const stepW = 326;
  const stepH = 124;
  const gapX = 28;
  const startX = 43;
  const row1Y = 188;
  const row2Y = 344;

  const stepBoxes = steps
    .map((step, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const sx = startX + col * (stepW + gapX);
      const sy = row === 0 ? row1Y : row2Y;
      const cx = sx + stepW / 2;

      const hArrow =
        col < 2
          ? `<line x1="${sx + stepW + 2}" y1="${sy + stepH / 2}" x2="${sx + stepW + gapX - 3}" y2="${sy + stepH / 2}" stroke="${PALETTE.primary}" stroke-width="2.4" marker-end="url(#arrow-primary)" />`
          : '';

      return `
      <rect x="${sx}" y="${sy}" width="${stepW}" height="${stepH}" rx="10" fill="${PALETTE.card}" stroke="${step.color}" stroke-width="1.8" />
      <rect x="${sx}" y="${sy}" width="${stepW}" height="38" rx="10" fill="${step.soft}" />
      <rect x="${sx}" y="${sy + 26}" width="${stepW}" height="12" fill="${step.soft}" />
      <circle cx="${sx + 24}" cy="${sy + 19}" r="13" fill="${step.color}" />
      <text x="${sx + 24}" y="${sy + 26}" text-anchor="middle" class="badge" fill="#FFFFFF">${step.num}</text>
      <text x="${sx + 48}" y="${sy + 26}" class="card-title" fill="${PALETTE.ink}">${esc(step.title)}</text>
      ${linesText(cx, sy + 68, step.lines, {
        lineHeight: 26,
        className: 'body',
        anchor: 'middle',
        fill: PALETTE.muted,
      })}
      ${hArrow}`;
    })
    .join('\n');

  // Step 3 bottom -> Step 4 top wrap arrow
  const step3Cx = startX + 2 * (stepW + gapX) + stepW / 2;
  const step4Cx = startX + stepW / 2;
  const wrapArrow = `<polyline points="${step3Cx},${row1Y + stepH} ${step3Cx},${row1Y + stepH + 16} ${step4Cx},${row1Y + stepH + 16} ${step4Cx},${row2Y - 4}" fill="none" stroke="${PALETTE.accent}" stroke-width="2.4" marker-end="url(#arrow-accent)" />`;

  const body = `
    <!-- Header -->
    <text x="24" y="38" class="title" fill="${PALETTE.ink}">KIẾN TRÚC GIAO TIẾP HAI CHIỀU &amp; ĐƯỜNG ỐNG 6 BƯỚC</text>
    <rect x="836" y="14" width="260" height="36" rx="18" fill="${PALETTE.passSoft}" stroke="${PALETTE.pass}" stroke-width="1.6" />
    <text x="966" y="39" text-anchor="middle" class="badge" fill="${PALETTE.pass}">100% XỬ LÝ CỤC BỘ</text>
    <text x="24" y="68" class="subtitle" fill="${PALETTE.muted}">Kết nối đồng thời người khiếm thính, người nghe và người khiếm thị trên thiết bị</text>

    <!-- Upper Panel: Luong 1 + 6-step pipeline -->
    <rect x="24" y="88" width="1072" height="398" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.border}" stroke-width="1.6" />
    <rect x="42" y="102" width="14" height="24" rx="4" fill="${PALETTE.primary}" />
    <text x="66" y="122" class="sec-title" fill="${PALETTE.ink}">LUỒNG 1: NGƯỜI KÝ HIỆU SANG NGƯỜI NGHE (ĐƯỜNG ỐNG 6 BƯỚC)</text>

    <rect x="42" y="138" width="504" height="34" rx="8" fill="${PALETTE.primarySoft}" stroke="${PALETTE.primaryBorder}" stroke-width="1.2" />
    <text x="294" y="162" text-anchor="middle" class="badge" fill="${PALETTE.primary}">ĐẦU VÀO: Camera OV5647 CSI-2 / Điện thoại</text>

    <rect x="572" y="138" width="504" height="34" rx="8" fill="${PALETTE.passSoft}" stroke="${PALETTE.passBorder}" stroke-width="1.2" />
    <text x="824" y="162" text-anchor="middle" class="badge" fill="${PALETTE.pass}">ĐẦU RA: Loa mũ · TFT ST7735 · Phụ đề lớn</text>

    ${stepBoxes}
    ${wrapArrow}

    <!-- Middle Panel: Luong 2 Return Path -->
    <rect x="24" y="502" width="1072" height="134" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.border}" stroke-width="1.6" />
    <rect x="42" y="514" width="14" height="24" rx="4" fill="${PALETTE.accent}" />
    <text x="66" y="534" class="sec-title" fill="${PALETTE.ink}">LUỒNG 2: NGƯỜI NGHE SANG NGƯỜI KÝ HIỆU (PHẢN HỒI HAI CHIỀU)</text>

    <rect x="43" y="548" width="326" height="74" rx="10" fill="${PALETTE.accentSoft}" stroke="${PALETTE.accent}" stroke-width="1.5" />
    <text x="206" y="575" text-anchor="middle" class="card-title" fill="${PALETTE.accent}">1. Thu giọng nói</text>
    <text x="206" y="604" text-anchor="middle" class="body" fill="${PALETTE.ink}">Micro INMP441 &amp; lọc ồn</text>

    <line x1="371" y1="585" x2="394" y2="585" stroke="${PALETTE.accent}" stroke-width="2.4" marker-end="url(#arrow-accent)" />

    <rect x="397" y="548" width="326" height="74" rx="10" fill="${PALETTE.primarySoft}" stroke="${PALETTE.primary}" stroke-width="1.5" />
    <text x="560" y="575" text-anchor="middle" class="card-title" fill="${PALETTE.primary}">2. Phân tích ngữ nghĩa</text>
    <text x="560" y="604" text-anchor="middle" class="body" fill="${PALETTE.ink}">Tách từ khóa VSL tiếng Việt</text>

    <line x1="725" y1="585" x2="748" y2="585" stroke="${PALETTE.accent}" stroke-width="2.4" marker-end="url(#arrow-accent)" />

    <rect x="751" y="548" width="326" height="74" rx="10" fill="${PALETTE.passSoft}" stroke="${PALETTE.pass}" stroke-width="1.5" />
    <text x="914" y="575" text-anchor="middle" class="card-title" fill="${PALETTE.pass}">3. Robot Avatar 3D</text>
    <text x="914" y="604" text-anchor="middle" class="body" fill="${PALETTE.ink}">379 ký hiệu &amp; phụ đề chữ lớn</text>

    <!-- Lower Panel: Blind Assist Path -->
    <rect x="24" y="650" width="1072" height="134" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.border}" stroke-width="1.6" />
    <rect x="42" y="662" width="14" height="24" rx="4" fill="${PALETTE.pass}" />
    <text x="66" y="682" class="sec-title" fill="${PALETTE.ink}">NHÁNH TRỢ NĂNG KHIẾM THỊ (RADAR 180° &amp; TÙY CHỌN MỞ RỘNG)</text>

    <rect x="43" y="696" width="326" height="74" rx="10" fill="${PALETTE.primarySoft}" stroke="${PALETTE.primary}" stroke-width="1.5" />
    <text x="206" y="723" text-anchor="middle" class="card-title" fill="${PALETTE.primary}">EfficientDet-Lite0</text>
    <text x="206" y="752" text-anchor="middle" class="body" fill="${PALETTE.ink}">11/20 nhóm đồ vật sinh hoạt</text>

    <line x1="371" y1="733" x2="394" y2="733" stroke="${PALETTE.pass}" stroke-width="2.4" marker-end="url(#arrow-pass)" />

    <rect x="397" y="696" width="326" height="74" rx="10" fill="${PALETTE.passSoft}" stroke="${PALETTE.pass}" stroke-width="1.5" />
    <text x="560" y="723" text-anchor="middle" class="card-title" fill="${PALETTE.pass}">Radar 180° định hướng</text>
    <text x="560" y="752" text-anchor="middle" class="body" fill="${PALETTE.ink}">Cảnh báo âm thanh &amp; rung</text>

    <line x1="725" y1="733" x2="748" y2="733" stroke="${PALETTE.accent}" stroke-width="2.2" stroke-dasharray="5 3" marker-end="url(#arrow-accent)" />

    <rect x="751" y="696" width="326" height="74" rx="10" fill="${PALETTE.accentSoft}" stroke="${PALETTE.accent}" stroke-width="1.5" stroke-dasharray="6 4" />
    <text x="914" y="723" text-anchor="middle" class="card-title" fill="${PALETTE.accent}">Gemini Live (tùy chọn)</text>
    <text x="914" y="752" text-anchor="middle" class="body" fill="${PALETTE.muted}">Chủ động bật, mặc định tắt</text>

    <!-- Footer privacy note -->
    <rect x="24" y="794" width="1072" height="28" rx="8" fill="${PALETTE.slateSoft}" stroke="${PALETTE.border}" stroke-width="1" />
    <text x="560" y="815" text-anchor="middle" class="muted" fill="${PALETTE.muted}">Bảo mật: Camera, micro và điểm mốc bàn tay xử lý trực tiếp trên thiết bị, không lưu vết.</text>
  `;

  return svgShell(
    width,
    height,
    'Kiến trúc giao tiếp hai chiều và đường ống xử lý 6 bước SignCam',
    'Sơ đồ luồng xử lý từ người ký hiệu đến người nghe, luồng phản hồi qua giọng nói và Avatar 3D, cùng nhánh trợ năng khiếm thị.',
    styleRules,
    body
  );
}

function buildSodo02() {
  const width = 1120;
  const height = 610;

  const styleRules = `
      .title { font-size: 23px; font-weight: 800; }
      .subtitle { font-size: 20px; font-weight: 500; }
      .sec-title { font-size: 20px; font-weight: 700; }
      .card-title { font-size: 20px; font-weight: 700; }
      .body { font-size: 20px; font-weight: 400; }
      .muted { font-size: 20px; font-weight: 500; }
      .badge { font-size: 20px; font-weight: 700; }`;

  const body = `
    <!-- Header -->
    <text x="24" y="38" class="title" fill="${PALETTE.ink}">SO SÁNH HAI GÓC NHÌN: POV ĐEO MŨ &amp; QUAN SÁT ĐỐI DIỆN</text>
    <text x="24" y="68" class="subtitle" fill="${PALETTE.muted}">Tự động tách luồng theo vị trí camera, hội tụ về cùng chuẩn vector 162 chiều</text>

    <!-- LEFT CARD: POV -->
    <rect x="24" y="88" width="514" height="456" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.primary}" stroke-width="1.8" />
    <rect x="24" y="88" width="514" height="46" rx="12" fill="${PALETTE.primarySoft}" />
    <rect x="24" y="120" width="514" height="14" fill="${PALETTE.primarySoft}" />
    <text x="42" y="118" class="sec-title" fill="${PALETTE.primary}">1. GÓC NHÌN THỨ NHẤT (POV)</text>
    <rect x="390" y="96" width="134" height="30" rx="15" fill="${PALETTE.primary}" />
    <text x="457" y="118" text-anchor="middle" class="badge" fill="#FFFFFF">MŨ OV5647</text>

    <!-- POV Illustration Box -->
    <rect x="42" y="146" width="478" height="156" rx="8" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1" />
    <!-- Cap visor + camera -->
    <path d="M 68 176 C 82 158, 120 158, 134 176 L 158 186 L 64 184 Z" fill="${PALETTE.ink}" />
    <rect x="142" y="180" width="16" height="12" rx="2" fill="${PALETTE.primary}" />
    <circle cx="150" cy="186" r="3" fill="#FFFFFF" />
    <text x="112" y="212" text-anchor="middle" class="muted" fill="${PALETTE.muted}">OV5647 CSI-2</text>
    <!-- FOV cone looking down -->
    <polygon points="158,186 254,160 254,248" fill="${PALETTE.primary}" opacity="0.12" />
    <line x1="158" y1="186" x2="254" y2="160" stroke="${PALETTE.primary}" stroke-width="1.5" stroke-dasharray="4 3" />
    <line x1="158" y1="186" x2="254" y2="248" stroke="${PALETTE.primary}" stroke-width="1.5" stroke-dasharray="4 3" />

    <!-- Wearer hands (accepted) inside FOV -->
    <g transform="translate(232,202)">
      <circle cx="0" cy="16" r="5" fill="${PALETTE.pass}" />
      <line x1="0" y1="16" x2="-12" y2="0" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <line x1="0" y1="16" x2="-4" y2="-6" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <line x1="0" y1="16" x2="5" y2="-6" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <line x1="0" y1="16" x2="13" y2="0" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <line x1="0" y1="16" x2="-24" y2="32" stroke="${PALETTE.primary}" stroke-width="2.2" stroke-dasharray="3 3" />
      <circle cx="-24" cy="32" r="4" fill="${PALETTE.primary}" />
    </g>
    <text x="168" y="286" text-anchor="middle" class="badge" fill="${PALETTE.pass}">Tay đeo + cẳng tay ảo</text>

    <!-- Opponent hand filter box -->
    <rect x="284" y="156" width="224" height="62" rx="8" fill="${PALETTE.dangerSoft}" stroke="${PALETTE.danger}" stroke-width="1.3" stroke-dasharray="4 2" />
    <text x="396" y="182" text-anchor="middle" class="badge" fill="${PALETTE.danger}">Loại tay đối diện</text>
    <text x="396" y="206" text-anchor="middle" class="muted" fill="${PALETTE.muted}">từ mép trên khung</text>

    <!-- Mirror left-hand box -->
    <rect x="284" y="228" width="224" height="62" rx="8" fill="${PALETTE.accentSoft}" stroke="${PALETTE.accent}" stroke-width="1.3" />
    <text x="396" y="254" text-anchor="middle" class="badge" fill="${PALETTE.accent}">Đảo gương tay trái</text>
    <text x="396" y="278" text-anchor="middle" class="muted" fill="${PALETTE.muted}">tự động đối xứng</text>

    <!-- POV Bullet Points (20px, cleanly wrapped) -->
    <circle cx="52" cy="330" r="5" fill="${PALETTE.primary}" />
    ${linesText(68, 336, ['Camera vành mũ nhìn xuống thu', 'trọn 21 khớp hai bàn tay.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="52" cy="388" r="5" fill="${PALETTE.danger}" />
    ${linesText(68, 394, ['Loại bỏ bàn tay người đối diện', 'thò vào từ mép trên khung hình.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="52" cy="446" r="5" fill="${PALETTE.primary}" />
    ${linesText(68, 452, ['Ngoại suy khuỷu & vai ảo từ trục', 'cổ tay khi không thấy thân trên.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="52" cy="504" r="5" fill="${PALETTE.accent}" />
    ${linesText(68, 510, ['Tự động đảo gương cho người', 'thuận tay trái, không cần tập lại.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <!-- Center Divider VS -->
    <circle cx="560" cy="316" r="19" fill="${PALETTE.ink}" />
    <text x="560" y="323" text-anchor="middle" class="badge" fill="#FFFFFF">VS</text>

    <!-- RIGHT CARD: OBSERVER -->
    <rect x="582" y="88" width="514" height="456" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.accent}" stroke-width="1.8" />
    <rect x="582" y="88" width="514" height="46" rx="12" fill="${PALETTE.accentSoft}" />
    <rect x="582" y="120" width="514" height="14" fill="${PALETTE.accentSoft}" />
    <text x="600" y="118" class="sec-title" fill="${PALETTE.accent}">2. QUAN SÁT ĐỐI DIỆN</text>
    <rect x="946" y="96" width="136" height="30" rx="15" fill="${PALETTE.accent}" />
    <text x="1014" y="118" text-anchor="middle" class="badge" fill="#FFFFFF">CAM TRƯỚC</text>

    <!-- Observer Illustration Box -->
    <rect x="600" y="146" width="478" height="156" rx="8" fill="${PALETTE.bg}" stroke="${PALETTE.border}" stroke-width="1" />
    <rect x="618" y="198" width="22" height="26" rx="4" fill="${PALETTE.ink}" />
    <circle cx="629" cy="211" r="6" fill="${PALETTE.accent}" />
    <text x="652" y="286" text-anchor="middle" class="muted" fill="${PALETTE.muted}">Cam trước</text>
    <!-- FOV cone horizontal -->
    <polygon points="640,211 732,162 732,256" fill="${PALETTE.accent}" opacity="0.11" />
    <line x1="640" y1="211" x2="732" y2="162" stroke="${PALETTE.accent}" stroke-width="1.5" stroke-dasharray="4 3" />
    <line x1="640" y1="211" x2="732" y2="256" stroke="${PALETTE.accent}" stroke-width="1.5" stroke-dasharray="4 3" />

    <!-- Upper-body skeleton -->
    <g transform="translate(778,224)">
      <circle cx="0" cy="-38" r="13" fill="${PALETTE.card}" stroke="${PALETTE.accent}" stroke-width="2" />
      <circle cx="-4" cy="-40" r="1.8" fill="${PALETTE.ink}" />
      <circle cx="4" cy="-40" r="1.8" fill="${PALETTE.ink}" />
      <path d="M -4 -33 Q 0 -30 4 -33" fill="none" stroke="${PALETTE.ink}" stroke-width="1.5" />
      <line x1="0" y1="-25" x2="0" y2="26" stroke="${PALETTE.ink}" stroke-width="2.6" />
      <line x1="-28" y1="-12" x2="28" y2="-12" stroke="${PALETTE.primary}" stroke-width="2.8" />
      <circle cx="-28" cy="-12" r="4" fill="${PALETTE.primary}" />
      <circle cx="28" cy="-12" r="4" fill="${PALETTE.primary}" />
      <line x1="-28" y1="-12" x2="-42" y2="12" stroke="${PALETTE.primary}" stroke-width="2.4" />
      <line x1="28" y1="-12" x2="42" y2="12" stroke="${PALETTE.primary}" stroke-width="2.4" />
      <circle cx="-42" cy="12" r="4" fill="${PALETTE.primary}" />
      <circle cx="42" cy="12" r="4" fill="${PALETTE.primary}" />
      <line x1="-42" y1="12" x2="-30" y2="-2" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <line x1="42" y1="12" x2="30" y2="-2" stroke="${PALETTE.pass}" stroke-width="2.4" />
      <circle cx="-30" cy="-2" r="4.5" fill="${PALETTE.pass}" />
      <circle cx="30" cy="-2" r="4.5" fill="${PALETTE.pass}" />
    </g>

    <!-- Observer callout tags -->
    <rect x="838" y="156" width="228" height="38" rx="8" fill="${PALETTE.primarySoft}" stroke="${PALETTE.primary}" stroke-width="1.2" />
    <text x="952" y="182" text-anchor="middle" class="badge" fill="${PALETTE.primary}">Vai &amp; khuỷu thực tế</text>

    <rect x="838" y="204" width="228" height="38" rx="8" fill="${PALETTE.passSoft}" stroke="${PALETTE.pass}" stroke-width="1.2" />
    <text x="952" y="230" text-anchor="middle" class="badge" fill="${PALETTE.pass}">21 khớp hai bàn tay</text>

    <rect x="838" y="252" width="228" height="38" rx="8" fill="${PALETTE.accentSoft}" stroke="${PALETTE.accent}" stroke-width="1.2" />
    <text x="952" y="278" text-anchor="middle" class="badge" fill="${PALETTE.accent}">Biểu cảm khuôn mặt</text>

    <!-- Observer Bullet Points -->
    <circle cx="602" cy="330" r="5" fill="${PALETTE.accent}" />
    ${linesText(618, 336, ['Camera hướng thẳng thu trọn', 'phần thân trên người đối diện.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="602" cy="388" r="5" fill="${PALETTE.primary}" />
    ${linesText(618, 394, ['Đo góc vai, khuỷu, cổ tay thực tế', 'kết hợp 21 khớp hai bàn tay.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="602" cy="446" r="5" fill="${PALETTE.accent}" />
    ${linesText(618, 452, ['Bắt biểu cảm mặt (nhướng mày,', 'gật/lắc) bổ trợ ngữ pháp VSL.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <circle cx="602" cy="504" r="5" fill="${PALETTE.pass}" />
    ${linesText(618, 510, ['Tự động đảo chiều gương theo', 'góc nhìn người quan sát đối diện.'], { lineHeight: 24, className: 'body', fill: PALETTE.ink })}

    <!-- Bottom Unified Pipeline Bar -->
    <rect x="24" y="558" width="1072" height="38" rx="8" fill="${PALETTE.slateSoft}" stroke="${PALETTE.border}" stroke-width="1.2" />
    <text x="560" y="584" text-anchor="middle" class="card-title" fill="${PALETTE.ink}">HỘI TỤ CHUNG: Chuẩn hóa vector 162 chiều, đối sánh mẫu &amp; ghép câu tiếng Việt</text>
  `;

  return svgShell(
    width,
    height,
    'So sánh hai góc nhìn POV và Quan sát đối diện',
    'Sơ đồ so sánh cơ chế tách đặc trưng giữa góc nhìn thứ nhất từ vành mũ và góc nhìn quan sát đối diện.',
    styleRules,
    body
  );
}

function buildSodo03() {
  const width = 820;
  const height = 640;

  const styleRules = `
      .title { font-size: 20px; font-weight: 800; }
      .subtitle { font-size: 15px; font-weight: 500; }
      .sec-title { font-size: 16px; font-weight: 700; }
      .card-title { font-size: 16px; font-weight: 700; }
      .body { font-size: 15px; font-weight: 400; }
      .muted { font-size: 15px; font-weight: 500; }
      .badge { font-size: 15px; font-weight: 700; }
      .pin { font-size: 15px; font-weight: 700; }
      .pin-sub { font-size: 15px; font-weight: 500; }`;

  const ovSpecs = [
    ['Cảm biến', '5MP CMOS'],
    ['Ống kính', '3.6mm 130°–160°'],
    ['Giao tiếp', 'MIPI CSI-2 15-pin'],
    ['Chân GPIO', '0 chân (độc lập)'],
    ['Overlay OS', 'dtoverlay=ov5647'],
    ['Mode POV', '640×480@58.9fps'],
    ['Tỷ lệ FoV', '4:3 Full (0 crop)'],
    ['Đường dẫn', 'Picamera2 DMA'],
  ];

  const ovRows = ovSpecs
    .map(([sig, val], i) => {
      const ry = 172 + i * 27;
      const bg = i % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
      return `
      <rect x="560" y="${ry - 18}" width="230" height="25" rx="4" fill="${bg}" />
      <text x="568" y="${ry}" class="pin" fill="${PALETTE.ink}">${esc(sig)}</text>
      <text x="782" y="${ry}" text-anchor="end" class="pin" fill="${PALETTE.primary}">${esc(val)}</text>`;
    })
    .join('\n');

  const body = `
    <!-- Header -->
    <text x="20" y="34" class="title" fill="${PALETTE.ink}">MA TRẬN 40-PIN BCM, MIPI CSI-2 &amp; PHÂN TÁCH NGUỒN</text>
    <text x="20" y="58" class="subtitle" fill="${PALETTE.muted}">Raspberry Pi 4 Model B (4GB RAM) · Camera OV5647 + SPI0 + I2S Full-Duplex</text>

    <!-- LEFT COLUMN: TFT + MIC + SPEAKER -->
    <!-- 1. TFT ST7735 -->
    <rect x="20" y="76" width="248" height="172" rx="10" fill="${PALETTE.card}" stroke="${PALETTE.primary}" stroke-width="1.6" />
    <rect x="20" y="76" width="248" height="34" rx="10" fill="${PALETTE.primarySoft}" />
    <rect x="20" y="98" width="248" height="12" fill="${PALETTE.primarySoft}" />
    <text x="32" y="99" class="card-title" fill="${PALETTE.primary}">TFT ST7735 1.44"</text>
    <rect x="202" y="81" width="56" height="24" rx="12" fill="${PALETTE.primary}" />
    <text x="230" y="98" text-anchor="middle" class="badge" fill="#FFFFFF">3,3V</text>
    <text x="32" y="130" class="pin-sub" fill="${PALETTE.muted}">Hardware SPI0 · 128×128 px</text>
    <text x="32" y="154" class="pin" fill="${PALETTE.ink}">SCLK: 11</text>
    <text x="142" y="154" class="pin" fill="${PALETTE.ink}">MOSI: 10</text>
    <text x="32" y="178" class="pin" fill="${PALETTE.ink}">CE0: 8</text>
    <text x="142" y="178" class="pin" fill="${PALETTE.ink}">DC: 25</text>
    <text x="32" y="202" class="pin" fill="${PALETTE.ink}">RST: 27</text>
    <text x="142" y="202" class="pin-sub" fill="${PALETTE.muted}">BLK: 3,3V</text>
    <text x="32" y="230" class="pin-sub" fill="${PALETTE.muted}">spidev + Pillow Unicode</text>
    <line x1="268" y1="162" x2="290" y2="162" stroke="${PALETTE.primary}" stroke-width="2.4" marker-end="url(#arrow-primary)" />

    <!-- 2. INMP441 MIC -->
    <rect x="20" y="262" width="248" height="114" rx="10" fill="${PALETTE.card}" stroke="${PALETTE.pass}" stroke-width="1.6" />
    <rect x="20" y="262" width="248" height="34" rx="10" fill="${PALETTE.passSoft}" />
    <rect x="20" y="284" width="248" height="12" fill="${PALETTE.passSoft}" />
    <text x="32" y="285" class="card-title" fill="${PALETTE.pass}">Micro I2S INMP441</text>
    <rect x="202" y="267" width="56" height="24" rx="12" fill="${PALETTE.pass}" />
    <text x="230" y="284" text-anchor="middle" class="badge" fill="#FFFFFF">3,3V</text>
    <text x="32" y="316" class="pin-sub" fill="${PALETTE.muted}">I2S Full-Duplex · L/R = GND</text>
    <text x="32" y="340" class="pin" fill="${PALETTE.ink}">BCLK: 18</text>
    <text x="142" y="340" class="pin" fill="${PALETTE.ink}">WS: 19</text>
    <text x="32" y="364" class="pin" fill="${PALETTE.ink}">DIN: 20</text>
    <text x="142" y="364" class="badge" fill="${PALETTE.danger}">Cấm cắm 5V!</text>
    <line x1="268" y1="319" x2="290" y2="319" stroke="${PALETTE.pass}" stroke-width="2.4" marker-end="url(#arrow-pass)" />

    <!-- 3. MAX98357A SPEAKER -->
    <rect x="20" y="390" width="248" height="114" rx="10" fill="${PALETTE.card}" stroke="${PALETTE.accent}" stroke-width="1.6" />
    <rect x="20" y="390" width="248" height="34" rx="10" fill="${PALETTE.accentSoft}" />
    <rect x="20" y="412" width="248" height="12" fill="${PALETTE.accentSoft}" />
    <text x="32" y="413" class="card-title" fill="${PALETTE.accent}">Loa MAX98357A</text>
    <rect x="184" y="395" width="76" height="24" rx="12" fill="${PALETTE.accent}" />
    <text x="222" y="412" text-anchor="middle" class="badge" fill="#FFFFFF">5V RIÊNG</text>
    <text x="32" y="444" class="pin-sub" fill="${PALETTE.muted}">I2S Full-Duplex · 4Ω 3W</text>
    <text x="32" y="468" class="pin" fill="${PALETTE.ink}">BCLK: 18</text>
    <text x="142" y="468" class="pin" fill="${PALETTE.ink}">LRC: 19</text>
    <text x="32" y="492" class="pin" fill="${PALETTE.ink}">DOUT: 21</text>
    <text x="142" y="492" class="pin-sub" fill="${PALETTE.muted}">VIN 5V · 30%</text>
    <line x1="268" y1="447" x2="290" y2="447" stroke="${PALETTE.accent}" stroke-width="2.4" marker-end="url(#arrow-accent)" />

    <!-- CENTER HUB: RASPBERRY PI 4 MODEL B -->
    <rect x="294" y="76" width="232" height="428" rx="12" fill="${PALETTE.card}" stroke="${PALETTE.ink}" stroke-width="2.2" />
    <rect x="294" y="76" width="232" height="62" rx="12" fill="${PALETTE.ink}" />
    <rect x="294" y="124" width="232" height="14" fill="${PALETTE.ink}" />
    <text x="410" y="102" text-anchor="middle" class="sec-title" fill="#FFFFFF">RASPBERRY PI 4</text>
    <text x="410" y="124" text-anchor="middle" class="badge" fill="#E0F2FE">MODEL B · 4GB RAM</text>
    <text x="410" y="160" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">BCM2711 Cortex-A72 1.5GHz</text>
    <text x="410" y="180" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">4GB LPDDR4 · Bookworm 64</text>

    <!-- Power Rail Blocks inside SBC -->
    <rect x="308" y="196" width="204" height="50" rx="8" fill="${PALETTE.primarySoft}" stroke="${PALETTE.primary}" stroke-width="1.2" />
    <text x="410" y="218" text-anchor="middle" class="badge" fill="${PALETTE.primary}">NGUỒN 3,3V (Pin 1/17)</text>
    <text x="410" y="238" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">TFT + Mic INMP441</text>

    <rect x="308" y="256" width="204" height="50" rx="8" fill="${PALETTE.accentSoft}" stroke="${PALETTE.accent}" stroke-width="1.2" />
    <text x="410" y="278" text-anchor="middle" class="badge" fill="${PALETTE.accent}">NGUỒN 5V/3A USB-C</text>
    <text x="410" y="298" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">Pi 4B + Loa MAX98357A</text>

    <!-- Network Badge -->
    <rect x="308" y="316" width="204" height="38" rx="8" fill="${PALETTE.passSoft}" stroke="${PALETTE.pass}" stroke-width="1.2" />
    <text x="410" y="340" text-anchor="middle" class="pin" fill="${PALETTE.pass}">Wi-Fi 5GHz: 192.168.4.1</text>

    <!-- Logic Safety Warning inside SBC -->
    <rect x="308" y="364" width="204" height="128" rx="8" fill="${PALETTE.dangerSoft}" stroke="${PALETTE.danger}" stroke-width="1.4" />
    <text x="410" y="388" text-anchor="middle" class="badge" fill="${PALETTE.danger}">AN TOÀN LOGIC &amp; ĐEO</text>
    <text x="410" y="412" text-anchor="middle" class="pin" fill="${PALETTE.danger}">GPIO chuẩn 3,3V</text>
    <text x="410" y="432" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">Cấm đưa 5V vào GPIO</text>
    <text x="410" y="458" text-anchor="middle" class="pin" fill="${PALETTE.ink}">Split-Wearable</text>
    <text x="410" y="478" text-anchor="middle" class="pin-sub" fill="${PALETTE.muted}">Pi 4B đeo hông (&lt;35g mũ)</text>

    <!-- RIGHT COLUMN: CAMERA OV5647 -->
    <rect x="550" y="76" width="250" height="428" rx="10" fill="${PALETTE.card}" stroke="${PALETTE.primary}" stroke-width="1.6" />
    <rect x="550" y="76" width="250" height="58" rx="10" fill="${PALETTE.primarySoft}" />
    <rect x="550" y="120" width="250" height="14" fill="${PALETTE.primarySoft}" />
    <text x="562" y="100" class="card-title" fill="${PALETTE.primary}">Camera OV5647 (CSI-2)</text>
    <text x="562" y="122" class="pin-sub" fill="${PALETTE.muted}">5MP 3.6mm · Cáp FFC 15-pin</text>
    ${ovRows}

    <!-- Camera status & note -->
    <rect x="560" y="386" width="230" height="104" rx="8" fill="${PALETTE.passSoft}" stroke="${PALETTE.passBorder}" stroke-width="1.2" />
    ${linesText(570, 412, ['Tránh crop 1080p (16:9)', 'Khóa binning 4:3 Full FoV', '0 chân GPIO · 0 xung đột'], { lineHeight: 24, className: 'pin-sub', fill: PALETTE.ink })}

    <!-- Wire SBC <-> OV5647 -->
    <line x1="526" y1="224" x2="546" y2="224" stroke="${PALETTE.ink}" stroke-width="2.4" marker-end="url(#arrow-ink)" />
    <line x1="546" y1="258" x2="526" y2="258" stroke="${PALETTE.primary}" stroke-width="2.4" marker-end="url(#arrow-primary)" />

    <!-- Bottom Safety & Power Summary Strip -->
    <rect x="20" y="518" width="780" height="106" rx="10" fill="${PALETTE.card}" stroke="${PALETTE.border}" stroke-width="1.5" />
    <rect x="34" y="532" width="10" height="78" rx="4" fill="${PALETTE.accent}" />
    <text x="56" y="552" class="sec-title" fill="${PALETTE.ink}">QUY TẮC AN TOÀN NGUỒN 5V/3A &amp; ĐEO TÁCH KHỐI</text>
    <text x="56" y="579" class="body" fill="${PALETTE.ink}">• Nguồn Powerbank USB-C 5V/3A (15W) đeo hông; gắn tụ 1000µF sát Loa MAX98357A.</text>
    <text x="56" y="605" class="body" fill="${PALETTE.ink}">• Camera OV5647 đi cổng CSI-2 riêng (0 GPIO); SPI0 và I2S Full-Duplex tách bạch 100%.</text>
  `;

  return svgShell(
    width,
    height,
    'Ma trận kết nối 40-pin BCM, MIPI CSI-2 và phân tách nguồn SignCam',
    'Sơ đồ phân bổ chân giữa Raspberry Pi 4 Model B (4GB RAM) và các ngoại vi Camera OV5647 MIPI CSI-2, TFT ST7735 SPI0, INMP441 và MAX98357A I2S.',
    styleRules,
    body
  );
}

const outputs = [
  { file: 'SODO-01.svg', content: buildSodo01() },
  { file: 'SODO-02.svg', content: buildSodo02() },
  { file: 'SODO-03.svg', content: buildSodo03() },
];

for (const { file, content } of outputs) {
  const outPath = path.join(__dirname, file);
  fs.writeFileSync(outPath, content, 'utf8');
  console.log(`Generated ${outPath} (${Buffer.byteLength(content, 'utf8')} bytes)`);
}
