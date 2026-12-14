import { describe, it, expect } from 'vitest';
import {
  DEFAULT_VIEWPOINT_OPTS,
  CANONICAL_OBSERVER_SHOULDERS,
  getObserverToPovMatrix,
  observerToPovPoint,
  povToObserverPoint,
  transformHandLandmarks,
  transformPoseLandmarks,
  observerToPovTransform,
  povToObserverTransform,
  reconstructObserverArmFromPovHand,
  povToObserverFrameVector162,
  observerToPovFrameVector162,
  convertObserverSequenceToPov,
  convertPovHandsSequenceToObserver162
} from '@/recognition/features/viewpointTransform.js';
import { extractPovArm, extractPovFrameVector } from '@/recognition/features/povFeatures.js';
import { extractObserverArm, extractObserverFrameVector } from '@/recognition/features/observerFeatures.js';
import { dist3D, angle3D } from '@/recognition/features/geometry.js';
import { DtwGestureClassifier, computeDtwDistance } from '@/recognition/dtwClassifier.js';
import { PovPipeline } from '@/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '@/recognition/pipelines/observerPipeline.js';

function det3x3(m) {
  return (
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6])
  );
}

function signedVolume(a, b, c, d) {
  const ab = [b.x - a.x, b.y - a.y, (b.z || 0) - (a.z || 0)];
  const ac = [c.x - a.x, c.y - a.y, (c.z || 0) - (a.z || 0)];
  const ad = [d.x - a.x, d.y - a.y, (d.z || 0) - (a.z || 0)];
  const cx = ab[1] * ac[2] - ab[2] * ac[1];
  const cy = ab[2] * ac[0] - ab[0] * ac[2];
  const cz = ab[0] * ac[1] - ab[1] * ac[0];
  return (cx * ad[0] + cy * ad[1] + cz * ad[2]) / 6;
}

function makeObserverHand(wx, wy, wz = -0.08, isRight = true, shape = 'OPEN_PALM') {
  const palmScale = 0.09;
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: wz };

  // Trong góc nhìn Observer (nhìn thẳng mặt người ký):
  // Tay phải (x < 0.5) có ngón cái hướng vào trong (+X); tay trái (x > 0.5) hướng vào trong (-X)
  const thumbSign = isRight ? 1 : -1;
  const tips = shape === 'FIST'
    ? [1.05, 0.85, 0.85, 0.85, 0.85]
    : [1.30, 1.65, 1.75, 1.55, 1.40];

  const specs = [
    [0.32 * thumbSign, -0.24, 0.50 * thumbSign, -0.82, -0.18],  // Thumb (1..4)
    [0.24 * thumbSign, -0.92, 0.10 * thumbSign, -0.98, -0.06],  // Index (5..8)
    [0.00,             -1.00, 0.00,             -1.00, -0.02],  // Middle (9..12)
    [-0.22 * thumbSign,-0.94,-0.08 * thumbSign, -0.98,  0.03],  // Ring (13..16)
    [-0.44 * thumbSign,-0.84,-0.16 * thumbSign, -0.96,  0.08]   // Pinky (17..20)
  ];

  for (let f = 0; f < 5; f++) {
    const [bx, by, dx, dy, dz] = specs[f];
    const tipRatio = tips[f];
    const isCurled = tipRatio < 1.05;
    const mcpX = wx + bx * palmScale;
    const mcpY = wy + by * palmScale;
    const mcpZ = wz + dz * palmScale;
    const mcpDist = Math.hypot(bx, by, dz);

    for (let k = 0; k < 4; k++) {
      const idx = 1 + f * 4 + k;
      if (k === 0) {
        pts[idx] = { x: mcpX, y: mcpY, z: mcpZ };
      } else if (isCurled) {
        const frac = k / 3;
        pts[idx] = {
          x: mcpX + dx * palmScale * 0.15 * frac,
          y: mcpY + (0.28 * frac) * palmScale,
          z: mcpZ - 0.18 * frac * palmScale
        };
      } else {
        const frac = k / 3;
        const reach = Math.max(0.2, tipRatio - mcpDist) * palmScale;
        pts[idx] = {
          x: mcpX + dx * reach * frac,
          y: mcpY + dy * reach * frac,
          z: mcpZ + dz * reach * frac
        };
      }
    }
  }
  return pts;
}

