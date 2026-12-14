/**
 * Chức năng duy nhất: Tạo các minh họa miệng hoạt hình toàn khung 400x260 (CARTOON_CAT và CARTOON_BOUNCE) dành cho bài học trẻ em.
 * Đầu vào: Đối tượng hồ sơ khẩu hình (MouthProfile) từ mouthProfileResolver.
 * Đầu ra: Chuỗi nội dung SVG bên trong thẻ <svg> gồm defs, nhân vật hoạt hình có chuyển động SMIL và nhãn HUD góc.
 * Phụ thuộc: ./pedagogyOverlays.js (buildHudBadges).
 */

import { buildHudBadges } from './pedagogyOverlays.js';

/**
 * Renders full-frame adorable CARTOON_CAT illustration (400x260) for Kids lessons.
 * @param {Record<string, any>} profile
 * @returns {string}
 */
export function buildCartoonCatInner(profile) {
  const hud = buildHudBadges(profile);
  return `
    <defs>
      <radialGradient id="rm-cat-bg" cx="50%" cy="46%" r="68%">
        <stop offset="0%" stop-color="#3b1d45"/>
        <stop offset="100%" stop-color="#130c1f"/>
      </radialGradient>
      <radialGradient id="rm-cat-fur" cx="50%" cy="38%" r="60%">
        <stop offset="0%" stop-color="#ffe7b3"/>
        <stop offset="68%" stop-color="#f8be6c"/>
        <stop offset="100%" stop-color="#de923e"/>
      </radialGradient>
      <linearGradient id="rm-upper-lip" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#f472b6"/>
        <stop offset="100%" stop-color="#db2777"/>
      </linearGradient>
      <linearGradient id="rm-tooth-grad" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#f1f5f9"/>
      </linearGradient>
      <radialGradient id="rm-tongue-grad" cx="50%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fda4af"/>
        <stop offset="100%" stop-color="#e11d48"/>
      </radialGradient>
    </defs>
    <rect x="0" y="0" width="400" height="260" rx="16" fill="url(#rm-cat-bg)"/>
    <g class="rm-cartoon-cat">
      <!-- Cute Cat Ears -->
      <path d="M 108 74 L 96 18 L 154 44 Z" fill="#f2ad54" stroke="#b96d22" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 114 66 L 106 32 L 142 48 Z" fill="#fda4af"/>
      <path d="M 292 74 L 304 18 L 246 44 Z" fill="#f2ad54" stroke="#b96d22" stroke-width="3" stroke-linejoin="round"/>
      <path d="M 286 66 L 294 32 L 258 48 Z" fill="#fda4af"/>

      <!-- Round Cat Head -->
      <ellipse cx="200" cy="136" rx="116" ry="92" fill="url(#rm-cat-fur)" stroke="#c77728" stroke-width="3"/>
      <!-- Forehead stripes -->
      <path d="M 186 48 Q 200 62 214 48" fill="none" stroke="#c77728" stroke-width="4" stroke-linecap="round" opacity="0.55"/>
      <path d="M 176 58 Q 200 72 224 58" fill="none" stroke="#c77728" stroke-width="3.5" stroke-linecap="round" opacity="0.4"/>

      <!-- Glossy Expressive Eyes -->
      <ellipse cx="148" cy="112" rx="18" ry="20" fill="#1e1b4b"/>
      <circle cx="142" cy="104" r="6.5" fill="#ffffff"/>
      <circle cx="155" cy="118" r="3" fill="#ffffff" opacity="0.75"/>
      <ellipse cx="252" cy="112" rx="18" ry="20" fill="#1e1b4b"/>
      <circle cx="246" cy="104" r="6.5" fill="#ffffff"/>
      <circle cx="259" cy="118" r="3" fill="#ffffff" opacity="0.75"/>

      <!-- Rosy Cheeks -->
      <ellipse cx="116" cy="144" rx="20" ry="11" fill="#fb7185" opacity="0.45"/>
      <ellipse cx="284" cy="144" rx="20" ry="11" fill="#fb7185" opacity="0.45"/>

      <!-- Whiskers -->
      <g stroke="#7c471b" stroke-width="2.6" stroke-linecap="round" opacity="0.75">
        <path d="M 114 140 L 66 132"/>
        <path d="M 114 152 L 62 156"/>
        <path d="M 286 140 L 334 132"/>
        <path d="M 286 152 L 338 156"/>
      </g>

      <!-- Pink Nose -->
      <path d="M 188 134 Q 200 128 212 134 L 200 148 Z" fill="url(#rm-upper-lip)"/>
      <path d="M 200 148 L 200 156" stroke="#9d174d" stroke-width="2.8" stroke-linecap="round"/>

      <!-- Animated Cat Mouth -->
      <g transform="translate(200, 174)">
        <animateTransform attributeName="transform" type="scale" additive="sum"
          values="1 0.88; 1.04 1.08; 1 0.88" dur="1.9s" repeatCount="indefinite"/>
        <g transform="translate(-200, -174)">
          <path d="M 156 156 Q 178 172 200 156 Q 222 172 244 156 Q 236 210 200 212 Q 164 210 156 156 Z"
                fill="#7f1d1d" stroke="#db2777" stroke-width="4" stroke-linejoin="round"/>
          <!-- Cute little fangs -->
          <polygon points="172,163 178,175 184,164" fill="url(#rm-tooth-grad)"/>
          <polygon points="216,164 222,175 228,163" fill="url(#rm-tooth-grad)"/>
          <!-- Rosy Cat Tongue -->
          <ellipse cx="200" cy="196" rx="26" ry="13" fill="url(#rm-tongue-grad)"/>
          <path d="M 200 186 L 200 206" stroke="#be123c" stroke-width="2" stroke-linecap="round" opacity="0.5"/>
        </g>
      </g>
    </g>
    ${hud}
  `;
}

