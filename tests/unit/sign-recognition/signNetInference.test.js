import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  SignNetInference,
  softmax,
  VSL_36_LABELS,
  VSL_161_LABELS,
  DEFAULT_CLEAN_MODEL_PATH,
  DEFAULT_CLEAN_MANIFEST_PATH,
  deriveManifestPath
} from '@/domains/sign-recognition/signNetInference.js';

describe('SignNetInference - Web Runtime ONNX Inference Engine', () => {
  let inference;

  beforeEach(() => {
    inference = new SignNetInference();
  });

  it('Khởi tạo mặc định trỏ tới model sạch 36 lớp (/models/signnet_vsl_int8.onnx) và vẫn giữ VSL_161_LABELS cho đường dẫn legacy tường minh', () => {
    expect(inference.sequenceLength).toBe(35);
    expect(inference.featureDim).toBe(162);
    expect(inference.modelPath).toBe(DEFAULT_CLEAN_MODEL_PATH);
    expect(inference.manifestPath).toBe(DEFAULT_CLEAN_MANIFEST_PATH);
    expect(inference.numClasses).toBe(36);
    expect(VSL_36_LABELS.length).toBe(36);

    const legacy = new SignNetInference({ modelPath: '/models/signnet_int8.onnx' });
    expect(legacy.numClasses).toBe(161);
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

  it('Ánh xạ chính xác class index sang nhãn từ vựng VSL (36 lớp mặc định và 161 lớp legacy)', () => {
    expect(inference.getLabel(0)).toBe('ban_hang');
    expect(inference.getLabel(35)).toBe('vui_mung');
    expect(inference.getLabel(999)).toBe('unknown');

    const legacy = new SignNetInference({ modelPath: '/models/signnet_int8.onnx' });
    expect(legacy.getLabel(0)).toBe('dia_chi_bac');
    expect(legacy.getLabel(160)).toBeDefined();
    expect(legacy.getLabel(999)).toBe('unknown');
  });

  it('Xác thực kích thước đầu vào: từ chối chuỗi không đủ 35 frames', async () => {
    const invalidSequence = Array(20).fill(Array(162).fill(0));
    await expect(inference.predict(invalidSequence)).rejects.toThrow(/kích thước/i);
  });

  it('Chạy suy luận mô phỏng (Inference Simulation / Fallback) thành công với Top-3, Top-K và Margin', async () => {
    // Giả lập session ORT trả về logits cho model sạch 36 lớp mặc định
    const mockLogits = new Float32Array(36).fill(0.1);
    mockLogits[0] = 10.0; // ban_hang (rất tự tin)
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
    expect(result.label).toBe('ban_hang');
    expect(result.classIndex).toBe(0);
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.margin).toBeGreaterThan(0);
    expect(result.top3).toHaveLength(3);
    expect(result.topK).toHaveLength(5);
    expect(result.top3[0].label).toBe('ban_hang');
    expect(result.topK[0]).toMatchObject({ label: 'ban_hang', confidence: result.confidence, score: result.confidence });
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

  it('deriveManifestPath suy ra duong dan manifest JSON di kem tu file .onnx', () => {
    expect(deriveManifestPath('/models/signnet2_int8.onnx')).toBe('/models/signnet2_int8.manifest.json');
    expect(deriveManifestPath('/models/signnet_int8.onnx?v=2')).toBe('/models/signnet_int8.manifest.json');
    expect(deriveManifestPath(new ArrayBuffer(8))).toBeNull();
  });

  it('nap paired manifest JSON cho SignNet 2.0 (102 lop) va giai ma dung nhan thay vi VSL_161_LABELS', async () => {
    const labels102 = Array.from({ length: 102 }, (_, i) => `textbook_sign_${i}`);
    labels102[7] = 'xin_chao_sgk';
    labels102[12] = 'cam_on_sgk';

    const manifestLoader = vi.fn().mockResolvedValue({
      labels: labels102,
      numClasses: 102,
      sequenceLength: 35,
      featureDim: 162,
      inputName: 'input',
      outputName: 'fine_output',
      featureLayout: 'observer'
    });

    const logits102 = new Float32Array(102).fill(0.0);
    logits102[7] = 9.0;
    logits102[12] = 2.0;

    const mockRun = vi.fn().mockResolvedValue({
      coarse_output: { data: new Float32Array(10) },
      fine_output: { data: logits102 }
    });
    const fakeOrt = {
      InferenceSession: {
        create: vi.fn().mockResolvedValue({ inputNames: ['input'], run: mockRun })
      }
    };

    const signNet2 = new SignNetInference({
      modelPath: '/models/signnet2_int8.onnx',
      manifestLoader
    });
    expect(signNet2.labels).toHaveLength(0);

    const ok = await signNet2.loadModel('/models/signnet2_int8.onnx', fakeOrt);
    expect(ok).toBe(true);
    expect(manifestLoader).toHaveBeenCalledWith('/models/signnet2_int8.manifest.json');
    expect(signNet2.numClasses).toBe(102);
    expect(signNet2.labels).toHaveLength(102);
    expect(signNet2.inputName).toBe('input');
    expect(signNet2.outputName).toBe('fine_output');

    const seq = Array.from({ length: 35 }, () => new Float32Array(162));
    const res = await signNet2.predict(seq);
    expect(res.classIndex).toBe(7);
    expect(res.label).toBe('xin_chao_sgk');
    expect(res.label).not.toBe(VSL_161_LABELS[7]);
    expect(res.top3[0].label).toBe('xin_chao_sgk');
    expect(res.top3[1].label).toBe('cam_on_sgk');
    expect(mockRun).toHaveBeenCalledWith(expect.objectContaining({ input: expect.any(Object) }));
  });

  it('SignNet 2.0 thieu manifest/labels KHONG duoc map nham sang VSL_161_LABELS va tu choi predict()', async () => {
    const fakeOrt = {
      InferenceSession: {
        create: vi.fn().mockResolvedValue({
          inputNames: ['input'],
          run: vi.fn().mockResolvedValue({
            fine_output: { data: new Float32Array(102).fill(0.1) }
          })
        })
      }
    };
    const missingManifestLoader = vi.fn().mockResolvedValue(null);
    const signNet2 = new SignNetInference({
      modelPath: '/models/signnet2_int8.onnx',
      manifestLoader: missingManifestLoader
    });
    await signNet2.loadModel('/models/signnet2_int8.onnx', fakeOrt);
    expect(signNet2.labels).toHaveLength(0);

    const seq = Array.from({ length: 35 }, () => new Float32Array(162));
    await expect(signNet2.predict(seq)).rejects.toThrow(/bảng nhãn|manifest|labels/i);
  });

  it('ho tro truyen mang labels tuong minh cho model ONNX tuy chinh', async () => {
    const customLabels = ['chao', 'cam_on', 'xin_loi', 'giup_do'];
    const logits4 = new Float32Array([0.1, 0.2, 8.5, 0.3]);
    const customNet = new SignNetInference({
      modelPath: '/models/custom_vsl.onnx',
      labels: customLabels
    });
    customNet.session = {
      run: vi.fn().mockResolvedValue({ logits: { data: logits4 } })
    };
    const seq = Array.from({ length: 35 }, () => new Float32Array(162));
    const res = await customNet.predict(seq);
    expect(res.label).toBe('xin_loi');
    expect(res.classIndex).toBe(2);
    expect(customNet.numClasses).toBe(4);
  });

  it('applyManifest ho tro ca seqLen (schema Python exporter) lan sequenceLength', () => {
    const net = new SignNetInference({ modelPath: '/models/signnet_vsl.onnx' });
    net.applyManifest({
      labels: ['a', 'b', 'c'],
      seqLen: 40,
      featureDim: 162,
      inputName: 'landmarks',
      outputName: 'logits',
      featureLayout: 'observer_162'
    });
    expect(net.sequenceLength).toBe(40);
    expect(net.featureDim).toBe(162);
    expect(net.featureLayout).toBe('observer_162');
    expect(net.numClasses).toBe(3);
  });

  it('loadModel(modelA) roi loadModel(modelB) tren cung instance phai suy ra modelB.manifest.json thay vi nap lai modelA', async () => {
    const manifests = {
      '/models/modelA.manifest.json': {
        labels: ['a0', 'a1'],
        seqLen: 35,
        featureDim: 162,
        inputName: 'in_a',
        outputName: 'out_a'
      },
      '/models/modelB.manifest.json': {
        labels: ['b0', 'b1', 'b2'],
        seqLen: 28,
        featureDim: 162,
        inputName: 'in_b',
        outputName: 'out_b'
      }
    };
    const manifestLoader = vi.fn(async (p) => manifests[p] || null);
    const fakeOrt = {
      InferenceSession: {
        create: vi.fn().mockResolvedValue({ run: vi.fn() })
      }
    };

    const net = new SignNetInference({ manifestLoader });
    await net.loadModel('/models/modelA.onnx', fakeOrt);
    expect(manifestLoader).toHaveBeenNthCalledWith(1, '/models/modelA.manifest.json');
    expect(net.labels).toEqual(['a0', 'a1']);
    expect(net.inputName).toBe('in_a');
    expect(net.outputName).toBe('out_a');

    await net.loadModel('/models/modelB.onnx', fakeOrt);
    expect(manifestLoader).toHaveBeenNthCalledWith(2, '/models/modelB.manifest.json');
    expect(net.labels).toEqual(['b0', 'b1', 'b2']);
    expect(net.sequenceLength).toBe(28);
    expect(net.inputName).toBe('in_b');
    expect(net.outputName).toBe('out_b');
    expect(net.manifestPath).toBe('/models/modelB.manifest.json');
  });
});
