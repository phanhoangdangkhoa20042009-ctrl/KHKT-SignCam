/**
 * Build 3-Panel Physical Exhibition Poster v3 (50x150 · 100x150 · 50x150 cm)
 * Incorporates all 10 image comments + print-distance readability optimization:
 * - Wing 1: Vietnam hearing (~2.5M) & vision (~2M) stats + "> 6,2 triệu ... cần sử dụng thiết bị hỗ trợ";
 *   NO source footnotes, NO tiny newspaper clippings; "nhận diện được đồ vật thường dùng"; HUGE 38-42pt body text!
 * - Slogan: "CẤT TIẾNG · HIỂU LỜI · THẤY VẬT" (zero repetition of "thay")
 * - Center Panel: Full-width enlarged 4.2K Hat Diagram (ONLY component names, NO locations, NO comparison table);
 *   3 horizontally color-synchronized method rows (Violet / Blue / Teal), Row 3 focused on finding everyday objects;
 *   4-step process naming exact VSL book ("Giáo trình Ngôn ngữ kí hiệu thực hành" - PGS.TS Trần Thị Thiệp, NXB Đại học Sư phạm & QIPEDC);
 *   NO privacy bar / NO "bảo vệ riêng tư".
 * - Wing 3: "379 ký hiệu được chuyển ngữ thành công · 153 tư thế được dịch thành công";
 *   Cluster 2 focused on finding everyday objects (with 4K Object-Finder UI);
 *   Cluster 3 naming all 4 modules ("Camera · Màn hình TFT · Micro · Loa");
 *   Humanitarian block with ONLY big bold headline banners (no small subtext);
 *   Full-width enlarged "HƯỚNG PHÁT TRIỂN" (dropped limitations & references).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { scrubPdfBuffer } from '../pdf/export_and_verify_pdfs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.resolve(__dirname, '..', 'fonts');
const ASSETS = path.join(__dirname, 'assets', 'final_v2');
const OUT_PDF = path.resolve(__dirname, '..', 'pdf', 'poster-vat-ly-3-trang.pdf');
const OUT_HTML = path.join(__dirname, 'poster_vat_ly.html');

const uri = (p, mime = 'image/jpeg') => `data:${mime};base64,${fs.readFileSync(p).toString('base64')}`;
const I = (name) => uri(path.join(ASSETS, name));

const fontCss = [
  ['BeVietnamPro-Regular.ttf', 400],
  ['BeVietnamPro-Medium.ttf', 500],
  ['BeVietnamPro-Bold.ttf', 700],
  ['BeVietnamPro-ExtraBold.ttf', 800],
]
  .map(
    ([f, w]) =>
      `@font-face{font-family:'Be Vietnam Pro';font-style:normal;font-weight:${w};src:url(${uri(
        path.join(FONTS, f),
        'font/ttf'
      )}) format('truetype')}`
  )
  .join('\n');

const ARW = (color = '#2563EB') =>
  `<svg viewBox="0 0 54 36" class="arw" aria-hidden="true"><path d="M2 12 H30 V2 L52 18 L30 34 V24 H2 Z" fill="${color}"/></svg>`;

const CSS = `
${fontCss}
:root {
  --blue: #2563EB;
  --blue-dark: #1D4ED8;
  --bg: #EFF6FF;
  --navy: #1E3A8A;
  --cyan: #0077B6;
  --teal: #0F766E;
  --violet: #5B21B6;
  --violet-mid: #7C3AED;
  --green: #047857;
  --ink: #0F172A;
  --muted: #334155;
  --line: #BFDBFE;
}
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  font-family: 'Be Vietnam Pro', sans-serif;
  color: var(--ink);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}
@page wing { size: 50cm 150cm; margin: 0; }
@page center { size: 100cm 150cm; margin: 0; }

.panel {
  background: var(--blue);
  padding: 1.25cm;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  break-after: page;
  page-break-after: always;
}
.panel:last-child { break-after: auto; page-break-after: auto; }
.wing { page: wing; width: 50cm; height: 150cm; }
.center { page: center; width: 100cm; height: 150cm; }

.canvas {
  flex: 1 1 auto;
  background: var(--bg);
  border-radius: 2.0cm;
  border: 0.14cm solid #93C5FD;
  padding: 1.55cm 1.55cm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1.1cm;
  overflow: hidden;
}
.center .canvas {
  padding: 0 2.0cm 1.45cm 2.0cm;
  gap: 0.85cm;
}
.sec {
  display: flex;
  flex-direction: column;
  gap: 0.95cm;
}
.center .sec {
  gap: 0.82cm;
}

.pill-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.pill-bar::before {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 50%;
  border-top: 0.16cm dashed #3B82F6;
}
.pill {
  position: relative;
  z-index: 1;
  background: var(--navy);
  color: #FFFFFF;
  border: 0.15cm solid #FFFFFF;
  border-radius: 999px;
  padding: 0.68cm 2.3cm;
  font-size: 56pt;
  font-weight: 800;
  text-transform: uppercase;
  text-align: center;
  line-height: 1.12;
  letter-spacing: 0.015em;
}
.center .pill {
  font-size: 60pt;
  padding: 0.58cm 3.2cm;
}

img { display: block; }

/* ===== WING 1 (CANH TRAI — ZERO CLUTTER, BILLBOARD PRINT FONTS 46-92pt) ===== */
.human-quote {
  background: linear-gradient(135deg, #1E3A8A, #1D4ED8);
  color: #FFFFFF;
  border-radius: 1.3cm;
  padding: 1.75cm 1.7cm;
  border: 0.15cm solid #93C5FD;
}
.human-quote .hq-main {
  font-size: 55pt;
  font-weight: 800;
  line-height: 1.32;
  text-align: center;
}

.vn-grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.0cm;
}
.vn-stat-card {
  background: #FFFFFF;
  border: 0.16cm solid var(--line);
  border-top: 0.72cm solid var(--cyan);
  border-radius: 1.15cm;
  padding: 1.45cm 1.15cm;
  text-align: center;
}
.vn-stat-card b {
  display: block;
  font-size: 84pt;
  font-weight: 800;
  color: var(--cyan);
  line-height: 1.04;
}
.vn-stat-card span {
  display: block;
  font-size: 41pt;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.34;
  margin-top: 0.5cm;
}

