import { describe, it, expect } from 'vitest';
import {
  predictNonManualMarker,
  NMM_TARGET_CLASSES,
  NMM_FEATURE_NAMES
} from '@/recognition/features/nonManualGrammarModel.js';

describe('NonManualGrammarModel (On-Device Random Forest Classifier)', () => {
  it('Xuất đầy đủ 6 lớp ngữ pháp phi thủ thế và 16 đặc trưng FACS/Kinematics', () => {
    expect(NMM_TARGET_CLASSES).toEqual([
      'NEUTRAL',
      'POLAR_QUESTION',
      'WH_QUESTION',
      'NEGATION',
      'AFFIRMATION',
      'CONDITIONAL_TOPIC'
    ]);
    expect(NMM_FEATURE_NAMES.length).toBe(16);
  });

  function createNmmVector(overrides = {}) {
    const vec = new Float32Array(16);
    // Baseline noise
    vec.fill(0.04);
    for (const [key, val] of Object.entries(overrides)) {
      const idx = typeof key === 'string' ? NMM_FEATURE_NAMES.indexOf(key) : key;
      if (idx !== -1 && idx !== undefined) {
        vec[idx] = val;
      }
    }
    return vec;
  }

  it('Dự đoán chính xác trạng thái NEUTRAL khi cơ mặt nghỉ và đầu ổn định', () => {
    const neutralVec = createNmmVector({
      au1_inner_brow_raise: 0.05,
      au2_outer_brow_raise: 0.05,
      au4_brow_lowerer: 0.04,
      au5_lid_open_mean: 0.20,
      yaw_amplitude: 0.02,
      pitch_amplitude: 0.02
    });

    const res = predictNonManualMarker(neutralVec);
    expect(res.predictedMarker).toBe('NEUTRAL');
    expect(res.confidence).toBeGreaterThan(0.60);
    expect(res.probabilities.NEUTRAL).toBeGreaterThan(0.60);
  });

  it('Dự đoán chính xác câu hỏi Yes/No (POLAR_QUESTION) khi nhướng mày AU1+AU2 và mở to mắt', () => {
    const polarVec = createNmmVector({
      au1_inner_brow_raise: 0.80,
      au2_outer_brow_raise: 0.70,
      au4_brow_lowerer: 0.05,
      au5_lid_open_mean: 0.55,
      head_pitch_mean: -0.10,
      yaw_amplitude: 0.02
    });

    const res = predictNonManualMarker(polarVec);
    expect(res.predictedMarker).toBe('POLAR_QUESTION');
    expect(res.confidence).toBeGreaterThan(0.70);
  });

  it('Dự đoán chính xác câu hỏi từ để hỏi Ai/Gì/Ở đâu (WH_QUESTION) khi chau mày cau mắt AU4', () => {
    const whVec = createNmmVector({
      au1_inner_brow_raise: 0.08,
      au2_outer_brow_raise: 0.08,
      au4_brow_lowerer: 0.85,
      au5_lid_open_mean: 0.12,
      head_pitch_mean: -0.05
    });

    const res = predictNonManualMarker(whVec);
    expect(res.predictedMarker).toBe('WH_QUESTION');
    expect(res.confidence).toBeGreaterThan(0.70);
  });

  it('Dự đoán chính xác Phủ định (NEGATION) khi lắc đầu biên độ Yaw lớn và chu kỳ crossings >= 2', () => {
    const negVec = createNmmVector({
      au15_frown_mean: 0.45,
      yaw_amplitude: 0.25,
      yaw_crossings: 3.0,
      motion_energy: 0.35
    });

    const res = predictNonManualMarker(negVec);
    expect(res.predictedMarker).toBe('NEGATION');
    expect(res.confidence).toBeGreaterThan(0.70);
  });

  it('Dự đoán chính xác Khẳng định (AFFIRMATION) khi gật đầu trục Pitch dứt khoát', () => {
    const affVec = createNmmVector({
      yaw_amplitude: 0.02,
      pitch_amplitude: 0.25,
      pitch_delta: 0.22,
      motion_energy: 0.30
    });

    const res = predictNonManualMarker(affVec);
    expect(res.predictedMarker).toBe('AFFIRMATION');
    expect(res.confidence).toBeGreaterThan(0.70);
  });

  it('Dự đoán chính xác Chủ đề / Điều kiện (CONDITIONAL_TOPIC) khi nhướng mày kèm ngửa đầu', () => {
    const topicVec = createNmmVector({
      au1_inner_brow_raise: 0.65,
      au2_outer_brow_raise: 0.55,
      au4_brow_lowerer: 0.04,
      head_pitch_mean: 0.15,
      yaw_amplitude: 0.02,
      pitch_amplitude: 0.03
    });

    const res = predictNonManualMarker(topicVec);
    expect(res.predictedMarker).toBe('CONDITIONAL_TOPIC');
    expect(res.confidence).toBeGreaterThan(0.60);
  });

  it('Xử lý an toàn với vector cực trị và kiểm tra tổng xác suất xấp xỉ 1.0', () => {
    const zeroVec = new Float32Array(16);
    const res = predictNonManualMarker(zeroVec);
    expect(NMM_TARGET_CLASSES).toContain(res.predictedMarker);
    expect(res.confidence).toBeGreaterThanOrEqual(0);

    const probSum = Object.values(res.probabilities).reduce((a, b) => a + b, 0);
    expect(probSum).toBeCloseTo(1.0, 1);
  });

  it('Kiểm thử hiệu năng thời gian thực: latency < 0.2ms / frame', () => {
    const vec = createNmmVector();
    const start = performance.now();
    const iterations = 500;
    for (let i = 0; i < iterations; i++) {
      predictNonManualMarker(vec);
    }
    const duration = performance.now() - start;
    const avgLatency = duration / iterations;
    expect(avgLatency).toBeLessThan(0.2); // Rất nhanh, hoàn toàn đảm bảo 60 FPS (16.6ms)
  });
});
