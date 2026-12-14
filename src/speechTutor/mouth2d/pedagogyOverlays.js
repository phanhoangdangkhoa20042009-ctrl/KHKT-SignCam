/**
 * Chức năng duy nhất: Tạo các lớp phủ sư phạm SVG (luồng hơi bật ra, đường cong thanh điệu Tiếng Việt, nhãn HUD góc màn hình) và hàm escape văn bản SVG an toàn chống XSS.
 * Đầu vào: Hồ sơ khẩu hình (MouthProfile), loại thanh điệu (toneKind), cờ luồng hơi mạnh (isStrong), hoặc chuỗi văn bản cần escape.
 * Đầu ra: Chuỗi SVG markup của các lớp phủ sư phạm hoặc chuỗi đã escape an toàn cho XML/SVG.
 * Phụ thuộc: Không có (module thuần túy, không phụ thuộc DOM hay module ngoài).
 */

/**
 * Escape text safely for SVG/XML attributes and text nodes to prevent XSS.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeSvgText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Builds animated airflow arcs (for P, Th, Kh, Ph, S, X, H, breath_feather_blow, etc.)
 * @param {boolean} [isStrong=false]
 * @returns {string}
 */
export function buildAirflowOverlay(isStrong = false) {
  const strokeW = isStrong ? 3.2 : 2.4;
  return `
    <g class="rm-airflow-waves" fill="none" stroke="url(#rm-airflow-grad)" stroke-linecap="round">
      <path d="M 284 114 Q 324 102 362 110" stroke-width="${strokeW}">
        <animate attributeName="opacity" values="0.2;0.95;0.2" dur="1.5s" repeatCount="indefinite"/>
      </path>
      <path d="M 288 128 Q 332 128 372 126" stroke-width="${(strokeW + 0.5).toFixed(1)}">
        <animate attributeName="opacity" values="0.9;0.25;0.9" dur="1.5s" repeatCount="indefinite"/>
      </path>
      <path d="M 284 142 Q 324 152 362 146" stroke-width="${strokeW}">
        <animate attributeName="opacity" values="0.3;0.9;0.3" dur="1.5s" repeatCount="indefinite"/>
      </path>
    </g>
  `;
}

/**
 * Builds Vietnamese tone pitch curve overlay in top-right corner for TONE_PITCH lessons.
 * @param {string | null} toneKind
 * @returns {string}
 */
export function buildTonePitchOverlay(toneKind) {
  let curves = '';
  let label = 'Thanh điệu';

  if (toneKind === 'sac_huyen') {
    label = 'Sắc ↗ · Huyền ↘';
    curves = `
      <path d="M 300 58 Q 334 52 372 26" fill="none" stroke="#34d399" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="372" cy="26" r="3.5" fill="#6ee7b7">
        <animate attributeName="r" values="3;5;3" dur="1.6s" repeatCount="indefinite"/>
      </circle>
      <path d="M 300 42 Q 336 48 372 68" fill="none" stroke="#38bdf8" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="5 3"/>
    `;
  } else if (toneKind === 'hoi_nga') {
    label = 'Hỏi ⤵↗ · Ngã ↗~↗';
    curves = `
      <path d="M 298 44 Q 324 70 344 58 Q 358 48 374 36" fill="none" stroke="#fbbf24" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M 298 54 Q 318 40 332 52 Q 348 36 374 24" fill="none" stroke="#f472b6" stroke-width="3.2" stroke-linecap="round"/>
    `;
  } else if (toneKind === 'nang') {
    label = 'Nặng ↓.';
    curves = `
      <path d="M 304 34 Q 332 42 354 66" fill="none" stroke="#fb7185" stroke-width="3.8" stroke-linecap="round"/>
      <circle cx="364" cy="68" r="5" fill="#fb7185">
        <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite"/>
      </circle>
    `;
  } else {
    label = 'Sắc ↗ Huyền ↘ Hỏi ⤵';
    curves = `
      <path d="M 298 60 Q 334 54 374 26" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round"/>
      <path d="M 298 40 Q 334 48 374 68" fill="none" stroke="#38bdf8" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M 302 50 Q 326 68 348 54 Q 362 44 372 38" fill="none" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round"/>
    `;
  }

  return `
    <g class="rm-tone-pitch-overlay">
      <rect x="284" y="10" width="106" height="84" rx="12" fill="rgba(12, 16, 30, 0.82)" stroke="rgba(52, 211, 153, 0.5)" stroke-width="1.4"/>
      ${curves}
      <text x="337" y="85" text-anchor="middle" fill="#e2f8ef" font-size="9.5" font-weight="700" font-family="system-ui, -apple-system, sans-serif">${escapeSvgText(label)}</text>
    </g>
  `;
}

/**
 * Builds clean corner badges: top-left phoneme badge + bottom sensory pills (never covering lips).
 * @param {Record<string, any>} profile
 * @returns {string}
 */
export function buildHudBadges(profile) {
  const safeBadge = escapeSvgText(
    profile.phonemeBadge.length > 22
      ? `${profile.phonemeBadge.slice(0, 20)}…`
      : profile.phonemeBadge
  );
  const topLeftWidth = Math.min(182, Math.max(66, safeBadge.length * 7.8 + 24));

  const topRightBadge = profile.variant === 'sentence_compound'
    ? `
      <g class="rm-sentence-badge">
        <rect x="256" y="10" width="134" height="26" rx="13" fill="rgba(14, 23, 42, 0.82)" stroke="rgba(56, 189, 248, 0.55)" stroke-width="1.2"/>
        <text x="323" y="27" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="700" font-family="system-ui, -apple-system, sans-serif">Giao tiếp tự nhiên</text>
      </g>
    `
    : '';

  const vibPill = profile.hasVibration
    ? `
      <g class="rm-sensory-vibration">
        <rect x="10" y="226" width="128" height="24" rx="12" fill="rgba(24, 14, 22, 0.84)" stroke="rgba(251, 113, 133, 0.58)" stroke-width="1.2"/>
        <text x="74" y="242" text-anchor="middle" fill="#fecdd3" font-size="11" font-weight="700" font-family="system-ui, -apple-system, sans-serif">〰️ Rung cổ họng</text>
      </g>
    `
    : '';

  const airPill = profile.hasAirflow
    ? `
      <g class="rm-sensory-airflow">
        <rect x="276" y="226" width="114" height="24" rx="12" fill="rgba(10, 24, 38, 0.84)" stroke="rgba(56, 189, 248, 0.6)" stroke-width="1.2"/>
        <text x="333" y="242" text-anchor="middle" fill="#bae6fd" font-size="11" font-weight="700" font-family="system-ui, -apple-system, sans-serif">💨 Đẩy hơi ra</text>
      </g>
    `
    : '';

  return `
    <g class="rm-hud-badges">
      <rect x="10" y="10" width="${topLeftWidth.toFixed(0)}" height="26" rx="13" fill="rgba(15, 18, 32, 0.82)" stroke="rgba(255, 255, 255, 0.22)" stroke-width="1.2"/>
      <text x="${(10 + topLeftWidth / 2).toFixed(1)}" y="27" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="800" font-family="system-ui, -apple-system, sans-serif">${safeBadge}</text>
      ${topRightBadge}
      ${vibPill}
      ${airPill}
    </g>
  `;
}
