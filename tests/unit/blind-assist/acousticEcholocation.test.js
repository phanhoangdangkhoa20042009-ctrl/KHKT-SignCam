import { describe, it, expect, beforeEach } from 'vitest';
import { AcousticEcholocationSonar } from '@/blind/acousticEcholocation.js';

describe('IDEA-02: In-Air Acoustic FMCW Echolocation Sonar (Phản xạ Sóng âm Không gian)', () => {
  let sonar;

  beforeEach(() => {
    sonar = new AcousticEcholocationSonar({
      sampleRate: 44100,
      chirpStartFreq: 18500,
      chirpEndFreq: 21000,
      chirpDurationSec: 0.020,
      minDistanceM: 0.4,
      maxDistanceM: 2.8
    });
  });

  describe('1. Đặc tính Sóng FMCW Chirp & Khử sốc Loa (Speaker Pop Suppression)', () => {
    it('Tạo xung quét tần tuyến tính với độ dài mẫu chính xác', () => {
      const chirp = sonar.getReferenceChirp();
      // 0.02s * 44100 = 882 mẫu
      expect(chirp.length).toBe(882);
      // Hai đầu biên được làm mịn (Tukey/Hann Windowed) sát 0 để chống tiếng bụp ở màng loa
      expect(Math.abs(chirp[0])).toBeLessThan(0.01);
      expect(Math.abs(chirp[chirp.length - 1])).toBeLessThan(0.01);
      // Năng lượng trung tâm đạt đỉnh
      const mid = Math.floor(chirp.length / 2);
      expect(Math.abs(chirp[mid])).toBeGreaterThan(0.2);
    });
  });

  describe('2. Đo đạc Khoảng cách Phản xạ Sóng âm (Đạt chuẩn Sai số < 15%)', () => {
    it('Phát hiện chính xác vật cản ở cự ly gần 0.6m (Sai số < 10%)', () => {
      const targetDist = 0.6;
      const rxSignal = sonar.generateSyntheticEcho(targetDist, 20); // SNR = 20dB
      const res = sonar.processEcho(rxSignal);

      expect(res.distanceM).not.toBeNull();
      expect(res.confidence).toBeGreaterThan(0.25);
      const errorPct = (Math.abs(res.distanceM - targetDist) / targetDist) * 100;
      expect(errorPct).toBeLessThan(10.0); // Chuẩn Bắc Đẩu < 15%
    });

    it('Phát hiện chính xác vật cản ở cự ly 1.0m (Mô phỏng cửa kính/gờ tường)', () => {
      const targetDist = 1.0;
      const rxSignal = sonar.generateSyntheticEcho(targetDist, 25);
      const res = sonar.processEcho(rxSignal);

      expect(res.distanceM).not.toBeNull();
      expect(res.confidence).toBeGreaterThan(0.3);
      const errorPct = (Math.abs(res.distanceM - targetDist) / targetDist) * 100;
      expect(errorPct).toBeLessThan(8.0);
    });

    it('Phát hiện chính xác vật cản ở cự ly xa 1.8m trong hành lang', () => {
      const targetDist = 1.8;
      const rxSignal = sonar.generateSyntheticEcho(targetDist, 25);
      const res = sonar.processEcho(rxSignal);

      expect(res.distanceM).not.toBeNull();
      const errorPct = (Math.abs(res.distanceM - targetDist) / targetDist) * 100;
      expect(errorPct).toBeLessThan(12.0);
    });
  });

  describe('3. Khả năng Chống nhiễu & Điểm kỳ dị Tín hiệu (Noise Immunity & Chaos)', () => {
    it('Tín hiệu chỉ toàn tiếng ồn ngẫu nhiên KHÔNG được kích hoạt báo động khoảng cách giả', () => {
      // 2000 mẫu nhiễu trắng ngẫu nhiên không có tiếng vọng
      const pureNoise = new Float32Array(2000);
      for (let i = 0; i < 2000; i++) pureNoise[i] = (Math.random() - 0.5) * 0.2;

      const res = sonar.processEcho(pureNoise);
      expect(res.distanceM).toBeNull();
      expect(res.confidence).toBeLessThan(0.18);
    });

    it('Xử lý an toàn khi mảng tín hiệu thu rỗng, quá ngắn hoặc null', () => {
      expect(sonar.processEcho(null).distanceM).toBeNull();
      expect(sonar.processEcho(new Float32Array(100)).distanceM).toBeNull();
    });
  });

  describe('4. Hiệu năng Tính toán Thời gian Thực trên CPU', () => {
    it('Xử lý 50 lần tính tương quan chéo liên tiếp mất dưới 250ms (< 5ms/lần)', () => {
      const rxSignal = sonar.generateSyntheticEcho(1.2, 20);
      const t0 = performance.now();

      for (let i = 0; i < 50; i++) {
        sonar.processEcho(rxSignal);
      }

      const elapsedMs = performance.now() - t0;
      expect(elapsedMs).toBeLessThan(250);
    });
  });
});
