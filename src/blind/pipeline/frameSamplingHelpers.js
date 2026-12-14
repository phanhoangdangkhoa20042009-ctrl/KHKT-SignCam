/**
 * Chức năng duy nhất: Cung cấp hàm lấy mẫu độ sáng khung hình, ước lượng khoảng cách Pinhole, chuẩn hóa trạng thái an toàn, dựng snapshot Focus Mode/lịch trình môi trường và danh mục 20 vật thể mô phỏng cho mô-đun khiếm thị.
 * Đầu vào: Nguồn ảnh/video (HTMLVideoElement/Canvas), danh sách detections thô, chiều cao khung hình, bộ hiệu chuẩn khoảng cách, chuỗi trạng thái an toàn và thực thể `assistant`.
 * Đầu ra: Giá trị độ sáng trung bình (0–255 hoặc null), danh sách detections đã gắn `distanceMeters`, snapshot trạng thái/lịch trình, bản sao danh mục 20 đồ vật mô phỏng và trạng thái chuẩn hóa (`DANGER`/`WARNING`/`SAFE`/`UNKNOWN`).
 * Phụ thuộc: `../distanceEstimator.js`, `../environmentProfiles.js`.
 */

import { estimateForDetection } from '../distanceEstimator.js';
import { FOCUS_MODES, getInferenceSchedule } from '../environmentProfiles.js';

export const DEFAULT_SIMULATED_DETECTIONS = Object.freeze([
  { label: 'bottle', vietnameseName: 'Chai nước', icon: '🍾', categoryType: 'item', score: 96, box: { x: 0.62, y: 0.52, w: 0.14, h: 0.32, centerX: 0.69, centerY: 0.68 } },
  { label: 'cup', vietnameseName: 'Cốc nước / Ly', icon: '🥛', categoryType: 'item', score: 94, box: { x: 0.52, y: 0.58, w: 0.12, h: 0.22, centerX: 0.58, centerY: 0.69 } },
  { label: 'phone', vietnameseName: 'Điện thoại di động', icon: '📱', categoryType: 'item', score: 95, box: { x: 0.44, y: 0.65, w: 0.10, h: 0.18, centerX: 0.49, centerY: 0.74 } },
  { label: 'chair', vietnameseName: 'Ghế ngồi', icon: '🪑', categoryType: 'obstacle', score: 90, box: { x: 0.14, y: 0.40, w: 0.24, h: 0.44, centerX: 0.26, centerY: 0.62 } },
  { label: 'table', vietnameseName: 'Bàn làm việc', icon: '🪵', categoryType: 'obstacle', score: 91, box: { x: 0.30, y: 0.54, w: 0.48, h: 0.36, centerX: 0.54, centerY: 0.72 } },
  { label: 'person', vietnameseName: 'Người đi bộ', icon: '🚶', categoryType: 'human', score: 93, box: { x: 0.38, y: 0.18, w: 0.18, h: 0.62, centerX: 0.47, centerY: 0.49 } },
  { label: 'keys', vietnameseName: 'Chùm chìa khóa', icon: '🔑', categoryType: 'item', score: 89, box: { x: 0.68, y: 0.70, w: 0.09, h: 0.12, centerX: 0.725, centerY: 0.76 } },
  { label: 'wallet', vietnameseName: 'Ví tiền / Bóp', icon: '👛', categoryType: 'item', score: 92, box: { x: 0.32, y: 0.66, w: 0.11, h: 0.15, centerX: 0.375, centerY: 0.735 } },
  { label: 'backpack', vietnameseName: 'Balo / Cặp sách', icon: '🎒', categoryType: 'item', score: 94, box: { x: 0.72, y: 0.45, w: 0.20, h: 0.35, centerX: 0.82, centerY: 0.625 } },
  { label: 'cane', vietnameseName: 'Gậy dẫn đường', icon: '🦯', categoryType: 'item', score: 91, box: { x: 0.22, y: 0.50, w: 0.08, h: 0.45, centerX: 0.26, centerY: 0.725 } },
  { label: 'glasses', vietnameseName: 'Kính mắt / Kiếng', icon: '👓', categoryType: 'item', score: 90, box: { x: 0.48, y: 0.60, w: 0.12, h: 0.08, centerX: 0.54, centerY: 0.64 } },
  { label: 'laptop', vietnameseName: 'Máy tính xách tay', icon: '💻', categoryType: 'item', score: 95, box: { x: 0.36, y: 0.48, w: 0.28, h: 0.24, centerX: 0.50, centerY: 0.60 } },
  { label: 'spoon', vietnameseName: 'Thìa ăn / Muỗng', icon: '🥄', categoryType: 'item', score: 88, box: { x: 0.58, y: 0.68, w: 0.06, h: 0.16, centerX: 0.61, centerY: 0.76 } },
  { label: 'bowl', vietnameseName: 'Bát ăn / Chén', icon: '🥣', categoryType: 'item', score: 92, box: { x: 0.42, y: 0.58, w: 0.14, h: 0.16, centerX: 0.49, centerY: 0.66 } },
  { label: 'plate', vietnameseName: 'Đĩa ăn / Dĩa', icon: '🍽️', categoryType: 'item', score: 90, box: { x: 0.56, y: 0.62, w: 0.18, h: 0.14, centerX: 0.65, centerY: 0.69 } },
  { label: 'door', vietnameseName: 'Cửa ra vào', icon: '🚪', categoryType: 'feature', score: 96, box: { x: 0.78, y: 0.15, w: 0.20, h: 0.75, centerX: 0.88, centerY: 0.525 } },
  { label: 'stairs', vietnameseName: 'Bậc cầu thang', icon: '🪜', categoryType: 'obstacle', score: 89, box: { x: 0.20, y: 0.65, w: 0.60, h: 0.30, centerX: 0.50, centerY: 0.80 } },
  { label: 'watch', vietnameseName: 'Đồng hồ đeo tay', icon: '⌚', categoryType: 'item', score: 91, box: { x: 0.46, y: 0.72, w: 0.08, h: 0.12, centerX: 0.50, centerY: 0.78 } },
  { label: 'remote', vietnameseName: 'Điều khiển Remote', icon: '📺', categoryType: 'item', score: 93, box: { x: 0.64, y: 0.62, w: 0.08, h: 0.18, centerX: 0.68, centerY: 0.71 } },
  { label: 'medicine', vietnameseName: 'Hộp thuốc uống', icon: '💊', categoryType: 'item', score: 92, box: { x: 0.38, y: 0.68, w: 0.10, h: 0.12, centerX: 0.43, centerY: 0.74 } }
]);