.vn-hero-bar {
  background: #FFFFFF;
  border: 0.2cm solid var(--blue);
  border-left: 0.8cm solid var(--navy);
  border-radius: 1.2cm;
  padding: 1.5cm 1.4cm;
  text-align: center;
}
.vn-hero-bar b {
  display: block;
  font-size: 92pt;
  font-weight: 800;
  color: var(--navy);
  line-height: 1.04;
}
.vn-hero-bar .vh-l1 {
  font-size: 46pt;
  font-weight: 800;
  color: var(--ink);
  margin-top: 0.38cm;
  line-height: 1.26;
}
.vn-hero-bar .vh-l2 {
  display: inline-block;
  margin-top: 0.48cm;
  background: #DBEAFE;
  color: var(--navy);
  font-size: 45pt;
  font-weight: 800;
  padding: 0.4cm 1.25cm;
  border-radius: 999px;
}

.grp-card {
  background: #FFFFFF;
  border-radius: 1.2cm;
  border: 0.2cm solid var(--blue);
  overflow: hidden;
}
.grp-head {
  padding: 0.92cm 1.3cm;
  color: #FFFFFF;
  background: var(--blue);
  font-size: 46pt;
  font-weight: 800;
  line-height: 1.2;
}
.grp-body {
  padding: 1.3cm 1.35cm 1.38cm;
}

ul.big-bullets {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.8cm;
}
ul.big-bullets li {
  position: relative;
  padding-left: 1.35cm;
  font-size: 46.5pt;
  font-weight: 500;
  line-height: 1.38;
}
ul.big-bullets li::before {
  content: '•';
  position: absolute;
  left: 0;
  top: -0.1cm;
  font-size: 54pt;
  font-weight: 800;
  color: var(--blue);
}
.b-violet li::before { color: var(--violet) !important; }
.b-teal li::before { color: var(--teal) !important; }

