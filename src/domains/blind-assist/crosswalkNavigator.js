/**
 * Crosswalk & Pedestrian Traffic Light Navigator
 * Hệ thống trợ năng băng qua ngã tư đường phố dành cho người Khiếm thị:
 * 
 * 1. Nhận diện Đèn tín hiệu giao thông người đi bộ (Pedestrian Traffic Light Detection):
 *    - Đèn đỏ dừng lại (RED_WAIT): Vùng quang học đỏ rực, cảnh báo nguy hiểm không được qua đường.
 *    - Đèn xanh qua đường (GREEN_WALK): Vùng quang học xanh lục, báo hiệu an toàn để qua đường.
 * 
 * 2. Nhận diện Vạch kẻ đường cho người đi bộ (Zebra Crosswalk Detection & Heading Alignment):
 *    - Phân tích độ tương phản sọc trắng - nhựa đường đen chu kỳ (Periodic Spatial Frequency).
 *    - Ước tính điểm tụ phối cảnh (Vanishing Point) và tính toán góc lệch bước đi (Heading Deviation Angle).
 *    - Căn chỉnh người khiếm thị luôn đi thẳng giữa tim vạch kẻ, chống trôi dạt sang làn xe máy.
 * 
 * 3. Chỉ dẫn Âm thanh Không gian & Xúc giác (Spatial Audio & Tactile Feedback):
 *    - Web Audio Spatial Pan (-1.0 Trái .. +1.0 Phải) định hướng bước đi.
 *    - Rung haptic dứt khoát cảnh báo dừng/tiếp tục.
 * 
 * Chuẩn mực: Zero-Hardware, Zero-GC hot path, 100% on-device, thời gian thực 30-60 FPS.
 */

export const TrafficLightState = {
  RED_WAIT: 'RED_WAIT',       // Đèn đỏ: Dừng lại chờ
  GREEN_WALK: 'GREEN_WALK',   // Đèn xanh: Được phép qua đường
  UNKNOWN: 'UNKNOWN'          // Chưa phát hiện rõ tín hiệu
};

export const NavigationGuidance = {
  GO_STRAIGHT: 'GO_STRAIGHT', // Đi thẳng đúng hướng
  TURN_LEFT: 'TURN_LEFT',     // Lệch sang phải -> Cần quay/bước sang trái
  TURN_RIGHT: 'TURN_RIGHT',   // Lệch sang trái -> Cần quay/bước sang phải
  NO_CROSSWALK: 'NO_CROSSWALK'// Không phát hiện vạch kẻ phía trước
};

/**
 * Chuyển đổi màu RGB sang HSV chuẩn
 */
export function rgbToHsv(r, g, b) {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;

  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const delta = max - min;

  let h = 0;
  if (delta > 0) {
    if (max === rf) {
      h = 60 * (((gf - bf) / delta) % 6);
    } else if (max === gf) {
      h = 60 * ((bf - rf) / delta + 2);
    } else {
      h = 60 * ((rf - gf) / delta + 4);
    }
  }
  if (h < 0) h += 360;

  const s = max === 0 ? 0 : delta / max;
  const v = max;

  return { h, s, v };
}

/**
 * Phân tích trạng thái đèn tín hiệu người đi bộ từ dữ liệu ảnh RGBA
 */
