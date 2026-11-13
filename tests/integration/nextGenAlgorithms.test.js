import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  frameDistance, 
  computeDtwDistance, 
  computeCovarianceWeightedDistance 
} from '@/recognition/dtwClassifier.js';
import { 
  MotionSegmenter, 
  SegmenterState, 
  KinematicPhase 
} from '@/recognition/segmenter.js';
import { 
  enhanceHandRoiRetinex, 
  applyMultiScaleRetinex 
} from '@/vision/retinexEnhancer.js';
import { SpatialSonarRadar } from '@/blind/spatialSonarRadar.js';
import { 
  analyzeMouthShape, 
  analyzeMouthShape3D, 
  normalizeFaceMeshPose 
} from '@/speechTutor/mouthAnalyzer.js';
import { CircularRingBuffer } from '@/utils/circularRingBuffer.js';

describe('Task 1: Weighted 4D Hyper-DTW with Covariance & Directional Penalty', () => {
  it('tính toán khoảng cách có trọng số phương sai thích ứng (Covariance Weighting)', () => {
    const fA = new Float32Array(162).fill(0.2);
    const fB = new Float32Array(162).fill(0.4);
    
    // Vector trọng số phương sai: ưu tiên cao cho 10 chiều đầu
    const varWeights = new Float32Array(162).fill(0.1);
    for (let i = 0; i < 10; i++) varWeights[i] = 5.0;

    const distStandard = computeCovarianceWeightedDistance(fA, fB, null);
    const distWeighted = computeCovarianceWeightedDistance(fA, fB, varWeights);

    expect(distWeighted).toBeGreaterThan(distStandard);
    expect(Number.isFinite(distWeighted)).toBe(true);
  });

  it('phạt nặng khoảng cách khi hai vector chuyển động ngược hướng nhau', () => {
    const fA = new Float32Array(162).fill(0.5);
    const fB = new Float32Array(162).fill(0.5);

    // Chuyển động cùng chiều (vẫy sang phải)
    const dirSameA = { dx: 0.08, dy: 0.01, mag: 0.08 };
    const dirSameB = { dx: 0.09, dy: 0.01, mag: 0.09 };
    const distSame = computeCovarianceWeightedDistance(fA, fB, null, dirSameA, dirSameB);

    // Chuyển động ngược chiều hoàn toàn (một sang phải, một sang trái)
    const dirOppositeB = { dx: -0.09, dy: -0.01, mag: 0.09 };
    const distOpposite = computeCovarianceWeightedDistance(fA, fB, null, dirSameA, dirOppositeB);

    // Khoảng cách ngược hướng phải bị phạt lớn hơn ít nhất 1.5 lần
    expect(distOpposite).toBeGreaterThan(distSame + 0.5);
  });

  it('computeDtwDistance tích hợp trơn tru với tùy chọn varianceWeights', () => {
    const seqA = [new Float32Array(162).fill(0.1), new Float32Array(162).fill(0.2)];
    const seqB = [new Float32Array(162).fill(0.12), new Float32Array(162).fill(0.22)];
    const varWeights = new Float32Array(162).fill(1.5);

    const dtwCost = computeDtwDistance(seqA, seqB, 7, { varianceWeights: varWeights });
    expect(dtwCost).toBeGreaterThan(0);
    expect(dtwCost).toBeLessThan(1.0);
  });
});

