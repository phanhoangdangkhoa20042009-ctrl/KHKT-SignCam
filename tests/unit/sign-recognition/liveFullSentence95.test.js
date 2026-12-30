import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ObserverPipeline } from '../../../src/recognition/pipelines/observerPipeline.js';
import { PovPipeline } from '../../../src/recognition/pipelines/povPipeline.js';
import { DtwGestureClassifier, FEATURE_LAYOUTS } from '../../../src/recognition/dtwClassifier.js';
import { detectStaticSign, matchStaticPosePrototypes } from '../../../src/recognition/staticSigns.js';
import { extractObserverFrameVector } from '../../../src/recognition/features/observerFeatures.js';
import { extractPovFrameVector } from '../../../src/recognition/features/povFeatures.js';
import {
  extractAngleInvariantFrameSignature,
  computeAngleInvariantFrameDistance
} from '../../../src/recognition/normalization/angleTolerance.js';
import { SentenceBuilder, registerOpenVocabLabels } from '../../../src/conversation/sentenceBuilder.js';
import {
  buildRobotTeachingPlan,
  registerMotionLibraryVocabulary
} from '../../../src/conversation/vietnameseToSignParser.js';
import {
  setVslMotionLibrary,
  clearVslMotionLibrary,
  findWholeSentenceMotionClip,
  sampleMotionClip
} from '../../../src/avatar/motion/vslMotionLibrary.js';

const ROOT_DIR = path.resolve(process.cwd());
const CLEAN_TEMPLATES_PATH = path.join(ROOT_DIR, 'public/models/vsl_clean_templates.json');
const MOTION_LIB_PATH = path.join(ROOT_DIR, 'public/models/vsl_robot_motion_library.json');

// Deterministic PRNG for reproducible stress testing
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeHand({
  open = true,
  thumbUp = false,
  ok = false,
  victory = false,
  ily = false,
  fist = false,
  wrist = { x: 0.46, y: 0.52, z: 0 }
} = {}) {
  const pts = Array.from({ length: 21 }, () => ({ x: wrist.x, y: wrist.y, z: wrist.z }));
  const scale = 0.08;
  pts[1] = { x: wrist.x - 0.35 * scale, y: wrist.y - 0.25 * scale, z: wrist.z };
  pts[2] = { x: wrist.x - 0.55 * scale, y: wrist.y - 0.55 * scale, z: wrist.z };
  pts[3] = { x: wrist.x - 0.70 * scale, y: wrist.y - 0.85 * scale, z: wrist.z };
  pts[4] = { x: wrist.x - 0.85 * scale, y: wrist.y - 1.10 * scale, z: wrist.z };

  const fingerXs = [-0.32, 0.0, 0.28, 0.55];
  let fingerExt = [1.85, 2.0, 1.85, 1.65];
  if (fist) fingerExt = [0.70, 0.68, 0.68, 0.65];
  else if (victory) fingerExt = [1.85, 1.95, 0.75, 0.70];
  else if (ily) fingerExt = [1.85, 0.72, 0.70, 1.70];
  else if (!open) fingerExt = [0.75, 0.75, 0.75, 0.75];

  for (let f = 0; f < 4; f++) {
    const baseIdx = 5 + f * 4;
    const fx = fingerXs[f] * scale;
    const ext = fingerExt[f];
    pts[baseIdx] = { x: wrist.x + fx, y: wrist.y - 1.0 * scale, z: wrist.z };
    pts[baseIdx + 1] = {
      x: wrist.x + fx * 1.1,
      y: wrist.y - (1.0 + (ext - 1.0) * 0.45) * scale,
      z: wrist.z + (ext < 1 ? 0.25 * scale : 0)
    };
    pts[baseIdx + 2] = {
      x: wrist.x + fx * 1.15,
      y: wrist.y - (1.0 + (ext - 1.0) * 0.75) * scale,
      z: wrist.z + (ext < 1 ? 0.35 * scale : 0)
    };
    pts[baseIdx + 3] = {
      x: wrist.x + fx * 1.2,
      y: wrist.y - ext * scale,
      z: wrist.z + (ext < 1 ? 0.30 * scale : 0)
    };
  }

  if (thumbUp) {
    pts[2] = { x: wrist.x - 0.35 * scale, y: wrist.y - 0.90 * scale, z: wrist.z };
    pts[3] = { x: wrist.x - 0.30 * scale, y: wrist.y - 1.30 * scale, z: wrist.z };
    pts[4] = { x: wrist.x - 0.25 * scale, y: wrist.y - 1.75 * scale, z: wrist.z };
  }
  if (ok) {
    pts[4] = { x: wrist.x - 0.12 * scale, y: wrist.y - 1.18 * scale, z: wrist.z };
    pts[8] = { x: wrist.x - 0.08 * scale, y: wrist.y - 1.20 * scale, z: wrist.z };
    pts[12] = { x: wrist.x + 0.02 * scale, y: wrist.y - 1.95 * scale, z: wrist.z };
    pts[16] = { x: wrist.x + 0.30 * scale, y: wrist.y - 1.80 * scale, z: wrist.z };
    pts[20] = { x: wrist.x + 0.55 * scale, y: wrist.y - 1.60 * scale, z: wrist.z };
  }
  return pts;
}