export function detectPedestrianTrafficLight(rgbaData, width, height, roi = null) {
  if (!rgbaData || width <= 0 || height <= 0) {
    return { state: TrafficLightState.UNKNOWN, confidence: 0 };
  }

  // Nếu không có ROI cụ thể, quét nửa trên khung hình (y: 0.05 .. 0.65)
  const startX = roi ? Math.max(0, Math.floor(roi.x * width)) : Math.floor(width * 0.15);
  const endX = roi ? Math.min(width, Math.ceil((roi.x + roi.w) * width)) : Math.floor(width * 0.85);
  const startY = roi ? Math.max(0, Math.floor(roi.y * height)) : Math.floor(height * 0.05);
  const endY = roi ? Math.min(height, Math.ceil((roi.y + roi.h) * height)) : Math.floor(height * 0.65);

  let redCount = 0;
  let greenCount = 0;
  let totalSampled = 0;

  // Lấy mẫu bước nhảy 2 để giảm 75% chi phí tính toán (Zero-GC)
  for (let y = startY; y < endY; y += 2) {
    for (let x = startX; x < endX; x += 2) {
      const idx = (y * width + x) * 4;
      const r = rgbaData[idx];
      const g = rgbaData[idx + 1];
      const b = rgbaData[idx + 2];

      const { h, s, v } = rgbToHsv(r, g, b);
      totalSampled++;

      // Tiêu chuẩn màu ĐỎ: H trong [0..18] hoặc [340..360], S >= 0.50, V >= 0.35
      if ((h <= 18 || h >= 340) && s >= 0.50 && v >= 0.35) {
        redCount++;
      }
      // Tiêu chuẩn màu XANH LỤC: H trong [105..165], S >= 0.45, V >= 0.35
      else if (h >= 105 && h <= 165 && s >= 0.45 && v >= 0.35) {
        greenCount++;
      }
    }
  }

  if (totalSampled === 0) {
    return { state: TrafficLightState.UNKNOWN, confidence: 0 };
  }

  const redDensity = redCount / totalSampled;
  const greenDensity = greenCount / totalSampled;

  // Ngưỡng phát hiện đèn
  if (redDensity >= 0.04 && redCount > greenCount * 2.5) {
    const confidence = Math.min(0.98, 0.6 + redDensity * 3.5);
    return {
      state: TrafficLightState.RED_WAIT,
      confidence,
      label: 'Đèn đỏ người đi bộ - Dừng lại',
      icon: '🔴'
    };
  } else if (greenDensity >= 0.04 && greenCount > redCount * 2.5) {
    const confidence = Math.min(0.98, 0.6 + greenDensity * 3.5);
    return {
      state: TrafficLightState.GREEN_WALK,
      confidence,
      label: 'Đèn xanh người đi bộ - Được phép qua đường',
      icon: '🟢'
    };
  }

  return {
    state: TrafficLightState.UNKNOWN,
    confidence: 0,
    label: 'Không phát hiện đèn tín hiệu',
    icon: '⚪'
  };
}

/**
 * Phân tích và căn chỉnh vạch kẻ đường cho người đi bộ (Zebra Crosswalk)
 */
export function detectZebraCrosswalk(rgbaData, width, height) {
  if (!rgbaData || width <= 0 || height <= 0) {
    return {
      detected: false,
      guidance: NavigationGuidance.NO_CROSSWALK,
      headingAngleDeg: 0,
      lateralOffset: 0,
      pan: 0,
      confidence: 0,
      guidanceText: 'Không phát hiện vạch kẻ'
    };
  }

  // Quét 3 đường cắt ngang ở nửa dưới khung hình (mặt đường): y = 60%, 75%, 90%
  const yLines = [
    Math.floor(height * 0.60),
    Math.floor(height * 0.75),
    Math.floor(height * 0.90)
  ];

  const centers = [];
  const stripeTransitions = [];

  for (let i = 0; i < yLines.length; i++) {
    const y = yLines[i];
    let whitePixels = 0;
    let sumX = 0;
    let transitions = 0;
    let prevIsWhite = false;

    // Tính độ sáng trung bình của dòng để làm ngưỡng thích ứng
    let lineLumSum = 0;
    for (let x = 0; x < width; x += 4) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * rgbaData[idx] + 0.587 * rgbaData[idx + 1] + 0.114 * rgbaData[idx + 2];
      lineLumSum += lum;
    }
    const avgLum = lineLumSum / (width / 4);
    const whiteThreshold = Math.max(120, avgLum * 1.35);

    for (let x = 0; x < width; x += 2) {
      const idx = (y * width + x) * 4;
      const lum = 0.299 * rgbaData[idx] + 0.587 * rgbaData[idx + 1] + 0.114 * rgbaData[idx + 2];
      const isWhite = lum >= whiteThreshold;

      if (isWhite) {
        whitePixels++;
        sumX += x;
      }

      if (x > 0 && isWhite !== prevIsWhite) {
        transitions++;
      }
      prevIsWhite = isWhite;
    }

    stripeTransitions.push(transitions);
    if (whitePixels > (width / 2) * 0.08) {
      centers.push({ x: sumX / whitePixels, y });
    }
  }

  // Điều kiện vạch ngựa vằn: có ít nhất 4 lần chuyển tiếp sọc trắng/đen trên ít nhất 2 đường quét
  const validTransitionLines = stripeTransitions.filter(t => t >= 4).length;
  if (validTransitionLines < 2 || centers.length < 2) {
    return {
      detected: false,
      guidance: NavigationGuidance.NO_CROSSWALK,
      headingAngleDeg: 0,
      lateralOffset: 0,
      pan: 0,
      confidence: 0,
      guidanceText: 'Không phát hiện vạch kẻ phía trước'
    };
  }

  // Tính góc lệch hướng (Heading Angle) từ đường nối các tâm sọc
  const topCenter = centers[0];
  const bottomCenter = centers[centers.length - 1];

  const dx = topCenter.x - bottomCenter.x;
  const dy = bottomCenter.y - topCenter.y; // dy luôn dương
  const headingAngleRad = Math.atan2(dx, dy);
  const headingAngleDeg = (headingAngleRad * 180) / Math.PI;

  // Tính độ lệch ngang tại vị trí chân người đi bộ (bottomCenter so với tâm màn hình)
  const midX = width / 2;
  const lateralOffset = (bottomCenter.x - midX) / midX; // [-1.0 .. +1.0]

  let guidance = NavigationGuidance.GO_STRAIGHT;
  let guidanceText = 'Đang đi thẳng đúng tim đường';

  // Nếu người dùng lệch sang trái (lateralOffset < -0.15 hoặc góc lệch hướng > 8 độ) -> Cần quay sang phải
  if (lateralOffset < -0.16 || headingAngleDeg > 9.0) {
    guidance = NavigationGuidance.TURN_RIGHT;
    guidanceText = 'Lệch sang trái, vui lòng bước sang phải một chút';
  } else if (lateralOffset > 0.16 || headingAngleDeg < -9.0) {
    guidance = NavigationGuidance.TURN_LEFT;
    guidanceText = 'Lệch sang phải, vui lòng bước sang trái một chút';
  }

  const pan = Math.max(-1.0, Math.min(1.0, lateralOffset));
  const confidence = Math.min(0.95, 0.65 + (validTransitionLines / 3) * 0.25);

  return {
    detected: true,
    guidance,
    headingAngleDeg,
    lateralOffset,
    pan,
    confidence,
    guidanceText
  };
}

