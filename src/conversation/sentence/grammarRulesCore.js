/**
 * Nhóm quy tắc câu hội thoại tiếng Việt cốt lõi (Nhóm 0–3):
 * 0. Chào hỏi & Xác nhận cơ bản
 * 1. Khẩn cấp, Y tế & Sức khỏe
 * 2. Chào hỏi & Xã giao thường nhật
 * 3. Đồng ý, Xác nhận, Từ chối & Ý kiến
 */

export const GRAMMAR_RULES_CORE = [
  // ================= 0. CHÀO HỎI & XÁC NHẬN CƠ BẢN =================
  {
    tokens: ['chao_ban'],
    output: 'Xin chào bạn, rất vui được gặp bạn hôm nay!',
    urgency: 'low'
  },
  {
    tokens: ['chao'],
    output: 'Xin chào bạn, chúc bạn một ngày tốt lành và vui vẻ!',
    urgency: 'low'
  },
  {
    tokens: ['dong_y'],
    output: 'Tôi hoàn toàn đồng ý và nhất trí với bạn!',
    urgency: 'low'
  },
  {
    tokens: ['thumb_up'],
    output: 'Tuyệt vời, tôi rất thích và hoàn toàn đồng ý!',
    urgency: 'low'
  },
  // ================= 1. KHẨN CẤP, Y TẾ & SỨC KHỎE (20 mẫu) =================
  {
    tokens: ['cuu', 'dau'],
    output: 'Cứu tôi với, tôi đang bị thương rất đau đớn!',
    urgency: 'high'
  },
  {
    tokens: ['cuu', 'bac_si'],
    output: 'Làm ơn gọi bác sĩ giúp tôi với, tình huống rất khẩn cấp!',
    urgency: 'high'
  },
  {
    tokens: ['cuu', 'cap_cuu'],
    output: 'Làm ơn hãy gọi xe cấp cứu một một năm giúp tôi ngay lập tức!',
    urgency: 'high'
  },
  {
    tokens: ['cuu'],
    output: 'Cứu tôi với, tôi đang gặp tình huống nguy hiểm cần giúp đỡ khẩn cấp!',
    urgency: 'high'
  },
  {
    tokens: ['bac_si', 'cuu'],
    output: 'Bác sĩ ơi, làm ơn cứu tôi với!',
    urgency: 'high'
  },
  {
    tokens: ['dau_dau'],
    output: 'Tôi đang bị đau đầu dữ dội, cảm thấy rất choáng váng và hoa mắt.',
    urgency: 'medium'
  },
  {
    tokens: ['dau_bung'],
    output: 'Tôi bị đau bụng quằn quại, cần đi khám hoặc uống thuốc gấp.',
    urgency: 'medium'
  },
  {
    tokens: ['sot', 'thuoc'],
    output: 'Tôi đang bị sốt cao mê man, làm ơn cho tôi xin thuốc hạ sốt.',
    urgency: 'high'
  },
  {
    tokens: ['sot'],
    output: 'Tôi đang bị sốt cao, toàn thân nóng ran và mệt mỏi rã rời.',
    urgency: 'medium'
  },
  {
    tokens: ['thuoc', 'dau'],
    output: 'Làm ơn cho tôi xin thuốc giảm đau với ạ, tôi đau quá.',
    urgency: 'medium'
  },
  {
    tokens: ['thuoc'],
    output: 'Làm ơn cho tôi xin thuốc uống hoặc chỉ giúp tôi hiệu thuốc gần nhất.',
    urgency: 'medium'
  },
  {
    tokens: ['benh_vien'],
    output: 'Làm ơn đưa tôi đến bệnh viện gần nhất được không ạ?',
    urgency: 'high'
  },
  {
    tokens: ['khau_trang'],
    output: 'Làm ơn hãy đeo khẩu trang để đảm bảo an toàn phòng chống dịch bệnh.',
    urgency: 'low'
  },
  {
    tokens: ['met', 'ngu'],
    output: 'Người tôi mệt lử rồi, tôi cần tìm một chỗ nằm nghỉ ngơi một lát.',
    urgency: 'medium'
  },
  {
    tokens: ['met'],
    output: 'Hôm nay tôi cảm thấy trong người rất mệt mỏi và kiệt sức.',
    urgency: 'medium'
  },
  {
    tokens: ['khoe'],
    output: 'Cảm ơn bạn đã hỏi thăm, sức khỏe của tôi hôm nay rất tốt!',
    urgency: 'low'
  },
  {
    tokens: ['nguy_hiem'],
    output: 'Khu vực phía trước rất nguy hiểm, xin mọi người hãy cẩn thận lùi lại!',
    urgency: 'high'
  },
  {
    tokens: ['nga', 'dau'],
    output: 'Tôi vừa bị trượt chân ngã đau, không thể tự đứng dậy được.',
    urgency: 'high'
  },
  {
    tokens: ['chong_mat'],
    output: 'Tôi thấy trời đất quay cuồng, làm ơn đỡ tôi ngồi xuống với.',
    urgency: 'high'
  },
  {
    tokens: ['kho_tho'],
    output: 'Tôi đang cảm thấy tức ngực và rất khó thở, cần trợ giúp y tế khẩn cấp!',
    urgency: 'high'
  },

  // ================= 2. CHÀO HỎI & XÃ GIAO THƯỜNG NHẬT (20 mẫu) =================
  {
    tokens: ['chao_ban'],
    output: 'Xin chào bạn, rất vui được gặp bạn hôm nay!',
    urgency: 'low'
  },
  {
    tokens: ['chao', 'ban'],
    output: 'Xin chào bạn, chúc bạn một ngày tràn đầy năng lượng và niềm vui!',
    urgency: 'low'
  },
  {
    tokens: ['chao'],
    output: 'Xin chào bạn nhé!',
    urgency: 'low'
  },
  {
    tokens: ['cam_on', 'nhieu'],
    output: 'Xin chân thành cảm ơn bạn rất nhiều vì sự giúp đỡ quý báu này!',
    urgency: 'low'
  },
  {
    tokens: ['cam_on'],
    output: 'Xin cảm ơn bạn rất nhiều!',
    urgency: 'low'
  },
  {
    tokens: ['xin_loi', 'ban'],
    output: 'Tôi thành thật xin lỗi bạn vì đã làm phiền.',
    urgency: 'low'
  },
  {
    tokens: ['xin_loi'],
    output: 'Tôi xin lỗi bạn nhiều nhé!',
    urgency: 'low'
  },
  {
    tokens: ['tam_biet', 'ban'],
    output: 'Tạm biệt bạn nhé, chúc bạn thượng lộ bình an và hẹn sớm gặp lại!',
    urgency: 'low'
  },
  {
    tokens: ['tam_biet'],
    output: 'Tạm biệt nhé, chúc một ngày tốt lành!',
    urgency: 'low'
  },
  {
    tokens: ['hen_gap_lai'],
    output: 'Hẹn gặp lại bạn vào một ngày gần nhất nhé!',
    urgency: 'low'
  },
  {
    tokens: ['chuc_mung'],
    output: 'Nhiệt liệt chúc mừng bạn, bạn đã làm rất xuất sắc!',
    urgency: 'low'
  },
  {
    tokens: ['cho_mot_chut'],
    output: 'Xin vui lòng chờ tôi trong giây lát nhé.',
    urgency: 'low'
  },
  {
    tokens: ['noi_lai'],
    output: 'Xin lỗi, bạn có thể vui lòng nhắc lại một lần nữa được không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['viet_ra'],
    output: 'Tôi là người khiếm thính, bạn vui lòng viết nội dung ra giấy giúp tôi nhé.',
    urgency: 'low'
  },
  {
    tokens: ['hieu_roi'],
    output: 'Tôi đã hiểu rõ toàn bộ nội dung bạn vừa nói rồi, cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['chua_hieu'],
    output: 'Tôi vẫn chưa hiểu rõ lắm, bạn có thể giải thích chậm hơn được không?',
    urgency: 'low'
  },
  {
    tokens: ['call_me'],
    output: 'Hãy gọi điện thoại hoặc gửi tin nhắn cho tôi qua ứng dụng nhé!',
    urgency: 'low'
  },
  {
    tokens: ['peace'],
    output: 'Chúc bạn luôn luôn bình an, vui tươi và tràn đầy may mắn!',
    urgency: 'low'
  },
  {
    tokens: ['victory'],
    output: 'Chúc mừng chiến thắng vang dội, chúng ta đã thành công rồi!',
    urgency: 'low'
  },
  {
    tokens: ['pointing_up'],
    output: 'Xin mọi người hãy hướng sự chú ý về phía trước ạ!',
    urgency: 'low'
  },

  // ================= 3. ĐỒNG Ý, XÁC NHẬN, TỪ CHỐI & Ý KIẾN (16 mẫu) =================
  {
    tokens: ['dong_y', 'cam_on'],
    output: 'Tôi hoàn toàn đồng ý, xin chân thành cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['dong_y'],
    output: 'Được rồi, tôi hoàn toàn đồng ý với ý kiến của bạn!',
    urgency: 'low'
  },
  {
    tokens: ['thumb_up'],
    output: 'Tuyệt vời, tôi rất đồng ý với điều này!',
    urgency: 'low'
  },
  {
    tokens: ['ok'],
    output: 'Được rồi, đồng ý nhé, cứ tiến hành như vậy đi!',
    urgency: 'low'
  },
  {
    tokens: ['like'],
    output: 'Tôi rất thích điều này, thật là một ý tưởng tuyệt vời!',
    urgency: 'low'
  },
  {
    tokens: ['khong_dong_y'],
    output: 'Tôi không đồng ý với phương án này, cần xem xét lại.',
    urgency: 'low'
  },
  {
    tokens: ['dislike'],
    output: 'Tôi cảm thấy không thích hoặc chưa phù hợp với việc này.',
    urgency: 'low'
  },
  {
    tokens: ['co'],
    output: 'Dạ đúng vậy, chính xác là như thế ạ!',
    urgency: 'low'
  },
  {
    tokens: ['khong'],
    output: 'Dạ không phải, không đúng như vậy đâu ạ.',
    urgency: 'low'
  },
  {
    tokens: ['chinh_xac'],
    output: 'Rất chính xác, hoàn toàn không có gì sai sót!',
    urgency: 'low'
  },
  {
    tokens: ['suy_nghi'],
    output: 'Để tôi suy nghĩ thêm một chút về vấn đề này nhé.',
    urgency: 'low'
  },
  {
    tokens: ['tuy_ban'],
    output: 'Tùy bạn quyết định, tôi hoàn toàn tôn trọng ý kiến của bạn.',
    urgency: 'low'
  },
  {
    tokens: ['khong_sao'],
    output: 'Không sao đâu, không có gì to tát cả, bạn đừng bận tâm nhé!',
    urgency: 'low'
  },
  {
    tokens: ['chac_chan'],
    output: 'Tôi chắc chắn một trăm phần trăm về điều này.',
    urgency: 'low'
  },
  {
    tokens: ['khong_chac'],
    output: 'Tôi không chắc chắn lắm, để tôi kiểm tra lại đã nhé.',
    urgency: 'low'
  },
  {
    tokens: ['hay_lam'],
    output: 'Ý tưởng này hay và sáng tạo lắm, làm rất tốt!',
    urgency: 'low'
  }
];
