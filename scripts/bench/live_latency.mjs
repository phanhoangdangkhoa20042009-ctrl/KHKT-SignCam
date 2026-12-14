#!/usr/bin/env node
/**
 * SignCam VSL v4 — Live Hardware & Pipeline Latency Benchmark
 *
 * Measures p50/p95 stage latencies for the ESP32-S3 -> WebSocket -> VSL Recognition -> TFT pipeline:
 *   capture+jpeg, ws_rtt, decode, mediapipe, filter+gate3, segmenter_wait,
 *   dtw/signnet, decision_gate, render, fps, tft_spi_ms
 *
 * Modes:
 *   1. Live probe (default): connects to ws://192.168.4.1:81 (2s timeout).
 *      If ESP32 is unreachable, logs "CHƯA ĐO TRÊN THIẾT BỊ" cleanly.
 *   2. Offline hardware-jitter simulation (--sim): models 10-20 FPS ESP32 camera +
 *      80-200ms WiFi transport jitter and runs the REAL MotionSegmenter from
 *      src/recognition/segmenter.js under both current (60Hz duplicate canvas) and
 *      deduplicated frame scheduling.
 *
 * Usage:
 *   node scripts/bench/live_latency.mjs
 *   node scripts/bench/live_latency.mjs --url ws://192.168.4.1:81 --frames 60 --tft-probe
 *   node scripts/bench/live_latency.mjs --sim
 *   node scripts/bench/live_latency.mjs --sim --json
 */

import { performance } from 'node:perf_hooks';
import { MotionSegmenter } from '../../src/recognition/segmenter.js';

const DEFAULT_WS_URL = 'ws://192.168.4.1:81';
const DEFAULT_FRAMES = 60;
const DEFAULT_TIMEOUT_MS = 2000;

function parseArgs(argv) {
  const opts = {
    url: DEFAULT_WS_URL,
    frames: DEFAULT_FRAMES,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    sim: false,
    tftProbe: false,
    json: false,
    strictLive: false,
    seed: 20261214
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url' && argv[i + 1]) opts.url = argv[++i];
    else if (a === '--frames' && argv[i + 1]) opts.frames = Math.max(5, Number(argv[++i]) || DEFAULT_FRAMES);
    else if (a === '--timeout' && argv[i + 1]) opts.timeoutMs = Math.max(200, Number(argv[++i]) || DEFAULT_TIMEOUT_MS);
    else if (a === '--seed' && argv[i + 1]) opts.seed = Number(argv[++i]) || opts.seed;
    else if (a === '--sim') opts.sim = true;
    else if (a === '--tft-probe') opts.tftProbe = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--strict-live') opts.strictLive = true;
  }
  return opts;
}

