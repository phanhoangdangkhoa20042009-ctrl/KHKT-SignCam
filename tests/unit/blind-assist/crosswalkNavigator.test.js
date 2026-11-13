import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  CrosswalkNavigator,
  TrafficLightState,
  NavigationGuidance,
  rgbToHsv,
  detectPedestrianTrafficLight,
  detectZebraCrosswalk
} from '@/blind/crosswalkNavigator.js';
import { BlindMobilityAssistant } from '@/blind/mobilityAssistant.js';

describe('Crosswalk & Pedestrian Traffic Light Navigator', () => {
  const width = 120;
  const height = 100;

  function createRgbaBuffer(w, h, fillFn) {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const [r, g, b, a] = fillFn(x, y);
        data[idx] = r;
        data[idx + 1] = g;
        data[idx + 2] = b;
        data[idx + 3] = a !== undefined ? a : 255;
      }
    }
    return { data, width: w, height: h };
  }

  it('Hàm rgbToHsv chuyển đổi chính xác không gian màu RGB sang HSV', () => {
    // Đỏ thuần
    const redHsv = rgbToHsv(255, 0, 0);
    expect(redHsv.h).toBe(0);
    expect(redHsv.s).toBe(1);
    expect(redHsv.v).toBe(1);

    // Xanh lục thuần
    const greenHsv = rgbToHsv(0, 255, 0);
    expect(greenHsv.h).toBe(120);
    expect(greenHsv.s).toBe(1);
    expect(greenHsv.v).toBe(1);

    // Trắng
    const whiteHsv = rgbToHsv(255, 255, 255);
    expect(whiteHsv.s).toBe(0);
    expect(whiteHsv.v).toBe(1);

    // Đen
    const blackHsv = rgbToHsv(0, 0, 0);
    expect(blackHsv.v).toBe(0);
  });

  it('Nhận diện ĐÈN ĐỎ người đi bộ (RED_WAIT) với độ tin cậy cao', () => {
    // Tạo ảnh nền xám với một cụm đèn đỏ rực ở nửa trên
    const img = createRgbaBuffer(width, height, (x, y) => {
      // Đèn đỏ ở vùng x: 50..70, y: 15..35
      if (x >= 50 && x <= 70 && y >= 15 && y <= 35) {
        return [235, 20, 20]; // Đỏ tươi
      }
      return [90, 90, 95]; // Nền đường phố xám
    });

    const res = detectPedestrianTrafficLight(img.data, width, height);
    expect(res.state).toBe(TrafficLightState.RED_WAIT);
    expect(res.confidence).toBeGreaterThan(0.70);
    expect(res.label).toContain('Đèn đỏ');
    expect(res.icon).toBe('🔴');
  });

  it('Nhận diện ĐÈN XANH người đi bộ (GREEN_WALK) với độ tin cậy cao', () => {
    // Tạo ảnh nền xám với một cụm đèn xanh lục ở nửa trên
    const img = createRgbaBuffer(width, height, (x, y) => {
      // Đèn xanh ở vùng x: 50..70, y: 15..35
      if (x >= 50 && x <= 70 && y >= 15 && y <= 35) {
        return [25, 210, 45]; // Xanh lục tươi
      }
      return [90, 90, 95];
    });

    const res = detectPedestrianTrafficLight(img.data, width, height);
    expect(res.state).toBe(TrafficLightState.GREEN_WALK);
    expect(res.confidence).toBeGreaterThan(0.70);
    expect(res.label).toContain('Đèn xanh');
    expect(res.icon).toBe('🟢');
  });

  it('Trả về UNKNOWN khi không có đèn tín hiệu rõ ràng', () => {
    // Mặt đường xám đồng nhất
    const img = createRgbaBuffer(width, height, () => [80, 80, 80]);
    const res = detectPedestrianTrafficLight(img.data, width, height);
    expect(res.state).toBe(TrafficLightState.UNKNOWN);
    expect(res.confidence).toBe(0);
  });

  it('Phát hiện vạch kẻ ngựa vằn và xác nhận ĐI THẲNG (GO_STRAIGHT) khi căn giữa', () => {
    // Nửa dưới có 6 sọc trắng - đen xen kẽ đối xứng ở giữa màn hình
    const img = createRgbaBuffer(width, height, (x, y) => {
      if (y >= 55) {
        // Tạo các sọc trắng cách nhau 16px ở vùng x: 20..100 (tâm là x=60)
        if (x >= 20 && x <= 100 && Math.floor(x / 12) % 2 === 0) {
          return [245, 245, 245]; // Vạch sơn trắng
        }
        return [45, 45, 50]; // Nhựa đường đen
      }
      return [110, 110, 115];
    });

    const res = detectZebraCrosswalk(img.data, width, height);
    expect(res.detected).toBe(true);
    expect(res.guidance).toBe(NavigationGuidance.GO_STRAIGHT);
    expect(Math.abs(res.lateralOffset)).toBeLessThan(0.15);
    expect(res.guidanceText).toContain('Đang đi thẳng');
  });

  it('Chỉ dẫn QUAY SANG PHẢI (TURN_RIGHT) khi người dùng bị lệch sang trái', () => {
    // Vạch kẻ bị dạt hẳn về bên trái (x: 5..65, tâm x ≈ 35 so với midX = 60)
    const img = createRgbaBuffer(width, height, (x, y) => {
      if (y >= 55) {
        if (x >= 5 && x <= 65 && Math.floor(x / 10) % 2 === 0) {
          return [245, 245, 245];
        }
        return [45, 45, 50];
      }
      return [110, 110, 115];
    });

    const res = detectZebraCrosswalk(img.data, width, height);
    expect(res.detected).toBe(true);
    expect(res.guidance).toBe(NavigationGuidance.TURN_RIGHT);
    expect(res.lateralOffset).toBeLessThan(-0.16);
    expect(res.guidanceText).toContain('bước sang phải');
  });

  it('Chỉ dẫn QUAY SANG TRÁI (TURN_LEFT) khi người dùng bị lệch sang phải', () => {
    // Vạch kẻ bị dạt hẳn về bên phải (x: 55..115, tâm x ≈ 85 so với midX = 60)
    const img = createRgbaBuffer(width, height, (x, y) => {
      if (y >= 55) {
        if (x >= 55 && x <= 115 && Math.floor(x / 10) % 2 === 0) {
          return [245, 245, 245];
        }
        return [45, 45, 50];
      }
      return [110, 110, 115];
    });

    const res = detectZebraCrosswalk(img.data, width, height);
    expect(res.detected).toBe(true);
    expect(res.guidance).toBe(NavigationGuidance.TURN_LEFT);
    expect(res.lateralOffset).toBeGreaterThan(0.16);
    expect(res.guidanceText).toContain('bước sang trái');
  });

  it('Không phát hiện vạch kẻ trên mặt đường trơn không có sọc chu kỳ', () => {
    const img = createRgbaBuffer(width, height, () => [60, 60, 65]);
    const res = detectZebraCrosswalk(img.data, width, height);
    expect(res.detected).toBe(false);
    expect(res.guidance).toBe(NavigationGuidance.NO_CROSSWALK);
  });

  it('CrosswalkNavigator tự động phát âm thanh cảnh báo và rung haptic khi có ĐÈN ĐỎ', () => {
    const mockSpeaker = { speak: vi.fn() };
    const mockHaptic = { warningPattern: vi.fn(), lightTap: vi.fn() };

    const navigator = new CrosswalkNavigator({
      speaker: mockSpeaker,
      hapticFeedback: mockHaptic,
      guidanceCooldownMs: 1500
    });

    // Ảnh đèn đỏ
    const redImg = createRgbaBuffer(width, height, (x, y) => {
      if (x >= 50 && x <= 70 && y >= 15 && y <= 35) return [235, 20, 20];
      return [80, 80, 85];
    });

    const result = navigator.processFrame(redImg, 1000);
    expect(result.trafficLight.state).toBe(TrafficLightState.RED_WAIT);
    expect(mockSpeaker.speak).toHaveBeenCalledWith(
      expect.stringContaining('Đèn đỏ người đi bộ'),
      expect.objectContaining({ force: true, prosody: 'urgent' })
    );
    expect(mockHaptic.warningPattern).toHaveBeenCalled();
  });

  it('Tích hợp mượt mà vào BlindMobilityAssistant qua navigateCrosswalk', () => {
    const mockSpeaker = { speak: vi.fn() };
    const assistant = new BlindMobilityAssistant(mockSpeaker, null);

    const greenImg = createRgbaBuffer(width, height, (x, y) => {
      if (x >= 50 && x <= 70 && y >= 15 && y <= 35) return [20, 220, 40];
      return [75, 75, 80];
    });

    const navRes = assistant.navigateCrosswalk(greenImg, 1000);
    expect(navRes).not.toBeNull();
    expect(navRes.trafficLight.state).toBe(TrafficLightState.GREEN_WALK);
    expect(mockSpeaker.speak).toHaveBeenCalledWith(
      expect.stringContaining('Đèn xanh'),
      expect.any(Object)
    );
  });
});
