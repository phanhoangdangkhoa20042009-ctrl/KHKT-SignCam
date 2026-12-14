/**
 * Chức năng duy nhất: Tạo các thành phần hình học và đổ bóng SVG giải phẫu 3D cho khoang miệng người (defs, nửa mặt dưới, răng trên/dưới, lưỡi, đường cong môi Bezier).
 * Đầu vào: Thông số cấu hình hình học khẩu hình (tọa độ khoang miệng, độ mở, độ dày môi, tư thế lưỡi, mức độ chu môi).
 * Đầu ra: Chuỗi SVG markup của từng bộ phận giải phẫu hoặc đối tượng thông số đường cong môi (LipGeometry).
 * Phụ thuộc: Không có (module thuần túy, không phụ thuộc DOM hay module ngoài).
 */

/**
 * Shared realistic SVG gradients & filters for 3D-shaded human anatomy.
 * @param {string} cavityPath
 * @returns {string}
 */
export function buildAnatomyDefs(cavityPath) {
  return `
    <defs>
      <radialGradient id="rm-stage-bg" cx="50%" cy="46%" r="68%">
        <stop offset="0%" stop-color="#2c1a28" stop-opacity="0.72"/>
        <stop offset="62%" stop-color="#14101d" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#0b0913" stop-opacity="1"/>
      </radialGradient>

      <radialGradient id="rm-skin-bg" cx="50%" cy="42%" r="60%">
        <stop offset="0%" stop-color="#ffe4d3"/>
        <stop offset="56%" stop-color="#f3c5ab"/>
        <stop offset="86%" stop-color="#dca184"/>
        <stop offset="100%" stop-color="#b97b62"/>
      </radialGradient>

      <radialGradient id="rm-cheek-blush" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#f1959b" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#f1959b" stop-opacity="0"/>
      </radialGradient>

      <linearGradient id="rm-philtrum-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#a8624a" stop-opacity="0.04"/>
        <stop offset="55%" stop-color="#a8624a" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#a8624a" stop-opacity="0.06"/>
      </linearGradient>

      <radialGradient id="rm-chin-shadow" cx="50%" cy="22%" r="58%">
        <stop offset="0%" stop-color="#8b4538" stop-opacity="0.34"/>
        <stop offset="55%" stop-color="#8b4538" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#8b4538" stop-opacity="0"/>
      </radialGradient>

      <radialGradient id="rm-oral-cavity" cx="50%" cy="42%" r="62%">
        <stop offset="0%" stop-color="#6b1826"/>
        <stop offset="55%" stop-color="#450c17"/>
        <stop offset="100%" stop-color="#22050b"/>
      </radialGradient>

      <linearGradient id="rm-palate-grad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#9e2a3e" stop-opacity="0.85"/>
        <stop offset="100%" stop-color="#4e101c" stop-opacity="0.2"/>
      </linearGradient>

      <linearGradient id="rm-upper-lip" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#eb9598"/>
        <stop offset="32%" stop-color="#d56472"/>
        <stop offset="76%" stop-color="#ba4555"/>
        <stop offset="100%" stop-color="#8e2c3c"/>
      </linearGradient>

      <linearGradient id="rm-lower-lip" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#9e3545"/>
        <stop offset="22%" stop-color="#cc5665"/>
        <stop offset="58%" stop-color="#e88a8e"/>
        <stop offset="86%" stop-color="#cf5c6a"/>
        <stop offset="100%" stop-color="#a23b4b"/>
      </linearGradient>

      <linearGradient id="rm-lip-gloss" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fff8fa" stop-opacity="0.72"/>
        <stop offset="60%" stop-color="#ffdce2" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#ffdce2" stop-opacity="0"/>
      </linearGradient>

      <linearGradient id="rm-tooth-grad" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#eae1d6"/>
        <stop offset="24%" stop-color="#fffdf8"/>
        <stop offset="84%" stop-color="#f7f1e8"/>
        <stop offset="100%" stop-color="#e3d9cc"/>
      </linearGradient>

      <linearGradient id="rm-tooth-lower-grad" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#fffdf8"/>
        <stop offset="68%" stop-color="#f1e9de"/>
        <stop offset="100%" stop-color="#d6cabd"/>
      </linearGradient>

      <linearGradient id="rm-teeth-shadow" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#3b0b15" stop-opacity="0.48"/>
        <stop offset="55%" stop-color="#3b0b15" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#3b0b15" stop-opacity="0"/>
      </linearGradient>

      <linearGradient id="rm-gum-grad" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#c45c6b"/>
        <stop offset="100%" stop-color="#e88a95"/>
      </linearGradient>

      <radialGradient id="rm-tongue-grad" cx="50%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#f89ca7"/>
        <stop offset="52%" stop-color="#e16779"/>
        <stop offset="100%" stop-color="#b53b4e"/>
      </radialGradient>

      <linearGradient id="rm-tongue-underside" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#f9a3ae"/>
        <stop offset="55%" stop-color="#e46e7f"/>
        <stop offset="100%" stop-color="#bd4154"/>
      </linearGradient>

      <linearGradient id="rm-airflow-grad" x1="0%" y1="50%" x2="100%" y2="50%">
        <stop offset="0%" stop-color="#67e8f9" stop-opacity="0.92"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.1"/>
      </linearGradient>

      <filter id="rm-soft-shadow" x="-12%" y="-12%" width="124%" height="124%">
        <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#4e1622" flood-opacity="0.28"/>
      </filter>

      ${cavityPath ? `<clipPath id="rm-cavity-clip"><path d="${cavityPath}"/></clipPath>` : ''}
    </defs>
  `;
}

