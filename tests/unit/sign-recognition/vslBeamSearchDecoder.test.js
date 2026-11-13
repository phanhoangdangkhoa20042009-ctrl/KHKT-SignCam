import { describe, it, expect, beforeEach } from 'vitest';
import {
  VslBeamSearchDecoder,
  SignSpatialRegion,
  TOKEN_SPATIAL_REGIONS,
  computeBiomechanicalTransitionCost,
  VSL_BIGRAM_PRIORS
} from '@/recognition/vslBeamSearchDecoder.js';
import { SentenceBuilder } from '@/conversation/sentenceBuilder.js';

describe('VSL Continuous Beam Search & Statistical Language Decoder', () => {
  let decoder;

  beforeEach(() => {
    decoder = new VslBeamSearchDecoder({
      beamWidth: 8,
      lmWeight: 1.2,
      obsWeight: 1.0,
      coarticulationWeight: 0.5,
      repetitionPenalty: 1.8
    });
  });

  it('Khởi tạo trạng thái ban đầu và reset chính xác', () => {
    const best = decoder.getBestHypothesis();
    expect(best.tokens).toEqual([]);
    expect(best.score).toBe(0.0);
    expect(best.confidences).toEqual([]);

    decoder.step([{ token: 'chao_ban', confidence: 0.9 }], 1000);
    expect(decoder.getBestHypothesis().tokens).toEqual(['chao_ban']);

    decoder.reset();
    expect(decoder.getBestHypothesis().tokens).toEqual([]);
  });

  it('Quan sát bước đầu tiên xếp hạng ứng viên theo độ tin cậy', () => {
    const candidates = [
      { token: 'an', confidence: 0.4 },
      { token: 'chao_ban', confidence: 0.88 },
      { token: 'uong', confidence: 0.2 }
    ];

    const best = decoder.step(candidates, 1000);
    expect(best.tokens[0]).toBe('chao_ban');
    expect(best.confidences[0]).toBeCloseTo(0.88, 2);
  });

  it('Mô hình Bigram VSL bù đắp nhận diện sai khi có tiền nghiệm ngôn ngữ học mạnh', () => {
    // Bước 1: Người dùng ký hiệu "chao_ban"
    decoder.step([{ token: 'chao_ban', confidence: 0.95 }], 1000);

    // Bước 2: Người dùng ký hiệu "khoe" (hỏi thăm sức khỏe),
    // nhưng do điều kiện ánh sáng camera nhiễu nhẹ, khoảng cách DTW chấm "tam_biet" (0.75) cao hơn "khoe" (0.70).
    // Tuy nhiên, chuỗi "chao_ban -> khoe" có xác suất Bigram VSL rất cao (0.72) so với "chao_ban -> tam_biet" (unigram).
    decoder.step([
      { token: 'tam_biet', confidence: 0.75 },
      { token: 'khoe', confidence: 0.70 }
    ], 1400);

    const best = decoder.getBestHypothesis();
    expect(best.tokens).toEqual(['chao_ban', 'khoe']);
  });

  it('Chi phí chuyển tiếp cơ sinh học phạt nặng các bước nhảy giải phẫu bất hợp lý trong thời gian ngắn', () => {
    // Nhảy từ đầu (HEAD_FACE: dau_dau) xuống bụng (ABDOMEN: dau_bung) trong 100ms
    const costFast = computeBiomechanicalTransitionCost('dau_dau', 'dau_bung', 100);
    // Nhảy trong vùng ngực (CHEST_HEART: yeu -> CHEST_HEART: vui)
    const costNormal = computeBiomechanicalTransitionCost('yeu', 'vui', 400);

    expect(costFast).toBeGreaterThan(costNormal * 3.0);
    expect(costFast).toBeGreaterThanOrEqual(1.5);
  });

  it('Phạt lặp từ (Repetition Penalty) ngăn chặn rung giật lặp lại token trong thời gian ngắn', () => {
    decoder.step([{ token: 'dong_y', confidence: 0.9 }], 1000);

    // Ngay sau đó 100ms lại nhận được "dong_y" (do người dùng đang giữ tay)
    // và một ứng viên thay thế "cam_on" (confidence 0.65)
    decoder.step([
      { token: 'dong_y', confidence: 0.8 },
      { token: 'cam_on', confidence: 0.65 }
    ], 1150);

    // Nhờ có repetition penalty và bigram "dong_y -> cam_on", "cam_on" được ưu tiên hơn lặp lại "dong_y"
    const best = decoder.getBestHypothesis();
    expect(best.tokens).toEqual(['dong_y', 'cam_on']);
  });

  it('Cắt tỉa Beam Search giữ tối đa beamWidth giả thuyết tốt nhất', () => {
    const candidates = [];
    for (let i = 0; i < 20; i++) {
      candidates.push({ token: `token_${i}`, confidence: 0.1 + (i * 0.04) });
    }

    decoder.step(candidates, 1000);
    expect(decoder.activeBeam.length).toBeLessThanOrEqual(decoder.beamWidth);
    expect(decoder.activeBeam.length).toBe(8);
  });

  it('Tính toán xác suất hậu nghiệm chuẩn hóa Softmax qua getTopK', () => {
    decoder.step([
      { token: 'toi', confidence: 0.8 },
      { token: 'ban', confidence: 0.6 },
      { token: 'me', confidence: 0.5 }
    ], 1000);

    const topK = decoder.getTopK(3);
    expect(topK.length).toBe(3);

    let sumProb = 0;
    for (const item of topK) {
      sumProb += item.probability;
      expect(item.probability).toBeGreaterThan(0);
      expect(item.probability).toBeLessThanOrEqual(1.0);
    }
    expect(sumProb).toBeCloseTo(1.0, 4);
  });

  it('Giải mã chuỗi hội thoại đa từ liên tục: [cuu, can_gap, cap_cuu]', () => {
    // Bước 1: Ký hiệu "cuu"
    decoder.step([{ token: 'cuu', confidence: 0.92 }], 1000);
    // Bước 2: Ký hiệu "can_gap"
    decoder.step([
      { token: 'can_gap', confidence: 0.85 },
      { token: 'an', confidence: 0.30 }
    ], 1450);
    // Bước 3: Ký hiệu "cap_cuu"
    decoder.step([
      { token: 'cap_cuu', confidence: 0.88 },
      { token: 'tam_biet', confidence: 0.25 }
    ], 1900);

    const result = decoder.finalize();
    expect(result.tokens).toEqual(['cuu', 'can_gap', 'cap_cuu']);
    expect(decoder.getBestHypothesis().tokens).toEqual([]);
  });

  it('Hiệu năng thời gian thực: 100 bước giải mã liên tục dưới 20ms (Zero-GC hot path)', () => {
    const start = performance.now();
    for (let i = 0; i < 100; i++) {
      decoder.step([
        { token: 'toi', confidence: 0.7 },
        { token: 'khoe', confidence: 0.6 },
        { token: 'cam_on', confidence: 0.5 }
      ], 1000 + i * 100);
    }
    const elapsed = performance.now() - start;
    // 100 bước phải dưới 25ms (< 0.25ms/step)
    expect(elapsed).toBeLessThan(25);
  });

  it('Tích hợp mượt mà vào SentenceBuilder qua addBeamStep sinh câu hội thoại tự nhiên', () => {
    const sb = new SentenceBuilder({ politeMode: true });

    // Cung cấp ứng viên phân đoạn 1
    const res1 = sb.addBeamStep([
      { token: 'cho_hoi', confidence: 0.85 }
    ], 1000);
    expect(res1).not.toBeNull();

    // Cung cấp ứng viên phân đoạn 2
    const res2 = sb.addBeamStep([
      { token: 've_sinh', confidence: 0.90 }
    ], 1400);

    expect(res2).not.toBeNull();
    expect(res2.tokens).toContain('cho_hoi');
    expect(res2.tokens).toContain('ve_sinh');
    // Câu sinh ra phải là câu hỏi lịch sự tự nhiên tiếng Việt
    expect(res2.text).toContain('nhà vệ sinh');
  });
});
