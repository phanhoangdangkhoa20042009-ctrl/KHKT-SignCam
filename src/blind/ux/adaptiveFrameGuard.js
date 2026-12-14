/**
 * adaptiveFrameGuard.js - Bảo vệ hiệu năng khung hình thích ứng (Stillness Throttling)
 * và gợi ý bật chế độ Ban đêm hồng ngoại khi thiếu sáng cho chế độ Khiếm thị.
 */

import { getDetectionDistance } from '../environment/profiles.js';

export const DEFAULT_STILLNESS_FRAMES = 5;
export const DEFAULT_BOX_DELTA_THRESHOLD = 0.03;
export const DEFAULT_NEAR_OBSTACLE_M = 1.5;
export const DEFAULT_MAX_INTERVAL_MS = 420;
export const DEFAULT_POWER_SAVE_MULTIPLIER = 2.4;
export const DEFAULT_LOW_LIGHT_THRESHOLD = 42;
export const DEFAULT_LOW_LIGHT_FRAMES = 4;
export const DEFAULT_LOW_LIGHT_COOLDOWN_MS = 20000;
export const NIGHT_VISION_HINT_TEXT =
  'Trời hơi tối, bạn có thể bật chế độ Ban đêm hồng ngoại.';

function extractBoxSignature(det) {
  const label = String(det?.label || '').toLowerCase().trim();
  let cx = 0.5;
  let cy = 0.5;
  let w = 0;
  let h = 0;

  const box = det?.box;
  if (Array.isArray(box) && box.length >= 4) {
    const [bx, by, bw, bh] = box;
    w = Number.isFinite(bw) ? bw : 0;
    h = Number.isFinite(bh) ? bh : 0;
    cx = (Number.isFinite(bx) ? bx : 0.5) + w / 2;
    cy = (Number.isFinite(by) ? by : 0.5) + h / 2;
  } else if (box && typeof box === 'object') {
    w = Number.isFinite(box.w) ? box.w : (Number.isFinite(box.width) ? box.width : 0);
    h = Number.isFinite(box.h) ? box.h : (Number.isFinite(box.height) ? box.height : 0);

    if (Number.isFinite(box.centerX)) {
      cx = box.centerX;
    } else if (Number.isFinite(box.x)) {
      cx = box.x + w / 2;
    } else if (Number.isFinite(box.xmin) && Number.isFinite(box.xmax)) {
      cx = (box.xmin + box.xmax) / 2;
      w = Math.abs(box.xmax - box.xmin);
    }

    if (Number.isFinite(box.centerY)) {
      cy = box.centerY;
    } else if (Number.isFinite(box.y)) {
      cy = box.y + h / 2;
    } else if (Number.isFinite(box.ymin) && Number.isFinite(box.ymax)) {
      cy = (box.ymin + box.ymax) / 2;
      h = Math.abs(box.ymax - box.ymin);
    }
  } else {
    if (Number.isFinite(det?.centerX)) cx = det.centerX;
    if (Number.isFinite(det?.centerY)) cy = det.centerY;
  }

  return { label, cx, cy, w, h };
}

function compareSignatures(prev, curr) {
  if (prev === null) return 0;
  if (prev.length !== curr.length) return 1;
  if (curr.length === 0) return 0;

  const sortFn = (a, b) =>
    a.label.localeCompare(b.label) || a.cx - b.cx || a.cy - b.cy;
  const sortedPrev = [...prev].sort(sortFn);
  const sortedCurr = [...curr].sort(sortFn);

  let maxDelta = 0;
  for (let i = 0; i < sortedCurr.length; i++) {
    const a = sortedPrev[i];
    const b = sortedCurr[i];
    if (a.label !== b.label) return 1;
    const delta = Math.max(
      Math.abs(a.cx - b.cx),
      Math.abs(a.cy - b.cy),
      Math.abs(a.w - b.w),
      Math.abs(a.h - b.h)
    );
    if (delta > maxDelta) maxDelta = delta;
  }
  return maxDelta;
}