function makePose(rightWrist = { x: 0.44, y: 0.52, z: 0 }, leftWrist = { x: 0.62, y: 0.78, z: 0 }) {
  const pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1.0 }));
  pose[11] = { x: 0.60, y: 0.46, z: 0.04, visibility: 1.0 };
  pose[13] = { x: 0.64, y: 0.62, z: 0.02, visibility: 1.0 };
  pose[15] = { x: leftWrist.x, y: leftWrist.y, z: leftWrist.z || 0, visibility: 1.0 };
  pose[12] = { x: 0.40, y: 0.46, z: 0.04, visibility: 1.0 };
  pose[14] = { x: 0.38, y: 0.60, z: 0.02, visibility: 1.0 };
  pose[16] = { x: rightWrist.x, y: rightWrist.y, z: rightWrist.z || 0, visibility: 1.0 };
  return pose;
}

function rotatePoints3D(pts, yawDeg = 0, pitchDeg = 0, rollDeg = 0, pivot = pts[0]) {
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const roll = (rollDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  return pts.map((p) => {
    const ux = p.x - pivot.x;
    const uy = p.y - pivot.y;
    const uz = (p.z || 0) - (pivot.z || 0);
    const x1 = ux * cy + uz * sy;
    const y1 = uy;
    const z1 = -ux * sy + uz * cy;
    const x2 = x1;
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    const x3 = x2 * cr - y2 * sr;
    const y3 = x2 * sr + y2 * cr;
    const z3 = z2;
    return {
      x: pivot.x + x3,
      y: pivot.y + y3,
      z: (pivot.z || 0) + z3,
      ...(p.visibility !== undefined ? { visibility: p.visibility } : {})
    };
  });
}

function perturbHandLandmarks(pts, varianceFrac = 0.10, rng = Math.random) {
  const wrist = pts[0];
  const scaleFactor = 1 + (rng() * 2 - 1) * varianceFrac;
  return pts.map((p, idx) => {
    if (idx === 0 || idx === 9) return { ...p };
    const jitter = varianceFrac * 0.004;
    return {
      x: wrist.x + (p.x - wrist.x) * scaleFactor + (rng() * 2 - 1) * jitter,
      y: wrist.y + (p.y - wrist.y) * scaleFactor + (rng() * 2 - 1) * jitter,
      z: (wrist.z || 0) + ((p.z || 0) - (wrist.z || 0)) * scaleFactor + (rng() * 2 - 1) * jitter
    };
  });
}

/**
 * Apply true 3D yaw/pitch camera tilt + 5–15% landmark variance to a 162-dim Observer/POV frame vector.
 * Rotates both 21-point hand blocks ([20..82], [89..151]), inter-hand vector ([158..160]),
 * and applies matching 2D projection foreshortening on arm blocks ([3..6], [13..16]).
 */
function tiltAndPerturbFrame162(frame, yawDeg, pitchDeg, varianceFrac = 0.08, rng = Math.random) {
  const out = new Float32Array(frame.length);
  for (let i = 0; i < frame.length; i++) out[i] = frame[i];

  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);

  const rotateVec = (x, y, z) => {
    const x1 = x * cy + z * sy;
    const y1 = y;
    const z1 = -x * sy + z * cy;
    const x2 = x1;
    const y2 = y1 * cp - z1 * sp;
    const z2 = y1 * sp + z1 * cp;
    return [x2, y2, z2];
  };

  // Arm blocks: slight perspective foreshortening + small variance
  for (const armOff of [0, 10]) {
    if (out[armOff] > 0.5) {
      out[armOff + 3] *= cy * (1 + (rng() * 2 - 1) * varianceFrac * 0.25);
      out[armOff + 4] *= cp * (1 + (rng() * 2 - 1) * varianceFrac * 0.25);
      out[armOff + 5] *= cy * (1 + (rng() * 2 - 1) * varianceFrac * 0.25);
      out[armOff + 6] *= cp * (1 + (rng() * 2 - 1) * varianceFrac * 0.25);
    }
  }

  // Hand blocks (left: 20..88, right: 89..157)
  const tipIndices = [4, 8, 12, 16, 20];
  for (const [handOff, presIdx] of [[20, 88], [89, 157]]) {
    if (out[presIdx] > 0.5) {
      const scaleJit = 1 + (rng() * 2 - 1) * varianceFrac * 0.5;
      for (let p = 0; p < 21; p++) {
        const base = handOff + p * 3;
        const [rx, ry, rz] = rotateVec(out[base], out[base + 1], out[base + 2]);
        const j = varianceFrac * 0.03;
        out[base] = rx * scaleJit + (rng() * 2 - 1) * j;
        out[base + 1] = ry * scaleJit + (rng() * 2 - 1) * j;
        out[base + 2] = rz * scaleJit + (rng() * 2 - 1) * j;
      }
      // Recompute 5 fingertip-to-wrist distances [handOff + 63 .. handOff + 67]
      for (let t = 0; t < 5; t++) {
        const idx = handOff + tipIndices[t] * 3;
        const dx = out[idx] - out[handOff];
        const dy = out[idx + 1] - out[handOff + 1];
        const dz = out[idx + 2] - out[handOff + 2];
        out[handOff + 63 + t] = Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
    }
  }

  // Inter-hand vector [158..161]
  if (out[88] > 0.5 && out[157] > 0.5) {
    const [ix, iy, iz] = rotateVec(out[158], out[159], out[160]);
    out[158] = ix;
    out[159] = iy;
    out[160] = iz;
    out[161] = Math.sqrt(ix * ix + iy * iy + iz * iz);
  }

  return out;
}

function tiltAndPerturbSequence162(seq, yawDeg, pitchDeg, varianceFrac = 0.08, seed = 42) {
  const rng = mulberry32(seed);
  return seq.map((frame) => tiltAndPerturbFrame162(frame, yawDeg, pitchDeg, varianceFrac, rng));
}

describe('Live Camera Hand-Raise, ±10°/±20° Tilt & Full-Sentence 95%+ Stress QA', () => {
  afterEach(() => {
    clearVslMotionLibrary();
  });

  // =========================================================================
  // 1. HAND-RAISE TRIGGER RELIABILITY (>= 95%), 0 SILENT DROPS, < 5% IDLE FP
  // =========================================================================
  it('1A. Hand-Raise -> Static Hold (0.5–1.2s): >= 95% trigger reliability, 0 silent drops, fast latency on Observer & POV', () => {
    const staticCases = [
      { name: 'chao_ban', opts: { open: true } },
      { name: 'tuyet_voi', opts: { open: false, ok: true } },
      { name: 'dong_y', opts: { open: false, thumbUp: true } },
      { name: 'chien_thang', opts: { open: false, victory: true } }
    ];

    const rng = mulberry32(101);
    const totalTrials = 20; // 5 trials per static sign
    let obsHits = 0;
    let povHits = 0;
    const obsLatencies = [];
    const povLatencies = [];

    for (let trial = 0; trial < totalTrials; trial++) {
      const sc = staticCases[trial % staticCases.length];
      const obsPipe = new ObserverPipeline({ getSamples: () => [] });
      const povPipe = new PovPipeline({ getSamples: () => [] });

      let ts = 1000;
      const startY = 0.80;
      const targetY = 0.46 + (rng() * 2 - 1) * 0.03;
      const raiseFrames = 8;

      // Phase 1: Idle (no hands for 5 frames)
      for (let f = 0; f < 5; f++) {
        obsPipe.processFrame(makePose(), null, null, ts);
        povPipe.processFrame(null, null, ts, { isWebcamMode: true });
        ts += 33;
      }

      // Phase 2: Raise hand smoothly from resting position to chest height
      for (let f = 0; f < raiseFrames; f++) {
        const alpha = f / (raiseFrames - 1);
        const y = startY + (targetY - startY) * alpha;
        const w = { x: 0.44, y, z: 0 };
        const hand = makeHand({ ...sc.opts, wrist: w });
        obsPipe.processFrame(makePose(w), null, hand, ts);
        povPipe.processFrame(null, hand, ts, { isWebcamMode: true });
        ts += 33;
      }

      // Phase 3: Static hold for up to 1.0s (30 frames @ 30fps) with realistic tiny hand tremor
      const holdStartTs = ts;
      let obsHit = null;
      let povHit = null;
      for (let f = 0; f < 30; f++) {
        const w = {
          x: 0.44 + (rng() * 2 - 1) * 0.0008,
          y: targetY + (rng() * 2 - 1) * 0.0008,
          z: 0
        };
        const hand = makeHand({ ...sc.opts, wrist: w });
        if (!obsHit) {
          const r = obsPipe.processFrame(makePose(w), null, hand, ts);
          if (r && r.label === sc.name) {
            obsHit = r;
            obsLatencies.push(ts - holdStartTs);
          }
        }
        if (!povHit) {
          const r = povPipe.processFrame(null, hand, ts, { isWebcamMode: true });
          if (r && r.label === sc.name) {
            povHit = r;
            povLatencies.push(ts - holdStartTs);
          }
        }
        if (obsHit && povHit) break;
        ts += 33;
      }

      if (obsHit) obsHits++;
      if (povHit) povHits++;
    }

    const obsRate = obsHits / totalTrials;
    const povRate = povHits / totalTrials;
    const maxObsLat = Math.max(...obsLatencies);
    const maxPovLat = Math.max(...povLatencies);

    expect(obsRate).toBeGreaterThanOrEqual(0.95);
    expect(povRate).toBeGreaterThanOrEqual(0.95);
    expect(obsHits).toBe(totalTrials); // 0 silent drops
    expect(povHits).toBe(totalTrials); // 0 silent drops
    expect(maxObsLat).toBeLessThanOrEqual(500);
    expect(maxPovLat).toBeLessThanOrEqual(500);
  });

  it('1B. Hand-Raise -> Dynamic Sign & Idle Noise Rejection (< 5% false triggers on idle jitter)', () => {
    const buildDynamicObsSeq = (handOpts, motionFn) => {
      const seq = [];
      for (let t = 0; t < 35; t++) {
        const u = t / 34;
        const w = motionFn(u);
        const h = makeHand({ ...handOpts, wrist: w });
        seq.push(extractObserverFrameVector(makePose(w), null, h));
      }
      return seq;
    };

    const motionWave = (u) => ({ x: 0.42 + Math.sin(u * Math.PI * 2) * 0.08, y: 0.48, z: 0 });
    const motionNod = (u) => ({ x: 0.44, y: 0.44 + Math.sin(u * Math.PI * 2) * 0.07, z: 0 });
    const tplWave = buildDynamicObsSeq({ open: true }, motionWave);
    const tplNod = buildDynamicObsSeq({ open: false, fist: true }, motionNod);

    const store = {
      getSamples: () => [
        { id: 'dyn_wave', label: 'chao_moi_nguoi', title: 'Chào mọi người', isRealVsl: true, sequence: tplWave },
        { id: 'dyn_nod', label: 'cam_on', title: 'Cảm ơn', isRealVsl: true, sequence: tplNod }
      ]
    };

    // 20 dynamic hand-raise trials
    let dynHits = 0;
    const dynTrials = 20;
    for (let trial = 0; trial < dynTrials; trial++) {
      const pipe = new ObserverPipeline(store);
      const isWave = trial % 2 === 0;
      const expected = isWave ? 'chao_moi_nguoi' : 'cam_on';
      const handOpts = isWave ? { open: true } : { open: false, fist: true };
      const motionFn = isWave ? motionWave : motionNod;

      let ts = 1000;
      let hit = null;
      // Perform dynamic gesture (30 frames) then settle (6 frames)
      for (let f = 0; f < 30; f++) {
        const w = motionFn(f / 29);
        const h = makeHand({ ...handOpts, wrist: w });
        const r = pipe.processFrame(makePose(w), null, h, ts);
        if (r && r.type === 'dynamic' && r.label === expected) hit = r;
        ts += 33;
      }
      const endW = motionFn(1);
      for (let f = 0; f < 8 && !hit; f++) {
        const h = makeHand({ ...handOpts, wrist: endW });
        const r = pipe.processFrame(makePose(endW), null, h, ts);
        if (r && r.type === 'dynamic' && r.label === expected) hit = r;
        ts += 33;
      }
      if (hit) dynHits++;
    }
    expect(dynHits / dynTrials).toBeGreaterThanOrEqual(0.95);

    // 25 idle-noise trials (relaxed neutral fist near bottom with micro-jitter -> must NOT false-trigger)
    const rng = mulberry32(202);
    let falseTriggers = 0;
    const idleTrials = 25;
    for (let trial = 0; trial < idleTrials; trial++) {
      const pipe = new ObserverPipeline({ getSamples: () => [] });
      let ts = 1000;
      let fired = false;
      for (let f = 0; f < 35; f++) {
        const w = {
          x: 0.45 + (rng() * 2 - 1) * 0.002,
          y: 0.88 + (rng() * 2 - 1) * 0.002,
          z: 0
        };
        const h = makeHand({ open: false, fist: true, wrist: w });
        const r = pipe.processFrame(makePose(w), null, h, ts);
        if (r) {
          fired = true;
          break;
        }
        ts += 33;
      }
      if (fired) falseTriggers++;
    }
    expect(falseTriggers / idleTrials).toBeLessThan(0.05);
  });

  // =========================================================================
  // 2. ±10° & ±20° OFF-AXIS CAMERA TILT (+ 5–15% HAND VARIANCE) >= 95% ACC
  // =========================================================================
  it('2A. ±10° & ±20° Off-Axis Tilt (+ 8% variance) on ALL 36 real vsl_clean_templates (Observer & POV): >= 95% accuracy (<= 5% error)', () => {
    const cleanData = JSON.parse(fs.readFileSync(CLEAN_TEMPLATES_PATH, 'utf8'));
    const obsSamples = cleanData.observer.map((s) => ({
      ...s,
      isRealVsl: true,
      title: s.label_vi || s.label
    }));
    const povSamples = cleanData.pov.map((s) => ({
      ...s,
      isRealVsl: true,
      title: s.label_vi || s.label
    }));

    const obsClf = new DtwGestureClassifier({
      featureLayout: FEATURE_LAYOUTS.OBSERVER,
      realMaxAllowedDistance: 3.85
    });
    obsClf.loadDataset(obsSamples);

    const povClf = new DtwGestureClassifier({
      featureLayout: FEATURE_LAYOUTS.POV,
      realMaxAllowedDistance: 3.85
    });
    povClf.loadDataset(povSamples);

    // Pick 1 canonical template per unique class (36 classes) and test across ±10° and ±20° yaw/pitch
    const uniqueObs = [];
    const seenObs = new Set();
    for (const s of obsSamples) {
      if (!seenObs.has(s.label)) {
        seenObs.add(s.label);
        uniqueObs.push(s);
      }
    }
    const uniquePov = [];
    const seenPov = new Set();
    for (const s of povSamples) {
      if (!seenPov.has(s.label)) {
        seenPov.add(s.label);
        uniquePov.push(s);
      }
    }

    const tiltConfigs = [
      { name: '+10° yaw', yaw: 10, pitch: 5 },
      { name: '-10° yaw', yaw: -10, pitch: -5 },
      { name: '+20° yaw', yaw: 20, pitch: 10 },
      { name: '-20° yaw', yaw: -20, pitch: -10 }
    ];

    let obsCorrect = 0;
    let obsTotal = 0;
    const obsFailures = [];
    let povCorrect = 0;
    let povTotal = 0;
    const povFailures = [];

    for (let cIdx = 0; cIdx < tiltConfigs.length; cIdx++) {
      const cfg = tiltConfigs[cIdx];
      for (let i = 0; i < uniqueObs.length; i++) {
        const s = uniqueObs[i];
        const tilted = tiltAndPerturbSequence162(s.sequence, cfg.yaw, cfg.pitch, 0.08, 1000 + cIdx * 100 + i);
        const pred = obsClf.predict(tilted);
        obsTotal++;
        if (pred && pred.label === s.label) {
          obsCorrect++;
        } else {
          obsFailures.push(`${cfg.name}:${s.label}->${pred?.label}(d=${pred?.distance})`);
        }
      }
      for (let i = 0; i < uniquePov.length; i++) {
        const s = uniquePov[i];
        const tilted = tiltAndPerturbSequence162(s.sequence, cfg.yaw, cfg.pitch, 0.08, 2000 + cIdx * 100 + i);
        const pred = povClf.predict(tilted);
        povTotal++;
        if (pred && pred.label === s.label) {
          povCorrect++;
        } else {
          povFailures.push(`${cfg.name}:${s.label}->${pred?.label}(d=${pred?.distance})`);
        }
      }
    }

    const obsAcc = obsCorrect / obsTotal;
    const povAcc = povCorrect / povTotal;
    expect(obsAcc, `Observer ±10°/±20° failures (${obsFailures.length}/${obsTotal}): ${obsFailures.slice(0, 8).join(', ')}`).toBeGreaterThanOrEqual(0.95);
    expect(povAcc, `POV ±10°/±20° failures (${povFailures.length}/${povTotal}): ${povFailures.slice(0, 8).join(', ')}`).toBeGreaterThanOrEqual(0.95);
  });

  it('2B. Live 3D MediaPipe Landmark ±10° & ±20° Tilt (+ 5–15% variance) through ObserverPipeline, PovPipeline & Static Prototypes: >= 95%', () => {
    const rng = mulberry32(303);
    const enrolledSigns = [
      { label: 'chao_ban', title: 'Xin chào', handOpts: { open: true } },
      { label: 'tuyet_voi', title: 'Tuyệt vời', handOpts: { open: false, ok: true } },
      { label: 'dong_y', title: 'Đồng ý', handOpts: { open: false, thumbUp: true } },
      { label: 'chien_thang', title: 'Chiến thắng', handOpts: { open: false, victory: true } },
      { label: 'yeu_thuong', title: 'Yêu thương', handOpts: { open: false, ily: true } }
    ];

    const prototypes = enrolledSigns.map((s) => ({
      label: s.label,
      title: s.title,
      handPoints: makeHand(s.handOpts)
    }));

    const angles = [
      [10, 0], [-10, 0], [0, 10], [0, -10],
      [20, 0], [-20, 0], [20, 15], [-20, -15]
    ];

    let protoCorrect = 0;
    let protoTotal = 0;
    let invMaxDist = 0;

    for (const s of enrolledSigns) {
      const baseHand = makeHand(s.handOpts);
      const baseVec = extractObserverFrameVector(makePose(baseHand[0]), null, baseHand);
      const baseSig = extractAngleInvariantFrameSignature(baseVec);

      for (const [yaw, pitch] of angles) {
        const variance = 0.05 + rng() * 0.10; // 5–15% hand landmark variance
        const tiltedHand = perturbHandLandmarks(rotatePoints3D(baseHand, yaw, pitch, 0, baseHand[0]), variance, rng);
        const match = matchStaticPosePrototypes(tiltedHand, prototypes);
        protoTotal++;
        if (match && match.label === s.label) protoCorrect++;

        // Verify pure SO(3) invariance on 162-dim frame vectors at ±10°/±20°
        const pureRotHand = rotatePoints3D(baseHand, yaw, pitch, 0, baseHand[0]);
        const rotVec = extractObserverFrameVector(makePose(pureRotHand[0]), null, pureRotHand);
        const rotSig = extractAngleInvariantFrameSignature(rotVec);
        const d = computeAngleInvariantFrameDistance(baseSig, rotSig, { armAngleWeight: 0 });
        if (d > invMaxDist) invMaxDist = d;
      }
    }

    expect(protoCorrect / protoTotal).toBeGreaterThanOrEqual(0.95);
    expect(invMaxDist).toBeLessThan(0.05);

    // Also verify detectStaticSign on open hand, OK, thumbUp, victory at ±10° and ±20°
    let heurCorrect = 0;
    let heurTotal = 0;
    for (const s of enrolledSigns.slice(0, 4)) {
      const baseHand = makeHand(s.handOpts);
      for (const [yaw, pitch] of [[10, 5], [-10, -5], [20, 10], [-20, -10]]) {
        const tilted = rotatePoints3D(baseHand, yaw, pitch, 0, baseHand[0]);
        const hit = detectStaticSign(tilted);
        heurTotal++;
        if (hit && hit.label === s.label) heurCorrect++;
      }
    }
    expect(heurCorrect / heurTotal).toBeGreaterThanOrEqual(0.95);
  });

  // =========================================================================
  // 3. CONTINUOUS MULTI-SIGN SENTENCE TRANSLATION (3–5 SIGNS, 0 DROPS, DIACRITICS)
  // =========================================================================
  it('3. Continuous 3–5 sign sentences: uninterrupted stream -> fluent Vietnamese with diacritics (0 underscores, 0 dropped signs)', async () => {
    registerOpenVocabLabels({
      chao_moi_nguoi: 'chào mọi người',
      bun_dau: 'bún đậu',
      bun_dau_mam_tom: 'bún đậu mắm tôm',
      bao_nhieu_tien: 'bao nhiêu tiền',
      giup_do: 'giúp đỡ',
      cam_on: 'cảm ơn',
      uong_nuoc: 'uống nước'
    });

    const testSentences = [
      {
        tokens: ['chao_ban', 'toi', 'muon', 'giup_do'],
        mustIncludeAny: ['chào', 'giúp']
      },
      {
        tokens: ['chao_moi_nguoi', 'toi', 'muon', 'an', 'bun_dau'],
        mustIncludeAny: ['chào', 'bún đậu']
      },
      {
        tokens: ['xin_loi', 'toi', 'can', 'uong_nuoc', 'cam_on'],
        mustIncludeAny: ['xin lỗi', 'nước', 'cảm ơn']
      }
    ];

    for (const tc of testSentences) {
      const sb = new SentenceBuilder({ bufferWindowMs: 12000, clauseSilenceMs: 12000 });
      let ts = 1000;
      let lastRes = null;
      for (const tok of tc.tokens) {
        lastRes = sb.addBeamStep([{ label: tok, confidence: 0.90 }], { timestamp: ts });
        ts += 650;
      }
      expect(lastRes).not.toBeNull();
      expect(lastRes.text).toBeTruthy();
      expect(lastRes.text).not.toContain('_');
      // Must contain Vietnamese diacritics
      expect(/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(lastRes.text)).toBe(true);
      const lower = lastRes.text.toLowerCase();
      for (const kw of tc.mustIncludeAny) {
        expect(lower).toContain(kw);
      }
    }

    // End-to-end async ensemble stream: 4 consecutive signs dispatched back-to-back into ObserverPipeline -> SentenceBuilder
    // Must deliver all signs (0 drops) and assemble a clean Vietnamese sentence
    const seq4 = ['chao_ban', 'toi', 'muon', 'bun_dau_mam_tom'];
    const delivered = [];
    const sbLive = new SentenceBuilder({ bufferWindowMs: 12000, clauseSilenceMs: 12000 });
    let callIdx = 0;
    const fakeSignNet = {
      isReady: () => true,
      getLabelVi: (l) => ({
        chao_ban: 'xin chào',
        toi: 'tôi',
        muon: 'muốn',
        bun_dau_mam_tom: 'bún đậu mắm tôm'
      }[l] || l),
      predict: async () => {
        const lbl = seq4[Math.min(callIdx++, seq4.length - 1)];
        await new Promise((r) => setTimeout(r, 8));
        return {
          label: lbl,
          confidence: 0.91,
          margin: 0.55,
          topK: [{ label: lbl, confidence: 0.91, score: 0.91, prob: 0.91 }]
        };
      }
    };

    const obsPipe = new ObserverPipeline({ getSamples: () => [] }, () => {}, {
      signNetEngine: fakeSignNet,
      onEnsembleResult: (det) => {
        delivered.push(det.label);
        sbLive.addBeamStep([{ label: det.label, confidence: det.confidence }], { timestamp: 1000 + delivered.length * 600 });
      }
    });

    const dummySeq = Array.from({ length: 35 }, () => new Float32Array(162));
    for (let i = 0; i < seq4.length; i++) {
      obsPipe._dispatchEnsembleAsync(dummySeq, null, 1000 + i * 600);
      await new Promise((r) => setTimeout(r, 15));
    }
    await new Promise((r) => setTimeout(r, 60));

    expect(delivered).toEqual(seq4);
    const transcript = sbLive.getFullTranscript();
    expect(transcript).not.toContain('_');
    expect(transcript.toLowerCase()).toContain('bún đậu mắm tôm');
  });

  // =========================================================================
  // 4. WHOLE-SENTENCE 3D ROBOT PLAYBACK (NO LETTER-BY-LETTER FALLBACK)
  // =========================================================================
  it('4. Whole-Sentence 3D Robot Playback: buildRobotTeachingPlan + findWholeSentenceMotionClip prioritizes whole-sentence clips over fingerspelling', () => {
    const motionLib = JSON.parse(fs.readFileSync(MOTION_LIB_PATH, 'utf8'));
    setVslMotionLibrary(motionLib, { source: 'auto_corpus' });
    registerMotionLibraryVocabulary(motionLib);

    // 4A. Real multi-word sentence clips already in vsl_robot_motion_library.json
    const realLibrarySentences = [
      { text: 'Bạn ăn cơm rồi chưa?', expectedKey: 'ban_an_com_roi_chua' },
      { text: '1 ly cà phê giá bao nhiêu tiền ?', expectedKey: '1_ly_ca_phe_gia_bao_nhieu_tien' },
      { text: 'Bạn bao nhiêu tuổi ?', expectedKey: 'ban_bao_nhieu_tuoi' },
      { text: 'Bây giờ bạn có bận không ?', expectedKey: 'bay_gio_ban_co_ban_khong' }
    ];

    for (const tc of realLibrarySentences) {
      const hit = findWholeSentenceMotionClip(tc.text);
      expect(hit, `findWholeSentenceMotionClip("${tc.text}")`).not.toBeNull();
      expect(hit.poseKey).toBe(tc.expectedKey);

      const plan = buildRobotTeachingPlan(tc.text);
      expect(plan.isWholeSentenceClip).toBe(true);
      expect(plan.hasFingerspelling).toBe(false);
      expect(plan.poseKeys).toEqual([tc.expectedKey]);
      expect(plan.steps[0].motionSource).toBe('video_3d');

      const sampled = sampleMotionClip(hit.clip, 0.5);
      expect(sampled).not.toBeNull();
      expect(sampled.rightArm.shoulderQ).toHaveLength(4);
      expect(sampled.rightArm.fingers).toHaveLength(5);
    }

    // 4B. Everyday Vietnamese phrases explicitly called out in Section C/D:
    // "bún đậu mắm tôm" and "tôi tên là" must NOT fall back to letter-by-letter fingerspelling!
    const everydayPhrases = [
      'bún đậu mắm tôm',
      'tôi tên là',
      'bạn ăn cơm rồi chưa'
    ];
    for (const phrase of everydayPhrases) {
      const plan = buildRobotTeachingPlan(phrase);
      expect(
        plan.hasFingerspelling,
        `buildRobotTeachingPlan("${phrase}") fell back to fingerspelling: poseKeys=${JSON.stringify(plan.poseKeys)}`
      ).toBe(false);
      expect(plan.poseKeys.length).toBeGreaterThanOrEqual(1);
    }
  });
});
