/**
 * VietnameseToSignParser: Bộ phân tích cú pháp tiếng Việt sang chuỗi VSL Gloss
 * Phục vụ Robot / 3D Avatar múa tay biểu thị ngôn ngữ ký hiệu theo giọng nói thời gian thực.
 * - Chuẩn hóa câu nói tiếng Việt thành chuỗi từ tố thủ ngữ VSL chuẩn.
 * - Khớp các cụm từ ghép, từ đồng nghĩa và từ đàm thoại thiết yếu.
 * - Tự động nhận diện tên riêng hoặc từ lạ để chuyển thành đánh vần ngón tay (Fingerspelling).
 */

import { VSLGrammarEngine } from './vslGrammarEngine.js';
import { registerMotionLibraryPoseKeys } from '../avatar/poses/poseKeyResolver.js';
export { VSLGrammarEngine };

export const VSL_PHRASE_DICTIONARY = [
  // Cụm 4-3 từ ưu tiên khớp trước
  { phrases: ['xin chào bạn', 'chào bạn nhé', 'xin chào', 'chào bạn', 'chào', 'xin chao ban', 'xin chao', 'chao ban', 'hello', 'hi'], token: 'chao_ban' },
  { phrases: ['cảm ơn bạn rất nhiều', 'cảm ơn bạn', 'cám ơn bạn', 'cảm ơn', 'cám ơn', 'cam on', 'thank you', 'thanks'], token: 'cam_on' },
  { phrases: ['tôi xin lỗi bạn', 'xin lỗi bạn', 'tôi xin lỗi', 'xin lỗi', 'xin loi', 'sorry'], token: 'xin_loi' },
  { phrases: ['tạm biệt hẹn gặp lại', 'tạm biệt bạn', 'tạm biệt', 'tam biet', 'goodbye', 'bye'], token: 'tam_biet' },
  { phrases: ['hẹn gặp lại', 'mai gặp lại', 'hen gap lai', 'see you'], token: 'hen_gap_lai' },
  { phrases: ['bạn có khỏe không', 'bạn khỏe không', 'khỏe không', 'ban co khoe khong', 'ban khoe khong', 'khoe khong'], token: 'khoe_khong' },
  { phrases: ['bạn tên là gì', 'xin hỏi bạn tên gì', 'bạn tên gì', 'tên là gì', 'tên bạn là gì', 'tên là', 'ten gi'], token: 'ten_gi' },
  { phrases: ['tên tôi là', 'tên tôi', 'tên của tôi'], token: 'ho_ten', tokens: ['ho_ten', 'toi'] },
  { phrases: ['làm ơn cứu tôi với', 'cứu tôi với', 'cứu tôi', 'cứu với', 'khẩn cấp', 'bị ngã', 'ngã', 'sos'], token: 'cuu_toi' },
  { phrases: ['giúp tôi với', 'hãy giúp tôi', 'cần giúp đỡ', 'làm ơn giúp', 'giúp đỡ', 'giup do', 'giup toi', 'help me', 'help'], token: 'giup_do' },
  { phrases: ['uống nước', 'cho tôi nước', 'khát nước', 'khát', 'nước uống', 'nước lọc', 'ly nước lọc', 'một ly nước lọc', 'can nuoc', 'uong nuoc', 'khat nuoc', 'nuoc uong'], token: 'uong_nuoc' },
  { phrases: ['đói bụng', 'ăn cơm', 'đói quá', 'đói', 'doi bung', 'an com', 'doi qua'], token: 'doi_bung' },
  { phrases: ['đi bệnh viện', 'đến bệnh viện', 'bệnh viện', 'di benh vien', 'benh vien', 'hospital'], token: 'di_benh_vien' },
  { phrases: ['khám bệnh', 'đi khám bệnh', 'chữa bệnh', 'kham benh'], token: 'kham_benh' },
  { phrases: ['bác sĩ', 'bác sỹ', 'bac si', 'doctor'], token: 'bac_si' },
  { phrases: ['đau đầu mệt mỏi', 'đau đầu', 'đau mệt', 'bị đau', 'mệt mỏi', 'mệt', 'nhức đầu', 'dau met', 'dau dau', 'met moi'], token: 'dau_met' },
  { phrases: ['đau bụng', 'quặn bụng', 'bị đau bụng', 'dau bung'], token: 'dau_bung' },
  { phrases: ['hiệu thuốc', 'nhà thuốc', 'tiệm thuốc', 'hieu thuoc', 'pharmacy'], token: 'hieu_thuoc' },
  { phrases: ['uống thuốc', 'mua thuốc', 'thuốc', 'uong thuoc', 'mua thuoc', 'medicine'], token: 'uong_thuoc' },
  { phrases: ['đi vệ sinh', 'nhà vệ sinh', 'toilet', 'wc', 've sinh', 'nha ve sinh'], token: 've_sinh' },
  { phrases: ['nghỉ ngơi', 'nằm nghỉ', 'đi ngủ', 'ngủ ngon', 'ngủ', 'nghi ngoi', 'sleep'], token: 'nghi_ngoi' },
  { phrases: ['một ly cà phê sữa đá giá bao nhiêu tiền', 'ly cà phê sữa đá giá bao nhiêu tiền', '1 ly cà phê giá bao nhiêu tiền', 'một ly cà phê giá bao nhiêu tiền'], token: '1_ly_ca_phe_gia_bao_nhieu_tien' },
  { phrases: ['hết bao nhiêu tiền', 'giá bao nhiêu tiền', 'bao nhiêu tiền', 'giá bao nhiêu', 'bao nhieu tien', 'how much'], token: 'bao_nhieu_tien' },
  { phrases: ['ở chỗ nào', 'ở đâu', 'chỗ nào', 'nơi nào', 'o dau', 'cho nao', 'noi nao', 'where'], token: 'o_dau' },
  { phrases: ['đi đâu', 'đến đâu', 'di dau', 'where to'], token: 'di_dau' },
  { phrases: ['mẹ ơi', 'mẹ yêu', 'người mẹ', 'mẹ', 'me oi', 'mother'], token: 'me_oi' },
  { phrases: ['bố ơi', 'ba ơi', 'bố yêu', 'người cha', 'bố', 'bo oi', 'father'], token: 'bo_oi' },
  { phrases: ['bạn bè', 'người bạn', 'bạn thân', 'ban be', 'friend'], token: 'ban_be' },
  { phrases: ['chờ một chút', 'đợi một chút', 'chờ tí', 'đợi tí', 'nói chậm lại', 'chậm lại', 'chậm', 'cho mot chut', 'wait'], token: 'cho_mot_chut' },
  { phrases: ['trời nóng', 'nóng quá', 'thời tiết nóng', 'troi nong', 'hot'], token: 'troi_nong' },
  { phrases: ['trời lạnh', 'lạnh quá', 'thời tiết lạnh', 'troi lanh', 'cold'], token: 'troi_lanh' },
  { phrases: ['tôi đồng ý', 'rất đồng ý', 'đồng ý', 'hợp lý', 'đúng', 'dong y', 'agree', 'yes', 'like'], token: 'dong_y' },
  { phrases: ['tôi không đồng ý'], token: 'khong_dong_y', tokens: ['toi', 'khong_dong_y'] },
  { phrases: ['không đồng ý', 'không chịu', 'không', 'chưa', 'đừng', 'chẳng', 'khong dong y', 'khong', 'chua', 'disagree', 'no'], token: 'khong_dong_y' },
  { phrases: ['rất tuyệt vời', 'tuyệt vời', 'quá tốt', 'rất tốt', 'tuyet voi', 'great', 'ok'], token: 'tuyet_voi' },
  { phrases: ['tôi yêu bạn', 'yêu bạn', 'yêu thương', 'yeu thuong', 'i love you', 'ily'], token: 'yeu_thuong' },
  { phrases: ['chiến thắng', 'hòa bình', 'chien thang', 'peace'], token: 'chien_thang' },
  { phrases: ['xin chú ý', 'hãy chú ý', 'chú ý', 'chu y', 'attention'], token: 'chu_y' },
  { phrases: ['dừng lại', 'hãy dừng lại', 'dung lai', 'stop'], token: 'dung_lai' },
  { phrases: ['cố lên', 'cố gắng lên', 'co len', 'fighting'], token: 'co_len' },
  { phrases: ['bình tĩnh', 'hãy bình tĩnh', 'binh tinh', 'calm down'], token: 'binh_tinh' },
  { phrases: ['rất vui vẻ', 'rất vui', 'vui vẻ', 'hạnh phúc', 'rat vui', 'happy'], token: 'rat_vui' },
  { phrases: ['hôm nay', 'ngày hôm nay', 'năm nay', 'hom nay', 'today'], token: 'hom_nay' },
  { phrases: ['ngày mai', 'ngay mai', 'tomorrow'], token: 'ngay_mai' },
  { phrases: ['anh tôi', 'anh trai tôi'], token: 'anh_trai', tokens: ['anh_trai', 'toi'] },
  { phrases: ['chị tôi', 'chị gái tôi'], token: 'chi_gai', tokens: ['chi_gai', 'toi'] },
  { phrases: ['em tôi', 'em út tôi'], token: 'em_ut', tokens: ['em_ut', 'toi'] },
  { phrases: ['tôi', 'mình', 'em', 'toi'], token: 'toi' },
  { phrases: ['bạn', 'anh', 'chị', 'ban', 'you'], token: 'ban' },
  { phrases: ['muốn', 'phải', 'muon', 'want'], token: 'muon' },
  { phrases: ['ăn', 'an', 'eat'], token: 'an' },
  // 10 Chủ đề bổ sung theo Giáo trình VSL Trần Thị Thiệp
  { phrases: ['ông bà nội', 'ông nội', 'ong noi'], token: 'ong_noi' },
  { phrases: ['ông bà', 'ông', 'bà', 'ong ba', 'grandparents'], token: 'ong_ba' },
  { phrases: ['anh chị em', 'anh em', 'chị em', 'anh chi em', 'siblings'], token: 'anh_chi_em' },
  { phrases: ['gia đình', 'về quê', 'quê', 'sống', 'nhà', 'gia dinh', 'family'], token: 'gia_dinh' },
  { phrases: ['trường học', 'ngôi trường', 'tiểu học', 'trường', 'truong hoc', 'school'], token: 'truong_hoc' },
  { phrases: ['thầy cô giáo', 'thầy giáo', 'cô giáo', 'thầy cô', 'thay co', 'teacher'], token: 'thay_co' },
  { phrases: ['học tập', 'học bài', 'đi học', 'môn toán', 'toán', 'học', 'hoc tap', 'hoc bai', 'di hoc', 'study'], token: 'hoc_tap' },
  { phrases: ['sách vở', 'quyển sách', 'sách', 'sach vo', 'book'], token: 'sach_vo' },
  { phrases: ['công nhân', 'thợ', 'đi làm', 'làm việc', 'cong nhan', 'worker'], token: 'cong_nhan' },
  { phrases: ['công an', 'cảnh sát', 'cong an', 'police'], token: 'cong_an' },
  { phrases: ['trời mưa to', 'trời mưa', 'mưa to', 'mưa', 'troi mua to', 'troi mua', 'rain'], token: 'troi_mua' },
  { phrases: ['trời nắng to', 'trời nắng', 'nắng to', 'nắng', 'troi nang to', 'troi nang', 'sunny'], token: 'troi_nang' },
  { phrases: ['con chó', 'chó con', 'chó', 'con cho', 'dog'], token: 'con_cho' },
  { phrases: ['con mèo', 'mèo con', 'mèo', 'con meo', 'cat'], token: 'con_meo' },
  { phrases: ['con chim', 'chim chóc', 'chim', 'con chim', 'bird'], token: 'con_chim' },
  { phrases: ['xe máy', 'đi xe máy', 'xe may', 'motorbike'], token: 'xe_may' },
  { phrases: ['xe đạp', 'đi xe đạp', 'xe dap', 'bicycle'], token: 'xe_dap' },
  { phrases: ['đi ô tô', 'xe ô tô', 'ô tô', 'xe hơi', 'di o to', 'o to', 'car'], token: 'o_to' },
  // Mở rộng toàn diện 10 chủ đề Giáo trình VSL Trần Thị Thiệp phục vụ dịch ngược ra POV
  { phrases: ['họ và tên', 'họ tên', 'tên', 'ho ten', 'full name'], token: 'ho_ten' },
  { phrases: ['vui vẻ', 'vui quá', 'vui ve', 'cheerful'], token: 'vui_ve' },
  { phrases: ['khiếm thính', 'người khiếm thính', 'người điếc', 'khiem thinh', 'nguoi diec', 'deaf'], token: 'khiem_thinh' },
  { phrases: ['con cái', 'các con', 'con cai', 'children'], token: 'con_cai' },
  { phrases: ['anh trai', 'anh ca', 'older brother'], token: 'anh_trai' },
  { phrases: ['chị gái', 'chị ca', 'chi gai', 'older sister'], token: 'chi_gai' },
  { phrases: ['em út', 'em be', 'em ut', 'youngest sibling'], token: 'em_ut' },
  { phrases: ['chú bác', 'cô chú', 'cô', 'chu bac', 'uncle'], token: 'chu_bac' },
  { phrases: ['lớp học', 'phòng học', 'lớp', 'lop hoc', 'classroom'], token: 'lop_hoc' },
  { phrases: ['làm bài tập', 'bài tập', 'làm bài', 'lam bai tap', 'bai tap', 'homework'], token: 'bai_tap' },
  { phrases: ['thi cử', 'kỳ thi', 'thi cu', 'exam'], token: 'thi_cu' },
  { phrases: ['bút viết', 'cây bút', 'but viet', 'pen'], token: 'but_viet' },
  { phrases: ['thư viện', 'phòng đọc', 'thu vien', 'library'], token: 'thu_vien' },
  { phrases: ['cô giáo viên', 'giáo viên', 'giảng bài', 'dạy', 'giao vien'], token: 'giao_vien' },
  { phrases: ['bộ đội', 'quân nhân', 'bo doi', 'soldier'], token: 'bo_doi' },
  { phrases: ['kỹ sư', 'thiết kế', 'ky su', 'engineer'], token: 'ky_su' },
  { phrases: ['nông dân', 'bác nông dân', 'nong dan', 'farmer'], token: 'nong_dan' },
  { phrases: ['cô y tá', 'y tá', 'điều dưỡng', 'co y ta', 'y ta', 'nurse'], token: 'y_ta' },
  { phrases: ['bác tài xế', 'tài xế', 'bác tài', 'lái xe', 'tai xe', 'driver'], token: 'tai_xe' },
  { phrases: ['ăn sáng', 'bữa sáng', 'an sang', 'breakfast'], token: 'an_sang' },
  { phrases: ['uống trà', 'nước chè', 'uống cà phê', 'quán cà phê', 'cà phê', 'uong tra', 'tea', 'coffee'], token: 'uong_tra' },
  { phrases: ['tắm rửa', 'đi tắm', 'tam rua', 'bath'], token: 'tam_rua' },
  { phrases: ['mặc quần áo', 'thay quần áo', 'quần áo', 'áo', 'mac quan ao', 'dressed'], token: 'mac_quan_ao' },
  { phrases: ['nấu ăn', 'làm bếp', 'nấu cơm', 'nau an', 'cook'], token: 'nau_an' },
  { phrases: ['gió bão', 'gió to', 'bão', 'gio bao', 'storm'], token: 'gio_bao' },
  { phrases: ['sấm chớp', 'sấm sét', 'chớp', 'sam chop', 'lightning'], token: 'sam_chop' },
  { phrases: ['mặt trời', 'ông mặt trời', 'buổi sáng', 'từ sáng', 'sáng nay', 'mat troi', 'sun'], token: 'mat_troi' },
  { phrases: ['mặt trăng', 'ánh trăng', 'tối nay', 'buổi tối', 'mat trang', 'moon'], token: 'mat_trang' },
  { phrases: ['mây trời', 'mây trắng', 'may troi', 'cloud'], token: 'may_troi' },
  { phrases: ['cầu vồng', 'bảy sắc cầu vồng', 'màu', 'cau vong', 'rainbow'], token: 'cau_vong' },
  { phrases: ['con cá', 'cá', 'con ca', 'fish'], token: 'con_ca' },
  { phrases: ['con gà', 'gà', 'con ga', 'chicken'], token: 'con_ga' },
  { phrases: ['con bò', 'bò', 'con bo', 'cow'], token: 'con_bo' },
  { phrases: ['con lợn', 'lợn', 'heo', 'con lon', 'pig'], token: 'con_lon' },
  { phrases: ['con ngựa', 'ngựa', 'con ngua', 'horse'], token: 'con_ngua' },
  { phrases: ['cây xanh', 'trồng cây', 'cay xanh', 'tree'], token: 'cay_xanh' },
  { phrases: ['bông hoa', 'hoa tươi', 'hoa', 'bong hoa', 'flower'], token: 'bong_hoa' },
  { phrases: ['đi máy bay', 'máy bay', 'phi cơ', 'may bay', 'plane'], token: 'may_bay' },
  { phrases: ['đi tàu hỏa', 'tàu hỏa', 'xe lửa', 'tau hoa', 'train'], token: 'tau_hoa' },
  { phrases: ['trạm xe buýt', 'bến xe buýt', 'xe buýt', 'tram xe buyt', 'bus stop'], token: 'tram_xe_buyt' },
  { phrases: ['đi chợ', 'chợ', 'siêu thị', 'mua bán', 'mua sắm', 'di cho', 'sieu thi', 'mua ban', 'market'], token: 'cho_mua_ban' },
  // Bổ sung chủ đề thực tế từ corpus 33 video VSL + từ vựng đời thường
  { phrases: ['đối diện', 'ở đối diện', 'doi dien', 'opposite'], token: 'doi_dien' },
  { phrases: ['mùa đông', 'mua dong', 'winter'], token: 'mua_dong' },
  { phrases: ['mùa xuân', 'mua xuan', 'spring'], token: 'mua_xuan' },
  { phrases: ['mùa thu', 'mua thu', 'autumn', 'fall'], token: 'mua_thu' },
  { phrases: ['thèm ăn', 'thèm quá', 'thèm', 'nhiều', 'crave'], token: 'them' },
  { phrases: ['người yêu', 'bạn trai', 'bạn gái', 'nguoi yeu', 'lover'], token: 'nguoi_yeu' },
  { phrases: ['làm quen', 'rất vui làm quen', 'lam quen', 'get to know'], token: 'lam_quen' },
  { phrases: ['giao tiếp', 'trò chuyện', 'ngôn ngữ ký hiệu', 'thủ ngữ', 'ý kiến', 'dặn', 'nói', 'giao tiep', 'communicate'], token: 'giao_tiep' },
  { phrases: ['hiểu không', 'có hiểu không', 'hieu khong', 'understand'], token: 'hieu_khong' },
  { phrases: ['thích không', 'có thích không', 'thich khong', 'do you like'], token: 'thich_khong' },
  // Bổ sung định hướng, ẩm thực và động từ giao tiếp đời thường (tránh fingerspelling ngoài tên riêng)
  { phrases: ['bên phải', 'phía phải', 'tay phải', 'ben phai', 'right side'], token: 'ben_phai' },
  { phrases: ['bún bò', 'phở bò', 'phở', 'thịt', 'đồ ăn', 'do an', 'food'], token: 'do_an' },
  { phrases: ['bạn đã ăn cơm rồi chưa', 'bạn ăn cơm rồi chưa'], token: 'ban_an_com_roi_chua' },
  { phrases: ['bạn bao nhiêu tuổi', 'bao nhiêu tuổi'], token: 'ban_bao_nhieu_tuoi' },
  { phrases: ['dễ hiểu', 'hiểu'], token: 'hieu' },
  { phrases: ['biết'], token: 'biet' },
  { phrases: ['buồn'], token: 'buon' },
  { phrases: ['đi'], token: 'di' },
  { phrases: ['làm'], token: 'lam' }
];

