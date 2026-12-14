/**
 * orientationCompanion.js - Bạn đồng hành định hướng không gian 3 vùng (Trái – Trước – Phải),
 * nhịp an tâm tâm lý (Clear-Path Reassurance) và chuẩn hóa phản hồi rung xúc giác cho người khiếm thị.
 */

import { getDetectionDistance, getDetectionSector } from '../environment/profiles.js';
import { HapticFeedback } from '../hapticFeedback.js';

export const HAPTIC_PATTERNS = {
  CONFIRM: [40],
  CAUTION_SIDE: [50, 60, 50],
  DANGER_STOP: [120, 60, 120, 60, 140],
  CLEAR_PATH: [30, 80, 30],
};

export const DEFAULT_CLEAR_PATH_FRAMES = 3;
export const DEFAULT_CLEAR_PATH_COOLDOWN_MS = 12000;
export const CLEAR_PATH_REASSURANCE_TEXT = 'Phía trước đã thông thoáng.';

const VIETNAMESE_SHORT_LABELS = {
  person: 'người',
  car: 'ô tô',
  motorcycle: 'xe máy',
  bicycle: 'xe đạp',
  bus: 'xe buýt',
  truck: 'xe tải',
  stairs: 'cầu thang',
  pole: 'cột',
  door: 'cửa',
  chair: 'ghế',
  couch: 'ghế sofa',
  bench: 'ghế dài',
  'dining table': 'bàn',
  table: 'bàn',
  bed: 'giường',
  dog: 'chó',
  cat: 'mèo',
  bottle: 'chai nước',
  cup: 'cốc',
  'cell phone': 'điện thoại',
  phone: 'điện thoại',
  backpack: 'balo',
  suitcase: 'vali',
  obstacle: 'vật cản',
  'traffic light': 'đèn giao thông',
  'stop sign': 'biển báo',
  'potted plant': 'chậu cây',
};

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function formatObjectName(det, maxWords = 0) {
  const rawLabel = String(det?.label || '').toLowerCase().trim();
  const rawName =
    (typeof det?.vietnameseName === 'string' && det.vietnameseName.trim()) ||
    (typeof det?.name === 'string' && det.name.trim()) ||
    VIETNAMESE_SHORT_LABELS[rawLabel] ||
    rawLabel ||
    'vật cản';

  const primary = rawName.split('/')[0].trim();
  const lowered = primary.charAt(0).toLowerCase() + primary.slice(1);
  if (maxWords > 0) {
    const words = lowered.split(/\s+/).filter(Boolean);
    if (words.length > maxWords) {
      return words.slice(0, maxWords).join(' ');
    }
  }
  return lowered;
}

function formatDistanceValue(distanceM) {
  const safeDist = Number.isFinite(distanceM) && distanceM >= 0 ? distanceM : 2;
  const rounded = Math.round(safeDist * 10) / 10;
  return String(rounded).replace('.', ',');
}

function pickNearest(currentBest, candidate) {
  if (!currentBest) return candidate;
  const bestDist = getDetectionDistance(currentBest);
  const candDist = getDetectionDistance(candidate);
  if (candDist < bestDist) return candidate;
  if (candDist === bestDist) {
    const bestDanger = String(currentBest.riskLevel || '').toUpperCase() === 'DANGER';
    const candDanger = String(candidate.riskLevel || '').toUpperCase() === 'DANGER';
    if (candDanger && !bestDanger) return candidate;
  }
  return currentBest;
}

export class OrientationCompanion {
  constructor(options = {}) {
    this.clearPathFrames =
      typeof options.clearPathFrames === 'number' && options.clearPathFrames > 0
        ? options.clearPathFrames
        : DEFAULT_CLEAR_PATH_FRAMES;
    this.clearPathCooldownMs =
      typeof options.clearPathCooldownMs === 'number' && options.clearPathCooldownMs >= 0
        ? options.clearPathCooldownMs
        : DEFAULT_CLEAR_PATH_COOLDOWN_MS;
    this.clearPathText =
      typeof options.clearPathText === 'string' && options.clearPathText.trim()
        ? options.clearPathText.trim()
        : CLEAR_PATH_REASSURANCE_TEXT;

    this.reset();
  }

  reset() {
    this._hadHazard = false;
    this._consecutiveSafeCount = 0;
    this._lastSafetyStatus = 'UNKNOWN';
    this._lastReassuranceAt = -Infinity;
  }

