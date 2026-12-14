import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  MultiFactorSpeechScorer,
  DEFAULT_ALPHA,
  DEFAULT_HOLD_DURATION_MS,
  DEFAULT_PITCH_TOLERANCE_HZ,
  WEIGHTS_WITH_CAMERA,
  WEIGHTS_AUDIO_ONLY
} from '@/speechTutor/scoring/index.js';
import {
  SpeechPracticeEngine,
  ESP32_PROBE_TIMEOUT_MS,
  ESP32_NEGATIVE_CACHE_MS,
  PROGRESS_THROTTLE_MS
} from '@/speechTutor/speechPracticeEngine.js';

describe('MultiFactorSpeechScorer', () => {
  it('su dung trong so chuan 40/30/30 khi co camera (hasMouthData = true)', () => {
    expect(WEIGHTS_WITH_CAMERA).toEqual({ mouth: 0.4, breath: 0.3, pitch: 0.3 });

    const scorer = new MultiFactorSpeechScorer();
    // mouth = 50, volume = 50 (breath = 100), pitch = 180 vs target 180 (pitch = 100)
    // rawTotal = 50*0.40 + 100*0.30 + 100*0.30 = 20 + 30 + 30 = 80
    const res = scorer.evaluateFrame({
      mouthScore: 50,
      hasMouthData: true,
      volume: 50,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 1000
    });

    expect(res.mouth).toBe(50);
    expect(res.breath).toBe(100);
    expect(res.pitch).toBe(100);
    expect(res.rawTotal).toBe(80);
    expect(res.total).toBe(80);
  });

  it('phan bo lai trong so 55% breath + 45% pitch khi khong co camera thay vi cham 0 diem khau hinh', () => {
    expect(WEIGHTS_AUDIO_ONLY).toEqual({ mouth: 0, breath: 0.55, pitch: 0.45 });

    const scorer = new MultiFactorSpeechScorer();
    // Khong bat camera (hasMouthData = false), du mouthScore = 0 cung khong bi phat 0 diem
    // breath = 100, pitch = 100 -> rawTotal = 100*0.55 + 100*0.45 = 100
    const res = scorer.evaluateFrame({
      mouthScore: 0,
      hasMouthData: false,
      volume: 50,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 1000
    });

    expect(res.mouth).toBeNull();
    expect(res.breath).toBe(100);
    expect(res.pitch).toBe(100);
    expect(res.rawTotal).toBe(100);
    expect(res.total).toBe(100);

    // Truong hop breath = 100, pitch lech dung 65Hz (trong dai dung sai nhan van -> pitch = 78)
    // rawTotal = round(100*0.55 + 78*0.45) = round(55 + 35.1) = 90
    const scorer2 = new MultiFactorSpeechScorer();
    const res2 = scorer2.evaluateFrame({
      mouthScore: null,
      hasMouthData: false,
      volume: 50,
      pitchHz: 245,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 1000
    });
    expect(res2.pitch).toBe(78);
    expect(res2.rawTotal).toBe(90);
  });

  it('cho dai dung sai cao do nhan van +-65 Hz va tru diem nhe khi qua nho hoac qua gat', () => {
    expect(DEFAULT_PITCH_TOLERANCE_HZ).toBe(65);
    const scorer = new MultiFactorSpeechScorer();

    // Trong dai +-65Hz
    const inRange = scorer.evaluateFrame({
      hasMouthData: false,
      volume: 55,
      pitchHz: 180 + 60,
      targetPitchHz: 180,
      now: 100
    });
    expect(inRange.pitch).toBeGreaterThanOrEqual(78);
    expect(inRange.breath).toBe(100);

    // Am luong qua nho (mat tieng)
    scorer.reset();
    const tooQuiet = scorer.evaluateFrame({
      hasMouthData: false,
      volume: 4,
      pitchHz: 0,
      targetPitchHz: 180,
      now: 200
    });
    expect(tooQuiet.breath).toBe(0);
    expect(tooQuiet.pitch).toBe(0);

    // Am luong qua gat / vo tieng (volume = 100) thap hon muc chuan (volume = 55)
    scorer.reset();
    const clipping = scorer.evaluateFrame({
      hasMouthData: false,
      volume: 100,
      pitchHz: 180,
      targetPitchHz: 180,
      now: 300
    });
    expect(clipping.breath).toBeLessThan(85);
    expect(clipping.breath).toBeGreaterThanOrEqual(50);
  });

  it('lam min EMA (alpha = 0.28) chong kim diem so nhay loan xa tung frame', () => {
    expect(DEFAULT_ALPHA).toBe(0.28);
    const scorer = new MultiFactorSpeechScorer();

    // Frame 1: nen im lang (0 diem)
    const f1 = scorer.evaluateFrame({
      mouthScore: 0,
      hasMouthData: true,
      volume: 0,
      pitchHz: 0,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 0
    });
    expect(f1.total).toBe(0);

    // Frame 2: dot ngot nhay len rawTotal = 100 -> EMA chi tang 0.28 * 100 = 28
    const f2 = scorer.evaluateFrame({
      mouthScore: 100,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 50
    });
    expect(f2.rawTotal).toBe(100);
    expect(f2.total).toBe(28);
    expect(f2.isPassSustained).toBe(false);

    // Frame 3: tiep tuc 100 -> EMA = 0.28*100 + 0.72*28 = 48.16 -> 48
    const f3 = scorer.evaluateFrame({
      mouthScore: 100,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 100
    });
    expect(f3.total).toBe(48);
  });

  it('Hold-to-Pass chan spike 1 frame / tieng ho 50ms va chi pass khi giu >= 450ms', () => {
    expect(DEFAULT_HOLD_DURATION_MS).toBe(450);
    const scorer = new MultiFactorSpeechScorer();

    // Spike 1 frame tu trang thai sach (rawTotal = 100) -> chua du 450ms nen KHONG pass
    const spike1 = scorer.evaluateFrame({
      mouthScore: 100,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 1000
    });
    expect(spike1.total).toBe(100);
    expect(spike1.holdProgress).toBe(0);
    expect(spike1.isPassSustained).toBe(false);

    // 50ms sau tieng ho tat -> total tut xuong 72 < 80 -> reset hold
    const afterCough = scorer.evaluateFrame({
      mouthScore: 0,
      hasMouthData: true,
      volume: 0,
      pitchHz: 0,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 1050
    });
    expect(afterCough.total).toBeLessThan(80);
    expect(afterCough.holdProgress).toBe(0);
    expect(afterCough.isPassSustained).toBe(false);

    // Giu lien tuc diem >= 80 trong >= 450ms
    scorer.reset();
    const startHold = scorer.evaluateFrame({
      mouthScore: 95,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 2000
    });
    expect(startHold.holdProgress).toBe(0);
    expect(startHold.isPassSustained).toBe(false);

    const midHold = scorer.evaluateFrame({
      mouthScore: 95,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 2225
    });
    expect(midHold.holdProgress).toBeCloseTo(0.5, 2);
    expect(midHold.isPassSustained).toBe(false);

    const justBeforePass = scorer.evaluateFrame({
      mouthScore: 95,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 2440
    });
    expect(justBeforePass.isPassSustained).toBe(false);
    expect(justBeforePass.holdProgress).toBeLessThan(1);

    const sustainedPass = scorer.evaluateFrame({
      mouthScore: 95,
      hasMouthData: true,
      volume: 55,
      pitchHz: 180,
      targetPitchHz: 180,
      passThreshold: 80,
      now: 2450
    });
    expect(sustainedPass.holdProgress).toBe(1);
    expect(sustainedPass.isPassSustained).toBe(true);
  });
});

