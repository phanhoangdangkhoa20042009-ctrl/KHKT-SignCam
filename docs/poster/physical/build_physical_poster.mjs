/**
 * Build 3-Panel Physical Exhibition Poster (U-Shaped Triptych: 50x150, 100x150, 50x150 cm)
 * Matching exact dimensions and visual language of national KHKT sample poster.
 * Exhibition-grade typography (readable from 2-3 m away), zero empty voids,
 * 100% vector text (Be Vietnam Pro only), metadata scrubbed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { scrubPdfBuffer } from '../pdf/export_and_verify_pdfs.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const POSTER_DIR = path.resolve(__dirname, '..');
const FONTS_DIR = path.join(POSTER_DIR, 'fonts');
const ASSETS_DIR = path.join(POSTER_DIR, 'electronic', 'assets');
const PDF_DIR = path.join(POSTER_DIR, 'pdf');

const OUT_COMBINED_PDF = path.join(PDF_DIR, 'poster-vat-ly-3-trang.pdf');
const OUT_HTML = path.join(__dirname, 'poster_vat_ly.html');

function dataUri(filePath, mime) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

const fontFaceCss = [
  ['BeVietnamPro-Regular.ttf', 400],
  ['BeVietnamPro-Medium.ttf', 500],
  ['BeVietnamPro-Bold.ttf', 700],
  ['BeVietnamPro-ExtraBold.ttf', 800],
]
  .map(
    ([fname, weight]) => `@font-face {
  font-family: 'Be Vietnam Pro';
  font-style: normal;
  font-weight: ${weight};
  src: url(${dataUri(path.join(FONTS_DIR, fname), 'font/ttf')}) format('truetype');
}`
  )
  .join('\n');

const IMG = {
  hat: dataUri(path.join(ASSETS_DIR, 'anh-01-mu-signcam.jpg'), 'image/jpeg'),
  pov: dataUri(path.join(ASSETS_DIR, 'anh-03-pov.jpg'), 'image/jpeg'),
  robot: dataUri(path.join(ASSETS_DIR, 'anh-04-robot.jpg'), 'image/jpeg'),
  blind: dataUri(path.join(ASSETS_DIR, 'anh-05-khiemthi.jpg'), 'image/jpeg'),
};

const ARROW_RIGHT_SVG = `<svg viewBox="0 0 44 26" class="arrow-r" aria-hidden="true"><path d="M2 8 H26 V2 L42 13 L26 24 V18 H2 Z" fill="#2563EB"/></svg>`;
const ARROW_CYAN_SVG = `<svg viewBox="0 0 44 26" class="arrow-r" aria-hidden="true"><path d="M2 8 H26 V2 L42 13 L26 24 V18 H2 Z" fill="#0077B6"/></svg>`;
const ARROW_DOWN_SVG = `<svg viewBox="0 0 32 34" class="arrow-d" aria-hidden="true"><path d="M10 2 H22 V18 H30 L16 32 L2 18 H10 Z" fill="#0077B6"/></svg>`;
const ARROW_DOWN_BLUE_SVG = `<svg viewBox="0 0 32 28" class="arrow-d-sm" aria-hidden="true"><path d="M10 2 H22 V14 H30 L16 26 L2 14 H10 Z" fill="#2563EB"/></svg>`;

// Crisp minimal vector icons for exhibition visual appeal
const ICON_HAND = `<svg viewBox="0 0 64 64" class="vicon" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#DBEAFE"/><path d="M22 36 V20 a3 3 0 0 1 6 0 v10 m0-12 a3 3 0 0 1 6 0 v12 m0-10 a3 3 0 0 1 6 0 v12 m0-6 a3 3 0 0 1 6 0 v12 c0 9-6 14-14 14 h-3 c-7 0-12-5-12-12 v-8 a3 3 0 0 1 5-2 z" fill="none" stroke="#1E3A8A" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON_EYE = `<svg viewBox="0 0 64 64" class="vicon" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#E0F2FE"/><path d="M10 32 C17 20, 47 20, 54 32 C47 44, 17 44, 10 32 Z" fill="none" stroke="#0077B6" stroke-width="3.4"/><circle cx="32" cy="32" r="8" fill="#0077B6"/><circle cx="35" cy="29" r="2.6" fill="#FFFFFF"/></svg>`;
const ICON_SHIELD = `<svg viewBox="0 0 64 64" class="vicon" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#DBEAFE"/><path d="M32 12 L48 18 V32 C48 43 40 50 32 54 C24 50 16 43 16 32 V18 Z" fill="none" stroke="#1E3A8A" stroke-width="3.4" stroke-linejoin="round"/><path d="M24 32 L30 38 L41 26" fill="none" stroke="#2563EB" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const SHARED_CSS = `
${fontFaceCss}
:root {
  --outer-blue: #2563EB;
  --canvas-bg: #EFF6FF;
  --white: #FFFFFF;
  --border: #BFDBFE;
  --navy: #1E3A8A;
  --cyan-banner: #0077B6;
  --cyan-bright: #0EA5E9;
  --soft-blue: #DBEAFE;
  --soft-cyan: #E0F2FE;
  --teal: #0F766E;
  --ink: #0F172A;
  --muted: #334155;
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
  background: var(--outer-blue);
  padding: 1.4cm;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  break-after: page;
  page-break-after: always;
}
.panel:last-child { break-after: auto; page-break-after: auto; }
.panel-wing { page: wing; width: 50cm; height: 150cm; }
.panel-center { page: center; width: 100cm; height: 150cm; }

.inner-canvas {
  flex: 1 1 auto;
  background: var(--canvas-bg);
  border-radius: 2.2cm;
  border: 0.14cm solid #93C5FD;
  padding: 2.0cm 1.85cm 2.0cm 1.85cm;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 1.6cm;
  overflow: hidden;
}
.panel-center .inner-canvas {
  padding: 0 2.5cm 2.1cm 2.5cm;
  justify-content: space-between;
  gap: 1.5cm;
}

/* Group keeps section pill tightly coupled to its own cards */
.sec-group {
  display: flex;
  flex-direction: column;
  gap: 1.35cm;
}
.sec-group.grow {
  flex: 1 1 auto;
}

