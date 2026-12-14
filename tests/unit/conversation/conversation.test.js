import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SentenceBuilder } from '@/conversation/sentenceBuilder.js';
import { ConversationalPredictor, BeamSearchDecoder } from '@/conversation/predictor.js';

describe('SentenceBuilder & Natural Conversation Engine', () => {
  it('tạo câu tự nhiên cho token đơn lẻ', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('chao');
    expect(res).not.toBeNull();
    expect(res.text).toContain('Xin chào');
    expect(res.urgency).toBe('low');
  });

  it('ghép đa token thành câu phức ngữ cảnh khẩn cấp', () => {
    const builder = new SentenceBuilder();
    builder.addToken('cuu', 1000);
    const compound = builder.addToken('dau', 1200);

    expect(compound).not.toBeNull();
    expect(compound.urgency).toBe('high');
    expect(compound.text).toContain('Cứu tôi');
  });

  it('bộ đệm trượt tự động loại bỏ token quá thời gian bufferWindowMs', () => {
    const builder = new SentenceBuilder({ bufferWindowMs: 2000 });
    builder.addToken('chao', 1000);
    // 3000ms sau thêm 'dau', token 'chao' lúc 1000ms đã hết hạn (chênh lệch 3000ms > 2000ms)
    const res = builder.addToken('dau_dau', 4000);

    expect(res.text).toContain('đau đầu');
    expect(builder.recentTokens.length).toBe(1);
    expect(builder.recentTokens[0].token).toBe('dau_dau');
  });

  it('xử lý chính xác cử chỉ dong_y thành câu tiếng Việt hoàn chỉnh không chứa chuỗi thô', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('dong_y');
    expect(res).not.toBeNull();
    expect(res.text).not.toContain('dong_y');
    expect(res.text.toLowerCase()).toContain('đồng ý');
  });

  it('fallback từ tự do luôn dịch sang tiếng Việt tự nhiên không chứa ký tự gạch dưới', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('nha_ve_sinh');
    expect(res.text).not.toContain('_');
    expect(res.text.toLowerCase()).toContain('vệ sinh');
  });

  it('tự động tích hợp bộ phân tích ngữ pháp VSL FST khi nhận chuỗi token SOV liên tiếp', () => {
    const builder = new SentenceBuilder({ politeMode: true });
    builder.addToken('me', 100);
    builder.addToken('thuoc', 200);
    builder.addToken('uong', 300);
    const res = builder.addToken('roi', 400);

    expect(res).not.toBeNull();
    expect(res.text).toBe('Mẹ đã uống thuốc rồi ạ.');
    expect(res.pattern).toBe('SOV_COMPLETED');
  });
});

describe('ConversationalPredictor', () => {
  it('gợi ý từ tiếp theo phù hợp với ngữ cảnh lời chào', () => {
    const suggestions = ConversationalPredictor.getSuggestions('chao');
    expect(Array.isArray(suggestions)).toBe(true);
    expect(suggestions.length).toBeGreaterThan(0);
    expect(suggestions.some(s => s.token === 'ban')).toBe(true);
  });

  it('trả về danh mục gợi ý mặc định khi không có từ trước', () => {
    const defaults = ConversationalPredictor.getSuggestions(null);
    expect(defaults.length).toBeGreaterThan(0);
    expect(defaults.some(s => s.token === 'chao')).toBe(true);
  });
});

