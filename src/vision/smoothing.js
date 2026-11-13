/**
 * Smoothing Filters: Khử nhiễu rung lắc nhưng giữ độ trễ thấp
 * - Hỗ trợ EMA (Exponential Moving Average) thích ứng
 * - Hỗ trợ One-Euro Filter (Bộ lọc 1€: Tự động mịn khi đứng yên, tức thì khi di chuyển nhanh)
 * - Tương thích đa năng: hỗ trợ cả smooth(leftHand, rightHand) trả về { left, right }
 *   và smooth(channelId, points) trả về mảng điểm đã lọc.
 */

export class OneEuroFilter {
  constructor(freq = 60, minCutoff = 1.0, beta = 0.007, dCutoff = 1.0, gamma = 0.0015) {
    this.freq = freq;
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.gamma = gamma; // Trọng số thành phần gia tốc
    this.xPrev = null;
    this.dxPrev = 0;
    this.ddxPrev = 0; // Gia tốc bậc hai
  }

  filter(x, rate = 60, extraAccel = 0) {
    if (this.xPrev === null) {
      this.xPrev = x;
      return x;
    }
    const safeRate = Math.max(1.0, rate);
    const dAlpha = this._alpha(safeRate, this.dCutoff);
    const dx = (x - this.xPrev) * safeRate;
    const dxHat = dx * dAlpha + this.dxPrev * (1 - dAlpha);

    // Tính đạo hàm bậc hai (gia tốc tịnh tiến)
    const ddx = (dxHat - this.dxPrev) * safeRate;
    const ddxHat = ddx * dAlpha + this.ddxPrev * (1 - dAlpha);
    this.dxPrev = dxHat;
    this.ddxPrev = ddxHat;

    // Tần số cắt thích ứng theo tổng vận tốc + gia tốc góc/tịnh tiến
    const totalMotion = Math.abs(dxHat) + this.gamma * (Math.abs(ddxHat) + (extraAccel || 0));
    const cutoff = this.minCutoff + this.beta * totalMotion;
    const alpha = this._alpha(safeRate, cutoff);
    const xHat = x * alpha + this.xPrev * (1 - alpha);
    this.xPrev = xHat;
    return xHat;
  }

  _alpha(rate, cutoff) {
    const tau = 1.0 / (2 * Math.PI * cutoff);
    const te = 1.0 / rate;
    return 1.0 / (1.0 + tau / te);
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.ddxPrev = 0;
  }
}

/**
 * Ước lượng mức độ uốn ngón tay từ 21 điểm landmark
 */
function estimateFingerAngularMotion(points) {
  if (!points || points.length < 21) return null;
  const fingerChains = [
    [1, 2, 3, 4],     // ngón cái
    [5, 6, 7, 8],     // ngón trỏ
    [9, 10, 11, 12],  // ngón giữa
    [13, 14, 15, 16], // ngón áp út
    [17, 18, 19, 20]  // ngón út
  ];
  const accels = new Float32Array(21);
  for (let f = 0; f < 5; f++) {
    const chain = fingerChains[f];
    const p1 = points[chain[0]];
    const p2 = points[chain[1]];
    const p3 = points[chain[2]];
    const p4 = points[chain[3]];
    if (p1 && p2 && p3 && p4) {
      const v1x = p2.x - p1.x, v1y = p2.y - p1.y;
      const v2x = p3.x - p2.x, v2y = p3.y - p2.y;
      const v3x = p4.x - p3.x, v3y = p4.y - p3.y;
      const curl = Math.abs(v1x * v2y - v1y * v2x) + Math.abs(v2x * v3y - v2y * v3x);
      const scaledCurl = curl * 12.0;
      accels[chain[0]] = scaledCurl;
      accels[chain[1]] = scaledCurl;
      accels[chain[2]] = scaledCurl;
      accels[chain[3]] = scaledCurl;
    }
  }
  return accels;
}

export class MultiPointSmoother {
  constructor() {
    this.channels = new Map(); // id -> array of OneEuroFilters
    this.channelTimestamps = new Map(); // id -> last timestamp in ms
  }

  /**
   * Bộ lọc làm mượt đa năng:
   * Cách 1: smooth(leftHand, rightHand, timestamp) -> { left, right }
   * Cách 2: smooth(channelId, points, timestamp) -> points[]
   */
  smooth(arg1, arg2, arg3) {
    if (typeof arg1 !== 'string' && typeof arg1 !== 'number') {
      const leftHand = arg1;
      const rightHand = arg2;
      const timestamp = typeof arg3 === 'number' ? arg3 : performance.now();
      return {
        left: this._smoothPoints('left_hand', leftHand, timestamp),
        right: this._smoothPoints('right_hand', rightHand, timestamp)
      };
    }

    const timestamp = typeof arg3 === 'number' ? arg3 : performance.now();
    return this._smoothPoints(arg1, arg2, timestamp);
  }

  _smoothPoints(channelId, points, timestamp) {
    if (!points || points.length === 0) return points;

    if (!this.channels.has(channelId) || this.channels.get(channelId).length !== points.length * 3) {
      const filters = [];
      for (let i = 0; i < points.length * 3; i++) {
        filters.push(new OneEuroFilter(60, 1.0, 0.15, 1.0, 0.01));
      }
      this.channels.set(channelId, filters);
    }

    // Tính tần số rate thực tế dựa trên timestamp delta
    let rate = 60;
    const prevTimestamp = this.channelTimestamps.get(channelId);
    if (timestamp && prevTimestamp && timestamp > prevTimestamp) {
      const dt = (timestamp - prevTimestamp) / 1000;
      if (dt > 0.001 && dt < 0.5) {
        rate = 1 / dt;
      }
    }
    if (timestamp) {
      this.channelTimestamps.set(channelId, timestamp);
    }

    const extraAccels = points.length >= 21 ? estimateFingerAngularMotion(points) : null;
    const filters = this.channels.get(channelId);
    return points.map((p, idx) => {
      const fx = filters[idx * 3];
      const fy = filters[idx * 3 + 1];
      const fz = filters[idx * 3 + 2];
      const extra = extraAccels ? extraAccels[idx] : 0;

      return {
        x: fx.filter(p.x, rate, extra),
        y: fy.filter(p.y, rate, extra),
        z: fz.filter(p.z || 0, rate, extra),
        visibility: p.visibility
      };
    });
  }

  reset(channelId = null) {
    if (channelId) {
      this.channels.delete(channelId);
    } else {
      this.channels.clear();
    }
  }
}
