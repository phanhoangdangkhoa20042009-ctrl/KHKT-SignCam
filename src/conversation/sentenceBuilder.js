/**
 * Advanced Conversational Engine - Bộ Ghép Câu Hội Thoại Tự Nhiên Tiếng Việt
 * Chuyển đổi chuỗi ký hiệu thủ ngữ (VSL telegraphic tokens) thành câu nói tiếng Việt hoàn chỉnh,
 * chuẩn ngữ pháp, tự nhiên, giàu sắc thái biểu cảm và phát âm tròn vành rõ chữ.
 * 
 * Đã mở rộng hơn 100+ mẫu câu hội thoại thực tế đa ngữ cảnh:
 * 1. Chào hỏi & Xã giao thường nhật
 * 2. Nhu cầu ăn uống & Sinh hoạt thiết yếu
 * 3. Y tế, Khẩn cấp, Sức khỏe & Cấp cứu 115
 * 4. Đi lại, Hỏi đường, Phương tiện công cộng & Mua bán
 * 5. Cảm xúc, Tình cảm & Gia đình
 * 6. Học tập, Giao tiếp công việc & Kết nối xã hội
 * 7. Đồng ý, Xác nhận, Phủ định & Ý kiến cá nhân
 */

import { parseSignGlossToVietnamese } from './vietnameseToSignParser.js';
import { VslDialectAdapter } from '../recognition/vslDialectAdapter.js';
import { SpatialLocusTracker } from '../recognition/features/spatialLocusTracker.js';
import { VslBeamSearchDecoder } from '../recognition/vslBeamSearchDecoder.js';
// GeminiOrchestrator nạp lười qua dynamic import() trong synthesizeWithGemini(),
// để vendor-genai không bị kéo vào main chunk lúc mở app.

// Bảng tra cứu chuẩn hóa mã hiệu token sang từ tiếng Việt tự nhiên có dấu
export const TOKEN_VIETNAMESE_MAP = {
  dong_y: 'tôi đồng ý',
  thumb_up: 'tôi đồng ý',
  khong_dong_y: 'tôi không đồng ý',
  chao_ban: 'xin chào bạn',
  chao: 'xin chào',
  cam_on: 'xin cảm ơn',
  xin_loi: 'xin lỗi',
  tam_biet: 'tạm biệt',
  cuu: 'cứu tôi với',
  dau: 'tôi đang bị đau',
  bac_si: 'bác sĩ',
  cap_cuu: 'xe cấp cứu',
  dau_dau: 'đau đầu',
  dau_bung: 'đau bụng',
  sot: 'bị sốt cao',
  thuoc: 'thuốc uống',
  khau_trang: 'đeo khẩu trang',
  an: 'tôi muốn ăn cơm',
  uong: 'tôi muốn uống nước',
  ve_sinh: 'nhà vệ sinh',
  nha_ve_sinh: 'nhà vệ sinh',
  giup: 'xin hãy giúp tôi',
  ngu: 'tôi muốn nghỉ ngơi',
  yeu: 'tôi yêu bạn',
  vui: 'tôi rất vui',
  buon: 'tôi đang buồn',
  me: 'mẹ ơi',
  bo: 'bố ơi',
  ban: 'bạn bè',
  ok: 'tuyệt vời, đồng ý',
  like: 'tôi rất thích',
  dislike: 'tôi không thích',
  peace: 'bình an và chiến thắng',
  call_me: 'hãy gọi điện cho tôi',
  iloveyou: 'tôi yêu bạn rất nhiều',
  victory: 'chiến thắng',
  pointing_up: 'xin mọi người chú ý',
  khoe: 'tôi rất khỏe',
  met: 'tôi thấy mệt',
  di_dau: 'bạn đi đâu đấy',
  o_dau: 'ở đâu',
  bao_nhieu: 'bao nhiêu tiền',
  khi_nao: 'khi nào',
  benh_vien: 'bệnh viện',
  xe_bus: 'xe buýt',
  nuoc_loc: 'nước lọc',
  com: 'cơm',
  banh_mi: 'bánh mì',
  ngon: 'món ăn ngon lắm',
  no_roi: 'tôi no rồi',
  tien: 'tiền mặt',
  cho_hoi: 'cho tôi hỏi thăm',
  khong: 'không phải',
  co: 'có đúng',
  hieu_roi: 'tôi đã hiểu rồi',
  chua_hieu: 'tôi chưa hiểu rõ',
  noi_lai: 'làm ơn nói lại lần nữa',
  viet_ra: 'xin hãy viết ra giấy',
  ten_toi: 'tên tôi là',
  chuc_mung: 'chúc mừng bạn',
  hen_gap_lai: 'hẹn gặp lại nhé',
  cho_mot_chut: 'vui lòng chờ một chút',
  can_gap: 'tôi đang cần gấp',
  nguy_hiem: 'cảnh báo nguy hiểm'
};