.section-divider {
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.section-divider::before {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 50%;
  border-top: 0.15cm dashed #3B82F6;
  z-index: 0;
}
.section-pill {
  position: relative;
  z-index: 1;
  background: var(--navy);
  color: var(--white);
  border: 0.14cm solid var(--white);
  border-radius: 999px;
  padding: 0.62cm 2.2cm;
  font-size: 46pt;
  font-weight: 800;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  text-align: center;
  line-height: 1.12;
}
.panel-center .section-pill {
  font-size: 50pt;
  padding: 0.65cm 3.2cm;
}

.card {
  background: var(--white);
  border: 0.12cm solid var(--border);
  border-radius: 1.2cm;
  padding: 1.75cm 1.85cm;
}
.card-strong {
  border-color: var(--outer-blue);
  border-width: 0.18cm;
}
.card-title {
  font-size: 36pt;
  font-weight: 800;
  color: var(--navy);
  margin: 0 0 0.95cm 0;
  line-height: 1.2;
}

ul.clean-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.8cm;
}
ul.clean-list li {
  position: relative;
  padding-left: 1.25cm;
  font-size: 31pt;
  line-height: 1.42;
  color: var(--ink);
}
ul.clean-list li::before {
  content: '•';
  position: absolute;
  left: 0;
  top: -0.08cm;
  color: var(--outer-blue);
  font-weight: 800;
  font-size: 38pt;
}

ol.num-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.85cm;
  counter-reset: item;
}
ol.num-list li {
  counter-increment: item;
  position: relative;
  padding-left: 2.2cm;
  font-size: 31pt;
  line-height: 1.42;
}
ol.num-list li::before {
  content: counter(item);
  position: absolute;
  left: 0;
  top: 0.1cm;
  width: 1.55cm;
  height: 1.55cm;
  border-radius: 50%;
  background: var(--outer-blue);
  color: var(--white);
  font-size: 27pt;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

.vicon {
  width: 3.1cm;
  height: 3.1cm;
  flex-shrink: 0;
}

/* Wing 1 */
.problem-stack {
  display: flex;
  flex-direction: column;
  gap: 1.0cm;
}
.mini-feature {
  border-radius: 1.0cm;
  padding: 1.25cm 1.35cm;
  border: 0.12cm solid var(--border);
  display: flex;
  align-items: center;
  gap: 1.1cm;
}
.mini-feature.blue { background: var(--canvas-bg); border-color: var(--outer-blue); }
.mini-feature.cyan { background: var(--soft-cyan); border-color: var(--cyan-banner); }
.mini-badge {
  display: inline-block;
  background: var(--outer-blue);
  color: var(--white);
  font-size: 23pt;
  font-weight: 800;
  padding: 0.28cm 0.9cm;
  border-radius: 999px;
  margin-bottom: 0.45cm;
}
.mini-feature.cyan .mini-badge { background: var(--cyan-banner); }
.mini-feature p {
  margin: 0;
  font-size: 29pt;
  line-height: 1.38;
  color: var(--ink);
}

.cmp-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 25pt;
  border-radius: 0.8cm;
  overflow: hidden;
  margin-top: 1.1cm;
}
.cmp-table th, .cmp-table td {
  border: 0.09cm solid var(--border);
  padding: 0.78cm 0.55cm;
  text-align: center;
  line-height: 1.3;
}
.cmp-table th {
  background: var(--navy);
  color: var(--white);
  font-weight: 800;
  font-size: 24.5pt;
}
.cmp-table th.hl-col { background: var(--outer-blue); }
.cmp-table td.crit {
  text-align: left;
  font-weight: 800;
  color: var(--navy);
  background: #F8FAFC;
}
.cmp-table td.hl-cell {
  background: var(--soft-blue);
  color: var(--navy);
  font-weight: 800;
}

.rq-box {
  background: var(--soft-blue);
  border: 0.14cm solid var(--outer-blue);
  border-radius: 1.0cm;
  padding: 1.4cm 1.55cm;
  font-size: 32pt;
  line-height: 1.45;
  color: var(--ink);
  margin-bottom: 1.25cm;
}
.rq-box strong.navy { color: var(--navy); }
.rq-box strong.cyan { color: var(--cyan-banner); }

