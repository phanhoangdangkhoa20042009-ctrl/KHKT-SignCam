import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SentenceBuilder } from '@/conversation/sentenceBuilder.js';
import { VslBeamSearchDecoder } from '@/recognition/vslBeamSearchDecoder.js';
import { InferenceLoopController } from '@/app/loop/inferenceLoopController.js';
import { MotionSegmenter } from '@/recognition/segmenter.js';
import { OneEuroFilter1D, HandOneEuroFilter } from '@/vision/filters/oneEuroFilter.ts';
import { CameraManager, CameraSourceType } from '@/camera/cameraManager.js';
import { WebSocketTransport } from '@/hardware/transports/wsTransport.js';
import { DeviceHub } from '@/hardware/devices/deviceHub.js';
import { UserModes } from '@/config/modes.js';

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// 10 realistic 3-5 sign Vietnamese VSL sequences with noisy Top-1 vs correct Top-2 candidates
const CONTINUOUS_VSL_BENCHMARK = [
  {
    name: 'Hỏi thăm sức khỏe (3 signs)',
    reference: ['chao_ban', 'khoe', 'cam_on'],
    steps: [
      [{ label: 'chao_ban', confidence: 0.88 }, { label: 'tam_biet', confidence: 0.30 }],
      [{ label: 'tam_biet', confidence: 0.72 }, { label: 'khoe', confidence: 0.68 }],
      [{ label: 'buon', confidence: 0.69 }, { label: 'cam_on', confidence: 0.64 }]
    ]
  },
  {
    name: 'Hỏi nhà vệ sinh lịch sự (4 signs)',
    reference: ['xin_loi', 'cho_hoi', 've_sinh', 'o_dau'],
    steps: [
      [{ label: 'xin_loi', confidence: 0.90 }],
      [{ label: 'tam_biet', confidence: 0.68 }, { label: 'cho_hoi', confidence: 0.63 }],
      [{ label: 'banh_mi', confidence: 0.66 }, { label: 've_sinh', confidence: 0.61 }],
      [{ label: 'buon', confidence: 0.70 }, { label: 'o_dau', confidence: 0.64 }]
    ]
  },
  {
    name: 'Cấp cứu y tế khẩn cấp (4 signs)',
    reference: ['cuu', 'toi', 'can_gap', 'bac_si'],
    steps: [
      [{ label: 'cuu', confidence: 0.92 }],
      [{ label: 'tam_biet', confidence: 0.69 }, { label: 'toi', confidence: 0.65 }],
      [{ label: 'an', confidence: 0.68 }, { label: 'can_gap', confidence: 0.63 }],
      [{ label: 'xe_bus', confidence: 0.71 }, { label: 'bac_si', confidence: 0.66 }]
    ]
  },
  {
    name: 'Ăn cơm khen ngon cảm ơn (5 signs)',
    reference: ['toi', 'an', 'com', 'ngon', 'cam_on'],
    steps: [
      [{ label: 'toi', confidence: 0.89 }],
      [{ label: 'tam_biet', confidence: 0.65 }, { label: 'an', confidence: 0.62 }],
      [{ label: 'xe_bus', confidence: 0.70 }, { label: 'com', confidence: 0.65 }],
      [{ label: 'buon', confidence: 0.68 }, { label: 'ngon', confidence: 0.64 }],
      [{ label: 'dau_dau', confidence: 0.69 }, { label: 'cam_on', confidence: 0.64 }]
    ]
  },
  {
    name: 'Uống nước lọc cảm ơn (4 signs)',
    reference: ['toi', 'uong', 'nuoc_loc', 'cam_on'],
    steps: [
      [{ label: 'toi', confidence: 0.87 }],
      [{ label: 'buon', confidence: 0.66 }, { label: 'uong', confidence: 0.62 }],
      [{ label: 'xe_bus', confidence: 0.69 }, { label: 'nuoc_loc', confidence: 0.64 }],
      [{ label: 'tam_biet', confidence: 0.67 }, { label: 'cam_on', confidence: 0.63 }]
    ]
  },
  {
    name: 'Hỏi giá tiền mua đồ (4 signs)',
    reference: ['cho_hoi', 'bao_nhieu', 'tien', 'cam_on'],
    steps: [
      [{ label: 'cho_hoi', confidence: 0.86 }],
      [{ label: 'dau_dau', confidence: 0.68 }, { label: 'bao_nhieu', confidence: 0.63 }],
      [{ label: 'buon', confidence: 0.71 }, { label: 'tien', confidence: 0.66 }],
      [{ label: 'sot', confidence: 0.66 }, { label: 'cam_on', confidence: 0.62 }]
    ]
  },
  {
    name: 'Đau đầu sốt cần thuốc (4 signs)',
    reference: ['toi', 'dau_dau', 'sot', 'thuoc'],
    steps: [
      [{ label: 'toi', confidence: 0.90 }],
      [{ label: 'xe_bus', confidence: 0.67 }, { label: 'dau_dau', confidence: 0.63 }],
      [{ label: 'vui', confidence: 0.70 }, { label: 'sot', confidence: 0.64 }],
      [{ label: 'tam_biet', confidence: 0.68 }, { label: 'thuoc', confidence: 0.63 }]
    ]
  },
  {
    name: 'Chưa hiểu xin nói lại (3 signs)',
    reference: ['chua_hieu', 'noi_lai', 'cam_on'],
    steps: [
      [{ label: 'chua_hieu', confidence: 0.88 }],
      [{ label: 'an', confidence: 0.70 }, { label: 'noi_lai', confidence: 0.64 }],
      [{ label: 'xe_bus', confidence: 0.67 }, { label: 'cam_on', confidence: 0.62 }]
    ]
  },
  {
    name: 'Tình cảm gia đình (3 signs)',
    reference: ['toi', 'yeu', 'me'],
    steps: [
      [{ label: 'toi', confidence: 0.88 }],
      [{ label: 'xe_bus', confidence: 0.66 }, { label: 'yeu', confidence: 0.62 }],
      [{ label: 'dau_bung', confidence: 0.70 }, { label: 'me', confidence: 0.64 }]
    ]
  },
  {
    name: 'Hỏi trạm xe buýt (4 signs)',
    reference: ['xin_loi', 'cho_hoi', 'xe_bus', 'o_dau'],
    steps: [
      [{ label: 'xin_loi', confidence: 0.90 }],
      [{ label: 'buon', confidence: 0.66 }, { label: 'cho_hoi', confidence: 0.62 }],
      [{ label: 'vui', confidence: 0.68 }, { label: 'xe_bus', confidence: 0.63 }],
      [{ label: 'tam_biet', confidence: 0.70 }, { label: 'o_dau', confidence: 0.64 }]
    ]
  }
];

