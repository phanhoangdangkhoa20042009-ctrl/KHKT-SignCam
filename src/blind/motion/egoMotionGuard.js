/**
 * Ego-Motion Guard — Phân biệt Chuyển động Người dùng (Ego-Motion) vs Vật thể Lao tới Thật (True Looming)
 *
 * Mục tiêu:
 * - Triệt tiêu hoàn toàn báo động giả "lao tới" khi người khiếm thị tự bước đi về phía vật tĩnh
 *   (ghế, bàn, cửa...) hoặc quay đầu / lia camera nhanh.
 * - Chỉ xác nhận `OBJECT_LOOMING` khi vật thể có tốc độ giãn nở vượt trội so với tốc độ giãn nở nền
 *   (egoExpansionRate), được xác nhận liên tiếp nhiều frame và không nằm trong thời gian cooldown.
 */

export const MotionClassification = Object.freeze({
  STATIC: 'STATIC',
  USER_APPROACHING: 'USER_APPROACHING',
  OBJECT_LOOMING: 'OBJECT_LOOMING',
  RECEDING: 'RECEDING'
});

export const DEFAULT_EGO_MOTION_OPTIONS = Object.freeze({
  minTrueLoomingRate: 0.08,
  singleTrackLoomingRate: 0.14,
  minApproachingRate: 0.03,
  recedingRateThreshold: -0.03,
  minConfirmFrames: 3,
  alertCooldownMs: 4500,
  corridorMinX: 0.25,
  corridorMaxX: 0.75,
  panMinTracks: 2,
  panTrackMinDx: 0.01,
  panDxThreshold: 0.035,
  panVelocityThreshold: 0.35,
  panCoherenceRatio: 0.75,
  panMaxDtMs: 1000,
  staleTrackMs: 5000
});

/**
 * Tính trung vị (median) của một mảng số hữu hạn.
 * @param {number[]} values
 * @returns {number}
 */
