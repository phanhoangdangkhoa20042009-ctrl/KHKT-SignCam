/**
 * Quality Gate 4: Robot 3D Validation (Back-Translation + Motion Quality + Kinematic Biomechanics)
 */

import {
  QualityGate4Result,
  QualityGateThresholds as QT,
  DEFAULT_QUALITY_THRESHOLDS
} from './qualityGates.js';

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

export interface QuatLike {
  x: number;
  y: number;
  z: number;
  w: number;
}

export interface KinematicPoseSample {
  poseKey: string;
  phase: number;
  rightWrist: Vec3Like;
  leftWrist: Vec3Like;
  rightElbowRot: Vec3Like;
  leftElbowRot: Vec3Like;
  rightWristRot: Vec3Like;
  leftWristRot: Vec3Like;
  rightPalmNormal: Vec3Like;
  leftPalmNormal?: Vec3Like;
  rightElbowFlexionDeg: number;
  leftElbowFlexionDeg?: number;
  jointQuaternions?: QuatLike[];
  jointPositions?: Vec3Like[];
  requiresViewerFacingPalm?: boolean;
  isRaisedSign?: boolean;
}

export interface KinematicGate4Thresholds {
  maxAbsElbowZ: number;
  maxAbsWristX: number;
  maxAbsWristZ: number;
  minViewerPalmNormalZ: number;
  minRaisedElbowFlexDeg: number;
  maxRaisedElbowFlexDeg: number;
  minWristZ: number;
}

export interface KinematicGate4Result {
  passed: boolean;
  totalSamples: number;
  nanCount: number;
  elbowZViolations: string[];
  wristXViolations: string[];
  wristZViolations: string[];
  palmNormalViolations: string[];
  elbowFlexViolations: string[];
  torsoClipViolations: string[];
  meanJerk: number;
  ldlv: number;
  warnings: string[];
}

export const DEFAULT_KINEMATIC_GATE4_THRESHOLDS: KinematicGate4Thresholds = {
  maxAbsElbowZ: 1e-3,
  maxAbsWristX: 1.25,
  maxAbsWristZ: 0.60,
  minViewerPalmNormalZ: 0.25,
  minRaisedElbowFlexDeg: 25,
  maxRaisedElbowFlexDeg: 145,
  minWristZ: 0.12
};

function isFiniteVec3(v: Vec3Like | undefined | null): boolean {
  return Boolean(v) && Number.isFinite(v!.x) && Number.isFinite(v!.y) && Number.isFinite(v!.z);
}

function isFiniteQuat(q: QuatLike | undefined | null): boolean {
  return Boolean(q) && Number.isFinite(q!.x) && Number.isFinite(q!.y) && Number.isFinite(q!.z) && Number.isFinite(q!.w);
}

/**
 * Tính độ mượt quỹ đạo 3D thực tế (Mean Jerk & Log Dimensionless Jerk - LDLJV) từ chuỗi vị trí cổ tay.
 */
export function computeTrajectorySmoothness(positions: Vec3Like[], dt: number): { meanJerk: number; ldlv: number } {
  if (!Array.isArray(positions) || positions.length < 4 || !Number.isFinite(dt) || dt <= 0) {
    return { meanJerk: 0, ldlv: -10 };
  }

  const vel: Vec3Like[] = [];
  for (let i = 1; i < positions.length; i++) {
    vel.push({
      x: (positions[i].x - positions[i - 1].x) / dt,
      y: (positions[i].y - positions[i - 1].y) / dt,
      z: (positions[i].z - positions[i - 1].z) / dt
    });
  }

  const acc: Vec3Like[] = [];
  for (let i = 1; i < vel.length; i++) {
    acc.push({
      x: (vel[i].x - vel[i - 1].x) / dt,
      y: (vel[i].y - vel[i - 1].y) / dt,
      z: (vel[i].z - vel[i - 1].z) / dt
    });
  }

  let jerkMagSum = 0;
  let jerkSqIntegral = 0;
  let jerkCount = 0;
  for (let i = 1; i < acc.length; i++) {
    const jx = (acc[i].x - acc[i - 1].x) / dt;
    const jy = (acc[i].y - acc[i - 1].y) / dt;
    const jz = (acc[i].z - acc[i - 1].z) / dt;
    const sq = jx * jx + jy * jy + jz * jz;
    jerkMagSum += Math.sqrt(sq);
    jerkSqIntegral += sq * dt;
    jerkCount++;
  }

  const meanJerk = jerkCount > 0 ? jerkMagSum / jerkCount : 0;
  let peakSpeed = 0;
  for (const v of vel) {
    const sp = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    if (sp > peakSpeed) peakSpeed = sp;
  }
  const duration = (positions.length - 1) * dt;
  const denom = Math.max(1e-6, peakSpeed * peakSpeed);
  const dimensionlessJerk = (duration * duration * duration / denom) * jerkSqIntegral;
  const ldlv = dimensionlessJerk > 1e-9 ? -Math.log(dimensionlessJerk) : -10;

  return { meanJerk, ldlv };
}

