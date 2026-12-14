import { describe, it, expect } from 'vitest';
import { HandOneEuroFilter } from '@/vision/filters/oneEuroFilter.ts';
import { HandEngine } from '@/vision/handEngine.js';
import { FrameQualityChecker } from '@/vision/filters/frameQualityChecker.ts';
import { PrimarySignerTracker } from '@/vision/primarySignerTracker.js';
import { extractPovFrameVector } from '@/recognition/features/povFeatures.js';
import { MotionSegmenter } from '@/recognition/segmenter.js';
import { PovPipeline } from '@/recognition/pipelines/povPipeline.js';
import { ObserverPipeline } from '@/recognition/pipelines/observerPipeline.js';
import { GestureSpamGuard } from '@/utils/gestureSpamGuard.js';
import { getBaselineDataset, VOCABULARY_DEFINITIONS } from '@/data/defaultDataset.js';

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

/**
 * Sinh 21 landmark chuẩn MediaPipe cho cử chỉ tĩnh 'chao_ban' (Open Hand)
 * hoặc 'dong_y' (Thumbs Up) hoặc nắm tay động 'xin_loi'
 */
function makeOpenHand(wx = 0.5, wy = 0.6) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };
  // Thumb spread out
  pts[1] = { x: wx - 0.04, y: wy - 0.03, z: 0 };
  pts[2] = { x: wx - 0.07, y: wy - 0.06, z: 0 };
  pts[3] = { x: wx - 0.10, y: wy - 0.09, z: 0 };
  pts[4] = { x: wx - 0.13, y: wy - 0.11, z: 0 };
  // 4 fingers straight up (palmScale = dist(0, 9) = 0.10)
  const fingerX = [-0.04, 0.0, 0.035, 0.07];
  const tipH = [0.18, 0.20, 0.18, 0.15];
  [5, 9, 13, 17].forEach((mcp, idx) => {
    const fx = wx + fingerX[idx];
    const h = tipH[idx];
    pts[mcp] = { x: fx, y: wy - 0.10, z: 0 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10 - h * 0.35, z: 0 };
    pts[mcp + 2] = { x: fx, y: wy - 0.10 - h * 0.70, z: 0 };
    pts[mcp + 3] = { x: fx, y: wy - 0.10 - h, z: 0 };
  });
  return pts;
}

function makeThumbsUpHand(wx = 0.55, wy = 0.58) {
  const pts = new Array(21);
  pts[0] = { x: wx, y: wy, z: 0 };
  pts[1] = { x: wx - 0.02, y: wy - 0.04, z: 0 };
  pts[2] = { x: wx - 0.03, y: wy - 0.08, z: 0 };
  pts[3] = { x: wx - 0.03, y: wy - 0.13, z: 0 };
  pts[4] = { x: wx - 0.03, y: wy - 0.19, z: 0 };
  // 4 fingers folded near palm (palmScale = dist(0, 9) = 0.09)
  [5, 9, 13, 17].forEach((mcp, idx) => {
    const fx = wx + idx * 0.015;
    pts[mcp] = { x: fx, y: wy - 0.09, z: 0 };
    pts[mcp + 1] = { x: fx, y: wy - 0.10, z: -0.02 };
    pts[mcp + 2] = { x: fx, y: wy - 0.08, z: -0.03 };
    pts[mcp + 3] = { x: fx, y: wy - 0.05, z: -0.02 };
  });
  return pts;
}

function makeFist(wx, wy) {
  const pts = [{ x: wx, y: wy, z: 0 }];
  const angles = [-0.55, -0.22, 0, 0.22, 0.45];
  const tips = [1.1, 0.85, 0.85, 0.85, 0.85];
  const palm = 0.10;
  for (let f = 0; f < 5; f++) {
    const a = angles[f];
    const tipR = tips[f] * palm;
    const mcpR = f === 0 ? 0.035 : 0.095;
    for (let j = 1; j <= 4; j++) {
      const r = mcpR + (tipR - mcpR) * ((j - 1) / 3);
      pts.push({ x: wx + Math.sin(a) * r, y: wy - Math.cos(a) * r, z: -0.005 * j });
    }
  }
  return pts;
}

