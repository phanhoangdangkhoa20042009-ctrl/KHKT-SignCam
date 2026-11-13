/**
 * AdaptiveBudgetController: Bộ điều phối tải trọng thích ứng thời gian thực (Zero-Lag 60 FPS Scheduler)
 * 
 * Mục tiêu cốt lõi:
 * 1. Đảm bảo SignCam duy trì TUYỆT ĐỐI tốc độ hiển thị 60 FPS (ngân sách 16.66ms/frame) trên mọi thiết bị,
 *    kể cả điện thoại Android giá rẻ, máy tính bảng học đường cấu hình thấp hoặc khi thiết bị bị quá nhiệt (Thermal Throttling).
 * 2. Phân cấp mức độ khẩn cấp của các tác vụ (Urgency Tiering):
 *    - TIER 0 (Bất biến - 60Hz): Tránh va chạm thời gian thực (Looming Obstacle Avoidance), làm mượt khung xương (One-Euro Filter).
 *    - TIER 1 (Quan trọng - 30-60Hz): DTW Gesture Classification, Beam Search Decoder, Pha động học cử chỉ (Kinematic Phase).
 *    - TIER 2 (Thứ cấp - 20-30Hz): Facial Action Units (AU1, AU4, AU12 biểu cảm), Phân tích cảm xúc ngữ điệu (Affective Prosody).
 *    - TIER 3 (Thích ứng - 10-15Hz): Quét vạch qua đường (Crosswalk Zebra Scanner), Tăng cường tương phản đêm (Retinex).
 *    - TIER 4 (Theo yêu cầu - 5-8Hz): Nhận diện chữ số phòng & tuyến xe buýt (Signage OCR), Đọc mệnh giá tiền (Currency Detector).
 * 3. Thuật toán điều phối:
 *    - Ước lượng độ trễ frame EMA (Exponential Moving Average) và độ phân tán dao động (Jitter Variance).
 *    - Tự động chuyển đổi giữa 3 chế độ: OPTIMAL (< 10ms), THROTTLED (10 - 13.5ms), CRITICAL_CONSERVE (> 13.5ms).
 * 4. Chuẩn mực: Zero-GC hot path (100% không cấp phát đối tượng trên vòng lặp requestAnimationFrame).
 */

export const BudgetState = {
  OPTIMAL: 'OPTIMAL',                     // Rất mượt (< 10ms): Chạy 100% tất cả module ở tần số cao nhất
  THROTTLED: 'THROTTLED',                 // Tải trung bình (10ms - 13.5ms): Đan xen module thứ cấp (Interleaving)
  CRITICAL_CONSERVE: 'CRITICAL_CONSERVE'  // Tải nặng (> 13.5ms): Khóa module nền, ưu tiên an toàn sinh mạng và 60 FPS
};

export const TaskPriority = {
  SAFETY_CRITICAL: 'SAFETY_CRITICAL', // TTC Avoidance, Emergency Sound
  GESTURE_CORE: 'GESTURE_CORE',       // Hand smoother, Phase Machine
  PROSODY_AU: 'PROSODY_AU',           // Facial expressions AU1..AU25
  CROSSWALK_SCAN: 'CROSSWALK_SCAN',   // Zebra road striping
  SIGNAGE_OCR: 'SIGNAGE_OCR',         // Public sign and room OCR
  RETINEX_NIGHT: 'RETINEX_NIGHT'      // Night vision enhancement
};

// Chu kỳ khung hình cho từng module theo trạng thái tải (Frame Cadence Table)
const CADENCE_TABLE = {
  [BudgetState.OPTIMAL]: {
    [TaskPriority.SAFETY_CRITICAL]: 1,
    [TaskPriority.GESTURE_CORE]: 1,
    [TaskPriority.PROSODY_AU]: 1,
    [TaskPriority.CROSSWALK_SCAN]: 1,
    [TaskPriority.SIGNAGE_OCR]: 2,
    [TaskPriority.RETINEX_NIGHT]: 1
  },
  [BudgetState.THROTTLED]: {
    [TaskPriority.SAFETY_CRITICAL]: 1,
    [TaskPriority.GESTURE_CORE]: 1,
    [TaskPriority.PROSODY_AU]: 2,
    [TaskPriority.CROSSWALK_SCAN]: 2,
    [TaskPriority.SIGNAGE_OCR]: 4,
    [TaskPriority.RETINEX_NIGHT]: 2
  },
  [BudgetState.CRITICAL_CONSERVE]: {
    [TaskPriority.SAFETY_CRITICAL]: 1,
    [TaskPriority.GESTURE_CORE]: 1,
    [TaskPriority.PROSODY_AU]: 3,
    [TaskPriority.CROSSWALK_SCAN]: 4,
    [TaskPriority.SIGNAGE_OCR]: 8,
    [TaskPriority.RETINEX_NIGHT]: 3
  }
};