// Bảng mẫu hơn 100 quy tắc câu hội thoại tự nhiên tiếng Việt
export const GRAMMAR_RULES = [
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
  },

  // ================= 4. NHU CẦU ĂN UỐNG & SINH HOẠT THIẾT YẾU (18 mẫu) =================
  {
    tokens: ['an', 'uong'],
    output: 'Tôi vừa đói vừa khát, muốn tìm chỗ mua đồ ăn và thức uống.',
    urgency: 'medium'
  },
  {
    tokens: ['an', 'com'],
    output: 'Tôi đang cảm thấy đói bụng, muốn đi ăn cơm trưa hoặc tối.',
    urgency: 'medium'
  },
  {
    tokens: ['an'],
    output: 'Tôi đang cảm thấy đói bụng, muốn ăn cơm hoặc chút đồ ăn nhẹ.',
    urgency: 'medium'
  },
  {
    tokens: ['uong', 'nuoc_loc'],
    output: 'Tôi đang rất khát, xin vui lòng cho tôi xin một ly nước lọc mát.',
    urgency: 'medium'
  },
  {
    tokens: ['uong'],
    output: 'Tôi đang rất khát nước, làm ơn cho tôi xin một cốc nước uống với ạ.',
    urgency: 'medium'
  },
  {
    tokens: ['banh_mi'],
    output: 'Tôi muốn mua một ổ bánh mì để ăn lót dạ.',
    urgency: 'low'
  },
  {
    tokens: ['ve_sinh', 'o_dau'],
    output: 'Làm ơn cho tôi hỏi nhà vệ sinh ở hướng nào vậy ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['ve_sinh'],
    output: 'Xin vui lòng chỉ giúp tôi lối đi đến nhà vệ sinh gần nhất ở đâu ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['giup', 'toi'],
    output: 'Bạn có thể vui lòng bớt chút thời gian giúp tôi việc này được không?',
    urgency: 'medium'
  },
  {
    tokens: ['giup'],
    output: 'Làm ơn hãy giúp tôi một tay với ạ!',
    urgency: 'medium'
  },
  {
    tokens: ['ngu'],
    output: 'Tôi cảm thấy rất buồn ngủ và mỏi mắt, cần được nghỉ ngơi một chút.',
    urgency: 'low'
  },
  {
    tokens: ['ngon'],
    output: 'Món ăn này thật sự rất thơm ngon và vừa miệng, cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['no_roi'],
    output: 'Tôi đã ăn no nê rồi, không thể ăn thêm được nữa, cảm ơn bạn!',
    urgency: 'low'
  },
  {
    tokens: ['nong_qua'],
    output: 'Thời tiết hôm nay nóng nực quá, bật quạt hoặc điều hòa giúp tôi với.',
    urgency: 'low'
  },
  {
    tokens: ['lanh_qua'],
    output: 'Trời hôm nay lạnh buốt quá, cho tôi xin một cốc nước ấm hoặc áo ấm.',
    urgency: 'low'
  },
  {
    tokens: ['xin_nuoc_am'],
    output: 'Cổ họng tôi bị rát, làm ơn cho tôi xin một cốc nước ấm.',
    urgency: 'medium'
  },
  {
    tokens: ['mua_do'],
    output: 'Tôi muốn mua một ít đồ dùng cá nhân, ở đây có cửa hàng tiện lợi nào không?',
    urgency: 'low'
  },
  {
    tokens: ['thanh_toan'],
    output: 'Làm ơn tính tiền giúp tôi bàn này với ạ.',
    urgency: 'low'
  },

  // ================= 5. ĐI LẠI, HỎI ĐƯỜNG & PHƯƠNG TIỆN (15 mẫu) =================
  {
    tokens: ['di_dau'],
    output: 'Bạn đang chuẩn bị đi đâu thế, có thể cho tôi đi cùng được không?',
    urgency: 'low'
  },
  {
    tokens: ['o_dau'],
    output: 'Cho tôi hỏi địa điểm này nằm ở vị trí nào vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['cho_hoi', 'duong'],
    output: 'Bác ơi cho cháu hỏi thăm đường đi về hướng này có đúng không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['cho_hoi', 've_sinh'],
    output: 'Bác ơi cho tôi hỏi thăm lối đi vào nhà vệ sinh ở đâu vậy ạ?',
    urgency: 'medium'
  },
  {
    tokens: ['xe_bus'],
    output: 'Trạm dừng xe buýt gần nhất ở chỗ nào vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['nha'],
    output: 'Bây giờ tôi muốn đón xe để trở về nhà.',
    urgency: 'low'
  },
  {
    tokens: ['lac_duong'],
    output: 'Tôi đang bị lạc đường và không tìm thấy lối ra, xin chỉ đường giúp tôi.',
    urgency: 'high'
  },
  {
    tokens: ['bao_nhieu', 'tien'],
    output: 'Món đồ này giá bao nhiêu tiền vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['bao_nhieu'],
    output: 'Tổng cộng chi phí là bao nhiêu tiền vậy ạ?',
    urgency: 'low'
  },
  {
    tokens: ['khi_nao'],
    output: 'Khoảng khi nào thì chuyến xe tiếp theo sẽ khởi hành ạ?',
    urgency: 'low'
  },
  {
    tokens: ['re_trai'],
    output: 'Đi thẳng rồi rẽ sang bên tay trái phải không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['re_phai'],
    output: 'Đi thêm một đoạn nữa rồi rẽ sang bên tay phải.',
    urgency: 'low'
  },
  {
    tokens: ['di_thang'],
    output: 'Cứ tiếp tục đi thẳng về phía trước theo hướng này.',
    urgency: 'low'
  },
  {
    tokens: ['taxi'],
    output: 'Làm ơn gọi giúp tôi một chiếc taxi hoặc xe ôm công nghệ với.',
    urgency: 'medium'
  },
  {
    tokens: ['xa_khong'],
    output: 'Từ đây đi bộ đến đó có xa lắm không ạ?',
    urgency: 'low'
  },
  {
    tokens: ['ve_xe'],
    output: 'Tôi muốn mua một vé xe để đi tuyến này.',
    urgency: 'low'
  },

  // ================= 6. CẢM XÚC, GIA ĐÌNH & TÌNH CẢM (15 mẫu) =================
  {
    tokens: ['iloveyou'],
    output: 'Tôi yêu quý và biết ơn mọi người rất nhiều!',
    urgency: 'low'
  },
  {
    tokens: ['yeu', 'me'],
    output: 'Mẹ ơi, con yêu thương mẹ nhiều lắm!',
    urgency: 'low'
  },
  {
    tokens: ['yeu', 'bo'],
    output: 'Bố ơi, con yêu quý bố rất nhiều!',
    urgency: 'low'
  },
  {
    tokens: ['yeu'],
    output: 'Tôi luôn dành trọn tình yêu thương cho bạn và gia đình!',
    urgency: 'low'
  },
  {
    tokens: ['vui', 'ban'],
    output: 'Hôm nay được gặp lại bạn tôi cảm thấy vô cùng hạnh phúc!',
    urgency: 'low'
  },
  {
    tokens: ['vui'],
    output: 'Hôm nay tâm trạng của tôi rất vui vẻ, phấn khởi và tràn ngập niềm vui!',
    urgency: 'low'
  },
  {
    tokens: ['buon'],
    output: 'Tôi đang có chuyện buồn phiền trong lòng, cảm thấy hơi cô đơn.',
    urgency: 'low'
  },
  {
    tokens: ['me'],
    output: 'Mẹ ơi, con ở đây này, mẹ qua đón con nhé!',
    urgency: 'low'
  },
  {
    tokens: ['bo'],
    output: 'Bố ơi, con có chuyện này muốn chia sẻ với bố.',
    urgency: 'low'
  },
  {
    tokens: ['ban'],
    output: 'Bạn ơi, tôi rất muốn được kết bạn và trò chuyện cùng bạn.',
    urgency: 'low'
  },
  {
    tokens: ['nho_nha'],
    output: 'Đi xa lâu ngày tôi cảm thấy rất nhớ nhà và người thân.',
    urgency: 'low'
  },
  {
    tokens: ['lo_lang'],
    output: 'Tôi cảm thấy khá bồn chồn và lo lắng về chuyện này.',
    urgency: 'low'
  },
  {
    tokens: ['tu_tin'],
    output: 'Chúng ta hãy cùng nhau cố gắng và luôn tự tin vào bản thân nhé!',
    urgency: 'low'
  },
  {
    tokens: ['tu_hao'],
    output: 'Tôi cảm thấy vô cùng tự hào về thành tích tuyệt vời của bạn!',
    urgency: 'low'
  },
  {
    tokens: ['chia_se'],
    output: 'Nếu bạn có tâm sự gì, hãy thoải mái chia sẻ cùng tôi nhé.',
    urgency: 'low'
  },

  // ================= 7. HỌC TẬP, CÔNG VIỆC & KẾT NỐI (12 mẫu) =================
  {
    tokens: ['hoc_tap'],
    output: 'Chúng mình cùng nhau ôn bài và học ngôn ngữ ký hiệu nhé!',
    urgency: 'low'
  },
  {
    tokens: ['bai_tap'],
    output: 'Bài tập hôm nay tương đối khó, bạn có thể hướng dẫn tôi được không?',
    urgency: 'low'
  },
  {
    tokens: ['thay_co'],
    output: 'Em xin kính chào thầy cô giáo ạ!',
    urgency: 'low'
  },
  {
    tokens: ['lop_hoc'],
    output: 'Bây giờ đã đến giờ vào lớp học rồi, chúng ta cùng vào thôi.',
    urgency: 'low'
  },
  {
    tokens: ['gio_tay'],
    output: 'Thưa thầy cô, em xin phép được phát biểu ý kiến ạ.',
    urgency: 'low'
  },
  {
    tokens: ['kiem_tra'],
    output: 'Chúc tất cả các bạn làm bài kiểm tra thật tự tin và đạt điểm cao!',
    urgency: 'low'
  },
  {
    tokens: ['cong_viec'],
    output: 'Công việc hôm nay đã được hoàn thành chỉn chu và đúng tiến độ.',
    urgency: 'low'
  },
  {
    tokens: ['hop_nhom'],
    output: 'Đã đến giờ họp nhóm thảo luận dự án nghiên cứu rồi nhé mọi người.',
    urgency: 'low'
  },
  {
    tokens: ['kinh_nghiem'],
    output: 'Đây là một bài học kinh nghiệm rất quý giá đối với bản thân tôi.',
    urgency: 'low'
  },
  {
    tokens: ['sang_tao'],
    output: 'Giải pháp này rất độc đáo và mang tính ứng dụng thực tiễn cao.',
    urgency: 'low'
  },
  {
    tokens: ['dong_doi'],
    output: 'Cảm ơn tinh thần đoàn kết tuyệt vời của toàn thể đồng đội chúng ta!',
    urgency: 'low'
  },
  {
    tokens: ['nghien_cuu'],
    output: 'Đề tài nghiên cứu khoa học kỹ thuật này mang ý nghĩa nhân văn sâu sắc.',
    urgency: 'low'
  }
];

