/**
 * Frame Quality Checker - Types
 */

export interface FrameQualityConfig {
  edgeProximityThreshold: number;
  clothConfusionEnabled: boolean;
  minHandConfidence: number;
  minPoseConfidence: number;
  stabilityWindowSize: number;
  missingFramesTolerance: number;
  maxLandmarkMovement: number;
}

export const DEFAULT_FRAME_QUALITY_CONFIG: FrameQualityConfig = {
  edgeProximityThreshold: 0.08,
  clothConfusionEnabled: true,
  minHandConfidence: 0.35,
  minPoseConfidence: 0.40,
  stabilityWindowSize: 5,
  missingFramesTolerance: 3,
  maxLandmarkMovement: 0.05
};

export interface MediaPipeLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
  presence?: number;
}

export type MediaPipeLandmarks = MediaPipeLandmark[];
export type MediaPipePoseLandmarks = MediaPipeLandmark[];

export interface HandLandmarkHistory {
  landmarks: Array<MediaPipeLandmark[]>;
  timestamps: number[];
}