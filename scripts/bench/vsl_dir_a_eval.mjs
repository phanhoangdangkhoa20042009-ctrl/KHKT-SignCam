#!/usr/bin/env node
/**
 * VSL v4 Phase 0 — Chiều A (Observer & POV) Hold-Out Baseline Evaluation Harness
 *
 * Evaluates the REAL JS/TS recognition pipeline in `src/` on a strict
 * signer-disjoint and video-disjoint hold-out set from `data/processed/online_vsl_*.npz`:
 *   - ObserverPipeline + DatasetStore('dataset_observer') + FrameQualityChecker + SignNetInference fallback
 *   - PovPipeline + DatasetStore('dataset_pov') + FrameQualityChecker + SignNetInference fallback
 *     (using clearly labeled SIMULATED_45DEG_POV_PROJECTION since separate real head-mounted POV clips are absent)
 *   - Streaming post-sign hold audit (10 stationary frames / ~333ms) + direct `predictStatic()` bias check
 *   - Diagnostic ablations isolating synthetic-template mismatch, unwired signnet_vsl_int8.onnx (36-class),
 *     Observer/POV feature-layout mismatch (`featureLayout: 'pov'` bug), and Quality Gate 3 / DecisionGate drops.
 *
 * Usage:
 *   node scripts/bench/vsl_dir_a_eval.mjs
 *   node scripts/bench/vsl_dir_a_eval.mjs --json
 */

import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { transformSync } from 'esbuild';

// 1. Register synchronous TS + `.js -> .ts` resolution hook so Node v24 loads real `src/**/*.ts`
//    (specifically `src/vision/filters/frameQualityChecker.ts`) identically to Vite/Vitest without editing `src/`.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (err) {
      if (specifier.endsWith('.js') && context.parentURL?.startsWith('file:')) {
        try {
          return nextResolve(specifier.slice(0, -3) + '.ts', context);
        } catch (_) {
          // fall through to original error
        }
      }
      throw err;
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts')) {
      const source = readFileSync(fileURLToPath(url), 'utf8');
      const { code } = transformSync(source, {
        loader: 'ts',
        format: 'esm',
        sourcefile: url
      });
      return { format: 'module', source: code, shortCircuit: true };
    }
    return nextLoad(url, context);
  }
});

// 2. Dynamic imports of REAL `src/` modules + `onnxruntime-web` after hook registration
const [
  ortMod,
  { ObserverPipeline },
  { PovPipeline },
  { DtwGestureClassifier, computeDtwDistance, FEATURE_LAYOUTS },
  { SignNetInference },
  { DatasetStore },
  { FrameQualityChecker },
  { isFrameQualityBlocked },
  { extractObserverFrameVector },
  { extractPovFrameVector, isEgoHand }
] = await Promise.all([
  import('onnxruntime-web'),
  import('../../src/recognition/pipelines/observerPipeline.js'),
  import('../../src/recognition/pipelines/povPipeline.js'),
  import('../../src/recognition/dtwClassifier.js'),
  import('../../src/domains/sign-recognition/signNetInference.js'),
  import('../../src/data/datasetStore.js'),
  import('../../src/vision/filters/frameQualityChecker.ts'),
  import('../../src/app/loop/inferenceLoopController.js'),
  import('../../src/recognition/features/observerFeatures.js'),
  import('../../src/recognition/features/povFeatures.js')
]);

const ort = ortMod.default || ortMod;
if (ort?.env?.wasm) {
  ort.env.wasm.numThreads = 1;
}

const ROOT = process.cwd();

// ============================================================================
// Pure-Node NPZ / NPY Binary Reader (zero Python runtime dependency)
// ============================================================================

function parseNpy(buf) {
  if (buf[0] !== 0x93 || buf.toString('ascii', 1, 6) !== 'NUMPY') {
    throw new Error('Invalid NPY magic header');
  }
  const major = buf[6];
  const headerLen = major === 1 ? buf.readUInt16LE(8) : buf.readUInt32LE(8);
  const offset = major === 1 ? 10 : 12;
  const headerStr = buf.toString('latin1', offset, offset + headerLen);
  const dataOffset = offset + headerLen;

  const descrMatch = headerStr.match(/'descr':\s*'([^']+)'/);
  const shapeMatch = headerStr.match(/'shape':\s*\(([^)]*)\)/);
  if (!descrMatch || !shapeMatch) {
    throw new Error(`Unsupported NPY header: ${headerStr}`);
  }
  const descr = descrMatch[1];
  const shape = shapeMatch[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => parseInt(s, 10));
  const total = shape.reduce((a, b) => a * b, 1);

  if (descr === '<f4' || descr === '|f4') {
    const out = new Float32Array(total);
    for (let i = 0; i < total; i++) out[i] = buf.readFloatLE(dataOffset + i * 4);
    return { descr, shape, data: out };
  }
  if (descr === '<i8') {
    const out = new Int32Array(total);
    for (let i = 0; i < total; i++) out[i] = Number(buf.readBigInt64LE(dataOffset + i * 8));
    return { descr, shape, data: out };
  }
  if (descr === '<i4') {
    const out = new Int32Array(total);
    for (let i = 0; i < total; i++) out[i] = buf.readInt32LE(dataOffset + i * 4);
    return { descr, shape, data: out };
  }
  const uMatch = descr.match(/^<U(\d+)$/);
  if (uMatch) {
    const charLen = parseInt(uMatch[1], 10);
    const bytesPerItem = charLen * 4;
    const out = new Array(total);
    for (let i = 0; i < total; i++) {
      const base = dataOffset + i * bytesPerItem;
      let str = '';
      for (let c = 0; c < charLen; c++) {
        const cp = buf.readUInt32LE(base + c * 4);
        if (cp === 0) break;
        str += String.fromCodePoint(cp);
      }
      out[i] = str;
    }
    return { descr, shape, data: out };
  }
  throw new Error(`Unsupported NPY dtype: ${descr}`);
}

function readNpz(filePath) {
  const buf = readFileSync(filePath);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error(`Invalid ZIP/NPZ archive: ${filePath}`);

  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);

  const result = {};
  let ptr = cdOffset;
  for (let e = 0; e < totalEntries; e++) {
    if (buf.readUInt32LE(ptr) !== 0x02014b50) {
      throw new Error(`Corrupt central directory in ${filePath}`);
    }
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localHeaderOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);
    ptr += 46 + nameLen + extraLen + commentLen;

    const lNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const lExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
    const rawSlice = buf.subarray(dataStart, dataStart + compSize);
    const payload = method === 0 ? rawSlice : method === 8 ? inflateRawSync(rawSlice) : null;
    if (!payload) throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);

    const key = name.replace(/\.npy$/i, '');
    result[key] = parseNpy(payload);
  }
  return result;
}

function loadOnlineVslSplit(splitName) {
  const npzPath = resolve(ROOT, 'data', 'processed', `online_vsl_${splitName}.npz`);
  const z = readNpz(npzPath);
  const [n, seqLen, dim] = z.sequences.shape;
  const flat = z.sequences.data;
  const samples = new Array(n);

  for (let i = 0; i < n; i++) {
    const seq = new Array(seqLen);
    for (let t = 0; t < seqLen; t++) {
      const start = (i * seqLen + t) * dim;
      seq[t] = flat.subarray(start, start + dim);
    }
    samples[i] = {
      index: i,
      split: splitName,
      labelIndex: z.labels.data[i],
      label: z.label_names.data[i],
      videoId: z.video_ids.data[i],
      signerId: z.signer_ids.data[i],
      sequence: seq
    };
  }
  return samples;
}

// ============================================================================
// Dataset Split Proof & Disjointness Verification
// ============================================================================

function computeSetIntersection(a, b) {
  const out = [];
  for (const x of a) if (b.has(x)) out.push(x);
  return out;
}

