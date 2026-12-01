/**
 * Quality Gate 3: MediaPipe Quality Control
 */

import { 
  MediaPipeQualityFlags, 
  QualityGate3Result,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';

export class QualityGate3 {
  private thresholds: QT;
  
  constructor(thresholds: Partial<QT> = {}) {
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
  }
  
  evaluate(flags: MediaPipeQualityFlags[]): QualityGate3Result {
    if (flags.length === 0) {
      return {
        passed: false,
        mpQualityStats: {
          handDetectionRate: 0, clothConfusionRate: 0,
          edgeProximityRate: 0, poseDetectionRate: 0,
          landmarkStabilityMean: 0
        },
        flags: [], failedFrames: [], warnings: ['No quality flags']
      };
    }
    
    let handDetected = 0, clothConfusion = 0, edgeProximity = 0, poseDetected = 0;
    let stabilitySum = 0, stabilityCount = 0;
    const failedFrames: number[] = [];
    
    for (const flag of flags) {
      if (flag.leftHand.detected || flag.rightHand.detected) handDetected++;
      if (flag.leftHand.clothConfusion || flag.rightHand.clothConfusion) clothConfusion++;
      if (flag.leftHand.detected && flag.leftHand.edgeProximity > this.thresholds.maxEdgeProximity) edgeProximity++;
      if (flag.rightHand.detected && flag.rightHand.edgeProximity > this.thresholds.maxEdgeProximity) edgeProximity++;
      if (flag.pose.detected) poseDetected++;
      
      if (flag.leftHand.detected) { stabilitySum += flag.leftHand.landmarkStability; stabilityCount++; }
      if (flag.rightHand.detected) { stabilitySum += flag.rightHand.landmarkStability; stabilityCount++; }
      
      const frameFailed = 
        (!flag.leftHand.detected && !flag.rightHand.detected) ||
        flag.leftHand.clothConfusion || flag.rightHand.clothConfusion ||
        (flag.leftHand.detected && flag.leftHand.edgeProximity > this.thresholds.maxEdgeProximity) ||
        (flag.rightHand.detected && flag.rightHand.edgeProximity > this.thresholds.maxEdgeProximity) ||
        (flag.leftHand.detected && flag.leftHand.landmarkStability < this.thresholds.minLandmarkStability) ||
        (flag.rightHand.detected && flag.rightHand.landmarkStability < this.thresholds.minLandmarkStability);
      
      if (frameFailed) failedFrames.push(flag.frameIdx);
    }
    
    const totalFrames = flags.length;
    const mpQualityStats = {
      handDetectionRate: totalFrames > 0 ? handDetected / totalFrames : 0,
      clothConfusionRate: totalFrames > 0 ? clothConfusion / totalFrames : 0,
      edgeProximityRate: totalFrames > 0 ? edgeProximity / totalFrames : 0,
      poseDetectionRate: totalFrames > 0 ? poseDetected / totalFrames : 0,
      landmarkStabilityMean: stabilityCount > 0 ? stabilitySum / stabilityCount : 0
    };
    
    const warnings: string[] = [];
    if (mpQualityStats.handDetectionRate < this.thresholds.minHandDetectionRate) {
      warnings.push(`Hand detection ${(mpQualityStats.handDetectionRate*100).toFixed(1)}% < ${(this.thresholds.minHandDetectionRate*100).toFixed(1)}%`);
    }
    if (mpQualityStats.clothConfusionRate > this.thresholds.maxClothConfusionRate) {
      warnings.push(`Cloth confusion ${(mpQualityStats.clothConfusionRate*100).toFixed(1)}% > ${(this.thresholds.maxClothConfusionRate*100).toFixed(1)}%`);
    }
    if (mpQualityStats.edgeProximityRate > this.thresholds.maxEdgeProximityRate) {
      warnings.push(`Edge proximity ${(mpQualityStats.edgeProximityRate*100).toFixed(1)}% > ${(this.thresholds.maxEdgeProximityRate*100).toFixed(1)}%`);
    }
    if (mpQualityStats.poseDetectionRate < this.thresholds.minPoseDetectionRate) {
      warnings.push(`Pose detection ${(mpQualityStats.poseDetectionRate*100).toFixed(1)}% < ${(this.thresholds.minPoseDetectionRate*100).toFixed(1)}%`);
    }
    if (mpQualityStats.landmarkStabilityMean < this.thresholds.minLandmarkStability) {
      warnings.push(`Landmark stability ${mpQualityStats.landmarkStabilityMean.toFixed(3)} < ${this.thresholds.minLandmarkStability}`);
    }
    
    return {
      passed: warnings.length === 0,
      mpQualityStats: {
        handDetectionRate: mpQualityStats.handDetectionRate,
        clothConfusionRate: mpQualityStats.clothConfusionRate,
        edgeProximityRate: mpQualityStats.edgeProximityRate,
        poseDetectionRate: mpQualityStats.poseDetectionRate,
        landmarkStabilityMean: mpQualityStats.landmarkStabilityMean
      },
      flags, failedFrames, warnings
    };
  }
}