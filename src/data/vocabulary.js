/**
 * Kho từ vựng Ngôn ngữ Ký hiệu Việt Nam (VSL Vocabulary)
 * Chuẩn hóa 100% Thuần Việt theo tiêu chí KHKT Quốc Gia 2026.
 * Loại bỏ hoàn toàn trường tiếng Anh và phiên âm IPA quốc tế.
 * 
 * Tích hợp đầy đủ:
 * - 30 câu đàm thoại thiết yếu hàng ngày
 * - 10 từ vựng y tế & phòng chống dịch (tham chiếu chuẩn hóa từ đề tài ĐH Bách Khoa HCMUT)
 * - 9 ký hiệu hình học thủ ngữ (Đồng ý, Không đồng ý, Tuyệt vời, Yêu thương, Chiến thắng...)
 * - Tích hợp từ điển chuẩn CED (Trung tâm Nghiên cứu Giáo dục Người Điếc)
 */

export const VOCABULARY = [
  // ================= 1. GIAO TIẾP XÃ GIAO =================
  {
    id: 'chao_ban',
    label: 'chao_ban',
    vi: 'Xin chào',
    category: 'Giao tiếp',
    description: 'Bàn tay mở, vẫy nhẹ từ trái qua phải ngang tầm ngực',
    spokenVi: 'Xin chào bạn'
  },
  {
    id: 'cam_on',
    label: 'cam_on',
    vi: 'Cảm ơn',
    category: 'Giao tiếp',
    description: 'Bàn tay khép chạm nhẹ cằm hoặc ngực rồi đưa mở ra phía trước',
    spokenVi: 'Cảm ơn bạn rất nhiều'
  },
  {
    id: 'xin_loi',
    label: 'xin_loi',
    vi: 'Xin lỗi',
    category: 'Giao tiếp',
    description: 'Nắm bàn tay xoay nhẹ hình vòng tròn trước ngực',
    spokenVi: 'Tôi xin lỗi bạn'
  },
  {
    id: 'tam_biet',
    label: 'tam_biet',
    vi: 'Tạm biệt',
    category: 'Giao tiếp',
    description: 'Bàn tay giơ ngang ngực, gập các đầu ngón tay vẫy chào',
    spokenVi: 'Tạm biệt, hẹn gặp lại nhé'
  },
  {
    id: 'khoe_khong',
    label: 'khoe_khong',
    vi: 'Bạn khỏe không?',
    category: 'Giao tiếp',
    description: 'Hai bàn tay nắm trước ngực rồi kéo nhẹ về phía mình',
    spokenVi: 'Hôm nay bạn có khỏe không?'
  },
  {
    id: 'ten_gi',
    label: 'ten_gi',
    vi: 'Bạn tên gì?',
    category: 'Giao tiếp',
    description: 'Hai ngón trỏ và ngón giữa chụm chạm chéo nhau trước ngực',
    spokenVi: 'Xin hỏi bạn tên là gì?'
  },
  {
    id: 'rat_vui',
    label: 'rat_vui',
    vi: 'Rất vui được gặp',
    category: 'Giao tiếp',
    description: 'Hai lòng bàn tay áp nhẹ trước ngực rồi xòe ngửa lên',
    spokenVi: 'Rất vui được gặp bạn'
  },

  // ================= 2. NHU CẦU SINH HOẠT =================
  {
    id: 'can_nuoc',
    label: 'can_nuoc',
    vi: 'Muốn uống nước',
    category: 'Sinh hoạt',
    description: 'Bàn tay khum hình chữ C đưa ngón cái lại gần miệng 2 lần',
    spokenVi: 'Tôi muốn uống nước'
  },
  {
    id: 'doi_bung',
    label: 'doi_bung',
    vi: 'Đói bụng / Muốn ăn',
    category: 'Sinh hoạt',
    description: 'Các đầu ngón tay chụm lại đưa vào gần miệng',
    spokenVi: 'Tôi bị đói bụng, tôi muốn ăn cơm'
  },
  {
    id: 've_sinh',
    label: 've_sinh',
    vi: 'Đi vệ sinh',
    category: 'Sinh hoạt',
    description: 'Nắm tay ngón cái kẹp giữa ngón trỏ và ngón giữa lắc nhẹ',
    spokenVi: 'Làm ơn cho tôi hỏi nhà vệ sinh ở đâu?'
  },
  {
    id: 'nghi_ngoi',
    label: 'nghi_ngoi',
    vi: 'Muốn nghỉ ngơi',
    category: 'Sinh hoạt',
    description: 'Hai lòng bàn tay chắp nghiêng áp nhẹ vào một bên má',
    spokenVi: 'Tôi cảm thấy buồn ngủ, tôi muốn nghỉ ngơi'
  },
  {
    id: 'nong_qua',
    label: 'nong_qua',
    vi: 'Trời nóng quá',
    category: 'Sinh hoạt',
    description: 'Bàn tay đưa ngang trán làm động tác lau mồ hôi và phẩy nhẹ',
    spokenVi: 'Trời nóng quá, làm ơn bật quạt giúp tôi'
  },
  {
    id: 'lanh_qua',
    label: 'lanh_qua',
    vi: 'Trời lạnh quá',
    category: 'Sinh hoạt',
    description: 'Hai cánh tay bắt chéo ôm sát vai run nhẹ',
    spokenVi: 'Trời lạnh quá, xin đóng cửa lại'
  },

  // ================= 3. CẤP THIẾT & SỨC KHỎE =================
  {
    id: 'giup_do',
    label: 'giup_do',
    vi: 'Cần giúp đỡ',
    category: 'Cấp thiết',
    description: 'Lòng bàn tay trái đỡ dưới nắm tay phải rồi cùng nâng nhẹ lên',
    spokenVi: 'Làm ơn giúp tôi với, tôi cần giúp đỡ'
  },
  {
    id: 'bi_dau',
    label: 'bi_dau',
    vi: 'Bị đau / Mệt mỏi',
    category: 'Cấp thiết',
    description: 'Hai ngón trỏ chỉ vào nhau xoay nhẹ trước ngực hoặc bụng',
    spokenVi: 'Tôi cảm thấy bị đau và rất mệt trong người'
  },
  {
    id: 'uong_thuoc',
    label: 'uong_thuoc',
    vi: 'Cần uống thuốc',
    category: 'Cấp thiết',
    description: 'Ngón cái và ngón trỏ cầm viên thuốc tượng trưng đưa vào miệng',
    spokenVi: 'Tôi cần phải uống thuốc bây giờ'
  },
  {
    id: 'cap_cuu',
    label: 'cap_cuu',
    vi: 'Gọi cấp cứu',
    category: 'Cấp thiết',
    description: 'Ba ngón tay bắt mạch ở cổ tay trái',
    spokenVi: 'Làm ơn hãy gọi xe cấp cứu hoặc bác sĩ giúp tôi ngay'
  },
  {
    id: 'lac_duong',
    label: 'lac_duong',
    vi: 'Bị lạc đường',
    category: 'Cấp thiết',
    description: 'Hai bàn tay đưa ra phía trước lắc nhẹ sang hai hướng',
    spokenVi: 'Tôi bị lạc đường, xin hãy chỉ đường giúp tôi'
  },

  // ================= 4. TỪ VỰNG Y TẾ (THAM CHIẾU BÁCH KHOA HCMUT) =================
  {
    id: 'khau_trang',
    label: 'khau_trang',
    vi: 'Đeo khẩu trang',
    category: 'Y tế',
    description: 'Hai tay làm động tác vòng quai đeo khẩu trang qua 2 tai',
    spokenVi: 'Hãy nhớ đeo khẩu trang cẩn thận nhé'
  },
  {
    id: 'rua_tay',
    label: 'rua_tay',
    vi: 'Rửa tay xà phòng',
    category: 'Y tế',
    description: 'Hai bàn tay xoa vào nhau như đang rửa tay',
    spokenVi: 'Tôi đang rửa tay sạch sẽ'
  },
  {
    id: 'bi_sot',
    label: 'bi_sot',
    vi: 'Bị sốt cao',
    category: 'Y tế',
    description: 'Lưng bàn tay áp lên trán kiểm tra nhiệt độ',
    spokenVi: 'Tôi bị sốt nóng ở đầu'
  },
  {
    id: 'bi_ho',
    label: 'bi_ho',
    vi: 'Bị ho',
    category: 'Y tế',
    description: 'Nắm tay đưa che trước miệng gật nhẹ 2 lần',
    spokenVi: 'Tôi bị ho nhiều ở cổ họng'
  },
  {
    id: 'moi_nguoi',
    label: 'moi_nguoi',
    vi: 'Mọi người',
    category: 'Y tế',
    description: 'Hai tay mở lòng hướng ra trước xoay hình bán nguyệt',
    spokenVi: 'Kính chào mọi người'
  },
  {
    id: 'cach_ly',
    label: 'cach_ly',
    vi: 'Cách ly y tế',
    category: 'Y tế',
    description: 'Hai bàn tay dựng đứng đẩy lùi sang hai bên ngăn cách',
    spokenVi: 'Cần phải cách ly giữ khoảng cách an toàn'
  },

  // ================= 5. MUA SẮM & XÃ HỘI =================
  {
    id: 'bao_nhieu_tien',
    label: 'bao_nhieu_tien',
    vi: 'Bao nhiêu tiền?',
    category: 'Mua sắm',
    description: 'Đầu ngón cái miết nhẹ vào đầu ngón trỏ và ngón giữa (đếm tiền)',
    spokenVi: 'Xin hỏi món này giá bao nhiêu tiền?'
  },
  {
    id: 'mua_cai_nay',
    label: 'mua_cai_nay',
    vi: 'Tôi mua cái này',
    category: 'Mua sắm',
    description: 'Ngón trỏ chỉ vào món đồ rồi lòng bàn tay ngửa đưa ra trước',
    spokenVi: 'Tôi muốn mua món đồ này'
  },
  {
    id: 'viet_ra_giay',
    label: 'viet_ra_giay',
    vi: 'Viết ra giấy giúp tôi',
    category: 'Mua sắm',
    description: 'Lòng bàn tay trái mở phẳng, tay phải cầm bút tượng trưng viết lên',
    spokenVi: 'Làm ơn viết ra giấy hoặc điện thoại giúp tôi nhé'
  },
  {
    id: 'noi_cham',
    label: 'noi_cham',
    vi: 'Nói chậm lại',
    category: 'Mua sắm',
    description: 'Bàn tay mở úp xuống, hạ từ từ từ ngực xuống bụng',
    spokenVi: 'Làm ơn hãy nói chậm lại một chút để tôi hiểu'
  },

  // ================= 6. KÝ HIỆU HÌNH HỌC TĨNH (STATIC HEURISTICS) =================
  {
    id: 'dong_y',
    label: 'dong_y',
    vi: 'Đồng ý',
    category: 'Ký hiệu tĩnh',
    description: 'Nắm bàn tay giơ ngón cái lên (Thumbs Up)',
    spokenVi: 'Tôi đồng ý',
    staticRule: 'Thumb_Up'
  },
  {
    id: 'khong_dong_y',
    label: 'khong_dong_y',
    vi: 'Không đồng ý',
    category: 'Ký hiệu tĩnh',
    description: 'Nắm bàn tay chỉ ngón cái xuống dưới',
    spokenVi: 'Tôi không đồng ý',
    staticRule: 'Thumb_Down'
  },
  {
    id: 'tuyet_voi',
    label: 'tuyet_voi',
    vi: 'Tuyệt vời / OK',
    category: 'Ký hiệu tĩnh',
    description: 'Ngón cái chạm ngón trỏ tạo vòng tròn (OK), 3 ngón còn lại xòe',
    spokenVi: 'Tuyệt vời, rất tốt',
    staticRule: 'OK'
  },
  {
    id: 'yeu_thuong',
    label: 'yeu_thuong',
    vi: 'Tôi yêu bạn',
    category: 'Ký hiệu tĩnh',
    description: 'Giơ ngón cái, ngón trỏ và ngón út (I Love You sign)',
    spokenVi: 'Tôi yêu quý các bạn rất nhiều',
    staticRule: 'ILoveYou'
  },
  {
    id: 'chien_thang',
    label: 'chien_thang',
    vi: 'Chiến thắng (Chữ V)',
    category: 'Ký hiệu tĩnh',
    description: 'Ngón trỏ và ngón giữa giơ hình chữ V',
    spokenVi: 'Chiến thắng, hòa bình và niềm vui',
    staticRule: 'Victory'
  },
  {
    id: 'goi_cho_toi',
    label: 'goi_cho_toi',
    vi: 'Hãy gọi cho tôi',
    category: 'Ký hiệu tĩnh',
    description: 'Ngón cái và ngón út giơ tạo hình ống nghe điện thoại',
    spokenVi: 'Hãy gọi điện thoại cho tôi nhé',
    staticRule: 'Call_Me'
  },
  {
    id: 'chu_y',
    label: 'chu_y',
    vi: 'Xin chú ý / Chỉ lên',
    category: 'Ký hiệu tĩnh',
    description: 'Ngón trỏ giơ thẳng hướng lên trên',
    spokenVi: 'Xin mọi người hãy chú ý',
    staticRule: 'Pointing_Up'
  }
];

// Tích hợp từ điển chuẩn CED (Center of Research & Education for the Deaf - VieSign-Web)
import { CED_VSL_VOCABULARY } from './cedVocabulary.js';

CED_VSL_VOCABULARY.forEach(ced => {
  if (!VOCABULARY.some(v => v.id === ced.id || v.label === ced.token)) {
    VOCABULARY.push({
      id: ced.id,
      label: ced.token,
      vi: ced.vi,
      category: ced.category,
      description: ced.desc,
      instruction: ced.instruction,
      spokenVi: ced.vi,
      urgency: ced.urgency,
      tags: ced.tags
    });
  }
});
