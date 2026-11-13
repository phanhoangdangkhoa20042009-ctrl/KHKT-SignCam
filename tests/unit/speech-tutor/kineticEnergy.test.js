import { describe, it, expect } from 'vitest';
import { calculateMotionEnergy, MotionSegmenter, SegmenterState } from '@/recognition/segmenter.js';

describe('MotionSegmenter & Kinetic Energy (Phân đoạn Động học Cử chỉ)', () => {
  it('Khử nhiễu rung lắc tĩnh: rung nhẹ không kích hoạt năng lượng vượt ngưỡng', () => {
    const frameA = new Array(162).fill(0.5);
    // Nhiễu rung nhỏ +/- 0.003
    const frameB = frameA.map(v => v + (Math.random() - 0.5) * 0.003);

    const energy = calculateMotionEnergy(frameA, frameB);
    expect(energy).toBeLessThan(0.010);
  });

  it('Bắt chuyển động thực tế: cử chỉ tay di chuyển tạo năng lượng rõ rệt', () => {
    const frameA = new Array(162).fill(0.5);
    const frameB = [...frameA];
    // Giả lập 15 khớp tay di chuyển dịch chuyển 0.15
    for (let i = 89; i < 89 + 15; i++) {
      frameB[i] += 0.15;
    }

    const energy = calculateMotionEnergy(frameA, frameB);
    expect(energy).toBeGreaterThan(0.040);
  });

  it('MotionSegmenter chuyển đổi trạng thái IDLE -> GESTURING -> Trả về chuỗi 35 bước', () => {
    const segmenter = new MotionSegmenter({
      startMotionThreshold: 0.030,
      stopMotionThreshold: 0.012,
      minDurationFrames: 5,
      stillFrameTolerance: 3
    });

    const frameBase = new Array(162).fill(0.2);
    let time = 1000;

    // 1. Khung ban đầu tĩnh -> IDLE
    expect(segmenter.processFrame(frameBase, time, true)).toBeNull();
    expect(segmenter.state).toBe(SegmenterState.IDLE);

    // 2. Chuyển động vung tay mạnh -> GESTURING
    for (let i = 0; i < 8; i++) {
      time += 33;
      const movingFrame = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.12 * Math.sin(i) : v);
      segmenter.processFrame(movingFrame, time, true);
    }
    expect(segmenter.state).toBe(SegmenterState.GESTURING);

    // 3. Giữ yên tay kết thúc cử chỉ -> Trả về chuỗi 35 timesteps
    let resultSequence = null;
    const stillFrame = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.12 : v);
    for (let i = 0; i < 5; i++) {
      time += 33;
      const res = segmenter.processFrame(stillFrame, time, true);
      if (res) resultSequence = res;
    }

    expect(resultSequence).not.toBeNull();
    expect(resultSequence).toHaveLength(35);
    expect(resultSequence[0]).toHaveLength(162);
  });

  it('CSLR Continuous Mode: Phân đoạn chuỗi hành động liên tục không cần dừng tay lại (Kinetic Inflection Dip)', () => {
    const segmenter = new MotionSegmenter({
      continuousMode: true,
      minContinuousFrames: 10,
      inflectionDipThreshold: 0.025,
      stillFrameTolerance: 5
    });

    const frameBase = new Array(162).fill(0.2);
    let time = 1000;
    const emittedSequences = [];

    // 1. Ký hiệu thứ nhất: Vung tay mạnh liên tục 12 frame
    for (let i = 0; i < 12; i++) {
      time += 33;
      const f = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.15 * Math.sin(i * 0.8) : v);
      const res = segmenter.processFrame(f, time, true);
      if (res) emittedSequences.push(res);
    }
    expect(segmenter.state).toBe(SegmenterState.GESTURING);

    // 2. Điểm chuyển tiếp (Kinetic Valley/Dip): Tốc độ chậm lại trong 2 frame nhưng KHÔNG dừng hẳn 5 frame
    // frame 1: giảm tốc
    time += 33;
    const slowF1 = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.02 : v);
    const resSlow1 = segmenter.processFrame(slowF1, time, true);
    if (resSlow1) emittedSequences.push(resSlow1);

    // frame 2: đáy cực tiểu (dip)
    time += 33;
    const slowF2 = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.022 : v);
    const resSlow2 = segmenter.processFrame(slowF2, time, true);
    if (resSlow2) emittedSequences.push(resSlow2);

    // 3. Ký hiệu thứ hai bắt đầu ngay lập tức: Tăng tốc trở lại
    time += 33;
    const fastF1 = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.18 : v);
    const resFast1 = segmenter.processFrame(fastF1, time, true);
    if (resFast1) emittedSequences.push(resFast1);

    // Tại điểm tăng tốc trở lại sau đáy cực tiểu, ký hiệu thứ nhất PHẢI được phát ra!
    expect(emittedSequences.length).toBeGreaterThanOrEqual(1);
    expect(emittedSequences[0]).toHaveLength(35);
    // Và hệ thống VẪN ĐANG ở trạng thái GESTURING để tiếp tục bắt ký hiệu 2
    expect(segmenter.state).toBe(SegmenterState.GESTURING);

    // Ký hiệu thứ hai tiếp tục 12 frame nữa
    for (let i = 0; i < 12; i++) {
      time += 33;
      const f = frameBase.map((v, idx) => idx > 89 && idx < 110 ? v + 0.15 * Math.cos(i * 0.8) : v);
      const res = segmenter.processFrame(f, time, true);
      if (res) emittedSequences.push(res);
    }

    // Kết thúc hoàn toàn: Hạ tay dừng lại 5 frame
    const restFrame = [...frameBase];
    for (let i = 0; i < 6; i++) {
      time += 33;
      const res = segmenter.processFrame(restFrame, time, true);
      if (res) emittedSequences.push(res);
    }

    // Cả 2 ký hiệu trong chuỗi liên tục đều được trích xuất thành công!
    expect(emittedSequences.length).toBe(2);
    expect(emittedSequences[1]).toHaveLength(35);
  });
});

