/**
 * Frame Quality Checker - Minimal Core
 */

import { FrameQualityConfig, DEFAULT_FRAME_QUALITY_CONFIG } from './frameQualityTypes.js';
import { MediaPipeQualityFlags } from '../../recognition/evaluation/qualityGates.js';

export type FrameQualityMode = 'observer' | 'pov';

export interface FrameQualityCheckerConfig extends FrameQualityConfig {
  mode?: FrameQualityMode;
}

export interface CheckFrameOptions {
  mode?: FrameQualityMode;
}

const FINGERTIP_INDICES = [4, 8, 12, 16, 20] as const;
const FINGER_BASES = [1, 5, 9, 13, 17] as const;
const STABILITY_KEY_INDICES = [0, 4, 8, 12, 16, 20] as const;
const STABILITY_KEY_COUNT = 6;
const POSE_KEY_JOINTS = [11, 12, 13, 14, 15, 16] as const;

interface HandHistoryRing {
  coords: Float32Array;     // capacity * STABILITY_KEY_COUNT * 2 (x, y copies — zero aliasing)
  valid: Uint8Array;        // capacity * STABILITY_KEY_COUNT
  timestamps: Float64Array; // capacity (Float64 to preserve ms timestamps accurately)
  head: number;
  count: number;
  capacity: number;
}

function createRingBuffer(capacity: number): HandHistoryRing {
  const cap = Math.max(1, capacity | 0);
  return {
    coords: new Float32Array(cap * STABILITY_KEY_COUNT * 2),
    valid: new Uint8Array(cap * STABILITY_KEY_COUNT),
    timestamps: new Float64Array(cap),
    head: 0,
    count: 0,
    capacity: cap
  };
}

export class FrameQualityChecker {
  private config: FrameQualityCheckerConfig;
  private mode: FrameQualityMode;
  private leftHistory: HandHistoryRing;
  private rightHistory: HandHistoryRing;
  private missingLeft: number = 0;
  private missingRight: number = 0;

  constructor(config: Partial<FrameQualityCheckerConfig> = {}) {
    this.config = { ...DEFAULT_FRAME_QUALITY_CONFIG, ...config };
    this.mode = config.mode === 'pov' ? 'pov' : 'observer';
    this.leftHistory = createRingBuffer(this.config.stabilityWindowSize);
    this.rightHistory = createRingBuffer(this.config.stabilityWindowSize);
  }

  setMode(mode: FrameQualityMode) {
    this.mode = mode === 'pov' ? 'pov' : 'observer';
    this.config.mode = this.mode;
  }

  getMode(): FrameQualityMode {
    return this.mode;
  }

  checkFrame(
    frameIdx: number, timestamp: number,
    leftHand: any[] | null, rightHand: any[] | null,
    pose: any[] | null, _imageWidth: number, _imageHeight: number,
    options?: CheckFrameOptions
  ): MediaPipeQualityFlags {
    const activeMode: FrameQualityMode = options?.mode === 'pov'
      ? 'pov'
      : (options?.mode === 'observer' ? 'observer' : this.mode);

    this.updateHistory(this.leftHistory, this.missingLeft, leftHand, timestamp);
    this.updateHistory(this.rightHistory, this.missingRight, rightHand, timestamp);

    this.missingLeft = leftHand ? 0 : this.missingLeft + 1;
    this.missingRight = rightHand ? 0 : this.missingRight + 1;

    const leftFlags = this.checkHand(this.leftHistory, this.missingLeft, leftHand, activeMode);
    const rightFlags = this.checkHand(this.rightHistory, this.missingRight, rightHand, activeMode);
    const poseFlags = this.checkPose(pose);

    // Chat luong tong chi tinh tren CAC TAY THUC SU PHAT HIEN.
    // (Truoc day lay min() voi tay khong phat hien -> luon = 0, gay fail o moi frame.)
    let overallQuality = 0;
    if (leftFlags.detected && rightFlags.detected) {
      overallQuality = leftFlags.landmarkStability < rightFlags.landmarkStability
        ? leftFlags.landmarkStability
        : rightFlags.landmarkStability;
    } else if (leftFlags.detected) {
      overallQuality = leftFlags.landmarkStability;
    } else if (rightFlags.detected) {
      overallQuality = rightFlags.landmarkStability;
    }

    return { frameIdx, timestamp, leftHand: leftFlags, rightHand: rightFlags, pose: poseFlags, overallQuality };
  }

