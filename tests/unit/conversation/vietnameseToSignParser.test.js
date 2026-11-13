import { describe, it, expect } from 'vitest';
import { parseVietnameseToSignGloss, parseSignGlossToVietnamese } from '@/conversation/vietnameseToSignParser.js';

describe('VietnameseToSignParser - Bộ phân tích ngữ pháp tiếng Việt sang VSL Gloss', () => {
  it('phân tích câu chào hỏi và xã giao cơ bản thành chuỗi VSL tokens', () => {
    const res = parseVietnameseToSignGloss('Xin chào bạn, hôm nay bạn có khỏe không?');
    expect(res.tokens).toContain('chao_ban');
    expect(res.tokens).toContain('khoe_khong');
    expect(res.isSequence).toBe(true);
  });

  it('phân tích câu sinh hoạt và nhu cầu hàng ngày', () => {
    const res = parseVietnameseToSignGloss('Tôi muốn uống nước và ăn cơm');
    expect(res.tokens).toContain('uong_nuoc');
    expect(res.tokens).toContain('doi_bung'); // ăn cơm / đói bụng
  });

  it('phân tích câu tình huống y tế và khẩn cấp', () => {
    const res = parseVietnameseToSignGloss('Tôi bị đau đầu mệt mỏi, làm ơn cứu tôi với đi bệnh viện');
    expect(res.tokens).toContain('dau_met');
    expect(res.tokens).toContain('cuu_toi');
    expect(res.tokens).toContain('di_benh_vien');
  });

  it('tự động chuyển đổi tên riêng hoặc từ lạ thành đánh vần ngón tay (Fingerspelling)', () => {
    const res = parseVietnameseToSignGloss('Tôi tên là Nam');
    expect(res.tokens).toContain('ten_gi');
    // Nam được băm thành các chữ cái N, A, M
    expect(res.tokens).toContain('letter_n');
    expect(res.tokens).toContain('letter_a');
    expect(res.tokens).toContain('letter_m');
  });

  it('xử lý chuỗi rỗng hoặc từ không xác định an toàn', () => {
    const res = parseVietnameseToSignGloss('');
    expect(res.tokens).toEqual([]);
    expect(res.text).toBe('');
  });
});

describe('VSL-to-Text Grammar FST Parser (Ý tưởng 16)', () => {
  it('chuyển đổi trật tự SOV sang SVO và chèn hư từ hoàn thành ("đã... rồi")', () => {
    const res = parseSignGlossToVietnamese(['toi', 'com', 'an', 'roi']);
    expect(res.text).toBe('Tôi đã ăn cơm rồi.');
    expect(res.pattern).toBe('SOV_COMPLETED');
  });

  it('xử lý vị trí phủ định cuối câu trong thủ ngữ VSL sang "không có / không"', () => {
    const res = parseSignGlossToVietnamese(['toi', 'tien', 'khong']);
    expect(res.text).toBe('Tôi không có tiền.');
    expect(res.pattern).toBe('NEGATION');
  });

  it('xử lý trạng từ thời gian đặt đầu câu (Time-First) với thì tương lai', () => {
    const res = parseSignGlossToVietnamese(['ngay_mai', 'toi', 'di_benh_vien']);
    expect(res.text).toBe('Ngày mai tôi sẽ đi bệnh viện.');
    expect(res.pattern).toBe('TIME_FUTURE');
  });

  it('chuyển đổi câu hỏi vị trí Topic-Question thành câu hỏi tiếng Việt tự nhiên', () => {
    const res = parseSignGlossToVietnamese(['ve_sinh', 'o_dau']);
    expect(res.text).toBe('Nhà vệ sinh ở đâu vậy?');
    expect(res.pattern).toBe('LOCATION_QUERY');
  });

  it('tự động thêm kính ngữ "ạ" trong chế độ politeMode', () => {
    const res = parseSignGlossToVietnamese(['me', 'thuoc', 'uong', 'roi'], { politeMode: true });
    expect(res.text).toContain('ạ');
    expect(res.text).toContain('uống thuốc');
  });

  it('chuyển đổi câu hỏi nghi vấn xác nhận ("bạn khỏe không")', () => {
    const res = parseSignGlossToVietnamese(['ban', 'khoe', 'khong']);
    expect(res.text).toBe('Bạn có khỏe không?');
    expect(res.pattern).toBe('INTERROGATIVE_CONFIRM');
  });

  it('xử lý an toàn mảng rỗng hoặc token đơn lẻ', () => {
    const emptyRes = parseSignGlossToVietnamese([]);
    expect(emptyRes.text).toBe('');
    const singleRes = parseSignGlossToVietnamese(['chao_ban']);
    expect(singleRes.text).toContain('Xin chào');
  });
});
