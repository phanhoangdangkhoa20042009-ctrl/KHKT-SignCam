/**
 * One-Euro Filter - Types and 1D Filter
 */

export interface OneEuroConfig {
  freq: number;
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

const DEFAULT_ONE_EURO_CONFIG: OneEuroConfig = {
  freq: 60,
  // MediaPipe landmarks use normalized [0, 1] coordinates (not pixels),
  // so beta scales to normalized units: steady at rest (minCutoff=1.8),
  // converges within 1-2 frames (<35ms @ 60fps) on rapid VSL hand motion.
  minCutoff: 1.8,
  beta: 12.0,
  dCutoff: 1.0
};

const MIN_DT_SEC = 1 / 120; // ~8.33ms lower clamp against burst arrival spikes
const MAX_DT_SEC = 1 / 5;   // 200ms upper clamp for 5-20 FPS hardware streams
const MAX_GAP_SEC = 0.5;
const TWO_PI = 2 * Math.PI;
const MCP_INDICES = [1, 5, 9, 13, 17] as const;
const FINGER_JOINT_GROUPS = [
  [2, 3, 4], [6, 7, 8], [10, 11, 12],
  [14, 15, 16], [18, 19, 20]
] as const;

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/**
 * Bộ lọc One-Euro cho một chiều (1D)
 */
class OneEuroFilter1D {
  private config: OneEuroConfig;
  private xPrev: number | null = null;
  private dxPrev: number = 0;
  private tPrev: number | null = null;
  private dtEma: number = 0;

  constructor(config: Partial<OneEuroConfig> = {}) {
    this.config = { ...DEFAULT_ONE_EURO_CONFIG, ...config };
  }

  filter(x: number, timestamp: number): number {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = timestamp;
      this.dtEma = 0;
      return x;
    }

    const rawDt = (timestamp - this.tPrev) / 1000;
    if (!Number.isFinite(rawDt) || rawDt <= 0) return this.xPrev;

    // Safeguard: hand re-entering frame after >500ms absence snaps immediately
    // instead of dragging slowly from the old exit position.
    if (rawDt > MAX_GAP_SEC) {
      this.xPrev = x;
      this.dxPrev = 0;
      this.tPrev = timestamp;
      this.dtEma = 0;
      return x;
    }

    this.tPrev = timestamp;

    // E9: Guard against 9x browser-arrival dt jitter spikes (clamp cleanly to [1/120, 1/5]s + EMA floor)
    const clampedDt = rawDt < MIN_DT_SEC ? MIN_DT_SEC : (rawDt > MAX_DT_SEC ? MAX_DT_SEC : rawDt);
    let dt = clampedDt;
    if (this.dtEma > 0) {
      const minStepDt = Math.min(MAX_DT_SEC, this.dtEma * 0.5);
      if (dt < minStepDt) {
        dt = minStepDt;
      }
      this.dtEma = this.dtEma * 0.8 + clampedDt * 0.2;
    } else {
      this.dtEma = clampedDt;
    }

    const dx = (x - this.xPrev) / dt;
    const tauD = 1 / (TWO_PI * this.config.dCutoff);
    const alphaD = 1 / (1 + tauD / dt);
    const edx = this.dxPrev + alphaD * (dx - this.dxPrev);

    const cutoff = this.config.minCutoff + this.config.beta * Math.abs(edx);
    const tau = 1 / (TWO_PI * cutoff);
    const alpha = 1 / (1 + tau / dt);
    const xFiltered = this.xPrev + alpha * (x - this.xPrev);

    this.xPrev = xFiltered;
    this.dxPrev = edx;
    return xFiltered;
  }

  reset() {
    this.xPrev = null; this.dxPrev = 0; this.tPrev = null; this.dtEma = 0;
  }

  getLastDerivative(): number { return this.dxPrev; }
  getConfig(): OneEuroConfig { return { ...this.config }; }
  setConfig(config: Partial<OneEuroConfig>) { this.config = { ...this.config, ...config }; }
}

/**
 * Bộ lọc One-Euro cho landmark 2D (x, y)
 */
class OneEuroFilter2D {
  private filterX: OneEuroFilter1D;
  private filterY: OneEuroFilter1D;

  constructor(config: Partial<OneEuroConfig> = {}) {
    this.filterX = new OneEuroFilter1D(config);
    this.filterY = new OneEuroFilter1D(config);
  }

  filter(x: number, y: number, timestamp: number): { x: number; y: number } {
    return {
      x: this.filterX.filter(x, timestamp),
      y: this.filterY.filter(y, timestamp)
    };
  }