/**
 * Danh sách tĩnh 321 cử chỉ hợp lệ (key === slug) đồng bộ trực tiếp từ public/models/vsl_robot_motion_library.json.
 * Loại trừ hoàn toàn 58 khóa alias bị ghi đè (key !== slug).
 */
const MOTION_LIBRARY_STATIC_ENTRIES = [
  ['1_ly_ca_phe_gia_bao_nhieu_tien', '1 ly cà phê giá bao nhiêu tiền ?'],
  ['ai', 'Ai?'], ['an_vua', 'Ăn vừa'], ['an_vung', 'Ăn vụng'], ['anh_chi', 'Anh chị'],
  ['anh_em', 'Anh em'], ['anh_ho', 'Anh họ'], ['anh_re', 'Anh rể'], ['anh_ruot', 'Anh ruột'],
  ['anh_trai', 'Anh trai'], ['anh_vo', 'Anh vợ'], ['ba', 'Bà'], ['ba_bo', 'Ba (bố)'],
  ['ba_duong_bo_duong', 'Ba dượng (bố dượng)'], ['ba_lo', 'Ba lô'], ['ba_me_bo_me', 'Ba mẹ (bố mẹ)'],
  ['ban_an_com_roi_chua', 'Bạn ăn cơm rồi chưa?'], ['ban_bao_nhieu_tuoi', 'Bạn bao nhiêu tuổi ?'],
  ['ban_be_ban', 'Bạn bè (bạn)'], ['ban_dang_lam_gi', 'Bạn đang làm gì ?'],
  ['ban_di_dau_vay', 'Bạn đi đâu vậy?'], ['ban_do_the_gioi', 'Bản đồ thế giới'],
  ['ban_gai_nguoi_yeu_gai', 'Bạn gái / người yêu (gái)'], ['ban_hang', 'Bán hàng'],
  ['ban_khong', 'Bận không ?'], ['ban_than', 'Bản thân'], ['ban_than_2', 'Bạn thân'],
  ['ban_trai_nguoi_yeu_trai', 'Bạn trai / người yêu (trai)'], ['bang_con', 'Bảng con'],
  ['bang_keo', 'Băng keo'], ['banh_bot_loc', 'Bánh bột lọc'], ['banh_canh', 'Bánh canh'],
  ['banh_cuon', 'Bánh cuốn'], ['banh_duc', 'Bánh đúc'], ['banh_gai', 'Bánh gai'],
  ['banh_giay', 'Bánh giầy'], ['banh_gio', 'Bánh giò'], ['banh_mi', 'Bánh mì'],
  ['banh_pizza', 'Bánh Pizza'], ['banh_sandwich', 'Bánh Sandwich'], ['banh_trang', 'Bánh tráng'],
  ['banh_trung_thu', 'Bánh Trung thu'], ['bau_troi', 'Bầu trời'], ['bay_gio', 'Bây giờ'],
  ['bay_gio_ban_co_ban_khong', 'Bây giờ bạn có bận không ?'], ['ben_duoi', 'Bên dưới'],
  ['ben_trai', 'Bên trái'], ['ben_tren', 'Bên trên'], ['benh_nhan', 'Bệnh nhân'],
  ['benh_vien', 'Bệnh viện'], ['biet_khong', 'Biết không ?'], ['bo_tot', 'Bò tót'],
  ['bong', 'Bỏng'], ['bong_ngo_bap_rang', 'Bỏng ngô (Bắp rang)'], ['bot_ngot', 'Bột ngọt'],
  ['bua_com', 'Bữa cơm'], ['bun_dau', 'Bún đậu'], ['bun_mam', 'Bún mắm'], ['bun_oc', 'Bún ốc'],
  ['buoi_chieu', 'Buổi chiều'], ['buoi_trua', 'Buổi trưa'], ['buon_khong', 'Buồn không ?'],
  ['but_bi', 'Bút bi'], ['ca_kho', 'Cá kho'], ['cac_ban', 'Các bạn'],
  ['cac_ban_2_nguoi', 'Các bạn (2 người)'], ['cac_moi_quan_he', 'Các mối quan hệ'],
  ['cam_on', 'Cảm ơn'], ['can_khong', 'Cần không'], ['cao_hay_thap', 'Cao hay thấp ?'],
  ['cau_vong', 'Cầu vồng'], ['cham_soc_suc_khoe', 'Chăm sóc sức khỏe'],
  ['chao_moi_nguoi', 'Chào mọi người'], ['chao_moi_nguoi_gioi_thieu', 'Chào mọi người (Giới thiệu tên)'],
  ['chao_suon', 'Cháo sườn'], ['chau_gai', 'Cháu gái'], ['chau_ngoai', 'Cháu ngoại'],
  ['chau_noi', 'Cháu nội'], ['chau_trai', 'Cháu trai'], ['che_cho', 'Che chở'],
  ['chi_chong', 'Chị chồng'], ['chi_dau', 'Chị dâu'], ['chia_cat', 'Chia cắt'],
  ['chien', 'Chiên'], ['cho_soi', 'Chó sói'], ['cho_xu', 'Chó xù'], ['chon_lua', 'Chọn lựa'],
  ['chung_toi', 'Chúng tôi'], ['chung_toi_2_nguoi', 'Chúng tôi (2 người)'],
  ['chung_toi_3_nguoi', 'Chúng tôi (3 người)'], ['chung_toi_4_nguoi', 'Chúng tôi (4 người)'],
  ['chung_toi_5_nguoi', 'Chúng tôi (5 người)'], ['chuot_nhat', 'Chuột nhắt'],
  ['chuyen_tro', 'Chuyện trò / Trò chuyện'], ['chuyen_tro_tro_chuyen', 'Chuyện trò / trò chuyện'],
  ['co', 'Cỗ'], ['co_chuyen_gi_xay_ra', 'Có chuyện gì xảy ra ?'], ['co_dinh', 'Cố định'],
  ['co_may_con_chim_dang_bay', 'Có mấy con chim đang bay ?'], ['com', 'Cốm'], ['com_hop', 'Cơm hộp'],
  ['compa', 'Compa'], ['con_ba_ba', 'Con ba ba'], ['con_bao', 'Con báo'], ['con_bo', 'Con bò'],
  ['con_buom_buom', 'Con bươm bướm'], ['con_chim', 'Con chim'], ['con_chuot', 'Con chuột'],
  ['con_coc', 'Con cóc'], ['con_cong', 'Con công'], ['con_cop_con_ho', 'Con cọp / Con hổ'],
  ['con_cua', 'Con cua'], ['con_cuu', 'Con cừu'], ['con_dau', 'Con dâu'], ['con_de', 'Con đẻ'],
  ['con_de_2', 'Con dê'], ['con_doi', 'Con dơi'], ['con_ech', 'Con ếch'], ['con_ga', 'Con gà'],
  ['con_gai', 'Con gái'], ['con_gau', 'Con gấu'], ['con_heo', 'Con heo'],
  ['con_hoang', 'Con hoẵng'], ['con_huou', 'Con hươu'], ['con_khi', 'Con khỉ'],
  ['con_kien', 'Con kiến'], ['con_meo', 'Con mèo'], ['con_muc', 'Con mực'], ['con_nai', 'Con nai'],
  ['con_ngong', 'Con ngỗng'], ['con_nhim', 'Con nhím'], ['con_nuoi', 'Con nuôi'],
  ['con_ong', 'Con ong'], ['con_ran', 'Con rắn'], ['con_rua', 'Con rùa'], ['con_soc', 'Con sóc'],
  ['con_su_tu', 'Con sư tử'], ['con_tho', 'Con thỏ'], ['con_tran', 'Con trăn'],
  ['con_trau', 'Con trâu'], ['con_vit', 'Con vịt'], ['con_voi', 'Con voi'],
  ['con_vuon', 'Con vượn'], ['cua_ai', 'Của ai ?'], ['cuoi_thang', 'Cuối tháng'],
  ['dai_hay_ngan', 'Dài hay ngắn ?'], ['dang_sau', 'Đằng sau / Phía sau'],
  ['dang_truoc', 'Đằng trước / Phía trước'], ['dang_truoc_phia_truoc', 'Đằng trước / Phía trước'],
  ['dau_bung_corpus', 'Đau bụng (Sức khỏe)'], ['dau_dau', 'Đau đầu'], ['dau_mat', 'Đau mắt'],
  ['dau_mat_do', 'Đau mắt đỏ'], ['dau_tai', 'Đau tai'], ['dau_tay', 'Đau tay'],
  ['de_con', 'Dê con'], ['de_me', 'Dê mẹ'], ['dep_dep_de', 'Đẹp / Đẹp đẽ'],
  ['dep_hay_xau', 'Đẹp hay xấu ?'], ['dep_khong', 'Đẹp không ?'], ['dep_me_hon', 'Đẹp mê hồn'],
  ['dia_chi', 'Địa chỉ'], ['dia_li', 'Địa lí'], ['do_an', 'Đồ ăn'],
  ['do_chuot_but_chi', 'Đồ chuốt bút chì'], ['doi', 'Đợi'], ['doi_2', 'Đói'],
  ['doi_dien', 'Đối diện'], ['dong_ho', 'Dòng họ'], ['dong_vat', 'Động vật'],
  ['dua_don', 'Đưa đón'], ['dung_khong', 'Đúng không'], ['duoc_khong', 'Được không ?'],
  ['duong', 'Đường'], ['ga_mai', 'Gà mái'], ['ga_tay', 'Gà tây'], ['ga_trong', 'Gà trống'],
  ['gap_thuc_an', 'Gắp thức ăn'], ['gay_chan', 'Gãy chân'], ['ghen_ti', 'Ghen tị'],
  ['gia_ca_phe_bao_nhieu_tien', '1 ly cà phê giá bao nhiêu tiền?'], ['gia_dinh', 'Gia đình'],
  ['gia_hay_tre', 'Già hay trẻ ?'], ['gian_cach_xa_hoi', 'Giãn cách xã hội'],
  ['giao_tiep', 'Giao tiếp'], ['giay', 'Giấy'], ['giup_do', 'Giúp đỡ'], ['goi', 'Gỏi'],
  ['hai_san', 'Hải sản'], ['hap_dan', 'Hấp dẫn'], ['hieu_khong', 'Hiểu không?'],
  ['hieu_thuoc', 'Hiệu thuốc'], ['ho', 'Họ'], ['ho_hang', 'Họ hàng'], ['hoa_hoc', 'Hóa học'],
  ['hoi', 'Hỏi'], ['hom_qua', 'Hôm qua / Ngày hôm qua'], ['hop_but', 'Hộp bút'],
  ['huou_cao_co', 'Hươu cao cổ'], ['keo', 'Kẹo'], ['khau_khinh', 'Kháu khỉnh'],
  ['khoe_khong_q', 'Khỏe không? (Hội thoại)'], ['khoe_manh', 'Khỏe mạnh'],
  ['khoi_benh', 'Khỏi bệnh'], ['khong_cho', 'Không cho'], ['khong_nen', 'Không nên'],
  ['khong_nghe_loi', 'Không nghe lời'], ['khong_ngon', 'Không ngon'],
  ['khong_quen', 'Không quen'], ['khu_vuc_cach_ly', 'Khu vực cách ly'], ['ki_ten', 'Kí tên'],
  ['lam_quen', 'Làm quen'], ['lau', 'Lâu'], ['lau_2', 'Lẩu'], ['lay_benh', 'Lây bệnh'],
  ['lich_su', 'Lịch sử'], ['lien_sau', 'Liền sau'], ['lien_truoc', 'Liền trước'],
  ['liet', 'Liệt'], ['long_lanh_mat', 'Long lanh (mắt)'], ['luoc', 'Luộc'],
  ['ma_hong', 'Má hồng'], ['mam', 'Mắm'], ['mam_com', 'Mâm cơm'], ['map_hay_om', 'Mập hay ốm ?'],
  ['mat_ngu', 'Mất ngủ'], ['mat_troi', 'Mặt trời'], ['mat_troi_lan', 'Mặt trời lặn'],
  ['mau_gi', 'Màu gì?'], ['may_bao_nhieu', 'Mấy ? Bao nhiêu ?'],
  ['may_dam_may', 'Mây / Đám mây'], ['may_tinh', 'Máy tính'], ['may_tro_thinh', 'Máy trợ thính'],
  ['may_tuoi', 'Mấy tuổi ?'], ['met_moi_corpus', 'Mệt mỏi (Sức khỏe)'], ['mi_thuat', 'Mĩ thuật'],
  ['mien', 'Miến'], ['mo_coi', 'Mồ côi'], ['moi_ngay', 'Mỗi ngày / Hằng ngày'],
  ['moi_quan_he', 'Mối quan hệ'], ['mua', 'Mùa'], ['mua_dong', 'Mùa đông'],
  ['mua_thu', 'Mùa thu'], ['mua_xuan', 'Mùa xuân'], ['mum_mim', 'Mũm mĩm'], ['muoi', 'Muối'],
  ['mut', 'Mứt'], ['my_tom', 'Mỳ tôm'], ['nam_ngoai', 'Năm ngoái'], ['ngu_van', 'Ngữ văn'],
  ['nguoi_do_la_ai', 'Người đó là ai ?'], ['nguoi_yeu', 'Người yêu'],
  ['nha_ban_o_dau', 'Nhà bạn ở đâu ?'], ['nham', 'Nhầm'],
  ['nhu_hinh_voi_bong', 'Như hình với bóng'], ['nong_khong', 'Nóng không?'],
  ['nuoc_mam', 'Nước mắm'], ['nuoc_tuong', 'Nước tương'], ['nuong', 'Nướng'],
  ['o_dau_q', 'Ở đâu? (Hội thoại)'], ['o_ngoai', 'Ở ngoài / Bên ngoài'],
  ['o_trong', 'Ở trong / Bên trong'], ['o_trong_ben_trong', 'Ở trong / Bên trong'],
  ['ong_noi', 'Ông nội'], ['phai_khong', 'Phải không'], ['phut', 'Phút'],
  ['ranh_khong', 'Rảnh không ?'], ['roi_hay_chua', 'Rồi hay chưa ?'], ['ruc_ro', 'Rực rỡ'],
  ['sau_rang', 'Sâu răng'], ['so_khong', 'Sợ không ?'], ['sot', 'Sốt'],
  ['suc_khoe', 'Sức khỏe'], ['tai_nan_tai_nan_giao_thong', 'Tai nạn / Tai nạn giao thông'],
  ['tai_sao', 'Tại sao?'], ['tai_sao_ban_cuoi', 'Tại sao bạn cười ?'], ['tam_biet', 'Tạm biệt'],
  ['tap_lam_van', 'Tập làm văn'], ['ten_ky_hieu_cua_toi_la', 'Tên ký hiệu của tôi là...'],
  ['thang', 'Tháng'], ['the_duc', 'Thể dục'], ['the_he', 'Thế hệ'], ['them', 'Thèm'],
  ['them_nho_dai', 'Thèm nhỏ dãi'], ['thich', 'Thích'], ['thich_khong', 'Thích không ?'],
  ['thich_thu', 'Thích thú'], ['thoi_gian', 'Thời gian'], ['thoi_quen', 'Thói quen'],
  ['thu_2', 'Thứ 2'], ['thu_may', 'Thứ mấy ?'], ['thuong_thuong_yeu', 'Thương / Thương yêu'],
  ['thuong_xuyen', 'Thường xuyên'], ['thuong_yeu', 'Thương yêu'],
  ['to_hay_nho', 'To hay nhỏ ?'], ['to_tien', 'Tổ tiên'], ['toi', 'Tôi'],
  ['toi_yeu_ban', 'Tôi yêu bạn'], ['tram_y_te', 'Trạm y tế'], ['tre_con_con_nit', 'Trẻ con'],
  ['tron', 'Tròn'], ['tron_tria_mat', 'Tròn trịa (mặt)'], ['truoc', 'Trước'],
  ['truyen_nhiem', 'Truyền nhiễm'], ['tu_bo', 'Từ bỏ'], ['tu_choi', 'Từ chối'],
  ['tuong_ot', 'Tương ớt'], ['vi_tri', 'Vị trí'], ['vit_quay', 'Vịt quay'], ['vo', 'Vợ'],
  ['vui_khong', 'Vui không?'], ['vui_mung', 'Vui mừng'], ['xa_xa_xoi', 'Xa / Xa xôi'],
  ['xao', 'Xào'], ['xinh', 'Xinh'], ['xinh_xan', 'Xinh xắn'], ['xoi', 'Xôi'],
  ['xoi_gac', 'Xôi gấc'], ['y_te', 'Y tế'], ['yeu', 'Yêu'], ['yeu_2', 'Yếu']
];