/**
 * Builds lower-face warm skin plate with soft chin contour, philtrum, and mentolabial shadow.
 * @param {number} lowerLipOuterY
 * @param {number} [puckerIntensity=0]
 * @returns {string}
 */
export function buildLowerFaceBackdrop(lowerLipOuterY, puckerIntensity = 0) {
  const chinShadowY = Math.min(226, lowerLipOuterY + 6);
  const puckerLines = puckerIntensity > 0
    ? `
      <g class="rm-pucker-creases" stroke="#9e5a49" stroke-linecap="round" fill="none" opacity="${(0.24 * puckerIntensity).toFixed(2)}">
        <path d="M 142 96 Q 134 114 139 134" stroke-width="1.6"/>
        <path d="M 131 104 Q 124 122 132 142" stroke-width="1.3"/>
        <path d="M 258 96 Q 266 114 261 134" stroke-width="1.6"/>
        <path d="M 269 104 Q 276 122 268 142" stroke-width="1.3"/>
        <path d="M 178 66 Q 182 76 184 82" stroke-width="1.2"/>
        <path d="M 222 66 Q 218 76 216 82" stroke-width="1.2"/>
        <path d="M 176 178 Q 181 170 184 166" stroke-width="1.2"/>
        <path d="M 224 178 Q 219 170 216 166" stroke-width="1.2"/>
      </g>
    `
    : '';

  return `
    <g class="rm-lower-face">
      <rect x="0" y="0" width="400" height="260" rx="16" fill="url(#rm-stage-bg)"/>
      <!-- Lower face silhouette (warm skin, soft jaw & chin) -->
      <path d="M 52 14 C 122 4 278 4 348 14 C 374 72 372 152 332 204 C 294 246 246 254 200 254 C 154 254 106 246 68 204 C 28 152 26 72 52 14 Z"
            fill="url(#rm-skin-bg)" stroke="rgba(255,228,211,0.18)" stroke-width="1.5"/>
      <!-- Soft cheek warmth -->
      <ellipse cx="96" cy="96" rx="46" ry="34" fill="url(#rm-cheek-blush)"/>
      <ellipse cx="304" cy="96" rx="46" ry="34" fill="url(#rm-cheek-blush)"/>
      <!-- Subtle nasolabial folds -->
      <path d="M 88 54 Q 68 98 78 148" fill="none" stroke="#b36e56" stroke-width="2" stroke-linecap="round" opacity="0.16"/>
      <path d="M 312 54 Q 332 98 322 148" fill="none" stroke="#b36e56" stroke-width="2" stroke-linecap="round" opacity="0.16"/>
      <!-- Philtrum (nhân trung) dimple & light ridges above Cupid's bow -->
      <path d="M 188 18 Q 200 22 212 18 L 210 66 Q 200 74 190 66 Z" fill="url(#rm-philtrum-grad)"/>
      <path d="M 186 24 Q 189 48 184 68" fill="none" stroke="#fff3ea" stroke-width="2.2" stroke-linecap="round" opacity="0.34"/>
      <path d="M 214 24 Q 211 48 216 68" fill="none" stroke="#fff3ea" stroke-width="2.2" stroke-linecap="round" opacity="0.34"/>
      <!-- Mentolabial shadow under lower lip -->
      <ellipse cx="200" cy="${chinShadowY}" rx="68" ry="16" fill="url(#rm-chin-shadow)"/>
      <!-- Soft chin highlight -->
      <ellipse cx="200" cy="236" rx="40" ry="10" fill="#fff2e8" opacity="0.22"/>
      ${puckerLines}
    </g>
  `;
}

