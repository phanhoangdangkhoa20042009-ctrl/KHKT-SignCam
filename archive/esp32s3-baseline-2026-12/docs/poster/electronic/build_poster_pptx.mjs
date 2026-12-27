/**
 * Build 4-page National KHKT Electronic Scientific Poster (.pptx)
 * Slide format: 16:9 widescreen (33.867 cm x 19.05 cm = 13.3333" x 7.5")
 * Output: docs/poster/electronic/poster_dien_tu.pptx
 *
 * Strictly adheres to:
 * - Anonymous KHKT rules (no names, school, province, URL, QR, KhoaPhan)
 * - Verified numbers only; zero forbidden numbers or internal jargon
 * - Visual language learned from sample poster (#2563EB frame, #EFF6FF canvas,
 *   #FFFFFF cards with #BFDBFE border, #1E3A8A pill headers, #0077B6/#0EA5E9 banner)
 * - Font: Be Vietnam Pro exclusively
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PptxGenJS from 'pptxgenjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = path.join(__dirname, 'assets');
const OUT_PPTX = path.join(__dirname, 'poster_dien_tu.pptx');

const FONT = 'Be Vietnam Pro';

// Palette (WCAG AA >= 4.5:1 verified for all text/bg pairs)
const C = {
  outerBlue: '2563EB',    // Outer rounded frame (#2563EB)
  canvasBg: 'EFF6FF',     // Inner light-blue canvas (#EFF6FF)
  white: 'FFFFFF',        // Content card surface (#FFFFFF)
  cardBorder: 'BFDBFE',   // Thin card border (#BFDBFE)
  navy: '1E3A8A',         // Section pill & heading ink (#1E3A8A)
  cyanBanner: '0077B6',   // High-contrast sky/cyan banner (4.88:1 with white)
  cyanBright: '0EA5E9',   // Sample cyan accent (#0EA5E9)
  softBlue: 'DBEAFE',     // Highlight pill / table accent fill
  softCyan: 'E0F2FE',     // Secondary tint fill
  softTeal: 'CCFBF1',     // Third tint fill
  tealDark: '0F766E',     // High-contrast teal heading (5.4:1 with white)
  ink: '0F172A',          // Primary body text (17.7:1 on white)
  muted: '334155',        // Captions & references (10.1:1 on white)
  dashLine: '3B82F6',     // Dashed section divider
};

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE'; // 13.3333 x 7.5 in (exact 33.867 x 19.05 cm)
pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
// Keep metadata strictly anonymous
pptx.author = '';
pptx.company = '';
pptx.subject = '';
pptx.title = 'SignCam Hat - Poster Dien Tu';

/**
 * Draw shared outer blue border, inner rounded light-blue canvas, and subtle page tag.
 */
function addBaseFrame(slide, pageNum) {
  slide.background = { color: C.outerBlue };

  // Inner rounded container (#EFF6FF)
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.20,
    y: 0.18,
    w: 12.933,
    h: 7.14,
    rectRadius: 0.05,
    fill: { color: C.canvasBg },
    line: { color: '93C5FD', pt: 1 },
  });

  // Subtle page number in bottom-right of blue frame margin
  slide.addText(`Trang ${pageNum} / 4`, {
    x: 11.75,
    y: 7.31,
    w: 1.38,
    h: 0.19,
    fontFace: FONT,
    fontSize: 9.5,
    bold: true,
    color: C.white,
    align: 'right',
    margin: 0,
  });
}

/**
 * Draw dashed horizontal divider + centered deep-navy pill header (>= 22 pt).
 */
function addSectionPill(slide, text, { y, w = 6.2, h = 0.46, fontSize = 22, showDivider = true, fill = C.navy }) {
  if (showDivider) {
    slide.addShape(pptx.ShapeType.line, {
      x: 0.42,
      y: y + h / 2,
      w: 12.49,
      h: 0,
      line: { color: C.dashLine, pt: 1.25, dashType: 'dash' },
    });
  }
  const x = (13.333 - w) / 2;
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.45,
    fill: { color: fill },
    line: { color: C.white, pt: 1.2 },
  });
  slide.addText(text, {
    x,
    y: y + 0.01,
    w,
    h: h - 0.02,
    fontFace: FONT,
    fontSize,
    bold: true,
    color: C.white,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
}

/**
 * Draw a white rounded content card (#FFFFFF, thin #BFDBFE border).
 */
function addCard(slide, { x, y, w, h, fill = C.white, borderColor = C.cardBorder, borderPt = 1.25, radius = 0.06 }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: radius,
    fill: { color: fill },
    line: { color: borderColor, pt: borderPt },
  });
}

/**
 * Draw a rounded pill header inside a card (full width or centered).
 */