  reset() {
    this.filterX.reset();
    this.filterY.reset();
  }

  setConfig(config: Partial<OneEuroConfig>) {
    this.filterX.setConfig(config);
    this.filterY.setConfig(config);
  }
}

/**
 * Bộ lọc One-Euro cho landmark 3D (x, y, z)
 */
class OneEuroFilter3D {
  private filterX: OneEuroFilter1D;
  private filterY: OneEuroFilter1D;
  private filterZ: OneEuroFilter1D;

  constructor(config: Partial<OneEuroConfig> = {}) {
    this.filterX = new OneEuroFilter1D(config);
    this.filterY = new OneEuroFilter1D(config);
    this.filterZ = new OneEuroFilter1D({ ...config, minCutoff: config.minCutoff ?? 1.2 });
  }

  filter(x: number, y: number, z: number, timestamp: number): { x: number; y: number; z: number } {
    return {
      x: this.filterX.filter(x, timestamp),
      y: this.filterY.filter(y, timestamp),
      z: this.filterZ.filter(z, timestamp)
    };
  }

  reset() {
    this.filterX.reset();
    this.filterY.reset();
    this.filterZ.reset();
  }
}

/**
 * Bộ lọc One-Euro cho toàn bộ bàn tay (21 landmarks) — Zero-GC flat typed-array state.
 * Tách config cho: cánh tay (wrist + 5 MCP) vs ngón tay (15 khớp PIP/DIP/TIP).
 */
class HandOneEuroFilter {
  private armConfig: OneEuroConfig;
  private fingerConfig: OneEuroConfig;
  private minCutoffs: Float64Array = new Float64Array(21);
  private betas: Float64Array = new Float64Array(21);
  private dCutoffs: Float64Array = new Float64Array(21);

  private xPrev: Float64Array = new Float64Array(21);
  private yPrev: Float64Array = new Float64Array(21);
  private dxPrev: Float64Array = new Float64Array(21);
  private dyPrev: Float64Array = new Float64Array(21);
  private tPrev: number = NaN;
  private dtEma: number = 0;
  private initialized: boolean = false;

  // Preallocated reusable 21-landmark output buffer (0 object/array allocations per frame)
  private output: HandLandmarkPoint[];

  constructor(
    armConfig: Partial<OneEuroConfig> = { minCutoff: 1.8, beta: 10.0, dCutoff: 1.0 },
    fingerConfig: Partial<OneEuroConfig> = { minCutoff: 2.2, beta: 14.0, dCutoff: 1.0 }
  ) {
    this.armConfig = { ...DEFAULT_ONE_EURO_CONFIG, ...armConfig };
    this.fingerConfig = { ...DEFAULT_ONE_EURO_CONFIG, ...fingerConfig };
    this.output = new Array(21);
    for (let i = 0; i < 21; i++) {
      this.output[i] = { x: 0, y: 0, z: 0 };
    }
    this._applyJointConfigs();
  }

  private _applyJointConfigs() {
    // Wrist (0)
    this.minCutoffs[0] = this.armConfig.minCutoff;
    this.betas[0] = this.armConfig.beta;
    this.dCutoffs[0] = this.armConfig.dCutoff;

    // 5 MCPs (1, 5, 9, 13, 17)
    for (let i = 0; i < MCP_INDICES.length; i++) {
      const idx = MCP_INDICES[i];
      this.minCutoffs[idx] = this.armConfig.minCutoff;
      this.betas[idx] = this.armConfig.beta;
      this.dCutoffs[idx] = this.armConfig.dCutoff;
    }

    // 15 Finger joints (PIP, DIP, TIP)
    for (let g = 0; g < FINGER_JOINT_GROUPS.length; g++) {
      const group = FINGER_JOINT_GROUPS[g];
      for (let k = 0; k < 3; k++) {
        const idx = group[k];
        this.minCutoffs[idx] = this.fingerConfig.minCutoff;
        this.betas[idx] = this.fingerConfig.beta;
        this.dCutoffs[idx] = this.fingerConfig.dCutoff;
      }
    }
  }