describe('Task 2: Co-articulation Phase Segmenter (CSLR 4-Phase State Machine)', () => {
  let segmenter;
  beforeEach(() => {
    segmenter = new MotionSegmenter({ continuousMode: true });
  });

  it('định nghĩa đầy đủ 4 pha động học KinematicPhase', () => {
    expect(KinematicPhase.PREPARATION).toBe('PREPARATION');
    expect(KinematicPhase.NUCLEUS).toBe('NUCLEUS');
    expect(KinematicPhase.HOLD).toBe('HOLD');
    expect(KinematicPhase.TRANSITION).toBe('TRANSITION');
  });

  it('chuyển đổi qua lại các pha động học khi nhận diện chuỗi cử chỉ liên tục', () => {
    // 1. Pha chuẩn bị: năng lượng tăng dần
    const f0 = new Float32Array(162).fill(0.1);
    const f1 = new Float32Array(162).fill(0.2); // Tăng tốc
    segmenter.processFrame(f0, 1000, true);
    segmenter.processFrame(f1, 1050, true);

    expect(segmenter.isGesturing()).toBe(true);
    expect(segmenter.currentPhase).toBeDefined();

    // 2. Cử chỉ liên tục 20 khung hình không dừng hẳn vẫn kích hoạt phân đoạn CSLR
    let emitted = null;
    for (let i = 2; i < 22; i++) {
      const f = new Float32Array(162).fill(0.2 + (i % 3) * 0.05);
      const res = segmenter.processFrame(f, 1050 + i * 33, true);
      if (res) emitted = res;
    }

    expect(emitted).toBeDefined();
    expect(emitted.length).toBe(35); // Chuẩn hóa 35 timesteps
  });
});

describe('Task 3: Bilateral Retinex Hand-ROI Lighting Enhancer', () => {
  it('tách phản xạ và chiếu sáng, nâng cao độ tương phát ảnh bàn tay tối', () => {
    // Tạo mảng ảnh RGBA 128x128 mô phỏng ảnh tối (độ sáng < 30)
    const W = 128, H = 128;
    const darkPixels = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      darkPixels[i * 4] = 25;     // R
      darkPixels[i * 4 + 1] = 25; // G
      darkPixels[i * 4 + 2] = 25; // B
      darkPixels[i * 4 + 3] = 255;
    }

    const enhanced = enhanceHandRoiRetinex(darkPixels, W, H);
    expect(enhanced).toBeDefined();
    expect(enhanced.length).toBe(darkPixels.length);

    // Giá trị độ sáng trung bình sau khi tăng cường Retinex phải tăng rõ rệt
    let sumDark = 0, sumEnhanced = 0;
    for (let i = 0; i < W * H; i++) {
      sumDark += darkPixels[i * 4];
      sumEnhanced += enhanced[i * 4];
    }
    const avgDark = sumDark / (W * H);
    const avgEnhanced = sumEnhanced / (W * H);

    expect(avgEnhanced).toBeGreaterThan(avgDark * 1.8);
  });
});

describe('Task 4: Doppler Pitch Shift Sonar Radar', () => {
  it('tính toán tần số Doppler trượt tăng cao độ khi thời gian va chạm TTC ngắn', () => {
    // TTC an toàn hoặc vô cực -> giữ nguyên tần số chuẩn 880Hz
    const freqSafe = SpatialSonarRadar.computeDopplerFrequency(880, null);
    const freqFar = SpatialSonarRadar.computeDopplerFrequency(880, 4.0);
    expect(freqSafe).toBe(880);
    expect(freqFar).toBe(880);

    // TTC khẩn cấp (< 1.4s) -> tần số trượt lên dải 1100Hz - 1320Hz
    const freqApproaching = SpatialSonarRadar.computeDopplerFrequency(880, 1.2);
    const freqDanger = SpatialSonarRadar.computeDopplerFrequency(880, 0.6);

    expect(freqApproaching).toBeGreaterThan(880);
    expect(freqDanger).toBeGreaterThan(freqApproaching);
    expect(freqDanger).toBeLessThanOrEqual(1400);
  });

  it('updateTarget áp dụng Doppler frequency vào đối tượng radar', () => {
    const radar = new SpatialSonarRadar();
    radar.updateTarget({ centerX: 0.5, distanceM: 1.0, ttcSeconds: 0.7 });

    expect(radar.currentPingFrequency).toBeGreaterThan(880);
    expect(radar.currentPingFrequency).toBeCloseTo(SpatialSonarRadar.computeDopplerFrequency(880, 0.7), 1);
  });
});