// Từ đồng nghĩa đời thường bổ sung cho các clip hợp lệ trong motion library
const MOTION_LIBRARY_EXTRA_SYNONYMS = {
  ban_hang: ['mua', 'mua vé', 'vé', 'bán'],
  bau_troi: ['trời'],
  ben_duoi: ['dưới'],
  ben_tren: ['trên'],
  buoi_chieu: ['chiều nay', 'chiều'],
  buoi_trua: ['trưa nay', 'trưa'],
  cac_ban: ['nhóm'],
  chon_lua: ['tìm thấy', 'tìm', 'hay', 'chọn'],
  chung_toi: ['chúng ta'],
  chung_toi_2_nguoi: ['hai người', '2 người'],
  chung_toi_3_nguoi: ['ba người', '3 người'],
  chung_toi_4_nguoi: ['bốn người', '4 người'],
  chung_toi_5_nguoi: ['năm người', '5 người'],
  chuyen_tro: ['thăm'],
  dang_sau: ['sau'],
  dua_don: ['mang'],
  hap_dan: ['ngon'],
  may_tinh: ['phần mềm'],
  mua: ['mùa hè', 'hè'],
  nham: ['quên'],
  thich_thu: ['đi chơi', 'chơi'],
  thoi_gian: ['đến muộn', 'muộn', 'sớm', 'đúng giờ', 'cuối tuần', 'rảnh', 'giờ'],
  thoi_quen: ['thỉnh thoảng'],
  thuong_xuyen: ['thường'],
  vi_tri: ['gần nhất', 'gần'],
  vui_mung: ['chúc'],
  ban_be_ban: ['người']
};