export class SentenceBuilder {
  constructor(options = {}) {
    this.bufferWindowMs = options.bufferWindowMs || 3200;
    this.clauseSilenceMs = options.clauseSilenceMs || this.bufferWindowMs;
    this.recentTokens = [];
    this.committedClauses = [];
    this._lastBeamTimestamp = 0;
    this.politeMode = options.politeMode !== undefined ? options.politeMode : true;
    this.onSentenceReady = options.onSentenceReady || null;
    this.onClauseCommitted = options.onClauseCommitted || null;
    this.dialectAdapter = options.dialectAdapter || new VslDialectAdapter();
    this.locusTracker = options.locusTracker || new SpatialLocusTracker();
    this.beamDecoder = options.beamDecoder || new VslBeamSearchDecoder();
    this.geminiOrchestrator = options.geminiOrchestrator || null;
  }

  _normalizeGrammaticalMarker(markerOrNmm) {
    if (!markerOrNmm) return null;
    const raw = typeof markerOrNmm === 'object'
      ? (markerOrNmm.marker || markerOrNmm.grammaticalMarker || markerOrNmm.type || null)
      : markerOrNmm;
    if (!raw || typeof raw !== 'string') return null;
    const upper = raw.trim().toUpperCase();
    if (!upper || upper === 'NEUTRAL' || upper === 'NONE') return null;
    if (upper === 'QUESTION' || upper === 'POLAR_QUESTION') return 'POLAR_QUESTION';
    if (upper === 'WH_QUESTION') return 'WH_QUESTION';
    if (upper === 'NEGATION' || upper === 'NEGATIVE') return 'NEGATION';
    if (upper === 'EMPHASIS' || upper === 'EXCLAMATION') return 'EMPHASIS';
    return upper;
  }

