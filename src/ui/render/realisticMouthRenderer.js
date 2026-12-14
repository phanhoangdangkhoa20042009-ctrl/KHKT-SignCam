/**
 * Chức năng duy nhất: Lớp facade tương thích ngược, tái xuất toàn bộ API công khai của phân hệ vẽ miệng 2D SVG từ `src/speechTutor/mouth2d/index.js`.
 * Đầu vào: Các lời gọi import theo đường dẫn cũ `@/ui/render/realisticMouthRenderer.js`.
 * Đầu ra: Tái xuất nguyên vẹn MOUTH_VIEWBOX, escapeSvgText, resolveMouthProfile, buildRealisticMouthMarkup, renderRealisticMouthSvg.
 * Phụ thuộc: ../../speechTutor/mouth2d/index.js.
 */

export {
  MOUTH_VIEWBOX,
  escapeSvgText,
  resolveMouthProfile,
  buildRealisticMouthMarkup,
  renderRealisticMouthSvg
} from '../../speechTutor/mouth2d/index.js';