/* Center Panel Header */
.top-banner-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.comp-banner {
  background: var(--cyan-banner);
  border: 0.18cm solid var(--cyan-bright);
  border-top: none;
  border-radius: 0 0 2.6cm 2.6cm;
  padding: 1.05cm 3.6cm 1.15cm 3.6cm;
  text-align: center;
  color: var(--white);
  width: 86cm;
}
.comp-banner .line1 { font-size: 32pt; font-weight: 800; line-height: 1.32; }
.comp-banner .line2 { font-size: 34pt; font-weight: 800; color: #E0F2FE; margin-top: 0.25cm; }
.main-title {
  font-size: 76pt;
  font-weight: 800;
  color: var(--navy);
  text-align: center;
  margin: 1.1cm 0 0.8cm 0;
  line-height: 1.14;
}
.meta-row {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 0.4cm;
}
.field-text { font-size: 34pt; font-weight: 800; color: var(--navy); }
.field-text span { color: var(--outer-blue); }
.code-box {
  background: var(--white);
  border: 0.16cm dashed var(--outer-blue);
  border-radius: 1.0cm;
  padding: 0.5cm 1.9cm;
  font-size: 33pt;
  font-weight: 800;
  color: var(--navy);
}

/* Center Panel 2 Pillars */
.pillars-grid {
  display: grid;
  grid-template-columns: 1.54fr 1fr;
  gap: 1.4cm;
}
.pillar-head {
  border-radius: 999px;
  padding: 0.58cm 1.3cm;
  font-size: 31pt;
  font-weight: 800;
  color: var(--navy);
  margin-bottom: 0.9cm;
  text-align: center;
}
.pillar-head.blue { background: var(--soft-blue); }
.pillar-head.cyan { background: var(--soft-cyan); }
.dir-label { font-size: 26pt; font-weight: 800; margin: 0.35cm 0 0.55cm 0; }
.dir-label.blue { color: var(--outer-blue); }
.dir-label.cyan { color: var(--cyan-banner); }
.flow-row {
  display: flex;
  align-items: center;
  gap: 0.55cm;
  margin-bottom: 0.8cm;
}
.flow-row:last-child { margin-bottom: 0; }
.flow-box {
  flex: 1 1 0;
  border-radius: 0.8cm;
  padding: 1.2cm 0.8cm;
  text-align: center;
  font-size: 29pt;
  font-weight: 700;
  line-height: 1.32;
  border: 0.12cm solid var(--outer-blue);
  background: var(--canvas-bg);
  color: var(--ink);
}
.flow-box.mid-blue { background: var(--soft-blue); border-color: var(--navy); color: var(--navy); }
.flow-box.dark-navy { background: var(--navy); border-color: var(--navy); color: var(--white); }
.flow-box.light-cyan { background: var(--soft-cyan); border-color: var(--cyan-banner); color: var(--ink); }
.flow-box.mid-cyan { background: var(--soft-cyan); border-color: var(--cyan-banner); color: var(--navy); }
.flow-box.dark-cyan { background: var(--cyan-banner); border-color: var(--cyan-banner); color: var(--white); }
.flow-box.dark-teal { background: var(--teal); border-color: var(--teal); color: var(--white); }
.arrow-r { width: 1.5cm; height: 0.95cm; flex-shrink: 0; }
.arrow-d { width: 1.25cm; height: 1.25cm; display: block; margin: 0.35cm auto; }
.arrow-d-sm { width: 1.15cm; height: 0.95cm; display: block; margin: 0.2cm auto; }

.vflow {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: calc(100% - 3.1cm);
}
.vflow .flow-box {
  flex: 0 0 auto;
  padding: 1.25cm 1.0cm;
  font-size: 29pt;
}

/* Center Panel Process + CAD */
.process-grid {
  display: grid;
  grid-template-columns: 1.02fr 1fr;
  gap: 1.5cm;
  align-items: stretch;
}
.cad-card {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 1.25cm;
}
.cad-frame {
  border: 0.11cm solid var(--border);
  border-radius: 0.8cm;
  overflow: hidden;
  background: var(--white);
}
.cad-frame img { display: block; width: 100%; height: auto; aspect-ratio: 4 / 3; }
.caption {
  font-size: 25pt;
  font-weight: 700;
  color: var(--navy);
  text-align: center;
  margin-top: 0.75cm;
  line-height: 1.32;
}
.steps-col {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}
.step-item {
  background: var(--white);
  border: 0.12cm solid var(--border);
  border-radius: 0.95cm;
  padding: 1.25cm 1.35cm;
  display: flex;
  gap: 1.0cm;
  align-items: flex-start;
}
.step-num {
  width: 2.1cm;
  height: 2.1cm;
  border-radius: 50%;
  background: var(--outer-blue);
  color: var(--white);
  font-size: 34pt;
  font-weight: 800;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 0.1cm;
}
.step-item.s2 .step-num { background: var(--cyan-banner); }
.step-item.s3 .step-num { background: var(--navy); }
.step-item.s4 .step-num { background: var(--teal); }
.step-body h4 { margin: 0 0 0.3cm 0; font-size: 30pt; font-weight: 800; color: var(--navy); }
.step-body p { margin: 0; font-size: 25.5pt; line-height: 1.38; color: var(--ink); }

/* Center Panel Screenshots */
.shots-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.35cm;
}
.shot-card {
  background: var(--white);
  border: 0.12cm solid var(--border);
  border-radius: 1.0cm;
  padding: 1.05cm 1.05cm 1.15cm 1.05cm;
  display: flex;
  flex-direction: column;
}
.shot-card img {
  display: block;
  width: 100%;
  height: auto;
  aspect-ratio: 1500 / 938;
  border: 0.09cm solid var(--border);
  border-radius: 0.5cm;
}
.shot-card .caption { font-size: 24.5pt; margin-top: 0.65cm; }