  _canonicalizeToken(rawToken) {
    if (!rawToken || typeof rawToken !== 'string') return null;
    const rawKey = rawToken.toLowerCase().trim();
    if (!rawKey || rawKey === 'none' || rawKey === 'unknown') return null;
    return this.dialectAdapter ? this.dialectAdapter.resolveCanonicalToken(rawKey) : rawKey;
  }

  /**
   * Kết thúc mệnh đề hiện tại, lưu vào lịch sử câu đã hoàn tất với dấu câu chuẩn và reset cho mệnh đề tiếp theo.
   * @param {Object} [options={}]
   */
  commitClause(options = {}) {
    if (this.recentTokens.length === 0) {
      if (this.beamDecoder) this.beamDecoder.reset();
      this._lastBeamTimestamp = 0;
      return null;
    }

    const result = this.synthesizeSentence(options);
    const finalizedHyp = this.beamDecoder ? this.beamDecoder.finalize() : null;
    const commitTs = typeof options.timestamp === 'number' && Number.isFinite(options.timestamp)
      ? options.timestamp
      : (this._lastBeamTimestamp || (typeof performance !== 'undefined' ? performance.now() : Date.now()));

    let committedText = result?.text || '';
    if (committedText && !/[.!?]$/.test(committedText)) {
      committedText += '.';
    }

    const committed = result
      ? {
          ...result,
          text: committedText,
          committed: true,
          timestamp: commitTs,
          beamTokens: finalizedHyp?.tokens?.length ? finalizedHyp.tokens : [...result.rawTokens]
        }
      : null;

    if (committed) {
      this.committedClauses.push(committed);
      if (this.committedClauses.length > 25) {
        this.committedClauses.shift();
      }
      if (this.onClauseCommitted) {
        this.onClauseCommitted(committed);
      }
    }

    this.recentTokens = [];
    this._lastBeamTimestamp = 0;
    return committed;
  }

  /**
   * Kiểm tra khoảng lặng giữa các câu để tự động chốt mệnh đề trước và sẵn sàng cho câu mới liền mạch.
   * @param {number} [nowTimestamp=performance.now()]
   */
  checkSilenceTimeout(nowTimestamp = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
    if (this.recentTokens.length === 0 || this._lastBeamTimestamp <= 0) return null;
    if ((nowTimestamp - this._lastBeamTimestamp) > this.clauseSilenceMs) {
      return this.commitClause({ timestamp: nowTimestamp });
    }
    return null;
  }