export class AdaptiveFrameGuard {
  constructor(options = {}) {
    this.stillnessFrames =
      typeof options.stillnessFrames === 'number' && options.stillnessFrames > 0
        ? options.stillnessFrames
        : DEFAULT_STILLNESS_FRAMES;
    this.boxDeltaThreshold =
      typeof options.boxDeltaThreshold === 'number' && options.boxDeltaThreshold > 0
        ? options.boxDeltaThreshold
        : DEFAULT_BOX_DELTA_THRESHOLD;
    this.nearObstacleDistanceM =
      typeof options.nearObstacleDistanceM === 'number' && options.nearObstacleDistanceM > 0
        ? options.nearObstacleDistanceM
        : DEFAULT_NEAR_OBSTACLE_M;
    this.maxIntervalMs =
      typeof options.maxIntervalMs === 'number' && options.maxIntervalMs > 0
        ? options.maxIntervalMs
        : DEFAULT_MAX_INTERVAL_MS;
    this.powerSaveMultiplier =
      typeof options.powerSaveMultiplier === 'number' && options.powerSaveMultiplier >= 1
        ? options.powerSaveMultiplier
        : DEFAULT_POWER_SAVE_MULTIPLIER;
    this.lowLightThreshold =
      typeof options.lowLightThreshold === 'number'
        ? options.lowLightThreshold
        : DEFAULT_LOW_LIGHT_THRESHOLD;
    this.lowLightFrames =
      typeof options.lowLightFrames === 'number' && options.lowLightFrames > 0
        ? options.lowLightFrames
        : DEFAULT_LOW_LIGHT_FRAMES;
    this.lowLightCooldownMs =
      typeof options.lowLightCooldownMs === 'number' && options.lowLightCooldownMs >= 0
        ? options.lowLightCooldownMs
        : DEFAULT_LOW_LIGHT_COOLDOWN_MS;
    this.nightVisionHintText =
      typeof options.nightVisionHintText === 'string' && options.nightVisionHintText.trim()
        ? options.nightVisionHintText.trim()
        : NIGHT_VISION_HINT_TEXT;

    this.reset();
  }

  reset() {
    this._stableFrameCount = 0;
    this._isPowerSaving = false;
    this._prevSignatures = null;
    this._lowLightCount = 0;
    this._lastLowLightHintAt = -Infinity;
  }

  /**
   * Đánh giá một khung hình để quyết định chu kỳ nhận diện thích ứng và gợi ý ban đêm.
   * @param {Object} params
   * @param {Array} [params.detections] Danh sách vật thể nhận diện được
   * @param {number|null} [params.avgBrightness] Độ sáng trung bình khung hình (0..255)
   * @param {number} [params.now] Thời điểm hiện tại (ms)
   * @param {number} [params.baseIntervalMs] Chu kỳ gốc theo hồ sơ môi trường (ms)
   * @param {number|null} [params.sceneDelta] Độ biến thiên cảnh tùy chọn (0..1)
   */
  evaluateFrame({
    detections = [],
    avgBrightness = null,
    now = Date.now(),
    baseIntervalMs = 120,
    sceneDelta = null,
  } = {}) {
    const safeBase =
      typeof baseIntervalMs === 'number' && Number.isFinite(baseIntervalMs) && baseIntervalMs > 0
        ? baseIntervalMs
        : 120;
    const validDetections = Array.isArray(detections)
      ? detections.filter((det) => det && typeof det === 'object')
      : [];

    const hasNearObstacle = validDetections.some((det) => {
      const hasExplicitDistance =
        det.distanceMeters !== undefined ||
        det.distanceM !== undefined ||
        det.distance !== undefined;
      const dist = hasExplicitDistance ? getDetectionDistance(det) : Infinity;
      const risk = String(det.riskLevel || '').toUpperCase();
      return dist <= this.nearObstacleDistanceM || risk === 'DANGER';
    });

    const currSignatures = validDetections.map(extractBoxSignature);
    const boxDelta = compareSignatures(this._prevSignatures, currSignatures);
    this._prevSignatures = currSignatures;

    const explicitDelta =
      typeof sceneDelta === 'number' && Number.isFinite(sceneDelta) && sceneDelta >= 0
        ? sceneDelta
        : null;
    const effectiveDelta =
      explicitDelta !== null ? Math.max(explicitDelta, boxDelta) : boxDelta;

    let wakeReason = null;
    if (hasNearObstacle) {
      this._stableFrameCount = 0;
      this._isPowerSaving = false;
      wakeReason = 'near_obstacle';
    } else if (effectiveDelta >= this.boxDeltaThreshold) {
      this._stableFrameCount = 0;
      this._isPowerSaving = false;
      wakeReason = 'scene_change';
    } else {
      this._stableFrameCount += 1;
      this._isPowerSaving = this._stableFrameCount >= this.stillnessFrames;
    }

    const recommendedIntervalMs = this._isPowerSaving
      ? Math.max(safeBase, Math.min(this.maxIntervalMs, Math.round(safeBase * this.powerSaveMultiplier)))
      : safeBase;

    let suggestNightVision = false;
    let nightVisionHint = null;
    if (typeof avgBrightness === 'number' && Number.isFinite(avgBrightness)) {
      if (avgBrightness < this.lowLightThreshold) {
        this._lowLightCount += 1;
        if (
          this._lowLightCount >= this.lowLightFrames &&
          now - this._lastLowLightHintAt >= this.lowLightCooldownMs
        ) {
          suggestNightVision = true;
          nightVisionHint = this.nightVisionHintText;
          this._lastLowLightHintAt = now;
        }
      } else {
        this._lowLightCount = 0;
      }
    }

    return {
      recommendedIntervalMs,
      baseIntervalMs: safeBase,
      isPowerSaving: this._isPowerSaving,
      stableFrameCount: this._stableFrameCount,
      sceneDelta: effectiveDelta,
      hasNearObstacle,
      wakeReason,
      suggestNightVision,
      nightVisionHint,
      lowLightFrameCount: this._lowLightCount,
    };
  }
}
