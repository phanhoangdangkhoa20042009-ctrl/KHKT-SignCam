/**
 * A3 Preview HTML Builders for SignCam 3-Panel U-Fold Scientific Poster.
 * Generates self-contained HTML pages that embed the 3 full-scale panel HTMLs
 * proportionally via CSS-scaled iframes (pure vector PDF output, zero cropping,
 * zero external URLs, using local Be Vietnam Pro font pack).
 */

export function buildA3OverviewHtml({
  leftUrl = '/print/canh-trai.html',
  centerUrl = '/print/tam-giua.html',
  rightUrl = '/print/canh-phai.html',
  fontsCssUrl = '/fonts/fonts.css'
} = {}) {
  // Pure edge-to-edge 3-panel combined poster scaled uniformly to A3 height (29.70 cm).
  // Total poster = 45 + 100 + 45 = 190 cm x 150 cm; scale S = 0.198:
  //   wing = 45 * 0.198 = 8.91 cm, center = 100 * 0.198 = 19.80 cm -> 37.62 x 29.70 cm.
  const scale = 0.198;
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>SignCam Hat</title>
  <link rel="stylesheet" href="${fontsCssUrl}">
  <style>
    @page {
      size: 37.62cm 29.7cm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 37.62cm;
      height: 29.7cm;
      background: #FAF7F0;
      overflow: hidden;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .canvas {
      position: relative;
      width: 37.62cm;
      height: 29.7cm;
      margin: 0;
      padding: 0;
      background: #FAF7F0;
      overflow: hidden;
    }
    .panel-frame {
      position: absolute;
      top: 0;
      height: 29.7cm;
      overflow: hidden;
      background: #FAF7F0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .panel-frame.left {
      left: 0;
      width: 8.91cm;
    }
    .panel-frame.center {
      left: 8.91cm;
      width: 19.8cm;
    }
    .panel-frame.right {
      left: 28.71cm;
      width: 8.91cm;
    }
    .panel-frame iframe {
      height: 150cm;
      border: 0;
      margin: 0;
      padding: 0;
      transform: scale(${scale});
      transform-origin: top left;
      display: block;
      overflow: hidden;
      pointer-events: none;
    }
    .panel-frame.left iframe,
    .panel-frame.right iframe {
      width: 45cm;
    }
    .panel-frame.center iframe {
      width: 100cm;
    }
    .fold-line {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: 1px dashed #CBD5E1;
      pointer-events: none;
      z-index: 10;
    }
    .fold-line.fold-1 {
      left: 8.91cm;
    }
    .fold-line.fold-2 {
      left: 28.71cm;
    }
  </style>
</head>
<body>
  <main class="canvas">
    <div class="panel-frame left">
      <iframe src="${leftUrl}" scrolling="no" title="Cánh trái"></iframe>
    </div>
    <div class="panel-frame center">
      <iframe src="${centerUrl}" scrolling="no" title="Tấm giữa"></iframe>
    </div>
    <div class="panel-frame right">
      <iframe src="${rightUrl}" scrolling="no" title="Cánh phải"></iframe>
    </div>
    <div class="fold-line fold-1" aria-hidden="true"></div>
    <div class="fold-line fold-2" aria-hidden="true"></div>
  </main>
</body>
</html>`;
}

export function buildFullCombinedHtml({
  leftUrl = '/print/canh-trai.html',
  centerUrl = '/print/tam-giua.html',
  rightUrl = '/print/canh-phai.html',
  fontsCssUrl = '/fonts/fonts.css'
} = {}) {
  // 1:1 full-scale edge-to-edge 3-panel combined poster: 45 + 100 + 45 = 190.00 cm x 150.00 cm.
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>SignCam Hat</title>
  <link rel="stylesheet" href="${fontsCssUrl}">
  <style>
    @page {
      size: 190cm 150cm;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 190cm;
      height: 150cm;
      background: #FAF7F0;
      overflow: hidden;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .canvas {
      position: relative;
      width: 190cm;
      height: 150cm;
      margin: 0;
      padding: 0;
      background: #FAF7F0;
      overflow: hidden;
    }
    .panel-frame {
      position: absolute;
      top: 0;
      height: 150cm;
      overflow: hidden;
      background: #FAF7F0;
      margin: 0;
      padding: 0;
      border: 0;
    }
    .panel-frame.left {
      left: 0;
      width: 45cm;
    }
    .panel-frame.center {
      left: 45cm;
      width: 100cm;
    }
    .panel-frame.right {
      left: 145cm;
      width: 45cm;
    }
    .panel-frame iframe {
      height: 150cm;
      border: 0;
      margin: 0;
      padding: 0;
      display: block;
      overflow: hidden;
      pointer-events: none;
    }
    .panel-frame.left iframe,
    .panel-frame.right iframe {
      width: 45cm;
    }
    .panel-frame.center iframe {
      width: 100cm;
    }
    .fold-line {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: 1px dashed #CBD5E1;
      pointer-events: none;
      z-index: 10;
    }
    .fold-line.fold-1 {
      left: 45cm;
    }
    .fold-line.fold-2 {
      left: 145cm;
    }
  </style>
</head>
<body>
  <main class="canvas">
    <div class="panel-frame left">
      <iframe src="${leftUrl}" scrolling="no" title="Cánh trái"></iframe>
    </div>
    <div class="panel-frame center">
      <iframe src="${centerUrl}" scrolling="no" title="Tấm giữa"></iframe>
    </div>
    <div class="panel-frame right">
      <iframe src="${rightUrl}" scrolling="no" title="Cánh phải"></iframe>
    </div>
    <div class="fold-line fold-1" aria-hidden="true"></div>
    <div class="fold-line fold-2" aria-hidden="true"></div>
  </main>
</body>
</html>`;
}

export function buildA3PerPanelHtml({
  leftUrl = '/print/canh-trai.html',
  centerUrl = '/print/tam-giua.html',
  rightUrl = '/print/canh-phai.html',
  fontsCssUrl = '/fonts/fonts.css'
} = {}) {
  // A3 portrait = 29.7 x 42.0 cm.
  // Uniform scale S = 0.256 -> wing = 11.52 x 38.40 cm; center = 25.60 x 38.40 cm.
  const scale = 0.256;
  const pages = [
    {
      cls: 'wing',
      widthCm: 45,
      url: leftUrl,
      label: 'Trang 1/3 · Cánh trái (45 × 150 cm)'
    },
    {
      cls: 'center',
      widthCm: 100,
      url: centerUrl,
      label: 'Trang 2/3 · Tấm giữa (100 × 150 cm)'
    },
    {
      cls: 'wing',
      widthCm: 45,
      url: rightUrl,
      label: 'Trang 3/3 · Cánh phải (45 × 150 cm)'
    }
  ];

  const pageBlocks = pages
    .map(
      (p, idx) => `
  <section class="a3-page${idx === pages.length - 1 ? ' last' : ''}">
    <header class="page-head">
      <span>${p.label}</span>
      <span class="head-sub">Bản xem trước A3 dọc · Tỉ lệ đồng nhất 1 : 3,91 · Không cắt mép</span>
    </header>
    <div class="panel-frame ${p.cls}">
      <iframe src="${p.url}" title="${p.label}"></iframe>
    </div>
    <footer class="page-foot">
      Ghi chú in ấn: Khổ thật ${p.widthCm} × 150 cm (bleed 0 mm) · Chất liệu PP/Decal cán mờ bồi Formex 3–5 mm
    </footer>
  </section>`
    )
    .join('\n');

  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <title>Bản xem trước từng tấm A3 dọc</title>
  <link rel="stylesheet" href="${fontsCssUrl}">
  <style>
    @page {
      size: A3 portrait;
      margin: 0;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 29.7cm;
      background: #EEF2F6;
      font-family: 'Be Vietnam Pro', sans-serif;
      color: #1F3A5F;
    }
    .a3-page {
      width: 29.7cm;
      height: 42cm;
      padding: 0.8cm 1.2cm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      break-after: page;
      page-break-after: always;
      overflow: hidden;
      background: #EEF2F6;
    }
    .a3-page.last {
      break-after: auto;
      page-break-after: auto;
    }
    .page-head {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      font-size: 9.5pt;
      font-weight: 700;
      color: #0E7490;
      border-bottom: 0.03cm solid #CBD5E1;
      padding-bottom: 0.16cm;
    }
    .head-sub {
      font-size: 8pt;
      font-weight: 500;
      color: #475569;
    }
    .panel-frame {
      height: calc(150cm * ${scale});
      overflow: hidden;
      background: #FAF7F0;
      border: 0.03cm solid #94A3B8;
    }
    .panel-frame.wing {
      width: calc(45cm * ${scale});
    }
    .panel-frame.center {
      width: calc(100cm * ${scale});
    }
    .panel-frame iframe {
      height: 150cm;
      border: 0;
      transform: scale(${scale});
      transform-origin: top left;
      display: block;
      pointer-events: none;
    }
    .panel-frame.wing iframe {
      width: 45cm;
    }
    .panel-frame.center iframe {
      width: 100cm;
    }
    .page-foot {
      width: 100%;
      text-align: center;
      font-size: 7.5pt;
      font-weight: 500;
      color: #475569;
    }
  </style>
</head>
<body>
${pageBlocks}
</body>
</html>`;
}