  /**
   * Lấy toàn bộ văn bản nhiều mệnh đề đã chốt + mệnh đề đang ghép hiện tại.
   */
  getFullTranscript() {
    const parts = this.committedClauses.map(c => c.text).filter(Boolean);
    if (this.recentTokens.length > 0) {
      const active = this.synthesizeSentence();
      if (active && active.text) parts.push(active.text);
    }
    return parts.join(' ');
  }

  /**
   * Dịch chuỗi token hiện tại bằng Gemini 3.8 Flash Multimodal Brain
   * Thay thế hoàn toàn bảng tra cứu tĩnh, cho ra câu tự nhiên hoàn chỉnh kèm gợi ý phản hồi
   * @param {Object} [options={}]
   * @returns {Promise<{text: string, urgency: string, suggestedReplies: string[], source: string}>}
   */
  async synthesizeWithGemini(options = {}) {
    if (!this.geminiOrchestrator) {
      const { GeminiOrchestrator } = await import('../infrastructure/gemini/geminiOrchestrator.js');
      this.geminiOrchestrator = new GeminiOrchestrator(options.geminiOptions || {});
    }
    const currentTokenList = this.recentTokens.map(t => t.token);
    if (currentTokenList.length === 0) return null;
    return await this.geminiOrchestrator.translateVslSequence(currentTokenList);
  }

  /**
   * Tiếp nhận danh sách ứng viên cử chỉ từ bộ phân loại DTW / SignNet Ensemble qua thuật toán giải mã Beam Search.
   * Hỗ trợ cả 2 chữ ký:
   *   - addBeamStep(candidates, timestamp, options)
   *   - addBeamStep(candidates, { nmm, grammaticalMarker, directionalAgreement, timestamp })
   * Tự động chốt mệnh đề cũ khi vượt quá `clauseSilenceMs` và đồng bộ hồi tố (retroactive revision) toàn bộ chuỗi giả thuyết tốt nhất.
   * @param {Array<{token?: string, label?: string, distance?: number, confidence?: number, prob?: number}>} candidates
   * @param {number|Object} [timestampOrOptions]
   * @param {Object} [maybeOptions]
   */
  addBeamStep(candidates, timestampOrOptions = (typeof performance !== 'undefined' ? performance.now() : Date.now()), maybeOptions = {}) {
    if (!this.beamDecoder) {
      this.beamDecoder = new VslBeamSearchDecoder();
    }

    let timestamp = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let options = {};
    if (typeof timestampOrOptions === 'number' && Number.isFinite(timestampOrOptions)) {
      timestamp = timestampOrOptions;
      options = maybeOptions || {};
    } else if (timestampOrOptions && typeof timestampOrOptions === 'object') {
      options = timestampOrOptions;
      if (typeof options.timestamp === 'number' && Number.isFinite(options.timestamp)) {
        timestamp = options.timestamp;
      }
    }

    const rawList = Array.isArray(candidates) ? candidates : (candidates ? [candidates] : []);
    const normalizedCandidates = [];
    for (let i = 0; i < rawList.length; i++) {
      const c = rawList[i];
      if (!c) continue;
      const rawTok = typeof c === 'string' ? c : (c.token || c.label);
      const canonical = this._canonicalizeToken(rawTok);
      if (!canonical) continue;
      const conf = typeof c === 'object'
        ? (c.confidence !== undefined ? c.confidence : c.prob)
        : 0.85;
      normalizedCandidates.push({
        token: canonical,
        label: canonical,
        confidence: typeof conf === 'number' && Number.isFinite(conf) ? conf : undefined,
        distance: typeof c === 'object' ? c.distance : undefined,
        spatialRegion: typeof c === 'object' ? c.spatialRegion : undefined
      });
    }

    if (normalizedCandidates.length === 0) {
      return null;
    }

    // Chốt mệnh đề trước một cách mượt mà nếu người dùng ngừng tay vượt quá ngưỡng khoảng lặng
    let committedPrevious = null;
    if (this.recentTokens.length > 0 && this._lastBeamTimestamp > 0 && (timestamp - this._lastBeamTimestamp) > this.clauseSilenceMs) {
      committedPrevious = this.commitClause({ timestamp: this._lastBeamTimestamp });
    }

    const bestHyp = this.beamDecoder.step(normalizedCandidates, timestamp);
    if (!bestHyp || !bestHyp.tokens || bestHyp.tokens.length === 0) {
      return null;
    }

    const marker = this._normalizeGrammaticalMarker(options.grammaticalMarker || options.nmm || options.marker);
    const directionalAgreement = options.directionalAgreement || null;

    // Đồng bộ hồi tố toàn bộ chuỗi giả thuyết tốt nhất của Beam Search vào recentTokens
    // (khử lặp liền kề khi người dùng giữ nguyên 1 cử chỉ liên tiếp)
    const prevEntries = this.recentTokens;
    const syncedTokens = [];
    for (let i = 0; i < bestHyp.tokens.length; i++) {
      const tok = bestHyp.tokens[i];
      if (syncedTokens.length > 0 && syncedTokens[syncedTokens.length - 1].token === tok) {
        continue;
      }
      const isLast = i === bestHyp.tokens.length - 1;
      const prevEntry = prevEntries[i];
      syncedTokens.push({
        token: tok,
        timestamp: isLast ? timestamp : (prevEntry?.timestamp ?? timestamp),
        marker: isLast ? marker : (prevEntry?.marker ?? null),
        directionalAgreement: isLast ? directionalAgreement : (prevEntry?.directionalAgreement ?? null)
      });
    }

    this.recentTokens = syncedTokens;
    this._lastBeamTimestamp = timestamp;

    const sentenceResult = this.synthesizeSentence({
      ...options,
      grammaticalMarker: marker,
      directionalAgreement
    });

    if (sentenceResult) {
      sentenceResult.beamTokens = bestHyp.tokens.slice();
      sentenceResult.beamScore = bestHyp.score;
      sentenceResult.clauseIndex = this.committedClauses.length;
      if (committedPrevious) {
        sentenceResult.committedPrevious = committedPrevious;
      }
      if (this.onSentenceReady) {
        this.onSentenceReady(sentenceResult);
      }
    }

    return sentenceResult;
  }

