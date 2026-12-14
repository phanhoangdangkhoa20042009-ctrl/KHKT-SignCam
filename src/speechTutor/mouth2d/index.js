/**
 * Chức năng duy nhất: Cổng xuất công khai (public API) cho phân hệ vẽ miệng 2D giải phẫu SVG — dựng chuỗi <svg> hoàn chỉnh và gắn trực tiếp vào phần tử DOM SVG.
 * Đầu vào: Phần tử SVG mục tiêu (khi dùng renderRealisticMouthSvg) cùng đối tượng bài học hoặc mã visemeType.
 * Đầu ra: Hằng số MOUTH_VIEWBOX, chuỗi SVG hoàn chỉnh (buildRealisticMouthMarkup), đối tượng MouthProfile (resolveMouthProfile, renderRealisticMouthSvg) và escapeSvgText.
 * Phụ thuộc: ./mouthProfileResolver.js, ./pedagogyOverlays.js, ./humanMouthComposer.js, ./cartoonMouthComposer.js.
 */

import { resolveMouthProfile } from './mouthProfileResolver.js';
import { escapeSvgText } from './pedagogyOverlays.js';
import { buildHumanMouthInner } from './humanMouthComposer.js';
import { buildCartoonCatInner, buildCartoonBounceInner } from './cartoonMouthComposer.js';

export const MOUTH_VIEWBOX = '0 0 400 260';

export { escapeSvgText, resolveMouthProfile };

/**
 * Pure inner SVG markup builder for a resolved profile.
 * @param {Record<string, any>} profile
 * @returns {string}
 */
function buildInnerMarkupForProfile(profile) {
  if (profile.variant === 'cartoon_cat') {
    return buildCartoonCatInner(profile);
  }
  if (profile.variant === 'cartoon_bounce') {
    return buildCartoonBounceInner(profile);
  }
  return buildHumanMouthInner(profile);
}

/**
 * Pure function: trả về đầy đủ SVG markup (`<svg viewBox="0 0 400 260" ...>...</svg>`) cho bài học hoặc visemeType.
 * Dễ kiểm thử unit test mà không cần DOM thật.
 * @param {string | Record<string, any> | null | undefined} lessonOrVisemeType
 * @returns {string}
 */
export function buildRealisticMouthMarkup(lessonOrVisemeType) {
  const profile = resolveMouthProfile(lessonOrVisemeType);
  const inner = buildInnerMarkupForProfile(profile);
  return `<svg viewBox="${MOUTH_VIEWBOX}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeSvgText(profile.ariaLabel)}" data-viseme-type="${escapeSvgText(profile.visemeType)}" data-mouth-variant="${escapeSvgText(profile.variant)}">${inner}</svg>`;
}

/**
 * Mounts the realistic anatomical SVG directly into a target `<svg>` element.
 * Safe with both real browser SVGElement and lightweight test mocks.
 * @param {SVGElement | Record<string, any> | null | undefined} svgEl
 * @param {string | Record<string, any> | null | undefined} lessonOrVisemeType
 */
export function renderRealisticMouthSvg(svgEl, lessonOrVisemeType) {
  if (!svgEl) return null;
  const profile = resolveMouthProfile(lessonOrVisemeType);
  const inner = buildInnerMarkupForProfile(profile);

  if (typeof svgEl.setAttribute === 'function') {
    svgEl.setAttribute('viewBox', MOUTH_VIEWBOX);
    svgEl.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svgEl.setAttribute('role', 'img');
    svgEl.setAttribute('aria-label', profile.ariaLabel);
    svgEl.setAttribute('data-viseme-type', profile.visemeType);
    svgEl.setAttribute('data-mouth-variant', profile.variant);
  }

  svgEl.innerHTML = inner;
  return profile;
}