describe('Task 5: Cylindrical 3D Viseme Normalizer (Pose-Invariant Mouth Shape)', () => {
  it('chuẩn hóa tọa độ FaceMesh triệt tiêu góc nghiêng đầu 3D', () => {
    // Giả lập khuôn mặt thẳng (Frontal, yaw = 0)
    const frontalFace = new Array(468).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
    frontalFace[1] = { x: 0.5, y: 0.5, z: 0 };       // Mũi
    frontalFace[33] = { x: 0.35, y: 0.45, z: 0 };    // Mắt trái
    frontalFace[263] = { x: 0.65, y: 0.45, z: 0 };   // Mắt phải
    frontalFace[13] = { x: 0.5, y: 0.58, z: 0 };     // Môi trên
    frontalFace[14] = { x: 0.5, y: 0.68, z: 0 };     // Môi dưới
    frontalFace[61] = { x: 0.42, y: 0.63, z: 0 };    // Khóe trái
    frontalFace[291] = { x: 0.58, y: 0.63, z: 0 };   // Khóe phải

    // Giả lập khuôn mặt nghiêng sang phải (Yaw = 25 độ, x bị ép hẹp lại)
    const rotatedFace = frontalFace.map(p => ({
      x: 0.5 + (p.x - 0.5) * 0.85, // Bị thu hẹp theo hình chiếu 2D
      y: p.y,
      z: (p.x - 0.5) * 0.3 // Có độ sâu z
    }));

    const frontalRes = analyzeMouthShape3D(frontalFace);
    const rotatedRes = analyzeMouthShape3D(rotatedFace);

    expect(frontalRes.detected).toBe(true);
    expect(rotatedRes.detected).toBe(true);
    // Tỉ lệ mở miệng sau chuẩn hóa 3D không bị lệch quá 12% so với góc nhìn thẳng
    expect(Math.abs(rotatedRes.openRatio - frontalRes.openRatio)).toBeLessThan(0.12);
  });
});

describe('Task 6: Circular Ring Buffer Zero-GC Memory Architecture', () => {
  it('vận hành bộ đệm xoay vòng không cấp phát thêm bộ nhớ (Zero Allocation)', () => {
    const capacity = 35;
    const dim = 162;
    const ring = new CircularRingBuffer(capacity, dim);

    expect(ring.size).toBe(0);
    expect(ring.capacity).toBe(capacity);
    expect(ring.isFull).toBe(false);

    // Đẩy 50 frame (vượt quá dung lượng 35)
    for (let i = 0; i < 50; i++) {
      const frame = new Float32Array(dim).fill(i * 0.1);
      ring.push(frame);
    }

    expect(ring.size).toBe(capacity);
    expect(ring.isFull).toBe(true);

    // Lấy 35 frame gần nhất: frame cuối cùng phải có giá trị của frame 49
    const all = ring.toArray();
    expect(all.length).toBe(35);
    expect(all[all.length - 1][0]).toBeCloseTo(4.9, 1);
    expect(all[0][0]).toBeCloseTo((50 - 35) * 0.1, 1);

    // Reset không giải phóng bộ nhớ
    ring.clear();
    expect(ring.size).toBe(0);
    expect(ring.isFull).toBe(false);
  });
});

describe('Task 7: OffscreenCanvas & Worker Pipeline Interface', () => {
  it('hỗ trợ cấu trúc thông điệp render Transferable Object', async () => {
    const { createRenderWorkerMessageHandler } = await import('@/workers/renderWorker.js');
    
    const mockCtx = {
      clearRect: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn()
    };
    const mockCanvas = {
      width: 640,
      height: 480,
      getContext: () => mockCtx
    };

    const handler = createRenderWorkerMessageHandler();
    const initRes = handler({
      data: {
        type: 'INIT_CANVAS',
        canvas: mockCanvas
      }
    });
    expect(initRes.status).toBe('INITIALIZED');

    const renderRes = handler({
      data: {
        type: 'RENDER_SKELETON',
        payload: {
          hand: [{ x: 0.5, y: 0.5 }, { x: 0.6, y: 0.6 }]
        }
      }
    });
    expect(renderRes.status).toBe('RENDERED');
    expect(mockCtx.stroke).toHaveBeenCalled();
  });
});