  private updateHistory(
    ring: HandHistoryRing,
    missingCount: number,
    landmarks: any[] | null,
    timestamp: number
  ) {
    if (!landmarks) return;

    const cap = ring.capacity;
    let lastTs = 0;
    if (ring.count > 0) {
      let lastSlot = ring.head + ring.count - 1;
      if (lastSlot >= cap) lastSlot -= cap;
      lastTs = ring.timestamps[lastSlot];
    }
    const isStaleReentry =
      (lastTs > 0 && timestamp - lastTs > 400) ||
      missingCount >= this.config.missingFramesTolerance;

    if (isStaleReentry) {
      ring.head = 0;
      ring.count = 0;
    }

    let writeSlot: number;
    if (ring.count < cap) {
      writeSlot = ring.head + ring.count;
      if (writeSlot >= cap) writeSlot -= cap;
      ring.count++;
    } else {
      writeSlot = ring.head;
      ring.head = ring.head + 1 === cap ? 0 : ring.head + 1;
    }

    ring.timestamps[writeSlot] = timestamp;
    const coordBase = writeSlot * STABILITY_KEY_COUNT * 2;
    const validBase = writeSlot * STABILITY_KEY_COUNT;
    const coords = ring.coords;
    const valid = ring.valid;

    for (let k = 0; k < STABILITY_KEY_COUNT; k++) {
      const lm = landmarks[STABILITY_KEY_INDICES[k]];
      if (lm) {
        coords[coordBase + k * 2] = lm.x;
        coords[coordBase + k * 2 + 1] = lm.y;
        valid[validBase + k] = 1;
      } else {
        valid[validBase + k] = 0;
      }
    }
  }

  private checkHand(
    ring: HandHistoryRing,
    missingFrames: number,
    landmarks: any[] | null,
    mode: FrameQualityMode = this.mode
  ): any {
    if (!landmarks || landmarks.length < 21) {
      return { detected: false, confidence: 0, edgeProximity: 1, clothConfusion: false, landmarkStability: 0, missingFrames };
    }

    let validCount = 0;
    const lmLen = landmarks.length;
    for (let i = 0; i < lmLen; i++) {
      const l = landmarks[i];
      if (l.visibility !== undefined ? l.visibility > 0.3 : true) {
        validCount++;
      }
    }
    const confidence = validCount / 21;
    if (confidence < this.config.minHandConfidence) {
      return { detected: false, confidence, edgeProximity: 1, clothConfusion: false, landmarkStability: 0, missingFrames };
    }

    const isPov = mode === 'pov';
    const wrist = landmarks[0];
    // edgeProximity: 0 = tay xa mep khung hinh, 1 = tay ap sat mep.
    // O che do POV mu (30-70 deg), tay nguoi deo di vao tu canh duoi va gan hai ben khung hinh hon Observer.
    const dLeft = wrist.x;
    const dRight = 1 - wrist.x;
    const dTop = wrist.y;
    const dBottom = isPov ? (1 - wrist.y) * 2.0 : (1 - wrist.y);
    const dX = dLeft < dRight ? dLeft : dRight;
    const dY = dTop < dBottom ? dTop : dBottom;
    const distanceToEdge = dX < dY ? dX : dY;
    const baseEdgeThreshold = this.config.edgeProximityThreshold > 0.01 ? this.config.edgeProximityThreshold : 0.01;
    const edgeThreshold = isPov ? Math.min(baseEdgeThreshold, 0.045) : baseEdgeThreshold;
    let edgeProximity = 1 - distanceToEdge / edgeThreshold;
    if (edgeProximity < 0) edgeProximity = 0;
    else if (edgeProximity > 1) edgeProximity = 1;

    const clothConfusion = this.config.clothConfusionEnabled
      ? this.detectClothConfusion(landmarks, mode)
      : false;
    const stability = this.computeStability(ring, mode);
    return { detected: true, confidence, edgeProximity, clothConfusion, landmarkStability: stability, missingFrames: 0 };
  }