/**
 * Renders full-frame cheerful CARTOON_BOUNCE musical character (400x260) for Kids lessons.
 * @param {Record<string, any>} profile
 * @returns {string}
 */
export function buildCartoonBounceInner(profile) {
  const hud = buildHudBadges(profile);
  return `
    <defs>
      <radialGradient id="rm-bounce-bg" cx="50%" cy="46%" r="68%">
        <stop offset="0%" stop-color="#312e81"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </radialGradient>
      <radialGradient id="rm-bounce-face" cx="50%" cy="38%" r="62%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="70%" stop-color="#facc15"/>
        <stop offset="100%" stop-color="#eab308"/>
      </radialGradient>
      <linearGradient id="rm-upper-lip" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#fb7185"/>
        <stop offset="100%" stop-color="#e11d48"/>
      </linearGradient>
      <linearGradient id="rm-tooth-grad" x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#f1f5f9"/>
      </linearGradient>
      <radialGradient id="rm-tongue-grad" cx="50%" cy="35%" r="65%">
        <stop offset="0%" stop-color="#fda4af"/>
        <stop offset="100%" stop-color="#e11d48"/>
      </radialGradient>
    </defs>
    <rect x="0" y="0" width="400" height="260" rx="16" fill="url(#rm-bounce-bg)"/>
    <g class="rm-cartoon-bounce">
      <!-- Floating musical notes -->
      <text x="58" y="68" font-size="30" fill="#fbbf24" font-weight="800">♪
        <animate attributeName="y" values="72;54;72" dur="1.6s" repeatCount="indefinite"/>
      </text>
      <text x="316" y="72" font-size="34" fill="#a78bfa" font-weight="800">♫
        <animate attributeName="y" values="62;78;62" dur="1.8s" repeatCount="indefinite"/>
      </text>
      <text x="72" y="190" font-size="22" fill="#38bdf8" font-weight="800">★</text>
      <text x="318" y="188" font-size="22" fill="#f472b6" font-weight="800">★</text>

      <!-- Bouncing happy singing head -->
      <g>
        <animateTransform attributeName="transform" type="translate" values="0 0; 0 -6; 0 0" dur="1.5s" repeatCount="indefinite"/>
        <ellipse cx="200" cy="134" rx="108" ry="92" fill="url(#rm-bounce-face)" stroke="#ca8a04" stroke-width="3"/>
        <!-- Happy smiling eyes -->
        <path d="M 134 102 Q 154 80 174 102" fill="none" stroke="#713f12" stroke-width="6" stroke-linecap="round"/>
        <path d="M 226 102 Q 246 80 266 102" fill="none" stroke="#713f12" stroke-width="6" stroke-linecap="round"/>
        <!-- Rosy cheeks -->
        <ellipse cx="122" cy="130" rx="18" ry="10" fill="#fb7185" opacity="0.52"/>
        <ellipse cx="278" cy="130" rx="18" ry="10" fill="#fb7185" opacity="0.52"/>
        <!-- Wide Singing Mouth -->
        <path d="M 134 134 Q 200 120 266 134 C 266 196 238 212 200 212 C 162 212 134 196 134 134 Z"
              fill="#7f1d1d" stroke="url(#rm-upper-lip)" stroke-width="5.5" stroke-linejoin="round"/>
        <!-- Glossy Upper Teeth -->
        <rect x="158" y="132" width="84" height="18" rx="7" fill="url(#rm-tooth-grad)"/>
        <!-- Happy Tongue -->
        <ellipse cx="200" cy="192" rx="44" ry="18" fill="url(#rm-tongue-grad)"/>
        <path d="M 200 178 L 200 206" stroke="#be123c" stroke-width="2.2" stroke-linecap="round" opacity="0.5"/>
      </g>
    </g>
    ${hud}
  `;
}
