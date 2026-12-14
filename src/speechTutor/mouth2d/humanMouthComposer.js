/**
 * Chức năng duy nhất: Lắp ghép hoàn chỉnh các lớp SVG giải phẫu miệng người 3D-shaded theo từng biến thể khẩu hình Tiếng Việt.
 * Đầu vào: Đối tượng hồ sơ khẩu hình (MouthProfile) từ mouthProfileResolver.
 * Đầu ra: Chuỗi nội dung SVG bên trong thẻ <svg> gồm defs, nền mặt dưới, khoang miệng, răng, lưỡi, môi, hoạt ảnh SMIL và các lớp phủ sư phạm.
 * Phụ thuộc: ./anatomySvgParts.js, ./pedagogyOverlays.js.
 */

import {
  buildAnatomyDefs,
  buildLowerFaceBackdrop,
  buildUpperTeeth,
  buildLowerTeeth,
  buildTongue,
  buildLipGeometry
} from './anatomySvgParts.js';
import {
  buildAirflowOverlay,
  buildTonePitchOverlay,
  buildHudBadges
} from './pedagogyOverlays.js';

const HUMAN_MOUTH_PRESETS = {
  open_wide_a: {
    halfW: 106, openTop: 26, openBottom: 46, upperThick: 22, lowerThick: 28,
    cornerYOffset: 0, cupidDip: 7, showUpperTeeth: true, upperToothH: 20, showGum: true,
    showLowerTeeth: true, lowerToothH: 10, showPalate: true, tongue: 'flat', pucker: 0
  },
  open_wide_aw: {
    halfW: 100, openTop: 24, openBottom: 40, upperThick: 22, lowerThick: 27,
    cornerYOffset: 0, cupidDip: 7, showUpperTeeth: true, upperToothH: 19, showGum: true,
    showLowerTeeth: true, lowerToothH: 9, showPalate: true, tongue: 'flat', pucker: 0
  },
  open_wide_h: {
    halfW: 98, openTop: 20, openBottom: 34, upperThick: 22, lowerThick: 27,
    cornerYOffset: 2, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 17, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: true, tongue: 'flat', pucker: 0, airflowStrong: true
  },
  open_flow_mid: {
    halfW: 94, openTop: 18, openBottom: 28, upperThick: 22, lowerThick: 28,
    cornerYOffset: 1, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 16, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'flat', pucker: 0
  },
  open_flow_velar: {
    halfW: 96, openTop: 20, openBottom: 30, upperThick: 22, lowerThick: 28,
    cornerYOffset: 1, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 16, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: true, tongue: 'velar_raised', pucker: 0
  },
  open_flow_uw: {
    halfW: 104, openTop: 12, openBottom: 18, upperThick: 21, lowerThick: 26,
    cornerYOffset: -2, cupidDip: 6, showUpperTeeth: true, upperToothH: 15, showGum: false,
    showLowerTeeth: true, lowerToothH: 9, showPalate: false, tongue: 'velar_raised', pucker: 0
  },
  round_o: {
    halfW: 72, openTop: 28, openBottom: 36, upperThick: 25, lowerThick: 30,
    cornerYOffset: 2, cupidDip: 6, peakRatio: 0.28, showUpperTeeth: true, upperToothH: 14, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'round_back', pucker: 0.45
  },
  round_oo: {
    halfW: 60, openTop: 20, openBottom: 24, upperThick: 26, lowerThick: 31,
    cornerYOffset: 2, cupidDip: 5.5, peakRatio: 0.3, showUpperTeeth: false, upperToothH: 0, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'round_back', pucker: 0.78
  },
  round_u: {
    halfW: 52, openTop: 13, openBottom: 15, upperThick: 27, lowerThick: 32,
    cornerYOffset: 2, cupidDip: 5, peakRatio: 0.32, showUpperTeeth: false, upperToothH: 0, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'round_back', pucker: 1
  },
  round_blow: {
    halfW: 50, openTop: 11, openBottom: 13, upperThick: 27, lowerThick: 32,
    cornerYOffset: 2, cupidDip: 5, peakRatio: 0.32, showUpperTeeth: false, upperToothH: 0, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'none', pucker: 1, airflowStrong: true
  },
  spread_i: {
    halfW: 122, openTop: 10, openBottom: 11, upperThick: 20, lowerThick: 24,
    cornerYOffset: -8, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 14, showGum: false,
    showLowerTeeth: true, lowerToothH: 10, showPalate: false, tongue: 'flat', pucker: 0, teethSpread: 1.12
  },
  spread_ee: {
    halfW: 116, openTop: 13, openBottom: 15, upperThick: 20, lowerThick: 25,
    cornerYOffset: -6, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 15, showGum: false,
    showLowerTeeth: true, lowerToothH: 10, showPalate: false, tongue: 'flat', pucker: 0, teethSpread: 1.08
  },
  spread_e: {
    halfW: 114, openTop: 16, openBottom: 20, upperThick: 20, lowerThick: 26,
    cornerYOffset: -5, cupidDip: 6.5, showUpperTeeth: true, upperToothH: 16, showGum: false,
    showLowerTeeth: true, lowerToothH: 10, showPalate: false, tongue: 'flat', pucker: 0, teethSpread: 1.06
  },
  spread_sibilant: {
    halfW: 112, openTop: 9, openBottom: 10, upperThick: 20, lowerThick: 25,
    cornerYOffset: -5, cupidDip: 6, showUpperTeeth: true, upperToothH: 13, showGum: false,
    showLowerTeeth: true, lowerToothH: 10, showPalate: false, tongue: 'flat', pucker: 0, teethSpread: 1.06, airflowStrong: true
  },
  lip_closed: {
    halfW: 106, openTop: 0, openBottom: 0, upperThick: 24, lowerThick: 30,
    cornerYOffset: 0, cupidDip: 7, closed: true, showUpperTeeth: false, showLowerTeeth: false, tongue: 'none', pucker: 0
  },
  lip_closed_puff: {
    halfW: 104, openTop: 0, openBottom: 0, upperThick: 24, lowerThick: 30,
    cornerYOffset: 0, cupidDip: 7, closed: true, showUpperTeeth: false, showLowerTeeth: false, tongue: 'none', pucker: 0.25, airflowStrong: true
  },
  lip_to_open: {
    halfW: 102, openTop: 18, openBottom: 26, upperThick: 23, lowerThick: 28,
    cornerYOffset: 0, cupidDip: 7, showUpperTeeth: true, upperToothH: 16, showGum: false,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'flat', pucker: 0, animatedBurst: true, airflowStrong: true
  },
  lip_trill: {
    halfW: 100, openTop: 8, openBottom: 10, upperThick: 24, lowerThick: 29,
    cornerYOffset: 0, cupidDip: 6.5, showUpperTeeth: false, showLowerTeeth: false,
    showPalate: false, tongue: 'none', pucker: 0.35, animatedTrill: true, airflowStrong: true
  },
  tongue_alveolar: {
    halfW: 98, openTop: 21, openBottom: 32, upperThick: 22, lowerThick: 27,
    cornerYOffset: -1, cupidDip: 7, showUpperTeeth: true, upperToothH: 17, showGum: true,
    showLowerTeeth: false, lowerToothH: 0, showPalate: false, tongue: 'alveolar_raised', pucker: 0
  },
  labiodental_ph: {
    halfW: 104, openTop: 14, openBottom: 6, upperThick: 22, lowerThick: 28,
    cornerYOffset: -2, cupidDip: 7, labiodental: true, showUpperTeeth: true, upperToothH: 24,
    showGum: false, showLowerTeeth: false, tongue: 'none', pucker: 0, airflowStrong: true
  },
  labiodental_v: {
    halfW: 104, openTop: 14, openBottom: 6, upperThick: 22, lowerThick: 28,
    cornerYOffset: -2, cupidDip: 7, labiodental: true, showUpperTeeth: true, upperToothH: 24,
    showGum: false, showLowerTeeth: false, tongue: 'none', pucker: 0, airflowStrong: true
  },
  tone_pitch: {
    halfW: 100, openTop: 22, openBottom: 36, upperThick: 22, lowerThick: 28,
    cornerYOffset: 0, cupidDip: 7, showUpperTeeth: true, upperToothH: 18, showGum: false,
    showLowerTeeth: true, lowerToothH: 9, showPalate: true, tongue: 'flat', pucker: 0
  },
  sentence_compound: {
    halfW: 100, openTop: 18, openBottom: 28, upperThick: 22, lowerThick: 28,
    cornerYOffset: -2, cupidDip: 7, showUpperTeeth: true, upperToothH: 16, showGum: false,
    showLowerTeeth: true, lowerToothH: 8, showPalate: false, tongue: 'flat', pucker: 0, animatedSpeech: true
  }
};