/* Bottom Privacy & Aux Row */
.bottom-strip {
  display: grid;
  grid-template-columns: 1.32fr 1fr;
  gap: 1.35cm;
}
.strip-card {
  background: var(--white);
  border: 0.14cm solid var(--outer-blue);
  border-radius: 1.0cm;
  padding: 1.35cm 1.6cm;
  display: flex;
  align-items: center;
  gap: 1.15cm;
}
.strip-card.aux { border-color: var(--border); }
.strip-tag {
  background: var(--teal);
  color: var(--white);
  border-radius: 0.75cm;
  padding: 0.6cm 1.05cm;
  font-size: 25pt;
  font-weight: 800;
  text-align: center;
  flex-shrink: 0;
  line-height: 1.22;
}
.strip-card.aux .strip-tag { background: var(--outer-blue); }
.strip-card p { margin: 0; font-size: 26.5pt; line-height: 1.38; color: var(--ink); }

/* Wing 3 KPI Cards & Bar Chart */
.kpi-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.95cm;
}
.kpi-card {
  background: var(--white);
  border: 0.12cm solid var(--border);
  border-radius: 1.0cm;
  padding: 1.35cm 1.0cm 1.4cm 1.0cm;
  text-align: center;
  border-top: 0.48cm solid var(--navy);
}
.kpi-card.k2 { border-top-color: var(--cyan-banner); }
.kpi-card.k3 { border-top-color: var(--outer-blue); }
.kpi-card.k4 { border-top-color: var(--teal); }
.kpi-val {
  font-size: 48pt;
  font-weight: 800;
  color: var(--navy);
  line-height: 1.14;
  margin-bottom: 0.45cm;
}
.kpi-card.k2 .kpi-val { color: var(--cyan-banner); }
.kpi-card.k3 .kpi-val { color: var(--outer-blue); }
.kpi-card.k4 .kpi-val { color: var(--teal); font-size: 36pt; }
.kpi-desc { font-size: 24.5pt; line-height: 1.36; color: var(--ink); margin: 0; }

.chart-card h4 {
  margin: 0 0 0.95cm 0;
  font-size: 31pt;
  font-weight: 800;
  color: var(--navy);
  text-align: center;
}
.bar-row { margin-bottom: 0.85cm; }
.bar-row:last-child { margin-bottom: 0; }
.bar-meta {
  display: flex;
  justify-content: space-between;
  font-size: 25.5pt;
  font-weight: 700;
  color: var(--ink);
  margin-bottom: 0.3cm;
}
.bar-track {
  width: 100%;
  height: 1.25cm;
  background: #E2E8F0;
  border-radius: 999px;
  overflow: hidden;
}
.bar-fill { height: 100%; border-radius: 999px; background: var(--navy); }
.bar-fill.b2 { background: var(--outer-blue); }
.bar-fill.b3 { background: var(--cyan-banner); }

/* Wing 3 Humanitarian Impact */
.impact-stack { display: flex; flex-direction: column; gap: 1.05cm; }
.impact-item {
  border-radius: 1.0cm;
  padding: 1.3cm 1.35cm;
  border: 0.12cm solid var(--outer-blue);
  background: var(--white);
  display: flex;
  align-items: center;
  gap: 1.05cm;
}
.impact-item.i2 { background: var(--soft-cyan); border-color: var(--cyan-banner); }
.impact-item.i3 { background: var(--soft-blue); border-color: var(--navy); }
.impact-head { display: flex; align-items: center; gap: 0.65cm; margin-bottom: 0.35cm; flex-wrap: wrap; }
.impact-pill {
  background: var(--outer-blue);
  color: var(--white);
  font-size: 21pt;
  font-weight: 800;
  padding: 0.24cm 0.8cm;
  border-radius: 999px;
}
.impact-item.i2 .impact-pill { background: var(--cyan-banner); }
.impact-item.i3 .impact-pill { background: var(--navy); }
.impact-title { font-size: 28pt; font-weight: 800; color: var(--navy); }
.impact-item p { margin: 0; font-size: 26pt; line-height: 1.38; color: var(--ink); }

.two-mini-box {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.9cm;
}
.sub-card {
  background: var(--white);
  border: 0.11cm solid var(--border);
  border-radius: 0.95cm;
  padding: 1.3cm 1.2cm;
}
.sub-card h4 {
  margin: 0 0 0.8cm 0;
  font-size: 29pt;
  font-weight: 800;
  color: var(--white);
  background: var(--cyan-banner);
  border-radius: 999px;
  padding: 0.4cm 0.9cm;
  text-align: center;
}
.sub-card.future h4 { background: var(--outer-blue); }
.sub-card ul.clean-list { gap: 0.75cm; }
.sub-card ul.clean-list li { font-size: 25.5pt; padding-left: 1.0cm; line-height: 1.4; }
.sub-card ul.clean-list li::before { font-size: 30pt; }