  /**
   * Thêm một token vừa được nhận diện từ cử chỉ kèm ngữ cảnh phi thủ thế (Non-manual markers)
   * @param {string} token
   * @param {number} [timestamp=performance.now()]
   * @param {Object} [options={}]
   * @param {string} [options.grammaticalMarker] - POLAR_QUESTION, WH_QUESTION, NEGATION, AFFIRMATION, CONDITIONAL_TOPIC
   * @param {Object} [options.directionalAgreement] - Kết quả từ SpatialLocusTracker.resolveDirectionalAgreement
   */
  addToken(token, timestamp = performance.now(), options = {}) {
    if (!token || token === 'none' || token === 'unknown') return null;

    // Chuẩn hóa key và giải mã biến thể phương ngữ Bắc/Trung/Nam về mã chuẩn
    const rawKey = token.toLowerCase().trim();
    const normalizedKey = this.dialectAdapter ? this.dialectAdapter.resolveCanonicalToken(rawKey) : rawKey;

    // Dọn dẹp token đã quá thời gian trượt (Sliding buffer)
    this.recentTokens = this.recentTokens.filter(t => (timestamp - t.timestamp) <= this.bufferWindowMs);

    // Tránh thêm cùng 1 token trùng lặp liên tục khi người dùng đang giữ nguyên cử chỉ
    const last = this.recentTokens[this.recentTokens.length - 1];
    if (last && last.token === normalizedKey) {
      return null;
    }

    const marker = options.grammaticalMarker || options.marker || null;
    const directionalAgreement = options.directionalAgreement || null;
    this.recentTokens.push({ token: normalizedKey, timestamp, marker, directionalAgreement });

    // Phân tích và sinh câu hoàn chỉnh
    const sentenceResult = this.synthesizeSentence(options);
    if (sentenceResult && this.onSentenceReady) {
      this.onSentenceReady(sentenceResult);
    }
    return sentenceResult;
  }