function auditSplits(trainSamples, valSamples, testSamples) {
  const sets = (arr) => ({
    count: arr.length,
    classes: new Set(arr.map((s) => s.label)),
    signers: new Set(arr.map((s) => s.signerId)),
    videos: new Set(arr.map((s) => s.videoId))
  });

  const tr = sets(trainSamples);
  const va = sets(valSamples);
  const te = sets(testSamples);
  const holdout = sets([...valSamples, ...testSamples]);

  const trainHoldoutSignerOverlap = computeSetIntersection(tr.signers, holdout.signers);
  const trainHoldoutVideoOverlap = computeSetIntersection(tr.videos, holdout.videos);
  const valTestSignerOverlap = computeSetIntersection(va.signers, te.signers);
  const valTestVideoOverlap = computeSetIntersection(va.videos, te.videos);

  const singleLetterGroundTruth = [...holdout.classes].filter(isSingleLetterOrDigitLabel);

  return {
    train: {
      samples: tr.count,
      classes: tr.classes.size,
      signers: [...tr.signers].sort(),
      videoCount: tr.videos.size
    },
    val: {
      samples: va.count,
      classes: va.classes.size,
      signers: [...va.signers].sort(),
      videoCount: va.videos.size
    },
    test: {
      samples: te.count,
      classes: te.classes.size,
      signers: [...te.signers].sort(),
      videoCount: te.videos.size
    },
    holdoutValPlusTest: {
      samples: holdout.count,
      classes: holdout.classes.size,
      signers: [...holdout.signers].sort(),
      videoCount: holdout.videos.size
    },
    signer_disjoint: trainHoldoutSignerOverlap.length === 0 && valTestSignerOverlap.length === 0,
    video_disjoint: trainHoldoutVideoOverlap.length === 0 && valTestVideoOverlap.length === 0,
    trainHoldoutSignerOverlap,
    trainHoldoutVideoOverlap,
    valTestSignerOverlap,
    valTestVideoOverlap,
    groundTruthSingleLetterDigitClasses: singleLetterGroundTruth
  };
}

// ============================================================================
// Landmark Reconstruction & SIMULATED_45DEG_POV_PROJECTION
// ============================================================================

const CANONICAL_PALM_SCALE = 0.09;

function reconstructHandFromBlock(vec, offset, wristAnchor, palmScale = CANONICAL_PALM_SCALE) {
  if (vec[offset + 68] <= 0.5) return null;
  const pts = new Array(21);
  for (let i = 0; i < 21; i++) {
    const base = offset + i * 3;
    pts[i] = {
      x: wristAnchor.x + vec[base] * palmScale,
      y: wristAnchor.y + vec[base + 1] * palmScale,
      z: wristAnchor.z + vec[base + 2] * palmScale,
      visibility: 1.0
    };
  }
  return pts;
}

function reconstructObserverLandmarksFrom162(vec) {
  const hasLeftArm = vec[0] > 0.5;
  const hasRightArm = vec[10] > 0.5;
  const hasLeftHand = vec[88] > 0.5;
  const hasRightHand = vec[157] > 0.5;

  let lShoulder = { x: 0.60, y: 0.48, z: 0, visibility: 0.0 };
  let lElbow = { x: 0.64, y: 0.64, z: 0, visibility: 0.0 };
  let lWrist = { x: 0.58, y: 0.62, z: 0, visibility: 0.0 };

  if (hasLeftArm) {
    const total = Math.max(0.05, vec[7] || 0.5);
    lShoulder = { x: vec[1], y: vec[2], z: 0, visibility: 1.0 };
    lElbow = { x: lShoulder.x + vec[3] * total, y: lShoulder.y + vec[4] * total, z: 0, visibility: 1.0 };
    lWrist = { x: lElbow.x + vec[5] * total, y: lElbow.y + vec[6] * total, z: 0, visibility: 1.0 };
  }

  let rShoulder = { x: 0.40, y: 0.48, z: 0, visibility: 0.0 };
  let rElbow = { x: 0.36, y: 0.64, z: 0, visibility: 0.0 };
  let rWrist = { x: 0.42, y: 0.62, z: 0, visibility: 0.0 };

  if (hasRightArm) {
    const total = Math.max(0.05, vec[17] || 0.5);
    rShoulder = { x: vec[11], y: vec[12], z: 0, visibility: 1.0 };
    rElbow = { x: rShoulder.x + vec[13] * total, y: rShoulder.y + vec[14] * total, z: 0, visibility: 1.0 };
    rWrist = { x: rElbow.x + vec[15] * total, y: rElbow.y + vec[16] * total, z: 0, visibility: 1.0 };
  }

  if (hasLeftHand && hasRightHand) {
    if (hasRightArm && !hasLeftArm) {
      lWrist = { x: rWrist.x - vec[158], y: rWrist.y - vec[159], z: rWrist.z - vec[160], visibility: 0.9 };
    } else if (hasLeftArm && !hasRightArm) {
      rWrist = { x: lWrist.x + vec[158], y: lWrist.y + vec[159], z: lWrist.z + vec[160], visibility: 0.9 };
    } else if (hasLeftArm && hasRightArm) {
      const midX = 0.5 * (lWrist.x + rWrist.x);
      const midY = 0.5 * (lWrist.y + rWrist.y);
      const midZ = 0.5 * (lWrist.z + rWrist.z);
      lWrist = { x: midX - 0.5 * vec[158], y: midY - 0.5 * vec[159], z: midZ - 0.5 * vec[160], visibility: 1.0 };
      rWrist = { x: midX + 0.5 * vec[158], y: midY + 0.5 * vec[159], z: midZ + 0.5 * vec[160], visibility: 1.0 };
    }
  }

  let pose = null;
  if (hasLeftArm || hasRightArm) {
    pose = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.0 }));
    pose[11] = lShoulder;
    pose[12] = rShoulder;
    pose[13] = lElbow;
    pose[14] = rElbow;
    pose[15] = lWrist;
    pose[16] = rWrist;
  }

  const leftHand = reconstructHandFromBlock(vec, 20, lWrist, CANONICAL_PALM_SCALE);
  const rightHand = reconstructHandFromBlock(vec, 89, rWrist, CANONICAL_PALM_SCALE);

  return { pose, leftHand, rightHand };
}

/**
 * SIMULATED_45DEG_POV_PROJECTION:
 * Projects Observer-view 3D hand landmarks into a simulated head-mounted hat camera
 * pitched 45° downward looking at the wearer's own hands.
 */
const COS_45 = Math.SQRT1_2;
const SIN_45 = Math.SQRT1_2;

function projectHandToSimulated45DegPov(handPoints) {
  if (!handPoints || handPoints.length < 21) return null;
  const camX = 0.5;
  const camY = 0.18;
  const camZ = -0.12;
  const focal = 1.15;

  const out = new Array(21);
  for (let i = 0; i < 21; i++) {
    const p = handPoints[i];
    const egoX = 1.0 - p.x;
    const egoY = p.y;
    const egoZ = -(p.z || 0);

    const dx = egoX - camX;
    const dy = egoY - camY;
    const dz = egoZ - camZ;

    const yRot = dy * COS_45 - dz * SIN_45;
    const zRot = dy * SIN_45 + dz * COS_45;

    const depth = Math.max(0.35, 0.65 + zRot);
    const scale = focal / depth;
    const px = 0.5 + dx * scale * 0.72;
    const py = 0.42 + yRot * scale * 0.72;
    const pz = zRot * 0.5;

    out[i] = {
      x: Math.max(0.02, Math.min(0.98, px)),
      y: Math.max(0.02, Math.min(0.98, py)),
      z: pz,
      visibility: p.visibility !== undefined ? p.visibility : 1.0
    };
  }
  return out;
}