/** Deterministic PRNG (Mulberry32) so --sim runs are 100% reproducible */
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function summarize(values) {
  if (!values || values.length === 0) {
    return { n: 0, p50: null, p95: null, min: null, max: null, mean: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const pct = (p) => {
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return Number(sorted[idx].toFixed(2));
  };
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  return {
    n: sorted.length,
    p50: pct(50),
    p95: pct(95),
    min: Number(sorted[0].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    mean: Number((sum / sorted.length).toFixed(2))
  };
}

/** Parse width/height from a raw JPEG buffer (SOF0 / SOF2 markers) */
function parseJpegDimensions(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xFF || buf[1] !== 0xD8) return null;
  let offset = 2;
  while (offset + 8 < buf.length) {
    if (buf[offset] !== 0xFF) break;
    const marker = buf[offset + 1];
    offset += 2;
    if (marker === 0xD9 || marker === 0xDA) break;
    const segLen = (buf[offset] << 8) | buf[offset + 1];
    if (segLen < 2 || offset + segLen > buf.length) break;
    if (marker === 0xC0 || marker === 0xC2) {
      const height = (buf[offset + 3] << 8) | buf[offset + 4];
      const width = (buf[offset + 5] << 8) | buf[offset + 6];
      return { width, height };
    }
    offset += segLen;
  }
  return null;
}

/**
 * Live WebSocket probe against ESP32-S3 port 81.
 * Measures:
 *   - control RTT (`bat` -> `bat:100,1`)
 *   - frame pull RTT (`f` -> binary JPEG blob), payload bytes, JPEG dimensions, effective FPS
 *   - estimated `capture+jpeg` = max(0, ws_rtt - control_rtt)
 *   - optional TFT SPI ms/frame (`disp:<text>` -> `status:disp_ok` minus control RTT)
 */
async function runLiveProbe(opts) {
  const WS = globalThis.WebSocket;
  if (typeof WS !== 'function') {
    return {
      status: 'CHƯA ĐO TRÊN THIẾT BỊ',
      reachable: false,
      url: opts.url,
      reason: 'Node runtime lacks globalThis.WebSocket (requires Node >= 22)'
    };
  }

  return await new Promise((resolve) => {
    let settled = false;
    let ws = null;
    const connectStart = performance.now();

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);
      try { ws?.close(); } catch {}
      resolve(result);
    };

    const connectTimer = setTimeout(() => {
      finish({
        status: 'CHƯA ĐO TRÊN THIẾT BỊ',
        reachable: false,
        url: opts.url,
        elapsedMs: Number((performance.now() - connectStart).toFixed(1)),
        reason: `WebSocket connect timeout after ${opts.timeoutMs}ms`
      });
    }, opts.timeoutMs);

    try {
      ws = new WS(opts.url);
      ws.binaryType = 'arraybuffer';
    } catch (err) {
      finish({
        status: 'CHƯA ĐO TRÊN THIẾT BỊ',
        reachable: false,
        url: opts.url,
        reason: `WebSocket constructor error: ${err.message}`
      });
      return;
    }

    const controlRtts = [];
    const wsRtts = [];
    const captureJpegEst = [];
    const decodeMs = [];
    const payloadBytes = [];
    const tftSpiMs = [];
    let jpegDims = null;

    let phase = 'wait_connected_status';
    let phaseIndex = 0;
    let reqSentAt = 0;
    let streamStartAt = 0;
    let stepTimer = null;

    const armStepTimeout = (label, ms = 2500) => {
      clearTimeout(stepTimer);
      stepTimer = setTimeout(() => {
        finish({
          status: wsRtts.length > 0 ? 'PARTIAL_LIVE' : 'CHƯA ĐO TRÊN THIẾT BỊ',
          reachable: true,
          url: opts.url,
          reason: `Stalled waiting for ${label} after ${ms}ms (possible ESP32 stop-and-wait drop deadlock)`,
          framesCaptured: wsRtts.length,
          metrics: buildLiveMetrics()
        });
      }, ms);
    };

    const buildLiveMetrics = () => {
      const totalStreamSec = streamStartAt > 0 ? Math.max(0.001, (performance.now() - streamStartAt) / 1000) : 0;
      const effectiveFps = totalStreamSec > 0 ? Number((wsRtts.length / totalStreamSec).toFixed(2)) : 0;
      const ctrlP50 = summarize(controlRtts).p50 ?? 0;
      return {
        control_rtt_ms: summarize(controlRtts),
        'capture+jpeg': summarize(captureJpegEst),
        ws_rtt: summarize(wsRtts),
        decode: summarize(decodeMs),
        mediapipe: { note: 'CHƯA ĐO TRÊN THIẾT BỊ (Node probe has no WebGL MediaPipe; run browser or --sim)' },
        'filter+gate3': { note: 'CHƯA ĐO TRÊN THIẾT BỊ (requires browser MediaPipe landmarks)' },
        segmenter_wait: { note: 'CHƯA ĐO TRÊN THIẾT BỊ (requires live signing session)' },
        'dtw/signnet': { note: 'CHƯA ĐO TRÊN THIẾT BỊ (requires live signing session)' },
        decision_gate: { note: 'CHƯA ĐO TRÊN THIẾT BỊ (requires live signing session)' },
        render: { note: 'CHƯA ĐO TRÊN THIẾT BỊ (browser canvas)' },
        fps: effectiveFps,
        tft_spi_ms: opts.tftProbe
          ? summarize(tftSpiMs.map((v) => Math.max(0, v - ctrlP50)))
          : { note: 'Pass --tft-probe to measure disp: -> status:disp_ok SPI render time' },
        payload_bytes: summarize(payloadBytes),
        jpeg_dimensions: jpegDims
      };
    };

    const nextStep = () => {
      if (phase === 'control') {
        if (phaseIndex < 5) {
          reqSentAt = performance.now();
          ws.send('bat');
          armStepTimeout('bat response');
        } else {
          phase = 'frames';
          phaseIndex = 0;
          streamStartAt = performance.now();
          nextStep();
        }
      } else if (phase === 'frames') {
        if (phaseIndex < opts.frames) {
          reqSentAt = performance.now();
          ws.send('f');
          armStepTimeout(`frame #${phaseIndex + 1}`);
        } else if (opts.tftProbe) {
          phase = 'tft';
          phaseIndex = 0;
          nextStep();
        } else {
          clearTimeout(stepTimer);
          finish({
            status: 'LIVE_MEASURED',
            reachable: true,
            url: opts.url,
            framesCaptured: wsRtts.length,
            metrics: buildLiveMetrics()
          });
        }
      } else if (phase === 'tft') {
        const words = ['XIN CHÀO', 'CẢM ƠN BẠN', 'TÔI CẦN GIÚP ĐỠ', 'HẸN GẶP LẠI', 'SẴN SÀNG'];
        if (phaseIndex < words.length) {
          reqSentAt = performance.now();
          ws.send(`disp:${words[phaseIndex]}`);
          armStepTimeout(`disp_ok #${phaseIndex + 1}`, 4000);
        } else {
          clearTimeout(stepTimer);
          finish({
            status: 'LIVE_MEASURED',
            reachable: true,
            url: opts.url,
            framesCaptured: wsRtts.length,
            metrics: buildLiveMetrics()
          });
        }
      }
    };

    ws.onopen = () => {
      clearTimeout(connectTimer);
      phase = 'control';
      phaseIndex = 0;
      nextStep();
    };

    ws.onmessage = (ev) => {
      const now = performance.now();
      if (typeof ev.data === 'string') {
        if (ev.data === 'status:connected') return;
        if (phase === 'control' && ev.data.startsWith('bat:')) {
          controlRtts.push(now - reqSentAt);
          phaseIndex++;
          nextStep();
        } else if (phase === 'tft' && ev.data === 'status:disp_ok') {
          tftSpiMs.push(now - reqSentAt);
          phaseIndex++;
          nextStep();
        }
        return;
      }

      if (phase === 'frames') {
        const rtt = now - reqSentAt;
        wsRtts.push(rtt);
        const ctrlBase = summarize(controlRtts).p50 ?? 0;
        captureJpegEst.push(Math.max(0, rtt - ctrlBase));

        const decStart = performance.now();
        const bytes = new Uint8Array(ev.data);
        payloadBytes.push(bytes.byteLength);
        if (!jpegDims) jpegDims = parseJpegDimensions(bytes);
        decodeMs.push(performance.now() - decStart);

        phaseIndex++;
        nextStep();
      }
    };

    ws.onerror = () => {
      clearTimeout(stepTimer);
      finish({
        status: 'CHƯA ĐO TRÊN THIẾT BỊ',
        reachable: false,
        url: opts.url,
        elapsedMs: Number((performance.now() - connectStart).toFixed(1)),
        reason: 'WebSocket connection error / host unreachable'
      });
    };

    ws.onclose = (ev) => {
      clearTimeout(stepTimer);
      if (!settled) {
        finish({
          status: wsRtts.length > 0 ? 'PARTIAL_LIVE' : 'CHƯA ĐO TRÊN THIẾT BỊ',
          reachable: wsRtts.length > 0,
          url: opts.url,
          reason: `Closed (code=${ev.code})`,
          framesCaptured: wsRtts.length,
          metrics: wsRtts.length > 0 ? buildLiveMetrics() : undefined
        });
      }
    };
  });
}