export class QualityGate4 {
  private thresholds: QT;
  private kinematicThresholds: KinematicGate4Thresholds;

  constructor(thresholds: Partial<QT> = {}, kinematicThresholds: Partial<KinematicGate4Thresholds> = {}) {
    this.thresholds = { ...DEFAULT_QUALITY_THRESHOLDS, ...thresholds };
    this.kinematicThresholds = { ...DEFAULT_KINEMATIC_GATE4_THRESHOLDS, ...kinematicThresholds };
  }

  evaluate(
    dtwMje: number, pck: number, jerk: number, ldlv: number,
    backTranslationBleu: number, backTranslationWer: number,
    fid: number, diversity: number, multimodality: number,
    humanEvaluation?: { naturalness: number; correctness: number; dialect: string; evaluatorId: string }
  ): QualityGate4Result {
    const warnings: string[] = [];

    if (dtwMje > this.thresholds.maxDtwMje) warnings.push(`DTW-MJE ${dtwMje.toFixed(4)} > ${this.thresholds.maxDtwMje}`);
    if (pck < this.thresholds.minPck) warnings.push(`PCK@${this.thresholds.pckThreshold} ${(pck*100).toFixed(1)}% < ${(this.thresholds.minPck*100).toFixed(1)}%`);
    if (jerk > this.thresholds.maxJerk) warnings.push(`Jerk ${jerk.toFixed(2)} > ${this.thresholds.maxJerk}`);
    if (ldlv > this.thresholds.maxLdlv) warnings.push(`LDLJV ${ldlv.toFixed(2)} > ${this.thresholds.maxLdlv}`);
    if (backTranslationBleu < this.thresholds.minBackTranslationBleu) warnings.push(`BT-BLEU ${backTranslationBleu.toFixed(2)} < ${this.thresholds.minBackTranslationBleu}`);
    if (backTranslationWer > this.thresholds.maxBackTranslationWer) warnings.push(`BT-WER ${backTranslationWer.toFixed(1)}% > ${this.thresholds.maxBackTranslationWer}%`);
    if (fid > this.thresholds.maxFid) warnings.push(`FID ${fid.toFixed(2)} > ${this.thresholds.maxFid}`);
    if (diversity < this.thresholds.minDiversityRatio) warnings.push(`Diversity ${diversity.toFixed(2)} < ${this.thresholds.minDiversityRatio}`);
    if (humanEvaluation && humanEvaluation.naturalness < this.thresholds.minHumanNaturalness) {
      warnings.push(`Naturalness ${humanEvaluation.naturalness}/5 < ${this.thresholds.minHumanNaturalness}`);
    }

    return {
      passed: warnings.length === 0,
      dtwMje, pck, pckThreshold: this.thresholds.pckThreshold,
      jerk, ldlv, backTranslationBleu, backTranslationWer,
      fid, diversity, multimodality, humanEvaluation, warnings
    };
  }