function computeMedian(values) {
  if (!values || values.length === 0) {
    return 0;
  }
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Làm tròn 4 chữ số thập phân an toàn.
 * @param {number} value
 * @returns {number}
 */
function round4(value) {
  return Number.isFinite(value) ? parseFloat(value.toFixed(4)) : 0;
}

/**
 * Trích xuất tâm chuẩn hóa { cx, cy } từ bounding box.
 * Hỗ trợ cả `{ x, y, w, h }` lẫn `{ centerX, centerY }`.
 * @param {Object|null|undefined} box
 * @returns {{ cx: number, cy: number } | null}
 */
function extractBoxCenter(box) {
  if (!box || typeof box !== 'object') {
    return null;
  }

  let cx = null;
  if (typeof box.centerX === 'number' && Number.isFinite(box.centerX)) {
    cx = box.centerX;
  } else if (
    typeof box.x === 'number' &&
    Number.isFinite(box.x) &&
    typeof box.w === 'number' &&
    Number.isFinite(box.w)
  ) {
    cx = box.x + box.w / 2;
  } else if (typeof box.x === 'number' && Number.isFinite(box.x)) {
    cx = box.x;
  }

  if (cx === null) {
    return null;
  }

  let cy = 0.5;
  if (typeof box.centerY === 'number' && Number.isFinite(box.centerY)) {
    cy = box.centerY;
  } else if (
    typeof box.y === 'number' &&
    Number.isFinite(box.y) &&
    typeof box.h === 'number' &&
    Number.isFinite(box.h)
  ) {
    cy = box.y + box.h / 2;
  } else if (typeof box.y === 'number' && Number.isFinite(box.y)) {
    cy = box.y;
  }

  return { cx, cy };
}

export class EgoMotionGuard {
  /**
   * @param {Partial<typeof DEFAULT_EGO_MOTION_OPTIONS>} [options]
   */
  constructor(options = {}) {
    const cfg = { ...DEFAULT_EGO_MOTION_OPTIONS, ...options };
    this.minTrueLoomingRate = cfg.minTrueLoomingRate;
    this.singleTrackLoomingRate = cfg.singleTrackLoomingRate;
    this.minApproachingRate = cfg.minApproachingRate;
    this.recedingRateThreshold = cfg.recedingRateThreshold;
    this.minConfirmFrames = Math.max(1, Math.floor(cfg.minConfirmFrames));
    this.alertCooldownMs = Math.max(0, cfg.alertCooldownMs);
    this.corridorMinX = cfg.corridorMinX;
    this.corridorMaxX = cfg.corridorMaxX;
    this.panMinTracks = Math.max(2, Math.floor(cfg.panMinTracks));
    this.panTrackMinDx = cfg.panTrackMinDx;
    this.panDxThreshold = cfg.panDxThreshold;
    this.panVelocityThreshold = cfg.panVelocityThreshold;
    this.panCoherenceRatio = cfg.panCoherenceRatio;
    this.panMaxDtMs = cfg.panMaxDtMs;
    this.staleTrackMs = Math.max(cfg.staleTrackMs, this.alertCooldownMs);

    /**
     * Map<string|number, {
     *   lastCenterX: number|null,
     *   lastCenterY: number|null,
     *   lastSeenAt: number,
     *   confirmedFrames: number,
     *   lastAlertAt: number|null
     * }>
     */
    this.trackStates = new Map();
  }

  /**
   * Xóa toàn bộ trạng thái lịch sử track.
   */
  clear() {
    this.trackStates.clear();
  }

  /**
   * Alias tương thích cho clear().
   */
  reset() {
    this.clear();
  }

  /**
   * Lấy bản sao trạng thái nội bộ của một track (dùng cho debug/kiểm thử).
   * @param {string|number} trackId
   */
  getTrackState(trackId) {
    const state = this.trackStates.get(trackId);
    return state ? { ...state } : null;
  }

  /**
   * Phân tích toàn bộ các track trong cùng 1 frame để tách ego-motion khỏi vật thể lao tới thật.
   *
   * @param {Array<{
   *   trackId: string|number,
   *   label?: string|null,
   *   box?: { x?: number, y?: number, w?: number, h?: number, centerX?: number, centerY?: number }|null,
   *   area?: number,
   *   expansionRate?: number,
   *   ttcSeconds?: number|null,
   *   distanceMeters?: number|null
   * }>} trackSnapshots
   * @param {number} [now=Date.now()]
   * @returns {{
   *   egoExpansionRate: number,
   *   isCameraPanning: boolean,
   *   results: Array<{
   *     trackId: string|number,
   *     label: string|null,
   *     motionType: string,
   *     shouldAlertLooming: boolean,
   *     expansionRate: number,
   *     relativeExpansionRate: number,
   *     confirmedFrames: number,
   *     ttcSeconds: number|null,
   *     distanceMeters: number|null,
   *     area: number,
   *     box: Object|null
   *   }>,
   *   resultsById: Map<string|number, Object>,
   *   loomingAlerts: Array<Object>
   * }}
   */
  analyzeFrame(trackSnapshots, now = Date.now()) {
    const validSnapshots = Array.isArray(trackSnapshots)
      ? trackSnapshots.filter(
          (item) => item && item.trackId !== undefined && item.trackId !== null
        )
      : [];

    const timestamp = typeof now === 'number' && Number.isFinite(now) ? now : Date.now();
    const presentIds = new Set();

    // Bước 1: Chuẩn hóa dữ liệu frame hiện tại + thu thập dx đồng hướng để phát hiện quay đầu (pan)
    const prepared = [];
    const horizontalShifts = [];
    const expandingRates = [];

    for (const snap of validSnapshots) {
      const trackId = snap.trackId;
      presentIds.add(trackId);

      const expansionRate =
        typeof snap.expansionRate === 'number' && Number.isFinite(snap.expansionRate)
          ? snap.expansionRate
          : 0;
      const center = extractBoxCenter(snap.box);
      const prev = this.trackStates.get(trackId);

      if (prev && center && prev.lastCenterX !== null) {
        const dtMs = timestamp - prev.lastSeenAt;
        if (dtMs >= 0 && dtMs <= this.panMaxDtMs) {
          const dx = center.cx - prev.lastCenterX;
          const vx = dtMs > 0 ? dx / (dtMs / 1000) : 0;
          horizontalShifts.push({ dx, vx });
        }
      }

      if (expansionRate > this.minApproachingRate) {
        expandingRates.push(expansionRate);
      }

      prepared.push({
        snap,
        trackId,
        expansionRate,
        center
      });
    }

    // Bước 2: Phát hiện người dùng đang quay đầu / lia camera (panning)
    const isCameraPanning = this._detectCameraPanning(horizontalShifts);

    // Bước 3: Ước lượng egoExpansionRate từ median khi có >= 2 vật thể cùng giãn nở trong frame
    const egoExpansionRate =
      expandingRates.length >= 2 ? Math.max(0, computeMedian(expandingRates)) : 0;

    // Bước 4: Phân loại từng vật thể + xác nhận đa frame + chống spam theo cooldown
    const results = [];
    const resultsById = new Map();
    const loomingAlerts = [];
    const trackCount = prepared.length;

    for (const entry of prepared) {
      const { snap, trackId, expansionRate, center } = entry;
      let state = this.trackStates.get(trackId);
      if (!state) {
        state = {
          lastCenterX: null,
          lastCenterY: null,
          lastSeenAt: timestamp,
          confirmedFrames: 0,
          lastAlertAt: null
        };
        this.trackStates.set(trackId, state);
      }

      const relativeExpansionRate = Math.max(0, expansionRate - egoExpansionRate);
      let motionType = MotionClassification.STATIC;
      let shouldAlertLooming = false;

      if (isCameraPanning) {
        // Khi lia camera nhanh: hạ xuống STATIC, reset chuỗi xác nhận để chặn hoàn toàn báo động giả
        motionType = MotionClassification.STATIC;
        state.confirmedFrames = 0;
        shouldAlertLooming = false;
      } else if (expansionRate <= this.recedingRateThreshold) {
        motionType = MotionClassification.RECEDING;
        state.confirmedFrames = 0;
        shouldAlertLooming = false;
      } else {
        const isInFrontCorridor =
          center !== null &&
          center.cx >= this.corridorMinX &&
          center.cx <= this.corridorMaxX;

        const isLoomingCandidate =
          trackCount >= 2
            ? relativeExpansionRate >= this.minTrueLoomingRate
            : expansionRate >= this.singleTrackLoomingRate && isInFrontCorridor;

        if (isLoomingCandidate) {
          state.confirmedFrames += 1;
          if (state.confirmedFrames >= this.minConfirmFrames) {
            motionType = MotionClassification.OBJECT_LOOMING;
            const inCooldown =
              state.lastAlertAt !== null &&
              timestamp - state.lastAlertAt < this.alertCooldownMs;

            if (!inCooldown) {
              shouldAlertLooming = true;
              state.lastAlertAt = timestamp;
            }
          } else {
            // Đang trong 1-2 frame đầu (chưa đủ minConfirmFrames để loại nhiễu box giật)
            motionType =
              expansionRate > this.minApproachingRate
                ? MotionClassification.USER_APPROACHING
                : MotionClassification.STATIC;
            shouldAlertLooming = false;
          }
        } else {
          state.confirmedFrames = 0;
          motionType =
            expansionRate > this.minApproachingRate
              ? MotionClassification.USER_APPROACHING
              : MotionClassification.STATIC;
          shouldAlertLooming = false;
        }
      }

      // Cập nhật vị trí & thời gian quan sát gần nhất của track
      state.lastCenterX = center ? center.cx : state.lastCenterX;
      state.lastCenterY = center ? center.cy : state.lastCenterY;
      state.lastSeenAt = timestamp;

      const resultItem = {
        trackId,
        label: snap.label ?? null,
        motionType,
        shouldAlertLooming,
        expansionRate: round4(expansionRate),
        relativeExpansionRate: round4(relativeExpansionRate),
        confirmedFrames: state.confirmedFrames,
        ttcSeconds: snap.ttcSeconds ?? null,
        distanceMeters: snap.distanceMeters ?? null,
        area: typeof snap.area === 'number' && Number.isFinite(snap.area) ? snap.area : 0,
        box: snap.box ?? null
      };

      results.push(resultItem);
      resultsById.set(trackId, resultItem);
      if (shouldAlertLooming) {
        loomingAlerts.push(resultItem);
      }
    }

    // Bước 5: Reset confirmedFrames cho track vắng mặt ở frame này và dọn track quá cũ
    for (const [trackId, state] of this.trackStates.entries()) {
      if (!presentIds.has(trackId)) {
        state.confirmedFrames = 0;
        if (timestamp - state.lastSeenAt > this.staleTrackMs) {
          this.trackStates.delete(trackId);
        }
      }
    }

    return {
      egoExpansionRate: round4(egoExpansionRate),
      isCameraPanning,
      results,
      resultsById,
      loomingAlerts
    };
  }

  /**
   * Kiểm tra xem các vật thể trong frame có trượt ngang đồng hướng (dấu hiệu quay đầu / lia camera) hay không.
   * @param {Array<{ dx: number, vx: number }>} horizontalShifts
   * @returns {boolean}
   */
  _detectCameraPanning(horizontalShifts) {
    if (horizontalShifts.length < this.panMinTracks) {
      return false;
    }

    let posCount = 0;
    let negCount = 0;
    const absDxList = [];
    const absVxList = [];

    for (const item of horizontalShifts) {
      if (item.dx > this.panTrackMinDx) {
        posCount += 1;
      } else if (item.dx < -this.panTrackMinDx) {
        negCount += 1;
      }
      absDxList.push(Math.abs(item.dx));
      absVxList.push(Math.abs(item.vx));
    }

    const dominantCount = Math.max(posCount, negCount);
    const coherence = dominantCount / horizontalShifts.length;
    if (coherence < this.panCoherenceRatio) {
      return false;
    }

    const medianAbsDx = computeMedian(absDxList);
    const medianAbsVx = computeMedian(absVxList);

    return (
      medianAbsDx >= this.panDxThreshold ||
      medianAbsVx >= this.panVelocityThreshold
    );
  }
}
