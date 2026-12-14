/**
 * VisualBreathingPacer — Bộ Dẫn Nhịp Thở & Thời Lượng Phát Âm Trực Quan
 * dành riêng cho người Điếc / Khiếm Thính.
 *
 * Nguyên tắc thiết kế:
 * 1. Hoàn toàn trực quan + xúc giác (visualScale 0.65..1.0 + hapticMs 25ms/55ms) — không cần nghe tiếng đếm.
 * 2. Chu kỳ 4 pha chuẩn sư phạm luyện hơi: Hít vào -> Giữ nhẹ -> Đẩy hơi & Phát âm -> Thả lỏng.
 * 3. Nhẹ CPU (tick 100ms, tính toán thuần hàm qua getSnapshotAt(elapsedMs)), dọn timer 100% khi stop().
 */

export const PACER_PHASES = Object.freeze({
  INHALE: Object.freeze({
    id: 'inhale',
    labelVi: 'Hít vào nhẹ bằng mũi',
    cueVi: 'Bụng phình nhẹ, thả lỏng vai',
    durationMs: 3000,
    scaleFrom: 0.65,
    scaleTo: 1.0
  }),
  HOLD: Object.freeze({
    id: 'hold',
    labelVi: 'Giữ nhẹ 1 nhịp',
    cueVi: 'Giữ cổ họng mềm, chuẩn bị khẩu hình',
    durationMs: 1000,
    scaleFrom: 1.0,
    scaleTo: 1.0
  }),
  EXHALE_SPEAK: Object.freeze({
    id: 'exhale_speak',
    labelVi: 'Đẩy hơi & Phát âm',
    cueVi: 'Đẩy hơi êm đều, cảm nhận rung cổ họng',
    durationMs: 3000,
    scaleFrom: 1.0,
    scaleTo: 0.68
  }),
  REST: Object.freeze({
    id: 'rest',
    labelVi: 'Thả lỏng',
    cueVi: 'Nghỉ nhẹ cơ hàm trước nhịp tiếp theo',
    durationMs: 1500,
    scaleFrom: 0.68,
    scaleTo: 0.65
  })
});

export const PACER_PRESETS = Object.freeze({
  slow: 1.3,
  normal: 1.0,
  quick: 0.75
});

const PHASE_SEQUENCE = Object.freeze([
  PACER_PHASES.INHALE,
  PACER_PHASES.HOLD,
  PACER_PHASES.EXHALE_SPEAK,
  PACER_PHASES.REST
]);

const PHASE_HAPTIC_MS = Object.freeze({
  inhale: 25,
  hold: 0,
  exhale_speak: 55,
  rest: 0
});

const DEFAULT_TICK_MS = 100;
const MIN_TICK_MS = 16;