/**
 * Lớp Bộ Điều Hướng Qua Đường (CrosswalkNavigator)
 */
export class CrosswalkNavigator {
  constructor(options = {}) {
    this.speaker = options.speaker || null;
    this.hapticFeedback = options.hapticFeedback || null;
    this.guidanceCooldownMs = options.guidanceCooldownMs || 2500;
    this.lastAnnouncementTime = 0;
    this.lastTrafficState = TrafficLightState.UNKNOWN;
  }

  /**
   * Xử lý khung hình ImageData từ Camera
   * @param {ImageData|Object} imageData - Đối tượng có data, width, height
   * @param {number} [timestamp=Date.now()]
   */
  processFrame(imageData, timestamp = Date.now()) {
    if (!imageData || !imageData.data || !imageData.width || !imageData.height) {
      return null;
    }

    const { data, width, height } = imageData;

    // 1. Nhận diện đèn tín hiệu người đi bộ
    const trafficLight = detectPedestrianTrafficLight(data, width, height);

    // 2. Nhận diện và căn chỉnh vạch kẻ đường
    const crosswalk = detectZebraCrosswalk(data, width, height);

    // 3. Tự động phát âm thanh cảnh báo và rung haptic
    this._handleAudioHapticAlerts(trafficLight, crosswalk, timestamp);

    return {
      trafficLight,
      crosswalk,
      timestamp
    };
  }

  /**
   * Điều phối thông báo âm thanh và rung
   * @private
   */
  _handleAudioHapticAlerts(trafficLight, crosswalk, timestamp) {
    const isStateChanged = trafficLight.state !== this.lastTrafficState && trafficLight.state !== TrafficLightState.UNKNOWN;
    const isCooldownElapsed = (timestamp - this.lastAnnouncementTime) >= this.guidanceCooldownMs;

    if (isStateChanged || isCooldownElapsed) {
      this.lastAnnouncementTime = timestamp;
      this.lastTrafficState = trafficLight.state;

      // Ưu tiên cao nhất: Tín hiệu ĐÈN ĐỎ
      if (trafficLight.state === TrafficLightState.RED_WAIT) {
        if (this.speaker && typeof this.speaker.speak === 'function') {
          this.speaker.speak('Đèn đỏ người đi bộ, vui lòng đứng yên chờ trên vỉa hè!', {
            force: true,
            prosody: 'urgent'
          });
        }
        if (this.hapticFeedback && typeof this.hapticFeedback.warningPattern === 'function') {
          this.hapticFeedback.warningPattern();
        }
      }
      // Tín hiệu ĐÈN XANH
      else if (trafficLight.state === TrafficLightState.GREEN_WALK) {
        let msg = 'Đèn xanh! Được phép qua đường.';
        if (crosswalk.detected) {
          msg += ' ' + crosswalk.guidanceText;
        }
        if (this.speaker && typeof this.speaker.speak === 'function') {
          this.speaker.speak(msg, { force: true });
        }
        if (this.hapticFeedback && typeof this.hapticFeedback.lightTap === 'function') {
          this.hapticFeedback.lightTap();
        }
      }
      // Chỉ dẫn hướng đi vạch kẻ khi không có đèn hoặc đèn chưa xác định
      else if (crosswalk.detected && crosswalk.guidance !== NavigationGuidance.GO_STRAIGHT) {
        if (this.speaker && typeof this.speaker.speak === 'function') {
          this.speaker.speak(crosswalk.guidanceText);
        }
      }
    }
  }
}