function makePose() {
  const pts = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0, visibility: 0.99 }));
  pts[11] = { x: 0.35, y: 0.35, z: 0, visibility: 0.99 };
  pts[12] = { x: 0.65, y: 0.35, z: 0, visibility: 0.99 };
  pts[13] = { x: 0.30, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[14] = { x: 0.70, y: 0.50, z: -0.05, visibility: 0.99 };
  pts[15] = { x: 0.32, y: 0.42, z: -0.12, visibility: 0.99 };
  pts[16] = { x: 0.68, y: 0.42, z: -0.12, visibility: 0.99 };
  return pts;
}

describe('Real-Landmark End-to-End Hand Latency Benchmark (Phase 3A)', () => {
  it('1. HandEngine: re-entry sau khoang trong > 400ms snap ngay trong 1 frame (< 50ms) va dam bao timestamp don dieu', () => {
    const engine = new HandEngine();
    const receivedTimestamps = [];
    let nextLandmarks = [];

    // Inject mock MediaPipe landmarker (no WASM needed for deterministic unit benchmark)
    engine.isReady = true;
    engine.landmarker = {
      detectForVideo: (_el, ts) => {
        receivedTimestamps.push(ts);
        return { landmarks: nextLandmarks.map((h) => h.map((p) => ({ ...p }))) };
      },
      close: () => {}
    };

    // Frame 1-2: hand at left side (0.18, 0.55)
    nextLandmarks = [makeOpenHand(0.18, 0.55)];
    engine.detect({}, 1000);
    // Duplicate timestamp MUST be bumped strictly monotonically (+1ms)
    engine.detect({}, 1000);
    expect(receivedTimestamps[1]).toBeGreaterThan(receivedTimestamps[0]);

    // Hand leaves frame for 550ms
    nextLandmarks = [];
    engine.detect({}, 1200);
    engine.detect({}, 1450);

    // Hand re-enters at right side (0.78, 0.55) at t = 1560ms
    nextLandmarks = [makeOpenHand(0.78, 0.55)];
    const reentryRes = engine.detect({}, 1560);
    const wristError = Math.abs(reentryRes.landmarks[0][0].x - 0.78);

    // Snaps immediately on frame 1 (0 frame lag, < 50ms tracking lock!)
    expect(wristError).toBeLessThan(1e-6);

    const flags = engine.checkQuality(engine.getFrameCounter(), 1560, null, reentryRes.landmarks[0], null, 640, 480);
    expect(flags.rightHand.detected).toBe(true);
    expect(flags.rightHand.landmarkStability).toBe(1);
  });

  it('2. Static sign (Open Hand) kich hoat end-to-end < 150ms qua HandOneEuroFilter -> QualityChecker -> PovPipeline -> SpamGuard', () => {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const store = { getSamples: () => getDeterministicBaselineDataset('pov') };
    const pov = new PovPipeline(store);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    // Realistic webcam trajectory: hand raises from bottom (wy=0.86 -> 0.72 -> 0.58)
    // over 2 frames then holds Open Hand steady
    const startTs = 1000;
    let triggerTs = null;
    let triggeredLabel = null;
    const frameDt = 16.67; // 60 FPS
    const raiseY = [0.86, 0.72, 0.58];

    for (let i = 0; i < 20; i++) {
      const ts = startTs + i * frameDt;
      const wy = i < raiseY.length ? raiseY[i] : 0.58;
      const rawHand = makeOpenHand(0.50, wy);
      const filtered = filter.filterLandmarks(rawHand, ts);
      const q = checker.checkFrame(i, ts, null, filtered, null, 640, 480);
      expect(q.overallQuality).toBeGreaterThanOrEqual(0.35);

      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        triggerTs = ts;
        triggeredLabel = det.label;
        break;
      }
    }

    expect(triggeredLabel).toBe('chao_ban');
    expect(triggerTs).not.toBeNull();
    const latencyMs = triggerTs - startTs;
    console.info(`[BENCHMARK] Static sign end-to-end latency: ${latencyMs.toFixed(2)} ms (target < 150 ms)`);
    expect(latencyMs).toBeLessThan(150);
  });

  it('3. Dynamic moving sign (xin_loi) qua HandOneEuroFilter + QualityChecker + PovPipeline khong bi false-reject va nhan dung nhan', () => {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const store = { getSamples: () => getDeterministicBaselineDataset('pov') };
    const pov = new PovPipeline(store);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    let ts = 1000;
    const detections = [];
    let minQuality = 1;

    for (let i = 0; i < 25; i++) {
      const p = i / 24;
      const wx = 0.5 + Math.cos(p * Math.PI * 2) * 0.08;
      const wy = 0.55 + Math.sin(p * Math.PI * 2) * 0.08;
      const filtered = filter.filterLandmarks(makeFist(wx, wy), ts);
      const q = checker.checkFrame(i, ts, null, filtered, null, 640, 480);
      minQuality = Math.min(minQuality, q.overallQuality);

      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && det.type === 'dynamic' && spamGuard.evaluate(det.label, true, ts)) {
        detections.push({ ...det, ts });
      }
      ts += 33;
    }

    // Stop frames to finish dynamic gesture
    for (let i = 0; i < 6; i++) {
      const filtered = filter.filterLandmarks(makeFist(0.58, 0.55), ts);
      checker.checkFrame(25 + i, ts, null, filtered, null, 640, 480);
      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && det.type === 'dynamic' && spamGuard.evaluate(det.label, true, ts)) {
        detections.push({ ...det, ts });
      }
      ts += 33;
    }

    expect(minQuality).toBeGreaterThanOrEqual(0.35);
    expect(detections.length).toBeGreaterThanOrEqual(1);
    expect(detections[0].label).toBe('xin_loi');
  });

  it('4. Rapid 2-sign distinct transition (chao_ban -> dong_y) kich hoat trong <= 500ms (khong bi khoa 2.5s)', () => {
    const filter = new HandOneEuroFilter();
    const store = { getSamples: () => getDeterministicBaselineDataset('pov') };
    const pov = new PovPipeline(store);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    const events = [];
    const dt = 16.67;

    // 0..24 frames (~400ms): Open Hand ('chao_ban')
    for (let i = 0; i < 24; i++) {
      const ts = 1000 + i * dt;
      const filtered = filter.filterLandmarks(makeOpenHand(0.5, 0.58), ts);
      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        events.push({ label: det.label, ts });
      }
    }

    // 24..60 frames: Rapid switch to Thumbs Up ('dong_y')
    const switchStartTs = 1000 + 24 * dt;
    for (let i = 24; i < 65; i++) {
      const ts = 1000 + i * dt;
      const filtered = filter.filterLandmarks(makeThumbsUpHand(0.55, 0.58), ts);
      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        events.push({ label: det.label, ts });
      }
    }

    expect(events.map((e) => e.label)).toEqual(['chao_ban', 'dong_y']);
    const transitionLatencyMs = events[1].ts - switchStartTs;
    console.info(`[BENCHMARK] Distinct 2-sign switch latency: ${transitionLatencyMs.toFixed(2)} ms (old lockout was 2500 ms)`);
    expect(transitionLatencyMs).toBeLessThan(200);
    expect(events[1].ts - events[0].ts).toBeLessThan(600);
  });

  it('5. ObserverPipeline + JS compute latency benchmark: trung binh < 10ms / frame tren 200 frame', () => {
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const store = { getSamples: () => getDeterministicBaselineDataset('observer') };
    const observer = new ObserverPipeline(store);
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });
    const pose = makePose();

    const frameCount = 200;
    const t0 = performance.now();
    let firstObsTriggerMs = null;

    for (let i = 0; i < frameCount; i++) {
      const ts = 2000 + i * 16.67;
      const rawHand = i < 60
        ? makeThumbsUpHand(0.65, 0.50)
        : makeOpenHand(0.50 + 0.02 * Math.sin(i * 0.2), 0.55);
      const filtered = filter.filterLandmarks(rawHand, ts);
      checker.checkFrame(i, ts, null, filtered, pose, 640, 480);
      const det = observer.processFrame(pose, null, filtered, ts);
      if (det && firstObsTriggerMs === null && spamGuard.evaluate(det.label, true, ts)) {
        firstObsTriggerMs = ts - 2000;
      }
    }

    const totalComputeMs = performance.now() - t0;
    const avgComputeMs = totalComputeMs / frameCount;
    console.info(
      `[BENCHMARK] Avg JS compute latency: ${avgComputeMs.toFixed(3)} ms/frame (${frameCount} frames in ${totalComputeMs.toFixed(1)} ms), Observer static trigger: ${firstObsTriggerMs} ms`
    );

    expect(firstObsTriggerMs).not.toBeNull();
    expect(firstObsTriggerMs).toBeLessThan(150);
    expect(avgComputeMs).toBeLessThan(10);
  });

  it('6. Tier 1 per-frame latency: P50 < 3ms va P95 < 5ms tren 200 frame 2-tay', () => {
    const filterL = new HandOneEuroFilter();
    const filterR = new HandOneEuroFilter();
    const tracker = new PrimarySignerTracker();
    const checker = new FrameQualityChecker();
    const segmenter = new MotionSegmenter({
      startMotionThreshold: 0.015,
      stopMotionThreshold: 0.008,
      stillFrameTolerance: 2,
      stillDurationMs: 32,
      minDurationFrames: 8,
      minDurationMs: 280,
      normalizeEnergyByDt: true
    });
    const pose = makePose();
    const handedness = [[{ categoryName: 'Left' }], [{ categoryName: 'Right' }]];

    const warmup = 30;
    const measured = 200;
    const durations = [];

    for (let i = 0; i < warmup + measured; i++) {
      const ts = 1000 + i * 16.67;
      const a = i * 0.12;
      const rawL = makeOpenHand(0.32 + Math.cos(a) * 0.04, 0.55 + Math.sin(a) * 0.04);
      const rawR = makeFist(0.62 + Math.sin(a) * 0.05, 0.52 + Math.cos(a) * 0.05);

      const t0 = performance.now();
      const fl = filterL.filterLandmarks(rawL, ts);
      const fr = filterR.filterLandmarks(rawR, ts);
      const cls = tracker.filterPrimarySigner([fl, fr], handedness, false, pose);
      checker.checkFrame(i, ts, cls.left, cls.right, pose, 640, 480);
      const fv = extractPovFrameVector(cls.left, cls.right, { isWebcamMode: true });
      segmenter.processFrame(fv, ts, Boolean(cls.left || cls.right));
      const dtMs = performance.now() - t0;

      if (i >= warmup) durations.push(dtMs);
    }

    durations.sort((a, b) => a - b);
    const p50 = durations[Math.ceil(0.50 * durations.length) - 1];
    const p95 = durations[Math.ceil(0.95 * durations.length) - 1];
    console.info(`[BENCHMARK] Tier 1 per-frame latency: P50=${p50.toFixed(3)} ms (< 3 ms), P95=${p95.toFixed(3)} ms (< 5 ms)`);

    expect(p50).toBeLessThan(3);
    expect(p95).toBeLessThan(5);
  });

  it('7. Tier 3 FPS-invariant dynamic & early-trigger: nhan dung xin_loi < 600ms o ca 30fps va 60fps (khong ban dup, khong over-chop)', () => {
    const baseline = getDeterministicBaselineDataset('pov');
    const makeHandByShape = (wx, wy, handShape = 'OPEN_PALM') => {
      let tips = [1.3, 1.6, 1.7, 1.5, 1.4];
      if (handShape === 'FIST') tips = [1.1, 0.85, 0.85, 0.85, 0.85];
      else if (handShape === 'PINCH_TOUCH') tips = [0.95, 1.0, 1.1, 1.1, 1.1];
      const palmScale = 0.09;
      const pts = new Array(21);
      pts[0] = { x: wx, y: wy, z: 0, visibility: 0.99 };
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
        const mcpX = wx + bx * palmScale;
        const mcpY = wy + by * palmScale;
        const isCurled = tipRatio < 1.05;
        for (let k = 0; k < 4; k++) {
          const idx = 1 + f * 4 + k;
          if (k === 0) {
            pts[idx] = { x: mcpX, y: mcpY, z: 0, visibility: 0.99 };
          } else if (isCurled) {
            const frac = k / 3;
            const targetDist = (mcpDist * (1 - frac) + tipRatio * frac) * palmScale;
            const angle = Math.atan2(by, bx);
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
              x: mcpX + dx * reach * frac,
              y: mcpY + dy * reach * frac,
              z: 0,
              visibility: 0.99
            };
          }
        }
      }
      return pts;
    };

    const xinLoiDef = VOCABULARY_DEFINITIONS.find((d) => d.label === 'xin_loi');

    for (const fps of [30, 60]) {
      const dt = 1000 / fps;
      const filter = new HandOneEuroFilter();
      const checker = new FrameQualityChecker();
      const pov = new PovPipeline({ getSamples: () => baseline });
      const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });
      const startTs = 1000;
      const motionFrames = Math.round(0.8 * fps);
      const stopFrames = Math.max(8, Math.round(0.35 * fps));
      const dynamicHits = [];

      for (let i = 0; i < motionFrames + stopFrames; i++) {
        const ts = startTs + i * dt;
        const p = Math.min(1, i / Math.max(1, motionFrames - 1));
        const off = xinLoiDef.traj(p);
        const filtered = filter.filterLandmarks(
          makeHandByShape(xinLoiDef.wristX + (off.dx || 0), xinLoiDef.wristY + (off.dy || 0), xinLoiDef.handShape),
          ts
        );
        checker.checkFrame(i, ts, null, filtered, null, 640, 480);
        const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
        if (det && det.type === 'dynamic' && spamGuard.evaluate(det.label, true, ts)) {
          dynamicHits.push({ label: det.label, latencyMs: ts - startTs, isEarlyTrigger: Boolean(det.isEarlyTrigger) });
        }
      }

      expect(dynamicHits.length).toBe(1);
      expect(dynamicHits[0].label).toBe('xin_loi');
      expect(dynamicHits[0].latencyMs).toBeLessThan(600);
    }

    // Continuous 3-sign stream @ 60fps: MUST produce exactly 3/3 accurate labels (no 5/3 over-chopping!)
    const signDefs = ['xin_loi', 'tam_biet', 'cam_on'].map((n) => VOCABULARY_DEFINITIONS.find((d) => d.label === n));
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pov = new PovPipeline({ getSamples: () => baseline });
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });
    const dt60 = 1000 / 60;
    let ts = 1000;
    let frameIdx = 0;
    const continuousLabels = [];

    for (let s = 0; s < signDefs.length; s++) {
      const def = signDefs[s];
      for (let i = 0; i < 60; i++) {
        const p = i / 59;
        const off = def.traj(p);
        const filtered = filter.filterLandmarks(
          makeHandByShape(def.wristX + (off.dx || 0), def.wristY + (off.dy || 0), def.handShape),
          ts
        );
        checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
        const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
        if (det && spamGuard.evaluate(det.label, true, ts)) {
          continuousLabels.push(det.label);
        }
        ts += dt60;
      }
      if (s < signDefs.length - 1) {
        const lastOff = def.traj(1);
        const holdRaw = makeHandByShape(def.wristX + (lastOff.dx || 0), def.wristY + (lastOff.dy || 0), def.handShape);
        for (let d = 0; d < 2; d++) {
          const filtered = filter.filterLandmarks(holdRaw, ts);
          checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
          const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
          if (det && spamGuard.evaluate(det.label, true, ts)) {
            continuousLabels.push(det.label);
          }
          ts += dt60;
        }
      }
    }
    const lastDef = signDefs[signDefs.length - 1];
    const lastOff = lastDef.traj(1);
    const endRaw = makeHandByShape(lastDef.wristX + (lastOff.dx || 0), lastDef.wristY + (lastOff.dy || 0), lastDef.handShape);
    for (let k = 0; k < 15; k++) {
      const filtered = filter.filterLandmarks(endRaw, ts);
      checker.checkFrame(frameIdx++, ts, null, filtered, null, 640, 480);
      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        continuousLabels.push(det.label);
      }
      ts += dt60;
    }

    expect(continuousLabels).toEqual(['xin_loi', 'tam_biet', 'cam_on']);
  });

  it('8. Tier 3 Safety Negative Controls: 0 False Positives tren 300 frame nhieu dao dong & 100% Quality Gate 3 block rate', () => {
    const isFrameQualityBlocked = (flags) => {
      if (!flags) return false;
      const detected = [flags.leftHand, flags.rightHand].filter((h) => h && h.detected);
      if (detected.length === 0) return false;
      for (const h of detected) {
        if (h.clothConfusion) return true;
        if (h.edgeProximity > 0.95) return true;
        if (h.landmarkStability < 0.25) return true;
      }
      return false;
    };

    const baseline = getDeterministicBaselineDataset('pov');
    const filter = new HandOneEuroFilter();
    const checker = new FrameQualityChecker();
    const pov = new PovPipeline({ getSamples: () => baseline });
    const spamGuard = new GestureSpamGuard({ minConfirmFrames: 1 });

    let falsePositives = 0;
    const dt = 33.333;
    for (let i = 0; i < 300; i++) {
      const ts = 5000 + i * dt;
      const jx = 0.50 + (i % 2 === 0 ? 0.045 : -0.045);
      const jy = 0.62 + (i % 3 === 0 ? 0.035 : -0.035);
      const raw = i % 4 === 0 ? makeFist(jx, jy) : makeThumbsUpHand(jx, jy);
      const filtered = filter.filterLandmarks(raw, ts);
      const q = checker.checkFrame(i, ts, null, filtered, null, 640, 480);
      if (isFrameQualityBlocked(q)) continue;
      const det = pov.processFrame(null, filtered, ts, { isWebcamMode: true });
      if (det && spamGuard.evaluate(det.label, true, ts)) {
        falsePositives++;
      }
    }
    expect(falsePositives).toBe(0);

    // Quality Gate 3 strict 100% block rates: cloth confusion, edge > 0.95, oscillating jitter
    const makeClothConfusionHand = (wx = 0.5, wy = 0.5) => {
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
    };

    let clothBlocked = 0;
    const cCloth = new FrameQualityChecker();
    for (let i = 0; i < 30; i++) {
      if (isFrameQualityBlocked(cCloth.checkFrame(i, 1000 + i * 33, makeClothConfusionHand(), null, null, 640, 480))) {
        clothBlocked++;
      }
    }
    expect(clothBlocked).toBe(30);

    let edgeBlocked = 0;
    const cEdge = new FrameQualityChecker();
    for (let i = 0; i < 30; i++) {
      if (isFrameQualityBlocked(cEdge.checkFrame(i, 1000 + i * 33, makeOpenHand(0.002, 0.5), null, null, 640, 480))) {
        edgeBlocked++;
      }
    }
    expect(edgeBlocked).toBe(30);

    let jitterBlocked = 0;
    const cJitter = new FrameQualityChecker();
    cJitter.checkFrame(0, 1000, makeOpenHand(0.50, 0.50), null, null, 640, 480);
    cJitter.checkFrame(1, 1033, makeOpenHand(0.53, 0.50), null, null, 640, 480);
    cJitter.checkFrame(2, 1066, makeOpenHand(0.47, 0.50), null, null, 640, 480);
    for (let i = 0; i < 30; i++) {
      const x = i % 2 === 0 ? 0.53 : 0.47;
      if (isFrameQualityBlocked(cJitter.checkFrame(3 + i, 1099 + i * 33, makeOpenHand(x, 0.50), null, null, 640, 480))) {
        jitterBlocked++;
      }
    }
    expect(jitterBlocked).toBe(30);
  });
});