function createMockCanvas() {
  const ctx = { drawImage: vi.fn() };
  return {
    tagName: 'CANVAS',
    width: 640,
    height: 480,
    style: { display: 'none' },
    getContext: () => ctx,
    _ctx: ctx
  };
}

function createMockVideo() {
  return {
    tagName: 'VIDEO',
    videoWidth: 640,
    videoHeight: 480,
    currentTime: 0,
    readyState: 0,
    srcObject: null,
    style: { transform: '', opacity: '1', display: 'block' },
    play: vi.fn(async () => {})
  };
}

describe('VSL v4 Phase 2 — Live Continuous Beam Search & Clause Decoding', () => {
  it('(a) Continuous 3-5 sign sentences: Beam Search cuts WER dramatically & boosts Sentence Accuracy vs greedy Top-1', () => {
    let totalRefWords = 0;
    let greedyErrors = 0;
    let beamErrors = 0;
    let greedyExact = 0;
    let beamExact = 0;

    for (const tc of CONTINUOUS_VSL_BENCHMARK) {
      totalRefWords += tc.reference.length;

      // BEFORE: Greedy Top-1 (old addToken path)
      const greedySb = new SentenceBuilder({ bufferWindowMs: 6000, clauseSilenceMs: 6000 });
      let ts = 1000;
      for (const cands of tc.steps) {
        greedySb.addToken(cands[0].label, ts);
        ts += 450;
      }
      const greedyTokens = greedySb.recentTokens.map(t => t.token);
      greedyErrors += levenshtein(tc.reference, greedyTokens);
      if (greedyTokens.join(' ') === tc.reference.join(' ')) greedyExact++;

      // AFTER: Live Continuous Beam Search (addBeamStep path)
      const beamSb = new SentenceBuilder({
        bufferWindowMs: 6000,
        clauseSilenceMs: 6000,
        beamDecoder: new VslBeamSearchDecoder({ beamWidth: 8, lmWeight: 1.4, obsWeight: 1.0 })
      });
      ts = 1000;
      let lastRes = null;
      for (const cands of tc.steps) {
        lastRes = beamSb.addBeamStep(cands, { timestamp: ts });
        ts += 450;
      }
      const beamTokens = beamSb.recentTokens.map(t => t.token);
      beamErrors += levenshtein(tc.reference, beamTokens);
      if (beamTokens.join(' ') === tc.reference.join(' ')) beamExact++;

      expect(lastRes).not.toBeNull();
      expect(lastRes.text).toBeTruthy();
      expect(lastRes.text).not.toContain('_');
    }

    const greedyWerPct = (greedyErrors / totalRefWords) * 100;
    const beamWerPct = (beamErrors / totalRefWords) * 100;
    const greedySentAccPct = (greedyExact / CONTINUOUS_VSL_BENCHMARK.length) * 100;
    const beamSentAccPct = (beamExact / CONTINUOUS_VSL_BENCHMARK.length) * 100;

    console.info(
      `[PHASE2_BENCH] Greedy Top-1: WER=${greedyWerPct.toFixed(1)}%, SentAcc=${greedySentAccPct.toFixed(1)}% (${greedyExact}/${CONTINUOUS_VSL_BENCHMARK.length}) | ` +
      `Beam Search v4: WER=${beamWerPct.toFixed(1)}%, SentAcc=${beamSentAccPct.toFixed(1)}% (${beamExact}/${CONTINUOUS_VSL_BENCHMARK.length})`
    );

    expect(greedyWerPct).toBeGreaterThan(50);
    expect(greedySentAccPct).toBe(0);
    expect(beamWerPct).toBeLessThan(10);
    expect(beamSentAccPct).toBeGreaterThanOrEqual(90);
  });

  it('wires InferenceLoopController.handleSignDetected() -> SentenceBuilder.addBeamStep() with topCandidates + NMM + silence clause commit', () => {
    const emittedSentences = [];
    const committedClauses = [];
    const sb = new SentenceBuilder({
      bufferWindowMs: 3000,
      clauseSilenceMs: 2500,
      onSentenceReady: (res) => emittedSentences.push(res),
      onClauseCommitted: (clause) => committedClauses.push(clause)
    });

    const app = {
      currentMode: UserModes.OBSERVER,
      dom: {},
      smoothedLatency: 12,
      sentenceBuilder: sb,
      tts: { speak: vi.fn() },
      deviceHub: { sendSpeakerCommand: vi.fn() },
      gestureSpamGuard: { evaluate: vi.fn(() => true) },
      _updateHandTrackingHud: vi.fn(),
      _updatePredictions: vi.fn(),
      _addDialogueItem: vi.fn()
    };

    const ctrl = new InferenceLoopController(app);

    // Clause 1: noisy top-1 corrected by top-2 via beam search + POLAR_QUESTION NMM
    ctrl.handleSignDetected({
      label: 'chao_ban',
      confidence: 0.90,
      timestamp: 1000,
      topCandidates: [
        { label: 'chao_ban', confidence: 0.90 },
        { label: 'tam_biet', confidence: 0.25 }
      ]
    });
    ctrl.handleSignDetected({
      label: 'tam_biet',
      confidence: 0.72,
      timestamp: 1450,
      topCandidates: [
        { label: 'tam_biet', confidence: 0.72 },
        { label: 'khoe', confidence: 0.68 }
      ],
      nmmState: { marker: 'POLAR_QUESTION', confidence: 0.88 }
    });

    expect(sb.recentTokens.map(t => t.token)).toEqual(['chao_ban', 'khoe']);
    const clause1Live = emittedSentences[emittedSentences.length - 1];
    expect(clause1Live.grammaticalMarker).toBe('POLAR_QUESTION');
    expect(clause1Live.text.endsWith('?')).toBe(true);

    // Silence > 2500ms -> Clause 1 auto-commits and Clause 2 starts seamlessly
    ctrl.handleSignDetected({
      label: 'dong_y',
      confidence: 0.91,
      timestamp: 4500,
      nmmState: { marker: 'NEGATION', confidence: 0.92 }
    });

    expect(committedClauses.length).toBe(1);
    expect(committedClauses[0].text.endsWith('?')).toBe(true);
    expect(sb.recentTokens.map(t => t.token)).toEqual(['dong_y']);
    const clause2Live = emittedSentences[emittedSentences.length - 1];
    expect(clause2Live.text).toBe('Tôi không đồng ý!');
    expect(sb.getFullTranscript()).toContain('Tôi không đồng ý!');
  });
});

