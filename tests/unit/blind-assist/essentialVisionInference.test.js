import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  EssentialVisionInference,
  POLYMER_AND_OBJECT_26_CLASSES,
  CURRENCY_VALUES
} from '@/domains/blind-assist/essentialVisionInference.js';

describe('EssentialVisionInference - Web Runtime ONNX Currency & Daily Objects Classifier', () => {
  let inference;

  beforeEach(() => {
    inference = new EssentialVisionInference();
  });

  it('Khởi tạo với 26 lớp (6 mệnh giá tiền Polymer + 20 đồ vật thiết yếu)', () => {
    expect(POLYMER_AND_OBJECT_26_CLASSES).toHaveLength(26);
    expect(inference.numClasses).toBe(26);
    expect(inference.inputDim).toBe(32);
    expect(CURRENCY_VALUES['vnd_500k']).toBe(500000);
  });

  it('Từ chối vector đặc trưng không đúng 32 chiều', async () => {
    const invalidFeatures = new Float32Array(16);
    await expect(inference.predict(invalidFeatures)).rejects.toThrow(/chiều/i);
  });

  it('Nhận diện chính xác tiền Polymer VN 500k và gắn cờ isCurrency', async () => {
    const mockLogits = new Float32Array(26).fill(0.1);
    mockLogits[5] = 7.0; // vnd_500k

    const mockSession = {
      run: vi.fn().mockResolvedValue({
        object_currency_logits: { data: mockLogits },
      })
    };
    inference.session = mockSession;

    const dummyFeatures = new Float32Array(32).fill(0.2);
    const result = await inference.predict(dummyFeatures);

    expect(result).toBeDefined();
    expect(result.label).toBe('vnd_500k');
    expect(result.isCurrency).toBe(true);
    expect(result.currencyValue).toBe(500000);
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.top3).toHaveLength(3);
    expect(result.isFallback).toBe(false);
    expect(result.reliable).toBe(true);
  });

  it('Chế độ Fallback hoạt động khi session chưa nạp', async () => {
    const dummyFeatures = new Float32Array(32).fill(0.2);
    const result = await inference.predict(dummyFeatures);

    expect(result).toBeDefined();
    expect(result.label).toBeDefined();
    expect(result.isFallback).toBe(true);
    expect(result.reliable).toBe(false);
    expect(result.confidence).toBeLessThan(0.5);
  });
});
