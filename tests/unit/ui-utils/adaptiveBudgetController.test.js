import { describe, it, expect, beforeEach } from 'vitest';
import {
  AdaptiveBudgetController,
  BudgetState,
  TaskPriority
} from '@/utils/adaptiveBudgetController.js';

describe('AdaptiveBudgetController (Bộ điều phối tải trọng thích ứng thời gian thực 60 FPS)', () => {
  let controller;

  beforeEach(() => {
    controller = new AdaptiveBudgetController({
      targetBudgetMs: 16.66,
      throttleThresholdMs: 10.0,
      criticalThresholdMs: 13.5,
      alpha: 0.2
    });
  });

  describe('1. Khởi tạo & Trạng thái tải tối ưu (OPTIMAL)', () => {
    it('khởi tạo mặc định ở trạng thái OPTIMAL', () => {
      const profile = controller.getPerformanceProfile();
      expect(profile.state).toBe(BudgetState.OPTIMAL);
      expect(profile.avgLatencyMs).toBeLessThan(10.0);
    });

    it('trong trạng thái OPTIMAL, tất cả các tác vụ cốt lõi đều được phép chạy mỗi frame (Cadence = 1)', () => {
      controller.startFrame(100);
      controller.endFrame(105); // 5ms (rất nhẹ)

      expect(controller.shouldRun(TaskPriority.SAFETY_CRITICAL)).toBe(true);
      expect(controller.shouldRun(TaskPriority.GESTURE_CORE)).toBe(true);
      expect(controller.shouldRun(TaskPriority.PROSODY_AU)).toBe(true);
      expect(controller.shouldRun(TaskPriority.CROSSWALK_SCAN)).toBe(true);
      expect(controller.shouldRun(TaskPriority.RETINEX_NIGHT)).toBe(true);
    });
  });

  describe('2. Chuyển dịch trạng thái khi tải tăng (THROTTLED & CRITICAL_CONSERVE)', () => {
    it('chuyển sang THROTTLED khi thời gian frame tăng lên 11-12ms, tự động đan xen các tác vụ phụ', () => {
      // Giả lập 15 frame tải trung bình 11.5ms
      for (let i = 0; i < 15; i++) {
        controller.startFrame(i * 16.66);
        controller.endFrame(i * 16.66 + 11.5);
      }

      const profile = controller.getPerformanceProfile();
      expect(profile.state).toBe(BudgetState.THROTTLED);

      // SAFETY_CRITICAL và GESTURE_CORE BẮT BUỘC luôn chạy ở cadence = 1 (100% frame)
      for (let f = 0; f < 6; f++) {
        controller.startFrame(1000 + f * 16.66);
        expect(controller.shouldRun(TaskPriority.SAFETY_CRITICAL)).toBe(true);
        expect(controller.shouldRun(TaskPriority.GESTURE_CORE)).toBe(true);
        controller.endFrame(1000 + f * 16.66 + 11.5);
      }

      // PROSODY_AU và CROSSWALK_SCAN chạy xen kẽ 1 frame chạy, 1 frame nghỉ (Cadence = 2)
      const prosodyRuns = [];
      for (let f = 0; f < 6; f++) {
        controller.startFrame(2000 + f * 16.66);
        prosodyRuns.push(controller.shouldRun(TaskPriority.PROSODY_AU));
        controller.endFrame(2000 + f * 16.66 + 11.5);
      }
      expect(prosodyRuns.filter(r => r === true).length).toBe(3);
      expect(prosodyRuns.filter(r => r === false).length).toBe(3);
      expect(prosodyRuns[0]).not.toBe(prosodyRuns[1]);
      expect(prosodyRuns[1]).not.toBe(prosodyRuns[2]);
    });

    it('chuyển sang CRITICAL_CONSERVE khi tải nặng > 14ms để cứu vãn tốc độ khung hình 60 FPS', () => {
      // Giả lập 20 frame tải rất nặng 15.0ms (gần sát trần 16.66ms)
      for (let i = 0; i < 20; i++) {
        controller.startFrame(i * 16.66);
        controller.endFrame(i * 16.66 + 15.0);
      }

      const profile = controller.getPerformanceProfile();
      expect(profile.state).toBe(BudgetState.CRITICAL_CONSERVE);

      // Dù máy rất lag, nhiệm vụ an toàn sinh mạng (TTC Tránh va chạm) VẪN PHẢI CHẠY 100%
      expect(controller.shouldRun(TaskPriority.SAFETY_CRITICAL)).toBe(true);

      // Các tác vụ nặng như OCR biển báo giãn tải ra mỗi 8 frame mới chạy 1 lần (Cadence = 8)
      const ocrRuns = [];
      for (let f = 0; f < 16; f++) {
        controller.startFrame(3000 + f * 16.66);
        ocrRuns.push(controller.shouldRun(TaskPriority.SIGNAGE_OCR));
        controller.endFrame(3000 + f * 16.66 + 15.0);
      }
      const runCount = ocrRuns.filter(r => r === true).length;
      expect(runCount).toBe(2); // Chỉ chạy đúng 2 lần trong 16 frame
    });
  });

  describe('3. Khả năng tự phục hồi (Hysteresis Recovery)', () => {
    it('khi tải máy giảm về mức nhẹ (< 8.5ms), tự động phục hồi về OPTIMAL mà không dao động rung lắc', () => {
      // Đầu tiên đẩy lên THROTTLED
      for (let i = 0; i < 15; i++) {
        controller.startFrame(i * 16.66);
        controller.endFrame(i * 16.66 + 12.0);
      }
      expect(controller.getPerformanceProfile().state).toBe(BudgetState.THROTTLED);

      // Tải giảm xuống còn 4ms (máy mát lại)
      for (let i = 0; i < 20; i++) {
        controller.startFrame(1000 + i * 16.66);
        controller.endFrame(1000 + i * 16.66 + 4.0);
      }

      expect(controller.getPerformanceProfile().state).toBe(BudgetState.OPTIMAL);
      expect(controller.getPerformanceProfile().avgLatencyMs).toBeLessThan(7.0);
    });
  });

  describe('4. Độ bền Zero-GC & Đo đạc Jitter', () => {
    it('tính toán phương sai dao động (Jitter) và tỷ lệ vượt ngân sách chính xác', () => {
      for (let i = 0; i < 100; i++) {
        controller.startFrame(i * 16.66);
        // Cố tình tạo 3 frame vượt ngân sách 16.66ms
        const latency = (i % 30 === 0) ? 18.5 : 7.0;
        controller.endFrame(i * 16.66 + latency);
      }

      const profile = controller.getPerformanceProfile();
      expect(profile.totalFrames).toBe(100);
      expect(profile.overBudgetRatio).toBeGreaterThan(0.01);
      expect(profile.jitterMs).toBeGreaterThan(0);
      expect(profile.fpsEstimate).toBe(60);
    });
  });
});