  private detectClothConfusion(landmarks: any[], mode: FrameQualityMode = this.mode): boolean {
    const isPov = mode === 'pov';
    const wrist = landmarks[0];
    const wx = wrist.x;
    const wy = wrist.y;
    const wz = wrist.z || 0;

    // Tinh ban kinh 2D & 3D long ban tay + kich thuoc hop bao de tranh chan oan khi goc POV 30-70 deg co ngan chieu 2D.
    const pmx = landmarks[9].x - wx;
    const pmy = landmarks[9].y - wy;
    const pmz = (landmarks[9].z || 0) - wz;
    const palmLength2D = Math.sqrt(pmx * pmx + pmy * pmy);
    const palmLength3D = Math.sqrt(pmx * pmx + pmy * pmy + pmz * pmz);
    const effectivePalmLength = palmLength3D > palmLength2D ? palmLength3D : palmLength2D;

    const tipCloseRadius = isPov ? 0.032 : 0.045;
    let closeCount = 0;
    for (let i = 0; i < 5; i++) {
      const tip = landmarks[FINGERTIP_INDICES[i]];
      const dx = tip.x - wx;
      const dy = tip.y - wy;
      const dz = (tip.z || 0) - wz;
      const tipDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (tipDist < tipCloseRadius) closeCount++;
    }

    const collapsedPalmThreshold = isPov ? 0.022 : 0.035;
    if (closeCount >= 3 && effectivePalmLength < collapsedPalmThreshold) return true;

    let minX = wx, maxX = wx, minY = wy, maxY = wy;
    for (let i = 1; i < 21; i++) {
      const p = landmarks[i];
      if (!p) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const maxSpan = Math.max(maxX - minX, maxY - minY);

    // Kiem tra gap khuc phi giai phau (goc khop PIP gap sat < 0.35 rad ~ 20 deg, KHONG phai ngon duoi thang ~PI rad!)
    let unnaturalAngles = 0;
    for (let i = 0; i < 5; i++) {
      const base = FINGER_BASES[i];
      const mcp = landmarks[base];
      const pip = landmarks[base + 1];
      const dip = landmarks[base + 2];
      const tip = landmarks[FINGERTIP_INDICES[i]];
      if (!mcp || !pip || !dip || !tip) continue;
      const v1x = mcp.x - pip.x;
      const v1y = mcp.y - pip.y;
      const v2x = dip.x - pip.x;
      const v2y = dip.y - pip.y;
      const dot = v1x * v2x + v1y * v2y;
      const mag1 = Math.sqrt(v1x * v1x + v1y * v1y);
      const mag2 = Math.sqrt(v2x * v2x + v2y * v2y);
      if (mag1 > 0 && mag2 > 0) {
        let cosAngle = dot / (mag1 * mag2);
        if (cosAngle < -1) cosAngle = -1;
        else if (cosAngle > 1) cosAngle = 1;
        const angle = Math.acos(cosAngle);
        if (angle < 0.35) unnaturalAngles++;
      }
    }
    const anglePalmThreshold = isPov ? 0.028 : 0.045;
    return unnaturalAngles >= 3 && effectivePalmLength < anglePalmThreshold && maxSpan < 0.055;
  }

  private computeStability(ring: HandHistoryRing, mode: FrameQualityMode = this.mode): number {
    const count = ring.count;
    if (count < 2) return 1.0;

    const cap = ring.capacity;
    const head = ring.head;
    const coords = ring.coords;
    const valid = ring.valid;
    const timestamps = ring.timestamps;

    let pathLength = 0;
    let normalizedPathLength = 0;
    let netDx = 0;
    let netDy = 0;
    let validComparisons = 0;

    let prevStepDx = 0;
    let prevStepDy = 0;
    let hasPrevStep = false;
    let dirTransitions = 0;
    let reversalCount = 0;

    let prevSlot = head;
    for (let i = 1; i < count; i++) {
      let currSlot = prevSlot + 1;
      if (currSlot === cap) currSlot = 0;
      const prevCoordBase = prevSlot * STABILITY_KEY_COUNT * 2;
      const currCoordBase = currSlot * STABILITY_KEY_COUNT * 2;
      const prevValidBase = prevSlot * STABILITY_KEY_COUNT;
      const currValidBase = currSlot * STABILITY_KEY_COUNT;

      // Chuan hoa theo dt (33.333ms = 30 FPS chuan) de stream 10-20 FPS khong bi phong dai toc do gia
      const dtMs = timestamps[currSlot] - timestamps[prevSlot];
      const dtScale = (dtMs > 1 && dtMs < 1000)
        ? Math.max(0.5, Math.min(4.0, dtMs / 33.333))
        : 1.0;

      let stepDxSum = 0;
      let stepDySum = 0;
      let stepValid = 0;

      for (let k = 0; k < STABILITY_KEY_COUNT; k++) {
        if (valid[prevValidBase + k] && valid[currValidBase + k]) {
          const dx = coords[currCoordBase + k * 2] - coords[prevCoordBase + k * 2];
          const dy = coords[currCoordBase + k * 2 + 1] - coords[prevCoordBase + k * 2 + 1];
          const stepDist = Math.sqrt(dx * dx + dy * dy);
          pathLength += stepDist;
          normalizedPathLength += stepDist / dtScale;
          netDx += dx;
          netDy += dy;
          stepDxSum += dx;
          stepDySum += dy;
          stepValid++;
          validComparisons++;
        }
      }

      if (stepValid > 0) {
        const meanDx = stepDxSum / stepValid;
        const meanDy = stepDySum / stepValid;
        const stepMag = Math.sqrt(meanDx * meanDx + meanDy * meanDy);
        if (stepMag > 0.003) {
          if (hasPrevStep) {
            dirTransitions++;
            if (prevStepDx * meanDx + prevStepDy * meanDy < 0) {
              reversalCount++;
            }
          }
          prevStepDx = meanDx;
          prevStepDy = meanDy;
          hasPrevStep = true;
        }
      }

      prevSlot = currSlot;
    }

    if (validComparisons === 0) return 1.0;
    // Do "tinh nhat quan" cua chuyen dong:
    // - Tay chay NHANH deu huong  : net ~ path  => stability cao (ky hieu hop le)
    // - Tay dao huong MUOT (vay/xoay VSL): it lan dao dau => giu stability >= 0.35 (khong chan oan)
    // - Tay RUNG don cao tan (ping-pong moi frame, bien do lon): reversalRatio >= 0.65 => bi chan!
    // - Tay dung yen               : path = 0    => stability = 1
    const netDisplacement = Math.sqrt(netDx * netDx + netDy * netDy);
    const normalizedAvgMovement = normalizedPathLength / validComparisons;
    let consistency = 1.0;
    if (pathLength > 1e-6) {
      consistency = netDisplacement / pathLength;
      if (consistency < 0) consistency = 0;
      else if (consistency > 1) consistency = 1;
    }

    const oscillationRatio = dirTransitions > 0 ? (reversalCount / dirTransitions) : 0;
    const isHighFreqJitter = dirTransitions >= 2 && oscillationRatio >= 0.65 && normalizedAvgMovement >= 0.012;
    let effectiveConsistency = consistency;
    if (!isHighFreqJitter && pathLength > 1e-6) {
      // Smooth curved/oscillatory VSL trajectories stay safely above Gate 3's 0.25 cutoff even at high velocity
      const smoothFloor = mode === 'pov' ? 0.72 : 0.68;
      const smoothVal = smoothFloor * (1 - 0.22 * oscillationRatio);
      if (smoothVal > effectiveConsistency) {
        effectiveConsistency = smoothVal;
      }
    }

    // Do lon chuyen dong (da chuan hoa dt) chi giam nhe (-toi da 50%) - khong loai bo ky hieu nhanh.
    const maxMov = this.config.maxLandmarkMovement > 0.001 ? this.config.maxLandmarkMovement : 0.001;
    let noiseRatio = normalizedAvgMovement / maxMov;
    if (noiseRatio < 0) noiseRatio = 0;
    else if (noiseRatio > 1) noiseRatio = 1;
    const result = effectiveConsistency * (1 - 0.5 * noiseRatio);
    return result < 0 ? 0 : result > 1 ? 1 : result;
  }

  private checkPose(pose: any[] | null): any {
    if (!pose || pose.length < 17) return { detected: false, confidence: 0, keyJointsVisible: 0 };
    let visibleCount = 0;
    let totalConfidence = 0;
    for (let i = 0; i < POSE_KEY_JOINTS.length; i++) {
      const lm = pose[POSE_KEY_JOINTS[i]];
      const visibility = lm ? (lm.visibility !== undefined ? lm.visibility : 1) : 0;
      if (lm && visibility > 0.3) { visibleCount++; totalConfidence += visibility; }
    }
    return { detected: visibleCount >= 4, confidence: visibleCount > 0 ? totalConfidence / visibleCount : 0, keyJointsVisible: visibleCount };
  }

  getConfig() { return { ...this.config, mode: this.mode }; }

  setConfig(config: Partial<FrameQualityCheckerConfig>) {
    this.config = { ...this.config, ...config };
    if (config.mode === 'pov' || config.mode === 'observer') {
      this.mode = config.mode;
    }
    const newCap = Math.max(1, this.config.stabilityWindowSize | 0);
    if (newCap !== this.leftHistory.capacity) {
      this.leftHistory = createRingBuffer(newCap);
      this.rightHistory = createRingBuffer(newCap);
    }
  }

  reset() {
    this.leftHistory.head = 0;
    this.leftHistory.count = 0;
    this.rightHistory.head = 0;
    this.rightHistory.count = 0;
    this.missingLeft = 0;
    this.missingRight = 0;
  }
}

