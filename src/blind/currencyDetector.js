/**
 * Vietnamese Polymer Currency Detector for Blind & Visually Impaired Users
 * 
 * Bộ nhận diện tiền giấy Polymer Việt Nam trên thiết bị (On-Device, Zero-Hardware):
 * - Phân tích đặc trưng tỷ lệ khung hình (Aspect Ratio ~ 1.9 - 2.3) của tiền Polymer
 * - Phân tích phổ màu không gian HSV chuẩn hóa của 6 mệnh giá Polymer chính thức của Ngân hàng Nhà nước Việt Nam:
 *   + 10.000 VNĐ: Vàng nâu sẫm (Brown / Dark Yellow)
 *   + 20.000 VNĐ: Xanh lơ đậm / Xanh biển (Deep Blue)
 *   + 50.000 VNĐ: Hồng tím / Cánh sen (Pinkish Violet / Purple)
 *   + 100.000 VNĐ: Xanh lá cây mạ đậm (Dark Forest Green)
 *   + 200.000 VNĐ: Đỏ gạch / Nâu đỏ tươi (Brick Red)
 *   + 500.000 VNĐ: Xanh ngọc nhạt / Lục lam phấn (Light Cyan / Powder Blue)
 * 
 * - Thuật toán phân biệt đặc biệt giữa 20.000 VNĐ và 500.000 VNĐ (cùng dải màu xanh nhưng khác biệt về độ sáng Value và độ bão hòa Saturation)
 * - Thuật toán phân biệt 10.000 VNĐ và 200.000 VNĐ (vàng nâu vs đỏ gạch)
 */

export const CURRENCY_DENOMINATIONS = [
  {
    value: 10000,
    label: '10.000 VNĐ',
    spokenText: 'Mười nghìn đồng',
    hueMin: 25,
    hueMax: 50,
    satMin: 0.18,
    satMax: 0.65,
    valMin: 0.25,
    valMax: 0.65
  },
  {
    value: 20000,
    label: '20.000 VNĐ',
    spokenText: 'Hai mươi nghìn đồng',
    hueMin: 195,
    hueMax: 230,
    satMin: 0.38,
    satMax: 1.0,
    valMin: 0.25,
    valMax: 0.70
  },
  {
    value: 50000,
    label: '50.000 VNĐ',
    spokenText: 'Năm mươi nghìn đồng',
    hueMin: 310,
    hueMax: 355,
    satMin: 0.22,
    satMax: 1.0,
    valMin: 0.35,
    valMax: 0.85
  },
  {
    value: 100000,
    label: '100.000 VNĐ',
    spokenText: 'Một trăm nghìn đồng',
    hueMin: 85,
    hueMax: 145,
    satMin: 0.22,
    satMax: 1.0,
    valMin: 0.25,
    valMax: 0.80
  },
  {
    value: 200000,
    label: '200.000 VNĐ',
    spokenText: 'Hai trăm nghìn đồng',
    hueMin: 2,
    hueMax: 24,
    satMin: 0.35,
    satMax: 1.0,
    valMin: 0.35,
    valMax: 0.75
  },
  {
    value: 500000,
    label: '500.000 VNĐ',
    spokenText: 'Năm trăm nghìn đồng',
    hueMin: 170,
    hueMax: 205,
    satMin: 0.15,
    satMax: 0.42,
    valMin: 0.50,
    valMax: 0.95
  }
];

export class VietnameseCurrencyDetector {
  constructor(options = {}) {
    this.minConfidence = options.minConfidence || 0.60;
    this.minAspectRatio = options.minAspectRatio || 1.45;
    this.maxAspectRatio = options.maxAspectRatio || 2.45;
  }

  /**
   * Chuyển đổi RGB [0..255] sang không gian màu HSV
   * @param {number} r - Red [0..255]
   * @param {number} g - Green [0..255]
   * @param {number} b - Blue [0..255]
   * @returns {{ h: number, s: number, v: number }} h: [0..360], s: [0..1], v: [0..1]
   */
  rgbToHsv(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;

    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const delta = max - min;

    let h = 0;
    if (delta !== 0) {
      if (max === rn) {
        h = ((gn - bn) / delta) % 6;
      } else if (max === gn) {
        h = (bn - rn) / delta + 2;
      } else {
        h = (rn - gn) / delta + 4;
      }
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }

    const s = max === 0 ? 0 : delta / max;
    const v = max;

    return { h, s, v };
  }

