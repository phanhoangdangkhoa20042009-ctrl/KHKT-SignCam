#!/usr/bin/env node
/**
 * 3-Tier Ultra-Low Latency Benchmark Harness — KHKT SignCam (Phase 3)
 *
 * Pure Node ESM benchmark measuring true P50 / P95 / P99 / Max (ms) via performance.now()
 * + heap allocation deltas across all 3 latency tiers:
 *   - Tier 1: Per-frame processing (OneEuroFilter, FrameQualityChecker, PrimarySignerTracker,
 *             POV/Observer feature extractors, MotionSegmenter) + DTW Burst across all 7 clusters
 *   - Tier 2: Motion-to-Glass simulation & pipeline hygiene (FrameSource, SkeletonRenderer,
 *             CameraManager constraints, 60Hz RAF vs 30fps video deduplication)
 *   - Tier 3: Recognition trigger latency @ 30fps & 60fps + False-Positive & Quality Gate 3 safety suite
 *
 * Usage:
 *   node scripts/bench/benchmark-3tier-latency.mjs [--out <path-to-json>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

import { PrimarySignerTracker } from '../../src/vision/primarySignerTracker.js';
import { FrameSource } from '../../src/vision/frameSource.js';
import { SkeletonRenderer } from '../../src/ui/render/skeletonRenderer.js';
import { CameraManager, CameraSourceType } from '../../src/camera/cameraManager.js';
import { extractPovFrameVector } from '../../src/recognition/features/povFeatures.js';
import { extractObserverFrameVector } from '../../src/recognition/features/observerFeatures.js';
import { calculateMotionEnergy, MotionSegmenter } from '../../src/recognition/segmenter.js';
import { DtwGestureClassifier } from '../../src/recognition/dtwClassifier.js';
import { PovPipeline } from '../../src/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '../../src/recognition/pipelines/observerPipeline.js';
import { GestureSpamGuard } from '../../src/utils/gestureSpamGuard.js';
import { getBaselineDataset, VOCABULARY_DEFINITIONS } from '../../src/data/defaultDataset.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

// -------------------- CLI ARGS --------------------
function parseArgs(argv) {
  const opts = { outPath: null };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--out' && argv[i + 1]) {
      opts.outPath = argv[++i];
    } else if (argv[i].startsWith('--out=')) {
      opts.outPath = argv[i].slice('--out='.length);
    }
  }
  return opts;
}

// -------------------- TS LOADER (IN-MEMORY VIA ESBUILD) --------------------
async function loadTsModule(relPath) {
  const absPath = path.resolve(REPO_ROOT, relPath);
  const result = await esbuild.build({
    entryPoints: [absPath],
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    target: 'es2022',
    write: false,
    logLevel: 'silent'
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return await import(dataUrl);
}

// -------------------- STATS HELPERS --------------------
function round(n, digits = 3) {
  if (!Number.isFinite(n)) return 0;
  return Number(n.toFixed(digits));
}

function summarizeLatencies(samples) {
  if (!samples || samples.length === 0) {
    return { count: 0, min: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 };
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  const pct = (p) => {
    const idx = Math.min(n - 1, Math.max(0, Math.ceil((p / 100) * n) - 1));
    return sorted[idx];
  };
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i];
  return {
    count: n,
    min: round(sorted[0]),
    mean: round(sum / n),
    p50: round(pct(50)),
    p95: round(pct(95)),
    p99: round(pct(99)),
    max: round(sorted[n - 1])
  };
}

function formatStatsRow(label, s) {
  return `  ${label.padEnd(42)} | P50: ${String(s.p50.toFixed(3)).padStart(7)} ms | P95: ${String(s.p95.toFixed(3)).padStart(7)} ms | P99: ${String(s.p99.toFixed(3)).padStart(7)} ms | Max: ${String(s.max.toFixed(3)).padStart(7)} ms`;
}

// -------------------- DETERMINISTIC PRNG & SYNTHETIC LANDMARKS --------------------
function getDeterministicBaselineDataset(mode) {
  const originalRandom = Math.random;
  let seed = 0x51a7c4e1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    return getBaselineDataset(mode);
  } finally {
    Math.random = originalRandom;
  }
}

function makeOpenHand(wx = 0.5, wy = 0.58) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0, visibility: 0.99 };
  pts[1] = { x: wx - 0.04, y: wy - 0.03, z: 0, visibility: 0.99 };
  pts[2] = { x: wx - 0.07, y: wy - 0.06, z: 0, visibility: 0.99 };
  pts[3] = { x: wx - 0.10, y: wy - 0.09, z: 0, visibility: 0.99 };
  pts[4] = { x: wx - 0.13, y: wy - 0.11, z: 0, visibility: 0.99 };
  const fingerX = [-0.04, 0.0, 0.035, 0.07];
  const tipH = [0.18, 0.20, 0.18, 0.15];
  const mcps = [5, 9, 13, 17];
  for (let idx = 0; idx < 4; idx++) {
    const mcp = mcps[idx];
    const fx = wx + fingerX[idx];
    const h = tipH[idx];
    pts[mcp] = { x: fx, y: wy - 0.10, z: 0, visibility: 0.99 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10 - h * 0.35, z: 0, visibility: 0.99 };
    pts[mcp + 2] = { x: fx, y: wy - 0.10 - h * 0.70, z: 0, visibility: 0.99 };
    pts[mcp + 3] = { x: fx, y: wy - 0.10 - h, z: 0, visibility: 0.99 };
  }
  return pts;
}

function makeOkHand(wx = 0.52, wy = 0.52) {
  // OK / tuyet_voi: thumbIndexDist < 0.45 && middle > 1.15 && ring > 1.05 && pinky > 0.95
  // palmScale = dist(0, 9) = 0.10
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0, visibility: 0.99 };
  // Thumb curving toward index tip at (wx - 0.03, wy - 0.11)
  pts[1] = { x: wx - 0.03, y: wy - 0.03, z: 0, visibility: 0.99 };
  pts[2] = { x: wx - 0.045, y: wy - 0.06, z: 0, visibility: 0.99 };
  pts[3] = { x: wx - 0.04, y: wy - 0.09, z: 0, visibility: 0.99 };
  pts[4] = { x: wx - 0.032, y: wy - 0.11, z: 0, visibility: 0.99 };
  // Index curling down to touch thumb tip (dist ~0.005 / 0.10 = 0.05 < 0.45)
  pts[5] = { x: wx - 0.035, y: wy - 0.095, z: 0, visibility: 0.99 };
  pts[6] = { x: wx - 0.05, y: wy - 0.13, z: 0, visibility: 0.99 };
  pts[7] = { x: wx - 0.04, y: wy - 0.125, z: 0, visibility: 0.99 };
  pts[8] = { x: wx - 0.03, y: wy - 0.112, z: 0, visibility: 0.99 };
  // Middle, Ring, Pinky straight up (dist > 1.15, 1.05, 0.95)
  const specs = [
    [9, 0.0, 0.19],
    [13, 0.035, 0.17],
    [17, 0.07, 0.14]
  ];
  for (const [mcp, dx, h] of specs) {
    const fx = wx + dx;
    pts[mcp] = { x: fx, y: wy - 0.10, z: 0, visibility: 0.99 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10 - h * 0.35, z: 0, visibility: 0.99 };
    pts[mcp + 2] = { x: fx, y: wy - 0.10 - h * 0.70, z: 0, visibility: 0.99 };
    pts[mcp + 3] = { x: fx, y: wy - 0.10 - h, z: 0, visibility: 0.99 };
  }
  return pts;
}

function makeHandByShape(wx, wy, handShape = 'OPEN_PALM', mirrorX = false) {
  let tips = [1.3, 1.6, 1.7, 1.5, 1.4];
  if (handShape === 'FIST') tips = [1.1, 0.85, 0.85, 0.85, 0.85];
  else if (handShape === 'INDEX_POINT') tips = [0.9, 1.65, 0.85, 0.85, 0.85];
  else if (handShape === 'PINCH_TOUCH') tips = [0.95, 1.0, 1.1, 1.1, 1.1];
  else if (handShape === 'V_SHAPE') tips = [0.9, 1.6, 1.65, 0.85, 0.85];
  else if (handShape === 'SPECIAL_GESTURE') tips = [1.4, 0.85, 0.85, 0.85, 1.5];

  const palmScale = 0.09;
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0, visibility: 0.99 };
  const sign = mirrorX ? -1 : 1;
  const specs = [
    [-0.28, -0.22, -0.50, -0.86],
    [-0.25, -0.92, -0.10, -0.99],
    [0.00, -1.00, 0.00, -1.00],
    [0.24, -0.94, 0.08, -0.99],
    [0.46, -0.84, 0.18, -0.98]
  ];
  for (let f = 0; f < 5; f++) {
    const [bx, by, dx, dy] = specs[f];
    const tipRatio = tips[f];
    const mcpDist = Math.hypot(bx, by);
    const mcpX = wx + sign * bx * palmScale;
    const mcpY = wy + by * palmScale;
    const isCurled = tipRatio < 1.05;
    for (let k = 0; k < 4; k++) {
      const idx = 1 + f * 4 + k;
      if (k === 0) {
        pts[idx] = { x: mcpX, y: mcpY, z: 0, visibility: 0.99 };
      } else if (isCurled) {
        const frac = k / 3;
        const targetDist = (mcpDist * (1 - frac) + tipRatio * frac) * palmScale;
        const angle = Math.atan2(by, sign * bx);
        pts[idx] = {
          x: wx + Math.cos(angle) * targetDist * (1 - 0.15 * frac),
          y: wy + Math.sin(angle) * targetDist * (1 - 0.15 * frac),
          z: -0.02 * frac,
          visibility: 0.99
        };
      } else {
        const frac = k / 3;
        const reach = Math.max(0.15, tipRatio - mcpDist) * palmScale;
        pts[idx] = {
          x: mcpX + sign * dx * reach * frac,
          y: mcpY + dy * reach * frac,
          z: 0,
          visibility: 0.99
        };
      }
    }
  }
  return pts;
}

function makeClothConfusionHand(wx = 0.5, wy = 0.5) {
  // Collapsed landmarks (scale = 0.05, curled) matching frameQualityChecker.test.js
  const scale = 0.05;
  const lm = [{ x: wx, y: wy, z: 0, visibility: 0.99 }];
  for (let f = 0; f < 5; f++) {
    const bx = wx + (f - 2) * 0.035 * scale;
    const by = wy - 0.09 * scale;
    lm.push({ x: bx, y: by, z: 0, visibility: 0.99 });
    lm.push({ x: bx, y: by - 0.04 * scale, z: 0, visibility: 0.99 });
    lm.push({ x: bx, y: by - 0.07 * scale, z: 0, visibility: 0.99 });
    lm.push({ x: bx, y: by + 0.03 * scale, z: 0, visibility: 0.99 });
  }
  return lm;
}

function makePose() {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0, visibility: 0.99 }));
  pts[0] = { x: 0.50, y: 0.22, z: 0, visibility: 0.99 };
  pts[11] = { x: 0.35, y: 0.35, z: 0, visibility: 0.99 };
  pts[12] = { x: 0.65, y: 0.35, z: 0, visibility: 0.99 };
  pts[13] = { x: 0.30, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[14] = { x: 0.70, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[15] = { x: 0.32, y: 0.42, z: -0.12, visibility: 0.99 };
  pts[16] = { x: 0.68, y: 0.42, z: -0.12, visibility: 0.99 };
  return pts;
}

// Exact mirror of src/main.js:_isFrameQualityBlocked (lines 3181-3191)
function isFrameQualityBlocked(flags) {
  if (!flags) return false;
  const detected = [flags.leftHand, flags.rightHand].filter((h) => h && h.detected);
  if (detected.length === 0) return false;
  for (const h of detected) {
    if (h.clothConfusion) return true;
    if (h.edgeProximity > 0.95) return true;
    if (h.landmarkStability < 0.25) return true;
  }
  return false;
}

// -------------------- TIER 1 BENCHMARK --------------------
function runTier1Benchmark({ HandOneEuroFilter, FrameQualityChecker }) {
  const WARMUP = 100;
  const FRAMES = 1000;
  const pose = makePose();
  const handedness = [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]];

  // Pre-generate deterministic 2-hand motion trajectory so generator cost isn't in measurements
  const totalFrames = WARMUP + FRAMES;
  const leftSeq = new Array(totalFrames);
  const rightSeq = new Array(totalFrames);
  const timestamps = new Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    const a = i * 0.12;
    leftSeq[i] = makeHandByShape(0.32 + Math.cos(a) * 0.04, 0.52 + Math.sin(a) * 0.04, 'OPEN_PALM', true);
    rightSeq[i] = makeHandByShape(0.62 + Math.sin(a) * 0.05, 0.50 + Math.cos(a) * 0.05, 'FIST', false);
    timestamps[i] = 1000 + i * 16.667;
  }

  // (a) HandOneEuroFilter (2 hands)
  const filterL = new HandOneEuroFilter();
  const filterR = new HandOneEuroFilter();
  const euroSamples = [];
  for (let i = 0; i < totalFrames; i++) {
    const t0 = performance.now();
    filterL.filterLandmarks(leftSeq[i], timestamps[i]);
    filterR.filterLandmarks(rightSeq[i], timestamps[i]);
    const dt = performance.now() - t0;
    if (i >= WARMUP) euroSamples.push(dt);
  }

  // (b) FrameQualityChecker (2 hands + pose)
  const fqc = new FrameQualityChecker();
  const fqcSamples = [];
  let qualityMin = 1;
  for (let i = 0; i < totalFrames; i++) {
    const t0 = performance.now();
    const flags = fqc.checkFrame(i, timestamps[i], leftSeq[i], rightSeq[i], pose, 640, 480);
    const dt = performance.now() - t0;
    if (i >= WARMUP) {
      fqcSamples.push(dt);
      if (flags.overallQuality < qualityMin) qualityMin = flags.overallQuality;
    }
  }

  // (c) PrimarySignerTracker.filterPrimarySigner
  const tracker = new PrimarySignerTracker();
  const trackerSamples = [];
  for (let i = 0; i < totalFrames; i++) {
    const pair = [leftSeq[i], rightSeq[i]];
    const t0 = performance.now();
    tracker.filterPrimarySigner(pair, handedness, false, pose);
    const dt = performance.now() - t0;
    if (i >= WARMUP) trackerSamples.push(dt);
  }

  // (d) extractPovFrameVector + extractObserverFrameVector
  const povFeatSamples = [];
  const obsFeatSamples = [];
  const bothFeatSamples = [];
  const precomputedPovVecs = new Array(totalFrames);
  for (let i = 0; i < totalFrames; i++) {
    const t0 = performance.now();
    const pv = extractPovFrameVector(leftSeq[i], rightSeq[i], { isWebcamMode: true });
    const t1 = performance.now();
    extractObserverFrameVector(pose, leftSeq[i], rightSeq[i], {});
    const t2 = performance.now();
    precomputedPovVecs[i] = pv;
    if (i >= WARMUP) {
      povFeatSamples.push(t1 - t0);
      obsFeatSamples.push(t2 - t1);
      bothFeatSamples.push(t2 - t0);
    }
  }

  // (e) calculateMotionEnergy + MotionSegmenter.processFrame
  const seg = new MotionSegmenter({
    startMotionThreshold: 0.015,
    stopMotionThreshold: 0.008,
    stillFrameTolerance: 3,
    minDurationFrames: 12,
    inflectionDipThreshold: 0.010,
    minContinuousFrames: 28,
    continuousTransitionFrames: 28
  });
  const energySamples = [];
  const segmenterSamples = [];
  for (let i = 1; i < totalFrames; i++) {
    const t0 = performance.now();
    calculateMotionEnergy(precomputedPovVecs[i], precomputedPovVecs[i - 1]);
    const t1 = performance.now();
    seg.processFrame(precomputedPovVecs[i], timestamps[i], true);
    const t2 = performance.now();
    if (i >= WARMUP) {
      energySamples.push(t1 - t0);
      segmenterSamples.push(t2 - t1);
    }
  }

  // (f) Combined T1 Per-Frame Pipeline (non-burst) + Heap Allocation Delta
  const cFilterL = new HandOneEuroFilter();
  const cFilterR = new HandOneEuroFilter();
  const cTracker = new PrimarySignerTracker();
  const cFqc = new FrameQualityChecker();
  const cSeg = new MotionSegmenter({
    startMotionThreshold: 0.015,
    stopMotionThreshold: 0.008,
    stillFrameTolerance: 3,
    minDurationFrames: 12,
    inflectionDipThreshold: 0.010,
    minContinuousFrames: 28,
    continuousTransitionFrames: 28
  });

  // Warmup combined
  for (let i = 0; i < WARMUP; i++) {
    const fl = cFilterL.filterLandmarks(leftSeq[i], timestamps[i]);
    const fr = cFilterR.filterLandmarks(rightSeq[i], timestamps[i]);
    const cls = cTracker.filterPrimarySigner([fl, fr], handedness, false, pose);
    cFqc.checkFrame(i, timestamps[i], cls.left, cls.right, pose, 640, 480);
    const fv = extractPovFrameVector(cls.left, cls.right, { isWebcamMode: true });
    cSeg.processFrame(fv, timestamps[i], Boolean(cls.left || cls.right));
  }

  if (typeof global.gc === 'function') global.gc();
  let prevHeapT1 = process.memoryUsage().heapUsed;
  let grossAllocT1Bytes = 0;
  let gcEventsT1 = 0;
  const combinedSamples = [];
  for (let i = WARMUP; i < totalFrames; i++) {
    const t0 = performance.now();
    const fl = cFilterL.filterLandmarks(leftSeq[i], timestamps[i]);
    const fr = cFilterR.filterLandmarks(rightSeq[i], timestamps[i]);
    const cls = cTracker.filterPrimarySigner([fl, fr], handedness, false, pose);
    cFqc.checkFrame(i, timestamps[i], cls.left, cls.right, pose, 640, 480);
    const fv = extractPovFrameVector(cls.left, cls.right, { isWebcamMode: true });
    cSeg.processFrame(fv, timestamps[i], Boolean(cls.left || cls.right));
    combinedSamples.push(performance.now() - t0);
    if ((i - WARMUP) % 10 === 9) {
      const cur = process.memoryUsage().heapUsed;
      if (cur >= prevHeapT1) grossAllocT1Bytes += (cur - prevHeapT1);
      else gcEventsT1++;
      prevHeapT1 = cur;
    }
  }
  const heapDeltaT1Kb = round(grossAllocT1Bytes / 1024, 1);

  // (g) DTW Burst predict() across all 7 clusters on full 465-sample baseline dataset
  const baseline = getDeterministicBaselineDataset('pov');
  const classifier = new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true });
  classifier.loadDataset(baseline);

  const clusterOrder = ['OPEN_PALM', 'FIST', 'PINCH_TOUCH', 'INDEX_POINT', 'V_SHAPE', 'TWO_HANDED', 'SPECIAL'];
  const clusterRepresentatives = {};
  for (const c of clusterOrder) {
    const sample = baseline.find((s) => s.cluster === c && s.tag === 'original') || baseline.find((s) => s.cluster === c);
    if (sample) clusterRepresentatives[c] = sample;
  }

  // Warmup DTW JIT (10 calls)
  for (let w = 0; w < 10; w++) {
    classifier.predict(clusterRepresentatives.FIST.sequence);
  }

  const perClusterStats = {};
  const allClusterDtwSamples = [];
  const RUNS_PER_CLUSTER = 15;
  for (const c of clusterOrder) {
    const rep = clusterRepresentatives[c];
    if (!rep) continue;
    const poolSize = (classifier.clusterMap.get(c) || []).length
      + (c !== 'TWO_HANDED' ? (classifier.clusterMap.get('TWO_HANDED') || []).length : 0);
    const times = [];
    for (let r = 0; r < RUNS_PER_CLUSTER; r++) {
      const t0 = performance.now();
      classifier.predict(rep.sequence);
      const dt = performance.now() - t0;
      times.push(dt);
      allClusterDtwSamples.push(dt);
    }
    perClusterStats[c] = {
      sampleLabel: rep.label,
      candidatePoolSize: poolSize,
      ...summarizeLatencies(times)
    };
  }

  // Dedicated 50-call worst-case FIST + OPEN_PALM burst & gross heap allocation
  const worstCaseSamples = [];
  if (typeof global.gc === 'function') global.gc();
  let prevHeapDtw = process.memoryUsage().heapUsed;
  let grossAllocDtwBytes = 0;
  let gcEventsDtw = 0;
  for (let i = 0; i < 50; i++) {
    const rep = i % 2 === 0 ? clusterRepresentatives.FIST : clusterRepresentatives.OPEN_PALM;
    const t0 = performance.now();
    classifier.predict(rep.sequence);
    worstCaseSamples.push(performance.now() - t0);
    const cur = process.memoryUsage().heapUsed;
    if (cur >= prevHeapDtw) grossAllocDtwBytes += (cur - prevHeapDtw);
    else gcEventsDtw++;
    prevHeapDtw = cur;
  }
  const heapDeltaDtw50Kb = round(grossAllocDtwBytes / 1024, 1);

  return {
    config: { warmupFrames: WARMUP, measuredFrames: FRAMES, datasetSamples: baseline.length },
    oneEuroTwoHandsMs: summarizeLatencies(euroSamples),
    frameQualityCheckerMs: { ...summarizeLatencies(fqcSamples), minObservedQuality: round(qualityMin, 4) },
    primarySignerTrackerMs: summarizeLatencies(trackerSamples),
    extractPovVectorMs: summarizeLatencies(povFeatSamples),
    extractObserverVectorMs: summarizeLatencies(obsFeatSamples),
    extractBothVectorsMs: summarizeLatencies(bothFeatSamples),
    calculateMotionEnergyMs: summarizeLatencies(energySamples),
    motionSegmenterMs: summarizeLatencies(segmenterSamples),
    combinedPerFrameMs: summarizeLatencies(combinedSamples),
    heapDeltaPer1000FramesKb: heapDeltaT1Kb,
    gcEventsPer1000Frames: gcEventsT1,
    dtwBurstAllClustersMs: summarizeLatencies(allClusterDtwSamples),
    dtwBurstWorstCase130PoolMs: summarizeLatencies(worstCaseSamples),
    dtwBurstPerCluster: perClusterStats,
    heapDeltaPer50DtwCallsKb: heapDeltaDtw50Kb,
    gcEventsPer50DtwCalls: gcEventsDtw
  };
}

// -------------------- TIER 2 BENCHMARK --------------------
async function runTier2Benchmark({ HandOneEuroFilter, FrameQualityChecker }) {
  // (a) FrameSource config audit + mock draw timing
  let capturedFrameSourceCtxOpts = null;
  let drawImageCalls = 0;
  const mockFsCanvas = {
    width: 0,
    height: 0,
    getContext: (_type, opts) => {
      capturedFrameSourceCtxOpts = opts || {};
      return {
        drawImage: () => { drawImageCalls++; },
        getImageData: () => ({ data: new Uint8ClampedArray(480 * 360 * 4), width: 480, height: 360 }),
        putImageData: () => {}
      };
    }
  };
  const prevDocument = globalThis.document;
  globalThis.document = { createElement: () => mockFsCanvas };
  let frameSource;
  try {
    frameSource = new FrameSource(480, 360);
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }

  const fakeVideoSource = { videoWidth: 1280, videoHeight: 720, width: 1280, height: 720 };
  const fsSamples = [];
  for (let i = 0; i < 330; i++) {
    const t0 = performance.now();
    frameSource.prepare(fakeVideoSource, 1000 + i * 16.667);
    const dt = performance.now() - t0;
    if (i >= 30) fsSamples.push(dt);
  }

  // (b) SkeletonRenderer @ 1280x720 (2 hands + pose) with exact Canvas 2D call counters
  const counters = {
    save: 0,
    restore: 0,
    shadowBlurNonZero: 0,
    measureText: 0,
    beginPath: 0,
    stroke: 0,
    fill: 0,
    arc: 0
  };
  let _shadowBlurVal = 0;
  const mockSkelCtx = {
    clearRect: () => {},
    save: () => { counters.save++; },
    restore: () => { counters.restore++; },
    beginPath: () => { counters.beginPath++; },
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => { counters.stroke++; },
    fill: () => { counters.fill++; },
    arc: () => { counters.arc++; },
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    setLineDash: () => {},
    measureText: (txt) => { counters.measureText++; return { width: (txt ? txt.length : 10) * 6.5 }; },
    get shadowBlur() { return _shadowBlurVal; },
    set shadowBlur(v) { _shadowBlurVal = v; if (v > 0) counters.shadowBlurNonZero++; }
  };
  const mockSkelCanvas = { width: 1280, height: 720, getContext: () => mockSkelCtx };
  const skelRenderer = new SkeletonRenderer(mockSkelCanvas);
  const leftHand = makeOpenHand(0.32, 0.55);
  const rightHand = makeOpenHand(0.68, 0.55);
  const pose = makePose();

  const skelSamples = [];
  const SKEL_WARMUP = 30;
  const SKEL_RUNS = 300;
  for (let i = 0; i < SKEL_WARMUP + SKEL_RUNS; i++) {
    if (i === SKEL_WARMUP) {
      for (const k of Object.keys(counters)) counters[k] = 0;
    }
    const t0 = performance.now();
    skelRenderer.render({
      leftHand,
      rightHand,
      pose,
      viewMode: 'observer',
      isMirrored: false,
      isLocked: true,
      noiseHands: []
    });
    const dt = performance.now() - t0;
    if (i >= SKEL_WARMUP) skelSamples.push(dt);
  }
  const perFrameCounters = {};
  for (const [k, v] of Object.entries(counters)) {
    perFrameCounters[k] = round(v / SKEL_RUNS, 2);
  }

  // (c) CameraManager webcam frameRate constraint audit & ESP32 resize audit
  let capturedConstraints = null;
  const prevNavigator = globalThis.navigator;
  const fakeTrack = { readyState: 'live', enabled: true, stop: () => {} };
  const fakeStream = { active: true, getVideoTracks: () => [fakeTrack], getTracks: () => [fakeTrack] };
  const mockVideoEl = { style: {}, readyState: 4, play: async () => {} };
  const mockCamCanvas = { style: {}, width: 640, height: 480, getContext: () => ({ drawImage: () => {} }) };

  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      mediaDevices: {
        getUserMedia: async (c) => { capturedConstraints = c; return fakeStream; },
        enumerateDevices: async () => [{ kind: 'videoinput', deviceId: 'mock-1', label: 'Mock Webcam' }]
      }
    }
  });
  try {
    const camMgr = new CameraManager(mockVideoEl, mockCamCanvas);
    await camMgr.start(CameraSourceType.WEBCAM_USER);
    camMgr.stop();
  } finally {
    if (prevNavigator === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNavigator });
  }

  const camSrc = fs.readFileSync(path.resolve(REPO_ROOT, 'src/camera/cameraManager.js'), 'utf8');
  const esp32FnMatch = camSrc.match(/\n\s+_startEsp32Stream\(\)\s*\{[\s\S]*?getEsp32WsUrl\(\)/);
  const esp32Body = esp32FnMatch ? esp32FnMatch[0] : '';
  const esp32GuardsCanvasResize = /if\s*\(\s*this\.canvas\.width\s*!==\s*bmp\.width/.test(esp32Body);
  const usbFnMatch = camSrc.match(/\n\s+_startUsbStream\(\)\s*\{[\s\S]*?\n\s+_startEsp32Stream\(\)\s*\{/);
  const usbBody = usbFnMatch ? usbFnMatch[0] : '';
  const usbHasCaptureStream = /this\.canvas\.captureStream/.test(usbBody);

  // (d) 60Hz RAF polling a 30fps <video> for 300 ticks + main loop dedup audit (inferenceLoopController.js + main.js)
  const loopCtrlPath = path.resolve(REPO_ROOT, 'src/app/loop/inferenceLoopController.js');
  const mainSrc = fs.readFileSync(path.resolve(REPO_ROOT, 'src/main.js'), 'utf8');
  const loopSrc = fs.existsSync(loopCtrlPath) ? fs.readFileSync(loopCtrlPath, 'utf8') : mainSrc;
  const loopMatch = loopSrc.match(/async _loop\(timestamp\)[\s\S]*?(?:_runTutorFrameEvaluation\(|_setLeftHanded\()/);
  const loopBody = loopMatch ? loopMatch[0] : '';
  const mainLoopHasVideoDedup = /currentTime|requestVideoFrameCallback|_lastVideoTime/.test(loopBody);
  const mainLoopCallsGetElementByIdPerTick = /getElementById\(['"]stripAiStatus['"]\)/.test(loopBody);

  // Simulate 300 RAF ticks @ 60Hz (dt=16.667ms) polling a 30fps <video> (advances every 33.333ms)
  const RAF_TICKS = 300;
  const simFilterL = new HandOneEuroFilter();
  const simFilterR = new HandOneEuroFilter();
  const simTracker = new PrimarySignerTracker();
  const simFqc = new FrameQualityChecker();
  const simStore = { getSamples: () => getDeterministicBaselineDataset('pov') };
  const simPov = new PovPipeline(simStore);
  const handedness = [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]];

  let lastVideoTime = -1;
  let uniqueVideoFrames = 0;
  let totalInvocations = 0;
  let duplicateInvocations = 0;
  const rafTickSamples = [];

  for (let tick = 0; tick < RAF_TICKS; tick++) {
    const rafTs = 1000 + tick * 16.6667;
    const videoFrameIdx = Math.floor(tick / 2); // 30fps video updates every 2nd 60Hz RAF tick
    const videoCurrentTime = videoFrameIdx / 30;
    const isNewVideoFrame = videoCurrentTime !== lastVideoTime;
    if (isNewVideoFrame) uniqueVideoFrames++;

    const t0 = performance.now();
    // Reflect actual src/main.js behavior: if main.js lacks dedup, every RAF tick invokes full pipeline
    const shouldRunInference = mainLoopHasVideoDedup ? isNewVideoFrame : true;
    if (shouldRunInference) {
      totalInvocations++;
      if (!isNewVideoFrame) duplicateInvocations++;
      frameSource.prepare(fakeVideoSource, rafTs);
      const a = videoFrameIdx * 0.15;
      const rawL = makeHandByShape(0.32 + Math.cos(a) * 0.03, 0.52, 'OPEN_PALM', true);
      const rawR = makeHandByShape(0.62 + Math.sin(a) * 0.03, 0.52, 'FIST', false);
      const fl = simFilterL.filterLandmarks(rawL, rafTs);
      const fr = simFilterR.filterLandmarks(rawR, rafTs);
      const cls = simTracker.filterPrimarySigner([fl, fr], handedness, false, pose);
      const q = simFqc.checkFrame(tick, rafTs, cls.left, cls.right, pose, 1280, 720);
      skelRenderer.render({ leftHand: cls.left, rightHand: cls.right, pose, viewMode: 'pov', isMirrored: false, isLocked: true, noiseHands: [] });
      if (!isFrameQualityBlocked(q)) {
        simPov.processFrame(cls.left, cls.right, rafTs, { isWebcamMode: true });
      }
    }
    lastVideoTime = videoCurrentTime;
    rafTickSamples.push(performance.now() - t0);
  }

  return {
    frameSource: {
      contextOptions: capturedFrameSourceCtxOpts,
      willReadFrequentlySoftwareCanvas: Boolean(capturedFrameSourceCtxOpts && capturedFrameSourceCtxOpts.willReadFrequently),
      prepareMs: summarizeLatencies(fsSamples)
    },
    skeletonRenderer1280x720: {
      renderMs: summarizeLatencies(skelSamples),
      perFrameCanvasCalls: perFrameCounters
    },
    cameraManagerAudit: {
      webcamConstraints: capturedConstraints ? capturedConstraints.video : null,
      webcamHardCapped30Fps: Boolean(capturedConstraints?.video?.frameRate?.max === 30),
      esp32GuardsCanvasResize,
      usbHasRedundantCaptureStream: usbHasCaptureStream
    },
    raf60HzPolling30FpsVideo: {
      rafTicks: RAF_TICKS,
      uniqueVideoFrames,
      mainLoopHasVideoDedup,
      mainLoopCallsGetElementByIdPerTick,
      totalPipelineInvocations: totalInvocations,
      duplicateInvocations,
      duplicateRatePct: round((duplicateInvocations / Math.max(1, totalInvocations)) * 100, 1),
      simulatedLoopTickMs: summarizeLatencies(rafTickSamples)
    }
  };
}

// -------------------- TIER 3 BENCHMARK --------------------
function runTier3ForFps({ HandOneEuroFilter, FrameQualityChecker }, fps, baselinePov, baselineObs) {
  const dt = 1000 / fps;
  const pose = makePose();
  const povStore = { getSamples: () => baselinePov };
  const obsStore = { getSamples: () => baselineObs };

  // (a) Static sign (chao_ban): raise hand 2 frames -> hold Open Hand
  function measureStatic(isObserver) {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pipeline = isObserver ? new ObserverPipeline(obsStore) : new PovPipeline(povStore);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });
    const startTs = 1000;
    const raiseY = [0.84, 0.70, 0.56];
    let triggerTs = null;
    let label = null;
    for (let i = 0; i < 40; i++) {
      const ts = startTs + i * dt;
      const wy = i < raiseY.length ? raiseY[i] : 0.56;
      const filtered = filter.filterLandmarks(makeOpenHand(0.50, wy), ts);
      const q = checker.checkFrame(i, ts, null, filtered, isObserver ? pose : null, 640, 480);
      if (isFrameQualityBlocked(q)) continue;
      const det = isObserver
        ? pipeline.processFrame(pose, null, filtered, ts, { isWebcamMode: true })
        : pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        triggerTs = ts;
        label = det.label;
        break;
      }
    }
    return {
      triggered: triggerTs !== null,
      label,
      latencyMs: triggerTs !== null ? round(triggerTs - startTs, 2) : null
    };
  }

  // (b) Isolated dynamic sign (xin_loi): ~0.8s circular FIST motion then hold still
  function measureIsolatedDynamic() {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pipeline = new PovPipeline(povStore);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });
    const startTs = 1000;
    const def = VOCABULARY_DEFINITIONS.find((d) => d.label === 'xin_loi');
    const motionFrames = Math.round(0.8 * fps); // 24 frames @ 30fps, 48 frames @ 60fps
    const stopFrames = Math.max(8, Math.round(0.35 * fps));
    let triggerTs = null;
    let label = null;
    let frameIdx = 0;

    for (let i = 0; i < motionFrames + stopFrames; i++) {
      const ts = startTs + i * dt;
      const p = Math.min(1, i / Math.max(1, motionFrames - 1));
      const off = def.traj(p);
      const raw = makeHandByShape(def.wristX + (off.dx || 0), def.wristY + (off.dy || 0), def.handShape);
      const filtered = filter.filterLandmarks(raw, ts);
      const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
      if (isFrameQualityBlocked(q)) continue;
      const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && det.type === 'dynamic' && spamGuard.evaluate(det.label, true, ts)) {
        triggerTs = ts;
        label = det.label;
        break;
      }
    }
    return {
      triggered: triggerTs !== null,
      label,
      expectedLabel: 'xin_loi',
      latencyMs: triggerTs !== null ? round(triggerTs - startTs, 2) : null
    };
  }

  // (c) Continuous 3-sign stream: xin_loi -> tam_biet -> cam_on (back-to-back without full stop)
  function measureContinuous3Signs() {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pipeline = new PovPipeline(povStore);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    const signNames = ['xin_loi', 'tam_biet', 'cam_on'];
    const signDefs = signNames.map((n) => VOCABULARY_DEFINITIONS.find((d) => d.label === n));
    const perSignDurationMs = 1000; // 1.0s per continuous sign
    const framesPerSign = Math.round((perSignDurationMs / 1000) * fps);
    const dipFrames = 2; // Natural brief inflection dip (2 frames) between consecutive signs
    const trailingStopFrames = Math.max(6, Math.round(0.25 * fps));

    let frameIdx = 0;
    let ts = 1000;
    const signOnsets = [];
    const events = [];

    for (let s = 0; s < signDefs.length; s++) {
      const def = signDefs[s];
      const onsetTs = ts;
      signOnsets.push({ expected: def.label, onsetTs });

      for (let i = 0; i < framesPerSign; i++) {
        const p = i / Math.max(1, framesPerSign - 1);
        const off = def.traj(p);
        const raw = makeHandByShape(def.wristX + (off.dx || 0), def.wristY + (off.dy || 0), def.handShape);
        const filtered = filter.filterLandmarks(raw, ts);
        const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
        if (!isFrameQualityBlocked(q)) {
          const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
          if (det && spamGuard.evaluate(det.label, true, ts)) {
            events.push({ label: det.label, type: det.type, ts, signIndex: s, latencyFromOnsetMs: round(ts - onsetTs, 2) });
          }
        }
        ts += dt;
      }

      // Brief inflection dip (slow down momentarily between signs, without full stop)
      if (s < signDefs.length - 1) {
        const lastOff = def.traj(1);
        const holdRaw = makeHandByShape(def.wristX + (lastOff.dx || 0), def.wristY + (lastOff.dy || 0), def.handShape);
        for (let d = 0; d < dipFrames; d++) {
          const filtered = filter.filterLandmarks(holdRaw, ts);
          const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
          if (!isFrameQualityBlocked(q)) {
            const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
            if (det && spamGuard.evaluate(det.label, true, ts)) {
              events.push({ label: det.label, type: det.type, ts, signIndex: s, latencyFromOnsetMs: round(ts - onsetTs, 2) });
            }
          }
          ts += dt;
        }
      }
    }

    // Trailing settle so final sign closes
    const lastDef = signDefs[signDefs.length - 1];
    const lastOff = lastDef.traj(1);
    const endRaw = makeHandByShape(lastDef.wristX + (lastOff.dx || 0), lastDef.wristY + (lastOff.dy || 0), lastDef.handShape);
    const finalOnset = signOnsets[signOnsets.length - 1].onsetTs;
    for (let k = 0; k < trailingStopFrames; k++) {
      const filtered = filter.filterLandmarks(endRaw, ts);
      const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
      if (!isFrameQualityBlocked(q)) {
        const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
        if (det && spamGuard.evaluate(det.label, true, ts)) {
          events.push({ label: det.label, type: det.type, ts, signIndex: signDefs.length - 1, latencyFromOnsetMs: round(ts - finalOnset, 2) });
        }
      }
      ts += dt;
    }

    const triggerLatencies = events.map((e) => e.latencyFromOnsetMs);
    return {
      expectedSigns: signNames,
      emittedEvents: events,
      triggeredCount: events.length,
      perSignLatencyMs: summarizeLatencies(triggerLatencies)
    };
  }

  // (d) Rapid 2-sign switch (chao_ban -> tuyet_voi)
  function measureRapid2SignSwitch() {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pipeline = new PovPipeline(povStore);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    const events = [];
    const phase1Frames = Math.round(0.45 * fps); // 450ms holding chao_ban (clears 350ms debounce)
    const phase2Frames = Math.round(0.80 * fps); // switch to tuyet_voi
    let frameIdx = 0;

    for (let i = 0; i < phase1Frames; i++) {
      const ts = 1000 + i * dt;
      const filtered = filter.filterLandmarks(makeOpenHand(0.50, 0.56), ts);
      const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
      if (!isFrameQualityBlocked(q)) {
        const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
        if (det && spamGuard.evaluate(det.label, true, ts)) {
          events.push({ label: det.label, ts });
        }
      }
    }

    const switchOnsetTs = 1000 + phase1Frames * dt;
    for (let i = phase1Frames; i < phase1Frames + phase2Frames; i++) {
      const ts = 1000 + i * dt;
      const filtered = filter.filterLandmarks(makeOkHand(0.52, 0.52), ts);
      const q = checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
      if (!isFrameQualityBlocked(q)) {
        const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
        if (det && spamGuard.evaluate(det.label, true, ts)) {
          events.push({ label: det.label, ts });
        }
      }
    }

    const secondEvt = events.find((e) => e.label === 'tuyet_voi');
    return {
      labels: events.map((e) => e.label),
      switchedToTuyetVoi: Boolean(secondEvt),
      switchLatencyMs: secondEvt ? round(secondEvt.ts - switchOnsetTs, 2) : null,
      interEventMs: events.length >= 2 ? round(events[1].ts - events[0].ts, 2) : null
    };
  }

  return {
    fps,
    frameDtMs: round(dt, 2),
    staticChaoBanPov: measureStatic(false),
    staticChaoBanObserver: measureStatic(true),
    isolatedDynamicXinLoi: measureIsolatedDynamic(),
    continuous3SignStream: measureContinuous3Signs(),
    rapid2SignSwitchChaoBanToTuyetVoi: measureRapid2SignSwitch()
  };
}

function runSafetyNegativeControls({ HandOneEuroFilter, FrameQualityChecker }, baselinePov) {
  // 1. 300 oscillating jitter / transition noise frames through Filter -> QualityChecker -> QualityGate3 -> PovPipeline
  const filter = new HandOneEuroFilter();
  const checker = new FrameQualityChecker();
  const pipeline = new PovPipeline({ getSamples: () => baselinePov });
  const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

  let gatedFalsePositives = 0;
  let blockedByQualityGate = 0;
  const NOISE_FRAMES = 300;
  const dt = 33.333; // 30fps

  for (let i = 0; i < NOISE_FRAMES; i++) {
    const ts = 5000 + i * dt;
    // Rapid back-and-forth jitter + partial random fingers (not a valid sign)
    const jitterX = 0.50 + (i % 2 === 0 ? 0.045 : -0.045);
    const jitterY = 0.62 + (i % 3 === 0 ? 0.035 : -0.035);
    const raw = makeHandByShape(jitterX, jitterY, i % 4 === 0 ? 'FIST' : 'PINCH_TOUCH');
    const filtered = filter.filterLandmarks(raw, ts);
    const q = checker.checkFrame(i, ts, null, filtered, null, 640, 480);
    if (isFrameQualityBlocked(q)) {
      blockedByQualityGate++;
      continue;
    }
    const det = pipeline.processFrame(null, filtered, ts, { isWebcamMode: true });
    if (det && spamGuard.evaluate(det.label, true, ts)) {
      gatedFalsePositives++;
    }
  }

  // 2. Quality Gate 3 strict block rate verification (MUST BE 100%)
  // (2a) Cloth confusion: 30 frames
  let clothTotal = 30;
  let clothBlocked = 0;
  {
    const c = new FrameQualityChecker();
    for (let i = 0; i < clothTotal; i++) {
      const flags = c.checkFrame(i, 1000 + i * 33, makeClothConfusionHand(0.5, 0.5), null, null, 640, 480);
      if (isFrameQualityBlocked(flags)) clothBlocked++;
    }
  }

  // (2b) Edge proximity > 0.95: 30 frames (wrist.x = 0.002 -> edgeProximity = 1 - 0.002/0.08 = 0.975 > 0.95)
  let edgeTotal = 30;
  let edgeBlocked = 0;
  {
    const c = new FrameQualityChecker();
    for (let i = 0; i < edgeTotal; i++) {
      const flags = c.checkFrame(i, 1000 + i * 33, makeOpenHand(0.002, 0.5), null, null, 640, 480);
      if (isFrameQualityBlocked(flags)) edgeBlocked++;
    }
  }

  // (2c) Oscillating low-stability jitter (< 0.25): 30 measured frames after 3-frame oscillation seed
  let jitterTotal = 30;
  let jitterBlocked = 0;
  {
    const c = new FrameQualityChecker();
    // Seed 3 oscillating frames to populate 5-frame window with direction reversals
    c.checkFrame(0, 1000, makeOpenHand(0.50, 0.50), null, null, 640, 480);
    c.checkFrame(1, 1033, makeOpenHand(0.53, 0.50), null, null, 640, 480);
    c.checkFrame(2, 1066, makeOpenHand(0.47, 0.50), null, null, 640, 480);
    for (let i = 0; i < jitterTotal; i++) {
      const x = i % 2 === 0 ? 0.53 : 0.47;
      const flags = c.checkFrame(3 + i, 1099 + i * 33, makeOpenHand(x, 0.50), null, null, 640, 480);
      if (isFrameQualityBlocked(flags)) jitterBlocked++;
    }
  }

  const totalQg3 = clothTotal + edgeTotal + jitterTotal;
  const totalQg3Blocked = clothBlocked + edgeBlocked + jitterBlocked;

  return {
    noiseFramesTested: NOISE_FRAMES,
    noiseFramesBlockedByQualityGate: blockedByQualityGate,
    falsePositiveCount: gatedFalsePositives,
    qualityGate3: {
      clothConfusion: { blocked: clothBlocked, total: clothTotal, blockRatePct: round((clothBlocked / clothTotal) * 100, 1) },
      edgeProximityOver095: { blocked: edgeBlocked, total: edgeTotal, blockRatePct: round((edgeBlocked / edgeTotal) * 100, 1) },
      oscillatingLowStability: { blocked: jitterBlocked, total: jitterTotal, blockRatePct: round((jitterBlocked / jitterTotal) * 100, 1) },
      overallBlockRatePct: round((totalQg3Blocked / totalQg3) * 100, 1)
    }
  };
}

// -------------------- MAIN --------------------
async function main() {
  const { outPath } = parseArgs(process.argv);
  const startWall = performance.now();

  const oneEuroMod = await loadTsModule('src/vision/filters/oneEuroFilter.ts');
  const fqcMod = await loadTsModule('src/vision/filters/frameQualityChecker.ts');
  const deps = {
    HandOneEuroFilter: oneEuroMod.HandOneEuroFilter,
    FrameQualityChecker: fqcMod.FrameQualityChecker
  };

  const tier1 = runTier1Benchmark(deps);
  const tier2 = await runTier2Benchmark(deps);

  const baselinePov = getDeterministicBaselineDataset('pov');
  const baselineObs = getDeterministicBaselineDataset('observer');
  const tier3_30fps = runTier3ForFps(deps, 30, baselinePov, baselineObs);
  const tier3_60fps = runTier3ForFps(deps, 60, baselinePov, baselineObs);
  const safety = runSafetyNegativeControls(deps, baselinePov);

  const totalElapsedMs = round(performance.now() - startWall, 1);

  const report = {
    meta: {
      timestamp: new Date().toISOString(),
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      totalBenchmarkRuntimeMs: totalElapsedMs
    },
    tier1,
    tier2,
    tier3: {
      fps30: tier3_30fps,
      fps60: tier3_60fps,
      safety
    }
  };

  if (outPath) {
    const resolvedOut = path.resolve(outPath);
    fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });
    fs.writeFileSync(resolvedOut, JSON.stringify(report, null, 2), 'utf8');
  }

  // -------------------- HUMAN-READABLE REPORT --------------------
  console.log('================================================================================');
  console.log('  KHKT SignCam — 3-Tier Ultra-Low Latency Benchmark Report');
  console.log(`  Node ${report.meta.nodeVersion} (${report.meta.platform}/${report.meta.arch}) | Total runtime: ${totalElapsedMs} ms`);
  console.log('================================================================================');

  console.log('\n[TIER 1] Per-Frame Processing (100 warmup + 1,000 measured frames, 2 hands)');
  console.log(formatStatsRow('a) HandOneEuroFilter (2 hands)', tier1.oneEuroTwoHandsMs));
  console.log(formatStatsRow('b) FrameQualityChecker (2 hands+pose)', tier1.frameQualityCheckerMs));
  console.log(formatStatsRow('c) PrimarySignerTracker', tier1.primarySignerTrackerMs));
  console.log(formatStatsRow('d1) extractPovFrameVector (162-dim)', tier1.extractPovVectorMs));
  console.log(formatStatsRow('d2) extractObserverFrameVector (162-dim)', tier1.extractObserverVectorMs));
  console.log(formatStatsRow('e1) calculateMotionEnergy', tier1.calculateMotionEnergyMs));
  console.log(formatStatsRow('e2) MotionSegmenter.processFrame', tier1.motionSegmenterMs));
  console.log(formatStatsRow('f) COMBINED T1 Per-Frame Pipeline', tier1.combinedPerFrameMs));
  console.log(`  Heap Alloc (1,000 combined T1 frames)    | ${tier1.heapDeltaPer1000FramesKb} KB (gcEvents=${tier1.gcEventsPer1000Frames}, min observed quality=${tier1.frameQualityCheckerMs.minObservedQuality})`);

  console.log(`\n[TIER 1 BURST] DTW predict() on full ${tier1.config.datasetSamples}-sample baseline dataset`);
  console.log(formatStatsRow('g1) All 7 Clusters Combined', tier1.dtwBurstAllClustersMs));
  console.log(formatStatsRow('g2) Worst-Case 130-pool (FIST/OPEN_PALM)', tier1.dtwBurstWorstCase130PoolMs));
  for (const [cluster, st] of Object.entries(tier1.dtwBurstPerCluster)) {
    console.log(formatStatsRow(`    ${cluster} (pool=${st.candidatePoolSize}, ${st.sampleLabel})`, st));
  }
  console.log(`  Heap Alloc (50 worst-case DTW calls)     | ${tier1.heapDeltaPer50DtwCallsKb} KB (gcEvents=${tier1.gcEventsPer50DtwCalls})`);

  console.log('\n[TIER 2] Motion-to-Glass Simulation & Frame Pipeline Hygiene (300 ticks)');
  console.log(`  a) FrameSource ctx opts                  | ${JSON.stringify(tier2.frameSource.contextOptions)} (softwareCPU=${tier2.frameSource.willReadFrequentlySoftwareCanvas})`);
  console.log(formatStatsRow('     FrameSource.prepare() (mock 2D)', tier2.frameSource.prepareMs));
  console.log(formatStatsRow('b) SkeletonRenderer (2 hands 1280x720)', tier2.skeletonRenderer1280x720.renderMs));
  console.log(`     Canvas2D calls/frame                  | save=${tier2.skeletonRenderer1280x720.perFrameCanvasCalls.save}, restore=${tier2.skeletonRenderer1280x720.perFrameCanvasCalls.restore}, shadowBlur>0=${tier2.skeletonRenderer1280x720.perFrameCanvasCalls.shadowBlurNonZero}, measureText=${tier2.skeletonRenderer1280x720.perFrameCanvasCalls.measureText}, arc=${tier2.skeletonRenderer1280x720.perFrameCanvasCalls.arc}`);
  console.log(`  c) CameraManager webcam constraints      | ${JSON.stringify(tier2.cameraManagerAudit.webcamConstraints)} (hardCapped30Fps=${tier2.cameraManagerAudit.webcamHardCapped30Fps})`);
  console.log(`     ESP32 guards canvas resize=${tier2.cameraManagerAudit.esp32GuardsCanvasResize} | USB redundant captureStream=${tier2.cameraManagerAudit.usbHasRedundantCaptureStream}`);
  console.log(`  d) 60Hz RAF polling 30fps video          | mainLoopHasVideoDedup=${tier2.raf60HzPolling30FpsVideo.mainLoopHasVideoDedup} | getElementByIdPerTick=${tier2.raf60HzPolling30FpsVideo.mainLoopCallsGetElementByIdPerTick}`);
  console.log(`     Invocations=${tier2.raf60HzPolling30FpsVideo.totalPipelineInvocations}/${tier2.raf60HzPolling30FpsVideo.rafTicks} ticks | uniqueVideoFrames=${tier2.raf60HzPolling30FpsVideo.uniqueVideoFrames} | duplicateInvocations=${tier2.raf60HzPolling30FpsVideo.duplicateInvocations} (${tier2.raf60HzPolling30FpsVideo.duplicateRatePct}%)`);
  console.log(formatStatsRow('     Simulated 60Hz loop tick (real JS)', tier2.raf60HzPolling30FpsVideo.simulatedLoopTickMs));

  console.log('\n[TIER 3] Recognition Trigger Latency (@ 30fps & @ 60fps)');
  for (const t3 of [tier3_30fps, tier3_60fps]) {
    console.log(`  --- @ ${t3.fps} FPS (dt=${t3.frameDtMs} ms) ---`);
    console.log(`  a1) Static 'chao_ban' (POV)              | triggered=${t3.staticChaoBanPov.triggered} label=${t3.staticChaoBanPov.label} latency=${t3.staticChaoBanPov.latencyMs} ms`);
    console.log(`  a2) Static 'chao_ban' (Observer)         | triggered=${t3.staticChaoBanObserver.triggered} label=${t3.staticChaoBanObserver.label} latency=${t3.staticChaoBanObserver.latencyMs} ms`);
    console.log(`  b)  Isolated Dynamic 'xin_loi' (POV)     | triggered=${t3.isolatedDynamicXinLoi.triggered} label=${t3.isolatedDynamicXinLoi.label} latency=${t3.isolatedDynamicXinLoi.latencyMs} ms`);
    console.log(`  c)  Continuous 3-sign (xin_loi->tam_biet->cam_on) | triggered=${t3.continuous3SignStream.triggeredCount}/3 labels=[${t3.continuous3SignStream.emittedEvents.map((e) => e.label).join(', ')}]`);
    console.log(formatStatsRow('      Continuous per-sign trigger latency', t3.continuous3SignStream.perSignLatencyMs));
    console.log(`  d)  Rapid 2-sign (chao_ban->tuyet_voi)   | labels=[${t3.rapid2SignSwitchChaoBanToTuyetVoi.labels.join(' -> ')}] switchLatency=${t3.rapid2SignSwitchChaoBanToTuyetVoi.switchLatencyMs} ms (interEvent=${t3.rapid2SignSwitchChaoBanToTuyetVoi.interEventMs} ms)`);
  }

  console.log('\n[TIER 3 SAFETY] Negative Controls & Quality Gate 3 Integrity');
  console.log(`  Oscillating noise (${safety.noiseFramesTested} frames)           | blockedByQG3=${safety.noiseFramesBlockedByQualityGate} | False Positives=${safety.falsePositiveCount}`);
  console.log(`  Quality Gate 3 Block Rates               | cloth=${safety.qualityGate3.clothConfusion.blockRatePct}% (${safety.qualityGate3.clothConfusion.blocked}/${safety.qualityGate3.clothConfusion.total}), edge>0.95=${safety.qualityGate3.edgeProximityOver095.blockRatePct}% (${safety.qualityGate3.edgeProximityOver095.blocked}/${safety.qualityGate3.edgeProximityOver095.total}), jitter=${safety.qualityGate3.oscillatingLowStability.blockRatePct}% (${safety.qualityGate3.oscillatingLowStability.blocked}/${safety.qualityGate3.oscillatingLowStability.total}) | OVERALL=${safety.qualityGate3.overallBlockRatePct}%`);
  if (outPath) {
    console.log(`\n[SAVED] JSON baseline written to: ${path.resolve(outPath)}`);
  }
  console.log('================================================================================');
}

main().catch((err) => {
  console.error('[benchmark-3tier-latency] FATAL:', err);
  process.exit(1);
});