/**
 * Generates realistic individual upper teeth (6 visible anterior teeth: 2 central incisors, 2 lateral incisors, 2 canines).
 * @param {number} topY
 * @param {number} toothHeight
 * @param {number} [archSpread=1]
 * @param {boolean} [showGum=false]
 * @returns {string}
 */
export function buildUpperTeeth(topY, toothHeight, archSpread = 1, showGum = false) {
  const cx = 200;
  const scale = archSpread;
  const teeth = [
    { x: cx - 54 * scale, w: 15 * scale, h: toothHeight * 0.86, dy: -2 },
    { x: cx - 39 * scale, w: 17 * scale, h: toothHeight * 0.94, dy: -1 },
    { x: cx - 22 * scale, w: 21.5 * scale, h: toothHeight, dy: 0 },
    { x: cx + 0.5 * scale, w: 21.5 * scale, h: toothHeight, dy: 0 },
    { x: cx + 22 * scale, w: 17 * scale, h: toothHeight * 0.94, dy: -1 },
    { x: cx + 39 * scale, w: 15 * scale, h: toothHeight * 0.86, dy: -2 }
  ];

  const gumBand = showGum
    ? `<path d="M ${cx - 64 * scale} ${topY - 12} Q ${cx} ${topY - 4} ${cx + 64 * scale} ${topY - 12} L ${cx + 64 * scale} ${topY + 4} Q ${cx} ${topY + 10} ${cx - 64 * scale} ${topY + 4} Z" fill="url(#rm-gum-grad)"/>`
    : '';

  const rects = teeth.map((t) => {
    const y = topY + t.dy;
    const rx = Math.max(3, t.w * 0.24);
    return `<rect x="${t.x.toFixed(1)}" y="${y.toFixed(1)}" width="${t.w.toFixed(1)}" height="${t.h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="url(#rm-tooth-grad)" stroke="#cfc3b6" stroke-width="1"/>`;
  }).join('');

  const shadowY = topY - 2;
  const shadowH = Math.max(8, toothHeight * 0.42);
  return `
    <g class="rm-upper-teeth">
      ${gumBand}
      ${rects}
      <rect x="${(cx - 72 * scale).toFixed(1)}" y="${shadowY.toFixed(1)}" width="${(144 * scale).toFixed(1)}" height="${shadowH.toFixed(1)}" fill="url(#rm-teeth-shadow)"/>
    </g>
  `;
}

/**
 * Generates realistic individual lower incisors.
 * @param {number} bottomEdgeY
 * @param {number} toothHeight
 * @param {number} [archSpread=1]
 * @returns {string}
 */
export function buildLowerTeeth(bottomEdgeY, toothHeight, archSpread = 1) {
  const cx = 200;
  const scale = archSpread;
  const teeth = [
    { x: cx - 44 * scale, w: 13 * scale, h: toothHeight * 0.9, dy: 1 },
    { x: cx - 31 * scale, w: 15 * scale, h: toothHeight * 0.96, dy: 0.5 },
    { x: cx - 16 * scale, w: 15.8 * scale, h: toothHeight, dy: 0 },
    { x: cx + 0.2 * scale, w: 15.8 * scale, h: toothHeight, dy: 0 },
    { x: cx + 16 * scale, w: 15 * scale, h: toothHeight * 0.96, dy: 0.5 },
    { x: cx + 31 * scale, w: 13 * scale, h: toothHeight * 0.9, dy: 1 }
  ];

  const rects = teeth.map((t) => {
    const y = bottomEdgeY - t.h + t.dy;
    const rx = Math.max(2.5, t.w * 0.25);
    return `<rect x="${t.x.toFixed(1)}" y="${y.toFixed(1)}" width="${t.w.toFixed(1)}" height="${t.h.toFixed(1)}" rx="${rx.toFixed(1)}" fill="url(#rm-tooth-lower-grad)" stroke="#c8bcb0" stroke-width="0.95"/>`;
  }).join('');

  return `<g class="rm-lower-teeth">${rects}</g>`;
}

