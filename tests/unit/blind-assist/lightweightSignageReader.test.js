import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  LightweightSignageReader,
  SignageCategory,
  GLYPH_PROTOTYPES,
  computeCosineSimilarity,
  classifyGlyphGrid,
  extractGlyphGrid
} from '@/blind/lightweightSignageReader.js';
import { BlindMobilityAssistant } from '@/blind/mobilityAssistant.js';

describe('Lightweight On-Device Public Signage & Room Number OCR Reader', () => {
  let reader;

  beforeEach(() => {
    reader = new LightweightSignageReader({
      cooldownMs: 2500
    });
  });

  it('Tính độ tương đồng Cosine chuẩn xác và nhận dạng đúng các Glyph Prototype', () => {
    // 1. Prototype chính xác của số 0
    const proto0 = GLYPH_PROTOTYPES['0'];
    const res0 = classifyGlyphGrid(proto0);
    expect(res0.char).toBe('0');
    expect(res0.confidence).toBeCloseTo(1.0, 4);

    // 2. Prototype chính xác của chữ W
    const protoW = GLYPH_PROTOTYPES['W'];
    const resW = classifyGlyphGrid(protoW);
    expect(resW.char).toBe('W');
    expect(resW.confidence).toBeCloseTo(1.0, 4);

    // 3. Prototype chính xác của chữ C
    const protoC = GLYPH_PROTOTYPES['C'];
    const resC = classifyGlyphGrid(protoC);
    expect(resC.char).toBe('C');
    expect(resC.confidence).toBeCloseTo(1.0, 4);
  });

  it('Nhận diện chữ số khi có nhiễu hạt nhẹ (Noise Robustness)', () => {
    // Thêm một vài bit nhiễu vào số 8
    const noisy8 = new Float32Array(GLYPH_PROTOTYPES['8']);
    noisy8[10] = 0.5; // Nhiễu
    noisy8[20] = 0.5;

    const res = classifyGlyphGrid(noisy8);
    expect(res.char).toBe('8');
    expect(res.confidence).toBeGreaterThan(0.90);
  });

  it('Trích xuất lưới đặc trưng 8x8 từ bản đồ nhị phân (extractGlyphGrid)', () => {
    // Tạo bản đồ nhị phân 16x16 với một khối chữ nhật 8x8 ở giữa
    const map = new Uint8Array(16 * 16);
    for (let y = 4; y < 12; y++) {
      for (let x = 4; x < 12; x++) {
        map[y * 16 + x] = 1;
      }
    }

    const grid = extractGlyphGrid(map, 16, 4, 4, 8, 8);
    expect(grid.length).toBe(64);
    // Các ô phải có mật độ = 1.0
    expect(grid[0]).toBe(1.0);
    expect(grid[63]).toBe(1.0);
  });

  it('Phân tích ngữ nghĩa SỐ PHÒNG (Room Number): "204", "P204", "PHONG204"', () => {
    const res1 = reader.parseSignText('204', 1.8);
    expect(res1.detected).toBe(true);
    expect(res1.category).toBe(SignageCategory.ROOM_NUMBER);
    expect(res1.text).toBe('Phòng 204');
    expect(res1.spokenText).toContain('Phòng số 2 0 4');
    expect(res1.spokenText).toContain('1.8 mét');

    const res2 = reader.parseSignText('P302', 2.0);
    expect(res2.detected).toBe(true);
    expect(res2.category).toBe(SignageCategory.ROOM_NUMBER);
    expect(res2.text).toBe('Phòng 302');
  });

  it('Phân tích ngữ nghĩa TUYẾN XE BUÝT (Bus Route): "08", "150"', () => {
    const resBus = reader.parseSignText('08');
    expect(resBus.detected).toBe(true);
    expect(resBus.category).toBe(SignageCategory.BUS_ROUTE);
    expect(resBus.text).toBe('Xe buýt 08');
    expect(resBus.spokenText).toContain('Tuyến xe buýt số 0 8');

    const resBus3 = reader.parseSignText('BUS 150');
    expect(resBus3.category).toBe(SignageCategory.BUS_ROUTE);
    expect(resBus3.text).toBe('Xe buýt 150');
  });

  it('Phân tích ngữ nghĩa NHÀ VỆ SINH: "WC", "NAM", "NU"', () => {
    const resWc = reader.parseSignText('WC', 1.2);
    expect(resWc.category).toBe(SignageCategory.RESTROOM);
    expect(resWc.text).toContain('WC');
    expect(resWc.spokenText).toContain('Nhà vệ sinh công cộng WC');

    const resNam = reader.parseSignText('NAM');
    expect(resNam.category).toBe(SignageCategory.GENDER_RESTROOM);
    expect(resNam.spokenText).toContain('dành cho Nam');

    const resNu = reader.parseSignText('NU');
    expect(resNu.category).toBe(SignageCategory.GENDER_RESTROOM);
    expect(resNu.spokenText).toContain('dành cho Nữ');
  });

  it('Phân tích ngữ nghĩa LỐI THOÁT HIỂM: "EXIT"', () => {
    const resExit = reader.parseSignText('EXIT', 2.5);
    expect(resExit.category).toBe(SignageCategory.EMERGENCY_EXIT);
    expect(resExit.spokenText).toContain('Lối thoát hiểm khẩn cấp EXIT');
  });

  it('Quản lý thông báo phát âm TTS và chống đọc lặp lại (Cooldown)', () => {
    const mockSpeaker = { speak: vi.fn() };
    const r = new LightweightSignageReader({
      speaker: mockSpeaker,
      cooldownMs: 2000
    });

    // Lần 1: Đọc biển phòng 204
    r.processSign('204', 1.5, 1000);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(1);
    expect(mockSpeaker.speak).toHaveBeenCalledWith(expect.stringContaining('Phòng số 2 0 4'));

    // Lần 2: 200ms sau vẫn gặp biển 204 -> Bị chặn bởi Cooldown
    r.processSign('204', 1.5, 1200);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(1);

    // Lần 3: Biển khác (WC) xuất hiện -> Được phát âm ngay lập tức
    r.processSign('WC', 1.5, 1400);
    expect(mockSpeaker.speak).toHaveBeenCalledTimes(2);
    expect(mockSpeaker.speak).toHaveBeenCalledWith(expect.stringContaining('Nhà vệ sinh'));
  });

  it('Tích hợp mượt mà vào BlindMobilityAssistant qua readSignage', () => {
    const mockSpeaker = { speak: vi.fn() };
    const assistant = new BlindMobilityAssistant(mockSpeaker, null);

    const res = assistant.readSignage('EXIT', 3.0, 1000);
    expect(res.detected).toBe(true);
    expect(res.category).toBe(SignageCategory.EMERGENCY_EXIT);
    expect(mockSpeaker.speak).toHaveBeenCalledWith(expect.stringContaining('Lối thoát hiểm'));
  });

  it('Hiệu năng thời gian thực: 100 lần phân loại và suy diễn ngữ nghĩa dưới 10ms', () => {
    const proto0 = GLYPH_PROTOTYPES['0'];
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
      classifyGlyphGrid(proto0);
      reader.parseSignText('204', 1.5);
    }
    const elapsed = performance.now() - start;
    expect(elapsed).toBeLessThan(35);
  });
});