/**
 * Renders realistic human mouth variants (anatomical 3D-shaded SVG).
 * @param {Record<string, any>} profile
 * @returns {string}
 */
export function buildHumanMouthInner(profile) {
  const cfg = HUMAN_MOUTH_PRESETS[profile.variant] || HUMAN_MOUTH_PRESETS.open_wide_a;
  const geom = buildLipGeometry(cfg);
  const defs = buildAnatomyDefs(geom.cavityPath);
  const face = buildLowerFaceBackdrop(geom.outerBottomY, cfg.pucker || 0);

  // Soft palate & uvula for wide-open vowels
  const palateEl = cfg.showPalate
    ? `
      <g class="rm-soft-palate">
        <path d="M 148 ${geom.innerTopY + 12} Q 178 ${geom.innerTopY + 34} 200 ${geom.innerTopY + 26} Q 222 ${geom.innerTopY + 34} 252 ${geom.innerTopY + 12} L 252 ${geom.innerTopY - 4} L 148 ${geom.innerTopY - 4} Z"
              fill="url(#rm-palate-grad)"/>
        <path d="M 194 ${geom.innerTopY + 24} Q 200 ${geom.innerTopY + 42} 206 ${geom.innerTopY + 24}"
              fill="#7c1d2e" opacity="0.72"/>
      </g>
    `
    : '';

  const teethSpread = cfg.teethSpread || 1;
  const upperTeethEl = cfg.showUpperTeeth && !cfg.labiodental
    ? buildUpperTeeth(geom.innerTopY - 2, cfg.upperToothH, teethSpread, Boolean(cfg.showGum))
    : '';
  const lowerTeethEl = cfg.showLowerTeeth
    ? buildLowerTeeth(geom.innerBottomY + 2, cfg.lowerToothH, teethSpread)
    : '';
  const tongueEl = buildTongue(cfg.tongue, geom.innerBottomY, geom.innerTopY);

  // Oral cavity content clipped cleanly inside lip opening
  const cavityGroup = cfg.closed
    ? ''
    : `
      <g class="rm-oral-cavity-group">
        <path d="${geom.cavityPath}" fill="url(#rm-oral-cavity)"/>
        <g clip-path="url(#rm-cavity-clip)">
          ${palateEl}
          ${tongueEl}
          ${lowerTeethEl}
          ${upperTeethEl}
        </g>
        <!-- Inner rim depth shadow -->
        <path d="${geom.cavityPath}" fill="none" stroke="#480d18" stroke-width="2.2" opacity="0.65"/>
      </g>
    `;

  // Special labiodental upper incisors resting directly onto lower lip vermilion border
  const labiodentalTeethOverlay = cfg.labiodental
    ? `
      <g class="rm-labiodental-contact" filter="url(#rm-soft-shadow)">
        ${buildUpperTeeth(geom.innerTopY - 1, cfg.upperToothH, 1.02, false)}
        <!-- Contact shadow directly on lower lip vermilion where incisors rest -->
        <path d="M 152 ${geom.innerBottomY + 5} Q 200 ${geom.innerBottomY + 9} 248 ${geom.innerBottomY + 5}"
              fill="none" stroke="#6d1d2b" stroke-width="2.6" stroke-linecap="round" opacity="0.58"/>
      </g>
    `
    : '';

  // Closed lip contact seam
  const closedSeamEl = cfg.closed
    ? `
      <path d="M ${geom.lx + 3} ${geom.cornerY} Q ${200 - cfg.halfW * 0.4} ${geom.cornerY - 1} 200 ${geom.cornerY + 2} Q ${200 + cfg.halfW * 0.4} ${geom.cornerY - 1} ${geom.rx - 3} ${geom.cornerY}"
            fill="none" stroke="#5b1524" stroke-width="3" stroke-linecap="round" opacity="0.88"/>
    `
    : '';

  // Smooth CSS/SMIL animations for dynamic visemes (LIP_TO_OPEN, lip_trill, SENTENCE_COMPOUND)
  let mouthGroupTransformAnim = '';
  if (cfg.animatedBurst) {
    mouthGroupTransformAnim = `
      <animateTransform attributeName="transform" type="scale" additive="sum"
        values="1 0.56; 1 0.56; 1 1.06; 1 1; 1 0.56" keyTimes="0; 0.34; 0.52; 0.82; 1"
        dur="1.8s" repeatCount="indefinite"/>
    `;
  } else if (cfg.animatedTrill) {
    mouthGroupTransformAnim = `
      <animateTransform attributeName="transform" type="scale" additive="sum"
        values="1 0.82; 1 1.12; 1 0.86; 1 1.1; 1 0.82"
        dur="0.45s" repeatCount="indefinite"/>
    `;
  } else if (cfg.animatedSpeech) {
    mouthGroupTransformAnim = `
      <animateTransform attributeName="transform" type="scale" additive="sum"
        values="1 0.72; 1.04 1.06; 0.92 0.86; 1.02 1.02; 1 0.72"
        dur="2.4s" repeatCount="indefinite"/>
    `;
  }

  const lipsBlock = `
    <g class="rm-mouth-rig" transform="translate(200, 126)">
      ${mouthGroupTransformAnim}
      <g transform="translate(-200, -126)">
        ${cavityGroup}

        <!-- Lower lip (fuller pillowy vermilion) -->
        <path class="rm-lower-lip" d="${geom.lowerLipPath}" fill="url(#rm-lower-lip)" stroke="#8c2f3f" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Lower lip moist specular highlight -->
        <ellipse cx="186" cy="${geom.lowerHighlightY.toFixed(1)}" rx="${(geom.lowerHighlightRx * 0.72).toFixed(1)}" ry="5.5" fill="url(#rm-lip-gloss)"/>
        <ellipse cx="220" cy="${(geom.lowerHighlightY + 1).toFixed(1)}" rx="${(geom.lowerHighlightRx * 0.46).toFixed(1)}" ry="4.2" fill="url(#rm-lip-gloss)" opacity="0.82"/>

        ${labiodentalTeethOverlay}

        <!-- Upper lip with clear Cupid's bow -->
        <path class="rm-upper-lip" d="${geom.upperLipPath}" fill="url(#rm-upper-lip)" stroke="#8e2e3e" stroke-width="1.3" stroke-linejoin="round"/>
        <!-- Cupid's bow ridge highlight -->
        <path d="M ${(200 - geom.peakOffset * 1.15).toFixed(1)} ${(geom.upperPeakY + 2).toFixed(1)} Q ${(200 - geom.peakOffset * 0.45).toFixed(1)} ${(geom.upperPeakY + geom.cupidDip * 0.75).toFixed(1)} 200 ${(geom.upperPeakY + geom.cupidDip + 0.5).toFixed(1)} Q ${(200 + geom.peakOffset * 0.45).toFixed(1)} ${(geom.upperPeakY + geom.cupidDip * 0.75).toFixed(1)} ${(200 + geom.peakOffset * 1.15).toFixed(1)} ${(geom.upperPeakY + 2).toFixed(1)}"
              fill="none" stroke="#ffeef2" stroke-width="2" stroke-linecap="round" opacity="0.52"/>

        ${closedSeamEl}

        <!-- Natural oral commissures (lip corner depth shadows) -->
        <path d="M ${(geom.lx - 4).toFixed(1)} ${(geom.cornerY - 4).toFixed(1)} Q ${(geom.lx + 2).toFixed(1)} ${geom.cornerY.toFixed(1)} ${(geom.lx - 3).toFixed(1)} ${(geom.cornerY + 5).toFixed(1)}"
              fill="none" stroke="#6f202f" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/>
        <path d="M ${(geom.rx + 4).toFixed(1)} ${(geom.cornerY - 4).toFixed(1)} Q ${(geom.rx - 2).toFixed(1)} ${geom.cornerY.toFixed(1)} ${(geom.rx + 3).toFixed(1)} ${(geom.cornerY + 5).toFixed(1)}"
              fill="none" stroke="#6f202f" stroke-width="2.4" stroke-linecap="round" opacity="0.5"/>
      </g>
    </g>
  `;

  const airflowEl = profile.hasAirflow ? buildAirflowOverlay(Boolean(cfg.airflowStrong)) : '';
  const toneEl = profile.variant === 'tone_pitch' ? buildTonePitchOverlay(profile.toneKind) : '';
  const hud = buildHudBadges(profile);

  return `${defs}${face}${lipsBlock}${airflowEl}${toneEl}${hud}`;
}
