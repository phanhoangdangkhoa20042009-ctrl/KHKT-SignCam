/**
 * Phase 4 Hybrid Continuous Gesture Evaluator — Calibration & Invariance Test Suite
 *
 * Verifies all 6 mandatory groups:
 *   1. Exact ideal gesture -> 96–100% (NO hardcoded 86/87/88/90 caps!)
 *   2. Correct gesture with ±5–8% natural human noise -> 95–100%
 *   3. Left-handed / mirrored / scaled (0.5x–2.0x) / slight natural angle -> >= 92%
 *   4. Single-detail error (wrong finger, rotated palm ~45°, weak wave) -> 65–85% + exact jointErrors
 *   5. Wrong gesture / fist / static hand on dynamic sign -> < 45% (isPassed: false)
 *   6. 100% curriculum coverage across ALL 24 DEFAULT_CURRICULUM + 139 VSL_CORPUS_LESSONS + 59 VSL_MASTER_DICTIONARY (0 fallthroughs!)
 * Plus Red-Team #18 checks: EMA cold-start seed, FPS-independent hold, peak-completion latch, Track 2 DTW video template, Quality Gate 3.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  GestureEvaluator,
  setLessonTemplates,
  clearLessonTemplates,
  loadLessonTemplates
} from '../src/speechTutor/gestureEvaluator.js';
import {
  DEFAULT_CAMERA_ASPECT_RATIO,
  extractHandKinematics,
  buildTrajectoryFeatureVector
} from '../src/speechTutor/scoring/handKinematics.js';
import { resolveLessonGestureProfile } from '../src/speechTutor/scoring/lessonGestureProfiles.js';
import { DEFAULT_CURRICULUM } from '../src/data/signCurriculum.js';
import { VSL_CORPUS_LESSONS } from '../src/data/curriculum/vslCorpusLessons.js';
import { VSL_MASTER_DICTIONARY } from '../src/data/curriculum/vslCurriculumMaster.js';

function createSeededRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function rotatePoint3D(p, pitchDeg = 0, yawDeg = 0, rollDeg = 0) {
  const rx = (pitchDeg * Math.PI) / 180;
  const ry = (yawDeg * Math.PI) / 180;
  const rz = (rollDeg * Math.PI) / 180;

  // Pitch (around X)
  let y1 = p.y * Math.cos(rx) - p.z * Math.sin(rx);
  let z1 = p.y * Math.sin(rx) + p.z * Math.cos(rx);
  let x1 = p.x;

  // Yaw (around Y)
  let x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
  let z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
  let y2 = y1;

  // Roll (around Z)
  let x3 = x2 * Math.cos(rz) - y2 * Math.sin(rz);
  let y3 = x2 * Math.sin(rz) + y2 * Math.cos(rz);
  let z3 = z2;

  return { x: x3, y: y3, z: z3 };
}

/**
 * Biomechanical 3D synthetic hand generator producing 21 MediaPipe landmarks.
 * Default coordinate space matches 4:3 camera canvas (`x` and `z` divided by aspectRatio).
 */