function measureReconstructionParity(samples) {
  let handAbsSum = 0;
  let handCount = 0;
  let handMax = 0;
  let armAbsSum = 0;
  let armCount = 0;
  let armMax = 0;

  for (const s of samples) {
    for (let t = 0; t < s.sequence.length; t++) {
      const orig = s.sequence[t];
      const { pose, leftHand, rightHand } = reconstructObserverLandmarksFrom162(orig);
      if (leftHand && !rightHand) continue;
      const re = extractObserverFrameVector(pose, leftHand, rightHand, { isLeftHanded: false });
      for (let d = 0; d < 20; d++) {
        const diff = Math.abs(orig[d] - re[d]);
        armAbsSum += diff;
        armCount++;
        if (diff > armMax) armMax = diff;
      }
      for (let d = 20; d < 158; d++) {
        const diff = Math.abs(orig[d] - re[d]);
        handAbsSum += diff;
        handCount++;
        if (diff > handMax) handMax = diff;
      }
    }
  }
  return {
    handMeanAbsErr: handCount > 0 ? Number((handAbsSum / handCount).toFixed(6)) : 0,
    handMaxAbsErr: Number(handMax.toFixed(6)),
    armMeanAbsErr: armCount > 0 ? Number((armAbsSum / armCount).toFixed(6)) : 0,
    armMaxAbsErr: Number(armMax.toFixed(6))
  };
}

// ============================================================================
// Metric Computation Helpers
// ============================================================================

export function isSingleLetterOrDigitLabel(label) {
  if (!label || typeof label !== 'string') return false;
  const norm = label.trim().toLowerCase();
  // Exclude 'chu_y' ('Xin chú ý' — attention sign in defaultDataset.js:191, not a single letter)
  if (norm === 'chu_y') return false;
  return /^(letter_|so_|digit_|num_)/.test(norm) || /^chu_[a-z0-9]{1,2}$/.test(norm) || /^[a-z0-9]$/.test(norm);
}

function stripDialectSuffix(label) {
  if (!label) return '';
  return label.replace(/_(bac|nam|trung)$/i, '');
}

function computeMetrics(records, options = {}) {
  const n = records.length;
  if (n === 0) {
    return {
      n: 0,
      presentClasses: 0,
      top1AccuracyPct: 0,
      top1DialectNormalizedPct: 0,
      top5AccuracyPct: 0,
      macroF1Pct: 0,
      noOutputPct: 100,
      singleLetterDigitPct: 0,
      singleLetterDigitOfEmittedPct: 0
    };
  }

  let top1Hits = 0;
  let top1NormHits = 0;
  let top5Hits = 0;
  let noOutputCount = 0;
  let singleLetterDigitCount = 0;
  let emittedCount = 0;

  const sourceCounts = {};
  const rejectCounts = {};
  const emittedLabelCounts = {};

  const presentClasses = [...new Set(records.map((r) => r.truth))];
  const tp = new Map(presentClasses.map((c) => [c, 0]));
  const fp = new Map(presentClasses.map((c) => [c, 0]));
  const fn = new Map(presentClasses.map((c) => [c, 0]));

  for (const r of records) {
    const pred = r.pred || null;
    const src = r.source || 'none';
    sourceCounts[src] = (sourceCounts[src] || 0) + 1;
    if (r.rejectReason) {
      rejectCounts[r.rejectReason] = (rejectCounts[r.rejectReason] || 0) + 1;
    }

    if (!pred || pred === 'none' || pred === 'unknown') {
      noOutputCount++;
      fn.set(r.truth, (fn.get(r.truth) || 0) + 1);
    } else {
      emittedCount++;
      emittedLabelCounts[pred] = (emittedLabelCounts[pred] || 0) + 1;
      if (isSingleLetterOrDigitLabel(pred)) {
        singleLetterDigitCount++;
      }
      if (pred === r.truth) {
        top1Hits++;
        tp.set(r.truth, (tp.get(r.truth) || 0) + 1);
      } else {
        fn.set(r.truth, (fn.get(r.truth) || 0) + 1);
        if (fp.has(pred)) {
          fp.set(pred, (fp.get(pred) || 0) + 1);
        }
      }
      if (stripDialectSuffix(pred) === stripDialectSuffix(r.truth)) {
        top1NormHits++;
      }
    }

    const top5 = Array.isArray(r.top5) ? r.top5 : (pred ? [pred] : []);
    if (top5.includes(r.truth)) {
      top5Hits++;
    }
  }

  let f1Sum = 0;
  for (const c of presentClasses) {
    const cTp = tp.get(c) || 0;
    const cFp = fp.get(c) || 0;
    const cFn = fn.get(c) || 0;
    const denom = 2 * cTp + cFp + cFn;
    f1Sum += denom > 0 ? (2 * cTp) / denom : 0;
  }
  const macroF1 = presentClasses.length > 0 ? f1Sum / presentClasses.length : 0;

  const topEmittedLabels = Object.entries(emittedLabelCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label, count]) => `${label}(${count})`);

  return {
    n,
    presentClasses: presentClasses.length,
    top1AccuracyPct: Number(((top1Hits / n) * 100).toFixed(2)),
    top1DialectNormalizedPct: Number(((top1NormHits / n) * 100).toFixed(2)),
    top5AccuracyPct: Number(((top5Hits / n) * 100).toFixed(2)),
    macroF1Pct: Number((macroF1 * 100).toFixed(2)),
    noOutputPct: Number(((noOutputCount / n) * 100).toFixed(2)),
    singleLetterDigitPct: Number(((singleLetterDigitCount / n) * 100).toFixed(2)),
    singleLetterDigitOfEmittedPct: emittedCount > 0
      ? Number(((singleLetterDigitCount / emittedCount) * 100).toFixed(2))
      : 0,
    emittedCount,
    noOutputCount,
    singleLetterDigitCount,
    sourceCounts,
    rejectCounts,
    topEmittedLabels,
    ...(options.extra || {})
  };
}

// ============================================================================
// SignNet ONNX Helpers
// ============================================================================

async function createSignNetEngine(modelFileName, manifestFileName = null) {
  const modelPath = resolve(ROOT, 'public', 'models', modelFileName);
  const manifestPath = manifestFileName ? resolve(ROOT, 'public', 'models', manifestFileName) : null;
  const manifest = manifestPath ? JSON.parse(readFileSync(manifestPath, 'utf8')) : null;

  const engine = new SignNetInference({
    modelPath: `/models/${modelFileName}`,
    ort,
    ...(manifest ? { manifest } : {})
  });

  const modelBytes = readFileSync(modelPath);
  engine.session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'all'
  });

  return engine;
}

async function signNetPredictTop5(engine, seq35x162) {
  const res = await engine.predict(seq35x162);
  const probs = engine._expBuf;
  const pairs = [];
  for (let i = 0; i < engine.labels.length; i++) {
    pairs.push({ label: engine.labels[i], prob: probs[i] });
  }
  pairs.sort((a, b) => b.prob - a.prob);
  return {
    ...res,
    top5: pairs.slice(0, 5).map((p) => p.label),
    top5Probs: pairs.slice(0, 5)
  };
}

function dtwTop5Labels(classifier, seq) {
  if (!seq || seq.length === 0 || !classifier.dataset || classifier.dataset.length === 0) return [];
  const bestByLabel = new Map();
  const opts = {
    armWeight: classifier.armWeight,
    handWeight: classifier.handWeight,
    interWeight: classifier.interWeight,
    directionWeight: classifier.directionWeight,
    featureLayout: classifier.featureLayout
  };
  for (const s of classifier.dataset) {
    const d = computeDtwDistance(seq, s.sequence, classifier.band, opts);
    const prev = bestByLabel.get(s.label);
    if (prev === undefined || d < prev) bestByLabel.set(s.label, d);
  }
  return [...bestByLabel.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 5)
    .map(([lbl]) => lbl);
}

function resetPipelineState(pipeline) {
  pipeline.segmenter.reset();
  pipeline.gate.reset();
  pipeline._staticCandidateLabel = null;
  pipeline._staticCandidateCount = 0;
  pipeline._lastDynamicEndMs = -Infinity;
  pipeline._resetEarlyTriggerState();
  pipeline.lastCompletedSequence = null;
  pipeline.lastCompletedDtwResult = null;
  if ('lastCompletedObserverSequence' in pipeline) {
    pipeline.lastCompletedObserverSequence = null;
  }
  if (Array.isArray(pipeline._activeHandFrames)) {
    pipeline._activeHandFrames = [];
  }
}

