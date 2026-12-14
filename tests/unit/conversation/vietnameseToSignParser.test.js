import { describe, it, expect } from 'vitest';
import { parseVietnameseToSignGloss, parseSignGlossToVietnamese, reorderToVslGloss } from '@/conversation/vietnameseToSignParser.js';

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

  it('nhận diện các từ vựng mới trong 10 chủ đề giáo trình Trần Thị Thiệp', () => {
    const res = parseVietnameseToSignGloss('Hôm nay tôi đi học bằng xe máy gặp thầy cô giáo và bạn bè');
    expect(res.tokens).toContain('hom_nay');
    expect(res.tokens).toContain('xe_may');
    expect(res.tokens).toContain('thay_co');
    expect(res.tokens).toContain('ban_be');
  });

  it('đảo trật tự câu theo chuẩn VSL FST (reorderToVslGloss: Time-First & Question-Final)', () => {
    const tokens = reorderToVslGloss('Tôi đi bệnh viện vào hôm nay ở đâu');
    // hom_nay phải đứng đầu, o_dau phải đứng cuối
    expect(tokens[0]).toBe('hom_nay');
    expect(tokens[tokens.length - 1]).toBe('o_dau');
  });

  it('dịch ngược POV Chủ đề 3 (Gia đình): nhận diện con cái, anh trai, chị gái, em út, chú bác', () => {
    const res = parseVietnameseToSignGloss('Bố mẹ yêu thương con cái cùng anh trai chị gái em út');
    expect(res.tokens).toContain('bo_oi');
    expect(res.tokens).toContain('me_oi');
    expect(res.tokens).toContain('con_cai');
    expect(res.tokens).toContain('anh_trai');
    expect(res.tokens).toContain('chi_gai');
    expect(res.tokens).toContain('em_ut');
  });

  it('dịch ngược POV Chủ đề 4 (Trường học): nhận diện lớp học, bài tập, thi cử, bút viết, thư viện', () => {
    const res = parseVietnameseToSignGloss('Học sinh đến lớp học làm bài tập và chuẩn bị thi cử trong thư viện');
    expect(res.tokens).toContain('lop_hoc');
    expect(res.tokens).toContain('bai_tap');
    expect(res.tokens).toContain('thi_cu');
    expect(res.tokens).toContain('thu_vien');
  });

  it('dịch ngược POV Chủ đề 5 (Nghề nghiệp): nhận diện giáo viên, bộ đội, kỹ sư, nông dân, y tá, tài xế', () => {
    const res = parseVietnameseToSignGloss('Cô giáo viên cùng chú bộ đội, bác nông dân và cô y tá');
    expect(res.tokens).toContain('giao_vien');
    expect(res.tokens).toContain('bo_doi');
    expect(res.tokens).toContain('nong_dan');
    expect(res.tokens).toContain('y_ta');
  });

  it('dịch ngược POV Chủ đề 6 (Sinh hoạt): nhận diện ăn sáng, uống trà, tắm rửa, mặc quần áo, nấu ăn', () => {
    const res = parseVietnameseToSignGloss('Buổi sáng tôi ăn sáng uống trà rồi tắm rửa mặc quần áo');
    expect(res.tokens).toContain('an_sang');
    expect(res.tokens).toContain('uong_tra');
    expect(res.tokens).toContain('tam_rua');
    expect(res.tokens).toContain('mac_quan_ao');
  });

  it('dịch ngược POV Chủ đề 7 (Thiên nhiên): nhận diện gió bão, sấm chớp, mặt trời, mặt trăng, cầu vồng', () => {
    const res = parseVietnameseToSignGloss('Trời mưa to có gió bão sấm chớp rồi xuất hiện mặt trời và cầu vồng');
    expect(res.tokens).toContain('gio_bao');
    expect(res.tokens).toContain('sam_chop');
    expect(res.tokens).toContain('mat_troi');
    expect(res.tokens).toContain('cau_vong');
  });

  it('dịch ngược POV Chủ đề 8 (Động vật & Cây cỏ): nhận diện con cá, con gà, con bò, con lợn, con ngựa, cây xanh', () => {
    const res = parseVietnameseToSignGloss('Con cá bơi lội, con gà gáy sáng, con bò con ngựa trên bãi cỏ cây xanh');
    expect(res.tokens).toContain('con_ca');
    expect(res.tokens).toContain('con_ga');
    expect(res.tokens).toContain('con_bo');
    expect(res.tokens).toContain('con_ngua');
    expect(res.tokens).toContain('cay_xanh');
  });

  it('dịch ngược POV Chủ đề 9 (Giao thông): nhận diện máy bay, tàu hỏa, trạm xe buýt, chợ', () => {
    const res = parseVietnameseToSignGloss('Đi máy bay hoặc tàu hỏa đến trạm xe buýt rồi đi chợ');
    expect(res.tokens).toContain('may_bay');
    expect(res.tokens).toContain('tau_hoa');
    expect(res.tokens).toContain('tram_xe_buyt');
    expect(res.tokens).toContain('cho_mua_ban');
  });

  it('dịch ngược POV Chủ đề 2 & 10: nhận diện họ tên, khiếm thính và bình tĩnh', () => {
    const res = parseVietnameseToSignGloss('Tôi tên là họ tên người khiếm thính hãy bình tĩnh');
    expect(res.tokens).toContain('ho_ten');
    expect(res.tokens).toContain('khiem_thinh');
    expect(res.tokens).toContain('binh_tinh');
  });

  it('không bỏ sót từ đơn hoặc từ lạ sau khi khớp cụm từ (VD: Tôi đói bụng muốn ăn)', () => {
    const res = parseVietnameseToSignGloss('Tôi đói bụng muốn ăn');
    expect(res.tokens).toEqual(['toi', 'doi_bung', 'muon', 'an']);
    expect(res.isSequence).toBe(true);

    const resUnknown = parseVietnameseToSignGloss('Tôi muốn ăn bún');
    expect(resUnknown.tokens).toEqual(['toi', 'muon', 'an', 'letter_b', 'letter_u', 'letter_n']);
  });

  it('gắn nmmTag chính xác cho câu hỏi, câu phủ định và câu khẳng định', () => {
    const q = parseVietnameseToSignGloss('Bạn khỏe không?');
    expect(q.nmmTag).toBe('question');

    const neg = parseVietnameseToSignGloss('Tôi không ăn');
    expect(neg.tokens).toEqual(['toi', 'khong_dong_y', 'an']);
    expect(neg.nmmTag).toBe('negation');

    const aff = parseVietnameseToSignGloss('Tôi đồng ý cảm ơn');
    expect(aff.nmmTag).toBe('affirmation');
  });

  it('nhận diện đầy đủ từ vựng mở rộng từ corpus 33 video VSL và gắn NMM chuẩn', () => {
    const res = parseVietnameseToSignGloss('Mùa đông ở đối diện tôi thèm ăn và muốn làm quen giao tiếp');
    expect(res.tokens).toContain('mua_dong');
    expect(res.tokens).toContain('doi_dien');
    expect(res.tokens).toContain('them');
    expect(res.tokens).toContain('lam_quen');
    expect(res.tokens).toContain('giao_tiep');

    const q = parseVietnameseToSignGloss('Bạn hiểu không và thích không');
    expect(q.tokens).toContain('hieu_khong');
    expect(q.tokens).toContain('thich_khong');
    expect(q.nmmTag).toBe('question');
  });
});
