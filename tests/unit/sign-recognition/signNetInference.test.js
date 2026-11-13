import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SignNetInference, softmax, VSL_161_LABELS } from '@/domains/sign-recognition/signNetInference.js';

describe('SignNetInference - Web Runtime ONNX Inference Engine', () => {
  let inference;

  beforeEach(() => {
    inference = new SignNetInference();
  });

  it('Khởi tạo với thông số chuẩn: 35 timesteps, 162 dimensions, 161 classes', () => {
    expect(inference.sequenceLength).toBe(35);
    expect(inference.featureDim).toBe(162);
    expect(inference.numClasses).toBe(161);
    expect(VSL_161_LABELS.length).toBe(161);
  });

  it('Hàm softmax chuyển đổi logits thành phân phối xác suất hợp lệ', () => {
    const logits = new Float32Array([1.0, 2.0, 3.0]);
    const probs = softmax(logits);
    expect(probs.length).toBe(3);

    const sum = probs.reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1.0, 5);
    expect(probs[2]).toBeGreaterThan(probs[1]);
    expect(probs[1]).toBeGreaterThan(probs[0]);
  });

  it('Ánh xạ chính xác class index sang nhãn từ vựng VSL', () => {
    expect(inference.getLabel(0)).toBe('dia_chi_bac');
    expect(inference.getLabel(160)).toBeDefined();
    expect(inference.getLabel(999)).toBe('unknown');
  });

  it('Xác thực kích thước đầu vào: từ chối chuỗi không đủ 35 frames', async () => {
    const invalidSequence = Array(20).fill(Array(162).fill(0));
    await expect(inference.predict(invalidSequence)).rejects.toThrow(/kích thước/i);
  });

  it('Chạy suy luận mô phỏng (Inference Simulation / Fallback) thành công với Top-3 và Margin', async () => {
    // Giả lập session ORT trả về logits
    const mockLogits = new Float32Array(161).fill(0.1);
    mockLogits[0] = 10.0; // dia_chi_bac (rất tự tin)
    mockLogits[1] = 3.0; // nhãn thứ 2

    const mockSession = {
      run: vi.fn().mockResolvedValue({
        logits: { data: mockLogits }
      })
    };
    inference.session = mockSession;

    const dummySequence = Array(35).fill(null).map(() => Array(162).fill(0.5));
    const result = await inference.predict(dummySequence);

    expect(result).toBeDefined();
    expect(result.label).toBe('dia_chi_bac');
    expect(result.classIndex).toBe(0);
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.margin).toBeGreaterThan(0);
    expect(result.top3).toHaveLength(3);
    expect(result.top3[0].label).toBe('dia_chi_bac');
  });

  it('Hỗ trợ nạp mô hình từ URL hoặc ArrayBuffer', async () => {
    const fakeOrt = {
      InferenceSession: {
        create: vi.fn().mockResolvedValue({ dummy: true })
      }
    };
    await inference.loadModel('/models/signnet_int8.onnx', fakeOrt);
    expect(inference.isReady()).toBe(true);
  });

  it('B5: predict() khi session ONNX chua san sang thi KHONG duoc tra nhan nhu dich that', async () => {
    expect(inference.isReady()).toBe(false);
    const dummySequence = Array(35).fill(null).map(() => Array(162).fill(0.5));
    await expect(inference.predict(dummySequence)).rejects.toThrow(/ONNX|chưa sẵn sàng|Mock/i);
  });
});