/**
 * Generates anatomical tongue with median sulcus (rãnh giữa lưỡi) for different phonetic postures.
 * @param {string} posture
 * @param {number} cavityBottomY
 * @param {number} cavityTopY
 * @returns {string}
 */
export function buildTongue(posture, cavityBottomY, cavityTopY) {
  if (posture === 'none') return '';

  if (posture === 'alveolar_raised') {
    // Raised tongue tip curling up behind upper incisors/alveolar ridge (Đ, T, Th, L, N, Tr, Ch, R)
    const tipY = cavityTopY + 12;
    return `
      <g class="rm-tongue rm-tongue-raised">
        <!-- Tongue base -->
        <path d="M 122 ${cavityBottomY + 12} Q 200 ${cavityBottomY - 26} 278 ${cavityBottomY + 12} L 278 ${cavityBottomY + 30} L 122 ${cavityBottomY + 30} Z"
              fill="#b53b4e" opacity="0.9"/>
        <!-- Raised curled tongue tip touching upper gum ridge (underside visible!) -->
        <path d="M 142 ${cavityBottomY - 2} C 146 ${tipY + 18} 166 ${tipY - 2} 200 ${tipY - 2} C 234 ${tipY - 2} 254 ${tipY + 18} 258 ${cavityBottomY - 2} C 238 ${cavityBottomY + 14} 162 ${cavityBottomY + 14} 142 ${cavityBottomY - 2} Z"
              fill="url(#rm-tongue-underside)" stroke="#a33344" stroke-width="1.3"/>
        <!-- Ventral frenulum / median line under raised tongue -->
        <path d="M 200 ${tipY + 6} Q 200 ${(tipY + cavityBottomY) / 2} 200 ${cavityBottomY + 2}"
              fill="none" stroke="#9b2b3d" stroke-width="2.2" stroke-linecap="round" opacity="0.62"/>
        <!-- Tip moisture highlight -->
        <ellipse cx="200" cy="${tipY + 10}" rx="26" ry="6" fill="#ffd8de" opacity="0.32"/>
      </g>
    `;
  }

  if (posture === 'velar_raised') {
    // Back of tongue elevated slightly toward soft palate (C, K, Kh, G, Ư)
    const crestY = Math.max(cavityTopY + 16, cavityBottomY - 30);
    return `
      <g class="rm-tongue rm-tongue-velar">
        <path d="M 124 ${cavityBottomY + 14} C 138 ${crestY - 8} 172 ${crestY - 12} 200 ${crestY - 8} C 228 ${crestY - 12} 262 ${crestY - 8} 276 ${cavityBottomY + 14} Z"
              fill="url(#rm-tongue-grad)" stroke="#a33344" stroke-width="1.2"/>
        <!-- Median sulcus -->
        <path d="M 200 ${crestY - 4} Q 200 ${crestY + 14} 200 ${cavityBottomY + 6}"
              fill="none" stroke="#992a3c" stroke-width="2.2" stroke-linecap="round" opacity="0.58"/>
        <ellipse cx="182" cy="${crestY + 4}" rx="18" ry="5" fill="#ffd6dc" opacity="0.26"/>
      </g>
    `;
  }

  if (posture === 'round_back') {
    // Retracted rounded tongue visible inside O / Ô / U
    const topY = cavityBottomY - 18;
    return `
      <g class="rm-tongue rm-tongue-back">
        <ellipse cx="200" cy="${cavityBottomY - 2}" rx="34" ry="18" fill="url(#rm-tongue-grad)" opacity="0.92"/>
        <path d="M 200 ${topY + 4} L 200 ${cavityBottomY + 10}" stroke="#9b2c3e" stroke-width="1.8" stroke-linecap="round" opacity="0.5"/>
      </g>
    `;
  }

  // Flat / relaxed tongue on floor of mouth (A, Ă, Â, E, I, H)
  const topY = Math.max(cavityTopY + 26, cavityBottomY - 24);
  return `
    <g class="rm-tongue rm-tongue-flat">
      <path d="M 118 ${cavityBottomY + 14} C 136 ${topY - 6} 174 ${topY - 4} 200 ${topY + 2} C 226 ${topY - 4} 264 ${topY - 6} 282 ${cavityBottomY + 14} Z"
            fill="url(#rm-tongue-grad)" stroke="#a33344" stroke-width="1.2"/>
      <!-- Median sulcus (rãnh giữa lưỡi) -->
      <path d="M 200 ${topY + 4} Q 200 ${topY + 16} 200 ${cavityBottomY + 8}"
            fill="none" stroke="#992a3c" stroke-width="2.2" stroke-linecap="round" opacity="0.56"/>
      <!-- Soft tongue moisture highlight -->
      <ellipse cx="176" cy="${topY + 8}" rx="20" ry="5" fill="#ffd8de" opacity="0.26"/>
      <ellipse cx="224" cy="${topY + 8}" rx="16" ry="4" fill="#ffd8de" opacity="0.22"/>
    </g>
  `;
}