export function createSimulatedDetections() {
  return DEFAULT_SIMULATED_DETECTIONS.map((item) => ({
    ...item,
    box: { ...item.box }
  }));
}

export function normalizeSafetyStatusForCompanion(status) {
  const upper = String(status || 'UNKNOWN').toUpperCase();
  if (upper === 'DANGER') return 'DANGER';
  if (upper === 'WARNING' || upper === 'CAUTION') return 'WARNING';
  if (upper === 'SAFE' || upper === 'CLEAR') return 'SAFE';
  return 'UNKNOWN';
}

export function sampleFrameBrightness(source, state) {
  if (!source || typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  try {
    if (!state._brightnessCanvas) {
      state._brightnessCanvas = document.createElement('canvas');
      state._brightnessCanvas.width = 16;
      state._brightnessCanvas.height = 12;
      state._brightnessCtx = state._brightnessCanvas.getContext('2d', { willReadFrequently: true });
    }
    if (!state._brightnessCtx) return null;
    state._brightnessCtx.drawImage(source, 0, 0, 16, 12);
    const data = state._brightnessCtx.getImageData(0, 0, 16, 12).data;
    if (!data || data.length === 0) return null;
    let totalLum = 0;
    const pixels = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      totalLum += (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    }
    return totalLum / pixels;
  } catch {
    return null;
  }
}

export function enrichDetectionsWithDistance(detections, frameHeight = 480, calibration = { focalPx: 520 }) {
  if (!Array.isArray(detections) || detections.length === 0) return [];
  const calib = calibration || { focalPx: 520 };
  return detections.map((det) => {
    if (!det || typeof det !== 'object') return det;
    if (typeof det.distanceMeters === 'number' || typeof det.distanceM === 'number') {
      return det;
    }
    if (!det.box || typeof det.box.h !== 'number') {
      return det;
    }
    const est = estimateForDetection(det, frameHeight, calib);
    const distanceMeters = est && est.distanceM !== null && est.distanceM !== undefined
      ? Math.max(0.4, Math.min(8.0, Number(est.distanceM.toFixed(2))))
      : undefined;
    return distanceMeters !== undefined ? { ...det, distanceMeters } : det;
  });
}

export function resetSimulatedMotionState(assistant) {
  assistant.radarObstacles = [];
  assistant.nearestDistance = null;
  assistant.safetyStatus = 'UNKNOWN';
}

export function buildFocusStateSnapshot(assistant) {
  const active = assistant.detectorScheduler.getActiveModules();
  return {
    mode: active.focusMode,
    focusMode: active.focusMode,
    isObjectFinding: active.focusMode === FOCUS_MODES.OBJECT_FINDING,
    targetQuery: active.targetQuery,
    geminiLiveActive: active.geminiLiveActive,
    profileId: active.profileId,
    profileLabelVi: active.profileLabelVi,
    visionIntervalMs: active.visionIntervalMs,
    recommendedIntervalMs: assistant.recommendedIntervalMs,
    isPowerSaving: Boolean(assistant.isPowerSaving),
    emergencyDistanceM: active.emergencyDistanceM,
    modules: active.modules,
    enabled: active.enabled,
    disabled: active.disabled
  };
}

export function buildEnvironmentScheduleSnapshot(assistant) {
  const base = getInferenceSchedule(assistant.environmentProfile);
  const active = assistant.detectorScheduler.getActiveModules();
  return {
    ...base,
    visionIntervalMs: active.visionIntervalMs,
    enableCrosswalk: active.modules.crosswalk,
    enableSignage: active.modules.signage,
    enableCurrency: active.modules.currency,
    enableObjectFinder: active.modules.objectFinder,
    detectors: { ...active.modules }
  };
}