export const MOTION_LIBRARY_VOCABULARY = [];
const TOKEN_DISPLAY_LABEL_MAP = new Map();
const REGISTERED_DICT_TOKENS = new Set(VSL_PHRASE_DICTIONARY.map((e) => e.token));
const CLAIMED_PHRASES = new Set();

function _cleanLabelToPhrases(labelVi) {
  if (!labelVi || typeof labelVi !== 'string') return [];
  const raw = labelVi.normalize('NFC').trim();
  const out = [];
  const parts = raw.split('/').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const stripped = part
      .replace(/\([^)]*\)/g, ' ')
      .replace(/[?!.,…;:]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    if (stripped) out.push(stripped);
  }
  return [...new Set(out)];
}

for (const entry of VSL_PHRASE_DICTIONARY) {
  if (!TOKEN_DISPLAY_LABEL_MAP.has(entry.token) && entry.phrases[0]) {
    const lbl = entry.phrases[0];
    TOKEN_DISPLAY_LABEL_MAP.set(entry.token, lbl.charAt(0).toUpperCase() + lbl.slice(1));
  }
  for (const p of entry.phrases) {
    CLAIMED_PHRASES.add(p.normalize('NFC').toLowerCase().trim());
  }
}

let _cachedSortedEntries = null;
let _cachedSortedNormEntries = null;
const EXACT_ACCENTED_WORDS = new Set();
const EXACT_DIACRITIC_FREE_2CHAR = new Set(['me', 'bo', 'em', 'an', 'hi', 'ok', 'no']);