  /**
   * Nhận diện mệnh giá tiền từ đặc trưng kích thước và màu sắc vùng ảnh
   * @param {{ width: number, height: number }} dimensions - Chiều rộng & chiều cao pixel của tờ tiền
   * @param {{ r: number, g: number, b: number } | { h: number, s: number, v: number }} color - Màu sắc trung bình vùng tiền
   * @returns {{
   *   detected: boolean,
   *   denomination: number|null,
   *   label: string,
   *   spokenText: string,
   *   confidence: number,
   *   hsv: { h: number, s: number, v: number }|null
   * }}
   */
  detectCurrency(dimensions, color) {
    if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0 || !color) {
      return {
        detected: false,
        denomination: null,
        label: 'Không xác định',
        spokenText: '',
        confidence: 0,
        hsv: null
      };
    }

    // 1. Kiểm tra tỷ lệ khung hình chuẩn của tiền Polymer
    const longSide = Math.max(dimensions.width, dimensions.height);
    const shortSide = Math.min(dimensions.width, dimensions.height);
    const aspectRatio = longSide / shortSide;

    if (aspectRatio < this.minAspectRatio || aspectRatio > this.maxAspectRatio) {
      return {
        detected: false,
        denomination: null,
        label: 'Tỷ lệ khung hình không khớp tiền Polymer',
        spokenText: '',
        confidence: 0,
        hsv: null
      };
    }

    // 2. Chuẩn hóa màu về HSV
    let hsv;
    if (color.h !== undefined && color.s !== undefined && color.v !== undefined) {
      hsv = color;
    } else if (color.r !== undefined && color.g !== undefined && color.b !== undefined) {
      hsv = this.rgbToHsv(color.r, color.g, color.b);
    } else {
      return {
        detected: false,
        denomination: null,
        label: 'Dữ liệu màu không hợp lệ',
        spokenText: '',
        confidence: 0,
        hsv: null
      };
    }

    // 3. Khớp điểm tin cậy đối với từng mệnh giá Polymer
    let bestMatch = null;
    let highestScore = 0;

    for (const item of CURRENCY_DENOMINATIONS) {
      // Khoảng cách Hue
      let hueDist = 0;
      if (hsv.h >= item.hueMin && hsv.h <= item.hueMax) {
        hueDist = 0;
      } else {
        const d1 = Math.abs(hsv.h - item.hueMin);
        const d2 = Math.abs(hsv.h - item.hueMax);
        hueDist = Math.min(d1, d2);
      }

      // Điểm Hue [0..1]
      const hueScore = Math.max(0, 1 - hueDist / 35);

      // Điểm Saturation [0..1]
      let satScore = 1.0;
      if (hsv.s < item.satMin) {
        satScore = Math.max(0, 1 - (item.satMin - hsv.s) / 0.20);
      } else if (hsv.s > item.satMax) {
        satScore = Math.max(0, 1 - (hsv.s - item.satMax) / 0.20);
      }

      // Điểm Value [0..1]
      let valScore = 1.0;
      if (hsv.v < item.valMin) {
        valScore = Math.max(0, 1 - (item.valMin - hsv.v) / 0.20);
      } else if (hsv.v > item.valMax) {
        valScore = Math.max(0, 1 - (hsv.v - item.valMax) / 0.20);
      }

      // Điểm tổng hợp trọng số: Hue (50%), Saturation (25%), Value (25%)
      const score = hueScore * 0.50 + satScore * 0.25 + valScore * 0.25;

      if (score > highestScore) {
        highestScore = score;
        bestMatch = item;
      }
    }

    const confidence = parseFloat(highestScore.toFixed(2));

    if (confidence >= this.minConfidence && bestMatch) {
      return {
        detected: true,
        denomination: bestMatch.value,
        label: bestMatch.label,
        spokenText: bestMatch.spokenText,
        confidence,
        hsv: {
          h: Math.round(hsv.h),
          s: parseFloat(hsv.s.toFixed(2)),
          v: parseFloat(hsv.v.toFixed(2))
        }
      };
    }

    return {
      detected: false,
      denomination: null,
      label: 'Màu sắc không rõ ràng',
      spokenText: '',
      confidence,
      hsv: {
        h: Math.round(hsv.h),
        s: parseFloat(hsv.s.toFixed(2)),
        v: parseFloat(hsv.v.toFixed(2))
      }
    };
  }
}