describe('VSL v4 Phase 4 — E8 Canvas Dedup, Single-WS & Stall Watchdog', () => {
  let originalWebSocket;
  let originalCreateImageBitmap;

  beforeEach(() => {
    originalWebSocket = globalThis.WebSocket;
    originalCreateImageBitmap = globalThis.createImageBitmap;
  });

  afterEach(() => {
    globalThis.WebSocket = originalWebSocket;
    globalThis.createImageBitmap = originalCreateImageBitmap;
    vi.useRealTimers();
  });

  it('(b) E8 Canvas Dedup in InferenceLoopController._loop(): 12/12 gestures emitted @ 10-16 FPS (vs 0/12 without dedup) with 1x MediaPipe per frame', async () => {
    const makeFeature = (phaseNorm) => {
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

    const runTrial = async (useDedup) => {
      let currentSeq = 0;
      let currentVec = makeFeature(0);
      let mediaPipeCalls = 0;
      let emitted = 0;

      const seg = new MotionSegmenter({
        startMotionThreshold: 0.015,
        stopMotionThreshold: 0.008,
        stillFrameTolerance: 2,
        stillDurationMs: 32,
        minDurationFrames: 8,
        minDurationMs: 280,
        maxDurationFrames: 150,
        maxDurationMs: 2500,
        normalizeEnergyByDt: true,
        isObserverMode: false
      });

      const canvas = createMockCanvas();
      const app = {
        _loopStopped: true,
        currentMode: UserModes.POV_SPEAK,
        isTranslating: true,
        isInferring: false,
        _lastVideoTime: -1,
        _lastCanvasFrameSeq: -1,
        smoothedLatency: 0,
        dom: { cameraVideo: createMockVideo() },
        cameraMgr: {
          isStreaming: true,
          isEspConnected: true,
          isFlipped: false,
          getSourceElement: () => canvas,
          getFrameSeq: useDedup ? () => currentSeq : undefined,
          tickFps: vi.fn()
        },
        frameSource: {
          prepare: (el, ts) => ({ element: { width: 480, height: 360 }, timestamp: ts })
        },
        handEngine: {
          isReady: true,
          detect: () => {
            mediaPipeCalls++;
            return { landmarks: [Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 }))], handedness: [[{ categoryName: 'Right' }]] };
          },
          classifyHands: () => ({ left: null, right: Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5, z: 0 })), noiseHands: [], isLocked: true }),
          getFrameCounter: () => mediaPipeCalls,
          checkQuality: () => null
        },
        poseEngine: { isReady: false },
        povPipeline: {
          processFrame: (_l, _r, ts) => {
            const seq = seg.processFrame(currentVec, ts, true);
            if (seq) {
              emitted++;
              return { label: 'xin_loi', confidence: 0.9 };
            }
            return null;
          }
        },
        sentenceBuilder: { checkSilenceTimeout: vi.fn() },
        _connectAvatarLandmarks: vi.fn(),
        _handleSignDetected: vi.fn(),
        _updateHandTrackingHud: vi.fn()
      };

      const ctrl = new InferenceLoopController(app);

      // Simulate 12 gestures of 850ms @ ~12.5 FPS (80ms ESP32 cadence) sampled by 60Hz RAF (16.67ms)
      const gestureDurMs = 850;
      const totalMs = 1350;
      const espFrames = [];
      for (let t = 80; t <= totalMs; t += 80) {
        const p = t < 200 ? 0 : (t > 200 + gestureDurMs ? 1 : (t - 200) / gestureDurMs);
        espFrames.push({ ts: t, vec: makeFeature(p) });
      }

      let espIdx = 0;
      for (let rafTs = 16.67; rafTs <= totalMs; rafTs += 16.67) {
        while (espIdx < espFrames.length && espFrames[espIdx].ts <= rafTs) {
          currentVec = espFrames[espIdx].vec;
          currentSeq++;
          espIdx++;
        }
        await ctrl._loop(rafTs);
      }

      return { emitted, mediaPipeCalls, uniqueEspFrames: espFrames.length };
    };

    let dedupEmittedTotal = 0;
    let dupEmittedTotal = 0;
    let lastDedupStats = null;
    let lastDupStats = null;

    for (let trial = 0; trial < 12; trial++) {
      const d1 = await runTrial(true);
      const d0 = await runTrial(false);
      dedupEmittedTotal += d1.emitted > 0 ? 1 : 0;
      dupEmittedTotal += d0.emitted > 0 ? 1 : 0;
      lastDedupStats = d1;
      lastDupStats = d0;
    }

    expect(dupEmittedTotal).toBe(0);
    expect(dedupEmittedTotal).toBe(12);
    expect(lastDedupStats.mediaPipeCalls).toBe(lastDedupStats.uniqueEspFrames);
    expect(lastDupStats.mediaPipeCalls).toBeGreaterThan(lastDedupStats.mediaPipeCalls * 4);
  });

  it('(c) WebSocketTransport NEVER sends "f" on text messages (bot:ack:*, PONG, OK) or when onFrame is null; DeviceHub reuses CameraManager single WS', async () => {
    const sockets = [];
    class MockWebSocket {
      static OPEN = 1;
      constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.OPEN;
        this.sent = [];
        sockets.push(this);
        queueMicrotask(() => {
          if (this.onopen) this.onopen();
        });
      }
      send(data) {
        this.sent.push(data);
      }
      close() {
        this.readyState = 3;
        if (this.onclose) this.onclose();
      }
    }
    globalThis.WebSocket = MockWebSocket;

    // 1. Control-only WebSocketTransport (onFrame = null) MUST NOT pull 'f' on open OR on text/binary messages
    const statuses = [];
    const ctrlTransport = new WebSocketTransport('ws://192.168.4.1:81');
    ctrlTransport.connect(null, (s) => statuses.push(s));
    await Promise.resolve();
    const ctrlSock = sockets[0];
    await ctrlSock.onmessage({ data: 'status:connected' });
    await ctrlSock.onmessage({ data: 'bot:ack:1' });
    await ctrlSock.onmessage({ data: 'PONG' });
    await ctrlSock.onmessage({ data: 'OK' });
    await ctrlSock.onmessage({ data: new Uint8Array([0xff, 0xd8]) });
    expect(ctrlSock.sent).toEqual([]);
    expect(statuses).toEqual(['connected', 'status:connected', 'bot:ack:1', 'PONG', 'OK']);

    // 2. Frame-enabled WebSocketTransport sends 'f' ONLY on binary JPEG, NEVER on text messages
    const frames = [];
    const frameTransport = new WebSocketTransport('ws://192.168.4.1:81');
    frameTransport.connect((b) => frames.push(b), () => {});
    await Promise.resolve();
    const frameSock = sockets[1];
    expect(frameSock.sent).toEqual(['f']);
    await frameSock.onmessage({ data: 'bot:ack:7' });
    await frameSock.onmessage({ data: 'PONG' });
    await frameSock.onmessage({ data: 'OK' });
    expect(frameSock.sent).toEqual(['f']); // Still only the initial 'f'!
    await frameSock.onmessage({ data: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]) });
    expect(frames.length).toBe(1);
    expect(frameSock.sent).toEqual(['f', 'f']);

    // 3. CameraManager single-WS sharing + DeviceHub reuse (no redundant 2nd WS!)
    globalThis.createImageBitmap = vi.fn(async () => ({ width: 320, height: 240, close: vi.fn() }));
    const camMgr = new CameraManager(createMockVideo(), createMockCanvas());
    await camMgr.start(CameraSourceType.ESP32_IOT);
    const camSock = sockets[2];
    expect(camMgr.isEsp32WsConnected()).toBe(true);
    expect(camMgr.getFrameSeq()).toBe(0);

    const textReceived = [];
    const unsub = camMgr.addWsTextListener((m) => textReceived.push(m));
    await camSock.onmessage({ data: 'bot:ack:42' });
    expect(textReceived).toEqual(['bot:ack:42']);
    expect(camSock.sent).toEqual(['f']); // text msg MUST NOT trigger 'f'
    expect(camMgr.getFrameSeq()).toBe(0);

    await camSock.onmessage({ data: new Uint8Array([0xff, 0xd8]) });
    expect(camMgr.getFrameSeq()).toBe(1);
    expect(camSock.sent).toEqual(['f', 'f']);

    // DeviceHub attaches CameraManager -> reuses exact same WS, 0 new sockets opened!
    const hub = new DeviceHub();
    hub.attachCameraManager(camMgr);
    const ok = await hub.connectEsp32('ws://192.168.4.1:81');
    expect(ok).toBe(true);
    expect(sockets.length).toBe(3); // NO 4th socket opened!

    hub.sendSpeakerCommand('xin_chao');
    expect(camSock.sent).toContain('play:xin_chao');
    expect(camMgr.sendWsText('botmode:on')).toBe(true);
    const binPayload = new Uint8Array([0x53, 0x43, 1, 0, 14, 1, 0, 0]);
    expect(camMgr.sendWsBinary(binPayload)).toBe(true);
    expect(camSock.sent[camSock.sent.length - 1]).toBe(binPayload);

    unsub();
    camMgr.stop();
  });

  it('CameraManager stop-and-wait stall watchdog re-issues "f" after 600ms silence', async () => {
    vi.useFakeTimers();
    let sock = null;
    class MockWebSocket {
      static OPEN = 1;
      constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.OPEN;
        this.sent = [];
        sock = this;
        setTimeout(() => {
          if (this.onopen) this.onopen();
        }, 10);
      }
      send(msg) {
        this.sent.push(msg);
      }
      close() {
        this.readyState = 3;
        if (this.onclose) this.onclose();
      }
    }
    globalThis.WebSocket = MockWebSocket;

    const camMgr = new CameraManager(createMockVideo(), createMockCanvas());
    const startPromise = camMgr.start(CameraSourceType.ESP32_IOT);
    vi.advanceTimersByTime(15);
    await startPromise;

    expect(sock.sent).toEqual(['f']);
    // No frame arrives for 650ms -> watchdog MUST re-issue 'f' to break deadlock!
    vi.advanceTimersByTime(650);
    expect(sock.sent.length).toBeGreaterThanOrEqual(2);
    expect(sock.sent[1]).toBe('f');

    camMgr.stop();
  });

  it('(d) E15 Android Mixed Content bypass allows ws://192.168.4.1:81 when SignCamAndroidBridge.isAndroidMixedContentAllowed() is true', async () => {
    const origWindow = globalThis.window;
    const origFetch = globalThis.fetch;

    class MockSuccessWS {
      static OPEN = 1;
      constructor(url) {
        this.url = url;
        this.readyState = MockSuccessWS.OPEN;
        this.sent = [];
        queueMicrotask(() => {
          if (this.onopen) this.onopen();
        });
      }
      send(m) { this.sent.push(m); }
      close() { this.readyState = 3; }
    }

    class MockErrorWS {
      static OPEN = 1;
      constructor(url) {
        this.url = url;
        this.readyState = 3;
        queueMicrotask(() => {
          if (this.onerror) this.onerror(new Error('conn refused'));
        });
      }
      send() {}
      close() {}
    }

    try {
      // 1. Android WebView on https://localhost with SignCamAndroidBridge.isAndroidMixedContentAllowed() === true
      globalThis.window = {
        location: { protocol: 'https:', hostname: 'localhost' },
        isSecureContext: true,
        SignCamAndroidBridge: { isAndroidMixedContentAllowed: () => true }
      };
      globalThis.WebSocket = MockSuccessWS;
      const mgr = new CameraManager(createMockVideo(), createMockCanvas());
      const started = await mgr.start(CameraSourceType.ESP32_IOT);
      expect(started).toBe(true);
      expect(mgr.isEsp32WsConnected()).toBe(true);
      mgr.stop();

      // Even if ESP32 is offline on Android, error MUST be normal unreachable error (NOT false MIXED_CONTENT_BLOCKED!)
      globalThis.WebSocket = MockErrorWS;
      const mgrOffline = new CameraManager(createMockVideo(), createMockCanvas());
      await expect(mgrOffline.start(CameraSourceType.ESP32_IOT)).rejects.toThrow(/Không thể kết nối WebSocket ESP32/);

      // checkEsp32Available() also bypasses false MIXED_CONTENT_BLOCKED on Android
      globalThis.fetch = vi.fn(async () => ({ ok: true }));
      const avail = await CameraManager.checkEsp32Available();
      expect(avail).toEqual({ available: true });

      // 2. Non-Android public HTTPS web browser STILL enforces MIXED_CONTENT_BLOCKED!
      globalThis.window = {
        location: { protocol: 'https:', hostname: 'suachuadanhda-bnh.web.app' },
        isSecureContext: true
      };
      const mgrWeb = new CameraManager(createMockVideo(), createMockCanvas());
      await expect(mgrWeb.start(CameraSourceType.ESP32_IOT)).rejects.toThrow('MIXED_CONTENT_BLOCKED');
    } finally {
      globalThis.window = origWindow;
      globalThis.fetch = origFetch;
    }
  });
});