  evaluateKinematics(
    samples: KinematicPoseSample[],
    overrides: Partial<KinematicGate4Thresholds> = {},
    trajectory?: { positions: Vec3Like[]; dt: number }
  ): KinematicGate4Result {
    const th: KinematicGate4Thresholds = { ...this.kinematicThresholds, ...overrides };
    let nanCount = 0;
    const elbowZViolations: string[] = [];
    const wristXViolations: string[] = [];
    const wristZViolations: string[] = [];
    const palmNormalViolations: string[] = [];
    const elbowFlexViolations: string[] = [];
    const torsoClipViolations: string[] = [];

    for (const s of samples) {
      const tag = `${s.poseKey}@${s.phase.toFixed(2)}`;

      const vecs = [
        s.rightWrist, s.leftWrist, s.rightElbowRot, s.leftElbowRot,
        s.rightWristRot, s.leftWristRot, s.rightPalmNormal,
        ...(s.leftPalmNormal ? [s.leftPalmNormal] : []),
        ...(s.jointPositions || [])
      ];
      for (const v of vecs) {
        if (!isFiniteVec3(v)) nanCount++;
      }
      for (const q of s.jointQuaternions || []) {
        if (!isFiniteQuat(q)) nanCount++;
      }
      if (!Number.isFinite(s.rightElbowFlexionDeg)) nanCount++;

      if (Math.abs(s.rightElbowRot.z) >= th.maxAbsElbowZ) {
        elbowZViolations.push(`${tag} R.elbow.z=${s.rightElbowRot.z.toFixed(4)}`);
      }
      if (Math.abs(s.leftElbowRot.z) >= th.maxAbsElbowZ) {
        elbowZViolations.push(`${tag} L.elbow.z=${s.leftElbowRot.z.toFixed(4)}`);
      }

      if (Math.abs(s.rightWristRot.x) > th.maxAbsWristX) {
        wristXViolations.push(`${tag} R.wrist.x=${s.rightWristRot.x.toFixed(3)}`);
      }
      if (Math.abs(s.leftWristRot.x) > th.maxAbsWristX) {
        wristXViolations.push(`${tag} L.wrist.x=${s.leftWristRot.x.toFixed(3)}`);
      }

      if (Math.abs(s.rightWristRot.z) > th.maxAbsWristZ) {
        wristZViolations.push(`${tag} R.wrist.z=${s.rightWristRot.z.toFixed(3)}`);
      }
      if (Math.abs(s.leftWristRot.z) > th.maxAbsWristZ) {
        wristZViolations.push(`${tag} L.wrist.z=${s.leftWristRot.z.toFixed(3)}`);
      }

      if (s.rightWrist.z <= th.minWristZ) {
        torsoClipViolations.push(`${tag} R.wrist.z=${s.rightWrist.z.toFixed(3)}`);
      }
      if (s.leftWrist.z <= th.minWristZ) {
        torsoClipViolations.push(`${tag} L.wrist.z=${s.leftWrist.z.toFixed(3)}`);
      }

      if (s.requiresViewerFacingPalm && s.rightPalmNormal.z <= th.minViewerPalmNormalZ) {
        palmNormalViolations.push(`${tag} palmNormal.z=${s.rightPalmNormal.z.toFixed(3)} <= ${th.minViewerPalmNormalZ}`);
      }

      if (
        s.isRaisedSign &&
        (s.rightElbowFlexionDeg < th.minRaisedElbowFlexDeg || s.rightElbowFlexionDeg > th.maxRaisedElbowFlexDeg)
      ) {
        elbowFlexViolations.push(`${tag} elbowFlex=${s.rightElbowFlexionDeg.toFixed(1)}deg`);
      }
    }

    const smoothness = trajectory
      ? computeTrajectorySmoothness(trajectory.positions, trajectory.dt)
      : { meanJerk: 0, ldlv: -10 };

    const warnings: string[] = [];
    if (nanCount > 0) warnings.push(`NaN/non-finite joint values detected: ${nanCount}`);
    if (elbowZViolations.length > 0) warnings.push(`Sideways elbow.z violations (${elbowZViolations.length}): ${elbowZViolations.slice(0, 5).join(', ')}`);
    if (wristXViolations.length > 0) warnings.push(`Broken wrist.x violations (${wristXViolations.length}): ${wristXViolations.slice(0, 5).join(', ')}`);
    if (wristZViolations.length > 0) warnings.push(`Extreme wrist.z violations (${wristZViolations.length}): ${wristZViolations.slice(0, 5).join(', ')}`);
    if (palmNormalViolations.length > 0) warnings.push(`Backward palmNormal.z violations (${palmNormalViolations.length}): ${palmNormalViolations.slice(0, 5).join(', ')}`);
    if (elbowFlexViolations.length > 0) warnings.push(`Raised elbow flexion out of [${th.minRaisedElbowFlexDeg}°, ${th.maxRaisedElbowFlexDeg}°] (${elbowFlexViolations.length}): ${elbowFlexViolations.slice(0, 5).join(', ')}`);
    if (torsoClipViolations.length > 0) warnings.push(`Torso clipping violations (${torsoClipViolations.length}): ${torsoClipViolations.slice(0, 5).join(', ')}`);

    return {
      passed: warnings.length === 0,
      totalSamples: samples.length,
      nanCount,
      elbowZViolations,
      wristXViolations,
      wristZViolations,
      palmNormalViolations,
      elbowFlexViolations,
      torsoClipViolations,
      meanJerk: smoothness.meanJerk,
      ldlv: smoothness.ldlv,
      warnings
    };
  }
}