function makeObserverPose(lw, rw) {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.35, z: 0.05, visibility: 0.99 }));
  // Canonical Observer shoulders (L on viewer right, R on viewer left)
  pts[11] = { ...CANONICAL_OBSERVER_SHOULDERS.left, visibility: 0.99 };
  pts[12] = { ...CANONICAL_OBSERVER_SHOULDERS.right, visibility: 0.99 };
  // Elbows & wrists: active arm tracks wrist height naturally; inactive resting arm hangs relaxed (matching VOYA_VSL)
  pts[13] = lw
    ? { x: 0.64, y: Math.min(0.68, Math.max(0.52, lw.y + 0.14)), z: 0.02, visibility: 0.99 }
    : { x: 0.61, y: 0.71, z: 0.06, visibility: 0.99 };
  pts[14] = rw
    ? { x: 0.36, y: Math.min(0.68, Math.max(0.52, rw.y + 0.14)), z: 0.02, visibility: 0.99 }
    : { x: 0.39, y: 0.71, z: 0.06, visibility: 0.99 };
  pts[15] = lw
    ? { x: lw.x, y: lw.y, z: lw.z || 0, visibility: 0.99 }
    : { x: 0.60, y: 0.92, z: 0.03, visibility: 0.99 };
  pts[16] = rw
    ? { x: rw.x, y: rw.y, z: rw.z || 0, visibility: 0.99 }
    : { x: 0.40, y: 0.92, z: 0.03, visibility: 0.99 };
  return pts;
}

function mirrorHandAcrossCenterX(hand) {
  return hand.map(pt => ({ x: 1 - pt.x, y: pt.y, z: pt.z || 0 }));
}

