/**
 * Quality Gates Framework - 4 Cổng Kiểm Soát Cho AI Đánh Giá Nội Bộ
 * Types và Interfaces
 */

export interface SignerIndependentSplit {
  trainSigners: string[];
  valSigners: string[];
  testSigners: string[];
  signerMetadata: Map<string, {dialect: string, videos: number, glossCoverage: number}>;
}

export interface PerClassMetrics {
  label: string;
  top1: number;
  top5: number;
  precision: number;
  recall: number;
  f1: number;
  support: number;
  confusionWith: Map<string, number>;
}

export interface MediaPipeQualityFlags {
  frameIdx: number;
  timestamp: number;
  leftHand: HandQualityFlags;
  rightHand: HandQualityFlags;
  pose: PoseQualityFlags;
  overallQuality: number;
}

export interface HandQualityFlags {
  detected: boolean;
  confidence: number;
  edgeProximity: number;
  clothConfusion: boolean;
  landmarkStability: number;
  missingFrames: number;
}

export interface PoseQualityFlags {
  detected: boolean;
  confidence: number;
  keyJointsVisible: number;
}

export interface QualityGate1Result {
  passed: boolean;
  signerIndependentSplit: SignerIndependentSplit;
  perClassMetrics: PerClassMetrics[];
  balancedAccuracy: number;
  macroF1: number;
  confusionMatrix: number[][];
  top1Accuracy: number;
  top5Accuracy: number;
  warnings: string[];
}

export interface QualityGate2Result {
  passed: boolean;
  trainLossCurve: number[];
  valLossCurve: number[];
  perClassAcc: PerClassMetrics[];
  earlyStoppingTriggered: boolean;
  overfittingGap: number;
  converged: boolean;
  warnings: string[];
}

export interface QualityGate3Result {
  passed: boolean;
  mpQualityStats: {
    handDetectionRate: number;
    clothConfusionRate: number;
    edgeProximityRate: number;
    poseDetectionRate: number;
    landmarkStabilityMean: number;
  };
  flags: MediaPipeQualityFlags[];
  failedFrames: number[];
  warnings: string[];
}

export interface QualityGate4Result {
  passed: boolean;
  dtwMje: number;
  pck: number;
  pckThreshold: number;
  jerk: number;
  ldlv: number;
  backTranslationBleu: number;
  backTranslationWer: number;
  fid: number;
  diversity: number;
  multimodality: number;
  humanEvaluation?: {
    naturalness: number;
    correctness: number;
    dialect: string;
    evaluatorId: string;
  };
  warnings: string[];
}

export interface QualityGateThresholds {
  minBalancedAccuracy: number;
  minMacroF1: number;
  minTop1Accuracy: number;
  minTop5Accuracy: number;
  maxConfusionPairRate: number;
  maxOverfittingGap: number;
  minValLossImprovement: number;
  patienceEpochs: number;
  minHandDetectionRate: number;
  maxClothConfusionRate: number;
  maxEdgeProximityRate: number;
  maxEdgeProximity: number;
  minPoseDetectionRate: number;
  minLandmarkStability: number;
  maxDtwMje: number;
  minPck: number;
  pckThreshold: number;
  maxJerk: number;
  maxLdlv: number;
  minBackTranslationBleu: number;
  maxBackTranslationWer: number;
  maxFid: number;
  minDiversityRatio: number;
  minHumanNaturalness: number;
}

export const DEFAULT_QUALITY_THRESHOLDS: QualityGateThresholds = {
  minBalancedAccuracy: 0.80,
  minMacroF1: 0.75,
  minTop1Accuracy: 0.85,
  minTop5Accuracy: 0.95,
  maxConfusionPairRate: 0.10,
  maxOverfittingGap: 0.10,
  minValLossImprovement: 0.001,
  patienceEpochs: 10,
  minHandDetectionRate: 0.95,
  maxClothConfusionRate: 0.05,
  maxEdgeProximityRate: 0.10,
  maxEdgeProximity: 0.80,
  minPoseDetectionRate: 0.90,
  minLandmarkStability: 0.85,
  maxDtwMje: 0.10,
  minPck: 0.90,
  pckThreshold: 0.2,
  maxJerk: 50.0,
  maxLdlv: -2.0,
  minBackTranslationBleu: 20.0,
  maxBackTranslationWer: 40.0,
  maxFid: 50.0,
  minDiversityRatio: 0.9,
  minHumanNaturalness: 4.0,
};