.goal-card {
  background: #FFFFFF;
  border: 0.22cm solid var(--blue);
  border-radius: 1.25cm;
  padding: 1.55cm 1.45cm;
}
.rq-banner {
  background: #DBEAFE;
  border: 0.16cm solid var(--blue);
  border-radius: 1.0cm;
  padding: 1.3cm 1.3cm;
  font-size: 46pt;
  line-height: 1.4;
  margin-bottom: 1.2cm;
}
ol.goals {
  list-style: none;
  margin: 0;
  padding: 0;
  counter-reset: g;
  display: flex;
  flex-direction: column;
  gap: 0.98cm;
}
ol.goals li {
  counter-increment: g;
  position: relative;
  padding-left: 2.65cm;
  font-size: 45.5pt;
  line-height: 1.38;
}
ol.goals li::before {
  content: counter(g);
  position: absolute;
  left: 0;
  top: 0.1cm;
  width: 2.05cm;
  height: 2.05cm;
  border-radius: 50%;
  background: var(--navy);
  color: #FFFFFF;
  font-size: 38pt;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ===== CENTER PANEL (TAM GIUA 100x150) ===== */
.top-header {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.comp-banner {
  width: 90cm;
  background: var(--cyan);
  border: 0.18cm solid #0EA5E9;
  border-top: none;
  border-radius: 0 0 2.4cm 2.4cm;
  padding: 0.98cm 2.8cm 1.08cm;
  text-align: center;
  color: #FFFFFF;
}
.comp-banner .cb-l1 {
  font-size: 35pt;
  font-weight: 800;
  line-height: 1.3;
}
.comp-banner .cb-l2 {
  font-size: 39pt;
  font-weight: 800;
  color: #E0F2FE;
  margin-top: 0.2cm;
}
.hero-title {
  font-size: 86pt;
  font-weight: 800;
  color: var(--navy);
  text-align: center;
  line-height: 1.14;
  margin: 0.88cm 0 0.65cm;
}
.meta-bar {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 0.4cm;
}
.meta-field {
  font-size: 40pt;
  font-weight: 800;
  color: var(--navy);
}
.meta-field span { color: var(--blue); }
.meta-code {
  background: #FFFFFF;
  border: 0.16cm dashed var(--blue);
  border-radius: 0.95cm;
  padding: 0.5cm 1.85cm;
  font-size: 37pt;
  font-weight: 800;
  color: var(--navy);
}

/* 3-Pillar Project Slogan Strip (NO repeated "thay") */
.trio-strip {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.1cm;
}
.trio-pill {
  border-radius: 1.15cm;
  padding: 0.95cm 1.15cm;
  color: #FFFFFF;
  text-align: center;
}
.trio-pill b {
  display: block;
  font-size: 58pt;
  font-weight: 800;
  line-height: 1.06;
  letter-spacing: 0.02em;
}
.trio-pill span {
  display: block;
  font-size: 32pt;
  font-weight: 700;
  margin-top: 0.24cm;
}

/* Full-Width Enlarged Hat Diagram */
.hat-full-card {
  background: #FFFFFF;
  border: 0.18cm solid var(--blue);
  border-radius: 1.25cm;
  padding: 0.58cm;
}
.hat-full-card img {
  width: 100%;
  height: auto;
  border-radius: 0.85cm;
}

/* Color-Synchronized 3-Lane Core Architecture */
.method-lanes {
  display: flex;
  flex-direction: column;
  gap: 0.82cm;
}
.m-lane {
  border-radius: 1.2cm;
  padding: 0.82cm 1.0cm;
  display: grid;
  grid-template-columns: 15.6cm 1fr;
  gap: 0.92cm;
  align-items: stretch;
  border-width: 0.18cm;
  border-style: solid;
}
.m-lane.lane-violet {
  background: #F5F3FF;
  border-color: var(--violet-mid);
}
.m-lane.lane-blue {
  background: #EFF6FF;
  border-color: var(--blue);
}
.m-lane.lane-teal {
  background: #F0FDFA;
  border-color: var(--teal);
}

.m-role {
  border-radius: 0.95cm;
  padding: 0.95cm 1.0cm;
  color: #FFFFFF;
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.m-role b {
  font-size: 50pt;
  font-weight: 800;
  line-height: 1.08;
}
.m-role span {
  font-size: 31pt;
  font-weight: 700;
  line-height: 1.3;
  margin-top: 0.34cm;
}
.m-flow {
  display: grid;
  grid-template-columns: 0.88fr 1.75cm 1.38fr 1.75cm 0.98fr;
  align-items: stretch;
  gap: 0.25cm;
}
.arw {
  width: 1.6cm;
  height: 1.18cm;
  align-self: center;
  justify-self: center;
}
.m-box {
  border-radius: 0.9cm;
  padding: 0.8cm 0.88cm;
  display: flex;
  flex-direction: column;
  justify-content: center;
  border-width: 0.14cm;
  border-style: solid;
}
/* Horizontal Color Pull Across Every Card in Each Row */
.lane-violet .m-box.in  { background: #EDE9FE; border-color: #8B5CF6; }
.lane-violet .m-box.mid { background: #FFFFFF; border-color: var(--violet); border-width: 0.17cm; }
.lane-violet .m-box.out { background: var(--violet); border-color: var(--violet); color: #FFFFFF; }

.lane-blue .m-box.in  { background: #DBEAFE; border-color: #3B82F6; }
.lane-blue .m-box.mid { background: #FFFFFF; border-color: var(--blue); border-width: 0.17cm; }
.lane-blue .m-box.out { background: var(--blue-dark); border-color: var(--blue-dark); color: #FFFFFF; }

.lane-teal .m-box.in  { background: #CCFBF1; border-color: #14B8A6; }
.lane-teal .m-box.mid { background: #FFFFFF; border-color: var(--teal); border-width: 0.17cm; }
.lane-teal .m-box.out { background: var(--teal); border-color: var(--teal); color: #FFFFFF; }

.m-step-tag {
  display: inline-block;
  align-self: flex-start;
  font-size: 23pt;
  font-weight: 800;
  padding: 0.16cm 0.65cm;
  border-radius: 999px;
  margin-bottom: 0.36cm;
}
.lane-violet .m-step-tag { background: #DDD6FE; color: var(--violet); }
.lane-blue   .m-step-tag { background: #BFDBFE; color: var(--navy); }
.lane-teal   .m-step-tag { background: #99F6E4; color: #115E59; }
.m-box.out   .m-step-tag { background: rgba(255,255,255,0.22); color: #FFFFFF; }

.m-box h5 {
  margin: 0 0 0.28cm;
  font-size: 35pt;
  font-weight: 800;
  color: var(--navy);
  line-height: 1.2;
}
.lane-violet .m-box.in h5, .lane-violet .m-box.mid h5 { color: var(--violet); }
.lane-teal   .m-box.in h5, .lane-teal   .m-box.mid h5 { color: var(--teal); }
.m-box.out h5 { color: #FFFFFF; }

.m-box p {
  margin: 0;
  font-size: 30.5pt;
  line-height: 1.33;
}
.m-box.out p { color: #F8FAFC; }

.algo-imgs {
  display: grid;
  grid-template-columns: 1.75fr 0.85fr;
  gap: 0.45cm;
  align-items: center;
  margin-bottom: 0.38cm;
}
.algo-imgs img {
  width: 100%;
  height: 7.2cm;
  object-fit: contain;
  background: #FFFFFF;
  border-radius: 0.45cm;
  border: 0.08cm solid #DDD6FE;
}
.pose-trio-inline {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.42cm;
  margin-bottom: 0.38cm;
}
.pose-trio-inline img {
  width: 100%;
  height: 7.2cm;
  object-fit: cover;
  border-radius: 0.45cm;
}
.speech-quote {
  background: rgba(255,255,255,0.18);
  border: 0.09cm solid rgba(255,255,255,0.45);
  color: #FFFFFF;
  border-radius: 0.7cm;
  padding: 0.5cm 0.65cm;
  font-size: 31.5pt;
  font-weight: 800;
  line-height: 1.25;
  margin-bottom: 0.38cm;
  text-align: center;
}
.tflite-diagram {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4cm;
  margin-bottom: 0.42cm;
}
.tf-stage {
  background: #CCFBF1;
  border: 0.12cm solid var(--teal);
  border-radius: 0.6cm;
  padding: 0.58cm 0.45cm;
  text-align: center;
}
.tf-stage b {
  display: block;
  font-size: 28pt;
  color: #115E59;
}
.tf-stage span {
  display: block;
  font-size: 25pt;
  font-weight: 700;
  color: var(--ink);
  margin-top: 0.16cm;
}

/* 4-Step Execution (NO Privacy Bar, Explicit VSL Book Citation, Large Fonts) */
.proc-4 {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1.0cm;
}
.proc-card {
  background: #FFFFFF;
  border: 0.14cm solid var(--line);
  border-top: 0.6cm solid var(--blue);
  border-radius: 1.05cm;
  padding: 1.05cm 1.1cm;
}
.proc-card h5 {
  margin: 0 0 0.4cm;
  font-size: 36pt;
  font-weight: 800;
  color: var(--navy);
  line-height: 1.2;
}
.proc-card p {
  margin: 0;
  font-size: 30.5pt;
  line-height: 1.35;
}

/* ===== WING 3 (CANH PHAI — RESULTS, OBJECT FINDER, 4 MODULES, BIG HUMANITARIAN, DEV ROADMAP) ===== */
.impact-cluster {
  background: #FFFFFF;
  border-radius: 1.25cm;
  border: 0.19cm solid var(--blue);
  padding: 1.2cm 1.22cm;
  display: flex;
  flex-direction: column;
  gap: 0.72cm;
}
.ic-top-stack {
  border-bottom: 0.11cm solid #E2E8F0;
  padding-bottom: 0.56cm;
  display: flex;
  flex-direction: column;
  gap: 0.28cm;
}
.ic-headline {
  font-size: 46pt;
  font-weight: 800;
  line-height: 1.18;
}
.ic-subline {
  font-size: 31.5pt;
  font-weight: 700;
  color: var(--muted);
  line-height: 1.3;
}
.collage-2 {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 0.6cm;
  align-items: stretch;
}
.collage-2 img {
  width: 100%;
  height: 13.6cm;
  object-fit: cover;
  object-position: top;
  border-radius: 0.6cm;
  border: 0.1cm solid var(--line);
}
.finder-pair {
  display: grid;
  grid-template-columns: 1.26fr 0.94fr;
  gap: 0.6cm;
  align-items: stretch;
}
.finder-pair img {
  width: 100%;
  height: 13.4cm;
  object-fit: contain;
  background: #F8FAFC;
  padding: 0.22cm;
  border-radius: 0.6cm;
  border: 0.11cm solid #99F6E4;
}
.collage-3 {
  display: grid;
  grid-template-columns: 0.85fr 1fr 1.25fr;
  gap: 0.55cm;
  align-items: stretch;
}
.collage-3 img {
  width: 100%;
  height: 12.0cm;
  object-fit: cover;
  object-position: top;
  border-radius: 0.6cm;
  border: 0.1cm solid var(--line);
}
.benefit-box {
  background: #ECFDF5;
  border-left: 0.64cm solid var(--green);
  border-radius: 0.72cm;
  padding: 0.84cm 1.0cm;
  font-size: 36pt;
  line-height: 1.36;
}
.benefit-box b { color: var(--green); }

.field-test-note {
  background: #F0FDFA;
  border: 0.16cm dashed var(--teal);
  border-radius: 0.95cm;
  padding: 0.82cm 1.05cm;
  font-size: 34pt;
  font-weight: 800;
  color: var(--teal);
  text-align: center;
}

/* Humanitarian Block — ONLY Big Bold Headlines (Zero Small Subtext!) */
.hum-grid {
  display: flex;
  flex-direction: column;
  gap: 0.82cm;
}
.hum-banner {
  border-radius: 1.1cm;
  padding: 1.22cm 1.3cm;
  color: #FFFFFF;
  font-size: 41.5pt;
  font-weight: 800;
  line-height: 1.28;
  text-align: center;
}

/* Full-Width Enlarged Future Development Block */
.dev-card {
  background: #FFFFFF;
  border: 0.2cm solid var(--blue);
  border-radius: 1.2cm;
  padding: 1.35cm 1.35cm;
}
.dev-card ul.big-bullets { gap: 0.75cm; }
.dev-card ul.big-bullets li {
  font-size: 39.5pt;
  line-height: 1.36;
}
`;

// ==================== PANEL 1: CANH TRAI (50 x 150 cm) ====================
const PANEL_1 = `
<section class="panel wing" id="panel-left">
  <div class="canvas">
    <div class="sec">
      <div class="pill-bar"><div class="pill">Vì sao có SignCam?</div></div>
      <div class="human-quote">
        <div class="hq-main">“Ai cũng mong được nói điều mình nghĩ, nghe lời người thân và chạm tới đồ vật quanh mình.”</div>
      </div>
      <div class="vn-grid-2">
        <div class="vn-stat-card">
          <b>≈ 2,5 triệu</b>
          <span>người suy giảm thính lực, nghe – nói tại Việt Nam</span>
        </div>
        <div class="vn-stat-card" style="border-top-color: var(--teal);">
          <b style="color: var(--teal);">≈ 2 triệu</b>
          <span>người mù và suy giảm thị lực tại Việt Nam</span>
        </div>
      </div>
      <div class="vn-hero-bar">
        <b>&gt; 6,2 triệu</b>
        <div class="vh-l1">người khuyết tật tại Việt Nam</div>
        <div class="vh-l2">cần sử dụng thiết bị hỗ trợ</div>
      </div>
    </div>

    <div class="sec">
      <div class="pill-bar"><div class="pill">Thực trạng 3 nhóm</div></div>

      <div class="grp-card" style="border-color: var(--violet);">
        <div class="grp-head" style="background: var(--violet);">1. NGƯỜI CÂM &amp; KHÓ KHĂN VỀ NÓI</div>
        <div class="grp-body">
          <ul class="big-bullets b-violet">
            <li>Muốn bày tỏ suy nghĩ nhưng không cất được tiếng nói.</li>
            <li>Ký hiệu tay rất ít người xung quanh hiểu được.</li>
          </ul>
        </div>
      </div>

      <div class="grp-card" style="border-color: var(--blue);">
        <div class="grp-head" style="background: var(--blue);">2. NGƯỜI KHIẾM THÍNH</div>
        <div class="grp-body">
          <ul class="big-bullets">
            <li>Khó nghe lời giảng ở lớp hay lời bác sĩ dặn khi khám bệnh.</li>
            <li>Thiếu người phiên dịch ký hiệu đồng hành trực tiếp.</li>
          </ul>
        </div>
      </div>

      <div class="grp-card" style="border-color: var(--teal);">
        <div class="grp-head" style="background: var(--teal);">3. NGƯỜI KHIẾM THỊ</div>
        <div class="grp-body">
          <ul class="big-bullets b-teal">
            <li>Khó tự tìm và nhận biết các đồ vật thường dùng hằng ngày.</li>
            <li>Dễ lúng túng khi lấy chai nước, cái ly, chìa khóa, điện thoại.</li>
          </ul>
        </div>
      </div>
    </div>

    <div class="sec">
      <div class="pill-bar"><div class="pill">Mục tiêu đề tài</div></div>
      <div class="goal-card">
        <div class="rq-banner">
          Tạo chiếc mũ gọn nhẹ giúp người câm <b>“cất tiếng nói”</b>, người khiếm thính <b>“hiểu lời nói”</b> và người khiếm thị <b>“nhận diện được đồ vật thường dùng”</b> ngay tại chỗ không cần găng tay hay Internet.
        </div>
        <ol class="goals">
          <li>Tích hợp gọn <b>camera, màn hình, micro, loa, bộ xử lý AI và nguồn 5V</b> ngay trên mũ để hai tay luôn tự do.</li>
          <li>Chuyển ngữ ký hiệu Việt Nam hai chiều, đọc tên đồ vật quanh mình và hỗ trợ tự luyện nói tại nhà.</li>
        </ol>
      </div>
    </div>
  </div>
</section>
`;

// ==================== PANEL 2: TAM GIUA (100 x 150 cm) ====================
const PANEL_2 = `
<section class="panel center" id="panel-center">
  <div class="canvas">
    <div class="top-header">
      <div class="comp-banner">
        <div class="cb-l1">CUỘC THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT DÀNH CHO HỌC SINH TRUNG HỌC CƠ SỞ VÀ TRUNG HỌC PHỔ THÔNG CẤP TỈNH</div>
        <div class="cb-l2">NĂM HỌC 2025 – 2026</div>
      </div>
      <h1 class="hero-title">Mũ Thông Minh AI SignCam Hat<br/>Trợ Lý Đa Giác Quan Cho Người Khuyết Tật</h1>
      <div class="meta-bar">
        <div class="meta-field">LĨNH VỰC: <span>Hệ thống nhúng</span></div>
        <div class="meta-code">MÃ SỐ DỰ ÁN: ...........................</div>
      </div>
    </div>

    <div class="trio-strip">
      <div class="trio-pill" style="background: var(--violet);"><b>CẤT TIẾNG</b><span>người câm &amp; khiếm thính bày tỏ thành lời</span></div>
      <div class="trio-pill" style="background: var(--blue);"><b>HIỂU LỜI</b><span>người khiếm thính hiểu lời người đối diện</span></div>
      <div class="trio-pill" style="background: var(--teal);"><b>THẤY VẬT</b><span>người khiếm thị tìm thấy đồ vật thường dùng</span></div>
    </div>

    <!-- KHOI 1: CAU TAO MU PHONG TO TOAN CHIEU NGANG (BO BANG SO SANH) -->
    <div class="sec">
      <div class="pill-bar"><div class="pill">Cấu tạo mũ thông minh</div></div>
      <div class="hat-full-card">
        <img src="${I('hat_tree.jpg')}" alt="Sơ đồ cấu tạo mũ thông minh SignCam Hat khổ lớn chỉ nêu tên linh kiện"/>
      </div>
    </div>

    <!-- KHOI 2: NGUYEN LY 3 LUONG DONG BO MAU NGANG & THIEN VE TIM DO VAT -->
    <div class="sec">
      <div class="pill-bar"><div class="pill">Nguyên lý hoạt động &amp; Thuật toán lõi</div></div>
      <div class="method-lanes">
        <!-- Hang 1: CAT TIENG (Full Violet) -->
        <div class="m-lane lane-violet">
          <div class="m-role" style="background: var(--violet);">
            <b>1. CẤT TIẾNG</b>
            <span>Chuyển ký hiệu bàn tay thành giọng nói &amp; chữ Việt</span>
          </div>
          <div class="m-flow">
            <div class="m-box in">
              <span class="m-step-tag">ĐẦU VÀO</span>
              <h5>Camera OV5647</h5>
              <p>Thu hình hai bàn tay ra ký hiệu tự nhiên của người đội mũ.</p>
            </div>
            ${ARW('#5B21B6')}
            <div class="m-box mid">
              <span class="m-step-tag">GOOGLE MEDIAPIPE</span>
              <div class="algo-imgs">
                <img src="${I('algo_mp_hand.jpg')}" alt="Sơ đồ 21 khớp bàn tay Google MediaPipe"/>
                <img src="${I('algo_mp_pose.jpg')}" alt="Sơ đồ khung xương Google MediaPipe"/>
              </div>
              <p>Trích xuất <b>21 khớp ngón tay</b> &amp; khung vai, ghép thành câu tiếng Việt tự nhiên.</p>
            </div>
            ${ARW('#5B21B6')}
            <div class="m-box out">
              <span class="m-step-tag">ĐẦU RA TỨC THÌ</span>
              <div class="speech-quote">“Xin chào, tôi cần giúp đỡ!”</div>
              <h5>Loa &amp; Màn hình TFT</h5>
              <p>Loa đọc to tiếng Việt, màn hình 1,44&quot; hiện chữ có dấu.</p>
            </div>
          </div>
        </div>

        <!-- Hang 2: HIEU LOI (Full Royal Blue) -->
        <div class="m-lane lane-blue">
          <div class="m-role" style="background: var(--blue);">
            <b>2. HIỂU LỜI</b>
            <span>Chuyển giọng nói tiếng Việt thành chữ lớn &amp; Robot 3D</span>
          </div>
          <div class="m-flow">
            <div class="m-box in">
              <span class="m-step-tag">ĐẦU VÀO</span>
              <h5>Micro INMP441</h5>
              <p>Thu rõ lời nói tiếng Việt của người đối diện và lọc tạp âm nền.</p>
            </div>
            ${ARW('#2563EB')}
            <div class="m-box mid">
              <span class="m-step-tag">CHUYỂN NGỮ &amp; KHỚP 3D</span>
              <div class="pose-trio-inline">
                <img src="${I('pose_xinchao.jpg')}" alt="Robot ký hiệu Xin chào"/>
                <img src="${I('pose_camon.jpg')}" alt="Robot ký hiệu Cảm ơn"/>
                <img src="${I('pose_giupdo.jpg')}" alt="Robot ký hiệu Cần giúp đỡ"/>
              </div>
              <p>Tách câu tiếng Việt thành từ khóa VSL, điều khiển <b>Robot 3D</b> xoay khớp chuẩn giải phẫu.</p>
            </div>
            ${ARW('#2563EB')}
            <div class="m-box out">
              <span class="m-step-tag">ĐẦU RA TRỰC QUAN</span>
              <h5>Chữ lớn &amp; Robot 3D</h5>
              <p>Hiện phụ đề to rõ nét kèm Robot biểu diễn <b>379 ký hiệu</b> ở tốc độ chuẩn hoặc chậm 0,5×.</p>
            </div>
          </div>
        </div>

        <!-- Hang 3: THAY VAT (Full Teal — Finding Everyday Objects) -->
        <div class="m-lane lane-teal">
          <div class="m-role" style="background: var(--teal);">
            <b>3. THẤY VẬT</b>
            <span>Tìm &amp; nhận diện đồ vật thường dùng hằng ngày</span>
          </div>
          <div class="m-flow">
            <div class="m-box in">
              <span class="m-step-tag">ĐẦU VÀO</span>
              <h5>Camera &amp; Giọng gọi</h5>
              <p>Người đeo nói tên vật cần tìm (chai nước, cái ly, chìa khóa, điện thoại...).</p>
            </div>
            ${ARW('#0F766E')}
            <div class="m-box mid">
              <span class="m-step-tag">EFFICIENTDET-LITE0 (GOOGLE TFLITE)</span>
              <div class="tflite-diagram">
                <div class="tf-stage"><b>Quét ảnh</b><span>Bàn, phòng quanh mũ</span></div>
                <div class="tf-stage"><b>EfficientDet-Lite0</b><span>11/20 nhóm đồ vật</span></div>
                <div class="tf-stage"><b>Định vị vật</b><span>Khoảng cách &amp; hướng giờ</span></div>
              </div>
              <p>Nhận diện đồ vật sinh hoạt ngay trên thiết bị, hỗ trợ cả ban đêm nhờ hồng ngoại.</p>
            </div>
            ${ARW('#0F766E')}
            <div class="m-box out">
              <span class="m-step-tag">ĐẦU RA CHỈ HƯỚNG</span>
              <div class="speech-quote">“Chai nước 0,6 m hướng 2 giờ”</div>
              <h5>Loa chỉ hướng &amp; Rung</h5>
              <p>Đọc tên đồ vật, khoảng cách tay với và phát nhịp rung định hướng.</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- KHOI 3: QUA TRINH THUC HIEN 4 BUOC (GHI RO SACH TU DIEN VSL, BO RIENG TU) -->
    <div class="sec">
      <div class="pill-bar"><div class="pill">Quá trình thực hiện</div></div>
      <div class="proc-4">
        <div class="proc-card" style="border-top-color: var(--violet);">
          <h5>1. Chuẩn hóa sách VSL</h5>
          <p>Theo sách <b>“Giáo trình Ngôn ngữ kí hiệu thực hành”</b> (<b>PGS.TS Trần Thị Thiệp</b> chủ biên, <b>NXB Đại học Sư phạm</b>) &amp; danh mục <b>QIPEDC – Bộ GD&amp;ĐT</b>.</p>
        </div>
        <div class="proc-card" style="border-top-color: var(--cyan);">
          <h5>2. Chế tạo mũ thông minh</h5>
          <p>Tích hợp Raspberry Pi 4B, Camera OV5647, màn hình TFT, micro, loa và nguồn 5V gọn trên mũ (nâng cấp từ nguyên mẫu ESP32-S3).</p>
        </div>
        <div class="proc-card" style="border-top-color: var(--blue);">
          <h5>3. Xây dựng mô hình AI</h5>
          <p>Phát triển chuyển ngữ ký hiệu 2 góc nhìn, dựng Robot 3D 379 ký hiệu và mô hình nhận diện đồ vật thường dùng.</p>
        </div>
        <div class="proc-card" style="border-top-color: var(--teal);">
          <h5>4. Đồng bộ công cụ</h5>
          <p>Thiết kế chữ to, nút lớn dễ chạm; kết hợp vòm miệng 3D luyện phát âm, học ký hiệu và bộ trợ thính lọc ồn.</p>
        </div>
      </div>
    </div>
  </div>
</section>
`;

// ==================== PANEL 3: CANH PHAI (50 x 150 cm) ====================
const PANEL_3 = `
<section class="panel wing" id="panel-right">
  <div class="canvas">
    <div class="sec">
      <div class="pill-bar"><div class="pill">Kết quả &amp; Tác dụng</div></div>

      <!-- CUM 1: 379 KY HIEU CHUYEN NGU THANH CONG - 153 TU THE DICH THANH CONG -->
      <div class="impact-cluster" style="border-color: var(--violet);">
        <div class="ic-top-stack">
          <div class="ic-headline" style="color: var(--violet);">379 ký hiệu được chuyển ngữ thành công</div>
          <div class="ic-subline"><b style="color:var(--ink);">153 tư thế được dịch thành công</b> · 0 lỗi khớp · 56 FPS (đo trên trình duyệt headless)</div>
        </div>
        <div class="collage-2">
          <img src="${I('ui_pov_4k.jpg')}" alt="Giao diện dịch bàn tay sang câu tiếng Việt"/>
          <img src="${I('ui_robot_full.jpg')}" alt="Giao diện Robot 3D chuyển ngữ câu tiếng Việt sang ký hiệu"/>
        </div>
        <div class="benefit-box">
          <b>Tác dụng:</b> Người câm và khiếm thính tự tin trò chuyện hai chiều ở lớp học, bệnh viện mà không cần phiên dịch viên.
        </div>
      </div>

      <!-- CUM 2: TIM & NHAN DIEN DO VAT THUONG DUNG -->
      <div class="impact-cluster" style="border-color: var(--teal);">
        <div class="ic-top-stack">
          <div class="ic-headline" style="color: var(--teal);">11/20 nhóm đồ vật thường dùng</div>
          <div class="ic-subline">Nhận diện ngoại tuyến &amp; tìm đồ bằng giọng nói: <b>Chai nước · Cái ly · Điện thoại · Chìa khóa · Bàn ghế</b></div>
        </div>
        <div class="finder-pair">
          <img src="${I('ui_finder_voice_4k.jpg')}" alt="Giao diện Tìm Đồ Vật Bằng Giọng Nói"/>
          <img src="${I('ui_finder_smart_4k.jpg')}" alt="Giao diện Tìm Đồ Thông Minh kết nối Raspberry Pi 4B"/>
        </div>
        <div class="benefit-box">
          <b>Tác dụng:</b> Người khiếm thị chỉ cần gọi tên đồ vật, mũ sẽ đọc rõ vị trí và hướng đồng hồ để tự đưa tay lấy đúng món đồ cần dùng.
        </div>
      </div>

      <!-- CUM 3: NEU RO 4 MO-DUN -->
      <div class="impact-cluster" style="border-color: var(--blue);">
        <div class="ic-top-stack">
          <div class="ic-headline" style="color: var(--blue);">4/4 mô-đun chạy đồng thời trên mũ</div>
          <div class="ic-subline"><b style="color:var(--navy);">1. Camera · 2. Màn hình TFT · 3. Micro · 4. Loa</b> (kèm 3 công cụ tự luyện tại nhà)</div>
        </div>
        <div class="collage-3">
          <img src="${I('ui_mouth_3d.jpg')}" style="object-fit: contain; background: #FFFBEB;" alt="Mô hình vòm miệng 3D luyện phát âm"/>
          <img src="${I('ui_learn_vsl.jpg')}" alt="Bài học Robot 3D làm mẫu ký hiệu"/>
          <img src="${I('ui_hearing_dsp.jpg')}" alt="Bộ trợ thính kỹ thuật số lọc ồn"/>
        </div>
        <div class="benefit-box">
          <b>Tác dụng:</b> Tự nhìn vòm miệng 3D để tập phát âm, học ký hiệu chậm 0,5× tại nhà và lọc tiếng ồn nơi đông người.
        </div>
      </div>

      <div class="field-test-note">
        Độ chính xác trên camera thật: Đang thử nghiệm thực địa
      </div>
    </div>

    <!-- Y NGHIA NHAN VAN: CHI GIU DONG CHU TO, BO CHU NHO -->
    <div class="sec">
      <div class="pill-bar"><div class="pill">Ý nghĩa nhân văn</div></div>
      <div class="hum-grid">
        <div class="hum-banner" style="background: var(--violet);">
          Trao lại tiếng nói &amp; sự tự tin cho người câm, khiếm thính
        </div>
        <div class="hum-banner" style="background: var(--teal);">
          Giúp người khiếm thị dễ dàng tìm thấy đồ vật quanh mình
        </div>
        <div class="hum-banner" style="background: var(--navy);">
          Gói gọn sự sẻ chia ấm áp trong chiếc mũ bình dị mỗi ngày
        </div>
      </div>
    </div>

    <!-- PHONG TO HUONG PHAT TRIEN (BO HAN CHE & NGUON TIM HIEU) -->
    <div class="sec">
      <div class="pill-bar"><div class="pill">Hướng phát triển</div></div>
      <div class="dev-card">
        <ul class="big-bullets">
          <li>Mở rộng vốn ký hiệu VSL theo cả 3 miền <b>Bắc – Trung – Nam</b>.</li>
          <li>Nhận diện trọn <b>20/20 nhóm đồ vật sinh hoạt</b> &amp; mệnh giá tiền Việt Nam.</li>
          <li>Thu gọn hơn nữa cụm mạch &amp; tăng thời lượng nguồn tích hợp trên mũ.</li>
        </ul>
      </div>
    </div>
  </div>
</section>
`;

const wrap = (body) =>
  `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><style>${CSS}</style></head><body>${body}</body></html>`;

const fullHtml = wrap(PANEL_1 + PANEL_2 + PANEL_3);
fs.writeFileSync(OUT_HTML, fullHtml, 'utf8');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(fullHtml, { waitUntil: 'load', timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);

  const metrics = await page.evaluate(() =>
    [...document.querySelectorAll('.canvas')].map((el, idx) => {
      const children = [...el.children];
      const usedH = children.reduce((acc, c) => acc + c.getBoundingClientRect().height, 0);
      return {
        panel: idx + 1,
        clientH: Math.round(el.clientHeight),
        scrollH: Math.round(el.scrollHeight),
        overflowPx: Math.round(el.scrollHeight - el.clientHeight),
        fillPct: Number(((usedH / el.clientHeight) * 100).toFixed(1)),
      };
    })
  );
  console.log('PANEL FIT METRICS:', JSON.stringify(metrics));

  const rawCombined = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  const cleanCombined = scrubPdfBuffer(rawCombined);
  fs.writeFileSync(OUT_PDF, cleanCombined);
  console.log(`Combined 3-page PDF: ${OUT_PDF} (${(cleanCombined.length / 1048576).toFixed(2)} MB)`);

  for (const [fname, pHtml, w] of [
    ['trang-1-canh-trai-50x150.pdf', PANEL_1, '50cm'],
    ['trang-2-tam-giua-100x150.pdf', PANEL_2, '100cm'],
    ['trang-3-canh-phai-50x150.pdf', PANEL_3, '50cm'],
  ]) {
    await page.setContent(wrap(pHtml), { waitUntil: 'load', timeout: 60000 });
    await page.evaluate(() => document.fonts.ready);
    const raw = await page.pdf({
      width: w,
      height: '150cm',
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    const clean = scrubPdfBuffer(raw);
    fs.writeFileSync(path.join(__dirname, fname), clean);
    console.log(`Individual PDF: ${fname} (${(clean.length / 1048576).toFixed(2)} MB)`);
  }
} finally {
  await browser.close();
}

// Strict Verification
const pdfBuf = fs.readFileSync(OUT_PDF);
const lat = pdfBuf.toString('latin1');
const boxes = [...lat.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim());
const fonts = [...new Set([...lat.matchAll(/\/BaseFont\s*\/([^\s/<>\[\]()]+)/g)].map((m) => m[1]))].sort();
const noStreams = lat.replace(/stream\r?\n[\s\S]*?\r?\nendstream/g, '');
const metaHits = ['/Author', '/Creator', '/Producer', '/Info', '/Metadata', 'Chromium', 'Skia', 'Playwright'].filter((k) =>
  noStreams.includes(k)
);
const visText = fullHtml
  .replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/src="data:[^"]+"/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

const forbidden = [
  'KhoaPhan', 'Khoa Phan', 'suachuadanhda', 'luyentu', 'web.app', 'http://', 'https://',
  '100% ngoại tuyến', 'Vitest', 'pytest', '1.039', '1,039', '1.154', '94,2%', '94.2%',
  '55–60', '55-60', '14,5 ms', '14.5 ms', '161 lớp', 'khảo sát người dùng',
  'BACKLOG', 'vid33', 'Gate', 'DTW', '162 chiều', 'SLERP', 'GPIO', 'PSRAM', 'BLE', 'SPI', 'I2S', 'Chi phí',
  'CẤP QUỐC GIA', 'Split-Wearable', 'tách khối', '35g', 'đeo hông',
  'NÓI THAY', 'NGHE THAY', 'NHÌN THAY', 'bảo vệ riêng tư', 'cam kết riêng tư',
];
const bannedHits = forbidden.filter((kw) => new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(visText));
const onlyBvp = fonts.length > 0 && fonts.every((f) => f.includes('BeVietnamPro'));

console.log('=== PHYSICAL V3 AUDIT ===');
console.log('Pages:', boxes.length, boxes);
console.log('Fonts:', fonts, 'Only BeVietnamPro:', onlyBvp);
console.log('Meta hits:', metaHits, '| Banned text hits:', bannedHits);
if (boxes.length !== 3 || !onlyBvp || metaHits.length > 0 || bannedHits.length > 0) process.exit(1);
console.log('PHYSICAL V3 AUDIT: PASS');