  /**
   * Tổng hợp chuỗi tokens thành câu nói tự nhiên tiếng Việt chuẩn
   * @param {Object} [options={}]
   */
  synthesizeSentence(options = {}) {
    if (this.recentTokens.length === 0) return null;

    const currentTokenList = this.recentTokens.map(t => t.token);
    const lastEntry = this.recentTokens[this.recentTokens.length - 1];
    const marker = options.grammaticalMarker || (lastEntry ? lastEntry.marker : null);
    const agreement = options.directionalAgreement || (lastEntry ? lastEntry.directionalAgreement : null);

    // 0. Ưu tiên cao nhất: Động từ chuyển hướng không gian (Directional Agreement)
    if (agreement && agreement.isDirectional && agreement.synthesizedSentence) {
      return {
        text: agreement.synthesizedSentence,
        tokens: [agreement.subject.entityId, agreement.verb, agreement.object.entityId],
        urgency: 'low',
        rawTokens: [...currentTokenList],
        isDirectional: true
      };
    }

    // 1. Kiểm tra đối sánh đa token (ưu tiên quy tắc khớp nhiều token nhất trong mệnh đề hiện tại)
    let bestMultiRule = null;
    for (const rule of GRAMMAR_RULES) {
      if (rule.tokens.length > 1) {
        const matchesAll = rule.tokens.every(tk => currentTokenList.includes(tk));
        if (matchesAll && (!bestMultiRule || rule.tokens.length > bestMultiRule.tokens.length)) {
          bestMultiRule = rule;
        }
      }
    }
    if (bestMultiRule) {
      const res = {
        text: bestMultiRule.output,
        tokens: bestMultiRule.tokens,
        urgency: bestMultiRule.urgency,
        rawTokens: [...currentTokenList]
      };
      return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
    }

    // 1b. Khớp mô hình ngữ pháp FST VSL đa token (Ý tưởng 16: SOV, Negation, Time-First) & ghép mệnh đề đa từ
    if (currentTokenList.length > 1) {
      const fstRes = parseSignGlossToVietnamese(currentTokenList, { politeMode: this.politeMode });
      if (fstRes && fstRes.pattern && fstRes.pattern !== 'GENERAL_SYNTHESIS' && fstRes.pattern !== 'EMPTY' && fstRes.pattern !== 'SINGLE_TOKEN') {
        const res = {
          text: fstRes.text,
          tokens: fstRes.tokens,
          urgency: 'low',
          pattern: fstRes.pattern,
          rawTokens: [...currentTokenList]
        };
        return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
      }

      // Ghép mệnh đề đa từ tự nhiên khi chuỗi 2-5 ký hiệu không trùng quy tắc cố định (không bỏ rơi các từ đứng trước)
      const assembledText = this._assembleMultiWordClause(currentTokenList, fstRes);
      if (assembledText) {
        const res = {
          text: assembledText,
          tokens: [...currentTokenList],
          urgency: this._inferClauseUrgency(currentTokenList),
          pattern: 'CONTINUOUS_CLAUSE',
          rawTokens: [...currentTokenList]
        };
        return this._applyNonManualModulation(res, currentTokenList[currentTokenList.length - 1], marker);
      }
    }

    // 2. Đối sánh token đơn mới nhất với bảng quy tắc chuẩn
    const lastToken = currentTokenList[currentTokenList.length - 1];
    for (const rule of GRAMMAR_RULES) {
      if (rule.tokens.length === 1 && rule.tokens[0] === lastToken) {
        const res = {
          text: rule.output,
          tokens: [lastToken],
          urgency: rule.urgency,
          rawTokens: [...currentTokenList]
        };
        return this._applyNonManualModulation(res, lastToken, marker);
      }
    }

    // 3. Fallback thông minh: Tuyệt đối KHÔNG có "Tôi muốn nói:", không in raw key gạch dưới
    const rawPhrase = TOKEN_VIETNAMESE_MAP[lastToken] || lastToken.replace(/_/g, ' ');
    let naturalSentence = rawPhrase.charAt(0).toUpperCase() + rawPhrase.slice(1);
    if (!naturalSentence.endsWith('.') && !naturalSentence.endsWith('!') && !naturalSentence.endsWith('?')) {
      naturalSentence += '!';
    }

    const res = {
      text: naturalSentence,
      tokens: [lastToken],
      urgency: 'low',
      rawTokens: [...currentTokenList]
    };
    return this._applyNonManualModulation(res, lastToken, marker);
  }

  /**
   * Ghép mệnh đề đa từ liên tục thành câu tiếng Việt tự nhiên, không bị lặp từ "tôi" hoặc ký tự gạch dưới.
   * @private
   */
  _assembleMultiWordClause(tokenList, fstRes = null) {
    if (!Array.isArray(tokenList) || tokenList.length < 2) return null;

    if (fstRes && typeof fstRes.text === 'string' && fstRes.text.trim() && !fstRes.text.includes('_')) {
      let text = fstRes.text.trim();
      if (!/[.!?]$/.test(text)) {
        const isQuestion = tokenList.some(t => t === 'o_dau' || t === 'di_dau' || t === 'bao_nhieu' || t === 'khi_nao');
        text += isQuestion ? '?' : '.';
      }
      return text;
    }

    const compactLexicon = {
      toi: 'tôi',
      ban: 'bạn',
      me: 'mẹ',
      bo: 'bố',
      chao: 'xin chào',
      chao_ban: 'xin chào bạn',
      cam_on: 'cảm ơn',
      xin_loi: 'xin lỗi',
      tam_biet: 'tạm biệt',
      hen_gap_lai: 'hẹn gặp lại',
      khoe: 'khỏe',
      met: 'mệt',
      vui: 'rất vui',
      buon: 'buồn',
      yeu: 'yêu',
      an: 'ăn',
      uong: 'uống',
      com: 'cơm',
      banh_mi: 'bánh mì',
      nuoc_loc: 'nước lọc',
      ngon: 'rất ngon',
      no_roi: 'no rồi',
      ve_sinh: 'nhà vệ sinh',
      nha_ve_sinh: 'nhà vệ sinh',
      o_dau: 'ở đâu',
      di_dau: 'đi đâu',
      bao_nhieu: 'bao nhiêu',
      tien: 'tiền',
      cho_hoi: 'cho tôi hỏi',
      cuu: 'cứu tôi với',
      can_gap: 'cần gấp',
      bac_si: 'bác sĩ',
      cap_cuu: 'xe cấp cứu',
      benh_vien: 'bệnh viện',
      thuoc: 'thuốc',
      dau: 'bị đau',
      dau_dau: 'đau đầu',
      dau_bung: 'đau bụng',
      sot: 'bị sốt',
      giup: 'giúp đỡ',
      dong_y: 'đồng ý',
      khong_dong_y: 'không đồng ý',
      hieu_roi: 'đã hiểu rồi',
      chua_hieu: 'chưa hiểu',
      noi_lai: 'nói lại giúp tôi',
      viet_ra: 'viết ra giấy',
      xe_bus: 'xe buýt',
      ngu: 'nghỉ ngơi',
      hoc_tap: 'học tập',
      ten_toi: 'tên tôi là'
    };

    const parts = [];
    for (let i = 0; i < tokenList.length; i++) {
      const tk = tokenList[i];
      let word = compactLexicon[tk] || TOKEN_VIETNAMESE_MAP[tk] || tk.replace(/_/g, ' ');
      if (i > 0 && word.startsWith('tôi ') && parts.some(p => p === 'tôi' || p.startsWith('tôi '))) {
        word = word.slice(4);
      }
      if (word) parts.push(word);
    }
    if (parts.length === 0) return null;

    let joined = parts.join(' ').replace(/\s+/g, ' ').trim();
    joined = joined.charAt(0).toUpperCase() + joined.slice(1);
    const isQuestion = tokenList.some(t => t === 'o_dau' || t === 'di_dau' || t === 'bao_nhieu' || t === 'khi_nao');
    if (this.politeMode && isQuestion && !joined.endsWith('ạ')) {
      joined += ' ạ?';
    } else if (!/[.!?]$/.test(joined)) {
      joined += isQuestion ? '?' : '.';
    }
    return joined;
  }