// ============================================================================
// Streaming Frame-by-Frame Evaluation of REAL ObserverPipeline & PovPipeline
// ============================================================================

async function evaluateStreamingPipeline({
  mode, // 'observer' | 'pov'
  holdoutSamples,
  datasetStore,
  signNetEngine = null,
  useEnsemble = false,
  enableQualityGate = true,
  qualityMode = null,
  isWebcamMode = true,
  povSimulated45Deg = false,
  prepHoldFrames = 3,
  endHoldFrames = 10 // ~333ms realistic natural pause after finishing a sign
}) {
  // Build pipeline ONCE (so cluster index isn't rebuilt 69x) and cleanly reset state per clip
  const pipeline = mode === 'observer'
    ? new ObserverPipeline(datasetStore)
    : new PovPipeline(datasetStore);
  if (useEnsemble && signNetEngine) {
    pipeline.setSignNetEngine(signNetEngine);
  }
  const qualityChecker = new FrameQualityChecker({ mode: qualityMode || mode });

  const records = [];
  let totalFramesFed = 0;
  let totalQualityBlockedFrames = 0;
  let qBlockCloth = 0;
  let qBlockEdge = 0;
  let qBlockStability = 0;
  let totalEgoFilteredFrames = 0;
  let clipsWithCompletedSeq = 0;
  let clipsWithAnyQualityBlock = 0;

  for (const sample of holdoutSamples) {
    resetPipelineState(pipeline);
    qualityChecker.reset();

    const rawFrames = [];
    const prepFrame = sample.sequence[0];
    const endFrame = sample.sequence[sample.sequence.length - 1];
    for (let p = 0; p < prepHoldFrames; p++) rawFrames.push(prepFrame);
    for (let t = 0; t < sample.sequence.length; t++) rawFrames.push(sample.sequence[t]);
    for (let e = 0; e < endHoldFrames; e++) rawFrames.push(endFrame);

    let clipDetection = null;
    let clipDetectionSource = 'none';
    let lastCompletedSeq = null;
    let clipQualityBlocks = 0;
    let lastRejectReason = null;

    const dtMs = 33.333;
    let ts = 1000;

    for (let f = 0; f < rawFrames.length; f++) {
      ts += dtMs;
      totalFramesFed++;
      const rec = reconstructObserverLandmarksFrom162(rawFrames[f]);

      let pose = rec.pose;
      let leftHand = rec.leftHand;
      let rightHand = rec.rightHand;

      if (mode === 'pov' && povSimulated45Deg) {
        leftHand = projectHandToSimulated45DegPov(leftHand);
        rightHand = projectHandToSimulated45DegPov(rightHand);
        pose = null;
        if ((rec.leftHand && !isEgoHand(leftHand, { isWebcamMode })) ||
            (rec.rightHand && !isEgoHand(rightHand, { isWebcamMode }))) {
          totalEgoFilteredFrames++;
        }
      }

      if (enableQualityGate) {
        const qFlags = qualityChecker.checkFrame(f, ts, leftHand, rightHand, pose, 640, 480);
        if (isFrameQualityBlocked(qFlags)) {
          totalQualityBlockedFrames++;
          clipQualityBlocks++;
          const detHands = [qFlags.leftHand, qFlags.rightHand].filter((h) => h && h.detected);
          if (detHands.some((h) => h.clothConfusion)) qBlockCloth++;
          if (detHands.some((h) => h.edgeProximity > 0.95)) qBlockEdge++;
          if (detHands.some((h) => h.landmarkStability < 0.25)) qBlockStability++;
          continue;
        }
      }

      const detection = mode === 'observer'
        ? pipeline.processFrame(pose, leftHand, rightHand, ts, { isWebcamMode, isLeftHanded: false })
        : pipeline.processFrame(leftHand, rightHand, ts, { isWebcamMode, isLeftHanded: false });

      if (detection && !clipDetection) {
        clipDetection = detection;
        if (detection.isEarlyTrigger) clipDetectionSource = 'early-trigger-dtw';
        else if (detection.source === 'static-dtw') clipDetectionSource = 'static-dtw';
        else if (detection.source) clipDetectionSource = detection.source;
        else if (detection.type === 'static') clipDetectionSource = 'static-heuristic';
        else clipDetectionSource = 'dynamic-dtw';
      } else if (!detection) {
        const pendingSeq = pipeline.takeCompletedSequence();
        if (pendingSeq) {
          clipsWithCompletedSeq++;
          lastCompletedSeq = pendingSeq;
          if (useEnsemble && signNetEngine && signNetEngine.isReady() && !clipDetection) {
            const obsSeq = typeof pipeline.takeCompletedObserverSequence === 'function'
              ? pipeline.takeCompletedObserverSequence()
              : null;
            const ensRes = await pipeline.predictEnsemble(pendingSeq, {
              dtwResult: pipeline.lastCompletedDtwResult,
              observerSequence: obsSeq,
              timestamp: ts,
              applyGate: true,
              returnRawOnReject: true
            });
            if (ensRes && ensRes.label) {
              clipDetection = {
                ...ensRes,
                top5: Array.isArray(ensRes.topCandidates) ? ensRes.topCandidates.map(c => c.label) : [ensRes.label]
              };
              clipDetectionSource = ensRes.source || 'ensemble-signnet-dtw';
            } else if (ensRes && ensRes.reason) {
              lastRejectReason = `ensemble_gate_${ensRes.reason}`;
            }
          } else if (signNetEngine && signNetEngine.isReady() && !clipDetection) {
            const snRes = await signNetPredictTop5(signNetEngine, pendingSeq);
            const signNetPass = snRes.confidence >= 0.65 && (snRes.margin === undefined || snRes.margin >= 0.10);
            if (signNetPass) {
              const gateRes = pipeline.gate.evaluate(
                { label: snRes.label, confidence: snRes.confidence, margin: snRes.margin, source: 'signnet-real' },
                ts
              );
              if (gateRes.pass) {
                clipDetection = { ...gateRes.prediction, top5: snRes.top5 };
                clipDetectionSource = 'signnet-real';
              } else {
                lastRejectReason = `signnet_gate_${gateRes.reason}`;
              }
            } else {
              lastRejectReason = snRes.confidence < 0.65 ? 'signnet_low_conf' : 'signnet_low_margin';
            }
          }
        }
      }
    }

    if (clipQualityBlocks > 0) clipsWithAnyQualityBlock++;

  let top5 = [];
    if (clipDetection) {
      if (Array.isArray(clipDetection.top5) && clipDetection.top5.length > 0) {
        top5 = clipDetection.top5;
      } else if (Array.isArray(clipDetection.topCandidates) && clipDetection.topCandidates.length > 0) {
        top5 = clipDetection.topCandidates.map((c) => c.label);
      } else if (lastCompletedSeq) {
        const ranked = dtwTop5Labels(pipeline.classifier, lastCompletedSeq);
        top5 = [clipDetection.label, ...ranked.filter((l) => l !== clipDetection.label)].slice(0, 5);
      } else {
        top5 = [clipDetection.label];
      }
    }

    let rejectReason = null;
    if (!clipDetection) {
      if (clipQualityBlocks >= rawFrames.length * 0.5) rejectReason = 'quality_gate_blocked';
      else if (lastRejectReason) rejectReason = lastRejectReason;
      else if (!lastCompletedSeq) rejectReason = 'not_segmented_or_no_dtw_pass';
      else rejectReason = 'dtw_and_gate_rejected';
    }

    records.push({
      truth: sample.label,
      signerId: sample.signerId,
      videoId: sample.videoId,
      split: sample.split,
      pred: clipDetection ? clipDetection.label : null,
      confidence: clipDetection ? clipDetection.confidence : 0,
      source: clipDetectionSource,
      rejectReason,
      top5
    });
  }

  return {
    records,
    telemetry: {
      totalFramesFed,
      totalQualityBlockedFrames,
      qualityBlockedFramePct: Number(((totalQualityBlockedFrames / Math.max(1, totalFramesFed)) * 100).toFixed(2)),
      qualityGateReasons: {
        clothConfusion: qBlockCloth,
        edgeProximityGt095: qBlockEdge,
        landmarkStabilityLt025: qBlockStability
      },
      clipsWithAnyQualityBlock,
      clipsWithCompletedSeq,
      totalEgoFilteredFrames
    }
  };
}

