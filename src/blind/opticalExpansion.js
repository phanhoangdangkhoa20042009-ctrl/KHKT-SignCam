/**
 * Optical Expansion Looming & Time-to-Collision (TTC) Engine
 * 
 * Ước tính Thời gian tới va chạm (Time-to-Collision - TTC) dựa trên Thuyết giãn nở quang học của Lee (1976).
 * Độc lập với tiêu cự camera và kích thước vật thể thực tế (Zero-Hardware Calibrated):
 * tau = theta / dot{theta} = 2 * A(t) / (dA / dt)
 * 
 * Ứng dụng:
 * - Cảnh báo khẩn cấp cho người khiếm thị khi có xe cộ, người đi bộ hoặc chướng ngại vật lao nhanh về phía người dùng.
 * - Kích hoạt rung Haptic khẩn cấp khi TTC < 1.5 giây.
 * - Kháng hoàn toàn hiện tượng số âm (vật thể đang lùi ra xa hoặc người dùng đi giật lùi).
 */

export class OpticalExpansionTracker {
  /**
   * @param {Object} options
   * @param {number} [options.historySize=10] - Số frame lưu trữ để làm mịn đạo hàm (10 frames ~ 166ms)
   * @param {number} [options.criticalTtcSec=1.5] - Ngưỡng TTC nguy hiểm báo động đỏ (giây)
   * @param {number} [options.warningTtcSec=3.0] - Ngưỡng TTC cảnh báo vàng (giây)
   * @param {number} [options.minExpansionRate=0.04] - Tốc độ giãn nở diện tích tối thiểu/giây để tính looming
   */
  constructor(options = {}) {
    this.historySize = options.historySize || 10;
    this.criticalTtcSec = options.criticalTtcSec || 1.5;
    this.warningTtcSec = options.warningTtcSec || 3.0;
    this.minExpansionRate = options.minExpansionRate || 0.04;

    // Bộ nhớ đệm lịch sử theo dõi
    // Map từ trackId -> { timestamps: Float64Array, areas: Float32Array, head: number, count: number }
    this.tracks = new Map();
  }

  /**
   * Xóa lịch sử các track cũ không còn xuất hiện
   */
  clear() {
    this.tracks.clear();
  }

  /**
   * Cập nhật frame mới cho một vật thể xác định
   * @param {string|number} trackId - Định danh vật thể
   * @param {{ x: number, y: number, w: number, h: number }} box - Tọa độ chuẩn hóa [0..1]
   * @param {number} timestamp - Thời gian frame (ms)
   * @returns {{
   *   trackId: string|number,
   *   ttcSeconds: number|null,
   *   isLooming: boolean,
   *   threatLevel: 'SAFE' | 'WARNING' | 'CRITICAL',
   *   expansionRate: number,
   *   area: number
   * }}
   */
  updateTrack(trackId, box, timestamp = performance.now()) {
    if (!box || box.w <= 0 || box.h <= 0) {
      return {
        trackId,
        ttcSeconds: null,
        isLooming: false,
        threatLevel: 'SAFE',
        expansionRate: 0,
        area: 0
      };
    }

    const area = box.w * box.h;

    let track = this.tracks.get(trackId);
    if (!track) {
      track = {
        timestamps: new Float64Array(this.historySize),
        areas: new Float32Array(this.historySize),
        head: 0,
        count: 0
      };
      this.tracks.set(trackId, track);
    }

    // Ghi nhận mẫu mới vào ring buffer
    const idx = track.head;
    track.timestamps[idx] = timestamp;
    track.areas[idx] = area;
    track.head = (track.head + 1) % this.historySize;
    if (track.count < this.historySize) {
      track.count++;
    }

    // Cần tối thiểu 4 frames để tính đạo hàm thời gian ổn định
    if (track.count < 4) {
      return {
        trackId,
        ttcSeconds: null,
        isLooming: false,
        threatLevel: 'SAFE',
        expansionRate: 0,
        area: parseFloat(area.toFixed(4))
      };
    }

    // Tính tốc độ giãn nở quang học qua hồi quy tuyến tính dA/dt
    // Sử dụng căn bậc hai của diện tích (linear scale r = sqrt(A) tỉ lệ thuận với góc thị giác theta)
    const n = track.count;
    let sumT = 0;
    let sumR = 0;
    let sumTT = 0;
    let sumTR = 0;

    const startIdx = (track.count < this.historySize) ? 0 : track.head;
    const t0 = track.timestamps[startIdx];

    for (let i = 0; i < n; i++) {
      const pos = (startIdx + i) % this.historySize;
      const tSec = (track.timestamps[pos] - t0) / 1000.0; // Đổi sang giây
      const r = Math.sqrt(Math.max(1e-6, track.areas[pos]));

      sumT += tSec;
      sumR += r;
      sumTT += tSec * tSec;
      sumTR += tSec * r;
    }

    const denom = n * sumTT - sumT * sumT;
    if (Math.abs(denom) < 1e-8) {
      return {
        trackId,
        ttcSeconds: null,
        isLooming: false,
        threatLevel: 'SAFE',
        expansionRate: 0,
        area: parseFloat(area.toFixed(4))
      };
    }

    // dr/dt: Tốc độ giãn nở kích thước tuyến tính trên ảnh theo thời gian (1/s)
    const dr_dt = (n * sumTR - sumT * sumR) / denom;
    const currentR = Math.sqrt(area);

    // Vật thể đang lao đến khi dr/dt > 0
    const isLooming = dr_dt > this.minExpansionRate;
    let ttc = null;
    let threatLevel = 'SAFE';

    if (isLooming) {
      // Định luật Lee: tau = r / (dr/dt)
      ttc = currentR / dr_dt;

      if (ttc <= this.criticalTtcSec) {
        threatLevel = 'CRITICAL';
      } else if (ttc <= this.warningTtcSec) {
        threatLevel = 'WARNING';
      }
    }

    return {
      trackId,
      ttcSeconds: ttc !== null ? parseFloat(ttc.toFixed(2)) : null,
      isLooming,
      threatLevel,
      expansionRate: parseFloat(dr_dt.toFixed(4)),
      area: parseFloat(area.toFixed(4))
    };
  }
}
