/**
 * Shared math helpers & scoring constants for GestureEvaluator submodules.
 * Zero-dependency leaf module (no imports from sibling evaluator modules or facade).
 */

export const DEFAULT_DT_MS = 1000 / 30; // Deterministic 33.333ms fallback for unit tests
export const MAX_HISTORY_FRAMES = 60;
export const DTW_RESAMPLE_LEN = 20;
export const DTW_BAND_WIDTH = 4;

export const WEIGHT_FINGER = 0.40;
export const WEIGHT_WRIST = 0.20;
export const WEIGHT_MOTION = 0.30;
export const WEIGHT_STABILITY = 0.10;

export const DEG_TO_RAD = Math.PI / 180;
export const WRIST_DEADZONE_RAD = 15 * DEG_TO_RAD;
export const WRIST_SIGMA_RAD = 32 * DEG_TO_RAD;

export function clamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function gaussianScore(error, deadZone, sigma) {
  const excess = Math.max(0, error - deadZone);
  if (excess <= 0) return 100;
  return 100 * Math.exp(-((excess / sigma) ** 2));
}
