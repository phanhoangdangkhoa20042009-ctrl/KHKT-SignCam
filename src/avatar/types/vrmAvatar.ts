/**
 * VRM Avatar System Types
 * Type definitions for VRM humanoid avatar with VSL (Vietnamese Sign Language) support
 */

import type * as THREE from 'three';

export interface VRMAvatarConfig {
  modelUrl: string;
  targetFPS: number;
  enableHands: boolean;
  enableFace: boolean;
  enableBlink: boolean;
  enableBreathing: boolean;
  handJointCount: number;
  kalidokitSmoothing: number;
}

export interface VSLPoseMapping {
  poseKey: string;
  vrmAnimationClipName?: string;
  kalidokitTargetPose?: KalidoKitPose;
  handPoseOverrides?: HandPoseData;
  facialExpression?: FacialExpressionData;
  duration: number;
  loop: boolean;
}

export interface HandPoseData {
  left: FingerJointData[];
  right: FingerJointData[];
}

export interface FingerJointData {
  jointName: string;
  rotation: [number, number, number];
}

export interface FacialExpressionData {
  blinkLeft: number;
  blinkRight: number;
  smile: number;
  mouthOpen: number;
  mouthForm: string;
  browInnerUp: number;
  browOuterUp: number;
}

export interface KalidoKitPose {
  hips?: THREE.Vector3;
  spine?: THREE.Quaternion;
  chest?: THREE.Quaternion;
  neck?: THREE.Quaternion;
  head?: THREE.Quaternion;
  leftShoulder?: THREE.Quaternion;
  leftUpperArm?: THREE.Quaternion;
  leftLowerArm?: THREE.Quaternion;
  leftHand?: THREE.Quaternion;
  rightShoulder?: THREE.Quaternion;
  rightUpperArm?: THREE.Quaternion;
  rightLowerArm?: THREE.Quaternion;
  rightHand?: THREE.Quaternion;
  leftHandFingers?: Map<string, THREE.Quaternion>;
  rightHandFingers?: Map<string, THREE.Quaternion>;
}

export interface MediaPipeHolisticLandmarks {
  pose?: MediaPipeLandmark[];
  leftHand?: MediaPipeLandmark[];
  rightHand?: MediaPipeLandmark[];
  face?: MediaPipeLandmark[];
}

export interface MediaPipeLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface MediaPipeFaceLandmarks {
  landmarks: MediaPipeLandmark[];
  blendshapes?: MediaPipeBlendshape[];
}

export interface MediaPipeBlendshape {
  index: number;
  score: number;
  categoryName: string;
}

export interface IVRMAvatarEngine {
  loadModel(config: VRMAvatarConfig): Promise<void>;
  playPose(poseKey: string): void;
  playSequence(tokens: string[], onWordChange?: (poseKey: string, idx: number, total: number) => void, onComplete?: () => void): void;
  setSpeed(multiplier: number): void;
  pause(): void;
  resume(): void;
  stop(): void;
  destroy(): void;
  resize(width: number, height: number): void;
  onFrameChange?: (poseKey: string, progress: number) => void;
  update(deltaTime: number): void;
}

export interface VRMModelLoadResult {
  vrm: any;
  scene: any;
  animations: any[];
  humanoid: any;
}

export const DEFAULT_VRM_CONFIG: VRMAvatarConfig = {
  modelUrl: '/models/avatar/vrm/base.vrm',
  targetFPS: 60,
  enableHands: true,
  enableFace: true,
  enableBlink: true,
  enableBreathing: true,
  handJointCount: 21,
  kalidokitSmoothing: 0.3,
};

export const VRM_HUMANOID_BONE_NAMES = {
  hips: 'hips',
  spine: 'spine',
  chest: 'chest',
  upperChest: 'upperChest',
  neck: 'neck',
  head: 'head',
  leftShoulder: 'leftShoulder',
  leftUpperArm: 'leftUpperArm',
  leftLowerArm: 'leftLowerArm',
  leftHand: 'leftHand',
  rightShoulder: 'rightShoulder',
  rightUpperArm: 'rightUpperArm',
  rightLowerArm: 'rightLowerArm',
  rightHand: 'rightHand',
  leftThumbProximal: 'leftThumbProximal',
  leftThumbIntermediate: 'leftThumbIntermediate',
  leftThumbDistal: 'leftThumbDistal',
  leftIndexProximal: 'leftIndexProximal',
  leftIndexIntermediate: 'leftIndexIntermediate',
  leftIndexDistal: 'leftIndexDistal',
  leftMiddleProximal: 'leftMiddleProximal',
  leftMiddleIntermediate: 'leftMiddleIntermediate',
  leftMiddleDistal: 'leftMiddleDistal',
  leftRingProximal: 'leftRingProximal',
  leftRingIntermediate: 'leftRingIntermediate',
  leftRingDistal: 'leftRingDistal',
  leftLittleProximal: 'leftLittleProximal',
  leftLittleIntermediate: 'leftLittleIntermediate',
  leftLittleDistal: 'leftLittleDistal',
  rightThumbProximal: 'rightThumbProximal',
  rightThumbIntermediate: 'rightThumbIntermediate',
  rightThumbDistal: 'rightThumbDistal',
  rightIndexProximal: 'rightIndexProximal',
  rightIndexIntermediate: 'rightIndexIntermediate',
  rightIndexDistal: 'rightIndexDistal',
  rightMiddleProximal: 'rightMiddleProximal',
  rightMiddleIntermediate: 'rightMiddleIntermediate',
  rightMiddleDistal: 'rightMiddleDistal',
  rightRingProximal: 'rightRingProximal',
  rightRingIntermediate: 'rightRingIntermediate',
  rightRingDistal: 'rightRingDistal',
  rightLittleProximal: 'rightLittleProximal',
  rightLittleIntermediate: 'rightLittleIntermediate',
  rightLittleDistal: 'rightLittleDistal',
};

export const VRM_HAND_FINGER_NAMES = [
  'Thumb',
  'Index',
  'Middle',
  'Ring',
  'Little',
] as const;

export const VRM_FINGER_PHALANGES = [
  'Proximal',
  'Intermediate',
  'Distal',
] as const;

export type HandSide = 'left' | 'right';
export type FingerName = typeof VRM_HAND_FINGER_NAMES[number];
export type PhalanxName = typeof VRM_FINGER_PHALANGES[number];