describe('SpeechPracticeEngine performance & scoring integration', () => {
  const originalFetch = globalThis.fetch;
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    SpeechPracticeEngine.resetEsp32ProbeCache();
    globalThis.requestAnimationFrame = vi.fn(() => 1);
    globalThis.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
    vi.restoreAllMocks();
  });

  it('throttle onProgress o nguong 50ms (~20Hz) va giu du payload cu + breakdown moi', () => {
    expect(PROGRESS_THROTTLE_MS).toBe(50);

    const onProgress = vi.fn();
    const engine = new SpeechPracticeEngine({ onProgress });
    engine.isListening = true;
    engine.audioCtx = { sampleRate: 44100 };

    // Tao song sine 180Hz de pitch detector bat duoc cao do chuan
    const sampleRate = 44100;
    const freq = 180;
    engine.analyser = {
      fftSize: 2048,
      getFloatTimeDomainData: vi.fn((buf) => {
        for (let i = 0; i < buf.length; i++) {
          buf[i] = 0.2 * Math.sin((2 * Math.PI * freq * i) / sampleRate);
        }
      })
    };

    const lesson = { id: 'a', title: 'Nguyen am A', targetPitchHz: 180, visemeType: 'OPEN_WIDE', phoneme: 'A' };

    // Mo phong 7 frame 60FPS (~16ms/frame): 0, 16, 32, 48, 50, 66, 100
    [0, 16, 32, 48, 50, 66, 100].forEach((t) => {
      engine._analyzeLoop(lesson, t);
    });

    // Chi duoc ban 3 lan tai 0ms, 50ms, 100ms
    expect(onProgress).toHaveBeenCalledTimes(3);
    expect(engine.analyser.getFloatTimeDomainData).toHaveBeenCalledTimes(3);

    const payload = onProgress.mock.calls[0][0];
    // Kiem tra day du truong cu (100% tuong thich nguoc)
    expect(typeof payload.score).toBe('number');
    expect(typeof payload.pitch).toBe('number');
    expect(typeof payload.volume).toBe('number');
    expect(typeof payload.feedback).toBe('string');
    expect(payload.waveformBuffer).toBeInstanceOf(Float32Array);
    expect(typeof payload.rms).toBe('number');
    expect(payload).toHaveProperty('airflow');

    // Kiem tra truong moi breakdown
    expect(payload.breakdown).toBeDefined();
    expect(payload.breakdown).toHaveProperty('mouth');
    expect(typeof payload.breakdown.breath).toBe('number');
    expect(typeof payload.breakdown.pitch).toBe('number');
    expect(typeof payload.breakdown.holdProgress).toBe('number');
  });

  it('ho tro setPassThreshold dong va chi goi onSuccess khi hold du 450ms', () => {
    const onSuccess = vi.fn();
    const engine = new SpeechPracticeEngine({ onSuccess });
    engine.setPassThreshold(68);
    expect(engine.passThreshold).toBe(68);

    const lesson = { id: 'a', title: 'Nguyen am A', targetPitchHz: 180 };
    engine.currentVolume = 50;
    engine.currentPitch = 180;
    engine.latestMouthEval = {
      mouth: { detected: true },
      eval: { score: 45, matched: false, tip: 'Mo rong mieng them' }
    };
    // rawTotal = 45*0.4 + 100*0.3 + 100*0.3 = 78 >= 68 (nhung < 82 nguong cu!)

    engine._evaluateLessonProgress(lesson, 1000);
    expect(onSuccess).not.toHaveBeenCalled();

    engine._evaluateLessonProgress(lesson, 1300);
    expect(onSuccess).not.toHaveBeenCalled();

    engine._evaluateLessonProgress(lesson, 1460);
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenCalledWith(lesson, 78);
  });

  it('giam timeout probe ESP32 xuong 250ms va cache ket qua am tinh trong 15s', async () => {
    expect(ESP32_PROBE_TIMEOUT_MS).toBe(250);
    expect(ESP32_NEGATIVE_CACHE_MS).toBe(15000);

    const fetchMock = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    globalThis.fetch = fetchMock;

    let fakeNow = 10000;
    const engine = new SpeechPracticeEngine({ nowProvider: () => fakeNow });

    // Lan 1: probe that bai -> cache am tinh 15s
    const r1 = await engine._probeEsp32Mic(fakeNow);
    expect(r1).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Lan 2 (sau 5s < 15s): dung cache, KHONG goi fetch nua
    fakeNow += 5000;
    const r2 = await engine._probeEsp32Mic(fakeNow);
    expect(r2).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Lan 3 (sau 16s > 15s): het han cache -> probe lai
    fakeNow += 11000;
    const r3 = await engine._probeEsp32Mic(fakeNow);
    expect(r3).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1]).toHaveProperty('signal');
  });

  it('xu ly an toan gia tri NaN/am/vuot bien, reset hold khi tut nguong va khong spam onSuccess', () => {
    const scorer = new MultiFactorSpeechScorer();
    const safeRes = scorer.evaluateFrame({
      mouthScore: 150,
      hasMouthData: true,
      volume: -10,
      pitchHz: Number.NaN,
      targetPitchHz: 0,
      passThreshold: 80,
      now: 100
    });
    expect(safeRes.mouth).toBe(100);
    expect(safeRes.breath).toBe(0);
    expect(safeRes.pitch).toBe(0);
    expect(safeRes.total).toBe(40);
    expect(safeRes.isPassSustained).toBe(false);

    // Khong spam onSuccess khi giu lien tuc qua 450ms trong cua so cooldown
    const onSuccess = vi.fn();
    const engine = new SpeechPracticeEngine({ onSuccess });
    const lesson = { id: 'o', title: 'Nguyen am O', targetPitchHz: 180 };
    engine.currentVolume = 55;
    engine.currentPitch = 180;
    engine.latestMouthEval = {
      mouth: { detected: true },
      eval: { score: 95, matched: true, tip: 'OK' }
    };

    engine._evaluateLessonProgress(lesson, 1000);
    engine._evaluateLessonProgress(lesson, 1450);
    engine._evaluateLessonProgress(lesson, 1500);
    engine._evaluateLessonProgress(lesson, 1550);
    expect(onSuccess).toHaveBeenCalledTimes(1);

    // stop() phai reset scorer
    engine.stop();
    const afterStop = engine._evaluateLessonProgress(lesson, 4000);
    expect(afterStop.holdProgress).toBe(0);
    expect(afterStop.isPassSustained).toBe(false);
  });
});
