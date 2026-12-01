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
  minCutoff: 1.0,
  beta: 0.01,
  dCutoff: 1.0
};

/**
 * Bộ lọc One-Euro cho một chiều (1D)
 */
class OneEuroFilter1D {
  private config: OneEuroConfig;
  private xPrev: number | null = null;
  private dxPrev: number = 0;
  private tPrev: number | null = null;

  constructor(config: Partial<OneEuroConfig> = {}) {
    this.config = { ...DEFAULT_ONE_EURO_CONFIG, ...config };
  }

  filter(x: number, timestamp: number): number {
    if (this.xPrev === null) {
      this.xPrev = x;
      this.tPrev = timestamp;
      return x;
    }

    const dt = (timestamp - this.tPrev!) / 1000;
    this.tPrev = timestamp;
    if (dt <= 0) return this.xPrev!;

    const dx = (x - this.xPrev!) / dt;
    const edx = this.lowPassFilter(dx, this.config.dCutoff, dt);
    const cutoff = this.config.minCutoff + this.config.beta * Math.abs(edx);
    const xFiltered = this.lowPassFilter(x, cutoff, dt);

    this.xPrev = xFiltered;
    this.dxPrev = edx;
    return xFiltered;
  }

  private lowPassFilter(x: number, cutoff: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * cutoff);
    const alpha = 1 / (1 + tau / dt);
    return this.xPrev! + alpha * (x - this.xPrev!);
  }

  reset() {
    this.xPrev = null; this.dxPrev = 0; this.tPrev = null;
  }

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
    this.filterZ = new OneEuroFilter1D({ ...config, minCutoff: config.minCutoff || 0.5 });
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
 * Bộ lọc One-Euro cho toàn bộ bàn tay (21 landmarks)
 * Tách config cho: cánh tay (vai/khuỷu) vs ngón tay
 */
class HandOneEuroFilter {
  private wristFilter: OneEuroFilter2D;
  private mcpFilters: OneEuroFilter2D[];
  private pipFilters: OneEuroFilter2D[];
  private dipFilters: OneEuroFilter2D[];
  private tipFilters: OneEuroFilter2D[];

  constructor(
    armConfig: Partial<OneEuroConfig> = { minCutoff: 0.5, beta: 0.005 },
    fingerConfig: Partial<OneEuroConfig> = { minCutoff: 2.0, beta: 0.02 }
  ) {
    this.wristFilter = new OneEuroFilter2D(armConfig);
    this.mcpFilters = Array(5).fill(null).map(() => new OneEuroFilter2D(armConfig));
    this.pipFilters = Array(20).fill(null).map(() => new OneEuroFilter2D(fingerConfig));
    this.dipFilters = Array(20).fill(null).map(() => new OneEuroFilter2D(fingerConfig));
    this.tipFilters = Array(20).fill(null).map(() => new OneEuroFilter2D(fingerConfig));
  }

  filterLandmarks(landmarks: Array<{x: number, y: number, z?: number}>, timestamp: number): Array<{x: number, y: number, z?: number}> {
    if (!landmarks || landmarks.length !== 21) return landmarks;

    const filtered = landmarks.map((lm) => ({ ...lm }));

    // Wrist (0)
    const wristFiltered = this.wristFilter.filter(landmarks[0].x, landmarks[0].y, timestamp);
    filtered[0].x = wristFiltered.x;
    filtered[0].y = wristFiltered.y;

    // 5 MCPs (1, 5, 9, 13, 17)
    const mcpIndices = [1, 5, 9, 13, 17];
    mcpIndices.forEach((idx, fi) => {
      const f = this.mcpFilters[fi].filter(landmarks[idx].x, landmarks[idx].y, timestamp);
      filtered[idx].x = f.x; filtered[idx].y = f.y;
    });

    // Finger joints
    const fingerJointGroups = [
      [2, 3, 4],    [6, 7, 8],    [10, 11, 12],
      [14, 15, 16], [18, 19, 20]
    ];

    let pipIdx = 0, dipIdx = 0, tipIdx = 0;
    for (const group of fingerJointGroups) {
      const pipFiltered = this.pipFilters[pipIdx++].filter(landmarks[group[0]].x, landmarks[group[0]].y, timestamp);
      filtered[group[0]].x = pipFiltered.x; filtered[group[0]].y = pipFiltered.y;

      const dipFiltered = this.dipFilters[dipIdx++].filter(landmarks[group[1]].x, landmarks[group[1]].y, timestamp);
      filtered[group[1]].x = dipFiltered.x; filtered[group[1]].y = dipFiltered.y;

      const tipFiltered = this.tipFilters[tipIdx++].filter(landmarks[group[2]].x, landmarks[group[2]].y, timestamp);
      filtered[group[2]].x = tipFiltered.x; filtered[group[2]].y = tipFiltered.y;
    }

    return filtered;
  }

  reset() {
    this.wristFilter.reset();
    this.mcpFilters.forEach(f => f.reset());
    this.pipFilters.forEach(f => f.reset());
    this.dipFilters.forEach(f => f.reset());
    this.tipFilters.forEach(f => f.reset());
  }

  setConfig(armConfig: Partial<any>, fingerConfig: Partial<any>) {
    this.wristFilter.setConfig(armConfig);
    this.mcpFilters.forEach(f => f.setConfig(armConfig));
    this.pipFilters.forEach(f => f.setConfig(fingerConfig));
    this.dipFilters.forEach(f => f.setConfig(fingerConfig));
    this.tipFilters.forEach(f => f.setConfig(fingerConfig));
  }
}

export { OneEuroFilter1D, OneEuroFilter2D, OneEuroFilter3D, HandOneEuroFilter, DEFAULT_ONE_EURO_CONFIG };