  _inferClauseUrgency(tokenList) {
    const highSet = new Set(['cuu', 'cap_cuu', 'nguy_hiem', 'can_gap', 'benh_vien', 'kho_tho']);
    const medSet = new Set(['dau', 'dau_dau', 'dau_bung', 'sot', 'thuoc', 'bac_si', 'giup', 've_sinh', 'nha_ve_sinh']);
    if (tokenList.some(t => highSet.has(t))) return 'high';
    if (tokenList.some(t => medSet.has(t))) return 'medium';
    return 'low';
  }

  /**
   * Biến đổi câu nói theo Ngữ pháp Phi thủ thế (Non-Manual Grammar Markers)
   * @private
   */
  _applyNonManualModulation(res, lastToken, marker) {
    if (!res || !marker || marker === 'NEUTRAL') return res;

    // 1. Câu hỏi Nghi vấn Yes/No (POLAR_QUESTION: Nhướng mày AU1+AU2)
    if (marker === 'POLAR_QUESTION') {
      const polarMap = {
        khoe: 'Bạn có khỏe không?',
        dong_y: 'Bạn có đồng ý không?',
        an: 'Bạn có muốn ăn cơm không?',
        uong: 'Bạn có muốn uống nước không?',
        hieu_roi: 'Bạn đã hiểu rõ chưa?',
        chao_ban: 'Bạn có khỏe không, hôm nay thế nào?',
        chao: 'Chào bạn, bạn có khỏe không?'
      };
      if (polarMap[lastToken]) {
        res.text = polarMap[lastToken];
      } else {
        // Biến câu trần thuật thành câu hỏi nghi vấn
        let clean = res.text.replace(/[\.!]$/, '');
        if (clean.startsWith('Tôi ')) {
          res.text = clean.replace(/^Tôi /, 'Bạn có ') + ' không?';
        } else {
          res.text = clean + ' phải không ạ?';
        }
      }
      res.grammaticalMarker = marker;
      return res;
    }

    // 2. Phủ định (NEGATION: Lắc đầu hoặc bĩu môi AU15)
    if (marker === 'NEGATION') {
      const negMap = {
        dong_y: 'Tôi không đồng ý!',
        khoe: 'Tôi không được khỏe lắm.',
        an: 'Tôi không muốn ăn cơm lúc này.',
        uong: 'Tôi không muốn uống nước.',
        hieu_roi: 'Tôi chưa hiểu rõ, xin hãy nói lại.',
        like: 'Tôi không thích điều này.',
        co: 'Không có.'
      };
      if (negMap[lastToken]) {
        res.text = negMap[lastToken];
      } else {
        let clean = res.text.replace(/[\.!]$/, '');
        if (clean.includes(' đồng ý')) {
          res.text = clean.replace(' đồng ý', ' không đồng ý') + '!';
        } else if (clean.startsWith('Tôi ')) {
          res.text = clean.replace(/^Tôi /, 'Tôi không ') + '.';
        } else {
          res.text = 'Không phải, ' + clean.charAt(0).toLowerCase() + clean.slice(1) + '.';
        }
      }
      res.grammaticalMarker = marker;
      return res;
    }

    // 3. Câu hỏi Wh- (WH_QUESTION: Chau mày AU4)
    if (marker === 'WH_QUESTION') {
      if (!res.text.endsWith('?')) {
        res.text = res.text.replace(/[\.!]$/, '') + '?';
      }
      res.grammaticalMarker = marker;
      return res;
    }

    // 4. Nhấn mạnh / Cảm thán (EMPHASIS)
    if (marker === 'EMPHASIS') {
      res.text = res.text.replace(/[\.!?]+$/, '') + '!';
      res.grammaticalMarker = marker;
      return res;
    }

    return res;
  }

  /**
   * Xóa bộ đệm
   */
  clear() {
    this.recentTokens = [];
    this.committedClauses = [];
    this._lastBeamTimestamp = 0;
    if (this.beamDecoder) {
      this.beamDecoder.reset();
    }
  }
}