function addCardPillHeader(slide, text, { x, y, w, h = 0.40, fill = C.navy, fontSize = 22 }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.42,
    fill: { color: fill },
    line: { type: 'none' },
  });
  slide.addText(text, {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize,
    bold: true,
    color: C.white,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
}

/**
 * Draw a flow box for process/architecture diagrams.
 */
function addFlowBox(slide, text, { x, y, w, h, fill = C.softBlue, border = C.outerBlue, textColor = C.navy, fontSize = 13.5, bold = true }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.14,
    fill: { color: fill },
    line: { color: border, pt: 1.2 },
  });
  slide.addText(text, {
    x: x + 0.06,
    y: y + 0.02,
    w: w - 0.12,
    h: h - 0.04,
    fontFace: FONT,
    fontSize,
    bold,
    color: textColor,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
}

/**
 * Draw a right-pointing or down-pointing arrow shape.
 */
function addArrow(slide, dir, { x, y, w, h, fill = C.outerBlue }) {
  const shape = dir === 'down' ? pptx.ShapeType.downArrow : pptx.ShapeType.rightArrow;
  slide.addShape(shape, {
    x,
    y,
    w,
    h,
    fill: { color: fill },
    line: { type: 'none' },
  });
}

/**
 * Draw clean bullet list inside a card (14 pt body, comfortable line spacing).
 */
function addBullets(slide, items, { x, y, w, h, fontSize = 14, color = C.ink, paraSpaceAfter = 6 }) {
  const textRuns = [];
  items.forEach((item, idx) => {
    const isLast = idx === items.length - 1;
    textRuns.push({
      text: '•  ',
      options: {
        fontFace: FONT,
        fontSize,
        bold: true,
        color: C.outerBlue,
      },
    });
    textRuns.push({
      text: item,
      options: {
        fontFace: FONT,
        fontSize,
        color,
        paraSpaceAfter: isLast ? 0 : paraSpaceAfter,
        breakLine: !isLast,
      },
    });
  });
  slide.addText(textRuns, {
    x,
    y,
    w,
    h,
    fontFace: FONT,
    fontSize,
    color,
    valign: 'top',
    margin: [2, 4, 2, 4],
  });
}

// ============================================================================
// SLIDE 1 — MỤC TIÊU & PHƯƠNG PHÁP NGHIÊN CỨU
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 1);

  // Top competition banner pill (overlapping top border like sample poster)
  s.addShape(pptx.ShapeType.roundRect, {
    x: 1.05,
    y: 0.05,
    w: 11.23,
    h: 0.64,
    rectRadius: 0.45,
    fill: { color: C.cyanBanner },
    line: { color: C.cyanBright, pt: 1.8 },
  });
  s.addText(
    [
      {
        text: 'CUỘC THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT DÀNH CHO HỌC SINH TRUNG HỌC CƠ SỞ VÀ TRUNG HỌC PHỔ THÔNG CẤP QUỐC GIA\n',
        options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.white },
      },
      {
        text: 'NĂM HỌC ..........',
        options: { fontFace: FONT, fontSize: 12, bold: true, color: C.softCyan },
      },
    ],
    {
      x: 1.25,
      y: 0.07,
      w: 10.83,
      h: 0.60,
      align: 'center',
      valign: 'middle',
      margin: 0,
    }
  );

  // Project Title (>= 32 pt)
  s.addText('SignCam Hat — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan', {
    x: 0.35,
    y: 0.72,
    w: 12.63,
    h: 0.56,
    fontFace: FONT,
    fontSize: 32,
    bold: true,
    color: C.navy,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });

  // Anonymous meta bar: LĨNH VỰC (left) + MÃ SỐ DỰ ÁN (right dashed box)
  s.addText(
    [
      { text: 'LĨNH VỰC: ', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.navy } },
      { text: 'Hệ thống nhúng', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.outerBlue } },
    ],
    { x: 0.48, y: 1.30, w: 5.0, h: 0.34, valign: 'middle', margin: 0 }
  );

  s.addShape(pptx.ShapeType.roundRect, {
    x: 8.65,
    y: 1.28,
    w: 4.22,
    h: 0.36,
    rectRadius: 0.25,
    fill: { color: C.white },
    line: { color: C.outerBlue, pt: 1.3, dashType: 'sysDot' },
  });
  s.addText('MÃ SỐ DỰ ÁN: ...........................', {
    x: 8.75,
    y: 1.29,
    w: 4.02,
    h: 0.34,
    fontFace: FONT,
    fontSize: 14,
    bold: true,
    color: C.navy,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });

  // Row 1: VẤN ĐỀ THỰC TIỄN (left) + MỤC TIÊU & CÂU HỎI NGHIÊN CỨU (right)
  // Left Card
  addCard(s, { x: 0.42, y: 1.68, w: 5.95, h: 1.84 });
  addCardPillHeader(s, 'VẤN ĐỀ THỰC TIỄN', { x: 1.15, y: 1.75, w: 4.50, h: 0.38, fontSize: 22 });
  addBullets(
    s,
    [
      'Người khiếm thính khó giao tiếp tại trường học, bệnh viện.',
      'Người khiếm thị dễ gặp nguy hiểm do thiếu cảnh báo vật cản.',
      'Găng tay cảm biến vướng víu; ứng dụng đám mây dễ lộ ảnh.',
    ],
    { x: 0.56, y: 2.18, w: 5.68, h: 1.28, fontSize: 14, paraSpaceAfter: 3 }
  );

  // Right Card
  addCard(s, { x: 6.52, y: 1.68, w: 6.39, h: 1.84, borderColor: C.outerBlue, borderPt: 1.5 });
  addCardPillHeader(s, 'MỤC TIÊU & CÂU HỎI NGHIÊN CỨU', { x: 6.82, y: 1.75, w: 5.80, h: 0.38, fontSize: 22 });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 6.68,
    y: 2.20,
    w: 6.07,
    h: 1.20,
    rectRadius: 0.12,
    fill: { color: C.softBlue },
    line: { color: C.cardBorder, pt: 1 },
  });
  s.addText(
    [
      {
        text: '“Có thể tạo một chiếc mũ gọn nhẹ, xử lý AI ngay trên thiết bị, giúp người khiếm thính ',
        options: { fontFace: FONT, fontSize: 14, bold: false, color: C.ink },
      },
      { text: 'cất tiếng nói', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.navy } },
      { text: ' và người khiếm thị ', options: { fontFace: FONT, fontSize: 14, bold: false, color: C.ink } },
      { text: 'thấy lối đi', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.cyanBanner } },
      {
        text: ' mà không cần găng tay hay Internet không?”',
        options: { fontFace: FONT, fontSize: 14, bold: false, color: C.ink },
      },
    ],
    {
      x: 6.82,
      y: 2.24,
      w: 5.80,
      h: 1.12,
      valign: 'middle',
      align: 'left',
      margin: 0,
    }
  );

  // Row 2: Main Section — PHƯƠNG PHÁP & CÔNG NGHỆ (2 TRỤ CỘT CỐT LÕI)
  addSectionPill(s, 'PHƯƠNG PHÁP & CÔNG NGHỆ (2 TRỤ CỘT CỐT LÕI)', { y: 3.60, w: 8.60, h: 0.42, fontSize: 22 });

  // Pillar 1 Card (Left — 60% width): Dịch Ký Hiệu VSL Hai Chiều
  addCard(s, { x: 0.42, y: 4.10, w: 7.56, h: 2.46 });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.56,
    y: 4.19,
    w: 7.28,
    h: 0.34,
    rectRadius: 0.25,
    fill: { color: C.softBlue },
    line: { type: 'none' },
  });
  s.addText('1. DỊCH KÝ HIỆU VSL HAI CHIỀU — Trả lại tiếng nói cho người khiếm thính', {
    x: 0.64,
    y: 4.20,
    w: 7.12,
    h: 0.32,
    fontFace: FONT,
    fontSize: 13.5,
    bold: true,
    color: C.navy,
    valign: 'middle',
    margin: 0,
  });

  // Direction 1 label + 3-box diagram
  s.addText('Chiều 1 · Từ người đeo mũ sang người nghe:', {
    x: 0.56,
    y: 4.59,
    w: 5.0,
    h: 0.24,
    fontFace: FONT,
    fontSize: 12,
    bold: true,
    color: C.outerBlue,
    margin: 0,
  });
  addFlowBox(s, 'Camera dưới vành mũ\nnhìn xuống bàn tay', {
    x: 0.56, y: 4.86, w: 2.16, h: 0.62, fill: C.canvasBg, border: C.outerBlue, textColor: C.ink, fontSize: 13.5, bold: false,
  });
  addArrow(s, 'right', { x: 2.78, y: 5.05, w: 0.26, h: 0.24, fill: C.outerBlue });
  addFlowBox(s, 'AI nhận diện\nký hiệu VSL cục bộ', {
    x: 3.10, y: 4.86, w: 2.08, h: 0.62, fill: C.softBlue, border: C.navy, textColor: C.navy, fontSize: 13.5, bold: true,
  });
  addArrow(s, 'right', { x: 5.24, y: 5.05, w: 0.26, h: 0.24, fill: C.outerBlue });
  addFlowBox(s, 'Loa đọc tiếng Việt &\nmàn hình nhỏ hiện chữ', {
    x: 5.56, y: 4.86, w: 2.28, h: 0.62, fill: C.navy, border: C.navy, textColor: C.white, fontSize: 13.5, bold: true,
  });

  // Direction 2 label + 3-box diagram
  s.addText('Chiều 2 · Từ người nghe sang người khiếm thính:', {
    x: 0.56,
    y: 5.55,
    w: 5.0,
    h: 0.24,
    fontFace: FONT,
    fontSize: 12,
    bold: true,
    color: C.cyanBanner,
    margin: 0,
  });
  addFlowBox(s, 'Micro thu lời nói\ntiếng Việt trực tiếp', {
    x: 0.56, y: 5.82, w: 2.16, h: 0.62, fill: C.softCyan, border: C.cyanBanner, textColor: C.ink, fontSize: 13.5, bold: false,
  });
  addArrow(s, 'right', { x: 2.78, y: 6.01, w: 0.26, h: 0.24, fill: C.cyanBanner });
  addFlowBox(s, 'Hiển thị chữ lớn\ntương phản cao', {
    x: 3.10, y: 5.82, w: 2.08, h: 0.62, fill: C.softCyan, border: C.cyanBanner, textColor: C.navy, fontSize: 13.5, bold: true,
  });
  addArrow(s, 'right', { x: 5.24, y: 6.01, w: 0.26, h: 0.24, fill: C.cyanBanner });
  addFlowBox(s, 'Robot 3D biểu diễn\n379 ký hiệu VSL', {
    x: 5.56, y: 5.82, w: 2.28, h: 0.62, fill: C.cyanBanner, border: C.cyanBanner, textColor: C.white, fontSize: 13.5, bold: true,
  });

  // Pillar 2 Card (Right — 40% width): Dẫn Đường Cho Người Khiếm Thị
  addCard(s, { x: 8.12, y: 4.10, w: 4.79, h: 2.46 });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 8.26,
    y: 4.19,
    w: 4.51,
    h: 0.34,
    rectRadius: 0.25,
    fill: { color: C.softCyan },
    line: { type: 'none' },
  });
  s.addText('2. DẪN ĐƯỜNG KHIẾM THỊ — Thêm "đôi mắt"', {
    x: 8.30,
    y: 4.20,
    w: 4.43,
    h: 0.32,
    fontFace: FONT,
    fontSize: 13.5,
    bold: true,
    color: C.navy,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });

  addFlowBox(s, 'Camera hướng phía trước quan sát lối đi', {
    x: 8.34, y: 4.64, w: 4.35, h: 0.48, fill: C.canvasBg, border: C.outerBlue, textColor: C.ink, fontSize: 14, bold: false,
  });
  addArrow(s, 'down', { x: 10.38, y: 5.15, w: 0.28, h: 0.16, fill: C.cyanBanner });
  addFlowBox(s, 'AI nhận diện vật cản & đồ vật ngoại tuyến', {
    x: 8.34, y: 5.34, w: 4.35, h: 0.48, fill: C.softCyan, border: C.cyanBanner, textColor: C.navy, fontSize: 14, bold: true,
  });
  addArrow(s, 'down', { x: 10.38, y: 5.85, w: 0.28, h: 0.16, fill: C.cyanBanner });
  addFlowBox(s, 'Cảnh báo giọng nói tiếng Việt và rung', {
    x: 8.34, y: 6.04, w: 4.35, h: 0.44, fill: C.tealDark, border: C.tealDark, textColor: C.white, fontSize: 14, bold: true,
  });

  // Compact Auxiliary Features Bar (bottom of Slide 1 — 1-2 lines only)
  addCard(s, { x: 0.42, y: 6.66, w: 12.49, h: 0.52, fill: C.white, borderColor: C.cardBorder });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.54,
    y: 6.74,
    w: 2.32,
    h: 0.36,
    rectRadius: 0.35,
    fill: { color: C.outerBlue },
    line: { type: 'none' },
  });
  s.addText('CHỨC NĂNG BỔ TRỢ', {
    x: 0.54,
    y: 6.74,
    w: 2.32,
    h: 0.36,
    fontFace: FONT,
    fontSize: 12.5,
    bold: true,
    color: C.white,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
  s.addText('Học ký hiệu VSL, luyện phát âm cho người khiếm thính và trợ thính lọc ồn — chung trên một ứng dụng.', {
    x: 2.98,
    y: 6.72,
    w: 9.80,
    h: 0.40,
    fontFace: FONT,
    fontSize: 14,
    color: C.ink,
    valign: 'middle',
    margin: 0,
  });
}

// ============================================================================
// SLIDE 2 — QUÁ TRÌNH THỰC HIỆN (4 bước nối mũi tên + bản vẽ kỹ thuật ANH-01)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 2);

  addSectionPill(s, 'QUÁ TRÌNH THỰC HIỆN (4 BƯỚC)', { y: 0.30, w: 6.40, h: 0.48, fontSize: 24 });

  // Helper for numbered step badge
  function addStepHeader(stepNum, title, { x, y, w, badgeColor = C.outerBlue }) {
    s.addShape(pptx.ShapeType.ellipse, {
      x,
      y,
      w: 0.38,
      h: 0.38,
      fill: { color: badgeColor },
      line: { type: 'none' },
    });
    s.addText(String(stepNum), {
      x,
      y,
      w: 0.38,
      h: 0.38,
      fontFace: FONT,
      fontSize: 16,
      bold: true,
      color: C.white,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
    s.addText(title, {
      x: x + 0.46,
      y: y + 0.01,
      w: w - 0.46,
      h: 0.36,
      fontFace: FONT,
      fontSize: 16,
      bold: true,
      color: C.navy,
      valign: 'middle',
      margin: 0,
    });
  }

  // --- TOP ROW (y = 0.88 .. 4.14, h = 3.26") ---
  // STEP 1 (Left, w = 4.65")
  addCard(s, { x: 0.42, y: 0.88, w: 4.65, h: 3.26 });
  addStepHeader(1, 'Nghiên cứu & thu thập dữ liệu VSL', { x: 0.56, y: 0.99, w: 4.35, badgeColor: C.outerBlue });

  // Visual mini-diagram for Step 1 (compact height so bullets have ample bottom room)
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.56, y: 1.44, w: 4.37, h: 0.88, rectRadius: 0.10, fill: { color: C.canvasBg }, line: { color: C.cardBorder, pt: 1 },
  });
  addFlowBox(s, 'Từ điển VSL &\nvideo công khai', {
    x: 0.66, y: 1.54, w: 1.74, h: 0.68, fill: C.white, border: C.outerBlue, textColor: C.navy, fontSize: 12.5, bold: true,
  });
  addArrow(s, 'right', { x: 2.45, y: 1.77, w: 0.26, h: 0.22, fill: C.outerBlue });
  addFlowBox(s, 'Tách theo người ký\n(Huấn luyện | Kiểm tra)', {
    x: 2.76, y: 1.54, w: 2.07, h: 0.68, fill: C.navy, border: C.navy, textColor: C.white, fontSize: 11.5, bold: true,
  });

  addBullets(
    s,
    [
      'Tham chiếu từ điển VSL chuẩn và video người ký công khai.',
      'Tách riêng người ký giữa tập huấn luyện và tập kiểm tra.',
      'Đảm bảo đánh giá khách quan, không trùng lặp dữ liệu.',
    ],
    { x: 0.54, y: 2.40, w: 4.40, h: 1.66, fontSize: 14, paraSpaceAfter: 4 }
  );

  // Arrow 1 -> 2
  addArrow(s, 'right', { x: 5.13, y: 2.34, w: 0.34, h: 0.34, fill: C.outerBlue });

  // STEP 2 (Right, w = 7.38") — FEATURED HARDWARE STEP with ANH-01 CAD Drawing
  addCard(s, { x: 5.53, y: 0.88, w: 7.38, h: 3.26, borderColor: C.outerBlue, borderPt: 1.5 });
  addStepHeader(2, 'Chế tạo phần cứng mũ thông minh SignCam Hat', { x: 5.68, y: 0.99, w: 7.05, badgeColor: C.cyanBanner });

  // Exact 4:3 image placement for anh-01-mu-signcam.jpg (1600x1200 -> 3.12" x 2.34" -> 0% distortion!)
  s.addShape(pptx.ShapeType.roundRect, {
    x: 5.66, y: 1.44, w: 3.52, h: 2.60, rectRadius: 0.06, fill: { color: C.white }, line: { color: C.cardBorder, pt: 1 },
  });
  s.addImage({
    path: path.join(ASSETS_DIR, 'anh-01-mu-signcam.jpg'),
    x: 5.86,
    y: 1.48,
    w: 3.12,
    h: 2.34, // exact 4:3
  });
  s.addText('Bản vẽ kỹ thuật: Bố trí linh kiện trên mũ.', {
    x: 5.68,
    y: 3.83,
    w: 3.48,
    h: 0.20,
    fontFace: FONT,
    fontSize: 11,
    color: C.muted,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });

  addBullets(
    s,
    [
      'Gắn bo ESP32-S3-WROOM-1 N16R8 và camera OV2640 (640×480) lên vành mũ.',
      'Tích hợp micro INMP441, loa MAX98357A và màn hình ST7735 1,44 inch.',
      'Chạy đồng thời 4/4 mô-đun phần cứng, hiển thị tiếng Việt có dấu.',
    ],
    { x: 9.26, y: 1.48, w: 3.54, h: 2.58, fontSize: 14, paraSpaceAfter: 7 }
  );

  // Connector arrow between Row 1 and Row 2
  addArrow(s, 'down', { x: 6.46, y: 4.18, w: 0.42, h: 0.24, fill: C.outerBlue });

  // --- BOTTOM ROW (y = 4.46 .. 7.18, h = 2.72") ---
  // STEP 3 (Left, w = 6.02")
  addCard(s, { x: 0.42, y: 4.46, w: 6.02, h: 2.72 });
  addStepHeader(3, 'Xây dựng AI cho hai chức năng cốt lõi', { x: 0.56, y: 4.56, w: 5.75, badgeColor: C.navy });

  // 3-pillar visual chips for Step 3
  addFlowBox(s, 'Nhận diện VSL\n2 góc nhìn', {
    x: 0.58, y: 5.00, w: 1.80, h: 0.52, fill: C.softBlue, border: C.outerBlue, textColor: C.navy, fontSize: 12.5, bold: true,
  });
  addFlowBox(s, 'Robot 3D\n379 ký hiệu VSL', {
    x: 2.52, y: 5.00, w: 1.84, h: 0.52, fill: C.navy, border: C.navy, textColor: C.white, fontSize: 12.5, bold: true,
  });
  addFlowBox(s, 'Nhận diện vật cản\nngoại tuyến', {
    x: 4.50, y: 5.00, w: 1.80, h: 0.52, fill: C.softCyan, border: C.cyanBanner, textColor: C.navy, fontSize: 12.5, bold: true,
  });

  addBullets(
    s,
    [
      'Nhận diện ký hiệu từ hai góc nhìn: đeo mũ và đối diện.',
      'Dựng Robot 3D biểu diễn 379 ký hiệu theo bài giảng thật.',
      'Nhận diện vật cản ngoại tuyến hỗ trợ người khiếm thị.',
    ],
    { x: 0.54, y: 5.60, w: 5.78, h: 1.50, fontSize: 14, paraSpaceAfter: 4 }
  );

  // Arrow 3 -> 4
  addArrow(s, 'right', { x: 6.50, y: 5.66, w: 0.34, h: 0.34, fill: C.outerBlue });

  // STEP 4 (Right, w = 6.01")
  addCard(s, { x: 6.90, y: 4.46, w: 6.01, h: 2.72 });
  addStepHeader(4, 'Hoàn thiện ứng dụng & bảo vệ riêng tư', { x: 7.04, y: 4.56, w: 5.75, badgeColor: C.tealDark });

  // Privacy flow visual for Step 4
  addFlowBox(s, 'Camera & Micro\ntrên thiết bị', {
    x: 7.06, y: 5.00, w: 1.66, h: 0.52, fill: C.canvasBg, border: C.outerBlue, textColor: C.ink, fontSize: 12, bold: true,
  });
  addArrow(s, 'right', { x: 8.77, y: 5.16, w: 0.22, h: 0.20, fill: C.tealDark });
  addFlowBox(s, 'Xử lý AI cục bộ\nngay trên máy', {
    x: 9.04, y: 5.00, w: 1.72, h: 0.52, fill: C.tealDark, border: C.tealDark, textColor: C.white, fontSize: 12, bold: true,
  });
  addArrow(s, 'right', { x: 10.81, y: 5.16, w: 0.22, h: 0.20, fill: C.tealDark });
  addFlowBox(s, 'Trợ lý trực tuyến\ntắt mặc định', {
    x: 11.08, y: 5.00, w: 1.68, h: 0.52, fill: C.softCyan, border: C.cyanBanner, textColor: C.navy, fontSize: 12, bold: true,
  });

  addBullets(
    s,
    [
      'Giao diện chữ lớn, tương phản cao, thao tác dễ dàng.',
      'Xử lý cục bộ trên thiết bị, chỉ trực tuyến khi tự bật.',
      'Không tự động gửi hình ảnh hay giọng nói lên máy chủ.',
    ],
    { x: 7.02, y: 5.60, w: 5.78, h: 1.50, fontSize: 14, paraSpaceAfter: 4 }
  );
}