function buildSyntheticHand({
  curls = [0.05, 0.05, 0.05, 0.05, 0.05],
  pinchClose = false,
  thumbUp = false,
  scale = 1.0,
  pitchDeg = 0,
  yawDeg = 0,
  rollDeg = 0,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0,
  mirrorX = false,
  noiseAmp = 0,
  seed = 123,
  flatZ = false,
  aspectRatio = DEFAULT_CAMERA_ASPECT_RATIO
} = {}) {
  const rng = createSeededRng(seed);
  const palmLen = 0.14 * scale;

  // Canonical local 3D coordinates (in palm-scale units, wrist at origin, fingers pointing -Y, palm normal +Z)
  const local = new Array(21);
  local[0] = { x: 0, y: 0, z: 0 };

  // Thumb (1..4)
  {
    const c = curls[0];
    if (pinchClose) {
      local[1] = { x: -0.34, y: -0.22, z: 0.06 };
      local[2] = { x: -0.50, y: -0.52, z: 0.14 };
      local[3] = { x: -0.42, y: -0.82, z: 0.24 };
      local[4] = { x: -0.26, y: -1.04, z: 0.30 };
    } else if (thumbUp) {
      local[1] = { x: -0.30, y: -0.24, z: 0.04 };
      local[2] = { x: -0.44, y: -0.58, z: 0.06 };
      local[3] = { x: -0.44, y: -0.96, z: 0.06 };
      local[4] = { x: -0.44, y: -1.34, z: 0.06 };
    } else {
      const a1 = c * 0.45;
      const a2 = c * 0.85;
      local[1] = { x: -0.32, y: -0.22, z: 0.04 };
      local[2] = { x: -0.52 + c * 0.16, y: -0.52 + c * 0.06, z: 0.06 + c * 0.08 };
      const d1x = -0.30 * Math.cos(a1) + 0.22 * Math.sin(a1);
      const d1y = -0.26 * Math.cos(a1);
      const d1z = 0.03 + 0.22 * Math.sin(a1);
      local[3] = {
        x: local[2].x + d1x,
        y: local[2].y + d1y,
        z: local[2].z + d1z
      };
      const d2x = -0.24 * Math.cos(a1 + a2) + 0.28 * Math.sin(a1 + a2);
      const d2y = -0.22 * Math.cos(a1 + a2);
      const d2z = 0.02 + 0.24 * Math.sin(a1 + a2);
      local[4] = {
        x: local[3].x + d2x,
        y: local[3].y + d2y,
        z: local[3].z + d2z
      };
    }
  }

  // 4 fingers: index (1), middle (2), ring (3), pinky (4)
  const mcpSpecs = [
    { x: -0.34, y: -0.96, len: [0.36, 0.24, 0.18] }, // index
    { x: -0.06, y: -1.00, len: [0.40, 0.26, 0.20] }, // middle
    { x: 0.20, y: -0.95, len: [0.37, 0.24, 0.18] },  // ring
    { x: 0.44, y: -0.86, len: [0.30, 0.20, 0.16] }   // pinky
  ];

  for (let idx = 0; idx < 4; idx++) {
    const f = idx + 1;
    const baseIdx = 5 + idx * 4;
    const spec = mcpSpecs[idx];
    const c = curls[f];

    if (pinchClose && f === 1) {
      local[5] = { x: spec.x, y: spec.y, z: 0 };
      local[6] = { x: spec.x - 0.02, y: spec.y - 0.26, z: 0.18 };
      local[7] = { x: spec.x + 0.02, y: spec.y - 0.18, z: 0.34 };
      local[8] = { x: -0.24, y: -1.02, z: 0.30 }; // meets thumb tip!
      continue;
    }

    local[baseIdx] = { x: spec.x, y: spec.y, z: 0 };

    // Bend forward (+Z) then back toward palm (+Y) as curl goes 0 -> 1
    const theta1 = c * 1.15; // MCP bend from -Y toward +Z
    const theta2 = c * 1.35; // PIP additional bend
    const theta3 = c * 0.85; // DIP additional bend

    const angles = [theta1, theta1 + theta2, theta1 + theta2 + theta3];
    let prev = local[baseIdx];
    for (let seg = 0; seg < 3; seg++) {
      const a = angles[seg];
      const L = spec.len[seg];
      const pt = {
        x: prev.x,
        y: prev.y - L * Math.cos(a),
        z: prev.z + L * Math.sin(a)
      };
      local[baseIdx + seg + 1] = pt;
      prev = pt;
    }
  }

  // Transform to camera normalized coordinates
  const originX = 0.5 + offsetX;
  const originY = 0.72 + offsetY;
  const originZ = offsetZ;

  return local.map((pt) => {
    const rot = rotatePoint3D(pt, pitchDeg, yawDeg, rollDeg);
    const nx = noiseAmp > 0 ? (rng() * 2 - 1) * noiseAmp : 0;
    const ny = noiseAmp > 0 ? (rng() * 2 - 1) * noiseAmp : 0;
    const nz = noiseAmp > 0 && !flatZ ? (rng() * 2 - 1) * noiseAmp : 0;

    const px = ((rot.x + nx) * palmLen) / aspectRatio;
    const py = (rot.y + ny) * palmLen;
    const pz = flatZ ? 0 : (((rot.z + nz) * palmLen) / aspectRatio);

    const finalX = mirrorX ? (1 - (originX + px)) : (originX + px);
    return {
      x: finalX,
      y: originY + py,
      z: originZ + pz
    };
  });
}

function getLesson(id) {
  return DEFAULT_CURRICULUM.find((l) => l.id === id);
}

const calibrationRows = [];
function recordCalibration(group, scenario, score, expectedBand, extra = '') {
  calibrationRows.push({ group, scenario, score, expectedBand, extra });
}