/**
 * Generates lip geometry paths (Cupid's bow upper lip, plump lower lip, cavity path, and specular gloss).
 * @param {Record<string, any>} cfg
 */
export function buildLipGeometry(cfg) {
  const cx = 200;
  const cy = cfg.cy ?? 126;
  const halfW = cfg.halfW;
  const lx = cx - halfW;
  const rx = cx + halfW;
  const cornerY = cy + (cfg.cornerYOffset || 0);

  const innerTopY = cy - cfg.openTop;
  const innerBottomY = cy + cfg.openBottom;
  const upperPeakY = innerTopY - cfg.upperThick;
  const cupidDip = cfg.cupidDip ?? 7;
  const peakOffset = halfW * (cfg.peakRatio ?? 0.24);
  const outerBottomY = innerBottomY + cfg.lowerThick;

  // Cavity closed path (inner lip opening)
  const cavityPath = cfg.closed
    ? ''
    : `M ${lx} ${cornerY} Q ${cx - halfW * 0.45} ${innerTopY - 2} ${cx} ${innerTopY + 2} Q ${cx + halfW * 0.45} ${innerTopY - 2} ${rx} ${cornerY} Q ${cx + halfW * 0.48} ${innerBottomY + 2} ${cx} ${innerBottomY} Q ${cx - halfW * 0.48} ${innerBottomY + 2} ${lx} ${cornerY} Z`;

  // Upper lip with sculpted Cupid's bow
  const upperLipPath = `
    M ${lx} ${cornerY}
    C ${lx + halfW * 0.28} ${cornerY - cfg.upperThick * 0.35} ${cx - peakOffset * 1.45} ${upperPeakY - 2} ${cx - peakOffset} ${upperPeakY}
    Q ${cx - peakOffset * 0.4} ${upperPeakY + cupidDip * 0.85} ${cx} ${upperPeakY + cupidDip}
    Q ${cx + peakOffset * 0.4} ${upperPeakY + cupidDip * 0.85} ${cx + peakOffset} ${upperPeakY}
    C ${cx + peakOffset * 1.45} ${upperPeakY - 2} ${rx - halfW * 0.28} ${cornerY - cfg.upperThick * 0.35} ${rx} ${cornerY}
    Q ${cx + halfW * 0.45} ${innerTopY - 2} ${cx} ${innerTopY + (cfg.closed ? 1 : 2)}
    Q ${cx - halfW * 0.45} ${innerTopY - 2} ${lx} ${cornerY}
    Z
  `.trim();

  // Lower lip plump full contour
  const lowerLipPath = `
    M ${lx} ${cornerY}
    Q ${cx - halfW * 0.48} ${innerBottomY + (cfg.closed ? 1 : 2)} ${cx} ${innerBottomY}
    Q ${cx + halfW * 0.48} ${innerBottomY + (cfg.closed ? 1 : 2)} ${rx} ${cornerY}
    C ${rx - halfW * 0.16} ${outerBottomY - cfg.lowerThick * 0.18} ${cx + halfW * 0.42} ${outerBottomY + 3} ${cx} ${outerBottomY}
    C ${cx - halfW * 0.42} ${outerBottomY + 3} ${lx + halfW * 0.16} ${outerBottomY - cfg.lowerThick * 0.18} ${lx} ${cornerY}
    Z
  `.trim();

  // Specular highlights on Cupid's bow ridge & lower lip pillow
  const lowerHighlightY = innerBottomY + cfg.lowerThick * 0.44;
  const lowerHighlightRx = Math.max(18, halfW * 0.34);

  return {
    lx,
    rx,
    cornerY,
    innerTopY,
    innerBottomY,
    upperPeakY,
    outerBottomY,
    cavityPath,
    upperLipPath,
    lowerLipPath,
    lowerHighlightY,
    lowerHighlightRx,
    peakOffset,
    cupidDip
  };
}