.ref-box {
  background: var(--white);
  border: 0.11cm solid var(--border);
  border-radius: 0.95cm;
  padding: 1.15cm 1.35cm;
}
.ref-box h4 { margin: 0 0 0.4cm 0; font-size: 24pt; font-weight: 800; color: var(--navy); }
.ref-box p { margin: 0; font-size: 21.5pt; line-height: 1.4; color: var(--muted); }
`;

const PANEL_1_HTML = `
<section class="panel panel-wing" id="panel-left">
  <div class="inner-canvas">
    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">LÍ DO CHỌN ĐỀ TÀI</div></div>

      <div class="card">
        <h3 class="card-title">1. Thực trạng &amp; Vấn đề thực tiễn</h3>
        <div class="problem-stack">
          <div class="mini-feature blue">
            ${ICON_HAND}
            <div>
              <div class="mini-badge">NGƯỜI KHIẾM THÍNH</div>
              <p>Khó giao tiếp tại trường học, bệnh viện, nơi công cộng vì ít người hiểu ngôn ngữ ký hiệu.</p>
            </div>
          </div>
          <div class="mini-feature cyan">
            ${ICON_EYE}
            <div>
              <div class="mini-badge">NGƯỜI KHIẾM THỊ</div>
              <p>Dễ gặp nguy hiểm khi đi lại do thiếu thiết bị cảnh báo vật cản kịp thời và gọn nhẹ.</p>
            </div>
          </div>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">2. Hạn chế giải pháp hiện có</h3>
        <ul class="clean-list">
          <li><strong>Găng tay cảm biến:</strong> Vướng dây, cồng kềnh, cản trở cử động tự nhiên; chỉ hỗ trợ khiếm thính.</li>
          <li><strong>Ứng dụng đám mây:</strong> Bắt buộc Internet, gửi ảnh lên máy chủ, dễ lộ quyền riêng tư.</li>
          <li><strong>Tách rời đối tượng:</strong> Chưa tích hợp đồng thời hỗ trợ cả khiếm thính và khiếm thị.</li>
        </ul>

        <table class="cmp-table">
          <thead>
            <tr>
              <th style="width: 24%;">Tiêu chí</th>
              <th class="hl-col" style="width: 30%;">SignCam Hat</th>
              <th style="width: 23%;">Găng tay cảm biến</th>
              <th style="width: 23%;">Ứng dụng đám mây</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="crit">Vướng tay</td>
              <td class="hl-cell">Không (mũ gọn nhẹ)</td>
              <td>Có (vướng dây)</td>
              <td>Cầm điện thoại</td>
            </tr>
            <tr>
              <td class="crit">Internet</td>
              <td class="hl-cell">Không (chỉ bật khi cần)</td>
              <td>Không / Hạn chế</td>
              <td>Bắt buộc có mạng</td>
            </tr>
            <tr>
              <td class="crit">Riêng tư</td>
              <td class="hl-cell">Cao (xử lý cục bộ)</td>
              <td>Trung bình</td>
              <td>Thấp (gửi máy chủ)</td>
            </tr>
            <tr>
              <td class="crit">Đối tượng</td>
              <td class="hl-cell">Khiếm thính &amp; Khiếm thị</td>
              <td>Chỉ khiếm thính</td>
              <td>Thường tách rời</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="card">
        <h3 class="card-title">3. Ý tưởng giải pháp SignCam Hat</h3>
        <div class="flow-row" style="margin-bottom: 0.9cm;">
          <div class="flow-box" style="padding: 0.95cm 0.55cm; font-size: 24pt;">Đội mũ nhẹ<br/>không vướng tay</div>
          ${ARROW_RIGHT_SVG}
          <div class="flow-box mid-blue" style="padding: 0.95cm 0.55cm; font-size: 24pt;">Xử lý AI cục bộ<br/>ngay trên máy</div>
          ${ARROW_RIGHT_SVG}
          <div class="flow-box dark-navy" style="padding: 0.95cm 0.55cm; font-size: 24pt;">Giao tiếp &amp;<br/>Dẫn đường</div>
        </div>
        <ul class="clean-list">
          <li>Gắn <strong>4/4 mô-đun phần cứng</strong> gọn nhẹ lên vành mũ lưỡi trai quen thuộc.</li>
          <li>Hoạt động không cần găng tay cảm biến và không phụ thuộc Internet.</li>
        </ul>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">MỤC TIÊU ĐỀ TÀI</div></div>

      <div class="card card-strong">
        <div class="rq-box">
          <strong>Câu hỏi nghiên cứu:</strong> “Có thể tạo một chiếc mũ gọn nhẹ, xử lý AI ngay trên thiết bị, giúp người khiếm thính <strong class="navy">cất tiếng nói</strong> và người khiếm thị <strong class="cyan">thấy lối đi</strong> mà không cần găng tay hay Internet không?”
        </div>
        <ol class="num-list">
          <li>Chế tạo mũ thông minh gọn nhẹ vận hành đồng thời <strong>4/4 mô-đun phần cứng</strong>.</li>
          <li>Xây dựng <strong>dịch ký hiệu VSL hai chiều</strong> và <strong>dẫn đường khiếm thị</strong> chạy cục bộ.</li>
          <li>Bảo vệ quyền riêng tư: không tự động gửi hình ảnh hay giọng nói lên máy chủ.</li>
        </ol>
      </div>
    </div>
  </div>
