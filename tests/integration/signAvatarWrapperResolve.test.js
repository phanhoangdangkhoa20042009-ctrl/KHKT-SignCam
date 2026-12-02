import { describe, it, expect } from 'vitest';
import { SignAvatarRenderer } from '@/ui/render/signAvatar.js';
import { parseVietnameseToSignGloss } from '@/conversation/vietnameseToSignParser.js';

describe('SignAvatarRenderer wrapper - resolve co dau tieng Viet', () => {
  const renderer = Object.create(SignAvatarRenderer.prototype);

  it.each([
    ['cảm ơn', 'cam_on'],
    ['xin lỗi', 'xin_loi'],
    ['tạm biệt', 'tam_biet'],
    ['đói bụng', 'doi_bung'],
    ['bạn tên gì', 'ten_gi'],
    ['bạn khỏe không', 'khoe_khong'],
    ['cứu tôi', 'cuu_toi'],
    ['uống thuốc', 'uong_thuoc'],
    ['cần giúp đỡ', 'giup_do'],
    ['tôi yêu bạn', 'yeu_thuong'],
    ['đồng ý', 'dong_y'],
    ['tuyệt vời', 'tuyet_voi'],
    ['cố lên', 'co_len'],
    ['bình tĩnh', 'binh_tinh'],
    ['ở đâu', 'o_dau'],
    ['bao nhiêu tiền', 'bao_nhieu_tien'],
    ['dừng lại', 'dung_lai'],
    ['trời nóng', 'troi_nong'],
    ['trời lạnh', 'troi_lanh'],
    ['đi bệnh viện', 'di_benh_vien'],
    ['nghỉ ngơi', 'nghi_ngoi'],
    ['rất vui', 'rat_vui']
  ])('resolve %s -> %s', (input, expected) => {
    expect(renderer._resolvePoseKey(input)).toBe(expected);
  });

  it('cau day khong fallback im lang ve chao_ban', () => {
    expect(renderer._resolvePoseKey('Tôi đói bụng muốn ăn')).toBe('doi_bung');
    expect(renderer._resolvePoseKey('Cần giúp đỡ')).toBe('giup_do');
    expect(renderer._resolvePoseKey('Cảm ơn')).toBe('cam_on');
  });

  it('parser tach cau thanh token dung', () => {
    expect(parseVietnameseToSignGloss('Tôi đói bụng muốn ăn').tokens).toContain('doi_bung');
    expect(parseVietnameseToSignGloss('Cảm ơn bạn rất nhiều').tokens).toContain('cam_on');
  });
});