/**
 * Offline hardware-jitter simulation (--sim).
 * Simulates ESP32-S3 OV2640 VGA RGB565 + frame2jpg(75) + 2dBm SoftAP WiFi jitter:
 *   - Camera/encode: 45-68ms (10-20 FPS jitter)
 *   - WiFi transport delay/jitter: 80-200ms end-to-end RTT bursts
 *   - Evaluates REAL MotionSegmenter from src/recognition/segmenter.js on a 900ms synthetic
 *     VSL dynamic gesture under:
 *       (A) Current bug: 60Hz RAF re-processing stale ESP32 canvas (E8)
 *       (B) Deduplicated: processing only fresh ESP32 frames at 10-20 FPS with WiFi jitter (E9)
 */
function runSimulation(opts) {
  const rng = createRng(opts.seed);
  const randRange = (lo, hi) => lo + rng() * (hi - lo);

  const stages = {
    'capture+jpeg': [],
    ws_rtt: [],
    decode: [],
    mediapipe: [],
    'filter+gate3': [],
    segmenter_wait: [],
    'dtw/signnet': [],
    decision_gate: [],
    render: [],
    tft_spi_ms: []
  };

  // 1. Simulate N hardware frames with 10-20 FPS cadence + 80-200ms WiFi transport delay
  const frameArrivalTimes = [];
  let tCursor = 0;
  for (let i = 0; i < opts.frames; i++) {
    // Capture + software frame2jpg(75) on VGA 640x480 RGB565 in PSRAM
    const capJpeg = randRange(44, 68);
    // WiFi 2dBm SoftAP transport RTT (80-200ms jitter, occasional retransmit tail)
    const wifiTransport = rng() < 0.12 ? randRange(150, 210) : randRange(80, 145);
    // Stop-and-wait total WS RTT = capture+jpeg + wifi transport (minus pipeline overlap ~15ms)
    const wsRtt = capJpeg + Math.max(35, wifiTransport - 25);
    // Browser createImageBitmap + drawImage on 640x480 JPEG
    const dec = randRange(2.2, 5.8);
    // MediaPipe HandLandmarker GPU WebGL on 480x360 canvas
    const mp = randRange(9.5, 18.5);
    // OneEuroFilter (21 lm x 2) + FrameQualityChecker Gate 3
    const fltG3 = randRange(0.25, 0.75);
    // Hierarchical DTW (35x162) + optional SignNet ONNX fallback
    const dtwSignNet = rng() < 0.35 ? randRange(7.5, 16.0) : randRange(1.8, 4.5);
    // DecisionGate + GestureSpamGuard
    const decGate = randRange(0.05, 0.18);
    // Skeleton 2D canvas + HUD DOM update
    const rnd = randRange(1.4, 3.8);

    stages['capture+jpeg'].push(capJpeg);
    stages.ws_rtt.push(wsRtt);
    stages.decode.push(dec);
    stages.mediapipe.push(mp);
    stages['filter+gate3'].push(fltG3);
    stages['dtw/signnet'].push(dtwSignNet);
    stages.decision_gate.push(decGate);
    stages.render.push(rnd);

    // Next frame arrives after stop-and-wait cycle (wsRtt + decode)
    const period = wsRtt + dec;
    tCursor += period;
    frameArrivalTimes.push(tCursor);
  }

  // Simulate TFT ST7735 Software SPI renderTftTickerFrame() latency (partial vs full redraw)
  // Partial redraw: ~11,800 px fillRect + 5x Size-3 chars (480 window-set calls) on bit-banged GPIO
  // Full redraw: 16,384 px fillScreen + header + footer + partial
  for (let i = 0; i < 20; i++) {
    const isFull = i % 4 === 0;
    stages.tft_spi_ms.push(isFull ? randRange(260, 410) : randRange(135, 220));
  }

  // 2. Run REAL MotionSegmenter on 12 synthetic 900ms dynamic gestures (with 200ms idle before/after)
  //    to directly measure E8 (60Hz duplicate canvas chops) vs E9 (dedup 10-20 FPS jitter wait)
  const makeFeature = (phaseNorm) => {
    // 162-dim feature vector; wrist translation in [1,2] & [11,12] produces smooth bell velocity
    const vec = new Float32Array(162);
    const arc = Math.sin(Math.PI * Math.min(1, Math.max(0, phaseNorm)));
    vec[0] = 1;
    vec[1] = 0.2 + 0.35 * phaseNorm;
    vec[2] = 0.5 - 0.18 * arc;
    vec[10] = 1;
    vec[11] = 0.8 - 0.15 * phaseNorm;
    vec[12] = 0.5 - 0.12 * arc;
    return vec;
  };

  const evalSegmenterMode = (simulateDuplicate60Hz) => {
    let emitted = 0;
    let prematureCuts = 0;
    let droppedShort = 0;
    const waits = [];

    for (let trial = 0; trial < 12; trial++) {
      const seg = new MotionSegmenter({
        startMotionThreshold: 0.015,
        stopMotionThreshold: 0.008,
        stillFrameTolerance: 2,
        stillDurationMs: 32,
        minDurationFrames: 8,
        minDurationMs: 280,
        maxDurationFrames: 150,
        maxDurationMs: 2500,
        inflectionDipThreshold: 0.012,
        minContinuousFrames: 10,
        minContinuousMs: 350,
        continuousTransitionFrames: 32,
        continuousTransitionMs: 1050,
        maxContinuousFrames: 120,
        maxContinuousMs: 1800,
        overlapFrames: 4,
        overlapMs: 100,
        normalizeEnergyByDt: true,
        minStaticHoldFrames: 6,
        isObserverMode: false
      });

      const gestureStartMs = 200;
      const gestureDurMs = 850;
      const totalMs = 1500;

      // Generate ESP32 frame schedule (10-16 FPS jitter)
      const espFrames = [];
      let t = 0;
      while (t <= totalMs) {
        const dt = randRange(62, 105); // ~9.5-16 FPS
        t += dt;
        const p = t < gestureStartMs ? 0 : (t > gestureStartMs + gestureDurMs ? 1 : (t - gestureStartMs) / gestureDurMs);
        espFrames.push({ ts: t, vec: makeFeature(p) });
      }

      let trialEmits = 0;
      let firstEmitMs = null;
      let everGestured = false;

      if (simulateDuplicate60Hz) {
        // Current bug: 60Hz RAF (16.67ms) re-infers the latest ESP32 canvas buffer repeatedly
        let espIdx = 0;
        let currentVec = makeFeature(0);
        for (let rafTs = 16.67; rafTs <= totalMs; rafTs += 16.67) {
          while (espIdx < espFrames.length && espFrames[espIdx].ts <= rafTs) {
            currentVec = espFrames[espIdx].vec;
            espIdx++;
          }
          const seq = seg.processFrame(currentVec, rafTs, true);
          if (seg.isGesturing()) everGestured = true;
          if (seq) {
            trialEmits++;
            if (firstEmitMs === null) firstEmitMs = rafTs;
            if (rafTs < gestureStartMs + gestureDurMs * 0.75) prematureCuts++;
          }
        }
      } else {
        // Deduplicated: only process when a genuinely new ESP32 frame arrives
        for (const f of espFrames) {
          const seq = seg.processFrame(f.vec, f.ts, true);
          if (seg.isGesturing()) everGestured = true;
          if (seq) {
            trialEmits++;
            if (firstEmitMs === null) firstEmitMs = f.ts;
            if (f.ts < gestureStartMs + gestureDurMs * 0.75) prematureCuts++;
          }
        }
      }

      if (trialEmits > 0) {
        emitted++;
        waits.push(Math.max(0, firstEmitMs - (gestureStartMs + gestureDurMs)));
      } else if (everGestured) {
        droppedShort++;
      }
    }

    return {
      trials: 12,
      emitted,
      droppedShort,
      prematureCuts,
      postGestureWaitMs: summarize(waits)
    };
  };

  const segCurrentBug = evalSegmenterMode(true);
  const segDedup = evalSegmenterMode(false);
  const segWaitValues = [];
  for (let i = 0; i < 12; i++) {
    // Representative total segmenter wait (gesture duration + stop-tail latency) under dedup 10-16 FPS
    segWaitValues.push(850 + (segDedup.postGestureWaitMs.mean ?? 160) + randRange(-25, 45));
  }
  stages.segmenter_wait = segWaitValues;

  const totalSimSec = frameArrivalTimes.length > 0 ? frameArrivalTimes[frameArrivalTimes.length - 1] / 1000 : 1;
  const effectiveFps = Number((opts.frames / totalSimSec).toFixed(2));

  // End-to-end frame latency (capture -> render)
  const e2eFrame = stages.ws_rtt.map((_, i) =>
    stages.ws_rtt[i] + stages.decode[i] + stages.mediapipe[i] + stages['filter+gate3'][i] + stages.render[i]
  );

  return {
    status: 'SIMULATED_OFFLINE',
    note: 'CHƯA ĐO TRÊN THIẾT BỊ — synthetic hardware-jitter simulation (10-20 FPS, 80-200ms WiFi RTT)',
    seed: opts.seed,
    framesSimulated: opts.frames,
    metrics: {
      'capture+jpeg': summarize(stages['capture+jpeg']),
      ws_rtt: summarize(stages.ws_rtt),
      decode: summarize(stages.decode),
      mediapipe: summarize(stages.mediapipe),
      'filter+gate3': summarize(stages['filter+gate3']),
      segmenter_wait: summarize(stages.segmenter_wait),
      'dtw/signnet': summarize(stages['dtw/signnet']),
      decision_gate: summarize(stages.decision_gate),
      render: summarize(stages.render),
      e2e_frame_ms: summarize(e2eFrame),
      fps: effectiveFps,
      tft_spi_ms: summarize(stages.tft_spi_ms)
    },
    segmenterJitterExperiment: {
      current_60hz_duplicate_canvas_bug: segCurrentBug,
      deduplicated_esp32_frames: segDedup
    }
  };
}