</section>
`;

const PANEL_2_HTML = `
<section class="panel panel-center" id="panel-center">
  <div class="inner-canvas">
    <div class="top-banner-wrap">
      <div class="comp-banner">
        <div class="line1">CUỘC THI NGHIÊN CỨU KHOA HỌC, KỸ THUẬT DÀNH CHO HỌC SINH TRUNG HỌC CƠ SỞ VÀ TRUNG HỌC PHỔ THÔNG CẤP QUỐC GIA</div>
        <div class="line2">NĂM HỌC ..........</div>
      </div>
      <h1 class="main-title">SignCam Hat — Hệ Sinh Thái Trợ Lý AI Đa Giác Quan</h1>
      <div class="meta-row">
        <div class="field-text">LĨNH VỰC: <span>Hệ thống nhúng</span></div>
        <div class="code-box">MÃ SỐ DỰ ÁN: ...........................</div>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">PHƯƠNG PHÁP &amp; 2 TRỤ CỘT CỐT LÕI</div></div>

      <div class="pillars-grid">
        <div class="card">
          <div class="pillar-head blue">1. DỊCH KÝ HIỆU VSL HAI CHIỀU — Trả lại tiếng nói</div>
          <div class="dir-label blue">Chiều 1 · Từ người đeo mũ sang người nghe:</div>
          <div class="flow-row">
            <div class="flow-box">Camera dưới vành mũ<br/>nhìn xuống bàn tay</div>
            ${ARROW_RIGHT_SVG}
            <div class="flow-box mid-blue">AI nhận diện<br/>ký hiệu VSL cục bộ</div>
            ${ARROW_RIGHT_SVG}
            <div class="flow-box dark-navy">Loa đọc tiếng Việt &amp;<br/>màn hình nhỏ hiện chữ</div>
          </div>
          <div class="dir-label cyan">Chiều 2 · Từ người nghe sang người khiếm thính:</div>
          <div class="flow-row">
            <div class="flow-box light-cyan">Micro thu lời nói<br/>tiếng Việt trực tiếp</div>
            ${ARROW_CYAN_SVG}
            <div class="flow-box mid-cyan">Hiển thị chữ lớn<br/>tương phản cao</div>
            ${ARROW_CYAN_SVG}
            <div class="flow-box dark-cyan">Robot 3D biểu diễn<br/>379 ký hiệu VSL</div>
          </div>
        </div>

        <div class="card">
          <div class="pillar-head cyan">2. DẪN ĐƯỜNG KHIẾM THỊ — Thêm "đôi mắt"</div>
          <div class="vflow">
            <div class="flow-box">Camera hướng phía trước quan sát lối đi</div>
            ${ARROW_DOWN_SVG}
            <div class="flow-box mid-cyan">AI nhận diện vật cản &amp; đồ vật ngoại tuyến</div>
            ${ARROW_DOWN_SVG}
            <div class="flow-box dark-teal">Cảnh báo bằng giọng nói tiếng Việt và rung</div>
          </div>
        </div>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">QUÁ TRÌNH THỰC HIỆN (4 BƯỚC)</div></div>

      <div class="process-grid">
        <div class="card card-strong cad-card">
          <div class="cad-frame">
            <img src="${IMG.hat}" alt="Bản vẽ kỹ thuật mũ SignCam Hat" />
          </div>
          <div class="caption">Bản vẽ kỹ thuật: Bố trí cân bằng 4 mô-đun phần cứng trên mũ SignCam Hat.</div>
        </div>

        <div class="steps-col">
          <div class="step-item s1">
            <div class="step-num">1</div>
            <div class="step-body">
              <h4>Nghiên cứu &amp; thu thập dữ liệu ký hiệu</h4>
              <p>Tham chiếu từ điển VSL chuẩn và video công khai; tách riêng người ký giữa huấn luyện và kiểm tra.</p>
            </div>
          </div>
          ${ARROW_DOWN_BLUE_SVG}
          <div class="step-item s2">
            <div class="step-num">2</div>
            <div class="step-body">
              <h4>Chế tạo mũ thông minh SignCam Hat</h4>
              <p>Gắn ESP32-S3-WROOM-1 N16R8, camera OV2640 (640×480), micro INMP441, loa MAX98357A, màn hình ST7735 1,44 inch.</p>
            </div>
          </div>
          ${ARROW_DOWN_BLUE_SVG}
          <div class="step-item s3">
            <div class="step-num">3</div>
            <div class="step-body">
              <h4>Xây dựng AI cho hai chức năng cốt lõi</h4>
              <p>Nhận diện ký hiệu 2 góc nhìn; Robot 3D 379 ký hiệu theo bài giảng thật; nhận diện vật cản ngoại tuyến.</p>
            </div>
          </div>
          ${ARROW_DOWN_BLUE_SVG}
          <div class="step-item s4">
            <div class="step-num">4</div>
            <div class="step-body">
              <h4>Hoàn thiện ứng dụng &amp; bảo vệ riêng tư</h4>
              <p>Giao diện chữ lớn, tương phản cao; xử lý cục bộ ngay trên máy, chế độ trực tuyến tắt mặc định.</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">HÌNH ẢNH GIAO DIỆN THỰC TẾ</div></div>

      <div class="shots-grid">
        <div class="shot-card">
          <img src="${IMG.pov}" alt="Dịch ký hiệu VSL góc nhìn thứ nhất" />
          <div class="caption">Hình 1. Dịch ký hiệu VSL góc nhìn thứ nhất thành câu tiếng Việt.</div>
        </div>
        <div class="shot-card">
          <img src="${IMG.robot}" alt="Robot 3D ký hiệu VSL" />
          <div class="caption">Hình 2. Robot 3D biểu diễn ký hiệu VSL từ lời nói tiếng Việt.</div>
        </div>
        <div class="shot-card">
          <img src="${IMG.blind}" alt="Chế độ dẫn đường khiếm thị" />
          <div class="caption">Hình 3. Chế độ dẫn đường khiếm thị với ra-đa cảnh báo vật cản.</div>
        </div>
      </div>
    </div>

    <div class="bottom-strip">
      <div class="strip-card">
        <div class="strip-tag">QUYỀN<br/>RIÊNG TƯ</div>
        <p><strong>Xử lý cục bộ trên thiết bị, chỉ dùng trực tuyến khi người dùng tự bật.</strong> Không tự động gửi hình ảnh hay giọng nói lên máy chủ.</p>
      </div>
      <div class="strip-card aux">
        <div class="strip-tag">CHỨC NĂNG<br/>BỔ TRỢ</div>
        <p>Học ký hiệu VSL, luyện phát âm cho người khiếm thính và trợ thính lọc ồn — chung trên một ứng dụng.</p>
      </div>
    </div>
  </div>