function isValidPreset(preset) {
  return typeof preset === 'string' && Object.prototype.hasOwnProperty.call(PACER_PRESETS, preset);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function roundTo(value, decimals) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export class VisualBreathingPacer {
  constructor({
    preset = 'normal',
    tickMs = DEFAULT_TICK_MS,
    onTick = null,
    onPhaseChange = null,
    onCycleComplete = null
  } = {}) {
    this._preset = isValidPreset(preset) ? preset : 'normal';
    this._tickMs = Number.isFinite(Number(tickMs)) && Number(tickMs) >= MIN_TICK_MS
      ? Math.round(Number(tickMs))
      : DEFAULT_TICK_MS;

    this._onTick = typeof onTick === 'function' ? onTick : null;
    this._onPhaseChange = typeof onPhaseChange === 'function' ? onPhaseChange : null;
    this._onCycleComplete = typeof onCycleComplete === 'function' ? onCycleComplete : null;

    this._running = false;
    this._timerId = null;
    this._startedAt = 0;
    this._wallAnchor = 0;
    this._elapsedMs = 0;
    this._lastPhaseId = null;
    this._lastCycleCount = 0;
    this._lastSnapshot = null;
  }

  /**
   * Tính snapshot hoàn toàn xác định (pure deterministic) tại thời điểm elapsedMs.
   * @param {number} elapsedMs
   */
  getSnapshotAt(elapsedMs) {
    const rawElapsed = Number(elapsedMs);
    const safeElapsed = Number.isFinite(rawElapsed) && rawElapsed > 0 ? rawElapsed : 0;
    const multiplier = PACER_PRESETS[this._preset] ?? PACER_PRESETS.normal;

    const scaledPhases = PHASE_SEQUENCE.map((phase) => ({
      phase,
      durationMs: Math.max(1, Math.round(phase.durationMs * multiplier))
    }));

    const cycleDurationMs = scaledPhases.reduce((sum, item) => sum + item.durationMs, 0);
    const cycleCount = Math.floor(safeElapsed / cycleDurationMs);
    const inCycleMs = safeElapsed % cycleDurationMs;

    let cumulativeMs = 0;
    let activeItem = scaledPhases[scaledPhases.length - 1];
    let phaseElapsedMs = 0;

    for (const item of scaledPhases) {
      if (inCycleMs < cumulativeMs + item.durationMs) {
        activeItem = item;
        phaseElapsedMs = inCycleMs - cumulativeMs;
        break;
      }
      cumulativeMs += item.durationMs;
    }

    const { phase, durationMs } = activeItem;
    const progress = roundTo(clamp(phaseElapsedMs / durationMs, 0, 1), 6);
    const rawScale = phase.scaleFrom + (phase.scaleTo - phase.scaleFrom) * progress;
    const visualScale = roundTo(clamp(rawScale, 0.65, 1.0), 4);
    const remainingMs = Math.max(0, durationMs - phaseElapsedMs);
    const remainingSec = roundTo(remainingMs / 1000, 1);
    const hapticMs = PHASE_HAPTIC_MS[phase.id] ?? 0;

    return {
      phase: phase.id,
      labelVi: phase.labelVi,
      cueVi: phase.cueVi,
      progress,
      visualScale,
      remainingMs,
      remainingSec,
      durationMs,
      cycleDurationMs,
      cycleCount,
      elapsedMs: safeElapsed,
      preset: this._preset,
      hapticMs
    };
  }

  /**
   * Bắt đầu bộ dẫn nhịp; tự dọn timer cũ nếu đang chạy để tránh rò rỉ interval.
   * @param {number} [now]
   */
  start(now) {
    if (this._timerId !== null) {
      clearInterval(this._timerId);
      this._timerId = null;
    }

    const wallNow = Date.now();
    this._startedAt = typeof now === 'number' && Number.isFinite(now) ? now : wallNow;
    this._wallAnchor = wallNow;
    this._elapsedMs = 0;
    this._running = true;

    const initialSnapshot = this.getSnapshotAt(0);
    this._lastPhaseId = initialSnapshot.phase;
    this._lastCycleCount = initialSnapshot.cycleCount;
    this._lastSnapshot = initialSnapshot;

    if (this._onPhaseChange) {
      this._onPhaseChange(initialSnapshot);
    }
    if (this._running && this._onTick) {
      this._onTick(initialSnapshot);
    }

    if (this._running) {
      this._timerId = setInterval(() => {
        this._handleTick();
      }, this._tickMs);
    }

    return initialSnapshot;
  }

  /**
   * Dừng hẳn bộ dẫn nhịp và dọn sạch 100% timer.
   */
  stop() {
    if (this._timerId !== null) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
    this._running = false;
    return this.getState();
  }

  /**
   * Đổi tốc độ dẫn nhịp ('slow' | 'normal' | 'quick').
   * @param {string} preset
   */
  setPreset(preset) {
    if (!isValidPreset(preset)) {
      return this.getState();
    }
    this._preset = preset;
    if (this._lastSnapshot) {
      this._lastSnapshot = this.getSnapshotAt(this._elapsedMs);
    }
    return this.getState();
  }

  isRunning() {
    return this._running;
  }

  getState() {
    const base = this._lastSnapshot || this.getSnapshotAt(0);
    return {
      ...base,
      running: this._running,
      preset: this._preset,
      tickMs: this._tickMs
    };
  }

  _handleTick() {
    if (!this._running) return;

    const elapsedMs = Math.max(0, Date.now() - this._wallAnchor);
    this._elapsedMs = elapsedMs;

    const snapshot = this.getSnapshotAt(elapsedMs);
    const cycleCompleted = snapshot.cycleCount > this._lastCycleCount;
    const phaseChanged = snapshot.phase !== this._lastPhaseId;

    this._lastCycleCount = snapshot.cycleCount;
    this._lastPhaseId = snapshot.phase;
    this._lastSnapshot = snapshot;

    if (cycleCompleted && this._onCycleComplete) {
      this._onCycleComplete(snapshot);
    }
    if (this._running && phaseChanged && this._onPhaseChange) {
      this._onPhaseChange(snapshot);
    }
    if (this._running && this._onTick) {
      this._onTick(snapshot);
    }
  }
}