export class AdaptiveBudgetController {
  /**
   * @param {Object} [options]
   * @param {number} [options.targetBudgetMs=16.66] - Ngân sách tối đa 1 khung hình 60 FPS (ms)
   * @param {number} [options.throttleThresholdMs=10.0] - Ngưỡng bắt đầu giãn tải (ms)
   * @param {number} [options.criticalThresholdMs=13.5] - Ngưỡng cảnh báo nguy hiểm tụt frame (ms)
   * @param {number} [options.alpha=0.15] - Hệ số làm mịn EMA
   */
  constructor(options = {}) {
    this.targetBudgetMs = options.targetBudgetMs || 16.66;
    this.throttleThresholdMs = options.throttleThresholdMs || 10.0;
    this.criticalThresholdMs = options.criticalThresholdMs || 13.5;
    this.alpha = options.alpha || 0.15;

    this.frameIndex = 0;
    this.frameStartTime = 0;
    this.avgLatencyMs = 6.0;
    this.varianceLatencyMs = 1.0;
    this.overBudgetCount = 0;
    this.totalFramesCount = 0;
    this.currentState = BudgetState.OPTIMAL;
  }

  /**
   * Bắt đầu một khung hình mới (gọi ở đầu requestAnimationFrame)
   * @param {number} [timestamp]
   */
  startFrame(timestamp = performance.now()) {
    this.frameStartTime = timestamp;
    this.frameIndex++;
    this.totalFramesCount++;
  }

  /**
   * Kết thúc khung hình và tính toán lại thống kê tải (gọi ở cuối requestAnimationFrame)
   * @param {number} [timestamp]
   * @returns {number} Thời gian xử lý của frame này (ms)
   */
  endFrame(timestamp = performance.now()) {
    const elapsed = Math.max(0.01, timestamp - this.frameStartTime);

    // Cập nhật EMA và phương sai trượt
    const delta = elapsed - this.avgLatencyMs;
    this.avgLatencyMs += this.alpha * delta;
    this.varianceLatencyMs = (1.0 - this.alpha) * this.varianceLatencyMs + this.alpha * (delta * delta);

    if (elapsed > this.targetBudgetMs) {
      this.overBudgetCount++;
    }

    // Điều chỉnh trạng thái tải
    if (this.avgLatencyMs > this.criticalThresholdMs) {
      this.currentState = BudgetState.CRITICAL_CONSERVE;
    } else if (this.avgLatencyMs > this.throttleThresholdMs) {
      this.currentState = BudgetState.THROTTLED;
    } else if (this.avgLatencyMs < this.throttleThresholdMs - 1.5) {
      this.currentState = BudgetState.OPTIMAL;
    }

    return elapsed;
  }

  /**
   * Quyết định xem module có nên chạy trong frame hiện tại hay không (O(1), Zero-GC)
   * @param {string} taskPriority - Giá trị từ TaskPriority
   * @returns {boolean}
   */
  shouldRun(taskPriority) {
    const stateCadence = CADENCE_TABLE[this.currentState];
    const cadence = (stateCadence && stateCadence[taskPriority]) || 1;

    if (cadence <= 1) return true;
    return (this.frameIndex % cadence) === 0;
  }

  /**
   * Lấy cấu hình và chỉ số hiệu năng hiện thời
   * @returns {{
   *   state: string,
   *   avgLatencyMs: number,
   *   jitterMs: number,
   *   fpsEstimate: number,
   *   overBudgetRatio: number,
   *   totalFrames: number
   * }}
   */
  getPerformanceProfile() {
    const jitterMs = Math.sqrt(Math.max(0, this.varianceLatencyMs));
    const fpsEstimate = this.avgLatencyMs > 0 ? Math.min(60, Math.round(1000 / Math.max(16.66, this.avgLatencyMs))) : 60;
    const overBudgetRatio = this.totalFramesCount > 0 ? (this.overBudgetCount / this.totalFramesCount) : 0;

    return {
      state: this.currentState,
      avgLatencyMs: parseFloat(this.avgLatencyMs.toFixed(2)),
      jitterMs: parseFloat(jitterMs.toFixed(2)),
      fpsEstimate,
      overBudgetRatio: parseFloat(overBudgetRatio.toFixed(3)),
      totalFrames: this.totalFramesCount
    };
  }

  /**
   * Đặt lại trạng thái bộ điều phối
   */
  reset() {
    this.frameIndex = 0;
    this.frameStartTime = 0;
    this.avgLatencyMs = 6.0;
    this.varianceLatencyMs = 1.0;
    this.overBudgetCount = 0;
    this.totalFramesCount = 0;
    this.currentState = BudgetState.OPTIMAL;
  }
}