</section>
`;

const PANEL_3_HTML = `
<section class="panel panel-wing" id="panel-right">
  <div class="inner-canvas">
    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">KẾT QUẢ KIỂM CHỨNG</div></div>

      <div class="kpi-grid">
        <div class="kpi-card k1">
          <div class="kpi-val">379 ký hiệu</div>
          <p class="kpi-desc">Robot 3D · <strong>153/153</strong> tư thế an toàn · <strong>0</strong> vi phạm khớp · <strong>56 FPS</strong> (đo trên trình duyệt headless)</p>
        </div>
        <div class="kpi-card k2">
          <div class="kpi-val">11/20 nhóm</div>
          <p class="kpi-desc">Vật thể nhận diện ngoại tuyến phục vụ dẫn đường khiếm thị</p>
        </div>
        <div class="kpi-card k3">
          <div class="kpi-val">4/4 mô-đun</div>
          <p class="kpi-desc">Chạy đồng thời trên mũ (ESP32-S3, OV2640, INMP441, MAX98357A, ST7735)</p>
        </div>
        <div class="kpi-card k4">
          <div class="kpi-val">Đang thử nghiệm thực địa</div>
          <p class="kpi-desc">Độ chính xác dịch ký hiệu trên camera thật đang tiếp tục đo</p>
        </div>
      </div>

      <div class="card chart-card">
        <h4>Tổng hợp tỷ lệ kiểm định &amp; độ phủ hệ thống</h4>
        <div class="bar-row">
          <div class="bar-meta"><span>Tư thế Robot 3D đạt kiểm định giải phẫu</span><span>153 / 153 (100%)</span></div>
          <div class="bar-track"><div class="bar-fill" style="width: 100%;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-meta"><span>Mô-đun phần cứng chạy đồng thời trên mũ</span><span>4 / 4 (100%)</span></div>
          <div class="bar-track"><div class="bar-fill b2" style="width: 100%;"></div></div>
        </div>
        <div class="bar-row">
          <div class="bar-meta"><span>Nhóm vật thể nhận diện ngoại tuyến (khiếm thị)</span><span>11 / 20 (55%)</span></div>
          <div class="bar-track"><div class="bar-fill b3" style="width: 55%;"></div></div>
        </div>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">Ý NGHĨA NHÂN VĂN</div></div>

      <div class="impact-stack">
        <div class="impact-item i1">
          ${ICON_HAND}
          <div>
            <div class="impact-head">
              <span class="impact-pill">KHIẾM THÍNH</span>
              <span class="impact-title">Trả lại tiếng nói tự tin</span>
            </div>
            <p>Tự tin giao tiếp ở trường học, bệnh viện mà không phụ thuộc phiên dịch viên.</p>
          </div>
        </div>
        <div class="impact-item i2">
          ${ICON_EYE}
          <div>
            <div class="impact-head">
              <span class="impact-pill">KHIẾM THỊ</span>
              <span class="impact-title">Thêm "đôi mắt" an toàn</span>
            </div>
            <p>Cảnh báo vật cản kịp thời bằng giọng nói tiếng Việt và rung, đi lại an toàn hơn.</p>
          </div>
        </div>
        <div class="impact-item i3">
          ${ICON_SHIELD}
          <div>
            <div class="impact-head">
              <span class="impact-pill">XÃ HỘI</span>
              <span class="impact-title">Hòa nhập &amp; bảo vệ riêng tư</span>
            </div>
            <p>Thu hẹp khoảng cách số, tôn trọng trọn vẹn quyền riêng tư người khuyết tật.</p>
          </div>
        </div>
      </div>
    </div>

    <div class="sec-group">
      <div class="section-divider"><div class="section-pill">KẾT LUẬN &amp; PHÁT TRIỂN</div></div>

      <div class="card">
        <h3 class="card-title" style="margin-bottom: 0.65cm;">Kết luận</h3>
        <ol class="num-list" style="gap: 0.55cm;">
          <li>Mũ gọn nhẹ chạy ổn định <strong>4/4 mô-đun phần cứng</strong> đồng thời.</li>
          <li>Robot 3D chuẩn hóa <strong>379 ký hiệu</strong>, <strong>153/153</strong> tư thế đạt, <strong>56 FPS</strong> (đo trên trình duyệt headless).</li>
          <li>Dẫn đường khiếm thị nhận diện ngoại tuyến <strong>11/20 nhóm vật thể</strong>.</li>
        </ol>
      </div>

      <div class="two-mini-box">
        <div class="sub-card">
          <h4>HẠN CHẾ</h4>
          <ul class="clean-list">
            <li>Một số ký hiệu cần dừng ngắn cuối động tác để nhận chắc.</li>
            <li>Một số từ còn ít người ký, cần mở rộng ≥ 3 người mỗi từ.</li>
            <li>Mới phủ 11/20 nhóm vật thể; cần thử nghiệm thực địa thật.</li>
          </ul>
        </div>
        <div class="sub-card future">
          <h4>HƯỚNG PHÁT TRIỂN</h4>
          <ul class="clean-list">
            <li>Mở rộng dữ liệu ký hiệu VSL ba miền Bắc – Trung – Nam.</li>
            <li>Thu gọn bo mạch và tối ưu pin để mũ nhẹ, thoải mái hơn.</li>
            <li>Bổ sung nhận diện vật cản ngoài trời và mở rộng đồ vật.</li>
          </ul>
        </div>
      </div>
    </div>

    <div class="ref-box">
      <h4>TÀI LIỆU THAM KHẢO</h4>
      <p>[1] Từ điển Ngôn ngữ Ký hiệu Việt Nam (VSL) — Viện VNIES &amp; Trung tâm CED. &nbsp; [2] Google MediaPipe Tasks Vision (Apache-2.0). &nbsp; [3] Đề tài “Speak Your Mind” — ĐH Bách Khoa TP.HCM (HCMUT). &nbsp; [4] Dự án mã nguồn mở “Look &amp; Tell” (Apache-2.0).</p>
    </div>
  </div>