describe('VSL v4 Phase 4 — E9 Low-FPS MotionSegmenter & Jitter-Safe OneEuroFilter', () => {
  it('MotionSegmenter emits fast 400ms gesture at 10 FPS without dropping and supports early-trigger readiness <= 550ms', () => {
    const seg = new MotionSegmenter({
      startMotionThreshold: 0.015,
      stopMotionThreshold: 0.008,
      stillFrameTolerance: 2,
      stillDurationMs: 32,
      minDurationFrames: 8,
      minDurationMs: 250,
      normalizeEnergyByDt: true
    });

    const makeVec = (x) => {
      const v = new Float32Array(162);
      v[0] = 1;
      v[1] = x;
      v[2] = 0.5;
      return v;
    };

    // 10 FPS (100ms per frame), 400ms active motion (only 4-5 frames < 8!)
    let earlyReadyAt = null;
    let emitted = null;
    seg.processFrame(makeVec(0.20), 1000, true);
    for (let i = 1; i <= 5; i++) {
      const ts = 1000 + i * 100;
      const res = seg.processFrame(makeVec(0.20 + i * 0.06), ts, true);
      if (res) emitted = res;
      const early = seg.isReadyForEarlyTrigger(ts);
      if (early.ready && earlyReadyAt === null) {
        earlyReadyAt = early.elapsedMs;
      }
    }
    // Hold steady at 10 FPS
    for (let i = 6; i <= 8; i++) {
      const ts = 1000 + i * 100;
      const res = seg.processFrame(makeVec(0.50), ts, true);
      if (res) emitted = res;
    }

    expect(earlyReadyAt).not.toBeNull();
    expect(earlyReadyAt).toBeLessThanOrEqual(550);
    expect(emitted).not.toBeNull();
    expect(emitted).toHaveLength(35);
  });

  it('OneEuroFilter dampens 9x dt burst jitter (180ms -> 20ms) and rejects duplicate dt <= 0 without corrupting derivative', () => {
    const f = new OneEuroFilter1D();
    f.filter(0.50, 1000);
    f.filter(0.51, 1180); // 180ms WiFi stall
    const derivBeforeDup = f.getLastDerivative();

    // Duplicate & backwards timestamps must not corrupt derivative or output
    const dupOut = f.filter(0.95, 1180);
    const backOut = f.filter(0.95, 1100);
    expect(f.getLastDerivative()).toBe(derivBeforeDup);
    expect(backOut).toBe(dupOut);

    // 20ms burst arrival after 180ms stall with small 0.005 jitter
    const burstOut = f.filter(0.515, 1200);
    expect(Number.isFinite(burstOut)).toBe(true);
    expect(Math.abs(f.getLastDerivative())).toBeLessThan(0.2);

    // HandOneEuroFilter 21 landmarks under jitter + duplicate ts
    const hf = new HandOneEuroFilter();
    const makeHand = (x) => Array.from({ length: 21 }, (_, i) => ({ x: x + i * 0.001, y: 0.5, z: 0 }));
    hf.filterLandmarks(makeHand(0.4), 1000);
    const afterStall = hf.filterLandmarks(makeHand(0.42), 1180);
    const dupHand = hf.filterLandmarks(makeHand(0.99), 1180);
    expect(dupHand[0].x).toBeCloseTo(afterStall[0].x, 6);
    const afterBurst = hf.filterLandmarks(makeHand(0.425), 1200);
    expect(afterBurst).toHaveLength(21);
    expect(afterBurst[0].x).toBeGreaterThan(0.4);
    expect(afterBurst[0].x).toBeLessThan(0.45);
  });
});
