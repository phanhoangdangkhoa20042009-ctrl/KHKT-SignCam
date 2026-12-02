import { describe, it, expect } from 'vitest';
import { VSLGrammarEngine, VSL_STOPWORDS, VSL_LEXICON } from '../../../src/conversation/vslGrammarEngine.js';

describe('VSL Grammar Engine Tests', () => {
  it('lược bỏ chính xác các hư từ tiếng Việt', () => {
    const raw = 'Tôi thì đang muốn uống nước và nghỉ ngơi';
    const tokens = VSLGrammarEngine.parseToVSLSequence(raw);
    
    // Các từ "thì", "đang", "và" phải bị lọc bỏ
    expect(tokens).toContain('toi');
    expect(tokens).toContain('uong_nuoc');
    expect(tokens).toContain('nghi_ngoi');
  });

  it('khớp chính xác cụm từ ghép dài trước từ đơn', () => {
    const raw = 'làm ơn cứu tôi với khẩn cấp';
    const tokens = VSLGrammarEngine.parseToVSLSequence(raw);
    
    // "cứu tôi" và "khẩn cấp" phải ánh xạ sang 'cuu_toi'
    expect(tokens).toEqual(['cuu_toi', 'cuu_toi']);
  });

  it('đưa trạng từ thời gian lên đầu câu theo ngữ pháp VSL', () => {
    const raw = 'Tôi muốn ăn cơm hôm nay';
    const tokens = VSLGrammarEngine.parseToVSLSequence(raw);
    
    // 'hom_nay' phải được đưa lên đầu danh sách tokens
    expect(tokens[0]).toBe('hom_nay');
    expect(tokens).toContain('toi');
    expect(tokens).toContain('an_com');
  });

  it('tự động chuyển từ lạ sang đánh vần ngón tay (Fingerspelling)', () => {
    const raw = 'Chào Khoa';
    const tokens = VSLGrammarEngine.parseToVSLSequence(raw);
    
    expect(tokens[0]).toBe('chao_ban');
    // "Khoa" phải được đánh vần thành letter_k, letter_h, letter_o, letter_a
    expect(tokens).toContain('letter_k');
    expect(tokens).toContain('letter_h');
    expect(tokens).toContain('letter_o');
    expect(tokens).toContain('letter_a');
  });

  it('chuyển từ phủ định ra cuối câu chuẩn ngữ pháp SOV', () => {
    const raw = 'Tôi không đồng ý';
    const tokens = VSLGrammarEngine.parseToVSLSequence(raw);
    expect(tokens).toEqual(['toi', 'khong_dong_y']);

    const raw2 = 'Tôi hôm nay không đi học';
    const tokens2 = VSLGrammarEngine.parseToVSLSequence(raw2);
    // 'hom_nay' lên đầu, 'khong' ra cuối: ['hom_nay', 'toi', 'di', 'hoc', 'khong']
    expect(tokens2[0]).toBe('hom_nay');
    expect(tokens2[tokens2.length - 1]).toBe('khong');
  });

  it('trích xuất chính xác biểu cảm khuôn mặt Non-Manual Markers (NMM)', () => {
    const nmmNeg = VSLGrammarEngine.getNonManualMarkers('Tôi không đồng ý');
    expect(nmmNeg.headShake).toBe(true);

    const nmmGreet = VSLGrammarEngine.getNonManualMarkers('Xin chào bạn rất vui');
    expect(nmmGreet.smile).toBe(true);
  });
});
