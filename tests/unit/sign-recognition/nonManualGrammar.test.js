import { describe, it, expect, beforeEach } from 'vitest';
import {
  NonManualGrammarEngine,
  GrammaticalMarkers
} from '@/recognition/features/nonManualGrammar.js';
import { FAU_INDICES, FAU_VECTOR_DIM } from '@/recognition/features/facialActionUnits.js';

describe('NonManualGrammarEngine (VSL Non-Manual Syntax & Semantics)', () => {
  let engine;

  beforeEach(() => {
    engine = new NonManualGrammarEngine({
      windowSize: 30,
      minShakeCrossings: 2,
      minShakeAmplitude: 0.10,
      minNodAmplitude: 0.12
    });
  });

  function createVector(overrides = {}) {
    const vec = new Float32Array(FAU_VECTOR_DIM);
    vec[FAU_INDICES.IPD] = 0.20; // Hợp lệ
    for (const [key, val] of Object.entries(overrides)) {
      const idx = typeof key === 'string' ? FAU_INDICES[key] : key;
      if (idx !== undefined) {
        vec[idx] = val;
      }
    }
    return vec;
  }

  it('Trả về trạng thái NEUTRAL với khuôn mặt nghỉ bình thường', () => {
    const neutralVec = createVector();
    const res = engine.processFrame(neutralVec, 1000);

    expect(res.grammaticalMarker).toBe(GrammaticalMarkers.NEUTRAL);
    expect(res.motion.headShake).toBe(false);
    expect(res.motion.headNod).toBe(false);
  });

  it('Phát hiện câu hỏi Nghi vấn Yes/No (POLAR_QUESTION) khi nhướng lông mày AU1 + AU2', () => {
    const polarVec = createVector({
      AU1_INNER_BROW_RAISE: 0.75,
      AU2_OUTER_BROW_RAISE: 0.65,
      AU5_LID_OPEN_LEFT: 0.50,
      AU5_LID_OPEN_RIGHT: 0.50
    });

    const res = engine.processFrame(polarVec, 1000);
    expect(res.grammaticalMarker).toBe(GrammaticalMarkers.POLAR_QUESTION);
    expect(res.confidence).toBeGreaterThan(0.70);
    expect(res.actionUnits.innerBrowRaise).toBeCloseTo(0.75, 2);
  });

  it('Phát hiện câu hỏi từ để hỏi Ai/Gì/Ở đâu (WH_QUESTION) khi chau mày cau mắt AU4', () => {
    const whVec = createVector({
      AU4_BROW_LOWERER: 0.80,
      HEAD_PITCH: -0.10 // Hơi chúi đầu về trước
    });

    const res = engine.processFrame(whVec, 1000);
    expect(res.grammaticalMarker).toBe(GrammaticalMarkers.WH_QUESTION);
    expect(res.confidence).toBeGreaterThan(0.75);
    expect(res.actionUnits.browLowerer).toBeCloseTo(0.80, 2);
  });

  it('Phát hiện Phủ định (NEGATION) khi có chuỗi lắc đầu dao động trục Yaw qua thời gian', () => {
    // Mô phỏng dao động lắc đầu 4 chu kỳ ở 60 FPS (mỗi frame 16.6ms)
    // Yaw dao động hình sin từ -0.15 đến +0.15 radians
    let lastRes = null;
    const totalFrames = 20;

    for (let i = 0; i < totalFrames; i++) {
      const angle = (i / totalFrames) * (Math.PI * 4); // 2 chu kỳ đầy đủ (4 crossings)
      const yaw = Math.sin(angle) * 0.15;
      const vec = createVector({ HEAD_YAW: yaw });
      lastRes = engine.processFrame(vec, 1000 + i * 16.6);
    }

    expect(lastRes.motion.headShake).toBe(true);
    expect(lastRes.grammaticalMarker).toBe(GrammaticalMarkers.NEGATION);
    expect(lastRes.confidence).toBeGreaterThanOrEqual(0.70);
  });

  it('Phát hiện Khẳng định (AFFIRMATION) khi gật đầu trục Pitch', () => {
    let lastRes = null;
    const totalFrames = 18;

    for (let i = 0; i < totalFrames; i++) {
      // Gật đầu: Pitch chúi sâu xuống rồi ngước lên
      const pitch = -Math.sin((i / totalFrames) * Math.PI) * 0.20;
      const vec = createVector({ HEAD_PITCH: pitch });
      lastRes = engine.processFrame(vec, 1000 + i * 16.6);
    }

    expect(lastRes.motion.headNod).toBe(true);
    expect(lastRes.grammaticalMarker).toBe(GrammaticalMarkers.AFFIRMATION);
    expect(lastRes.confidence).toBeGreaterThanOrEqual(0.65);
  });

  it('Xử lý an toàn khi vector rỗng hoặc IPD không hợp lệ', () => {
    const invalidVec = new Float32Array(14); // IPD = 0
    const res = engine.processFrame(invalidVec, 1000);

    expect(res.grammaticalMarker).toBe(GrammaticalMarkers.NEUTRAL);
    expect(res.confidence).toBe(0);
  });

  it('Reset làm sạch hoàn toàn bộ nhớ đệm thời gian', () => {
    // Đổ dữ liệu lắc đầu
    for (let i = 0; i < 15; i++) {
      const yaw = Math.sin(i) * 0.2;
      engine.processFrame(createVector({ HEAD_YAW: yaw }), 1000 + i * 16);
    }
    expect(engine.count).toBe(15);

    engine.reset();
    expect(engine.count).toBe(0);
    expect(engine.head).toBe(0);
  });
});
