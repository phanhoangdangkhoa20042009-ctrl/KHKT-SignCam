import { describe, it, expect, vi } from 'vitest';
import { SpatialSonarRadar } from '@/blind/spatialSonarRadar.js';
import { 
  normalizeFaceMeshPose, 
  analyzeMouthShape3D, 
  analyzeMouthShape 
} from '@/speechTutor/mouthAnalyzer.js';
import { CircularRingBuffer } from '@/utils/circularRingBuffer.js';
import { 
  enhanceHandRoiRetinex, 
  applyMultiScaleRetinex 
} from '@/vision/retinexEnhancer.js';
import { 
  MotionSegmenter, 
  KinematicPhase, 
  SegmenterState 
} from '@/recognition/segmenter.js';
import { 
  computeCovarianceWeightedDistance, 
  computeDtwDistance 
} from '@/recognition/dtwClassifier.js';
import { createRenderWorkerMessageHandler } from '@/workers/renderWorker.js';

describe('Adversarial Hardening Suite (Kiểm định Đối kháng Chuyên sâu)', () => {

  describe('1. Doppler Pitch Shift Sonar: Biên vận tốc & Chống báo động giả', () => {
    it('Vật cản di chuyển lùi xa (TTC < 0) KHÔNG được kích hoạt còi báo động 1320Hz, phải trở về 880Hz', () => {
      // VULN-01 Check: Khi d(Area)/dt < 0, TTC bị tính ra số âm (vật lùi ra xa)
      const freqReceding1 = SpatialSonarRadar.computeDopplerFrequency(880, -0.5);
      const freqReceding2 = SpatialSonarRadar.computeDopplerFrequency(880, -2.0);
      const freqZero = SpatialSonarRadar.computeDopplerFrequency(880, 0);

      // Tuyệt đối không được kẹp về 0.3s gây rú còi 1320Hz!
      expect(freqReceding1).toBe(880);
      expect(freqReceding2).toBe(880);
      expect(freqZero).toBe(880);
    });

    it('Chống chịu an toàn trước các giá trị kỳ dị NaN, Infinity và giá trị âm cực lớn', () => {
      expect(SpatialSonarRadar.computeDopplerFrequency(880, NaN)).toBe(880);
      expect(SpatialSonarRadar.computeDopplerFrequency(880, Infinity)).toBe(880);
      expect(SpatialSonarRadar.computeDopplerFrequency(880, -Infinity)).toBe(880);
      expect(SpatialSonarRadar.computeDopplerFrequency(880, -9999)).toBe(880);
    });

    it('Tăng tần số trượt dốc chính xác khi va chạm khẩn cấp (0.05s < TTC < 1.4s)', () => {
      const freqImminent = SpatialSonarRadar.computeDopplerFrequency(880, 0.4);
      expect(freqImminent).toBeGreaterThan(1200);
      expect(freqImminent).toBeLessThanOrEqual(1320);
    });
  });

  describe('2. Khẩu hình 3D Viseme: Kiểm định Zero-GC & Góc quay cực hạn', () => {
    it('normalizeFaceMeshPose KHÔNG cấp phát 468 object mới mỗi frame (Zero-GC Reusable Buffer)', () => {
      const dummyFace = new Array(468).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
      dummyFace[1] = { x: 0.5, y: 0.5, z: 0 };
      dummyFace[33] = { x: 0.35, y: 0.45, z: 0 };
      dummyFace[263] = { x: 0.65, y: 0.45, z: 0 };

      // Chạy 2 lần: Kết quả phải tái sử dụng mảng đệm tĩnh, không tạo mảng mới
      const run1 = normalizeFaceMeshPose(dummyFace);
      const run2 = normalizeFaceMeshPose(dummyFace);

      expect(run1).toBe(run2); // Cùng tham chiếu bộ đệm tái sử dụng (In-place/Scratchpad)
      expect(run1.length).toBe(468);
    });

    it('Khử xoay ổn định khi khuôn mặt quay góc cực hạn (Yaw = 75 độ, Pitch = 45 độ)', () => {
      const yawAngle = (75 * Math.PI) / 180;
      const cosY = Math.cos(yawAngle);
      const sinY = Math.sin(yawAngle);

      const extremeFace = new Array(468).fill(null).map(() => ({ x: 0.5, y: 0.5, z: 0 }));
      extremeFace[1] = { x: 0.5, y: 0.5, z: 0 };
      // Mắt bị xoay góc 75 độ
      extremeFace[33] = { x: 0.5 - 0.15 * cosY, y: 0.45, z: -0.15 * sinY };
      extremeFace[263] = { x: 0.5 + 0.15 * cosY, y: 0.45, z: 0.15 * sinY };
      // Môi
      extremeFace[13] = { x: 0.5, y: 0.58, z: 0 };
      extremeFace[14] = { x: 0.5, y: 0.68, z: 0 };
      extremeFace[61] = { x: 0.5 - 0.08 * cosY, y: 0.63, z: -0.08 * sinY };
      extremeFace[291] = { x: 0.5 + 0.08 * cosY, y: 0.63, z: 0.08 * sinY };

      const res = analyzeMouthShape3D(extremeFace);
      expect(res.detected).toBe(true);
      expect(Number.isFinite(res.openRatio)).toBe(true);
      expect(res.openRatio).toBeGreaterThan(0.3);
      expect(res.openRatio).toBeLessThan(1.5);
    });

    it('Bảo vệ an toàn khi landmark bị khuyết phần tử (undefined / null points)', () => {
      const sparseFace = new Array(468).fill(null);
      sparseFace[1] = { x: 0.5, y: 0.5, z: 0 };
      sparseFace[33] = { x: 0.35, y: 0.45, z: 0 };
      sparseFace[263] = { x: 0.65, y: 0.45, z: 0 };
      // Môi bị khuyết điểm 14
      sparseFace[13] = { x: 0.5, y: 0.58, z: 0 };

      expect(() => analyzeMouthShape3D(sparseFace)).not.toThrow();
    });
  });

  describe('3. CircularRingBuffer: Zero-GC forEach & copyInto', () => {
    it('Hỗ trợ forEach và copyInto mà không tạo ra bất kỳ mảng Array mới nào', () => {
      const ring = new CircularRingBuffer(35, 162);
      for (let i = 0; i < 50; i++) {
        ring.push(new Float32Array(162).fill(i));
      }

      // 1. Kiểm tra forEach
      let count = 0;
      let lastVal = -1;
      ring.forEach((frame, idx) => {
        count++;
        lastVal = frame[0];
      });
      expect(count).toBe(35);
      expect(lastVal).toBe(49); // Frame mới nhất

      // 2. Kiểm tra copyInto tái sử dụng mảng đích
      const targetArray = new Array(35);
      const copiedCount = ring.copyInto(targetArray);
      expect(copiedCount).toBe(35);
      expect(targetArray[34][0]).toBe(49);
      expect(targetArray[0][0]).toBe(50 - 35);
    });

    it('Chịu tải dồn 10,000 frames liên tục không bị tràn số hay lệch con trỏ', () => {
      const ring = new CircularRingBuffer(20, 10);
      const dummy = new Float32Array(10);
      expect(() => {
        for (let i = 0; i < 10000; i++) {
          dummy[0] = i;
          ring.push(dummy);
        }
      }).not.toThrow();

      expect(ring.size).toBe(20);
      expect(ring.isFull).toBe(true);
      const arr = ring.toArray();
      expect(arr[19][0]).toBe(9999);
      expect(arr[0][0]).toBe(9999 - 19);
    });
  });

  describe('4. Bilateral Retinex Hand-ROI: Ổn định quang học & Bảo vệ biên', () => {
    it('Bảo vệ biên khi bán kính làm mờ r >= width hoặc r >= height', () => {
      const W = 32, H = 32;
      const pixels = new Uint8ClampedArray(W * H * 4).fill(40);
      
      // Thang đo cực lớn vượt quá kích thước ảnh
      expect(() => {
        enhanceHandRoiRetinex(pixels, W, H, { scales: [100, 200, 500] });
      }).not.toThrow();
    });

    it('Xử lý ảnh đen tuyệt đối (pixels = 0) không gây lỗi log(0) ra -Infinity hoặc NaN', () => {
      const W = 16, H = 16;
      const pitchBlack = new Uint8ClampedArray(W * H * 4).fill(0);
      for (let i = 0; i < W * H; i++) pitchBlack[i * 4 + 3] = 255;

      const enhanced = enhanceHandRoiRetinex(pitchBlack, W, H);
      expect(enhanced).toBeDefined();
      for (let i = 0; i < enhanced.length; i++) {
        expect(Number.isFinite(enhanced[i])).toBe(true);
        expect(Number.isNaN(enhanced[i])).toBe(false);
      }
    });
  });

  describe('5. CSLR 4-Phase Segmenter: Chống rung giật trạng thái (Tremor / Flapping Rejection)', () => {
    it('Năng lượng dao động nhanh quanh ngưỡng cắt không làm nhảy trạng thái hỗn loạn', () => {
      const segmenter = new MotionSegmenter({
        startMotionThreshold: 0.032,
        stopMotionThreshold: 0.014,
        stillFrameTolerance: 5
      });

      const fBase = new Float32Array(162).fill(0.2);
      let t = 1000;
      segmenter.processFrame(fBase, t, true);

      // Kích hoạt GESTURING bằng vung tay mạnh
      const fMove = new Float32Array(162).fill(0.35);
      segmenter.processFrame(fMove, t + 33, true);
      expect(segmenter.isGesturing()).toBe(true);

      // Giả lập run tay: Năng lượng dao động qua lại quanh 0.014 trong 8 frame
      for (let i = 0; i < 8; i++) {
        t += 33;
        const tremorDelta = (i % 2 === 0) ? 0.001 : 0.02;
        const fTremor = new Float32Array(162).fill(0.35 + tremorDelta);
        segmenter.processFrame(fTremor, t, true);
        // Nhờ stillFrameTolerance = 5, hệ thống không được ngắt cử chỉ bừa bãi
        expect(segmenter.isGesturing()).toBe(true);
      }
    });

    it('Chuỗi ký hiệu siêu dài 150 frame liên tục không gây tràn bộ đệm', () => {
      const segmenter = new MotionSegmenter({ continuousMode: true, maxContinuousFrames: 50 });
      let t = 1000;
      let emitCount = 0;

      for (let i = 0; i < 150; i++) {
        t += 33;
        const f = new Float32Array(162).fill(0.2 + (i % 5) * 0.04);
        const res = segmenter.processFrame(f, t, true);
        if (res) emitCount++;
      }

      expect(emitCount).toBeGreaterThanOrEqual(2);
      expect(segmenter.buffer.length).toBeLessThan(60);
    });
  });

  describe('6. DTW Covariance & Directional Stability', () => {
    it('Cosine penalty kẹp chặt trong [-1, 1], không bị tràn do sai số dấu phẩy động', () => {
      const fA = new Float32Array(162).fill(0.5);
      const fB = new Float32Array(162).fill(0.5);

      // Vector có hướng cực nhỏ sát ngưỡng
      const dirA = { dx: 0.0051, dy: 0.0001, mag: 0.005101 };
      const dirB = { dx: 0.0051, dy: 0.0001, mag: 0.005101 };

      const dist = computeCovarianceWeightedDistance(fA, fB, null, dirA, dirB);
      expect(Number.isFinite(dist)).toBe(true);
      expect(dist).toBe(0); // Cùng hướng, khoảng cách 0
    });

    it('computeDtwDistance xử lý an toàn khi chuỗi rỗng hoặc có độ dài không cân xứng', () => {
      const seqEmpty = [];
      const seqNormal = [new Float32Array(162).fill(0.1)];

      expect(computeDtwDistance(seqEmpty, seqNormal)).toBe(Infinity);
      expect(computeDtwDistance(seqNormal, seqEmpty)).toBe(Infinity);
    });
  });

  describe('7. Web Worker Render Concurrency & Detached Context', () => {
    it('Xử lý an toàn khi lệnh RENDER_SKELETON tới trước khi INIT_CANVAS hoàn tất', () => {
      const handler = createRenderWorkerMessageHandler();
      
      const res = handler({
        data: {
          type: 'RENDER_SKELETON',
          payload: { hand: [{ x: 0.5, y: 0.5 }] }
        }
      });

      expect(res.status).toBe('NO_CONTEXT');
    });

    it('Xử lý an toàn khi payload RENDER_SKELETON bị dị dạng hoặc rỗng', () => {
      const handler = createRenderWorkerMessageHandler();
      const mockCanvas = { width: 640, height: 480, getContext: () => ({ clearRect: vi.fn(), save: vi.fn(), restore: vi.fn() }) };
      handler({ data: { type: 'INIT_CANVAS', canvas: mockCanvas } });

      const resMalformed = handler({
        data: {
          type: 'RENDER_SKELETON',
          payload: null
        }
      });
      expect(resMalformed.status).toBe('RENDERED');
    });
  });
});