  filterLandmarks(landmarks: HandLandmarkPoint[], timestamp: number): HandLandmarkPoint[] {
    if (!landmarks || landmarks.length !== 21) return landmarks;

    const out = this.output;
    const xPrev = this.xPrev;
    const yPrev = this.yPrev;
    const dxPrev = this.dxPrev;
    const dyPrev = this.dyPrev;

    if (!this.initialized) {
      for (let i = 0; i < 21; i++) {
        const lm = landmarks[i];
        const o = out[i];
        xPrev[i] = lm.x;
        yPrev[i] = lm.y;
        dxPrev[i] = 0;
        dyPrev[i] = 0;
        o.x = lm.x;
        o.y = lm.y;
        o.z = lm.z;
        o.visibility = lm.visibility;
      }
      this.tPrev = timestamp;
      this.dtEma = 0;
      this.initialized = true;
      return out;
    }

    const rawDt = (timestamp - this.tPrev) / 1000;
    if (!Number.isFinite(rawDt) || rawDt <= 0) {
      for (let i = 0; i < 21; i++) {
        const lm = landmarks[i];
        const o = out[i];
        o.x = xPrev[i];
        o.y = yPrev[i];
        o.z = lm.z;
        o.visibility = lm.visibility;
      }
      return out;
    }

    if (rawDt > MAX_GAP_SEC) {
      for (let i = 0; i < 21; i++) {
        const lm = landmarks[i];
        const o = out[i];
        xPrev[i] = lm.x;
        yPrev[i] = lm.y;
        dxPrev[i] = 0;
        dyPrev[i] = 0;
        o.x = lm.x;
        o.y = lm.y;
        o.z = lm.z;
        o.visibility = lm.visibility;
      }
      this.tPrev = timestamp;
      this.dtEma = 0;
      return out;
    }

    this.tPrev = timestamp;

    // E9: Clamp effective dt cleanly to [1/120, 1/5]s and dampen 9x browser-arrival bursts
    const clampedDt = rawDt < MIN_DT_SEC ? MIN_DT_SEC : (rawDt > MAX_DT_SEC ? MAX_DT_SEC : rawDt);
    let dt = clampedDt;
    if (this.dtEma > 0) {
      const minStepDt = Math.min(MAX_DT_SEC, this.dtEma * 0.5);
      if (dt < minStepDt) {
        dt = minStepDt;
      }
      this.dtEma = this.dtEma * 0.8 + clampedDt * 0.2;
    } else {
      this.dtEma = clampedDt;
    }

    const invDt = 1 / dt;
    const minCutoffs = this.minCutoffs;
    const betas = this.betas;
    const dCutoffs = this.dCutoffs;

    for (let i = 0; i < 21; i++) {
      const lm = landmarks[i];
      const o = out[i];
      const x = lm.x;
      const y = lm.y;
      const xp = xPrev[i];
      const yp = yPrev[i];
      const mc = minCutoffs[i];
      const beta = betas[i];
      const tauD = 1 / (TWO_PI * dCutoffs[i]);
      const alphaD = 1 / (1 + tauD * invDt);

      // X axis
      const dx = (x - xp) * invDt;
      const edx = dxPrev[i] + alphaD * (dx - dxPrev[i]);
      const cutoffX = mc + beta * (edx < 0 ? -edx : edx);
      const alphaX = 1 / (1 + (1 / (TWO_PI * cutoffX)) * invDt);
      const xFilt = xp + alphaX * (x - xp);
      xPrev[i] = xFilt;
      dxPrev[i] = edx;

      // Y axis
      const dy = (y - yp) * invDt;
      const edy = dyPrev[i] + alphaD * (dy - dyPrev[i]);
      const cutoffY = mc + beta * (edy < 0 ? -edy : edy);
      const alphaY = 1 / (1 + (1 / (TWO_PI * cutoffY)) * invDt);
      const yFilt = yp + alphaY * (y - yp);
      yPrev[i] = yFilt;
      dyPrev[i] = edy;

      o.x = xFilt;
      o.y = yFilt;
      o.z = lm.z;
      o.visibility = lm.visibility;
    }

    return out;
  }

  reset() {
    this.initialized = false;
    this.tPrev = NaN;
    this.dtEma = 0;
    this.dxPrev.fill(0);
    this.dyPrev.fill(0);
  }

  setConfig(armConfig: Partial<OneEuroConfig>, fingerConfig: Partial<OneEuroConfig>) {
    if (armConfig) this.armConfig = { ...this.armConfig, ...armConfig };
    if (fingerConfig) this.fingerConfig = { ...this.fingerConfig, ...fingerConfig };
    this._applyJointConfigs();
  }
}

export { OneEuroFilter1D, OneEuroFilter2D, OneEuroFilter3D, HandOneEuroFilter, DEFAULT_ONE_EURO_CONFIG };