describe('viewpointTransform - Observer ↔ POV SO(3) Reverse Transform & Schema Alignment', () => {
  it('Bijective round-trip error < 1e-6 across pitches 0..45°, yaws -30..+30°, points/hands/poses/bundles', () => {
    const pitches = [0, 15, 30, 45];
    const yaws = [-30, 0, 30];
    const yOffsets = [0, 0.08];

    const origLeft = makeObserverHand(0.62, 0.52, -0.07, false, 'OPEN_PALM');
    const origRight = makeObserverHand(0.38, 0.46, -0.09, true, 'FIST');
    const origPose = makeObserverPose(origLeft[0], origRight[0]);
    const origPoint = { x: 0.37, y: 0.44, z: -0.11, visibility: 0.95, presence: 0.98 };

    let maxCoordErr = 0;

    for (const pitchDeg of pitches) {
      for (const yawDeg of yaws) {
        for (const yOffset of yOffsets) {
          const opts = { pitchDeg, yawDeg, yOffset, anchor: { x: 0.5, y: 0.5, z: 0 } };

          // 1. Single point round-trip + metadata preservation
          const ptPov = observerToPovPoint(origPoint, opts);
          const ptBack = povToObserverPoint(ptPov, opts);
          maxCoordErr = Math.max(
            maxCoordErr,
            Math.abs(ptBack.x - origPoint.x),
            Math.abs(ptBack.y - origPoint.y),
            Math.abs(ptBack.z - origPoint.z)
          );
          expect(ptBack.visibility).toBe(0.95);
          expect(ptBack.presence).toBe(0.98);

          // 2. Bundle { leftHand, rightHand, pose } round-trip
          const bundle = { leftHand: origLeft, rightHand: origRight, pose: origPose };
          const povBundle = observerToPovTransform(bundle, opts);
          const backBundle = povToObserverTransform(povBundle, opts);

          for (let i = 0; i < 21; i++) {
            for (const axis of ['x', 'y', 'z']) {
              maxCoordErr = Math.max(
                maxCoordErr,
                Math.abs(backBundle.leftHand[i][axis] - origLeft[i][axis]),
                Math.abs(backBundle.rightHand[i][axis] - origRight[i][axis])
              );
            }
          }
          for (let i = 0; i < 33; i++) {
            for (const axis of ['x', 'y', 'z']) {
              maxCoordErr = Math.max(
                maxCoordErr,
                Math.abs(backBundle.pose[i][axis] - origPose[i][axis])
              );
            }
            expect(backBundle.pose[i].visibility).toBe(origPose[i].visibility);
          }
        }
      }
    }

    expect(maxCoordErr).toBeLessThan(1e-6);
  });

  it('SO(3) proper rotation invariants: det = +1, orthogonality, chirality, palmScale, tip ratios, inter-hand dist, L/R preservation', () => {
    const pitches = [0, 15, 30, 45];
    const yaws = [-30, 0, 30];

    for (const pitchDeg of pitches) {
      for (const yawDeg of yaws) {
        const m = getObserverToPovMatrix({ pitchDeg, yawDeg });
        expect(det3x3(m)).toBeCloseTo(1.0, 9);

        // M^T * M == I
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const dot = m[r] * m[c] + m[3 + r] * m[3 + c] + m[6 + r] * m[6 + c];
            expect(dot).toBeCloseTo(r === c ? 1.0 : 0.0, 9);
          }
        }
      }
    }

    const obsLeft = makeObserverHand(0.64, 0.50, -0.06, false, 'OPEN_PALM');
    const obsRight = makeObserverHand(0.36, 0.48, -0.09, true, 'OPEN_PALM');
    const opts = { ...DEFAULT_VIEWPOINT_OPTS, pitchDeg: 30, yawDeg: 10 };

    const povBundle = observerToPovTransform({ leftHand: obsLeft, rightHand: obsRight }, opts);

    // Anatomical L/R slots NEVER swapped; in POV, Right hand moves to right side (x > 0.5), Left moves to left (x < 0.5)
    expect(obsRight[0].x).toBeLessThan(0.5);
    expect(obsLeft[0].x).toBeGreaterThan(0.5);
    expect(povBundle.rightHand[0].x).toBeGreaterThan(0.5);
    expect(povBundle.leftHand[0].x).toBeLessThan(0.5);

    // 3D chirality (signed tetrahedron volume) strictly preserved (+1 orientation, not mirrored)
    const volObsR = signedVolume(obsRight[0], obsRight[4], obsRight[8], obsRight[17]);
    const volPovR = signedVolume(povBundle.rightHand[0], povBundle.rightHand[4], povBundle.rightHand[8], povBundle.rightHand[17]);
    expect(Math.abs(volObsR)).toBeGreaterThan(1e-7);
    expect(volPovR).toBeCloseTo(volObsR, 9);

    // palmScale & 5 fingertip-to-wrist ratios strictly invariant
    const obsScaleR = dist3D(obsRight[0], obsRight[9]);
    const povScaleR = dist3D(povBundle.rightHand[0], povBundle.rightHand[9]);
    expect(Math.abs(povScaleR - obsScaleR)).toBeLessThan(1e-6);

    const tipIndices = [4, 8, 12, 16, 20];
    for (const tip of tipIndices) {
      const obsRatio = dist3D(obsRight[tip], obsRight[0]) / obsScaleR;
      const povRatio = dist3D(povBundle.rightHand[tip], povBundle.rightHand[0]) / povScaleR;
      expect(Math.abs(povRatio - obsRatio)).toBeLessThan(1e-6);
    }

    // Inter-hand 3D distance strictly invariant
    const obsInterDist = dist3D(obsLeft[0], obsRight[0]);
    const povInterDist = dist3D(povBundle.leftHand[0], povBundle.rightHand[0]);
    expect(Math.abs(povInterDist - obsInterDist)).toBeLessThan(1e-6);

    // Angle invariance on fingers (max angle error in degrees < 1e-4 deg)
    let maxAngleErrDeg = 0;
    for (const [a, b, c] of [[0, 5, 8], [0, 9, 12], [0, 17, 20], [4, 0, 20]]) {
      const aObs = angle3D(obsRight[a], obsRight[b], obsRight[c]);
      const aPov = angle3D(povBundle.rightHand[a], povBundle.rightHand[b], povBundle.rightHand[c]);
      maxAngleErrDeg = Math.max(maxAngleErrDeg, Math.abs(aPov - aObs) * (180 / Math.PI));
    }
    expect(maxAngleErrDeg).toBeLessThan(1e-4);
  });

  it('reconstructObserverArmFromPovHand produces non-degenerate 2-bone IK arm and matches Observer schema', () => {
    const positions = [
      [0.62, 0.45, 0.08],
      [0.55, 0.30, 0.12],
      [0.72, 0.65, 0.02],
      [0.59, 0.48, 0.05] // near shoulder edge case
    ];

    for (const [wx, wy, wz] of positions) {
      const povRight = makeObserverHand(wx, wy, wz, true, 'OPEN_PALM');
      const rec = reconstructObserverArmFromPovHand(povRight, true, DEFAULT_VIEWPOINT_OPTS);
      expect(rec).not.toBeNull();

      const armVec = extractObserverArm(rec.shoulder, rec.elbow, rec.wrist, false);
      expect(armVec[0]).toBe(1.0); // presence
      expect(armVec[1]).toBeCloseTo(CANONICAL_OBSERVER_SHOULDERS.right.x, 4);
      expect(armVec[2]).toBeCloseTo(CANONICAL_OBSERVER_SHOULDERS.right.y, 4);
      expect(armVec[7]).toBeGreaterThan(0.35); // total arm length
      // Non-collinear elbow bend strictly in (0.15, 0.98)
      expect(armVec[8]).toBeGreaterThan(0.15);
      expect(armVec[8]).toBeLessThan(0.98);
      // Realistic shoulder elevation
      expect(armVec[9]).toBeGreaterThan(0.0);
      expect(armVec[9]).toBeLessThan(1.0);
      expect(armVec.every(Number.isFinite)).toBe(true);
    }
  });

  it('povFeatures & observerFeatures fixes: non-collinear POV elbow (< 1.0), mirror symmetry & interHand sign consistency', () => {
    const rightHand = makeObserverHand(0.62, 0.52, -0.04, false, 'OPEN_PALM');
    const leftHand = makeObserverHand(0.38, 0.52, -0.04, true, 'OPEN_PALM');

    // 1. POV elbow angle is no longer degenerate 1.0
    const povArm = extractPovArm(rightHand, false);
    expect(povArm[0]).toBe(1.0);
    expect(povArm[8]).toBeGreaterThan(0.2);
    expect(povArm[8]).toBeLessThan(0.99);
    expect(Number.isFinite(povArm[9])).toBe(true);

    // Mirror symmetry: extractPovArm(mirrored(hand), true) == extractPovArm(hand, false)
    const mirroredRight = mirrorHandAcrossCenterX(rightHand);
    const povArmMirrored = extractPovArm(mirroredRight, true);
    for (let i = 0; i < 10; i++) {
      expect(povArmMirrored[i]).toBeCloseTo(povArm[i], 6);
    }

    // 2. 2-hand left-handed mirror swap preserves interHand[0] sign in POV & Observer
    const povRightHanded = extractPovFrameVector(leftHand, rightHand, { isWebcamMode: true, isLeftHanded: false });
    const povLeftHanded = extractPovFrameVector(
      mirrorHandAcrossCenterX(rightHand),
      mirrorHandAcrossCenterX(leftHand),
      { isWebcamMode: true, isLeftHanded: true }
    );
    expect(povLeftHanded[158]).toBeCloseTo(povRightHanded[158], 6);
    expect(povLeftHanded[161]).toBeCloseTo(povRightHanded[161], 6);

    const pose = makeObserverPose(leftHand[0], rightHand[0]);
    const obsRightHanded = extractObserverFrameVector(pose, leftHand, rightHand, { isLeftHanded: false });
    const mirroredPose = pose.map(pt => ({ ...pt, x: 1 - pt.x }));
    // Swap pose L/R indices for exact mirror-symmetric left-handed signer
    const swappedPose = [...mirroredPose];
    [swappedPose[11], swappedPose[12]] = [mirroredPose[12], mirroredPose[11]];
    [swappedPose[13], swappedPose[14]] = [mirroredPose[14], mirroredPose[13]];
    [swappedPose[15], swappedPose[16]] = [mirroredPose[16], mirroredPose[15]];
    const obsLeftHanded = extractObserverFrameVector(
      swappedPose,
      mirrorHandAcrossCenterX(rightHand),
      mirrorHandAcrossCenterX(leftHand),
      { isLeftHanded: true }
    );
    expect(obsLeftHanded[158]).toBeCloseTo(obsRightHanded[158], 6);
    expect(obsLeftHanded[161]).toBeCloseTo(obsRightHanded[161], 6);

    // 3. Observer single-hand isLeftHanded with rightHand only maps cleanly to left slot
    const obsSingleAux = extractObserverFrameVector(pose, null, rightHand, { isLeftHanded: true });
    expect(obsSingleAux[0]).toBe(1.0);   // leftArm active
    expect(obsSingleAux[10]).toBe(0);    // rightArm empty
    expect(obsSingleAux[88]).toBe(1.0);  // leftHand active
    expect(obsSingleAux[157]).toBe(0);   // rightHand empty
  });

  it('Cross-view 162-dim alignment: Observer -> POV -> povToObserverFrameVector162 preserves hand & inter-hand features (< 1e-6)', () => {
    const obsLeft = makeObserverHand(0.62, 0.50, -0.06, false, 'OPEN_PALM');
    const obsRight = makeObserverHand(0.38, 0.46, -0.08, true, 'FIST');
    const obsPose = makeObserverPose(obsLeft[0], obsRight[0]);

    const obsVecTrue = extractObserverFrameVector(obsPose, obsLeft, obsRight);

    // Transform Observer -> POV, then bridge POV -> Observer 162-dim
    const povBundle = observerToPovTransform({ leftHand: obsLeft, rightHand: obsRight, pose: obsPose }, DEFAULT_VIEWPOINT_OPTS);
    const bridgedWithIk = povToObserverFrameVector162(povBundle.leftHand, povBundle.rightHand, DEFAULT_VIEWPOINT_OPTS);
    const bridgedWithPose = povToObserverFrameVector162(povBundle.leftHand, povBundle.rightHand, {
      ...DEFAULT_VIEWPOINT_OPTS,
      pose: obsPose
    });

    expect(bridgedWithIk).toHaveLength(162);
    expect(bridgedWithPose).toHaveLength(162);

    // Exact hand (dims 20..157) and inter-hand (dims 158..161) alignment
    let maxHandErr = 0;
    for (let d = 20; d < 158; d++) {
      maxHandErr = Math.max(maxHandErr, Math.abs(bridgedWithIk[d] - obsVecTrue[d]));
    }
    let maxInterErr = 0;
    for (let d = 158; d < 162; d++) {
      maxInterErr = Math.max(maxInterErr, Math.abs(bridgedWithIk[d] - obsVecTrue[d]));
    }
    let maxFullErrWithPose = 0;
    for (let d = 0; d < 162; d++) {
      maxFullErrWithPose = Math.max(maxFullErrWithPose, Math.abs(bridgedWithPose[d] - obsVecTrue[d]));
    }

    expect(maxHandErr).toBeLessThan(1e-6);
    expect(maxInterErr).toBeLessThan(1e-6);
    expect(maxFullErrWithPose).toBeLessThan(1e-6);

    // Arm dims [0..19] from IK are finite, active, and close to Observer arm
    expect(bridgedWithIk[0]).toBe(1.0);
    expect(bridgedWithIk[10]).toBe(1.0);
    expect(bridgedWithIk[8]).toBeLessThan(0.98);
    expect(bridgedWithIk[18]).toBeLessThan(0.98);

    // Verify observerToPovFrameVector162 outputs valid 162-dim vector
    const povVec162 = observerToPovFrameVector162(obsPose, obsLeft, obsRight, DEFAULT_VIEWPOINT_OPTS);
    expect(povVec162).toHaveLength(162);
    expect(povVec162[88]).toBe(1.0);
    expect(povVec162[157]).toBe(1.0);
    expect(povVec162[158]).toBeGreaterThan(0); // In POV, right hand is to the right of left hand
  });

  it('Cross-view end-to-end recognition: ObserverPipeline vs observerToPovTransform -> PovPipeline & DTW bridge match labels with zero L/R inversion', () => {
    const N = 35;

    // 1. Tạo 2 cử chỉ động khác biệt trong không gian Observer:
    //    - 'xin_loi': nắm tay phải xoay vòng tròn quanh ngực (x ≈ 0.40, y ≈ 0.54)
    //    - 'chao_ban': bàn tay phải xòe vẫy ngang trên cao (x ≈ 0.36, y ≈ 0.36)
    const buildObserverSeq = (label) => {
      const frames = [];
      for (let i = 0; i < N; i++) {
        const p = i / (N - 1);
        let rightHand;
        if (label === 'xin_loi') {
          const wx = 0.40 + Math.cos(p * Math.PI * 2) * 0.08;
          const wy = 0.54 + Math.sin(p * Math.PI * 2) * 0.08;
          rightHand = makeObserverHand(wx, wy, -0.08, true, 'FIST');
        } else {
          const wx = 0.36 + Math.sin(p * Math.PI * 4) * 0.11;
          const wy = 0.36 - Math.sin(p * Math.PI) * 0.05;
          rightHand = makeObserverHand(wx, wy, -0.06, true, 'OPEN_PALM');
        }
        const pose = makeObserverPose(null, rightHand[0]);
        frames.push({ pose, leftHand: null, rightHand });
      }
      return frames;
    };

    const obsXinLoiFrames = buildObserverSeq('xin_loi');
    const obsChaoBanFrames = buildObserverSeq('chao_ban');

    // Chuyển sang chuỗi vector Observer 162 chiều
    const obsXinLoiVecs = obsXinLoiFrames.map(f => extractObserverFrameVector(f.pose, f.leftHand, f.rightHand));
    const obsChaoBanVecs = obsChaoBanFrames.map(f => extractObserverFrameVector(f.pose, f.leftHand, f.rightHand));

    // Chuyển chuỗi Observer sang POV landmarks & POV 162-dim templates
    const povXinLoiFrames = convertObserverSequenceToPov(obsXinLoiFrames, DEFAULT_VIEWPOINT_OPTS);
    const povChaoBanFrames = convertObserverSequenceToPov(obsChaoBanFrames, DEFAULT_VIEWPOINT_OPTS);
    const povXinLoiVecs = convertObserverSequenceToPov(obsXinLoiFrames, { ...DEFAULT_VIEWPOINT_OPTS, asFeatureVectors: true });
    const povChaoBanVecs = convertObserverSequenceToPov(obsChaoBanFrames, { ...DEFAULT_VIEWPOINT_OPTS, asFeatureVectors: true });

    // A. Kiểm tra cầu nối POV -> Observer 162-dim so khớp DTW trực tiếp với kho mẫu Observer (cả trường hợp có tay nghỉ full-body Pose)
    const bridgedXinLoiVecs = convertPovHandsSequenceToObserver162(povXinLoiFrames, {
      ...DEFAULT_VIEWPOINT_OPTS,
      includeRestingArm: true
    });
    const bridgedChaoBanVecs = convertPovHandsSequenceToObserver162(povChaoBanFrames, {
      ...DEFAULT_VIEWPOINT_OPTS,
      includeRestingArm: true
    });

    const obsClf = new DtwGestureClassifier({ k: 1, maxAllowedDistance: 2.3, useClustering: false });
    obsClf.loadDataset([
      { id: 'obs_1', label: 'xin_loi', title: 'Xin lỗi', sequence: obsXinLoiVecs },
      { id: 'obs_2', label: 'chao_ban', title: 'Xin chào', sequence: obsChaoBanVecs }
    ]);

    const predBridgedXinLoi = obsClf.predict(bridgedXinLoiVecs);
    const predBridgedChaoBan = obsClf.predict(bridgedChaoBanVecs);
    const crossDistXinLoi = computeDtwDistance(bridgedXinLoiVecs, obsXinLoiVecs);
    const crossDistChaoBan = computeDtwDistance(bridgedChaoBanVecs, obsChaoBanVecs);

    expect(predBridgedXinLoi.label).toBe('xin_loi');
    expect(predBridgedXinLoi.confidence).toBeGreaterThanOrEqual(0.65);
    expect(predBridgedChaoBan.label).toBe('chao_ban');
    expect(predBridgedChaoBan.confidence).toBeGreaterThanOrEqual(0.65);
    expect(crossDistXinLoi).toBeLessThan(1.0);
    expect(crossDistChaoBan).toBeLessThan(1.0);

    // B. Kiểm tra end-to-end ObserverPipeline vs PovPipeline trên cùng cử chỉ 'xin_loi'
    const obsStore = {
      getSamples: () => [
        { id: 'o1', label: 'xin_loi', title: 'Xin lỗi', sequence: obsXinLoiVecs },
        { id: 'o2', label: 'chao_ban', title: 'Xin chào', sequence: obsChaoBanVecs }
      ]
    };
    const povStore = {
      getSamples: () => [
        { id: 'p1', label: 'xin_loi', title: 'Xin lỗi', sequence: povXinLoiVecs },
        { id: 'p2', label: 'chao_ban', title: 'Xin chào', sequence: povChaoBanVecs }
      ]
    };

    const observerPipeline = new ObserverPipeline(obsStore);
    const povPipeline = new PovPipeline(povStore);

    let obsDet = null;
    let povDet = null;
    let ts = 1000;

    // Replay 25 moving frames + 6 hold frames
    for (let i = 0; i < 25; i++) {
      const idx = Math.min(N - 1, Math.round((i / 24) * (N - 1)));
      const fo = obsXinLoiFrames[idx];
      const fp = povXinLoiFrames[idx];

      const rObs = observerPipeline.processFrame(fo.pose, fo.leftHand, fo.rightHand, ts);
      if (rObs && rObs.type === 'dynamic' && !obsDet) obsDet = rObs;

      const rPov = povPipeline.processFrame(fp.leftHand, fp.rightHand, ts, { isWebcamMode: true });
      if (rPov && rPov.type === 'dynamic' && !povDet) povDet = rPov;
      ts += 33;
    }
    for (let i = 0; i < 6; i++) {
      const fo = obsXinLoiFrames[N - 1];
      const fp = povXinLoiFrames[N - 1];

      const rObs = observerPipeline.processFrame(fo.pose, fo.leftHand, fo.rightHand, ts);
      if (rObs && rObs.type === 'dynamic' && !obsDet) obsDet = rObs;

      const rPov = povPipeline.processFrame(fp.leftHand, fp.rightHand, ts, { isWebcamMode: true });
      if (rPov && rPov.type === 'dynamic' && !povDet) povDet = rPov;
      ts += 33;
    }

    expect(obsDet).not.toBeNull();
    expect(povDet).not.toBeNull();
    expect(obsDet.label).toBe('xin_loi');
    expect(povDet.label).toBe('xin_loi');
    expect(obsDet.confidence).toBeGreaterThanOrEqual(0.65);
    expect(povDet.confidence).toBeGreaterThanOrEqual(0.65);

    // Không bị đảo slot tay Trái/Phải trong suốt quá trình biến đổi
    for (let i = 0; i < N; i++) {
      expect(povXinLoiFrames[i].leftHand).toBeNull();
      expect(povXinLoiFrames[i].rightHand).not.toBeNull();
    }
  });
});