describe('Task 4.2 (Ý tưởng 17): Bộ giải mã ngữ cảnh Beam Search với N-gram tiếng Việt nén', () => {
  it('sửa lỗi nhận diện thị giác dựa trên chuỗi logic N-gram (UỐNG -> NƯỚC thay vì LƯỢC)', () => {
    const decoder = new BeamSearchDecoder({ beamWidth: 4, alphaVision: 0.65, betaLM: 0.35 });

    // Bước 1: Nhận diện rõ ràng là "uống" (P_vision = 0.95)
    // Bước 2: Thị giác phân vân giữa "luoc" (P_vision = 0.52) và "nuoc" (P_vision = 0.48)
    const candidateSteps = [
      [{ token: 'uong', prob: 0.95 }],
      [
        { token: 'luoc', prob: 0.52 },
        { token: 'nuoc', prob: 0.48 },
        { token: 'com', prob: 0.10 }
      ]
    ];

    const results = decoder.decode(candidateSteps);
    expect(results.length).toBeGreaterThan(0);
    const topResult = results[0];

    // Beam Search phải phục hồi từ 'nuoc' nhờ xác suất ngôn ngữ P(nuoc | uong) áp đảo
    expect(topResult.tokens).toEqual(['uong', 'nuoc']);
  });

  it('duy trì giới hạn đúng beamWidth chùm ứng viên tốt nhất', () => {
    const decoder = new BeamSearchDecoder({ beamWidth: 3 });

    const candidateSteps = [
      [
        { token: 'a', prob: 0.4 },
        { token: 'b', prob: 0.3 },
        { token: 'c', prob: 0.2 },
        { token: 'd', prob: 0.1 }
      ],
      [
        { token: 'x', prob: 0.5 },
        { token: 'y', prob: 0.5 }
      ]
    ];

    const results = decoder.decode(candidateSteps);
    expect(results.length).toBeLessThanOrEqual(3);
  });
});

describe('Non-Manual Marker (NMM) Grammatical Modulation in Conversation', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', '');
    vi.stubEnv('VITE_GEMINI_API_KEY', '');
    vi.stubEnv('GOOGLE_API_KEY', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('biến đổi cử chỉ trần thuật khoe thành câu hỏi nghi vấn khi có nhướng mày POLAR_QUESTION', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('khoe', 1000, { grammaticalMarker: 'POLAR_QUESTION' });

    expect(res).not.toBeNull();
    expect(res.text).toBe('Bạn có khỏe không?');
    expect(res.grammaticalMarker).toBe('POLAR_QUESTION');
  });

  it('đảo ngược khẳng định dong_y thành phủ định khi có lắc đầu NEGATION', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('dong_y', 1000, { grammaticalMarker: 'NEGATION' });

    expect(res).not.toBeNull();
    expect(res.text).toBe('Tôi không đồng ý!');
    expect(res.grammaticalMarker).toBe('NEGATION');
  });

  it('áp dụng phủ định NEGATION cho cử chỉ khoe thành không được khỏe lắm', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('khoe', 1000, { grammaticalMarker: 'NEGATION' });

    expect(res).not.toBeNull();
    expect(res.text).toBe('Tôi không được khỏe lắm.');
  });

  it('thêm dấu hỏi chấm cho cử chỉ với chau mày WH_QUESTION', () => {
    const builder = new SentenceBuilder();
    const res = builder.addToken('di_dau', 1000, { grammaticalMarker: 'WH_QUESTION' });

    expect(res).not.toBeNull();
    expect(res.text.endsWith('?')).toBe(true);
  });

  it('ưu tiên sinh câu hoàn chỉnh có Chủ-Vị-Tân ngữ từ thỏa thuận động từ chuyển hướng directionalAgreement', () => {
    const builder = new SentenceBuilder();
    const agreement = {
      isDirectional: true,
      verb: 'cho',
      subject: { entityId: 'nam', label: 'Anh Nam' },
      object: { entityId: 'ha', label: 'Chị Hà' },
      synthesizedSentence: 'Anh Nam cho Chị Hà!'
    };

    const res = builder.addToken('cho', 1000, { directionalAgreement: agreement });
    expect(res).not.toBeNull();
    expect(res.text).toBe('Anh Nam cho Chị Hà!');
    expect(res.isDirectional).toBe(true);
    expect(res.tokens).toEqual(['nam', 'cho', 'ha']);
  });

  it('hỗ trợ tổng hợp ngữ nghĩa câu bằng Gemini 3.8 Flash qua synthesizeWithGemini', async () => {
    const builder = new SentenceBuilder();
    builder.addToken('chao', 1000);
    builder.addToken('ban', 1100);

    const geminiRes = await builder.synthesizeWithGemini();
    expect(geminiRes).not.toBeNull();
    expect(geminiRes.text).toBeDefined();
    expect(geminiRes.text.toLowerCase()).toContain('chào');
    expect(Array.isArray(geminiRes.suggestedReplies)).toBe(true);
  });
});