describe('Phase 4 Hybrid Continuous GestureEvaluator Calibration Matrix', () => {
  afterEach(() => {
    clearLessonTemplates();
  });

  // =========================================================================
  // GROUP 1: Exact Ideal Gesture -> 96–100% (ZERO hardcoded 86/87/88/90 caps!)
  // =========================================================================
  describe('Group 1: Exact ideal gestures -> 96–100%', () => {
    it('static ideal gestures (THUMB_UP, OK_SIGN, ILY_SIGN, CUP_HAND, POINT) score 96–100% on frame 1 (no cold-start lag!)', () => {
      const cases = [
        { lesson: getLesson('lesson_dong_y'), opts: { curls: [0.05, 0.92, 0.92, 0.92, 0.90], thumbUp: true } },
        { lesson: getLesson('lesson_tuyet_voi'), opts: { curls: [0.40, 0.52, 0.05, 0.05, 0.06], pinchClose: true } },
        { lesson: getLesson('lesson_yeu_thuong'), opts: { curls: [0.05, 0.05, 0.92, 0.92, 0.05] } },
        { lesson: getLesson('lesson_nuoc'), opts: { curls: [0.34, 0.48, 0.48, 0.48, 0.46] } },
        { lesson: getLesson('lesson_cho_mot_chut'), opts: { curls: [0.76, 0.05, 0.92, 0.92, 0.90] } }
      ];

      for (const { lesson, opts } of cases) {
        const ev = new GestureEvaluator();
        const hand = buildSyntheticHand(opts);
        const res = ev.evaluate(hand, lesson);
        recordCalibration('1-Exact', lesson.id, res.score, '96–100%', `shape=${res.breakdown.handShapeKey}`);
        expect(res.score, `${lesson.id} exact score`).toBeGreaterThanOrEqual(96);
        expect(res.score, `${lesson.id} exact score`).toBeLessThanOrEqual(100);
        expect(res.isPassed).toBe(true);
      }
    });

    it('dynamic ideal gestures (OPEN_WAVE, CHIN_FORWARD, FINGER_FLAP, LIFT_HELP, CIRCLE_CHEST) break old 86–90 caps and reach 96–100%', () => {
      // 1. Xin chào (OPEN_PALM + WAVE_LATERAL)
      {
        const ev = new GestureEvaluator();
        const lesson = getLesson('lesson_chao');
        let res;
        for (let i = 0; i < 24; i++) {
          const offsetX = Math.sin((i / 23) * Math.PI * 2.2) * 0.075;
          const hand = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06], offsetX });
          res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
        }
        recordCalibration('1-Exact', 'lesson_chao (WAVE)', res.score, '96–100%', `motion=${res.breakdown.motionMatch}`);
        expect(res.score).toBeGreaterThanOrEqual(96);
        expect(res.isPassed).toBe(true);
      }

      // 2. Cảm ơn (FLAT_PALM + FORWARD_PUSH) — previously capped at 88!
      {
        const ev = new GestureEvaluator();
        const lesson = getLesson('lesson_cam_on');
        let res;
        for (let i = 0; i < 22; i++) {
          const progress = Math.min(1, i / 12);
          const hand = buildSyntheticHand({
            curls: [0.16, 0.05, 0.05, 0.05, 0.06],
            scale: 1.0 + progress * 0.24,
            offsetZ: -progress * 0.08
          });
          res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
        }
        recordCalibration('1-Exact', 'lesson_cam_on (PUSH)', res.score, '96–100%', `motion=${res.breakdown.motionMatch}`);
        expect(res.score).toBeGreaterThanOrEqual(96);
        expect(res.isPassed).toBe(true);
      }

      // 3. Tạm biệt (WAVE_FINGERS + FINGER_OSC) — previously capped at 86!
      {
        const ev = new GestureEvaluator();
        const lesson = getLesson('lesson_tam_biet');
        let res;
        for (let i = 0; i < 24; i++) {
          const phase = 0.5 - 0.5 * Math.cos((i / 23) * Math.PI * 3);
          const c = 0.08 + phase * 0.42;
          const hand = buildSyntheticHand({ curls: [0.16, c, c, c, c] });
          res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
        }
        recordCalibration('1-Exact', 'lesson_tam_biet (FLAP)', res.score, '96–100%', `motion=${res.breakdown.motionMatch}`);
        expect(res.score).toBeGreaterThanOrEqual(96);
        expect(res.isPassed).toBe(true);
      }

      // 4. Cần giúp đỡ (PALM_AND_FIST + VERTICAL_LIFT) — previously capped at 87!
      {
        const ev = new GestureEvaluator();
        const lesson = getLesson('lesson_giup_do');
        let res;
        for (let i = 0; i < 22; i++) {
          const progress = Math.min(1, i / 12);
          const hand = buildSyntheticHand({
            curls: [0.06, 0.05, 0.05, 0.05, 0.06],
            offsetY: -progress * 0.11
          });
          const secondHand = buildSyntheticHand({
            curls: [0.76, 0.92, 0.92, 0.92, 0.90],
            offsetY: -progress * 0.11,
            mirrorX: true
          });
          res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333, secondaryHand: secondHand });
        }
        recordCalibration('1-Exact', 'lesson_giup_do (LIFT)', res.score, '96–100%', `motion=${res.breakdown.motionMatch}`);
        expect(res.score).toBeGreaterThanOrEqual(96);
        expect(res.isPassed).toBe(true);
      }

      // 5. Xin lỗi (FIST + CIRCLE_CHEST) — previously broken FIST->OPEN_WAVE mismatch!
      {
        const ev = new GestureEvaluator();
        const lesson = getLesson('lesson_xin_loi');
        let res;
        for (let i = 0; i < 24; i++) {
          const theta = (i / 23) * Math.PI * 2.5;
          const hand = buildSyntheticHand({
            curls: [0.76, 0.92, 0.92, 0.92, 0.90],
            offsetX: Math.cos(theta) * 0.045,
            offsetY: Math.sin(theta) * 0.045
          });
          res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
        }
        recordCalibration('1-Exact', 'lesson_xin_loi (FIST+CIRCLE)', res.score, '96–100%', `shape=${res.breakdown.handShapeKey}`);
        expect(res.score).toBeGreaterThanOrEqual(96);
        expect(res.isPassed).toBe(true);
      }
    });
  });

  // =========================================================================
  // GROUP 2: Natural Human Noise (±5–8%) -> 95–100%
  // =========================================================================
  describe('Group 2: Correct gesture with ±5–8% natural human noise -> 95–100%', () => {
    it('tolerates ±5–8% curl & landmark jitter + mild 10° wrist angle and still scores 95–100%', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_yeu_thuong');
      const scores = [];

      for (let trial = 0; trial < 8; trial++) {
        ev.resetLesson(lesson.id);
        const hand = buildSyntheticHand({
          curls: [0.09, 0.09, 0.85, 0.86, 0.10], // ~5–6% curl variation
          yawDeg: (trial % 2 === 0 ? 1 : -1) * 10,
          rollDeg: (trial % 3 - 1) * 8,
          noiseAmp: 0.025, // ~5% landmark jitter
          seed: 100 + trial
        });
        const res = ev.evaluate(hand, lesson);
        scores.push(res.score);
        expect(res.score).toBeGreaterThanOrEqual(95);
        expect(res.score).toBeLessThanOrEqual(100);
        expect(res.isPassed).toBe(true);
      }
      const minScore = Math.min(...scores);
      recordCalibration('2-Noise(±5-8%)', 'lesson_yeu_thuong (8 noisy trials)', minScore, '95–100%', `range=${minScore}-${Math.max(...scores)}`);
    });

    it('noisy dynamic wave (±6% curl + slight yaw) still scores 95–100%', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_chao');
      let res;
      for (let i = 0; i < 24; i++) {
        const offsetX = Math.sin((i / 23) * Math.PI * 2.2) * 0.072;
        const hand = buildSyntheticHand({
          curls: [0.11, 0.09, 0.08, 0.09, 0.11],
          yawDeg: 8,
          rollDeg: -7,
          offsetX,
          noiseAmp: 0.02,
          seed: 500 + i
        });
        res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
      }
      recordCalibration('2-Noise(±5-8%)', 'lesson_chao noisy wave', res.score, '95–100%', `finger=${res.breakdown.fingerMatch}`);
      expect(res.score).toBeGreaterThanOrEqual(95);
      expect(res.isPassed).toBe(true);
    });
  });

  // =========================================================================
  // GROUP 3: Left-Handed / Mirrored / Scaled (0.5x–2.0x) / Tilted -> >= 92%
  // =========================================================================
  describe('Group 3: Left-handed / mirrored / scale (0.5x–2.0x) / tilted -> >= 92%', () => {
    it('left-handed signer scores equally (>= 92–100%) without inverting palm normal', () => {
      const lesson = getLesson('lesson_yeu_thuong');
      const evRight = new GestureEvaluator();
      const evLeft = new GestureEvaluator();
      const evMirroredWebcamRight = new GestureEvaluator();

      const rightHand = buildSyntheticHand({ curls: [0.05, 0.05, 0.92, 0.92, 0.05], mirrorX: false });
      const leftHand = buildSyntheticHand({ curls: [0.05, 0.05, 0.92, 0.92, 0.05], mirrorX: true });

      const rightRes = evRight.evaluate(rightHand, lesson, { handedness: 'Right', isMirrored: false });
      const leftRes = evLeft.evaluate(leftHand, lesson, { handedness: 'Left', isLeftHanded: true, isMirrored: false });
      // Live selfie webcam: raw unflipped frame of physical right hand has mirrorX=true + isMirrored=true
      const webcamRightRes = evMirroredWebcamRight.evaluate(leftHand, lesson, { handedness: 'Right', isMirrored: true });

      // Cross-preference live webcam cases (#60): explicit handedness MUST take precedence over isLeftHanded preference!
      // 1. Left-handed user (`isLeftHanded: true`) raises their Right hand (`handedness: 'Right'`) in mirrored selfie webcam
      const evLeftUserRightHand = new GestureEvaluator();
      const leftUserRightHandKin = extractHandKinematics(leftHand, { handedness: 'Right', isLeftHanded: true, isMirrored: true });
      const leftUserRightHandRes = evLeftUserRightHand.evaluate(leftHand, lesson, { handedness: 'Right', isLeftHanded: true, isMirrored: true });
      expect(leftUserRightHandKin.palmNormal.z).toBeGreaterThan(0.8);
      expect(leftUserRightHandRes.score).toBeGreaterThanOrEqual(96);

      // 2. Right-handed user (`isLeftHanded: false`) raises their Left hand (`handedness: 'Left'`) in mirrored selfie webcam
      const evRightUserLeftHand = new GestureEvaluator();
      const rightUserLeftHandKin = extractHandKinematics(rightHand, { handedness: 'Left', isLeftHanded: false, isMirrored: true });
      const rightUserLeftHandRes = evRightUserLeftHand.evaluate(rightHand, lesson, { handedness: 'Left', isLeftHanded: false, isMirrored: true });
      expect(rightUserLeftHandKin.palmNormal.z).toBeGreaterThan(0.8);
      expect(rightUserLeftHandRes.score).toBeGreaterThanOrEqual(96);

      recordCalibration('3-Invariance', 'Left-handed ILY', leftRes.score, '>= 92%', `right=${rightRes.score}, left=${leftRes.score}`);
      expect(leftRes.score).toBeGreaterThanOrEqual(96);
      expect(Math.abs(leftRes.score - rightRes.score)).toBeLessThanOrEqual(1);
      expect(webcamRightRes.score).toBeGreaterThanOrEqual(96);
    });

    it('distance/scale invariance across 0.5x, 1.0x, 1.5x, 2.0x and mild 18° tilt -> >= 92%', () => {
      const lesson = getLesson('lesson_tuyet_voi');
      for (const scale of [0.5, 1.0, 1.5, 2.0]) {
        const ev = new GestureEvaluator();
        const hand = buildSyntheticHand({
          curls: [0.40, 0.52, 0.05, 0.05, 0.06],
          pinchClose: true,
          scale,
          yawDeg: 14,
          rollDeg: 10
        });
        const res = ev.evaluate(hand, lesson);
        recordCalibration('3-Invariance', `OK scale=${scale}x + tilt`, res.score, '>= 92%', `wrist=${res.breakdown.wristMatch}`);
        expect(res.score, `scale ${scale}x`).toBeGreaterThanOrEqual(92);
      }
    });

    it('left-handed dynamic wave at 0.6x scale still scores >= 92%', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_chao');
      let res;
      for (let i = 0; i < 24; i++) {
        const offsetX = Math.sin((i / 23) * Math.PI * 2.2) * 0.05;
        const hand = buildSyntheticHand({
          curls: [0.06, 0.05, 0.05, 0.05, 0.06],
          scale: 0.6,
          offsetX,
          mirrorX: true
        });
        res = ev.evaluate(hand, lesson, { handedness: 'Left', isLeftHanded: true, timestampMs: i * 33.333 });
      }
      recordCalibration('3-Invariance', 'Left-hand 0.6x WAVE', res.score, '>= 92%', `motion=${res.breakdown.motionMatch}`);
      expect(res.score).toBeGreaterThanOrEqual(92);
    });
  });

  // =========================================================================
  // GROUP 4: Single-Detail Error -> 65–85% + exact Vietnamese jointErrors
  // =========================================================================
  describe('Group 4: Single-detail error -> 65–85% + exact jointErrors', () => {
    it('1 wrong finger (middle extended instead of curled on ILY) -> 65–85% + middle finger tip', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_yeu_thuong');
      const hand = buildSyntheticHand({
        curls: [0.05, 0.05, 0.05, 0.92, 0.05] // middle finger extended instead of curled!
      });
      const res = ev.evaluate(hand, lesson);

      recordCalibration('4-SingleError', 'ILY middle finger wrong', res.score, '65–85%', res.breakdown.jointTip);
      expect(res.score).toBeGreaterThanOrEqual(65);
      expect(res.score).toBeLessThanOrEqual(85);
      expect(res.breakdown.jointErrors.length).toBeGreaterThan(0);
      expect(res.breakdown.jointErrors.some((e) => e.finger === 'middle')).toBe(true);
      expect(res.breakdown.jointTip).toContain('ngón giữa');
    });

    it('rotated palm (~48° yaw) on static sign -> 65–85% + wrist orientation error', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_cho_mot_chut');
      const hand = buildSyntheticHand({
        curls: [0.76, 0.05, 0.92, 0.92, 0.90],
        yawDeg: 48
      });
      const res = ev.evaluate(hand, lesson);

      recordCalibration('4-SingleError', 'POINT palm rotated 48°', res.score, '65–85%', res.breakdown.jointTip);
      expect(res.score).toBeGreaterThanOrEqual(65);
      expect(res.score).toBeLessThanOrEqual(85);
      expect(res.breakdown.jointErrors.some((e) => e.joint === 'wrist_normal')).toBe(true);
      expect(res.breakdown.jointTip).toContain('cổ tay');
    });

    it('weak wave amplitude on Xin chào -> 65–85% + motion coaching tip', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_chao');
      let res;
      for (let i = 0; i < 24; i++) {
        // Small wave: amplitude ~0.017 (half of ideal ~0.075 -> xRange ~0.24)
        const offsetX = Math.sin((i / 23) * Math.PI * 2.2) * 0.017;
        const hand = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06], offsetX });
        res = ev.evaluate(hand, lesson, { timestampMs: i * 33.333 });
      }

      recordCalibration('4-SingleError', 'Xin chào weak wave', res.score, '65–85%', res.breakdown.jointTip);
      expect(res.score).toBeGreaterThanOrEqual(65);
      expect(res.score).toBeLessThanOrEqual(85);
      expect(res.breakdown.jointErrors.some((e) => e.joint === 'motion')).toBe(true);
      expect(res.breakdown.jointTip).toContain('vẫy');
    });
  });

  // =========================================================================
  // GROUP 5: Wrong Gesture / Fist / Static Hand on Dynamic Sign -> < 45%
  // =========================================================================
  describe('Group 5: Wrong gesture / fist / static hand on dynamic sign -> < 45% (isPassed: false)', () => {
    it('closed fist on OPEN_PALM / ILY / OK / POINT scores < 45% and never passes', () => {
      const fist = buildSyntheticHand({ curls: [0.80, 0.95, 0.95, 0.95, 0.95] });
      const targets = ['lesson_chao', 'lesson_yeu_thuong', 'lesson_tuyet_voi', 'lesson_cho_mot_chut'];

      for (const id of targets) {
        const ev = new GestureEvaluator();
        const lesson = getLesson(id);
        const res = ev.evaluate(fist, lesson);
        recordCalibration('5-Wrong/Static', `Fist on ${id}`, res.score, '< 45%', `passed=${res.isPassed}`);
        expect(res.score, `fist on ${id}`).toBeLessThan(45);
        expect(res.isPassed).toBe(false);
      }
    });

    it('static open hand on dynamic OPEN_WAVE (Xin chào) fails Dynamic Energy Gate (< 45%, isPassed: false)', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_chao');
      const staticOpen = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06] });

      let res;
      for (let i = 0; i < 25; i++) {
        res = ev.evaluate(staticOpen, lesson, { timestampMs: i * 33.333 });
      }
      recordCalibration('5-Wrong/Static', 'Static open hand on WAVE', res.score, '< 45%', `motion=${res.breakdown.motionMatch}`);
      expect(res.breakdown.motionMatch).toBeLessThan(10);
      expect(res.score).toBeLessThan(45);
      expect(res.isPassed).toBe(false);
    });

    it('static flat palm on CHIN_FORWARD and static hand on FINGER_FLAP score < 45%', () => {
      const staticFlat = buildSyntheticHand({ curls: [0.16, 0.05, 0.05, 0.05, 0.06] });

      for (const id of ['lesson_cam_on', 'lesson_tam_biet', 'lesson_giup_do']) {
        const ev = new GestureEvaluator();
        const lesson = getLesson(id);
        let res;
        for (let i = 0; i < 20; i++) {
          res = ev.evaluate(staticFlat, lesson, { timestampMs: i * 33.333 });
        }
        recordCalibration('5-Wrong/Static', `Static on ${id}`, res.score, '< 45%', `motion=${res.breakdown.motionMatch}`);
        expect(res.score, `static on ${id}`).toBeLessThan(45);
        expect(res.isPassed).toBe(false);
      }
    });
  });

  // =========================================================================
  // GROUP 6: 100% Curriculum Coverage (24 + 139 + 59 = 222 entries, 0 fallthroughs!)
  // =========================================================================
  describe('Group 6: 100% curriculum coverage across ALL 222 lessons/dictionary entries', () => {
    it('resolves ALL 24 DEFAULT_CURRICULUM + 139 VSL_CORPUS_LESSONS + 59 VSL_MASTER_DICTIONARY with ZERO default=35% fallthroughs', () => {
      expect(DEFAULT_CURRICULUM.length).toBe(24);
      expect(VSL_CORPUS_LESSONS.length).toBe(139);
      expect(VSL_MASTER_DICTIONARY.length).toBe(59);

      const allEntries = [
        ...DEFAULT_CURRICULUM,
        ...VSL_CORPUS_LESSONS,
        ...VSL_MASTER_DICTIONARY
      ];

      let fallthroughCount = 0;
      const ev = new GestureEvaluator();

      for (const entry of allEntries) {
        const profile = resolveLessonGestureProfile(entry);
        if (profile.isDefaultFallback || profile.profileSource === 'fallback_generic') {
          fallthroughCount++;
        }
        expect(profile.fingerCurls.length).toBe(5);
        expect(profile.fingerWeights.length).toBe(5);
        expect(profile.motionSpec).toBeTruthy();

        // Verify evaluator NEVER returns the legacy default-35 unverified message
        ev.resetLesson(profile.lessonId);
        const hand = buildSyntheticHand({
          curls: [...profile.fingerCurls],
          pinchClose: Number.isFinite(profile.handShape.pinchTarget),
          thumbUp: Boolean(profile.handShape.wristUsesThumbAxis)
        });
        const res = ev.evaluate(hand, entry);
        expect(res.feedback).not.toContain('chưa có bộ quy tắc');
        expect(res.breakdown.fingerMatch).toBeGreaterThanOrEqual(85);
      }

      expect(fallthroughCount).toBe(0);
      recordCalibration('6-Coverage', '24 + 139 + 59 = 222 entries', 100, '0 fallthroughs', `fallthrough=${fallthroughCount}`);
    });

    it('fixes all 8 core DEFAULT_CURRICULUM semantic handShape <-> targetRule mismatches', () => {
      expect(resolveLessonGestureProfile(getLesson('lesson_xin_loi')).handShapeKey).toBe('FIST');
      expect(resolveLessonGestureProfile(getLesson('lesson_xin_loi')).motionType).toBe('CIRCLE_CHEST');
      expect(resolveLessonGestureProfile(getLesson('lesson_khoe_khong')).handShapeKey).toBe('FIST');
      expect(resolveLessonGestureProfile(getLesson('lesson_khoe_khong')).motionType).toBe('PULL_IN');
      expect(resolveLessonGestureProfile(getLesson('lesson_doi_bung')).handShapeKey).toBe('PINCH');
      expect(resolveLessonGestureProfile(getLesson('lesson_ve_sinh')).handShapeKey).toBe('FIST');
      expect(resolveLessonGestureProfile(getLesson('lesson_di_dau')).handShapeKey).toBe('POINT');
      expect(resolveLessonGestureProfile(getLesson('lesson_ban_be')).handShapeKey).toBe('POINT');
      expect(resolveLessonGestureProfile(getLesson('lesson_ba_me')).handShapeKey).toBe('POINT');
      expect(resolveLessonGestureProfile(getLesson('lesson_cho_mot_chut')).handShapeKey).toBe('POINT');
      expect(resolveLessonGestureProfile(getLesson('lesson_cho_mot_chut')).motionType).toBe('STATIC_HOLD');
    });
  });

  // =========================================================================
  // RED-TEAM #18 EDGE CASES: Peak Latch, FPS-Independence, Track 2 Templates, Quality Gate 3
  // =========================================================================
  describe('Red-Team #18 Edge Cases', () => {
    it('peak-completion latch holds CHIN_FORWARD high while user holds finish pose for 500ms to trigger onSuccess', () => {
      const ev = new GestureEvaluator();
      ev.onSuccess = vi.fn();
      const lesson = getLesson('lesson_cam_on');

      // 0..400ms: push forward
      let t = 0;
      for (let i = 0; i < 12; i++) {
        t += 33.333;
        const p = Math.min(1, i / 10);
        const hand = buildSyntheticHand({
          curls: [0.16, 0.05, 0.05, 0.05, 0.06],
          scale: 1.0 + p * 0.24,
          offsetZ: -p * 0.08
        });
        ev.evaluate(hand, lesson, { timestampMs: t });
      }

      // 400..1000ms: hold end pose steady — peak latch prevents premature decay so onSuccess fires!
      const endHand = buildSyntheticHand({
        curls: [0.16, 0.05, 0.05, 0.05, 0.06],
        scale: 1.24,
        offsetZ: -0.08
      });
      let lastRes;
      for (let i = 0; i < 18; i++) {
        t += 33.333;
        lastRes = ev.evaluate(endHand, lesson, { timestampMs: t });
      }

      expect(lastRes.score).toBeGreaterThanOrEqual(80);
      expect(ev.onSuccess).toHaveBeenCalledTimes(1);
      const [cbLesson, cbScore, cbBreakdown] = ev.onSuccess.mock.calls[0];
      expect(cbLesson).toBe(lesson);
      expect(cbScore).toBeGreaterThanOrEqual(80);
      expect(cbBreakdown).toBeTruthy();
      expect(cbBreakdown.fingerMatch).toBeGreaterThanOrEqual(80);
      expect(cbBreakdown.motionMatch).toBeGreaterThanOrEqual(80);
      expect(Array.isArray(cbBreakdown.jointErrors)).toBe(true);
    });

    it('FPS-independent hold completion triggers at ~500ms at both 15Hz (30fps/2) and 30Hz (60fps/2)', () => {
      const lesson = getLesson('lesson_dong_y');
      const hand = buildSyntheticHand({ curls: [0.05, 0.92, 0.92, 0.92, 0.90], thumbUp: true });

      const ev15Hz = new GestureEvaluator();
      ev15Hz.onSuccess = vi.fn();
      for (let i = 0; i < 9; i++) {
        ev15Hz.evaluate(hand, lesson, { timestampMs: (i + 1) * 66.667 }); // 9 * 66.67ms = 600ms
      }
      expect(ev15Hz.onSuccess).toHaveBeenCalledTimes(1);

      const ev30Hz = new GestureEvaluator();
      ev30Hz.onSuccess = vi.fn();
      for (let i = 0; i < 16; i++) {
        ev30Hz.evaluate(hand, lesson, { timestampMs: (i + 1) * 33.333 }); // 16 * 33.33ms = 533ms
      }
      expect(ev30Hz.onSuccess).toHaveBeenCalledTimes(1);
    });

    it('Track 2 video template DTW/Cosine scoring matches real trajectory and rejects static hand', async () => {
      const lesson = getLesson('lesson_chao');
      const templateFrames = [];
      let anchor = null;

      for (let i = 0; i < 20; i++) {
        const offsetX = Math.sin((i / 19) * Math.PI * 2) * 0.075;
        const hand = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06], offsetX });
        const kin = extractHandKinematics(hand);
        if (!anchor) anchor = kin.wrist;
        templateFrames.push(buildTrajectoryFeatureVector(kin, anchor));
      }

      // Test async loader with mocked fetch
      const loadRes = await loadLessonTemplates('/models/lesson_templates.json', async () => ({
        ok: true,
        json: async () => ({
          templates: {
            lesson_chao: { lessonId: 'lesson_chao', frames: templateFrames, isDynamic: true }
          }
        })
      }));
      expect(loadRes.loaded).toBe(true);
      expect(loadRes.count).toBe(1);

      // Matching user trajectory -> 95–100% with usedTemplate = true
      const evMatch = new GestureEvaluator();
      let matchRes;
      for (let i = 0; i < 20; i++) {
        const offsetX = Math.sin((i / 19) * Math.PI * 2) * 0.075;
        const hand = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06], offsetX });
        matchRes = evMatch.evaluate(hand, lesson, { timestampMs: i * 33.333 });
      }
      expect(matchRes.breakdown.usedTemplate).toBe(true);
      expect(matchRes.score).toBeGreaterThanOrEqual(95);

      // Static hand vs dynamic video template -> < 45%
      const evStatic = new GestureEvaluator();
      const staticHand = buildSyntheticHand({ curls: [0.06, 0.05, 0.05, 0.05, 0.06] });
      let staticRes;
      for (let i = 0; i < 20; i++) {
        staticRes = evStatic.evaluate(staticHand, lesson, { timestampMs: i * 33.333 });
      }
      expect(staticRes.breakdown.usedTemplate).toBe(true);
      expect(staticRes.score).toBeLessThan(45);
      expect(staticRes.isPassed).toBe(false);

      // Also verify setLessonTemplates directly
      expect(setLessonTemplates({ lesson_chao: templateFrames })).toBe(1);
    });

    it('Quality Gate 3 (qualityBlocked=true) avoids poisoning motion history or resetting pass streak on 1 glitch frame', () => {
      const ev = new GestureEvaluator();
      const lesson = getLesson('lesson_dong_y');
      const goodHand = buildSyntheticHand({ curls: [0.05, 0.92, 0.92, 0.92, 0.90], thumbUp: true });

      for (let i = 0; i < 5; i++) {
        ev.evaluate(goodHand, lesson, { timestampMs: i * 33.333 });
      }
      expect(ev.consecutivePassFrames).toBe(5);

      // 1 glitch frame with qualityBlocked = true should NOT reset consecutivePassFrames!
      const blocked = ev.evaluate(goodHand, lesson, { timestampMs: 180, qualityBlocked: true });
      expect(blocked.isPassed).toBe(false);
      expect(ev.consecutivePassFrames).toBe(5);

      // Clean summary table printout for CI & Phase 4 verification report
      const lines = [
        '\n=== PHASE 4 CALIBRATION MATRIX ===',
        '| Group | Scenario | Score | Target | Notes |',
        '|---|---|---:|---|---|',
        ...calibrationRows.map((r) => `| ${r.group} | ${r.scenario} | ${r.score}% | ${r.expectedBand} | ${r.extra} |`)
      ];
      console.log(lines.join('\n'));
    });
  });
});