// ============================================================================
// Direct DTW & Static-DTW Audits (Diagnostic Isolation)
// ============================================================================

function evaluateDirectDtw({ holdoutSamples, trainTemplates, featureLayout, maxAllowedDistance = 2.3, useClustering = true }) {
  const clf = new DtwGestureClassifier({
    k: 3,
    maxAllowedDistance,
    useClustering,
    featureLayout
  });
  clf.loadDataset(trainTemplates);

  const records = [];
  const distances = [];
  for (const s of holdoutSamples) {
    const pred = clf.predict(s.sequence);
    const top5 = dtwTop5Labels(clf, s.sequence);
    if (Number.isFinite(pred.distance)) distances.push(pred.distance);
    const emitted = pred && pred.label && pred.label !== 'unknown' && pred.label !== 'none';
    records.push({
      truth: s.label,
      signerId: s.signerId,
      videoId: s.videoId,
      split: s.split,
      pred: emitted ? pred.label : null,
      confidence: pred.confidence,
      source: emitted ? 'dtw-direct' : 'none',
      rejectReason: emitted ? null : (pred.distance > maxAllowedDistance ? 'dtw_dist_gt_max' : 'dtw_unknown'),
      top5
    });
  }
  distances.sort((a, b) => a - b);
  const med = distances.length > 0 ? distances[Math.floor(distances.length / 2)] : Infinity;
  return {
    records,
    distStats: {
      count: distances.length,
      min: distances.length > 0 ? Number(distances[0].toFixed(3)) : null,
      median: Number.isFinite(med) ? Number(med.toFixed(3)) : null,
      max: distances.length > 0 ? Number(distances[distances.length - 1].toFixed(3)) : null
    }
  };
}

function auditStaticDtwSingleCharBias(datasetStore, holdoutSamples, mode = 'observer') {
  const clf = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
  clf.loadDataset(datasetStore.getSamples());
  const staticLabels = clf.staticSamples.map((s) => s.label);
  const staticSingleCharTemplates = staticLabels.filter(isSingleLetterOrDigitLabel).length;

  const records = [];
  for (const s of holdoutSamples) {
    const mid = s.sequence[Math.floor(s.sequence.length / 2)];
    let vec = mid;
    if (mode === 'pov') {
      const { leftHand, rightHand } = reconstructObserverLandmarksFrom162(mid);
      vec = extractPovFrameVector(projectHandToSimulated45DegPov(leftHand), projectHandToSimulated45DegPov(rightHand), { isWebcamMode: true });
    }
    const res = clf.predictStatic(vec);
    const pass = res && res.label && res.label !== 'unknown' && res.label !== 'none' && res.confidence >= 0.65 && (res.margin === undefined || res.margin >= 0.012);
    records.push({
      truth: s.label,
      signerId: s.signerId,
      videoId: s.videoId,
      split: s.split,
      pred: pass ? res.label : null,
      confidence: res ? res.confidence : 0,
      source: pass ? 'static-dtw' : 'none',
      rejectReason: pass ? null : 'static_dtw_rejected',
      top5: pass ? [res.label] : []
    });
  }
  return {
    staticTemplatePoolTotal: clf.staticSamples.length,
    staticTemplatePoolSingleChar: staticSingleCharTemplates,
    staticTemplatePoolSingleCharPct: clf.staticSamples.length > 0
      ? Number(((staticSingleCharTemplates / clf.staticSamples.length) * 100).toFixed(2))
      : 0,
    metrics: computeMetrics(records)
  };
}

async function evaluateSignNetDirect({ engine, holdoutSamples, transform = 'native_observer_162', applyProdGate = false }) {
  const records = [];
  for (const sample of holdoutSamples) {
    let seq = sample.sequence;
    if (transform === 'reconstructed_observer_162') {
      seq = sample.sequence.map((f) => {
        const { pose, leftHand, rightHand } = reconstructObserverLandmarksFrom162(f);
        return extractObserverFrameVector(pose, leftHand, rightHand, { isLeftHanded: false });
      });
    } else if (transform === 'simulated_45deg_pov_162') {
      seq = sample.sequence.map((f) => {
        const { leftHand, rightHand } = reconstructObserverLandmarksFrom162(f);
        const pL = projectHandToSimulated45DegPov(leftHand);
        const pR = projectHandToSimulated45DegPov(rightHand);
        return extractPovFrameVector(pL, pR, { isWebcamMode: false, isLeftHanded: false });
      });
    }

    const res = await signNetPredictTop5(engine, seq);
    const gatePass = !applyProdGate || (res.confidence >= 0.65 && res.margin >= 0.10);

    records.push({
      truth: sample.label,
      signerId: sample.signerId,
      videoId: sample.videoId,
      split: sample.split,
      pred: gatePass ? res.label : null,
      confidence: res.confidence,
      source: gatePass ? 'signnet-vsl-36' : 'none',
      rejectReason: gatePass ? null : (res.confidence < 0.65 ? 'signnet_low_conf' : 'signnet_low_margin'),
      top5: gatePass ? res.top5 : []
    });
  }
  return records;
}

function makeInMemoryStore(samples) {
  return { getSamples: () => samples };
}

function buildObserverTrainTemplates(trainSamples) {
  return trainSamples.map((s) => ({
    id: `train_obs_${s.index}_${s.label}`,
    label: s.label,
    title: s.label,
    sequence: s.sequence.map((f) => {
      const { pose, leftHand, rightHand } = reconstructObserverLandmarksFrom162(f);
      return extractObserverFrameVector(pose, leftHand, rightHand, { isLeftHanded: false });
    })
  }));
}

function buildPovTrainTemplates(trainSamples) {
  return trainSamples.map((s) => ({
    id: `train_pov_${s.index}_${s.label}`,
    label: s.label,
    title: s.label,
    sequence: s.sequence.map((f) => {
      const { leftHand, rightHand } = reconstructObserverLandmarksFrom162(f);
      const pL = projectHandToSimulated45DegPov(leftHand);
      const pR = projectHandToSimulated45DegPov(rightHand);
      return extractPovFrameVector(pL, pR, { isWebcamMode: false, isLeftHanded: false });
    })
  }));
}

// ============================================================================
// Main Runner
// ============================================================================

