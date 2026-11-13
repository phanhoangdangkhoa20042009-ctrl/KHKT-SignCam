import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  AirflowSimulator, 
  AirflowRegime 
} from '@/speechTutor/airflowSimulator.js';
import { AirflowVisualizer } from '@/ui/render/airflowVisualizer.js';

describe('IDEA-01: Visual Vocal Airflow & Phonetic Aerodynamics Simulator', () => {
  let simulator;

  beforeEach(() => {
    simulator = new AirflowSimulator({ maxParticles: 100 });
  });

  describe('1. Phân tích Tín hiệu Âm học & Điểm kỳ dị số trị', () => {
    it('Xử lý an toàn khi audio buffer rỗng, null hoặc chứa NaN/Infinity', () => {
      expect(AirflowSimulator.analyzeAudioMetrics(null)).toEqual({ rms: 0, zcr: 0 });
      expect(AirflowSimulator.analyzeAudioMetrics(new Float32Array(0))).toEqual({ rms: 0, zcr: 0 });

      const corruptBuf = new Float32Array([NaN, Infinity, -Infinity, 0.5]);
      const res = AirflowSimulator.analyzeAudioMetrics(corruptBuf);
      expect(Number.isFinite(res.rms)).toBe(true);
      expect(Number.isFinite(res.zcr)).toBe(true);
    });

    it('Tính toán chính xác RMS và Tỷ lệ giao điểm số 0 (Zero-Crossing Rate)', () => {
      // Sóng vuông đối xứng: đổi dấu liên tục mỗi mẫu -> ZCR xấp xỉ 1.0
      const squareWave = new Float32Array([0.5, -0.5, 0.5, -0.5, 0.5, -0.5]);
      const metrics = AirflowSimulator.analyzeAudioMetrics(squareWave);
      expect(metrics.rms).toBeCloseTo(0.5, 2);
      expect(metrics.zcr).toBeGreaterThan(0.7);
    });
  });

  describe('2. Khí động học Âm bật hơi Plosive Burst (/p/, /t/, /b/)', () => {
    it('Nhận diện chính xác pha nén môi rồi bật mở áp suất (Burst Plosion)', () => {
      let t = 1000;
      // 1. Pha nén môi (Lip Compression): ngậm môi kín trong 120ms
      for (let i = 0; i < 4; i++) {
        t += 30;
        simulator.update(
          { openRatio: 0.02, isMouthClosed: true, lipStretch: 0.1 },
          { rms: 0.02, zcr: 0.05 },
          null,
          t
        );
      }
      expect(simulator.wasMouthClosed).toBe(true);

      // 2. Pha bật mở đột ngột (Sudden Release Burst)
      t += 30;
      const burstRes = simulator.update(
        { openRatio: 0.45, isMouthClosed: false, lipStretch: 0.2 },
        { rms: 0.08, zcr: 0.12 },
        null,
        t
      );

      expect(burstRes.regime).toBe(AirflowRegime.PLOSIVE_BURST);
      expect(burstRes.oralPressure).toBeGreaterThan(200);
      expect(burstRes.airVelocity).toBeGreaterThan(15); // Vận tốc luồng hơi bùng nổ
      expect(burstRes.particleCount).toBeGreaterThan(0);
    });
  });

  describe('3. Khí động học Âm xát Fricative Jet (/s/, /x/) và Âm mũi Nasal Flow (/m/, /n/)', () => {
    it('Phân loại chính xác luồng tia hẹp áp lực cao (Fricative Jet)', () => {
      // Khẩu hình dẹt hẹp, tần số xát cao ZCR > 0.25
      const res = simulator.update(
        { openRatio: 0.20, isMouthClosed: false, lipStretch: 0.55 },
        { rms: 0.05, zcr: 0.32 },
        null,
        1000
      );

      expect(res.regime).toBe(AirflowRegime.FRICATIVE_JET);
      expect(res.airVelocity).toBeGreaterThan(5);
    });

    it('Chuyển hướng luồng khí bốc lên từ cánh mũi khi phát âm mũi (/m/, /n/)', () => {
      // Ngậm môi kín nhưng thanh quản rung (người khiếm thính ngâm âm /m/)
      const dummyLandmarks = new Array(300).fill(null).map(() => ({ x: 0.5, y: 0.5 }));
      dummyLandmarks[48] = { x: 0.46, y: 0.54 };  // Cánh mũi trái
      dummyLandmarks[278] = { x: 0.54, y: 0.54 }; // Cánh mũi phải

      const res = simulator.update(
        { openRatio: 0.01, isMouthClosed: true, lipStretch: 0.0 },
        { rms: 0.04, zcr: 0.05 },
        dummyLandmarks,
        1000
      );

      expect(res.regime).toBe(AirflowRegime.NASAL_FLOW);
      expect(res.particleCount).toBeGreaterThan(0);
      // Hạt phải bắt nguồn từ tọa độ cánh mũi
      const firstParticleX = simulator.particles[0];
      expect(Math.abs(firstParticleX - 0.46) < 0.05 || Math.abs(firstParticleX - 0.54) < 0.05).toBe(true);
    });
  });

  describe('4. Thử tải Bộ nhớ Zero-GC (1000 Bước mô phỏng)', () => {
    it('Vận hành 1000 bước mô phỏng 60 FPS không tăng dung lượng hạt và không rò rỉ', () => {
      let t = 1000;
      const initialCapacity = simulator.particles.length;

      for (let step = 0; step < 1000; step++) {
        t += 16.6;
        const simRms = (step % 20 < 10) ? 0.06 : 0.005;
        simulator.update(
          { openRatio: 0.25, isMouthClosed: false, lipStretch: 0.3 },
          { rms: simRms, zcr: 0.2 },
          null,
          t
        );
      }

      // 1. Số hạt kích hoạt không bao giờ vượt quá trần maxParticles
      expect(simulator.activeParticleCount).toBeLessThanOrEqual(simulator.maxParticles);
      // 2. Mảng TypedArray giữ nguyên độ dài ban đầu (Không reallocation)
      expect(simulator.particles.length).toBe(initialCapacity);
    });
  });

  describe('5. AirflowVisualizer: Kết xuất Đồ họa Canvas 2D', () => {
    it('Kết xuất trơn tru không lỗi trên Canvas 2D', () => {
      const mockCtx = {
        save: vi.fn(),
        restore: vi.fn(),
        beginPath: vi.fn(),
        arc: vi.fn(),
        fill: vi.fn(),
        clearRect: vi.fn(),
        fillStyle: ''
      };
      const mockCanvas = { width: 640, height: 480, getContext: () => mockCtx };

      const visualizer = new AirflowVisualizer(mockCanvas);
      // Giả lập sinh hạt khí động học
      simulator.update(
        { openRatio: 0.4, isMouthClosed: false, lipStretch: 0.2 },
        { rms: 0.06, zcr: 0.1 },
        null,
        1000
      );

      expect(() => visualizer.render(simulator)).not.toThrow();
      expect(mockCtx.arc).toHaveBeenCalled();
      expect(mockCtx.fill).toHaveBeenCalled();

      visualizer.clear();
      expect(mockCtx.clearRect).toHaveBeenCalled();
    });
  });
});
