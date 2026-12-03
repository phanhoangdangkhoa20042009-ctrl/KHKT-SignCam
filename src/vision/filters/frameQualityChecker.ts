/**
 * Frame Quality Checker - Minimal Core
 */

import { FrameQualityConfig, DEFAULT_FRAME_QUALITY_CONFIG } from './frameQualityTypes.js';
import { MediaPipeQualityFlags } from '../../recognition/evaluation/qualityGates.js';

export class FrameQualityChecker {
  private config: FrameQualityConfig;
  private handHistory: Map<'left' | 'right', { landmarks: any[]; timestamps: number[] }> = new Map();
  private missingFrames: Map<'left' | 'right', number> = new Map();
  
  constructor(config: Partial<FrameQualityConfig> = {}) {
    this.config = { ...DEFAULT_FRAME_QUALITY_CONFIG, ...config };
    this.handHistory.set('left', { landmarks: [], timestamps: [] });
    this.handHistory.set('right', { landmarks: [], timestamps: [] });
    this.missingFrames.set('left', 0);
    this.missingFrames.set('right', 0);
  }
  
  checkFrame(
    frameIdx: number, timestamp: number,
    leftHand: any[] | null, rightHand: any[] | null,
    pose: any[] | null, imageWidth: number, imageHeight: number
  ): MediaPipeQualityFlags {
    this.updateHistory('left', leftHand, timestamp);
    this.updateHistory('right', rightHand, timestamp);
    
    this.missingFrames.set('left', leftHand ? 0 : (this.missingFrames.get('left') || 0) + 1);
    this.missingFrames.set('right', rightHand ? 0 : (this.missingFrames.get('right') || 0) + 1);
    
    const leftFlags = this.checkHand('left', leftHand);
    const rightFlags = this.checkHand('right', rightHand);
    const poseFlags = this.checkPose(pose);
    
    // Chat luong tong chi tinh tren CAC TAY THUC SU PHAT HIEN.
    // (Truoc day lay min() voi tay khong phat hien -> luon = 0, gay fail o moi frame.)
    const detectedHandQualities = [leftFlags, rightFlags]
      .filter((f) => f.detected)
      .map((f) => f.landmarkStability);
    const overallQuality = detectedHandQualities.length > 0
      ? Math.min(...detectedHandQualities)
      : 0;
    
    return { frameIdx, timestamp, leftHand: leftFlags, rightHand: rightFlags, pose: poseFlags, overallQuality };
  }
  
  private updateHistory(side: 'left' | 'right', landmarks: any[] | null, timestamp: number) {
    const history = this.handHistory.get(side)!;
    if (landmarks) {
      history.landmarks.push(landmarks);
      history.timestamps.push(timestamp);
      if (history.landmarks.length > this.config.stabilityWindowSize) {
        history.landmarks.shift(); history.timestamps.shift();
      }
    }
  }
  
  private checkHand(side: 'left' | 'right', landmarks: any[] | null): any {
    const missingFrames = this.missingFrames.get(side) || 0;
    if (!landmarks || landmarks.length < 21) {
      return { detected: false, confidence: 0, edgeProximity: 1, clothConfusion: false, landmarkStability: 0, missingFrames };
    }
    const validLandmarks = landmarks.filter(l => l.visibility !== undefined ? l.visibility > 0.3 : true);
    const confidence = validLandmarks.length / 21;
    if (confidence < this.config.minHandConfidence) {
      return { detected: false, confidence, edgeProximity: 1, clothConfusion: false, landmarkStability: 0, missingFrames };
    }
    const wrist = landmarks[0];
    // edgeProximity: 0 = tay xa mep khung hinh, 1 = tay ap sat mep.
    // Cong thuc cu bi dao nguoc (tay o giua khung lai ra 1.0 = "sat mep").
    const distanceToEdge = Math.min(wrist.x, 1 - wrist.x, wrist.y, 1 - wrist.y); // 0 at edge, 0.5 at center
    const edgeThreshold = Math.max(0.01, this.config.edgeProximityThreshold);
    const edgeProximity = Math.max(0, Math.min(1, 1 - distanceToEdge / edgeThreshold)); // FIXED: 1 = at edge, 0 = center
    const clothConfusion = this.config.clothConfusionEnabled
      ? this.detectClothConfusion(landmarks)
      : false;
    const stability = this.computeStability(side);
    return { detected: true, confidence, edgeProximity, clothConfusion, landmarkStability: stability, missingFrames: 0 };
  }
  