// ============================================================================
// SLIDE 3 — KẾT QUẢ (4 thẻ chỉ số + bảng so sánh + 3 ảnh giao diện thật)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 3);

  addSectionPill(s, 'KẾT QUẢ THỰC NGHIỆM & KIỂM CHỨNG', { y: 0.28, w: 7.20, h: 0.46, fontSize: 24 });

  // Row 1: 4 Big KPI Cards (y = 0.84 .. 2.18, h = 1.34")
  const kpis = [
    {
      x: 0.42, w: 3.55, accent: C.navy,
      value: '379 ký hiệu VSL',
      valSize: 22,
      desc: 'Robot 3D · 153/153 tư thế đạt kiểm định giải phẫu · 0 vi phạm khớp · 56 FPS (đo trên trình duyệt headless)',
    },
    {
      x: 4.11, w: 2.75, accent: C.cyanBanner,
      value: '11/20 nhóm',
      valSize: 23,
      desc: 'Nhóm vật thể nhận diện ngoại tuyến cho dẫn đường khiếm thị',
    },
    {
      x: 7.00, w: 3.05, accent: C.outerBlue,
      value: '4/4 mô-đun',
      valSize: 23,
      desc: 'Chạy đồng thời trên mũ (ESP32-S3, OV2640, INMP441, MAX98357A, ST7735)',
    },
    {
      x: 10.19, w: 2.72, accent: C.tealDark,
      value: 'Đang thử nghiệm\nthực địa',
      valSize: 15.5,
      desc: 'Độ chính xác dịch ký hiệu trên\ncamera thật đang tiếp tục đo',
    },
  ];

  for (const k of kpis) {
    addCard(s, { x: k.x, y: 0.84, w: k.w, h: 1.34 });
    // Colored top stripe
    s.addShape(pptx.ShapeType.roundRect, {
      x: k.x + 0.08,
      y: 0.89,
      w: k.w - 0.16,
      h: 0.08,
      rectRadius: 0.4,
      fill: { color: k.accent },
      line: { type: 'none' },
    });
    s.addText(k.value, {
      x: k.x + 0.10,
      y: 0.99,
      w: k.w - 0.20,
      h: 0.48,
      fontFace: FONT,
      fontSize: k.valSize,
      bold: true,
      color: k.accent,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
    s.addText(k.desc, {
      x: k.x + 0.10,
      y: 1.48,
      w: k.w - 0.20,
      h: 0.66,
      fontFace: FONT,
      fontSize: 11.5,
      color: C.ink,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
  }

  // Row 2: Comparison Table (3 solution columns, 4 criteria — NO "Chi phí" row)
  const tblRows = [
    [
      { text: 'Tiêu chí so sánh', options: { fill: { color: C.navy }, color: C.white, bold: true, align: 'left' } },
      { text: 'SignCam Hat (Đề tài)', options: { fill: { color: C.outerBlue }, color: C.white, bold: true, align: 'center' } },
      { text: 'Găng tay cảm biến', options: { fill: { color: C.navy }, color: C.white, bold: true, align: 'center' } },
      { text: 'Ứng dụng đám mây', options: { fill: { color: C.navy }, color: C.white, bold: true, align: 'center' } },
    ],
    [
      { text: 'Vướng tay khi dùng', options: { fill: { color: C.white }, color: C.navy, bold: true } },
      { text: 'Không (đeo mũ gọn nhẹ)', options: { fill: { color: C.softBlue }, color: C.navy, bold: true, align: 'center' } },
      { text: 'Có (vướng dây, khó cử động)', options: { fill: { color: C.white }, color: C.ink, align: 'center' } },
      { text: 'Không (cầm điện thoại)', options: { fill: { color: C.white }, color: C.ink, align: 'center' } },
    ],
    [
      { text: 'Cần kết nối Internet', options: { fill: { color: 'F8FAFC' }, color: C.navy, bold: true } },
      { text: 'Không (chỉ bật trực tuyến khi cần)', options: { fill: { color: C.softBlue }, color: C.navy, bold: true, align: 'center' } },
      { text: 'Không / Hạn chế', options: { fill: { color: 'F8FAFC' }, color: C.ink, align: 'center' } },
      { text: 'Bắt buộc có mạng Internet', options: { fill: { color: 'F8FAFC' }, color: C.ink, align: 'center' } },
    ],
    [
      { text: 'Bảo vệ quyền riêng tư', options: { fill: { color: C.white }, color: C.navy, bold: true } },
      { text: 'Cao (xử lý cục bộ trên thiết bị)', options: { fill: { color: C.softBlue }, color: C.navy, bold: true, align: 'center' } },
      { text: 'Trung bình', options: { fill: { color: C.white }, color: C.ink, align: 'center' } },
      { text: 'Thấp (gửi hình lên máy chủ)', options: { fill: { color: C.white }, color: C.ink, align: 'center' } },
    ],
    [
      { text: 'Khiếm thính & Khiếm thị', options: { fill: { color: 'F8FAFC' }, color: C.navy, bold: true } },
      { text: 'Hỗ trợ đồng thời cả hai nhóm', options: { fill: { color: C.softBlue }, color: C.navy, bold: true, align: 'center' } },
      { text: 'Chỉ hỗ trợ người khiếm thính', options: { fill: { color: 'F8FAFC' }, color: C.ink, align: 'center' } },
      { text: 'Thường tách rời từng nhóm', options: { fill: { color: 'F8FAFC' }, color: C.ink, align: 'center' } },
    ],
  ];

  s.addTable(tblRows, {
    x: 0.42,
    y: 2.28,
    w: 12.49,
    colW: [2.65, 3.64, 3.10, 3.10],
    rowH: [0.40, 0.37, 0.37, 0.37, 0.37],
    fontFace: FONT,
    fontSize: 14,
    valign: 'middle',
    border: { type: 'solid', pt: 0.8, color: C.cardBorder },
    margin: [3, 6, 3, 6],
  });

  // Row 3: 3 Authentic UI Screenshots (y = 4.28 .. 7.16, h = 2.88")
  // Each image is 1500x938 (aspect ratio = 1.59915). Using w = 3.74", h = 2.339" -> exact 0.0% distortion!
  const shots = [
    {
      x: 0.42,
      img: 'anh-03-pov.jpg',
      caption: 'Hình 1. Dịch ký hiệu VSL góc nhìn thứ nhất thành câu tiếng Việt.',
    },
    {
      x: 4.655,
      img: 'anh-04-robot.jpg',
      caption: 'Hình 2. Robot 3D biểu diễn ký hiệu VSL từ lời nói tiếng Việt.',
    },
    {
      x: 8.89,
      img: 'anh-05-khiemthi.jpg',
      caption: 'Hình 3. Chế độ dẫn đường khiếm thị với ra-đa cảnh báo vật cản.',
    },
  ];

  for (const sh of shots) {
    addCard(s, { x: sh.x, y: 4.28, w: 4.02, h: 2.88 });
    s.addImage({
      path: path.join(ASSETS_DIR, sh.img),
      x: sh.x + 0.14,
      y: 4.37,
      w: 3.74,
      h: 2.339,
    });
    // Subtle frame around screenshot
    s.addShape(pptx.ShapeType.rect, {
      x: sh.x + 0.14,
      y: 4.37,
      w: 3.74,
      h: 2.339,
      fill: { type: 'none' },
      line: { color: C.cardBorder, pt: 0.9 },
    });
    s.addText(sh.caption, {
      x: sh.x + 0.10,
      y: 6.73,
      w: 3.82,
      h: 0.40,
      fontFace: FONT,
      fontSize: 11.5,
      bold: true,
      color: C.navy,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
  }
}

// ============================================================================
// SLIDE 4 — Ý NGHĨA, KẾT LUẬN & HƯỚNG PHÁT TRIỂN
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 4);

  addSectionPill(s, 'Ý NGHĨA, KẾT LUẬN & HƯỚNG PHÁT TRIỂN', { y: 0.28, w: 7.80, h: 0.46, fontSize: 24 });

  // HERO BLOCK (Largest block on Page 4): Ý NGHĨA NHÂN VĂN (y = 0.86 .. 3.46, h = 2.60")
  addCard(s, { x: 0.42, y: 0.86, w: 12.49, h: 2.60, borderColor: C.outerBlue, borderPt: 1.8 });
  addCardPillHeader(s, 'Ý NGHĨA NHÂN VĂN — CÔNG NGHỆ VÌ SỰ HÒA NHẬP', {
    x: 2.47, y: 0.96, w: 8.40, h: 0.42, fill: C.navy, fontSize: 22,
  });

  const impacts = [
    {
      x: 0.60,
      badge: 'NGƯỜI KHIẾM THÍNH',
      headline: 'Trả lại tiếng nói tự tin',
      body: 'Tự tin giao tiếp ở trường học, bệnh viện, nơi công cộng mà không phụ thuộc phiên dịch viên.',
      fill: C.canvasBg,
      accent: C.outerBlue,
    },
    {
      x: 4.71,
      badge: 'NGƯỜI KHIẾM THỊ',
      headline: 'Thêm "đôi mắt" an toàn',
      body: 'Cảnh báo vật cản kịp thời bằng giọng nói tiếng Việt và rung, giúp tự di chuyển an toàn hơn.',
      fill: C.softCyan,
      accent: C.cyanBanner,
    },
    {
      x: 8.82,
      badge: 'CỘNG ĐỒNG & XÃ HỘI',
      headline: 'Hòa nhập & bảo vệ riêng tư',
      body: 'Thu hẹp khoảng cách số và tôn trọng trọn vẹn quyền riêng tư của người khuyết tật.',
      fill: C.softBlue,
      accent: C.navy,
    },
  ];

  for (const imp of impacts) {
    s.addShape(pptx.ShapeType.roundRect, {
      x: imp.x,
      y: 1.50,
      w: 3.91,
      h: 1.82,
      rectRadius: 0.10,
      fill: { color: imp.fill },
      line: { color: imp.accent, pt: 1.2 },
    });
    s.addShape(pptx.ShapeType.roundRect, {
      x: imp.x + 0.16,
      y: 1.62,
      w: 2.38,
      h: 0.30,
      rectRadius: 0.40,
      fill: { color: imp.accent },
      line: { type: 'none' },
    });
    s.addText(imp.badge, {
      x: imp.x + 0.16,
      y: 1.62,
      w: 2.38,
      h: 0.30,
      fontFace: FONT,
      fontSize: 11.5,
      bold: true,
      color: C.white,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
    s.addText(imp.headline, {
      x: imp.x + 0.16,
      y: 1.98,
      w: 3.59,
      h: 0.34,
      fontFace: FONT,
      fontSize: 16,
      bold: true,
      color: C.navy,
      valign: 'middle',
      margin: 0,
    });
    s.addText(imp.body, {
      x: imp.x + 0.16,
      y: 2.34,
      w: 3.59,
      h: 0.90,
      fontFace: FONT,
      fontSize: 14,
      color: C.ink,
      valign: 'top',
      margin: 0,
    });
  }

  // MIDDLE ROW: 3 Equal Cards — KẾT LUẬN | HẠN CHẾ | HƯỚNG PHÁT TRIỂN (y = 3.58 .. 6.26, h = 2.68")
  // Card 1: KẾT LUẬN
  addCard(s, { x: 0.42, y: 3.58, w: 4.02, h: 2.68 });
  addCardPillHeader(s, 'KẾT LUẬN', { x: 0.83, y: 3.68, w: 3.20, h: 0.40, fill: C.navy, fontSize: 22 });
  addBullets(
    s,
    [
      'Chế tạo mũ SignCam gọn nhẹ, chạy ổn định 4/4 mô-đun phần cứng.',
      'Robot 3D: 379 ký hiệu, 153/153 tư thế đạt, 56 FPS (đo trên trình duyệt headless).',
      'Dẫn đường khiếm thị nhận diện ngoại tuyến 11/20 nhóm vật thể.',
    ],
    { x: 0.54, y: 4.16, w: 3.78, h: 2.02, fontSize: 14, paraSpaceAfter: 6 }
  );

  // Card 2: HẠN CHẾ TRUNG THỰC
  addCard(s, { x: 4.655, y: 3.58, w: 4.02, h: 2.68 });
  addCardPillHeader(s, 'HẠN CHẾ', { x: 5.065, y: 3.68, w: 3.20, h: 0.40, fill: C.cyanBanner, fontSize: 22 });
  addBullets(
    s,
    [
      'Một số ký hiệu cần dừng ngắn cuối động tác để máy nhận chắc chắn.',
      'Một số từ còn ít người ký, cần mở rộng ≥ 3 người mỗi từ.',
      'Nhận diện vật thể mới phủ 11/20 nhóm; cần thử nghiệm thực địa thật.',
    ],
    { x: 4.775, y: 4.16, w: 3.78, h: 2.02, fontSize: 14, paraSpaceAfter: 6 }
  );

  // Card 3: HƯỚNG PHÁT TRIỂN
  addCard(s, { x: 8.89, y: 3.58, w: 4.02, h: 2.68 });
  addCardPillHeader(s, 'HƯỚNG PHÁT TRIỂN', { x: 9.15, y: 3.68, w: 3.50, h: 0.40, fill: C.outerBlue, fontSize: 22 });
  addBullets(
    s,
    [
      'Mở rộng dữ liệu ký hiệu VSL theo ba miền Bắc – Trung – Nam.',
      'Thu gọn bo mạch và tối ưu pin để mũ nhẹ, đeo thoải mái hơn.',
      'Bổ sung nhận diện vật cản ngoài trời và mở rộng nhóm đồ vật.',
    ],
    { x: 9.01, y: 4.16, w: 3.78, h: 2.02, fontSize: 14, paraSpaceAfter: 6 }
  );

  // FOOTER: TÀI LIỆU THAM KHẢO (y = 6.38 .. 7.16, h = 0.78")
  addCard(s, { x: 0.42, y: 6.38, w: 12.49, h: 0.78, fill: C.white, borderColor: C.cardBorder });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.54,
    y: 6.53,
    w: 2.18,
    h: 0.48,
    rectRadius: 0.25,
    fill: { color: C.softBlue },
    line: { color: C.cardBorder, pt: 1 },
  });
  s.addText('TÀI LIỆU\nTHAM KHẢO', {
    x: 0.54,
    y: 6.54,
    w: 2.18,
    h: 0.46,
    fontFace: FONT,
    fontSize: 11.5,
    bold: true,
    color: C.navy,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
  s.addText(
    '[1] Từ điển Ngôn ngữ Ký hiệu Việt Nam (VSL) — Viện VNIES & Trung tâm CED.   [2] Google MediaPipe Tasks Vision (Apache-2.0).\n' +
    '[3] Đề tài “Speak Your Mind” — ĐH Bách Khoa TP.HCM (HCMUT).   [4] Dự án mã nguồn mở “Look & Tell” (Apache-2.0).',
    {
      x: 2.86,
      y: 6.46,
      w: 9.94,
      h: 0.62,
      fontFace: FONT,
      fontSize: 11,
      color: C.muted,
      valign: 'middle',
      margin: 0,
    }
  );
}

await pptx.writeFile({ fileName: OUT_PPTX });
console.log('Generated PPTX:', OUT_PPTX);