function _invalidateParserIndex() {
  _cachedSortedEntries = null;
  _cachedSortedNormEntries = null;
}

function _registerSingleMotionSign(slug, labelVi) {
  const normSlug = String(slug || '').toLowerCase().trim();
  if (!normSlug) return false;
  const cleanLabel = String(labelVi || normSlug.replace(/_/g, ' ')).normalize('NFC').trim();
  if (!TOKEN_DISPLAY_LABEL_MAP.has(normSlug)) {
    TOKEN_DISPLAY_LABEL_MAP.set(normSlug, cleanLabel.replace(/\s*\?$/, '?'));
  }

  const candidatePhrases = [
    ..._cleanLabelToPhrases(cleanLabel),
    ...(MOTION_LIBRARY_EXTRA_SYNONYMS[normSlug] || [])
  ];
  const uniqueUnclaimed = [];
  for (const p of candidatePhrases) {
    const normP = p.normalize('NFC').toLowerCase().trim();
    if (!normP || CLAIMED_PHRASES.has(normP)) continue;
    CLAIMED_PHRASES.add(normP);
    uniqueUnclaimed.push(normP);
  }

  MOTION_LIBRARY_VOCABULARY.push({
    token: normSlug,
    labelVi: cleanLabel,
    phrases: uniqueUnclaimed
  });

  if (uniqueUnclaimed.length > 0) {
    VSL_PHRASE_DICTIONARY.push({ phrases: uniqueUnclaimed, token: normSlug });
    REGISTERED_DICT_TOKENS.add(normSlug);
    return true;
  }
  if (!REGISTERED_DICT_TOKENS.has(normSlug)) {
    // Vẫn đăng ký slug không va chạm để mọi clip hợp lệ đều tiếp cận được qua từ điển
    const fallbackPhrase = normSlug.replace(/_/g, ' ');
    VSL_PHRASE_DICTIONARY.push({ phrases: [fallbackPhrase], token: normSlug });
    REGISTERED_DICT_TOKENS.add(normSlug);
    return true;
  }
  return false;
}

for (const [slug, labelVi] of MOTION_LIBRARY_STATIC_ENTRIES) {
  _registerSingleMotionSign(slug, labelVi);
}

/**
 * Đăng ký runtime toàn bộ từ vựng hợp lệ từ JSON motion library (chỉ lấy mục key === slug, bỏ qua 58 alias hỏng).
 * Đồng thời đồng bộ danh sách khóa tư thế sang `poseKeyResolver.js`.
 * @param {{ signs?: Record<string, { slug?: string, labelVi?: string }> } | null | undefined} motionLib
 * @returns {number} Số mục từ điển mới được đăng ký thêm
 */
export function registerMotionLibraryVocabulary(motionLib) {
  if (!motionLib || typeof motionLib !== 'object' || !motionLib.signs || typeof motionLib.signs !== 'object') {
    return 0;
  }
  registerMotionLibraryPoseKeys(motionLib);
  let added = 0;
  for (const [key, clip] of Object.entries(motionLib.signs)) {
    if (!key || !clip || typeof clip !== 'object') continue;
    // Tuyệt đối loại trừ 58 khóa alias bị ghi đè (key !== slug)
    if (clip.slug && clip.slug !== key) continue;
    if (_registerSingleMotionSign(key, clip.labelVi)) {
      added += 1;
    }
  }
  if (added > 0) {
    _rebuildAccentedWords();
    _invalidateParserIndex();
  }
  return added;
}

/**
 * Trả về nhãn tiếng Việt hiển thị gọn đẹp cho mọi token VSL (core + 321 motion library).
 * @param {string} token
 * @returns {string}
 */
export function getTokenDisplayLabel(token) {
  if (!token) return '';
  const key = String(token).toLowerCase().trim();
  if (key.startsWith('letter_')) return key.slice(7).toUpperCase();
  if (TOKEN_DISPLAY_LABEL_MAP.has(key)) return TOKEN_DISPLAY_LABEL_MAP.get(key);
  return key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
}

const stripDiacritics = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

const hasVietnameseDiacritics = (s) => String(s).normalize('NFC') !== stripDiacritics(s);

function _rebuildAccentedWords() {
  EXACT_ACCENTED_WORDS.clear();
  for (const entry of VSL_PHRASE_DICTIONARY) {
    for (const phrase of entry.phrases) {
      const pClean = phrase.normalize('NFC').toLowerCase().trim();
      if (!pClean.includes(' ') && hasVietnameseDiacritics(pClean)) {
        EXACT_ACCENTED_WORDS.add(pClean);
      }
    }
  }
}
_rebuildAccentedWords();

const VSL_TIME_TOKENS = new Set([
  'hom_nay', 'ngay_mai', 'hom_qua', 'bay_gio', 'nam_ngoai', 'moi_ngay',
  'buoi_chieu', 'buoi_trua', 'cuoi_thang', 'thoi_gian',
  'mua_dong', 'mua_xuan', 'mua_thu'
]);

const VSL_NEGATION_TOKENS = new Set([
  'khong', 'chua', 'dung_phu_dinh', 'khong_dong_y',
  'khong_cho', 'khong_nen', 'khong_nghe_loi', 'khong_ngon', 'khong_quen', 'tu_choi'
]);

const VSL_QUESTION_TOKENS = new Set([
  'o_dau', 'bao_nhieu_tien', 'ten_gi', 'khoe_khong', 'di_dau', 'hieu_khong', 'thich_khong',
  'ai', 'ban_an_com_roi_chua', 'ban_bao_nhieu_tuoi', 'ban_dang_lam_gi', 'ban_di_dau_vay',
  'ban_khong', 'bay_gio_ban_co_ban_khong', 'biet_khong', 'buon_khong', 'can_khong',
  'cao_hay_thap', 'co_chuyen_gi_xay_ra', 'co_may_con_chim_dang_bay', 'cua_ai', 'dai_hay_ngan',
  'dep_hay_xau', 'dep_khong', 'dung_khong', 'duoc_khong', 'gia_hay_tre', 'khoe_khong_q',
  'map_hay_om', 'mau_gi', 'may_bao_nhieu', 'may_tuoi', 'nguoi_do_la_ai', 'nha_ban_o_dau',
  'nong_khong', 'o_dau_q', 'phai_khong', 'ranh_khong', 'roi_hay_chua', 'so_khong', 'tai_sao',
  'tai_sao_ban_cuoi', 'thu_may', 'to_hay_nho', 'vui_khong',
  '1_ly_ca_phe_gia_bao_nhieu_tien', 'gia_ca_phe_bao_nhieu_tien'
]);

/**
 * Tách câu đa mệnh đề / đa câu thành từng mệnh đề độc lập (giữ nguyên dấu cuối câu `.`, `!`, `?`
 * để suy luận NMM chính xác theo từng mệnh đề và gắn cờ `isSentenceStart` chống nhận nhầm tên riêng).
 * @param {string} rawText
 * @returns {Array<{ text: string, isSentenceStart: boolean, connector: string | null }>}
 */
