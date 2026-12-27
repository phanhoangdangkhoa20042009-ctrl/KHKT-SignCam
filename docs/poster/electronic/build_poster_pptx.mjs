/**
 * Build 4-Page Provincial KHKT Electronic Scientific Poster v3 (.pptx)
 * Slide format: 16:9 widescreen (33.867 cm x 19.05 cm = 13.3333" x 7.5")
 * Output: docs/poster/electronic/poster_dien_tu.pptx
 *
 * Synchronized 100% with Physical 3-Panel Poster v3:
 * - Slogan: CẤT TIẾNG · HIỂU LỜI · THẤY VẬT (no repeated "thay")
 * - Vietnam hearing (~2.5M) & vision (~2M) stats + "> 6,2 triệu ... cần sử dụng thiết bị hỗ trợ" (no cluttering source footnotes)
 * - "nhận diện được đồ vật thường dùng" + Object-Finder 4K UI plate
 * - Full-width enlarged Hat Diagram (component names only, no comparison table, no privacy bar)
 * - Exact VSL textbook citation: "Giáo trình Ngôn ngữ kí hiệu thực hành" (PGS.TS Trần Thị Thiệp chủ biên, NXB Đại học Sư phạm) & QIPEDC - Bộ GD&ĐT
 * - "379 ký hiệu được chuyển ngữ thành công · 153 tư thế được dịch thành công"
 * - 4 named modules: "1. Camera · 2. Màn hình TFT · 3. Micro · 4. Loa"
 * - Humanitarian block: big bold headline statements only; enlarged Future Development (no limitations/references clutter)
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import PptxGenJS from 'pptxgenjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ASSETS_V2 = path.join(__dirname, 'assets_v2');
const OUT_PPTX = path.join(__dirname, 'poster_dien_tu.pptx');

const FONT = 'Be Vietnam Pro';

const C = {
  outerBlue: '2563EB',
  blueDark: '1D4ED8',
  canvasBg: 'EFF6FF',
  white: 'FFFFFF',
  cardBorder: 'BFDBFE',
  navy: '1E3A8A',
  cyanBanner: '0077B6',
  cyanBright: '0EA5E9',
  violet: '5B21B6',
  violetMid: '7C3AED',
  softViolet: 'EDE9FE',
  paleViolet: 'F5F3FF',
  tealDark: '0F766E',
  softTeal: 'CCFBF1',
  paleTeal: 'F0FDFA',
  greenDark: '047857',
  softGreen: 'ECFDF5',
  softBlue: 'DBEAFE',
  softCyan: 'E0F2FE',
  ink: '0F172A',
  muted: '334155',
  dashLine: '3B82F6',
};

const pptx = new PptxGenJS();
pptx.layout = 'LAYOUT_WIDE';
pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
pptx.author = '';
pptx.company = '';
pptx.subject = '';
pptx.title = '';

function addBaseFrame(slide, pageNum) {
  slide.background = { color: C.outerBlue };
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.18,
    y: 0.16,
    w: 12.973,
    h: 7.14,
    rectRadius: 0.05,
    fill: { color: C.canvasBg },
    line: { color: '93C5FD', pt: 1 },
  });
  slide.addText(`Trang ${pageNum} / 4`, {
    x: 11.65,
    y: 7.30,
    w: 1.50,
    h: 0.20,
    fontFace: FONT,
    fontSize: 11,
    bold: true,
    color: C.white,
    align: 'right',
    margin: 0,
  });
}

function addSectionPill(slide, text, { y, w = 7.2, h = 0.44, fontSize = 22, showDivider = true, fill = C.navy }) {
  if (showDivider) {
    slide.addShape(pptx.ShapeType.line, {
      x: 0.38,
      y: y + h / 2,
      w: 12.57,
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

function addCard(slide, { x, y, w, h, fill = C.white, borderColor = C.cardBorder, borderPt = 1.35, radius = 0.06 }) {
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

function addCardPillHeader(slide, text, { x, y, w, h = 0.38, fill = C.navy, fontSize = 22 }) {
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

function addFlowBox(slide, text, { x, y, w, h, fill = C.softBlue, border = C.outerBlue, textColor = C.navy, fontSize = 14.5, bold = true }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x,
    y,
    w,
    h,
    rectRadius: 0.12,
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

function addArrow(slide, dir, { x, y, w, h, fill = C.outerBlue }) {
  const shape = dir === 'down' ? pptx.ShapeType.downArrow : pptx.ShapeType.rightArrow;
  slide.addShape(shape, { x, y, w, h, fill: { color: fill }, line: { type: 'none' } });
}

function addBullets(slide, items, { x, y, w, h, fontSize = 15, color = C.ink, bulletColor = C.outerBlue, paraSpaceAfter = 5 }) {
  const runs = [];
  items.forEach((item, idx) => {
    const isLast = idx === items.length - 1;
    runs.push({
      text: '•  ',
      options: { fontFace: FONT, fontSize, bold: true, color: bulletColor },
    });
    runs.push({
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
  slide.addText(runs, { x, y, w, h, fontFace: FONT, fontSize, color, valign: 'top', margin: [1, 3, 1, 3] });
}

// ============================================================================
// SLIDE 1 — THỰC TRẠNG VIỆT NAM, MỤC TIÊU & 3 LUỒNG (CẤT TIẾNG · HIỂU LỜI · THẤY VẬT)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 1);

  // Provincial Banner
  s.addShape(pptx.ShapeType.roundRect, {
    x: 0.95, y: 0.03, w: 11.43, h: 0.52, rectRadius: 0.42, fill: { color: C.cyanBanner }, line: { color: C.cyanBright, pt: 1.6 },
  });
  s.addText(
    [
      { text: 'CUỘC THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT DÀNH CHO HỌC SINH THCS VÀ THPT CẤP TỈNH\n', options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.white } },
      { text: 'NĂM HỌC 2025 – 2026', options: { fontFace: FONT, fontSize: 12.5, bold: true, color: C.softCyan } },
    ],
    { x: 1.15, y: 0.04, w: 11.03, h: 0.50, align: 'center', valign: 'middle', margin: 0 }
  );

  // Project Title (>= 32 pt)
  s.addText('Mũ Thông Minh AI SignCam Hat\nTrợ Lý Đa Giác Quan Cho Người Khuyết Tật', {
    x: 0.35, y: 0.56, w: 12.63, h: 0.90, fontFace: FONT, fontSize: 32, bold: true, color: C.navy, align: 'center', valign: 'middle', lineSpacingMultiple: 0.96, margin: 0,
  });

  // Meta + 3-Pillar Slogan Pills
  s.addText(
    [
      { text: 'LĨNH VỰC: ', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.navy } },
      { text: 'Hệ thống nhúng', options: { fontFace: FONT, fontSize: 14, bold: true, color: C.outerBlue } },
    ],
    { x: 0.38, y: 1.50, w: 3.10, h: 0.32, valign: 'middle', margin: 0 }
  );

  // 3 Slogan Badges in Center of Meta Bar
  const slogans = [
    { x: 3.46, w: 1.80, fill: C.violet, txt: 'CẤT TIẾNG' },
    { x: 5.34, w: 1.72, fill: C.outerBlue, txt: 'HIỂU LỜI' },
    { x: 7.14, w: 1.80, fill: C.tealDark, txt: 'THẤY VẬT' },
  ];
  for (const sg of slogans) {
    s.addShape(pptx.ShapeType.roundRect, { x: sg.x, y: sg.y || 1.49, w: sg.w, h: 0.34, rectRadius: 0.3, fill: { color: sg.fill }, line: { type: 'none' } });
    s.addText(sg.txt, { x: sg.x, y: 1.49, w: sg.w, h: 0.34, fontFace: FONT, fontSize: 14, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0 });
  }

  s.addShape(pptx.ShapeType.roundRect, {
    x: 9.12, y: 1.49, w: 3.83, h: 0.34, rectRadius: 0.22, fill: { color: C.white }, line: { color: C.outerBlue, pt: 1.3, dashType: 'sysDot' },
  });
  s.addText('MÃ SỐ DỰ ÁN: ...........................', {
    x: 9.18, y: 1.50, w: 3.71, h: 0.32, fontFace: FONT, fontSize: 14, bold: true, color: C.navy, align: 'center', valign: 'middle', margin: 0,
  });

  // Row 1 (y = 1.90 .. 3.94, h = 2.04"): VÌ SAO CÓ SIGNCAM & 3 NHÓM (left) + MỤC TIÊU ĐỀ TÀI (right)
  addCard(s, { x: 0.38, y: 1.90, w: 7.04, h: 2.04, borderColor: C.violet, borderPt: 1.5 });
  // 3 Big Vietnam Stat Chips inside top of Left Card (NO source footnotes!)
  const vnStats = [
    { x: 0.48, w: 2.16, col: C.cyanBanner, bg: C.softCyan, n: '≈ 2,5 triệu', l: 'suy giảm thính lực VN' },
    { x: 2.71, w: 2.06, col: C.tealDark, bg: C.softTeal, n: '≈ 2 triệu', l: 'suy giảm thị lực VN' },
    { x: 4.84, w: 2.48, col: C.navy, bg: C.softBlue, n: '> 6,2 triệu NKT', l: 'cần sử dụng thiết bị hỗ trợ' },
  ];
  for (const st of vnStats) {
    s.addShape(pptx.ShapeType.roundRect, { x: st.x, y: 1.98, w: st.w, h: 0.62, rectRadius: 0.10, fill: { color: st.bg }, line: { color: st.col, pt: 1 } });
    s.addText(
      [
        { text: `${st.n}\n`, options: { fontFace: FONT, fontSize: 14.5, bold: true, color: st.col } },
        { text: st.l, options: { fontFace: FONT, fontSize: 11.5, bold: true, color: C.ink } },
      ],
      { x: st.x + 0.04, y: 2.00, w: st.w - 0.08, h: 0.58, align: 'center', valign: 'middle', margin: 0 }
    );
  }
  addBullets(
    s,
    [
      'Người câm & khó nói: ký hiệu tay rất ít người xung quanh hiểu được.',
      'Người khiếm thính: khó nghe lời giảng ở lớp hay lời bác sĩ khi đi khám.',
      'Người khiếm thị: khó tự tìm các đồ vật thường dùng hằng ngày.',
    ],
    { x: 0.48, y: 2.66, w: 6.84, h: 1.24, fontSize: 14.5, bulletColor: C.violet, paraSpaceAfter: 2 }
  );

  // Right Card: MỤC TIÊU ĐỀ TÀI ("nhận diện được đồ vật thường dùng")
  addCard(s, { x: 7.52, y: 1.90, w: 5.43, h: 2.04, borderColor: C.outerBlue, borderPt: 1.6 });
  addCardPillHeader(s, 'MỤC TIÊU ĐỀ TÀI', { x: 8.34, y: 1.97, w: 3.80, h: 0.36, fill: C.outerBlue, fontSize: 22 });
  s.addShape(pptx.ShapeType.roundRect, {
    x: 7.64, y: 2.40, w: 5.19, h: 1.44, rectRadius: 0.10, fill: { color: C.softBlue }, line: { color: C.cardBorder, pt: 1 },
  });
  s.addText(
    'Tạo chiếc mũ gọn nhẹ tích hợp AI tại chỗ giúp người câm “cất tiếng nói”, người khiếm thính “hiểu lời nói” và người khiếm thị “nhận diện được đồ vật thường dùng” không cần găng tay hay Internet.',
    { x: 7.76, y: 2.43, w: 4.95, h: 1.38, fontFace: FONT, fontSize: 15, bold: true, color: C.navy, valign: 'middle', margin: 0 }
  );

  // Row 2: 3 HORIZONTALLY COLOR-SYNCHRONIZED METHOD LANES (y = 4.02 .. 7.20)
  addSectionPill(s, 'NGUYÊN LÝ 3 LUỒNG: CẤT TIẾNG · HIỂU LỜI · THẤY VẬT', { y: 4.00, w: 9.10, h: 0.40, fontSize: 22 });

  const lanes = [
    {
      y: 4.46, bg: C.paleViolet, bd: C.violetMid, roleBg: C.violet, inBg: C.softViolet,
      role: '1. CẤT TIẾNG',
      inTxt: 'Camera OV5647 nhìn tay',
      midTxt: 'Google MediaPipe 21 khớp tay',
      outTxt: 'Loa đọc & màn hình 1,44" hiện chữ',
      hasMpImg: true,
    },
    {
      y: 5.39, bg: C.canvasBg, bd: C.outerBlue, roleBg: C.outerBlue, inBg: C.softBlue,
      role: '2. HIỂU LỜI',
      inTxt: 'Micro INMP441 thu lời nói',
      midTxt: 'Tách từ khóa & xoay khớp 3D',
      outTxt: 'Chữ lớn & Robot 3D (379 ký hiệu)',
      hasMpImg: false,
    },
    {
      y: 6.32, bg: C.paleTeal, bd: C.tealDark, roleBg: C.tealDark, inBg: C.softTeal,
      role: '3. THẤY VẬT',
      inTxt: 'Gọi tên đồ vật cần tìm',
      midTxt: 'EfficientDet-Lite0 (11/20 nhóm đồ)',
      outTxt: 'Loa chỉ hướng giờ, mét & rung',
      hasMpImg: false,
    },
  ];

  for (const ln of lanes) {
    addCard(s, { x: 0.38, y: ln.y, w: 12.57, h: 0.86, fill: ln.bg, borderColor: ln.bd, borderPt: 1.5 });
    // Role pill
    addFlowBox(s, ln.role, { x: 0.48, y: ln.y + 0.11, w: 2.18, h: 0.64, fill: ln.roleBg, border: ln.roleBg, textColor: C.white, fontSize: 16, bold: true });
    // Input box
    addFlowBox(s, ln.inTxt, { x: 2.76, y: ln.y + 0.11, w: 2.72, h: 0.64, fill: ln.inBg, border: ln.bd, textColor: C.ink, fontSize: 14.5, bold: true });
    addArrow(s, 'right', { x: 5.54, y: ln.y + 0.32, w: 0.24, h: 0.22, fill: ln.roleBg });
    if (ln.hasMpImg) {
      // Mid box with official MediaPipe 21 hand landmarks diagram (2000x693 -> ratio 2.886 -> w = 1.62", h = 0.561")
      addCard(s, { x: 5.84, y: ln.y + 0.08, w: 3.64, h: 0.70, fill: C.white, borderColor: ln.roleBg, borderPt: 1.4 });
      s.addImage({ path: path.join(ASSETS_V2, 'algo_mp_hand.jpg'), x: 5.90, y: ln.y + 0.15, w: 1.62, h: 0.561 });
      s.addText('MediaPipe\n21 khớp tay', { x: 7.56, y: ln.y + 0.12, w: 1.86, h: 0.62, fontFace: FONT, fontSize: 14.5, bold: true, color: ln.roleBg, align: 'center', valign: 'middle', margin: 0 });
    } else {
      addFlowBox(s, ln.midTxt, { x: 5.84, y: ln.y + 0.11, w: 3.64, h: 0.64, fill: C.white, border: ln.roleBg, textColor: ln.roleBg, fontSize: 14.5, bold: true });
    }
    addArrow(s, 'right', { x: 9.54, y: ln.y + 0.32, w: 0.24, h: 0.22, fill: ln.roleBg });
    // Output box (full solid theme color!)
    addFlowBox(s, ln.outTxt, { x: 9.84, y: ln.y + 0.11, w: 3.00, h: 0.64, fill: ln.roleBg, border: ln.roleBg, textColor: C.white, fontSize: 14.5, bold: true });
  }
}

// ============================================================================
// SLIDE 2 — CẤU TẠO MŨ PHÓNG TO & QUÁ TRÌNH THỰC HIỆN 4 BƯỚC (BỎ RIÊNG TƯ, NÊU RÕ SÁCH VSL)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 2);

  addSectionPill(s, 'CẤU TẠO MŨ THÔNG MINH & QUÁ TRÌNH THỰC HIỆN', { y: 0.24, w: 8.80, h: 0.44, fontSize: 22 });

  // TOP FULL-WIDTH ENLARGED HAT DIAGRAM (hat_tree.jpg 2000x899 -> exact ratio 2.22469 -> w = 9.05", h = 4.068")
  addCard(s, { x: 0.38, y: 0.76, w: 12.57, h: 4.24, borderColor: C.outerBlue, borderPt: 1.6 });
  s.addImage({
    path: path.join(ASSETS_V2, 'hat_tree.jpg'),
    x: 2.14,
    y: 0.84,
    w: 9.05,
    h: 4.068, // exact 2000:899 = 2.22469 -> 0.0% distortion, huge readable component titles!
  });

  // BOTTOM 4 PROCESS STEPS CONNECTED BY ARROWS (y = 5.10 .. 7.20, h = 2.10" — NO Privacy Bar!)
  const steps = [
    {
      num: '1', x: 0.38, accent: C.violet,
      title: 'Chuẩn hóa sách VSL',
      body: 'Sách “Giáo trình Ngôn ngữ kí hiệu thực hành” (PGS.TS Trần Thị Thiệp, NXB ĐH Sư phạm) & QIPEDC.',
    },
    {
      num: '2', x: 3.57, accent: C.cyanBanner,
      title: 'Chế tạo mũ thông minh',
      body: 'Gắn gọn Raspberry Pi 4B, Camera OV5647, màn hình TFT, micro, loa & nguồn 5V trên mũ.',
    },
    {
      num: '3', x: 6.76, accent: C.outerBlue,
      title: 'Xây dựng mô hình AI',
      body: 'Chuyển ngữ ký hiệu 2 góc nhìn, Robot 3D 379 ký hiệu & nhận diện 11/20 nhóm đồ vật.',
    },
    {
      num: '4', x: 9.95, accent: C.tealDark,
      title: 'Đồng bộ công cụ',
      body: 'Chữ to dễ chạm; tích hợp vòm miệng 3D luyện nói, học ký hiệu 0,5× & trợ thính lọc ồn.',
    },
  ];

  steps.forEach((st, idx) => {
    addCard(s, { x: st.x, y: 5.08, w: 3.00, h: 2.12, borderColor: st.accent, borderPt: 1.5 });
    s.addShape(pptx.ShapeType.ellipse, { x: st.x + 0.12, y: 5.18, w: 0.36, h: 0.36, fill: { color: st.accent }, line: { type: 'none' } });
    s.addText(st.num, { x: st.x + 0.12, y: 5.18, w: 0.36, h: 0.36, fontFace: FONT, fontSize: 15, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0 });
    s.addText(st.title, { x: st.x + 0.54, y: 5.18, w: 2.38, h: 0.36, fontFace: FONT, fontSize: 15.5, bold: true, color: st.accent, valign: 'middle', margin: 0 });
    s.addText(st.body, { x: st.x + 0.14, y: 5.60, w: 2.72, h: 1.52, fontFace: FONT, fontSize: 14, color: C.ink, valign: 'top', margin: 0 });
    if (idx < 3) {
      addArrow(s, 'right', { x: st.x + 3.02, y: 6.02, w: 0.15, h: 0.22, fill: st.accent });
    }
  });
}

// ============================================================================
// SLIDE 3 — KẾT QUẢ & TÁC DỤNG THỰC TẾ (BỎ BẢNG SO SÁNH, PHÓNG TO 3 CỤM KẾT QUẢ + ĐA GIAO DIỆN)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 3);

  addSectionPill(s, 'KẾT QUẢ KIỂM CHỨNG & TÁC DỤNG THỰC TẾ', { y: 0.24, w: 8.10, h: 0.44, fontSize: 23 });

  const clusters = [
    {
      x: 0.38,
      accent: C.violet,
      tint: C.softViolet,
      big: '379 ký hiệu chuyển ngữ thành công',
      sub: '153 tư thế dịch thành công · 0 lỗi khớp · 56 FPS (đo trên trình duyệt headless)',
      img: 'plate_vsl_2way.jpg',
      benefit: 'Tác dụng: Người câm, khiếm thính tự tin trò chuyện 2 chiều ở lớp học, bệnh viện không cần phiên dịch.',
    },
    {
      x: 4.645,
      accent: C.tealDark,
      tint: C.softTeal,
      big: '11/20 nhóm đồ vật thường dùng',
      sub: 'Tìm đồ bằng giọng nói: Chai nước · Cái ly · Điện thoại · Chìa khóa · Bàn ghế',
      img: 'plate_object_finder.jpg',
      benefit: 'Tác dụng: Người khiếm thị gọi tên đồ vật, mũ đọc vị trí và hướng đồng hồ để tự đưa tay lấy đúng vật.',
    },
    {
      x: 8.91,
      accent: C.outerBlue,
      tint: C.softBlue,
      big: '4/4 mô-đun chạy cùng lúc trên mũ',
      sub: '1. Camera · 2. Màn hình TFT · 3. Micro · 4. Loa (kèm 3 công cụ tự luyện)',
      img: 'plate_rehab_3in1.jpg',
      benefit: 'Tác dụng: Tự nhìn vòm miệng 3D tập phát âm, học ký hiệu chậm 0,5× tại nhà và lọc ồn nơi đông người.',
    },
  ];

  for (const cl of clusters) {
    addCard(s, { x: cl.x, y: 0.78, w: 4.04, h: 5.84, borderColor: cl.accent, borderPt: 1.6 });
    s.addShape(pptx.ShapeType.roundRect, {
      x: cl.x + 0.12, y: 0.88, w: 3.80, h: 1.20, rectRadius: 0.10, fill: { color: cl.tint }, line: { type: 'none' },
    });
    s.addText(cl.big, {
      x: cl.x + 0.14, y: 0.92, w: 3.76, h: 0.42, fontFace: FONT, fontSize: 15, bold: true, color: cl.accent, align: 'center', valign: 'middle', margin: 0,
    });
    s.addText(cl.sub, {
      x: cl.x + 0.16, y: 1.36, w: 3.72, h: 0.68, fontFace: FONT, fontSize: 13, bold: true, color: C.ink, align: 'center', valign: 'middle', margin: 0,
    });
    // 2000x1250 plate -> exact 1.6:1 = 3.80" x 2.375" (0.0% distortion!)
    s.addImage({
      path: path.join(ASSETS_V2, cl.img),
      x: cl.x + 0.12,
      y: 2.16,
      w: 3.80,
      h: 2.375,
    });
    // Green Tác dụng box
    s.addShape(pptx.ShapeType.roundRect, {
      x: cl.x + 0.12, y: 4.64, w: 3.80, h: 1.86, rectRadius: 0.10, fill: { color: C.softGreen }, line: { color: C.greenDark, pt: 1.2 },
    });
    s.addText(cl.benefit, {
      x: cl.x + 0.22, y: 4.70, w: 3.60, h: 1.74, fontFace: FONT, fontSize: 14.5, bold: true, color: C.ink, valign: 'middle', margin: 0,
    });
  }

  // Honest field-test banner at bottom
  addCard(s, { x: 0.38, y: 6.72, w: 12.57, h: 0.48, fill: C.paleTeal, borderColor: C.tealDark, borderPt: 1.4 });
  s.addText('Độ chính xác chuyển ngữ trên camera thật: Đang thử nghiệm thực địa', {
    x: 0.50, y: 6.74, w: 12.33, h: 0.44, fontFace: FONT, fontSize: 15, bold: true, color: C.tealDark, align: 'center', valign: 'middle', margin: 0,
  });
}

// ============================================================================
// SLIDE 4 — Ý NGHĨA NHÂN VĂN (CHỈ DÒNG CHỮ TO), KẾT LUẬN & HƯỚNG PHÁT TRIỂN (PHÓNG TO)
// ============================================================================
{
  const s = pptx.addSlide();
  addBaseFrame(s, 4);

  addSectionPill(s, 'Ý NGHĨA NHÂN VĂN, KẾT LUẬN & HƯỚNG PHÁT TRIỂN', { y: 0.26, w: 9.10, h: 0.46, fontSize: 22 });

  // HERO BLOCK: Ý NGHĨA NHÂN VĂN — ONLY BIG BOLD HEADLINES (NO SMALL SUBTEXT!)
  addCard(s, { x: 0.38, y: 0.84, w: 12.57, h: 3.04, borderColor: C.outerBlue, borderPt: 1.8 });
  addCardPillHeader(s, 'Ý NGHĨA NHÂN VĂN', { x: 4.26, y: 0.94, w: 4.80, h: 0.40, fill: C.navy, fontSize: 22 });

  const humBanners = [
    { y: 1.46, fill: C.violet, txt: 'Trao lại tiếng nói & sự tự tin cho người câm, khiếm thính' },
    { y: 2.22, fill: C.tealDark, txt: 'Giúp người khiếm thị dễ dàng tìm thấy đồ vật quanh mình' },
    { y: 2.98, fill: C.navy, txt: 'Gói gọn sự sẻ chia ấm áp trong chiếc mũ bình dị mỗi ngày' },
  ];
  for (const hb of humBanners) {
    s.addShape(pptx.ShapeType.roundRect, {
      x: 0.62, y: hb.y, w: 12.09, h: 0.66, rectRadius: 0.20, fill: { color: hb.fill }, line: { type: 'none' },
    });
    s.addText(hb.txt, {
      x: 0.78, y: hb.y, w: 11.77, h: 0.66, fontFace: FONT, fontSize: 20, bold: true, color: C.white, align: 'center', valign: 'middle', margin: 0,
    });
  }

  // BOTTOM ROW: 2 LARGE EQUAL CARDS — KẾT LUẬN | HƯỚNG PHÁT TRIỂN (dropped Hạn chế & Nguồn!)
  addCard(s, { x: 0.38, y: 4.04, w: 6.18, h: 3.12, borderColor: C.navy, borderPt: 1.6 });
  addCardPillHeader(s, 'KẾT LUẬN', { x: 1.77, y: 4.16, w: 3.40, h: 0.42, fill: C.navy, fontSize: 22 });
  addBullets(
    s,
    [
      'Hoàn thiện mũ chạy đồng thời 4/4 mô-đun (Camera · Màn hình TFT · Micro · Loa), nâng cấp lên Raspberry Pi 4B + OV5647.',
      '379 ký hiệu được chuyển ngữ thành công, 153 tư thế được dịch thành công (0 lỗi khớp, 56 FPS đo trên trình duyệt headless).',
      'Nhận diện ngoại tuyến 11/20 nhóm đồ vật thường dùng giúp người khiếm thị tìm đồ bằng giọng nói.',
    ],
    { x: 0.54, y: 4.70, w: 5.86, h: 2.36, fontSize: 15, bulletColor: C.navy, paraSpaceAfter: 8 }
  );

  addCard(s, { x: 6.77, y: 4.04, w: 6.18, h: 3.12, borderColor: C.outerBlue, borderPt: 1.6 });
  addCardPillHeader(s, 'HƯỚNG PHÁT TRIỂN', { x: 7.96, y: 4.16, w: 3.80, h: 0.42, fill: C.outerBlue, fontSize: 22 });
  addBullets(
    s,
    [
      'Mở rộng vốn ký hiệu VSL theo cả 3 miền Bắc – Trung – Nam.',
      'Nhận diện trọn 20/20 nhóm đồ vật sinh hoạt thường dùng & mệnh giá tiền Việt Nam.',
      'Thu gọn hơn nữa cụm mạch & tăng thời lượng nguồn tích hợp ngay trên mũ.',
    ],
    { x: 6.93, y: 4.70, w: 5.86, h: 2.36, fontSize: 16, bulletColor: C.outerBlue, paraSpaceAfter: 10 }
  );
}

await pptx.writeFile({ fileName: OUT_PPTX });
console.log('Generated v3 PPTX:', OUT_PPTX);