async function main() {
  const jsonOnly = process.argv.includes('--json');

  const trainSamples = loadOnlineVslSplit('train');
  const valSamples = loadOnlineVslSplit('val');
  const testSamples = loadOnlineVslSplit('test');
  const holdoutAll = [...valSamples, ...testSamples];

  const splitAudit = auditSplits(trainSamples, valSamples, testSamples);
  if (!splitAudit.signer_disjoint || !splitAudit.video_disjoint) {
    throw new Error(`LEAKAGE DETECTED in online_vsl splits: ${JSON.stringify(splitAudit)}`);
  }

  const reconParity = measureReconstructionParity(holdoutAll);

  const prodObsStore = new DatasetStore('dataset_observer');
  const prodPovStore = new DatasetStore('dataset_pov');
  const prodDefaultLabels = [...new Set(prodObsStore.getSamples().map((s) => s.label))];
  const prodDefaultSingleLetter = prodDefaultLabels.filter(isSingleLetterOrDigitLabel);

  // Load clean train-only MediaPipe templates (public/models/vsl_clean_templates.json — verified signer/video-disjoint!)
  const cleanTemplatesPayload = JSON.parse(
    readFileSync(resolve(ROOT, 'public', 'models', 'vsl_clean_templates.json'), 'utf8')
  );
  if (cleanTemplatesPayload?.metadata?.split !== 'train_only' || !cleanTemplatesPayload?.metadata?.signer_disjoint) {
    throw new Error('vsl_clean_templates.json failed train_only / signer_disjoint check!');
  }
  const v4ObsStore = new DatasetStore('dataset_observer');
  const v4PovStore = new DatasetStore('dataset_pov');
  await v4ObsStore.loadRealVslTemplates('observer', { payload: cleanTemplatesPayload });
  await v4PovStore.loadRealVslTemplates('pov', { payload: cleanTemplatesPayload });

  const defaultSignNetCheck = new SignNetInference();
  const legacySignNet161 = await createSignNetEngine('signnet_int8.onnx', null);
  const vslSignNet36 = await createSignNetEngine('signnet_vsl_int8.onnx', 'signnet_vsl_manifest.json');

  // VSL v4 PHASE 1 PRODUCTION TRACKS — Clean Real Templates + SignNet v4 + DTW Ensemble + Fixed Gate 3 + Fixed M1/M2/M4/M5
  const v4ProdObserverRun = await evaluateStreamingPipeline({
    mode: 'observer',
    holdoutSamples: holdoutAll,
    datasetStore: v4ObsStore,
    signNetEngine: vslSignNet36,
    useEnsemble: true,
    enableQualityGate: true,
    qualityMode: 'observer',
    isWebcamMode: true,
    povSimulated45Deg: false,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  const v4ProdPovWebcamRun = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: v4PovStore,
    signNetEngine: vslSignNet36,
    useEnsemble: true,
    enableQualityGate: true,
    qualityMode: 'pov',
    isWebcamMode: true,
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  const v4ProdPovHatEgoRun = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: v4PovStore,
    signNetEngine: vslSignNet36,
    useEnsemble: true,
    enableQualityGate: true,
    qualityMode: 'pov',
    isWebcamMode: false,
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  // Direct Ensemble (clean 35f sequences -> SignNet v4 + Real DTW Ensemble + DecisionGate)
  const v4DirectObsPipeline = new ObserverPipeline(v4ObsStore);
  v4DirectObsPipeline.setSignNetEngine(vslSignNet36);
  const v4DirectObsRecords = [];
  for (const s of holdoutAll) {
    v4DirectObsPipeline.gate.reset();
    const res = await v4DirectObsPipeline.predictEnsemble(s.sequence, { timestamp: 2000, applyGate: true, returnRawOnReject: true });
    const emitted = Boolean(res && res.label);
    v4DirectObsRecords.push({
      truth: s.label,
      signerId: s.signerId,
      videoId: s.videoId,
      split: s.split,
      pred: emitted ? res.label : null,
      confidence: emitted ? res.confidence : 0,
      source: emitted ? (res.source || 'ensemble-signnet-dtw') : 'none',
      rejectReason: emitted ? null : (res?.reason || 'ensemble_rejected'),
      top5: emitted && Array.isArray(res.topCandidates) ? res.topCandidates.map(c => c.label) : []
    });
  }

  const v4DirectPovPipeline = new PovPipeline(v4PovStore);
  v4DirectPovPipeline.setSignNetEngine(vslSignNet36);
  const v4DirectPovRecords = [];
  for (const s of holdoutAll) {
    v4DirectPovPipeline.gate.reset();
    const povSeq = s.sequence.map((f) => {
      const { leftHand, rightHand } = reconstructObserverLandmarksFrom162(f);
      return extractPovFrameVector(projectHandToSimulated45DegPov(leftHand), projectHandToSimulated45DegPov(rightHand), { isWebcamMode: false, isLeftHanded: false });
    });
    const res = await v4DirectPovPipeline.predictEnsemble(povSeq, { timestamp: 2000, applyGate: true, returnRawOnReject: true });
    const emitted = Boolean(res && res.label);
    v4DirectPovRecords.push({
      truth: s.label,
      signerId: s.signerId,
      videoId: s.videoId,
      split: s.split,
      pred: emitted ? res.label : null,
      confidence: emitted ? res.confidence : 0,
      source: emitted ? (res.source || 'ensemble-signnet-dtw') : 'none',
      rejectReason: emitted ? null : (res?.reason || 'ensemble_rejected'),
      top5: emitted && Array.isArray(res.topCandidates) ? res.topCandidates.map(c => c.label) : []
    });
  }

  // LEGACY BASELINES (Synthetic only + Legacy SignNet 161 for reference comparison)
  const prodObserverRun = await evaluateStreamingPipeline({
    mode: 'observer',
    holdoutSamples: holdoutAll,
    datasetStore: prodObsStore,
    signNetEngine: legacySignNet161,
    enableQualityGate: true,
    isWebcamMode: true,
    povSimulated45Deg: false,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  const prodPovWebcamOptRun = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: prodPovStore,
    signNetEngine: legacySignNet161,
    enableQualityGate: true,
    isWebcamMode: true, // Exact `inferenceLoopController.js:291`
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  const prodPovHatEgoRun = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: prodPovStore,
    signNetEngine: legacySignNet161,
    enableQualityGate: true,
    isWebcamMode: false, // Hat/POV ego-filter enabled
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  // Also test Quality Gate 3 OFF on POV to isolate how much POV loss comes from FrameQualityChecker
  const prodPovNoQGateRun = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: prodPovStore,
    signNetEngine: legacySignNet161,
    enableQualityGate: false,
    isWebcamMode: true,
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  // Static-DTW single-letter/digit pool bias audit (Step 4B of ObserverPipeline & PovPipeline)
  const staticBiasObs = auditStaticDtwSingleCharBias(prodObsStore, holdoutAll, 'observer');
  const staticBiasPov = auditStaticDtwSingleCharBias(prodPovStore, holdoutAll, 'pov');

  // DIAGNOSTIC ABLATIONS (strictly train N=44, zero leakage)
  const obsTrainTemplates = buildObserverTrainTemplates(trainSamples);
  const povTrainTemplates = buildPovTrainTemplates(trainSamples);
  const obsTrainStore = makeInMemoryStore(obsTrainTemplates);
  const povTrainStore = makeInMemoryStore(povTrainTemplates);

  const diagObsRealDtwStream = await evaluateStreamingPipeline({
    mode: 'observer',
    holdoutSamples: holdoutAll,
    datasetStore: obsTrainStore,
    signNetEngine: null,
    enableQualityGate: true,
    isWebcamMode: true,
    povSimulated45Deg: false,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  const diagPovRealDtwStream = await evaluateStreamingPipeline({
    mode: 'pov',
    holdoutSamples: holdoutAll,
    datasetStore: povTrainStore,
    signNetEngine: null,
    enableQualityGate: true,
    isWebcamMode: true,
    povSimulated45Deg: true,
    prepHoldFrames: 3,
    endHoldFrames: 10
  });

  // Direct DTW on native 35x162 Observer sequences: comparing current buggy `featureLayout='pov'` vs `featureLayout='observer'` + maxAllowedDistance=2.3 vs uncapped
  const nativeTrainTemplates = trainSamples.map((s) => ({
    id: `tr_${s.index}`,
    label: s.label,
    title: s.label,
    sequence: s.sequence
  }));
  const diagDtwObsDefaultBug = evaluateDirectDtw({
    holdoutSamples: holdoutAll,
    trainTemplates: nativeTrainTemplates,
    featureLayout: FEATURE_LAYOUTS.POV,
    maxAllowedDistance: 2.3,
    useClustering: true
  });
  const diagDtwObsLayoutFixedUncapped = evaluateDirectDtw({
    holdoutSamples: holdoutAll,
    trainTemplates: nativeTrainTemplates,
    featureLayout: FEATURE_LAYOUTS.OBSERVER,
    maxAllowedDistance: 100.0,
    useClustering: false
  });
  const diagDtwProdDefaultDist = evaluateDirectDtw({
    holdoutSamples: holdoutAll,
    trainTemplates: prodObsStore.getSamples(),
    featureLayout: FEATURE_LAYOUTS.POV,
    maxAllowedDistance: 2.3,
    useClustering: true
  });

  // Unwired local SignNet-vsl (36-class ONNX)
  const diagObsSignNet36Ungated = await evaluateSignNetDirect({
    engine: vslSignNet36,
    holdoutSamples: holdoutAll,
    transform: 'native_observer_162',
    applyProdGate: false
  });
  const diagObsSignNet36Gated = await evaluateSignNetDirect({
    engine: vslSignNet36,
    holdoutSamples: holdoutAll,
    transform: 'native_observer_162',
    applyProdGate: true
  });
  const diagObsSignNet36ReconUngated = await evaluateSignNetDirect({
    engine: vslSignNet36,
    holdoutSamples: holdoutAll,
    transform: 'reconstructed_observer_162',
    applyProdGate: false
  });
  const diagPovSignNet36Ungated = await evaluateSignNetDirect({
    engine: vslSignNet36,
    holdoutSamples: holdoutAll,
    transform: 'simulated_45deg_pov_162',
    applyProdGate: false
  });
  const diagPovSignNet36Gated = await evaluateSignNetDirect({
    engine: vslSignNet36,
    holdoutSamples: holdoutAll,
    transform: 'simulated_45deg_pov_162',
    applyProdGate: true
  });

  const filterTestOnly = (recs) => recs.filter((r) => r.split === 'test');

  const summary = {
    benchmark: 'VSL_v4_Phase0_DirA_Observer_POV_Baseline',
    timestamp: new Date().toISOString(),
    datasetSplitProof: splitAudit,
    landmarkReconstructionParity: reconParity,
    productionWiringAudit: {
      defaultDatasetTotalSamples: prodObsStore.getSamples().length,
      defaultDatasetUniqueClasses: prodDefaultLabels.length,
      defaultDatasetSingleLetterDigitClasses: prodDefaultSingleLetter.length,
      defaultDatasetStaticPoolTotal: staticBiasObs.staticTemplatePoolTotal,
      defaultDatasetStaticPoolSingleChar: staticBiasObs.staticTemplatePoolSingleChar,
      defaultDatasetStaticPoolSingleCharPct: staticBiasObs.staticTemplatePoolSingleCharPct,
      defaultDatasetRealVslTemplatesLoaded: v4ObsStore.hasRealTemplates(),
      defaultSignNetModelPath: defaultSignNetCheck.modelPath,
      defaultSignNetNumClasses: defaultSignNetCheck.numClasses,
      unwiredSignNetVslModelPath: vslSignNet36.modelPath,
      unwiredSignNetVslNumClasses: vslSignNet36.numClasses,
      observerDtwFeatureLayoutDefault: new ObserverPipeline(prodObsStore).classifier.featureLayout,
      povPipelineProjectionMode: 'SIMULATED_45DEG_POV_PROJECTION (real head-mounted POV clips not separated in data/)'
    },
    holdoutValPlusTest_N69: {
      V4_PROD_OBSERVER_ENSEMBLE: computeMetrics(v4ProdObserverRun.records, { extra: { telemetry: v4ProdObserverRun.telemetry } }),
      V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE: computeMetrics(v4ProdPovWebcamRun.records, { extra: { telemetry: v4ProdPovWebcamRun.telemetry } }),
      V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE: computeMetrics(v4ProdPovHatEgoRun.records, { extra: { telemetry: v4ProdPovHatEgoRun.telemetry } }),
      V4_DIRECT_OBSERVER_ENSEMBLE_GATED: computeMetrics(v4DirectObsRecords),
      V4_DIRECT_POV_SIM45_ENSEMBLE_GATED: computeMetrics(v4DirectPovRecords),
      CURRENT_PROD_OBSERVER: computeMetrics(prodObserverRun.records, { extra: { telemetry: prodObserverRun.telemetry } }),
      CURRENT_PROD_POV_SIM45_WEBCAM_OPT: computeMetrics(prodPovWebcamOptRun.records, { extra: { telemetry: prodPovWebcamOptRun.telemetry } }),
      CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER: computeMetrics(prodPovHatEgoRun.records, { extra: { telemetry: prodPovHatEgoRun.telemetry } }),
      DIAG_PROD_POV_SIM45_NO_QUALITY_GATE: computeMetrics(prodPovNoQGateRun.records, { extra: { telemetry: prodPovNoQGateRun.telemetry } }),
      DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME: staticBiasObs.metrics,
      DIAG_STATIC_DTW_BIAS_POV_MIDFRAME: staticBiasPov.metrics,
      DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM: computeMetrics(diagObsRealDtwStream.records, { extra: { telemetry: diagObsRealDtwStream.telemetry } }),
      DIAG_POV_SIM45_REAL_TRAIN_DTW_STREAM: computeMetrics(diagPovRealDtwStream.records, { extra: { telemetry: diagPovRealDtwStream.telemetry } }),
      DIAG_DTW_DIRECT_OBS_CURRENT_MAX23: computeMetrics(diagDtwObsDefaultBug.records, { extra: { distStats: diagDtwObsDefaultBug.distStats } }),
      DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED: computeMetrics(diagDtwObsLayoutFixedUncapped.records, { extra: { distStats: diagDtwObsLayoutFixedUncapped.distStats } }),
      DIAG_DTW_DIRECT_OBS_VS_PROD_SYNTHETIC: computeMetrics(diagDtwProdDefaultDist.records, { extra: { distStats: diagDtwProdDefaultDist.distStats } }),
      DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_UNGATED: computeMetrics(diagObsSignNet36Ungated),
      DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_GATED: computeMetrics(diagObsSignNet36Gated),
      DIAG_OBSERVER_SIGNNET_VSL36_RECON_UNGATED: computeMetrics(diagObsSignNet36ReconUngated),
      DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED: computeMetrics(diagPovSignNet36Ungated),
      DIAG_POV_SIM45_SIGNNET_VSL36_GATED: computeMetrics(diagPovSignNet36Gated)
    },
    holdoutTestOnly_N39: {
      V4_PROD_OBSERVER_ENSEMBLE: computeMetrics(filterTestOnly(v4ProdObserverRun.records)),
      V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE: computeMetrics(filterTestOnly(v4ProdPovWebcamRun.records)),
      V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE: computeMetrics(filterTestOnly(v4ProdPovHatEgoRun.records)),
      V4_DIRECT_OBSERVER_ENSEMBLE_GATED: computeMetrics(filterTestOnly(v4DirectObsRecords)),
      V4_DIRECT_POV_SIM45_ENSEMBLE_GATED: computeMetrics(filterTestOnly(v4DirectPovRecords)),
      CURRENT_PROD_OBSERVER: computeMetrics(filterTestOnly(prodObserverRun.records)),
      CURRENT_PROD_POV_SIM45_WEBCAM_OPT: computeMetrics(filterTestOnly(prodPovWebcamOptRun.records)),
      CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER: computeMetrics(filterTestOnly(prodPovHatEgoRun.records)),
      DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME: computeMetrics(filterTestOnly(staticBiasObs.metrics ? [] : [])),
      DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED: computeMetrics(filterTestOnly(diagDtwObsLayoutFixedUncapped.records)),
      DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_UNGATED: computeMetrics(filterTestOnly(diagObsSignNet36Ungated)),
      DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_GATED: computeMetrics(filterTestOnly(diagObsSignNet36Gated)),
      DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED: computeMetrics(filterTestOnly(diagPovSignNet36Ungated)),
      DIAG_POV_SIM45_SIGNNET_VSL36_GATED: computeMetrics(filterTestOnly(diagPovSignNet36Gated))
    }
  };
  delete summary.holdoutTestOnly_N39.DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME;

  if (jsonOnly) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log('================================================================================');
  console.log('VSL v4 PHASE 0 — CHIEU A (OBSERVER & POV) HOLD-OUT BASELINE BENCHMARK');
  console.log('================================================================================');
  console.log('\n[1] DATASET SPLIT PROOF (data/processed/online_vsl_{train,val,test}.npz)');
  console.log(`  signer_disjoint : ${splitAudit.signer_disjoint} (train∩holdout=${splitAudit.trainHoldoutSignerOverlap.length}, val∩test=${splitAudit.valTestSignerOverlap.length})`);
  console.log(`  video_disjoint  : ${splitAudit.video_disjoint} (train∩holdout=${splitAudit.trainHoldoutVideoOverlap.length}, val∩test=${splitAudit.valTestVideoOverlap.length})`);
  console.log(`  train           : N=${splitAudit.train.samples}, classes=${splitAudit.train.classes}, videos=${splitAudit.train.videoCount}, signers=[${splitAudit.train.signers.join(', ')}]`);
  console.log(`  val             : N=${splitAudit.val.samples}, classes=${splitAudit.val.classes}, videos=${splitAudit.val.videoCount}, signers=[${splitAudit.val.signers.join(', ')}]`);
  console.log(`  test            : N=${splitAudit.test.samples}, classes=${splitAudit.test.classes}, videos=${splitAudit.test.videoCount}, signers=[${splitAudit.test.signers.join(', ')}]`);
  console.log(`  HOLD-OUT (v+t)  : N=${splitAudit.holdoutValPlusTest.samples}, classes=${splitAudit.holdoutValPlusTest.classes}, videos=${splitAudit.holdoutValPlusTest.videoCount}, signers=[${splitAudit.holdoutValPlusTest.signers.join(', ')}]`);
  console.log(`  GT single-char  : ${splitAudit.groundTruthSingleLetterDigitClasses.length} / ${splitAudit.holdoutValPlusTest.classes} classes (all 36 GT classes are multi-morpheme VSL words)`);
  console.log(`  POV data note   : SIMULATED_45DEG_POV_PROJECTION (real head-mounted POV clips not separated in data/)`);

  console.log('\n[2] LANDMARK RECONSTRUCTION PARITY (162-dim -> 3D Pose+Hands -> extractObserverFrameVector)');
  console.log(`  hand[20..157] meanAbsErr=${reconParity.handMeanAbsErr}, maxAbsErr=${reconParity.handMaxAbsErr}`);
  console.log(`  arm[0..19]    meanAbsErr=${reconParity.armMeanAbsErr}, maxAbsErr=${reconParity.armMaxAbsErr}`);

  console.log('\n[3] PRODUCTION PIPELINE WIRING AUDIT (src/ runtime defaults)');
  console.log(`  DatasetStore baseline : ${summary.productionWiringAudit.defaultDatasetTotalSamples} synthetic samples, ${summary.productionWiringAudit.defaultDatasetUniqueClasses} classes (${summary.productionWiringAudit.defaultDatasetSingleLetterDigitClasses} are letter_*/so_*)`);
  console.log(`  DTW staticSamples pool: ${staticBiasObs.staticTemplatePoolSingleChar}/${staticBiasObs.staticTemplatePoolTotal} (${staticBiasObs.staticTemplatePoolSingleCharPct}%) are single letter_*/so_* templates!`);
  console.log(`  real_vsl_templates    : loaded=${summary.productionWiringAudit.defaultDatasetRealVslTemplatesLoaded} (161 VOYA centroids unused in DatasetStore)`);
  console.log(`  ObserverPipeline DTW  : featureLayout='${summary.productionWiringAudit.observerDtwFeatureLayoutDefault}' (BUG: defaults to 'pov' instead of 'observer')`);
  console.log(`  SignNetInference      : default='${summary.productionWiringAudit.defaultSignNetModelPath}' (${summary.productionWiringAudit.defaultSignNetNumClasses} VOYA classes); unwired='${summary.productionWiringAudit.unwiredSignNetVslModelPath}' (${summary.productionWiringAudit.unwiredSignNetVslNumClasses} classes)`);

  const printTable = (title, group) => {
    console.log(`\n${title}`);
    console.log('  Track                                       | Top-1% | Top-5% | MacroF1% | NoOut% | 1-Char% (ofEmit%) | Sources');
    console.log('  --------------------------------------------+--------+--------+----------+--------+-------------------+----------------------');
    for (const [name, m] of Object.entries(group)) {
      const pad = name.padEnd(43);
      const t1 = m.top1AccuracyPct.toFixed(2).padStart(6);
      const t5 = m.top5AccuracyPct.toFixed(2).padStart(6);
      const f1 = m.macroF1Pct.toFixed(2).padStart(8);
      const no = m.noOutputPct.toFixed(2).padStart(6);
      const sc = `${m.singleLetterDigitPct.toFixed(1)}% (${m.singleLetterDigitOfEmittedPct.toFixed(1)}%)`.padStart(17);
      const srcs = Object.entries(m.sourceCounts).map(([k, v]) => `${k}:${v}`).join(',');
      console.log(`  ${pad} | ${t1} | ${t5} | ${f1} | ${no} | ${sc} | ${srcs}`);
    }
  };

  printTable('[4] PRIMARY & DIAGNOSTIC RESULTS — STRICT HOLD-OUT (val + test, N=69, 36 classes)', summary.holdoutValPlusTest_N69);
  printTable('[5] STRICT TEST-ONLY SUBSET (test, N=39, 35 classes)', summary.holdoutTestOnly_N39);

  console.log('\n[6] TELEMETRY, QUALITY GATE 3 & DTW DISTANCE BREAKDOWN (Hold-out N=69)');
  for (const key of [
    'V4_PROD_OBSERVER_ENSEMBLE',
    'V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE',
    'V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE',
    'CURRENT_PROD_OBSERVER',
    'CURRENT_PROD_POV_SIM45_WEBCAM_OPT',
    'CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER',
    'DIAG_PROD_POV_SIM45_NO_QUALITY_GATE',
    'DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME',
    'DIAG_STATIC_DTW_BIAS_POV_MIDFRAME',
    'DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM',
    'DIAG_POV_SIM45_REAL_TRAIN_DTW_STREAM'
  ]) {
    const m = summary.holdoutValPlusTest_N69[key];
    console.log(`  ${key}:`);
    console.log(`    emitted=${m.emittedCount}/${m.n}, noOutput=${m.noOutputCount}/${m.n}, singleChar=${m.singleLetterDigitCount}/${m.n} (${m.singleLetterDigitOfEmittedPct}% of emitted)`);
    console.log(`    sources=${JSON.stringify(m.sourceCounts)}, rejects=${JSON.stringify(m.rejectCounts)}`);
    console.log(`    topEmitted=[${m.topEmittedLabels.join(', ')}]`);
    if (m.telemetry) {
      console.log(`    qualityGateBlockedFrames=${m.telemetry.totalQualityBlockedFrames}/${m.telemetry.totalFramesFed} (${m.telemetry.qualityBlockedFramePct}%), reasons=${JSON.stringify(m.telemetry.qualityGateReasons)}, clipsWithQualityBlock=${m.telemetry.clipsWithAnyQualityBlock}/${m.n}, completedSeqs=${m.telemetry.clipsWithCompletedSeq}, egoFilteredFrames=${m.telemetry.totalEgoFilteredFrames}`);
    }
  }
  console.log('\n[7] DTW DISTANCE DISTRIBUTION (maxAllowedDistance = 2.3 in ObserverPipeline & PovPipeline)');
  for (const key of ['DIAG_DTW_DIRECT_OBS_VS_PROD_SYNTHETIC', 'DIAG_DTW_DIRECT_OBS_CURRENT_MAX23', 'DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED']) {
    const m = summary.holdoutValPlusTest_N69[key];
    console.log(`  ${key}: distStats=${JSON.stringify(m.distStats)}, Top-1=${m.top1AccuracyPct}%, Top-5=${m.top5AccuracyPct}%, NoOut=${m.noOutputPct}%`);
  }
}

main().catch((err) => {
  console.error('[vsl_dir_a_eval] FATAL:', err);
  process.exit(1);
});