  private detectClothConfusion(landmarks: any[]): boolean {
    const fingertips = [4, 8, 12, 16, 20];
    const wrist = landmarks[0];
    let closeCount = 0;
    for (const tipIdx of fingertips) {
      const tip = landmarks[tipIdx];
      const dist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
      if (dist < 0.05) closeCount++;
    }
    // Do dai long ban tay (wrist -> MCP giua). Nam tay hop le van giu ~0.08-0.12;
    // tay bi vai che thi toan bo landmark co lai sat nhau (palmLength rat nho).
    const palmLength = Math.hypot(landmarks[9].x - wrist.x, landmarks[9].y - wrist.y);
    if (closeCount >= 3 && palmLength < 0.035) return true;
    
    const fingerBases = [1, 5, 9, 13, 17];
    let unnaturalAngles = 0;
    for (let i = 0; i < 5; i++) {
      const mcp = landmarks[fingerBases[i]];
      const pip = landmarks[fingerBases[i] + 1];
      const dip = landmarks[fingerBases[i] + 2];
      const tip = landmarks[fingertips[i]];
      if (!mcp || !pip || !dip || !tip) continue;
      const v1 = { x: mcp.x - pip.x, y: mcp.y - pip.y };
      const v2 = { x: dip.x - pip.x, y: dip.y - pip.y };
      const dot = v1.x * v2.x + v1.y * v2.y;
      const mag1 = Math.hypot(v1.x, v1.y);
      const mag2 = Math.hypot(v2.x, v2.y);
      if (mag1 > 0 && mag2 > 0) {
        const cosAngle = dot / (mag1 * mag2);
        const angle = Math.acos(Math.max(-1, Math.min(1, cosAngle)));
        if (angle > 2.8) unnaturalAngles++;
      }
    }
    return unnaturalAngles >= 3 && palmLength < 0.06;
  }
  
  private computeStability(side: 'left' | 'right'): number {
    const history = this.handHistory.get(side)!;
    if (history.landmarks.length < 2) return 1.0;
    const keyIndices = [0, 4, 8, 12, 16, 20];
    let pathLength = 0;
    let netDx = 0;
    let netDy = 0;
    let validComparisons = 0;
    for (let i = 1; i < history.landmarks.length; i++) {
      const prev = history.landmarks[i - 1];
      const curr = history.landmarks[i];
      for (const idx of keyIndices) {
        if (prev[idx] && curr[idx]) {
          const dx = curr[idx].x - prev[idx].x;
          const dy = curr[idx].y - prev[idx].y;
          pathLength += Math.hypot(dx, dy);
          netDx += dx;
          netDy += dy;
          validComparisons++;
        }
      }
    }
    if (validComparisons === 0) return 1.0;
    // Do "tinh nhat quan" cua chuyen dong: do lech thuan (net) chia cho do dai duong di (path).
    // - Tay chay NHANH deu huong  : net ~ path  => stability cao (khong phai nhieu, van la ky hieu hop le)
    // - Tay RUNG don (dao huong)   : net ~ 0     => stability thap  (nhieu tracking -> phai chan)
    // - Tay dung yen               : path = 0    => stability = 1
    const netDisplacement = Math.hypot(netDx, netDy);
    const avgMovement = pathLength / validComparisons;
    const consistency = pathLength > 1e-6
      ? Math.max(0, Math.min(1, netDisplacement / pathLength))
      : 1.0;
    // Do lon chuyen dong chi giam nhe (-toi da 50%) - khong loai bo ky hieu nhanh.
    const noiseRatio = Math.max(0, Math.min(1, avgMovement / Math.max(0.001, this.config.maxLandmarkMovement)));
    return Math.max(0, Math.min(1, consistency * (1 - 0.5 * noiseRatio)));
  }
  
  private checkPose(pose: any[] | null): any {
    if (!pose || pose.length < 17) return { detected: false, confidence: 0, keyJointsVisible: 0 };
    const keyJoints = [11, 12, 13, 14, 15, 16];
    let visibleCount = 0, totalConfidence = 0;
    for (const idx of keyJoints) {
      const lm = pose[idx];
      const visibility = lm ? (lm.visibility !== undefined ? lm.visibility : 1) : 0;
      if (lm && visibility > 0.3) { visibleCount++; totalConfidence += visibility; }
    }
    return { detected: visibleCount >= 4, confidence: visibleCount > 0 ? totalConfidence / visibleCount : 0, keyJointsVisible: visibleCount };
  }
  
  getConfig() { return { ...this.config }; }
  setConfig(config: Partial<any>) { this.config = { ...this.config, ...config }; }
  reset() {
    this.handHistory.get('left')!.landmarks = [];
    this.handHistory.get('left')!.timestamps = [];
    this.handHistory.get('right')!.landmarks = [];
    this.handHistory.get('right')!.timestamps = [];
    this.missingFrames.set('left', 0);
    this.missingFrames.set('right', 0);
  }
}

