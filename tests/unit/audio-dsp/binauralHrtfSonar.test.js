import { describe, it, expect, beforeEach } from 'vitest';
import {
  BinauralHrtfSonar,
  DEFAULT_HEAD_RADIUS_M,
  SPEED_OF_SOUND
} from '@/blind/binauralHrtfSonar.js';

describe('BinauralHrtfSonar (Woodworth-Schlosberg 3D Binaural HRTF Sonar)', () => {
  let sonar;

  beforeEach(() => {
    sonar = new BinauralHrtfSonar({
      headRadiusM: DEFAULT_HEAD_RADIUS_M,
      baseFreqHz: 880,
      volume: 0.3
    });
  });

  describe('1. Mô hình Thời gian Trễ Liên nhĩ (ITD - Woodworth-Schlosberg)', () => {
    it('Độ trễ ITD bằng 0 khi vật thể nằm chính giữa trung tâm (Azimuth = 0)', () => {
      const itd = sonar.computeItd(0);
      expect(itd.leftDelaySec).toBe(0);
      expect(itd.rightDelaySec).toBe(0);
      expect(itd.deltaItdSec).toBe(0);
    });

    it('Khi vật thể ở bên phải, tai trái bị trễ tương ứng với góc lệch', () => {
      const azimuthRight = Math.PI / 4; // 45 độ lệch phải
      const itd = sonar.computeItd(azimuthRight);

      expect(itd.rightDelaySec).toBe(0); // Đến tai phải trước
      expect(itd.leftDelaySec).toBeGreaterThan(0.0002); // Tai trái trễ > 0.2ms
      expect(itd.leftDelaySec).toBeLessThan(0.0007);
    });

    it('Đạt trần độ trễ cực đại ~0.655ms tại góc 90 độ (Azimuth = PI/2)', () => {
      const maxItd = sonar.computeItd(Math.PI / 2);
      // tau_max = (0.0875 / 343) * (1 + PI/2) ~ 0.000655s
      expect(maxItd.leftDelaySec).toBeCloseTo(0.000655, 4);
    });

    it('Đối xứng chuẩn xác khi vật thể lệch sang bên trái (Azimuth = -PI/4)', () => {
      const itd = sonar.computeItd(-Math.PI / 4);
      expect(itd.leftDelaySec).toBe(0); // Đến tai trái trước
      expect(itd.rightDelaySec).toBeGreaterThan(0.0002);
    });
  });

  describe('2. Chênh lệch Mức âm Liên nhĩ & Bóng đổ Đầu (ILD - Head Shadow Effect)', () => {
    it('Âm lượng cân bằng tuyệt đối khi vật thể ở trung tâm', () => {
      const ild = sonar.computeIld(0);
      expect(ild.leftGain).toBe(1.0);
      expect(ild.rightGain).toBe(1.0);
      expect(ild.leftCutoffHz).toBe(20000);
      expect(ild.rightCutoffHz).toBe(20000);
    });

    it('Suy giảm âm lượng và tần số cao ở tai xa khi vật thể lệch sang một bên', () => {
      const ildRight = sonar.computeIld(Math.PI / 3); // 60 độ lệch phải
      // Tai phải gần: gain = 1.0
      expect(ildRight.rightGain).toBe(1.0);
      // Tai trái xa: gain giảm và tần số cắt bị nén
      expect(ildRight.leftGain).toBeLessThan(0.70);
      expect(ildRight.leftCutoffHz).toBeLessThan(10000);
    });
  });

  describe('3. Vết lõm Quang phổ Vành tai (Pinna Elevation Notch - Độ cao)', () => {
    it('Tần số notch ở ngang tầm mắt (Elevation = 0) xấp xỉ 7200Hz', () => {
      const notch = sonar.computeElevationNotchHz(0);
      expect(notch).toBe(7200);
    });

    it('Vật cản trên cao (cành cây nhô, bảng hiệu) có tần số notch dịch lên dải cao > 8000Hz', () => {
      const notchHigh = sonar.computeElevationNotchHz((30 * Math.PI) / 180);
      expect(notchHigh).toBeGreaterThan(8000);
      expect(notchHigh).toBeLessThanOrEqual(9200);
    });

    it('Vật cản dưới thấp (bậc thềm, gờ giảm tốc) có tần số notch dịch xuống dải thấp < 6500Hz', () => {
      const notchLow = sonar.computeElevationNotchHz((-25 * Math.PI) / 180);
      expect(notchLow).toBeLessThan(6500);
      expect(notchLow).toBeGreaterThanOrEqual(5400);
    });
  });

  describe('4. Hiệu ứng Doppler & Nhịp xung Định vị theo Khoảng cách', () => {
    it('Tăng tần số Doppler trượt dốc khi thời gian va chạm TTC ngắn cận kề', () => {
      const safeFreq = sonar.computeDopplerFrequency(null);
      expect(safeFreq).toBe(880);

      const dangerFreq = sonar.computeDopplerFrequency(0.5); // TTC 0.5s
      expect(dangerFreq).toBeGreaterThan(1150);
      expect(dangerFreq).toBeLessThanOrEqual(1360);
    });

    it('Chu kỳ xung ping dồn dập ở cự ly gần và giãn cách ở cự ly xa', () => {
      const intervalClose = sonar.computePulseInterval(0.5);
      const intervalFar = sonar.computePulseInterval(3.0);

      expect(intervalClose).toBeLessThan(intervalFar);
      expect(intervalClose).toBeLessThanOrEqual(300);
      expect(intervalFar).toBeGreaterThanOrEqual(1000);
    });
  });

  describe('5. Điều chỉnh Nhân trắc học Cá nhân hóa (Anthropometric Customization)', () => {
    it('Cập nhật bán kính đầu chính xác từ khoảng cách 2 tai của FaceMesh', () => {
      sonar.setAnthropometricHeadSize(0.14); // 14cm
      expect(sonar.headRadiusM).toBeCloseTo(0.07, 3);
    });

    it('Từ chối các giá trị phi lý (< 5cm hoặc > 16cm)', () => {
      sonar.setAnthropometricHeadSize(0.30); // 30cm (phi lý)
      expect(sonar.headRadiusM).toBe(DEFAULT_HEAD_RADIUS_M);
    });
  });
});