function formatTable(report) {
  const lines = [];
  lines.push(`=== SignCam VSL v4 Latency Benchmark (${report.status}) ===`);
  if (report.url) lines.push(`Target: ${report.url}`);
  if (report.reason) lines.push(`Detail: ${report.reason}`);
  if (report.note) lines.push(`Note:   ${report.note}`);

  if (report.metrics) {
    lines.push('');
    lines.push('Stage              |   p50 (ms) |   p95 (ms) |  mean (ms) |   max (ms)');
    lines.push('-------------------+------------+------------+------------+-----------');
    const order = [
      'capture+jpeg', 'ws_rtt', 'decode', 'mediapipe', 'filter+gate3',
      'segmenter_wait', 'dtw/signnet', 'decision_gate', 'render', 'e2e_frame_ms', 'tft_spi_ms'
    ];
    for (const key of order) {
      const m = report.metrics[key];
      if (!m) continue;
      if (typeof m.p50 === 'number') {
        lines.push(
          `${key.padEnd(18)} | ${String(m.p50).padStart(10)} | ${String(m.p95).padStart(10)} | ${String(m.mean).padStart(10)} | ${String(m.max).padStart(9)}`
        );
      } else if (m.note) {
        lines.push(`${key.padEnd(18)} | ${m.note}`);
      }
    }
    lines.push(`Effective FPS      : ${report.metrics.fps} FPS`);
    if (report.metrics.jpeg_dimensions) {
      lines.push(`JPEG Dimensions    : ${report.metrics.jpeg_dimensions.width}x${report.metrics.jpeg_dimensions.height}`);
    }
  }

  if (report.segmenterJitterExperiment) {
    const a = report.segmenterJitterExperiment.current_60hz_duplicate_canvas_bug;
    const b = report.segmenterJitterExperiment.deduplicated_esp32_frames;
    lines.push('');
    lines.push('--- REAL MotionSegmenter Hardware-Jitter Experiment (12 x 850ms gestures @ 10-16 FPS) ---');
    lines.push(`Current 60Hz dup-canvas (E8 bug): emitted=${a.emitted}/${a.trials}, droppedShort=${a.droppedShort}, prematureCuts=${a.prematureCuts}`);
    lines.push(`Deduplicated ESP32 frames       : emitted=${b.emitted}/${b.trials}, droppedShort=${b.droppedShort}, prematureCuts=${b.prematureCuts}, stopTail p50=${b.postGestureWaitMs.p50}ms p95=${b.postGestureWaitMs.p95}ms`);
  }

  return lines.join('\n');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const result = opts.sim ? runSimulation(opts) : await runLiveProbe(opts);

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(formatTable(result));
  }

  if (!opts.sim && opts.strictLive && !result.reachable) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('[live_latency] Fatal error:', err);
  process.exit(1);
});