</section>
`;

function wrapHtml(bodyInner) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"/><style>${SHARED_CSS}</style></head><body>${bodyInner}</body></html>`;
}

const fullHtml = wrapHtml(PANEL_1_HTML + PANEL_2_HTML + PANEL_3_HTML);
fs.writeFileSync(OUT_HTML, fullHtml, 'utf8');

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(fullHtml, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);

  // Check for overflow inside any panel before exporting!
  const overflows = await page.evaluate(() => {
    return [...document.querySelectorAll('.inner-canvas')].map((el, i) => ({
      panel: i + 1,
      scrollH: Math.round(el.scrollHeight),
      clientH: Math.round(el.clientHeight),
      overflowPx: Math.round(el.scrollHeight - el.clientHeight),
    }));
  });
  console.log('Overflow check:', JSON.stringify(overflows));

  const rawCombined = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  const cleanCombined = scrubPdfBuffer(rawCombined);
  fs.writeFileSync(OUT_COMBINED_PDF, cleanCombined);
  console.log(`Combined 3-page PDF: ${OUT_COMBINED_PDF} (${(cleanCombined.length / 1024 / 1024).toFixed(3)} MB)`);

  const singles = [
    { name: 'trang-1-canh-trai-50x150.pdf', html: wrapHtml(PANEL_1_HTML), width: '50cm', height: '150cm' },
    { name: 'trang-2-tam-giua-100x150.pdf', html: wrapHtml(PANEL_2_HTML), width: '100cm', height: '150cm' },
    { name: 'trang-3-canh-phai-50x150.pdf', html: wrapHtml(PANEL_3_HTML), width: '50cm', height: '150cm' },
  ];
  for (const s of singles) {
    await page.setContent(s.html, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    const raw = await page.pdf({
      width: s.width,
      height: s.height,
      printBackground: true,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    const clean = scrubPdfBuffer(raw);
    fs.writeFileSync(path.join(__dirname, s.name), clean);
    console.log(`Individual PDF: ${s.name} (${(clean.length / 1024 / 1024).toFixed(3)} MB)`);
  }
} finally {
  await browser.close();
}

// Automated verification on combined 3-page PDF
const pdfBytes = fs.readFileSync(OUT_COMBINED_PDF);
const pdfLatin = pdfBytes.toString('latin1');
const mediaBoxes = [...pdfLatin.matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map((m) => m[1].trim());
const baseFonts = [...new Set([...pdfLatin.matchAll(/\/BaseFont\s*\/([^\s/<>\[\]()]+)/g)].map((m) => m[1]))].sort();
const pdfNoStreams = pdfLatin.replace(/stream\r?\n[\s\S]*?\r?\nendstream/g, 'stream\nendstream');

const metaKeys = ['/Author', '/Creator', '/Producer', '/Subject', '/Keywords', '/Info', '/Metadata', 'Chromium', 'Skia', 'Playwright'];
const metaHits = metaKeys.filter((k) => pdfNoStreams.includes(k));

const visibleText = fullHtml
  .replace(/<style[\s\S]*?<\/style>/gi, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/\s+/g, ' ');

const forbidden = [
  'KhoaPhan', 'Khoa Phan', 'suachuadanhda', 'luyentu', 'web.app', 'http://', 'https://',
  '100% ngoại tuyến', 'Vitest', 'pytest', '1.039', '1,039', '1.154', '94,2%', '94.2%',
  '55–60', '55-60', '14,5 ms', '14.5 ms', '161 lớp', 'khảo sát người dùng',
  'BACKLOG', 'vid33', 'Gate', 'DTW', '162 chiều', 'SLERP', 'GPIO', 'PSRAM', 'BLE', 'SPI', 'I2S', 'Chi phí',
];
const textHits = forbidden.filter((kw) => new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(visibleText));
const onlyBvp = baseFonts.length > 0 && baseFonts.every((f) => f.includes('BeVietnamPro'));

console.log('\n=== PHYSICAL 3-PANEL PDF VERIFICATION ===');
console.log(`Size          : ${pdfBytes.length.toLocaleString()} bytes (${(pdfBytes.length / 1024 / 1024).toFixed(3)} MB)`);
console.log(`Page Count    : ${mediaBoxes.length} | MediaBoxes: ${JSON.stringify(mediaBoxes)}`);
console.log(`Embedded Fonts: ${JSON.stringify(baseFonts)} | Only BeVietnamPro: ${onlyBvp ? 'PASS' : 'FAIL'}`);
console.log(`Metadata Hits : ${JSON.stringify(metaHits)} -> ${metaHits.length === 0 ? 'PASS' : 'FAIL'}`);
console.log(`Forbidden Text: ${JSON.stringify(textHits)} -> ${textHits.length === 0 ? 'PASS' : 'FAIL'}`);

if (mediaBoxes.length !== 3 || !onlyBvp || metaHits.length > 0 || textHits.length > 0) {
  process.exit(1);
}
console.log('OVERALL PHYSICAL POSTER CHECK: PASS');
