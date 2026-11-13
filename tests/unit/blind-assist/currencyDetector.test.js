import { describe, it, expect, beforeEach } from 'vitest';
import {
  VietnameseCurrencyDetector
} from '@/blind/currencyDetector.js';

describe('VietnameseCurrencyDetector (Polymer Banknote Identifier)', () => {
  let detector;

  beforeEach(() => {
    detector = new VietnameseCurrencyDetector();
  });

  const validDimensions = { width: 190, height: 100 }; // Aspect ratio = 1.90

  it('Nhận diện chính xác tờ 10.000 VNĐ với sắc vàng nâu', () => {
    // 10k: Hue ~ 35, Saturation ~ 0.45, Value ~ 0.50
    const res = detector.detectCurrency(validDimensions, { h: 35, s: 0.45, v: 0.50 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(10000);
    expect(res.spokenText).toBe('Mười nghìn đồng');
    expect(res.confidence).toBeGreaterThan(0.70);
  });

  it('Nhận diện chính xác tờ 20.000 VNĐ với sắc xanh dương đậm', () => {
    // 20k: Hue ~ 210, Saturation ~ 0.65, Value ~ 0.55
    const res = detector.detectCurrency(validDimensions, { h: 210, s: 0.65, v: 0.55 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(20000);
    expect(res.spokenText).toBe('Hai mươi nghìn đồng');
  });

  it('Nhận diện chính xác tờ 50.000 VNĐ với sắc hồng tím cánh sen', () => {
    // 50k: Hue ~ 335, Saturation ~ 0.45, Value ~ 0.60
    const res = detector.detectCurrency(validDimensions, { h: 335, s: 0.45, v: 0.60 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(50000);
    expect(res.spokenText).toBe('Năm mươi nghìn đồng');
  });

  it('Nhận diện chính xác tờ 100.000 VNĐ với sắc xanh lá cây mạ đậm', () => {
    // 100k: Hue ~ 115, Saturation ~ 0.50, Value ~ 0.50
    const res = detector.detectCurrency(validDimensions, { h: 115, s: 0.50, v: 0.50 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(100000);
    expect(res.spokenText).toBe('Một trăm nghìn đồng');
  });

  it('Nhận diện chính xác tờ 200.000 VNĐ với sắc đỏ gạch tươi', () => {
    // 200k: Hue ~ 15, Saturation ~ 0.60, Value ~ 0.55
    const res = detector.detectCurrency(validDimensions, { h: 15, s: 0.60, v: 0.55 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(200000);
    expect(res.spokenText).toBe('Hai trăm nghìn đồng');
  });

  it('Phân biệt rõ ràng giữa 500.000 VNĐ và 20.000 VNĐ (500k nhạt và sáng hơn)', () => {
    // 500k: Hue ~ 188, Saturation ~ 0.28 (nhạt), Value ~ 0.75 (sáng)
    const res500 = detector.detectCurrency(validDimensions, { h: 188, s: 0.28, v: 0.75 });
    expect(res500.detected).toBe(true);
    expect(res500.denomination).toBe(500000);
    expect(res500.spokenText).toBe('Năm trăm nghìn đồng');
  });

  it('Hỗ trợ truyền trực tiếp RGB thay vì HSV', () => {
    // Màu xanh lá 100k dạng RGB
    const res = detector.detectCurrency(validDimensions, { r: 50, g: 140, b: 60 });
    expect(res.detected).toBe(true);
    expect(res.denomination).toBe(100000);
  });

  it('Từ chối nhận diện khi tỷ lệ khung hình không khớp tiền Polymer (ví dụ hình vuông)', () => {
    const squareDimensions = { width: 100, height: 100 }; // Aspect ratio = 1.0 (không phải tiền giấy)
    const res = detector.detectCurrency(squareDimensions, { h: 35, s: 0.45, v: 0.50 });
    expect(res.detected).toBe(false);
    expect(res.denomination).toBeNull();
    expect(res.label).toContain('khung hình');
  });

  it('Xử lý an toàn khi đầu vào null hoặc không hợp lệ', () => {
    expect(detector.detectCurrency(null, null).detected).toBe(false);
    expect(detector.detectCurrency({ width: 0, height: 0 }, { r: 0, g: 0, b: 0 }).detected).toBe(false);
  });
});