  /**
   * Tóm tắt 3 vùng Trái – Trước – Phải trong 1 câu ngắn gọn (< 20 từ) tối ưu cho người khiếm thị.
   * @param {Array} detections Danh sách vật thể nhận diện được
   * @returns {string}
   */
  buildThreeZoneSummary(detections) {
    const valid = Array.isArray(detections)
      ? detections.filter((det) => det && typeof det === 'object')
      : [];

    if (valid.length === 0) {
      return 'Cả ba hướng trước mặt đều thông thoáng.';
    }

    const nearestByZone = { LEFT: null, CENTER: null, RIGHT: null };
    for (const det of valid) {
      const sector = String(getDetectionSector(det) || '').toUpperCase();
      if (sector === 'LEFT' || sector === 'CENTER' || sector === 'RIGHT') {
        nearestByZone[sector] = pickNearest(nearestByZone[sector], det);
      }
    }

    const { CENTER: center, LEFT: left, RIGHT: right } = nearestByZone;
    if (!center && !left && !right) {
      return 'Cả ba hướng trước mặt đều thông thoáng.';
    }

    const fullParts = [
      center
        ? `Phía trước có ${formatObjectName(center)} cách ${formatDistanceValue(getDetectionDistance(center))} mét`
        : 'Phía trước trống',
      left
        ? `bên trái có ${formatObjectName(left)} cách ${formatDistanceValue(getDetectionDistance(left))} mét`
        : 'bên trái trống',
      right
        ? `bên phải có ${formatObjectName(right)} cách ${formatDistanceValue(getDetectionDistance(right))} mét`
        : 'bên phải trống',
    ];
    const fullSummary = `${fullParts.join('; ')}.`;
    if (countWords(fullSummary) < 20) {
      return fullSummary;
    }

    const compactParts = [
      center
        ? `Trước có ${formatObjectName(center)} ${formatDistanceValue(getDetectionDistance(center))}m`
        : 'Trước trống',
      left
        ? `trái có ${formatObjectName(left)} ${formatDistanceValue(getDetectionDistance(left))}m`
        : 'trái trống',
      right
        ? `phải có ${formatObjectName(right)} ${formatDistanceValue(getDetectionDistance(right))}m`
        : 'phải trống',
    ];
    const compactSummary = `${compactParts.join('; ')}.`;
    if (countWords(compactSummary) < 20) {
      return compactSummary;
    }

    const ultraCompactParts = [
      center
        ? `Trước có ${formatObjectName(center, 2)} ${formatDistanceValue(getDetectionDistance(center))}m`
        : 'Trước trống',
      left
        ? `trái có ${formatObjectName(left, 2)} ${formatDistanceValue(getDetectionDistance(left))}m`
        : 'trái trống',
      right
        ? `phải có ${formatObjectName(right, 2)} ${formatDistanceValue(getDetectionDistance(right))}m`
        : 'phải trống',
    ];
    return `${ultraCompactParts.join('; ')}.`;
  }

  /**
   * Đánh giá nhịp an tâm tâm lý khi đường chuyển từ DANGER/WARNING sang SAFE liên tiếp >= 3 lần.
   * @param {Object} params
   * @param {string} params.safetyStatus Trạng thái an toàn ('DANGER' | 'WARNING' | 'SAFE' | 'UNKNOWN')
   * @param {number} [params.now] Thời điểm hiện tại (ms)
   */
  evaluateClearPathReassurance({ safetyStatus, now = Date.now() } = {}) {
    const status = String(safetyStatus || 'UNKNOWN').toUpperCase();
    this._lastSafetyStatus = status;

    if (status === 'DANGER' || status === 'WARNING') {
      this._hadHazard = true;
      this._consecutiveSafeCount = 0;
      return {
        shouldAnnounce: false,
        text: null,
        hapticPattern: null,
        consecutiveSafeCount: 0,
        safetyStatus: status,
      };
    }

    if (status === 'SAFE' && this._hadHazard) {
      this._consecutiveSafeCount += 1;
      if (this._consecutiveSafeCount >= this.clearPathFrames) {
        const cooldownElapsed = now - this._lastReassuranceAt >= this.clearPathCooldownMs;
        if (cooldownElapsed) {
          this._lastReassuranceAt = now;
          this._hadHazard = false;
          const count = this._consecutiveSafeCount;
          this._consecutiveSafeCount = 0;
          return {
            shouldAnnounce: true,
            text: this.clearPathText,
            hapticPattern: [...HAPTIC_PATTERNS.CLEAR_PATH],
            consecutiveSafeCount: count,
            safetyStatus: status,
          };
        }
      }
      return {
        shouldAnnounce: false,
        text: null,
        hapticPattern: null,
        consecutiveSafeCount: this._consecutiveSafeCount,
        safetyStatus: status,
      };
    }

    this._consecutiveSafeCount = 0;
    return {
      shouldAnnounce: false,
      text: null,
      hapticPattern: null,
      consecutiveSafeCount: 0,
      safetyStatus: status,
    };
  }

  /**
   * Kích hoạt mẫu rung chuẩn hóa an toàn (không crash nếu thiết bị không hỗ trợ hoặc trình duyệt chặn).
   * @param {string|number[]} patternName Tên khóa trong HAPTIC_PATTERNS hoặc mảng nhịp rung
   * @returns {boolean}
   */
  triggerStandardHaptic(patternName) {
    const pattern = Array.isArray(patternName)
      ? patternName
      : HAPTIC_PATTERNS[patternName] ||
        (typeof patternName === 'string' ? HAPTIC_PATTERNS[patternName.toUpperCase()] : null);

    if (!pattern) return false;
    if (!HapticFeedback.isSupported() || typeof navigator.vibrate !== 'function') {
      return false;
    }

    try {
      navigator.vibrate(pattern);
      return true;
    } catch {
      return false;
    }
  }
}