export function splitIntoClauses(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  const clean = rawText.normalize('NFC').trim();
  if (!clean) return [];

  // Bước 1: Tách theo dấu ngắt câu (. ! ? ;) và giữ dấu câu ở cuối từng câu
  const sentenceMatches = clean.match(/[^.!?;]+[.!?;]*/g) || [clean];
  const clauses = [];

  for (const rawSent of sentenceMatches) {
    const sent = rawSent.trim();
    if (!sent) continue;

    // Bước 2: Tách mệnh đề ghép theo dấu phẩy (,)
    const commaParts = sent.split(/\s*,\s*/).filter(Boolean);
    commaParts.forEach((part, cIdx) => {
      const trimmedPart = part.trim();
      if (!trimmedPart) return;

      // Bước 3: Tách mệnh đề theo liên từ mệnh đề ("nhưng", "vì ... nên ...", "còn")
      const conjRegex = /\s+(nhưng|nên|còn)\s+/iu;
      const subParts = [];
      let cursor = trimmedPart;
      let isFirstSub = true;
      let pendingConnector = null;

      while (cursor) {
        const m = conjRegex.exec(cursor);
        if (!m) {
          subParts.push({
            text: cursor.trim(),
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          break;
        }
        const left = cursor.slice(0, m.index).trim();
        const right = cursor.slice(m.index + m[0].length).trim();
        if (left && right) {
          subParts.push({
            text: left,
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          pendingConnector = m[1].toLowerCase();
          cursor = right;
          isFirstSub = false;
        } else {
          subParts.push({
            text: cursor.trim(),
            isSentenceStart: cIdx === 0 && isFirstSub,
            connector: pendingConnector
          });
          break;
        }
      }

      for (const sp of subParts) {
        if (sp.text) clauses.push(sp);
      }
    });
  }

  return clauses.length > 0 ? clauses : [{ text: clean, isSentenceStart: true, connector: null }];
}

/**
 * Chuẩn hóa ngữ nghĩa & đảo trật tự 1 mệnh đề sang chuẩn ngữ pháp VSL:
 * [Time] -> [Subject / Object / Verb] -> [Negation] -> [WH-Question]
 * @param {Array<string>} tokens
 * @param {string} [clauseText='']
 * @returns {Array<string>}
 */
export function reorderClauseToVslGloss(tokens, clauseText = '') {
  if (!Array.isArray(tokens) || tokens.length === 0) return [];

  const lower = String(clauseText || '').normalize('NFC').toLowerCase();
  const norm = stripDiacritics(lower);
  const hasExplicitDisagree = /không\s+đồng\s+ý|khong\s+dong\s+y|không\s+chịu/u.test(lower);
  const hasHungry = /đói|doi\s+bung|doi\s+qua/u.test(lower);
  const hasEatRice = /ăn\s+cơm|an\s+com/u.test(lower);
  const hasChua = /(?:^|\s)chưa(?=$|\s|[?!.,;:])/u.test(lower) || (!hasVietnameseDiacritics(lower) && /\bchua\b/.test(norm));

  const normalized = tokens.map((tok) => {
    if (tok === 'doi_bung' && hasEatRice && !hasHungry) {
      return 'an_com';
    }
    if (tok === 'khong_dong_y' && !hasExplicitDisagree) {
      return hasChua ? 'chua' : 'khong';
    }
    return tok;
  });

  if (normalized.length <= 1) return normalized;

  const timeBucket = [];
  const coreBucket = [];
  const negBucket = [];
  const questionBucket = [];

  for (const tok of normalized) {
    if (VSL_TIME_TOKENS.has(tok)) {
      timeBucket.push(tok);
    } else if (VSL_QUESTION_TOKENS.has(tok)) {
      questionBucket.push(tok);
    } else if (VSL_NEGATION_TOKENS.has(tok)) {
      negBucket.push(tok);
    } else {
      coreBucket.push(tok);
    }
  }

  return [...timeBucket, ...coreBucket, ...negBucket, ...questionBucket];
}

/**
 * Đảo trật tự câu tiếng Việt sang VSL Gloss chuẩn ngữ pháp theo từng mệnh đề:
 * Time-First (gồm `hom_qua`, `hom_nay`, `ngay_mai`, `nam_ngoai`, ...), Negation-Shift, Question-Final.
 * @param {string} sentence
 * @returns {Array<string>} Danh sách token gloss theo ngữ pháp VSL
 */
export function reorderToVslGloss(sentence) {
  const parsed = parseVietnameseToSignGloss(sentence, { vslGrammar: true });
  return [...parsed.tokens];
}

// Danh sách các từ đệm / hư từ tiếng Việt không cần ký hiệu VSL độc lập (lược bỏ sau khi khớp cụm từ dài)
// LƯU Ý: KHÔNG chứa 'nay', 'hay', 'phải' để không bao giờ xóa nhầm từ có nghĩa!
const FILLER_WORDS = new Set([
  'một', 'cái', 'chiếc', 'đang', 'đã', 'sẽ', 'thì', 'là', 'mà', 'bị', 'được', 'và',
  'những', 'các', 'ở', 'tại', 'của', 'với', 'cùng', 'cho', 'để', 'rồi',
  'ạ', 'nhé', 'nha', 'nhỉ', 'thế', 'vậy', 'hãy', 'có', 'rất', 'quá', 'lắm',
  'hoặc', 'nhưng', 'vẫn', 'nên', 'vì', 'khi', 'trong', 'vào', 'về', 'cần', 'bằng',
  'này', 'đó', 'kia', 'đây', 'nó', 'còn', 'cũng', 'đều', 'lại', 'nữa',
  'đến', 'tới', 'từ', 'hơn', 'cơn', 'chút', 'thể', 'môn', 'kỳ', 'ly', 'quán', 'xin', 'ơn'
]);

const FILLER_NORM_SET = new Set([...FILLER_WORDS].map((f) => stripDiacritics(f)));

export function inferNmmTag(rawText = '', tokens = []) {
  const clean = String(rawText || '').normalize('NFC').trim();
  const lower = clean.toLowerCase();
  const norm = stripDiacritics(lower);
  const inputHasDiacritics = lower !== norm;
  const tks = Array.isArray(tokens) ? tokens : [];

  const questionTokensAlways = [
    'o_dau', 'bao_nhieu_tien', 'khoe_khong', 'di_dau', 'hieu_khong', 'thich_khong',
    'ban_bao_nhieu_tuoi', 'ban_an_com_roi_chua', '1_ly_ca_phe_gia_bao_nhieu_tien',
    'gia_ca_phe_bao_nhieu_tien', 'ai', 'tai_sao', 'cua_ai', 'may_tuoi', 'may_bao_nhieu',
    'phai_khong', 'dung_khong', 'duoc_khong', 'ban_dang_lam_gi', 'ban_di_dau_vay',
    'nha_ban_o_dau', 'biet_khong', 'buon_khong', 'ranh_khong', 'ban_khong', 'roi_hay_chua'
  ];
  const hasExplicitQuestionMark = clean.includes('?');
  const hasTenGiQuestion =
    tks.includes('ten_gi') &&
    (hasExplicitQuestionMark || (inputHasDiacritics ? /(?:^|\s)(gì|nào)(?=$|\s|[?!.,;:])/u.test(lower) : /\b(ten gi|gi|nao)\b/.test(norm)));

  const hasQuestionWord = inputHasDiacritics
    ? /(?:^|\s)(ai|gì|ở đâu|đi đâu|đâu|bao nhiêu|khi nào|chỗ nào|nơi nào|nào|thế nào|tại sao|vì sao|làm sao|mấy|phải không|đúng không|được không|khỏe không|hiểu không|thích không)(?=$|\s|[?!.,;:])/u.test(lower)
    : /\b(o dau|di dau|bao nhieu|khi nao|cho nao|noi nao|the nao|tai sao|vi sao|lam sao|ten gi|cai gi|lam gi|khoe khong|hieu khong|thich khong|phai khong|dung khong|duoc khong)\b/.test(norm);

  if (
    hasExplicitQuestionMark ||
    hasQuestionWord ||
    hasTenGiQuestion ||
    tks.some((t) => questionTokensAlways.includes(t))
  ) {
    return 'question';
  }

  const hasNegationWord = inputHasDiacritics
    ? /(?:^|\s)(không|chưa|đừng|chẳng|chả)(?=$|\s|[?!.,;:])/u.test(lower)
    : /\b(khong|chua|chang)\b/.test(norm);

  if (hasNegationWord || tks.some((t) => VSL_NEGATION_TOKENS.has(t))) {
    return 'negation';
  }
  if (tks.some((t) => ['dong_y', 'cam_on', 'tuyet_voi', 'co_len'].includes(t))) {
    return 'affirmation';
  }
  return 'neutral';
}

export function parseVietnameseToSignPlan(rawText, options = {}) {
  return parseVietnameseToSignGloss(rawText, options);
}

function _getSortedDictionaryEntries() {
  if (_cachedSortedEntries && _cachedSortedNormEntries) {
    return { sortedEntries: _cachedSortedEntries, sortedNormEntries: _cachedSortedNormEntries };
  }
  const sortedEntries = [];
  for (const entry of VSL_PHRASE_DICTIONARY) {
    const accentedStrippedInEntry = new Set();
    for (const p of entry.phrases) {
      const pNfc = p.normalize('NFC').toLowerCase().trim();
      if (hasVietnameseDiacritics(pNfc)) {
        accentedStrippedInEntry.add(stripDiacritics(pNfc));
      }
    }
    for (const phrase of entry.phrases) {
      const pClean = phrase.normalize('NFC').toLowerCase().trim();
      if (!pClean) continue;
      const phraseHasDiacritics = hasVietnameseDiacritics(pClean);
      const isAsciiAlias = !phraseHasDiacritics && accentedStrippedInEntry.has(pClean);
      sortedEntries.push({
        phrase: pClean,
        phraseNorm: stripDiacritics(pClean),
        hasDiacritics: phraseHasDiacritics,
        isAsciiAlias,
        wordCount: pClean.split(/\s+/).length,
        token: entry.token,
        tokens: Array.isArray(entry.tokens) && entry.tokens.length > 0 ? entry.tokens : [entry.token],
        len: pClean.length
      });
    }
  }
  sortedEntries.sort((a, b) => b.len - a.len);
  const sortedNormEntries = [...sortedEntries].sort((a, b) => b.phraseNorm.length - a.phraseNorm.length);
  _cachedSortedEntries = sortedEntries;
  _cachedSortedNormEntries = sortedNormEntries;
  return { sortedEntries, sortedNormEntries };
}

function _parseSingleClause(clauseText, { isSentenceStart = true, inputHasDiacritics: globalHasDiacritics = null, deduplicateConsecutive = true } = {}) {
  const cleanText = String(clauseText || '').normalize('NFC').trim();
  if (!cleanText) {
    return { text: '', tokens: [], nmmTag: 'neutral' };
  }

  const inputHasDiacritics = globalHasDiacritics !== null ? globalHasDiacritics : hasVietnameseDiacritics(cleanText);
  const casedClean = cleanText
    .replace(/[,\.\?!;:\(\)\[\]\{\}"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!casedClean) {
    return { text: cleanText, tokens: [], nmmTag: 'neutral' };
  }
  const lower = casedClean.toLowerCase();

  const matchedTokens = [];
  let seqOrder = 0;
  let remainingText = ' ' + lower + ' ';

  // Bước 0: Nhận diện tên riêng viết hoa giữa câu theo chỉ số TỪ (khắc phục hoàn toàn lỗi off-by-one)
  const sentenceStartWordIndices = new Set();
  const rawWordRegex = /[\p{L}\p{N}]+/gu;
  let m;
  let rawWordIdx = 0;
  while ((m = rawWordRegex.exec(cleanText)) !== null) {
    const before = cleanText.slice(0, m.index);
    if ((rawWordIdx === 0 && isSentenceStart) || /[.!?]\s*$/.test(before)) {
      sentenceStartWordIndices.add(rawWordIdx);
    }
    rawWordIdx += 1;
  }

  const casedWordRegex = /[\p{L}\p{N}]+/gu;
  let cm;
  let wordIdx = 0;
  while ((cm = casedWordRegex.exec(casedClean)) !== null) {
    const word = cm[0];
    const pos = cm.index + 1; // +1 vì remainingText có 1 dấu cách ở đầu
    const isAtSentenceStart = sentenceStartWordIndices.has(wordIdx);
    wordIdx += 1;

    if (!isAtSentenceStart && word.length >= 2 && /^\p{Lu}\p{Ll}+$/u.test(word)) {
      const wLower = word.toLowerCase();
      const isExactStandaloneDict =
        EXACT_ACCENTED_WORDS.has(wLower) ||
        (!inputHasDiacritics && VSL_PHRASE_DICTIONARY.some((e) => e.phrases.includes(wLower)));
      if (!isExactStandaloneDict && !FILLER_WORDS.has(wLower)) {
        const stripped = stripDiacritics(wLower);
        for (const ch of stripped) {
          if (/[a-z0-9]/.test(ch)) {
            matchedTokens.push({ pos, order: seqOrder++, token: `letter_${ch}`, len: 1 });
          }
        }
        remainingText =
          remainingText.slice(0, pos) +
          ' '.repeat(word.length) +
          remainingText.slice(pos + word.length);
      }
    }
  }

  const { sortedEntries, sortedNormEntries } = _getSortedDictionaryEntries();

  // Pass 1: Khớp chính xác có dấu trên ranh giới từ hoàn chỉnh
  for (const item of sortedEntries) {
    if (inputHasDiacritics && item.isAsciiAlias && item.wordCount === 1) continue;
    const target = ' ' + item.phrase + ' ';
    let idx = remainingText.indexOf(target);
    while (idx !== -1) {
      for (const tok of item.tokens) {
        matchedTokens.push({
          pos: idx + 1,
          order: seqOrder++,
          token: tok,
          len: item.phrase.length
        });
      }
      const mask = ' ' + ' '.repeat(item.phrase.length) + ' ';
      remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + target.length);
      idx = remainingText.indexOf(target);
    }
  }

  // Pass 2: Khớp bản không dấu (bảo toàn 100% vị trí chỉ số NFC)
  let remainingNorm = stripDiacritics(remainingText);
  for (const item of sortedNormEntries) {
    const phraseNorm = item.phraseNorm;
    if (inputHasDiacritics && item.wordCount < 2) continue;
    if (phraseNorm.length <= 2) {
      if (inputHasDiacritics || !EXACT_DIACRITIC_FREE_2CHAR.has(phraseNorm)) continue;
    }
    const target = ' ' + phraseNorm + ' ';
    let searchFrom = 0;
    let idx = remainingNorm.indexOf(target, searchFrom);
    while (idx !== -1) {
      const origSlice = remainingText.slice(idx + 1, idx + 1 + phraseNorm.length);
      if (hasVietnameseDiacritics(origSlice)) {
        searchFrom = idx + 1;
        idx = remainingNorm.indexOf(target, searchFrom);
        continue;
      }
      for (const tok of item.tokens) {
        matchedTokens.push({
          pos: idx + 1,
          order: seqOrder++,
          token: tok,
          len: phraseNorm.length
        });
      }
      const mask = ' ' + ' '.repeat(phraseNorm.length) + ' ';
      remainingText = remainingText.slice(0, idx) + mask + remainingText.slice(idx + target.length);
      remainingNorm = remainingNorm.slice(0, idx) + mask + remainingNorm.slice(idx + target.length);
      idx = remainingNorm.indexOf(target, searchFrom);
    }
  }

  // Bước 3: Xử lý từ còn sót lại theo đúng vị trí
  // QUAN TRỌNG: Chỉ đối chiếu `FILLER_NORM_SET` không dấu khi toàn bộ câu KHÔNG CÓ DẤU (!inputHasDiacritics),
  // tuyệt đối không xóa nhầm 'nay' (≠ 'này'), 'hay' (≠ 'hãy'), 'phải' khi câu có dấu tiếng Việt!
  const leftoverRegex = /\S+/g;
  let lm;
  while ((lm = leftoverRegex.exec(remainingText)) !== null) {
    const wOrig = lm[0];
    const pos = lm.index;
    const wNorm = stripDiacritics(wOrig);

    if (FILLER_WORDS.has(wOrig) || (!inputHasDiacritics && FILLER_NORM_SET.has(wNorm))) {
      continue;
    }
    const alphaNum = wNorm.replace(/[^a-z0-9]/g, '');
    if (alphaNum.length > 0) {
      const bounded = alphaNum.slice(0, 24);
      for (const ch of bounded) {
        matchedTokens.push({ pos, order: seqOrder++, token: `letter_${ch}`, len: 1 });
      }
    }
  }

  matchedTokens.sort((a, b) => (a.pos - b.pos) || (a.order - b.order));

  const resultTokens = [];
  for (const mTok of matchedTokens) {
    const prev = resultTokens[resultTokens.length - 1];
    if (deduplicateConsecutive && prev && prev === mTok.token && !mTok.token.startsWith('letter_')) {
      continue;
    }
    resultTokens.push(mTok.token);
  }

  return {
    text: cleanText,
    tokens: resultTokens,
    nmmTag: inferNmmTag(cleanText, resultTokens)
  };
}

/**
 * Phân tích câu nói tiếng Việt sang mảng Tokens VSL Gloss (hỗ trợ đa câu / câu ghép theo từng mệnh đề).
 * @param {string} rawText - Câu nói tiếng Việt
 * @param {{ vslGrammar?: boolean, deduplicateConsecutive?: boolean }} [options]
 * @returns {{ text: string, tokens: Array<string>, vslTokens: Array<string>, isSequence: boolean, nmmTag: string, clauses: Array<{ text: string, tokens: Array<string>, vslTokens: Array<string>, nmmTag: string, startIndex: number, endIndex: number, connector: string | null }> }}
 */
export function parseVietnameseToSignGloss(rawText, options = {}) {
  if (!rawText || typeof rawText !== 'string') {
    return { text: '', tokens: [], vslTokens: [], isSequence: false, nmmTag: 'neutral', clauses: [] };
  }

  const cleanText = rawText.normalize('NFC').trim();
  if (!cleanText) {
    return { text: '', tokens: [], vslTokens: [], isSequence: false, nmmTag: 'neutral', clauses: [] };
  }

  const inputHasDiacritics = hasVietnameseDiacritics(cleanText);
  const useVslGrammar = options && options.vslGrammar === true;
  const deduplicateConsecutive = options && options.deduplicateConsecutive === false ? false : true;
  const rawClauses = splitIntoClauses(cleanText);

  const flatSurfaceTokens = [];
  const flatVslTokens = [];
  const clauses = [];

  for (const rawClause of rawClauses) {
    const parsedClause = _parseSingleClause(rawClause.text, {
      isSentenceStart: rawClause.isSentenceStart,
      inputHasDiacritics,
      deduplicateConsecutive
    });
    if (parsedClause.tokens.length === 0) continue;

    const clauseVslTokens = reorderClauseToVslGloss(parsedClause.tokens, rawClause.text);
    const activeClauseTokens = useVslGrammar ? clauseVslTokens : parsedClause.tokens;
    const startIndex = (useVslGrammar ? flatVslTokens : flatSurfaceTokens).length;

    for (const tok of parsedClause.tokens) {
      const prev = flatSurfaceTokens[flatSurfaceTokens.length - 1];
      if (deduplicateConsecutive && prev && prev === tok && !tok.startsWith('letter_')) continue;
      flatSurfaceTokens.push(tok);
    }
    for (const tok of clauseVslTokens) {
      const prev = flatVslTokens[flatVslTokens.length - 1];
      if (deduplicateConsecutive && prev && prev === tok && !tok.startsWith('letter_')) continue;
      flatVslTokens.push(tok);
    }

    const endIndex = (useVslGrammar ? flatVslTokens : flatSurfaceTokens).length;
    clauses.push({
      text: rawClause.text,
      tokens: parsedClause.tokens,
      vslTokens: clauseVslTokens,
      nmmTag: parsedClause.nmmTag,
      startIndex,
      endIndex,
      connector: rawClause.connector || null
    });
  }

  const activeTokens = useVslGrammar ? flatVslTokens : flatSurfaceTokens;

  return {
    text: cleanText,
    tokens: activeTokens,
    vslTokens: flatVslTokens,
    isSequence: activeTokens.length > 1,
    nmmTag: inferNmmTag(cleanText, activeTokens),
    clauses
  };
}

// Kết nối VSLGrammarEngine với bộ từ điển đầy đủ (curated + 321 motion library)
VSLGrammarEngine.attachParser(parseVietnameseToSignGloss);

/**
 * VSL-to-Text Grammar FST Parser (Ý tưởng 16)
 * Chuyển đổi chuỗi từ tố thủ ngữ VSL (SOV, Topic-Comment, Post-verbal Negation, Time-First)
 * sang câu tiếng Việt chuẩn mực, tự nhiên và kính ngữ thích hợp.
 * 
 * @param {Array<string>} tokens - Danh sách token VSL
 * @param {Object} options - Tùy chọn ngữ pháp { politeMode: boolean }
 * @returns {{ text: string, pattern: string, tokens: Array<string> }}
 */
export function parseSignGlossToVietnamese(tokens = [], options = {}) {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { text: '', pattern: 'EMPTY', tokens: [] };
  }

  const polite = options.politeMode === true;
  const tks = tokens.map(t => String(t).toLowerCase().trim());

  // Bảng từ vựng và vai trò ngữ pháp
  const wordMap = {
    toi: { text: 'Tôi', role: 'SUBJ' },
    ban: { text: 'Bạn', role: 'SUBJ' },
    me: { text: 'Mẹ', role: 'SUBJ', honorific: true },
    bo: { text: 'Bố', role: 'SUBJ', honorific: true },
    bac_si: { text: 'Bác sĩ', role: 'SUBJ', honorific: true },
    com: { text: 'cơm', role: 'OBJ' },
    nuoc: { text: 'nước', role: 'OBJ' },
    thuoc: { text: 'thuốc', role: 'OBJ' },
    tien: { text: 'tiền', role: 'OBJ' },
    ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    nha_ve_sinh: { text: 'Nhà vệ sinh', role: 'TOPIC' },
    an: { text: 'ăn', role: 'VERB' },
    uong: { text: 'uống', role: 'VERB' },
    di_benh_vien: { text: 'đi bệnh viện', role: 'VERB' },
    di: { text: 'đi', role: 'VERB' },
    khoe: { text: 'khỏe', role: 'ADJ' },
    dau: { text: 'đau', role: 'ADJ' },
    met: { text: 'mệt', role: 'ADJ' },
    dong_y: { text: 'đồng ý', role: 'VERB' },
    chao_ban: { text: 'Xin chào bạn', role: 'GREET' },
    chao: { text: 'Xin chào', role: 'GREET' },
    cam_on: { text: 'Cảm ơn bạn', role: 'GREET' },
    tam_biet: { text: 'Tạm biệt', role: 'GREET' },
    hom_qua: { text: 'Hôm qua', role: 'TIME_PAST' },
    hom_nay: { text: 'Hôm nay', role: 'TIME_PRES' },
    ngay_mai: { text: 'Ngày mai', role: 'TIME_FUT' }
  };

  // 1. Token đơn lẻ
  if (tks.length === 1) {
    const single = tks[0];
    const dictMatch = VSL_PHRASE_DICTIONARY.find(entry => entry.token === single);
    let outputText = '';
    if (dictMatch && dictMatch.phrases[0]) {
      const phrase = dictMatch.phrases[0];
      outputText = phrase.charAt(0).toUpperCase() + phrase.slice(1);
    } else if (wordMap[single]) {
      outputText = wordMap[single].text;
    } else {
      outputText = single.replace(/_/g, ' ');
      outputText = outputText.charAt(0).toUpperCase() + outputText.slice(1);
    }
    if (!outputText.endsWith('.') && !outputText.endsWith('!') && !outputText.endsWith('?')) {
      outputText += '!';
    }
    return { text: outputText, pattern: 'SINGLE_TOKEN', tokens: tks };
  }

  // 2. FST Pattern: INTERROGATIVE_CONFIRM
  // [SUBJ (ngôi thứ 2), ADJ/VERB, 'khong'] -> e.g. ['ban', 'khoe', 'khong'] -> "Bạn có khỏe không?"
  if (tks.length === 3 && tks[2] === 'khong' && tks[0] === 'ban') {
    const subj = wordMap[tks[0]]?.text || 'Bạn';
    const pred = wordMap[tks[1]]?.text || tks[1];
    return {
      text: `${subj} có ${pred} không?`,
      pattern: 'INTERROGATIVE_CONFIRM',
      tokens: tks
    };
  }

  // 3. FST Pattern: LOCATION_QUERY
  // [TOPIC, 'o_dau'] -> e.g. ['ve_sinh', 'o_dau'] -> "Nhà vệ sinh ở đâu vậy?"
  if (tks.includes('o_dau')) {
    const topicTokens = tks.filter(t => t !== 'o_dau');
    const topicName = topicTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    const formattedTopic = topicName.charAt(0).toUpperCase() + topicName.slice(1);
    return {
      text: `${formattedTopic} ở đâu vậy?`,
      pattern: 'LOCATION_QUERY',
      tokens: tks
    };
  }

  // 4. FST Pattern: NEGATION
  // [SUBJ, OBJ, 'khong'] -> e.g. ['toi', 'tien', 'khong'] -> "Tôi không có tiền."
  if (tks[tks.length - 1] === 'khong' || tks[tks.length - 1] === 'khong_dong_y') {
    const subj = wordMap[tks[0]]?.text || 'Tôi';
    if (tks.includes('tien')) {
      return {
        text: `${subj} không có tiền.`,
        pattern: 'NEGATION',
        tokens: tks
      };
    }
    const middleTokens = tks.slice(1, -1);
    const middleText = middleTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${subj} không ${middleText}.`,
      pattern: 'NEGATION',
      tokens: tks
    };
  }

  // 5. FST Pattern: TIME_FUTURE
  // ['ngay_mai', SUBJ, VERB...] -> e.g. ['ngay_mai', 'toi', 'di_benh_vien'] -> "Ngày mai tôi sẽ đi bệnh viện."
  if (tks[0] === 'ngay_mai') {
    const timeStr = 'Ngày mai';
    const subj = wordMap[tks[1]]?.text?.toLowerCase() || 'tôi';
    const actionTokens = tks.slice(2);
    const actionStr = actionTokens.map(t => wordMap[t]?.text || t.replace(/_/g, ' ')).join(' ');
    return {
      text: `${timeStr} ${subj} sẽ ${actionStr}.`,
      pattern: 'TIME_FUTURE',
      tokens: tks
    };
  }

  // 6. FST Pattern: SOV_COMPLETED
  // [SUBJ, OBJ, VERB, 'roi'] -> e.g. ['toi', 'com', 'an', 'roi'] -> "Tôi đã ăn cơm rồi."
  // ['me', 'thuoc', 'uong', 'roi'] -> "Mẹ đã uống thuốc rồi ạ."
  if (tks.includes('roi')) {
    const withoutRoi = tks.filter(t => t !== 'roi');
    if (withoutRoi.length >= 3) {
      const subjToken = withoutRoi[0];
      const objToken = withoutRoi[1];
      const verbToken = withoutRoi[2];

      const subj = wordMap[subjToken]?.text || (subjToken.charAt(0).toUpperCase() + subjToken.slice(1));
      const obj = wordMap[objToken]?.text || objToken;
      const verb = wordMap[verbToken]?.text || verbToken;

      const isHonorific = wordMap[subjToken]?.honorific || polite;
      const closing = isHonorific ? ' rồi ạ.' : ' rồi.';
      return {
        text: `${subj} đã ${verb} ${obj}${closing}`,
        pattern: 'SOV_COMPLETED',
        tokens: tks
      };
    }
  }

  // Fallback FST synthesis
  const words = tks.map((t, idx) => {
    const w = wordMap[t]?.text || t.replace(/_/g, ' ');
    return idx === 0 ? (w.charAt(0).toUpperCase() + w.slice(1)) : w.toLowerCase();
  });
  let finalText = words.join(' ');
  if (polite && !finalText.endsWith('ạ')) {
    finalText += ' ạ';
  }
  if (!finalText.endsWith('.') && !finalText.endsWith('!') && !finalText.endsWith('?')) {
    finalText += '.';
  }

  return {
    text: finalText,
    pattern: 'GENERAL_SYNTHESIS',
    tokens: tks
  };
}

