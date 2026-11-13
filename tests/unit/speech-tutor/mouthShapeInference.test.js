import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  MouthShapeInference,
  VIETNAMESE_VOWELS,
  MOUTH_SHAPE_CLASSES
} from '@/domains/speech-tutor/mouthShapeInference.js';

describe('MouthShapeInference - Web Runtime ONNX Lip-reading Engine', () => {
  let inference;

  beforeEach(() => {
    inference = new MouthShapeInference();
  });

  it('Khởi tạo với 15 frames, 40 dimensions, 12 nguyên âm và 6 khẩu hình', () => {
    expect(inference.sequenceLength).toBe(15);
    expect(inference.featureDim).toBe(40);
    expect(VIETNAMESE_VOWELS).toHaveLength(12);
    expect(MOUTH_SHAPE_CLASSES).toHaveLength(6);
  });

  it('Từ chối chuỗi đặc trưng không đúng kích thước 15 frames', async () => {
    const invalidSeq = Array(10).fill(Array(40).fill(0));
    await expect(inference.predict(invalidSeq)).rejects.toThrow(/kích thước/i);
  });

  it('Dự đoán mô phỏng trả về nguyên âm và khẩu hình có xác suất hợp lệ', async () => {
    // Giả lập session ORT trả về dual heads
    const mockVowelLogits = new Float32Array(12).fill(0.1);
    mockVowelLogits[0] = 5.0; // nguyên âm 'a'

    const mockShapeLogits = new Float32Array(6).fill(0.1);
    mockShapeLogits[0] = 4.0; // OPEN_WIDE

    const mockSession = {
      run: vi.fn().mockResolvedValue({
        vowel_logits: { data: mockVowelLogits },
        shape_logits: { data: mockShapeLogits },
      })
    };
    inference.session = mockSession;

    const dummySeq = Array(15).fill(null).map(() => Array(40).fill(0.2));
    const result = await inference.predict(dummySeq);

    expect(result).toBeDefined();
    expect(result.vowel).toBe('a');
    expect(result.vowelConfidence).toBeGreaterThan(0.7);
    expect(result.shape).toBe('OPEN_WIDE');
    expect(result.shapeConfidence).toBeGreaterThan(0.6);
    expect(result.topVowels).toHaveLength(3);
  });

  it('Chế độ Fallback hoạt động khi session chưa nạp', async () => {
    const dummySeq = Array(15).fill(null).map(() => Array(40).fill(0.2));
    const result = await inference.predict(dummySeq);

    expect(result).toBeDefined();
    expect(result.vowel).toBeDefined();
    expect(result.shape).toBeDefined();
    expect(result.isFallback).toBe(true);
  });
});
