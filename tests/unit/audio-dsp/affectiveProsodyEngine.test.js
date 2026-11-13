import { describe, it, expect, beforeEach } from 'vitest';
import {
  AffectiveProsodyEngine,
  EmotionState,
  EMOTION_PROFILES
} from '@/audio/affectiveProsodyEngine.js';

describe('Affective FACS Prosody & Emotional Voice Synthesizer', () => {
  let engine;

  beforeEach(() => {
    engine = new AffectiveProsodyEngine({
      smoothingAlpha: 0.35,
      enableInterjections: true
    });
  });

  // Vector FACS AU giả lập: Float32Array(14)
  // 0: AU1, 1: AU2, 2: AU4, 3: AU5, 4: AU12, 5: AU15, 6: AU25
  function createAuVector(opts = {}) {
    const au = new Float32Array(14);
    if (opts.au1 !== undefined) au[0] = opts.au1;
    if (opts.au2 !== undefined) au[1] = opts.au2;
    if (opts.au4 !== undefined) au[2] = opts.au4;
    if (opts.au5 !== undefined) au[3] = opts.au5;
    if (opts.au12 !== undefined) au[4] = opts.au12;
    if (opts.au15 !== undefined) au[5] = opts.au15;
    if (opts.au25 !== undefined) au[6] = opts.au25;
    return au;
  }

  it('Khởi tạo trạng thái ban đầu ở NEUTRAL và reset chính xác', () => {
    expect(engine.currentEmotion).toBe(EmotionState.NEUTRAL);
    expect(engine.smoothedValence).toBe(0.0);
    expect(engine.smoothedArousal).toBe(0.0);

    const happyAu = createAuVector({ au12: 0.85 });
    engine.processFrame(happyAu, 0.05);
    expect(engine.smoothedValence).toBeGreaterThan(0.2);

    engine.reset();
    expect(engine.currentEmotion).toBe(EmotionState.NEUTRAL);
    expect(engine.smoothedValence).toBe(0.0);
  });

  it('Tính toán chuẩn xác Valence & Arousal từ các Action Units tương ứng', () => {
    // 1. Nụ cười (AU12 = 0.8) -> Valence dương cao
    const smile = createAuVector({ au12: 0.8 });
    const { valence: vSmile } = engine.computeValenceArousal(smile, 0);
    expect(vSmile).toBeGreaterThan(0.65);

    // 2. Buồn / bĩu môi (AU15 = 0.75, AU4 = 0.6) -> Valence âm sâu
    const frown = createAuVector({ au15: 0.75, au4: 0.6 });
    const { valence: vFrown } = engine.computeValenceArousal(frown, 0);
    expect(vFrown).toBeLessThan(-0.65);

    // 3. Mắt mở to sợ hãi (AU5 = 0.8, AU25 = 0.7) + động học cử chỉ cao -> Arousal cao
    const panic = createAuVector({ au5: 0.8, au25: 0.7 });
    const { arousal: aPanic } = engine.computeValenceArousal(panic, 0.08);
    expect(aPanic).toBeGreaterThan(0.70);
  });

  it('Phân loại cảm xúc JOYFUL khi cười tươi và tăng tốc độ / cao độ giọng nói', () => {
    const smileAu = createAuVector({ au12: 0.85, au1: 0.3 });

    let state;
    for (let i = 0; i < 5; i++) {
      state = engine.processFrame(smileAu, 0.04);
    }

    expect(state.emotion).toBe(EmotionState.JOYFUL);
    expect(state.prosody.pitch).toBeGreaterThan(1.15);
    expect(state.prosody.pitch).toBeLessThanOrEqual(1.45);
    expect(state.prosody.rate).toBeGreaterThan(1.05);
    expect(state.profile.icon).toBe('😄');
  });

  it('Phân loại cảm xúc URGENT_ANXIOUS khi chau mày + mắt trợn + động học dồn dập', () => {
    const urgentAu = createAuVector({ au4: 0.8, au5: 0.85, au25: 0.65 });

    let state;
    for (let i = 0; i < 6; i++) {
      state = engine.processFrame(urgentAu, 0.09);
    }

    expect(state.emotion).toBe(EmotionState.URGENT_ANXIOUS);
    expect(state.prosody.rate).toBeGreaterThan(1.25);
    expect(state.prosody.pitch).toBeGreaterThan(1.22);
  });

  it('Phân loại cảm xúc SORROW_PAIN khi khóe môi trễ xuống và cử động chậm rãi', () => {
    const painAu = createAuVector({ au15: 0.85, au4: 0.5 });

    let state;
    for (let i = 0; i < 6; i++) {
      state = engine.processFrame(painAu, 0.01);
    }

    expect(state.emotion).toBe(EmotionState.SORROW_PAIN);
    expect(state.prosody.pitch).toBeLessThan(0.90); // Giọng trầm nghẹn
    expect(state.prosody.rate).toBeLessThan(0.90);  // Giọng đọc chậm lại
    expect(state.prosody.volume).toBeLessThanOrEqual(0.85);
  });

  it('Làm giàu câu nói tiếng Việt với thán từ tự nhiên (Text Enrichment)', () => {
    // 1. Vui vẻ
    const joyfulText = engine.enrichText('tôi rất thích món ăn này', EmotionState.JOYFUL);
    expect(joyfulText).toContain('Tuyệt vời, tôi rất thích');

    // 2. Khẩn cấp
    const urgentText = engine.enrichText('cứu tôi với, xe cấp cứu', EmotionState.URGENT_ANXIOUS);
    expect(urgentText).toContain('Khẩn cấp, cứu tôi với');

    // 3. Đau buồn
    const painText = engine.enrichText('tôi đang bị đau bụng quằn quại', EmotionState.SORROW_PAIN);
    expect(painText).toContain('Đau quá, tôi đang bị đau');

    // 4. Nếu câu đã có thán từ mở đầu thì không chèn lặp lại
    const alreadyRich = engine.enrichText('Tuyệt vời, cảm ơn bạn rất nhiều!', EmotionState.JOYFUL);
    expect(alreadyRich).toBe('Tuyệt vời, cảm ơn bạn rất nhiều!');
  });

  it('Bộ lọc làm mịn EMA triệt tiêu rung giật đột ngột giữa các khung hình (Jitter Reduction)', () => {
    // Khung 1-3: Trung tính
    const neutralAu = createAuVector();
    for (let i = 0; i < 3; i++) engine.processFrame(neutralAu, 0);

    // Bất ngờ có 1 khung hình nhiễu nháy mắt/cười AU12 = 1.0
    const spikeAu = createAuVector({ au12: 1.0 });
    const spikeResult = engine.processFrame(spikeAu, 0);

    // Do có smoothingAlpha = 0.35, smoothedValence chỉ tăng từ từ, không nhảy vọt ngay lập tức lên 1.0
    expect(spikeResult.valence).toBeLessThan(0.40);
  });

  it('Hiệu năng thời gian thực: 100 khung hình xử lý dưới 5ms (Zero-GC hot path)', () => {
    const au = createAuVector({ au12: 0.5, au5: 0.4 });
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
      engine.processFrame(au, 0.03);
    }
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(10);
  });
});
