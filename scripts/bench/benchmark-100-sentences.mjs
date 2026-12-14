#!/usr/bin/env node
/**
 * 100-Sentence VSL Translation & Pose Resolution Benchmark
 * Tests parseVietnameseToSignGloss() + inferNmmTag() + ThreeAvatarRenderer._resolvePoseKey()
 * across 10 realistic Vietnamese categories (10 sentences each = 100 sentences).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseVietnameseToSignGloss } from '../../src/conversation/vietnameseToSignParser.js';
import { ThreeAvatarRenderer } from '../../src/avatar/threeAvatarRenderer.js';

export const BENCHMARK_CATEGORIES = [
  { id: 'greetings_social', name: '1. Chào hỏi & Xã giao' },
  { id: 'questions_nmm', name: '2. Câu hỏi Wh- & Yes/No (question NMM)' },
  { id: 'negation_nmm', name: '3. Phủ định (negation NMM)' },
  { id: 'food_daily', name: '4. Ăn uống & Sinh hoạt' },
  { id: 'health_sos', name: '5. Sức khỏe & Cấp cứu SOS' },
  { id: 'family_emotion', name: '6. Gia đình & Tình cảm' },
  { id: 'education_work', name: '7. Học tập & Nghề nghiệp' },
  { id: 'time_weather_nature', name: '8. Thời gian, Thời tiết & Thiên nhiên' },
  { id: 'transport_location_shop', name: '9. Giao thông, Vị trí & Mua sắm' },
  { id: 'complex_names_nodiacritic', name: '10. Câu phức dài, Tên riêng & Không dấu' }
];

/**
 * Each entry:
 * - id: 1..100
 * - category: category id
 * - sentence: natural Vietnamese input
 * - expectedTokens: array of required semantic tokens (each item is either a string or string[] of acceptable equivalents)
 * - forbiddenTokens: optional array of mistranslated tokens that MUST NOT appear
 * - expectedNmm: 'question' | 'negation' | 'affirmation' | 'neutral'
 */
export const BENCHMARK_100_SENTENCES = [
  // ===== 1. Chào hỏi & Xã giao (1-10) =====
  {
    id: 1,
    category: 'greetings_social',
    sentence: 'Xin chào bạn, rất vui được làm quen',
    expectedTokens: ['chao_ban', 'lam_quen'],
    expectedNmm: 'neutral'
  },
  {
    id: 2,
    category: 'greetings_social',
    sentence: 'Chào bạn, hôm nay bạn có khỏe không?',
    expectedTokens: ['chao_ban', 'hom_nay', 'khoe_khong'],
    expectedNmm: 'question'
  },
  {
    id: 3,
    category: 'greetings_social',
    sentence: 'Cảm ơn bạn rất nhiều',
    expectedTokens: ['cam_on'],
    expectedNmm: 'affirmation'
  },
  {
    id: 4,
    category: 'greetings_social',
    sentence: 'Tôi xin lỗi bạn nhé',
    expectedTokens: ['xin_loi'],
    forbiddenTokens: ['gia_dinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 5,
    category: 'greetings_social',
    sentence: 'Tạm biệt và hẹn gặp lại ngày mai',
    expectedTokens: ['tam_biet', 'hen_gap_lai', 'ngay_mai'],
    expectedNmm: 'neutral'
  },
  {
    id: 6,
    category: 'greetings_social',
    sentence: 'Chào thầy cô giáo, em cảm ơn ạ',
    expectedTokens: ['chao_ban', ['thay_co', 'giao_vien'], 'toi', 'cam_on'],
    expectedNmm: 'affirmation'
  },
  {
    id: 7,
    category: 'greetings_social',
    sentence: 'Cố lên bạn nhé, rất tuyệt vời!',
    expectedTokens: ['co_len', 'ban', 'tuyet_voi'],
    expectedNmm: 'affirmation'
  },
  {
    id: 8,
    category: 'greetings_social',
    sentence: 'Hãy bình tĩnh và chờ một chút',
    expectedTokens: ['binh_tinh', 'cho_mot_chut'],
    expectedNmm: 'neutral'
  },
  {
    id: 9,
    category: 'greetings_social',
    sentence: 'Tôi đồng ý, ý kiến này rất tốt',
    expectedTokens: ['dong_y', 'tuyet_voi'],
    expectedNmm: 'affirmation'
  },
  {
    id: 10,
    category: 'greetings_social',
    sentence: 'Xin chú ý và dừng lại ngay',
    expectedTokens: ['chu_y', 'dung_lai'],
    expectedNmm: 'neutral'
  },

  // ===== 2. Câu hỏi Wh- & Yes/No (11-20) =====
  {
    id: 11,
    category: 'questions_nmm',
    sentence: 'Bạn tên là gì?',
    expectedTokens: ['ten_gi'],
    expectedNmm: 'question'
  },
  {
    id: 12,
    category: 'questions_nmm',
    sentence: 'Nhà vệ sinh ở đâu vậy?',
    expectedTokens: ['ve_sinh', 'o_dau'],
    expectedNmm: 'question'
  },
  {
    id: 13,
    category: 'questions_nmm',
    sentence: 'Hôm nay bạn đi đâu?',
    expectedTokens: ['hom_nay', 'ban', 'di_dau'],
    expectedNmm: 'question'
  },
  {
    id: 14,
    category: 'questions_nmm',
    sentence: 'Cái này hết bao nhiêu tiền?',
    expectedTokens: ['bao_nhieu_tien'],
    expectedNmm: 'question'
  },
  {
    id: 15,
    category: 'questions_nmm',
    sentence: 'Bạn có hiểu không?',
    expectedTokens: ['ban', 'hieu_khong'],
    expectedNmm: 'question'
  },
  {
    id: 16,
    category: 'questions_nmm',
    sentence: 'Bạn có thích không?',
    expectedTokens: ['ban', 'thich_khong'],
    expectedNmm: 'question'
  },
  {
    id: 17,
    category: 'questions_nmm',
    sentence: 'Bệnh viện ở đâu',
    expectedTokens: ['di_benh_vien', 'o_dau'],
    expectedNmm: 'question'
  },
  {
    id: 18,
    category: 'questions_nmm',
    sentence: 'Bố mẹ bạn có khỏe không',
    expectedTokens: ['bo_oi', 'me_oi', 'khoe_khong'],
    expectedNmm: 'question'
  },
  {
    id: 19,
    category: 'questions_nmm',
    sentence: 'Bạn ăn sáng chưa?',
    expectedTokens: ['ban', 'an_sang'],
    expectedNmm: 'question'
  },
  {
    id: 20,
    category: 'questions_nmm',
    sentence: 'Trạm xe buýt ở chỗ nào?',
    expectedTokens: ['tram_xe_buyt', 'o_dau'],
    expectedNmm: 'question'
  },

  // ===== 3. Phủ định (21-30) =====
  {
    id: 21,
    category: 'negation_nmm',
    sentence: 'Tôi không đồng ý',
    expectedTokens: ['khong_dong_y'],
    expectedNmm: 'negation'
  },
  {
    id: 22,
    category: 'negation_nmm',
    sentence: 'Tôi không muốn ăn cơm',
    expectedTokens: ['toi', 'khong_dong_y', ['doi_bung', 'an']],
    expectedNmm: 'negation'
  },
  {
    id: 23,
    category: 'negation_nmm',
    sentence: 'Hôm nay tôi không đi học',
    expectedTokens: ['hom_nay', 'toi', 'khong_dong_y', 'hoc_tap'],
    expectedNmm: 'negation'
  },
  {
    id: 24,
    category: 'negation_nmm',
    sentence: 'Tôi chưa uống thuốc',
    expectedTokens: ['toi', 'khong_dong_y', 'uong_thuoc'],
    expectedNmm: 'negation'
  },
  {
    id: 25,
    category: 'negation_nmm',
    sentence: 'Tôi không đói bụng',
    expectedTokens: ['toi', 'khong_dong_y', 'doi_bung'],
    expectedNmm: 'negation'
  },
  {
    id: 26,
    category: 'negation_nmm',
    sentence: 'Đừng đi xe máy khi trời mưa to',
    expectedTokens: ['khong_dong_y', 'xe_may', 'troi_mua'],
    expectedNmm: 'negation'
  },
  {
    id: 27,
    category: 'negation_nmm',
    sentence: 'Tôi không bị đau bụng',
    expectedTokens: ['toi', 'khong_dong_y', 'dau_bung'],
    expectedNmm: 'negation'
  },
  {
    id: 28,
    category: 'negation_nmm',
    sentence: 'Mẹ tôi không mệt mỏi',
    expectedTokens: ['me_oi', 'toi', 'khong_dong_y', 'dau_met'],
    expectedNmm: 'negation'
  },
  {
    id: 29,
    category: 'negation_nmm',
    sentence: 'Tôi chưa ăn sáng',
    expectedTokens: ['toi', 'khong_dong_y', 'an_sang'],
    expectedNmm: 'negation'
  },
  {
    id: 30,
    category: 'negation_nmm',
    sentence: 'Bạn đừng dừng lại, hãy cố lên',
    expectedTokens: ['ban', 'khong_dong_y', 'dung_lai', 'co_len'],
    expectedNmm: 'negation'
  },

  // ===== 4. Ăn uống & Sinh hoạt (31-40) =====
  {
    id: 31,
    category: 'food_daily',
    sentence: 'Tôi đói bụng muốn ăn cơm',
    expectedTokens: ['toi', 'doi_bung'],
    expectedNmm: 'neutral'
  },
  {
    id: 32,
    category: 'food_daily',
    sentence: 'Tôi muốn uống nước mát',
    expectedTokens: ['uong_nuoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 33,
    category: 'food_daily',
    sentence: 'Buổi sáng tôi ăn sáng và uống trà',
    expectedTokens: ['toi', 'an_sang', 'uong_tra'],
    expectedNmm: 'neutral'
  },
  {
    id: 34,
    category: 'food_daily',
    sentence: 'Mẹ đang nấu ăn trong bếp',
    expectedTokens: ['me_oi', 'nau_an'],
    expectedNmm: 'neutral'
  },
  {
    id: 35,
    category: 'food_daily',
    sentence: 'Tôi muốn đi vệ sinh',
    expectedTokens: ['toi', 'muon', 've_sinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 36,
    category: 'food_daily',
    sentence: 'Hôm nay tôi mệt, muốn đi ngủ nghỉ ngơi',
    expectedTokens: ['hom_nay', 'toi', 'dau_met', 'muon', 'nghi_ngoi'],
    expectedNmm: 'neutral'
  },
  {
    id: 37,
    category: 'food_daily',
    sentence: 'Em đi tắm rửa rồi mặc quần áo',
    expectedTokens: ['toi', 'tam_rua', 'mac_quan_ao'],
    expectedNmm: 'neutral'
  },
  {
    id: 38,
    category: 'food_daily',
    sentence: 'Tôi thèm ăn con cá và con gà',
    expectedTokens: ['toi', 'them', 'con_ca', 'con_ga'],
    expectedNmm: 'neutral'
  },
  {
    id: 39,
    category: 'food_daily',
    sentence: 'Tôi rất khát nước, cho tôi uống nước',
    expectedTokens: ['toi', 'uong_nuoc'],
    forbiddenTokens: ['cho_mua_ban', 'con_cho'],
    expectedNmm: 'neutral'
  },
  {
    id: 40,
    category: 'food_daily',
    sentence: 'Gia đình tôi cùng ăn cơm rất vui vẻ',
    expectedTokens: ['gia_dinh', 'toi', 'doi_bung', ['vui_ve', 'rat_vui']],
    expectedNmm: 'neutral'
  },

  // ===== 5. Sức khỏe & Cấp cứu SOS (41-50) =====
  {
    id: 41,
    category: 'health_sos',
    sentence: 'Làm ơn cứu tôi với, khẩn cấp!',
    expectedTokens: ['cuu_toi'],
    expectedNmm: 'neutral'
  },
  {
    id: 42,
    category: 'health_sos',
    sentence: 'Hãy giúp tôi với, tôi bị đau đầu',
    expectedTokens: ['giup_do', 'toi', 'dau_met'],
    expectedNmm: 'neutral'
  },
  {
    id: 43,
    category: 'health_sos',
    sentence: 'Tôi bị đau bụng, cần đi bệnh viện',
    expectedTokens: ['toi', 'dau_bung', 'di_benh_vien'],
    expectedNmm: 'neutral'
  },
  {
    id: 44,
    category: 'health_sos',
    sentence: 'Ngày mai tôi đi khám bệnh gặp bác sĩ',
    expectedTokens: ['ngay_mai', 'toi', 'kham_benh', 'bac_si'],
    expectedNmm: 'neutral'
  },
  {
    id: 45,
    category: 'health_sos',
    sentence: 'Cô y tá đưa tôi uống thuốc',
    expectedTokens: ['y_ta', 'toi', 'uong_thuoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 46,
    category: 'health_sos',
    sentence: 'Bố bị mệt mỏi, cần nghỉ ngơi và uống nước',
    expectedTokens: ['bo_oi', 'dau_met', 'nghi_ngoi', 'uong_nuoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 47,
    category: 'health_sos',
    sentence: 'Gọi công an và bác sĩ cứu tôi khẩn cấp',
    expectedTokens: ['cong_an', 'bac_si', 'cuu_toi'],
    expectedNmm: 'neutral'
  },
  {
    id: 48,
    category: 'health_sos',
    sentence: 'Tôi bị đau mệt, hãy giúp đỡ tôi',
    expectedTokens: ['toi', 'dau_met', 'giup_do'],
    expectedNmm: 'neutral'
  },
  {
    id: 49,
    category: 'health_sos',
    sentence: 'Bác sĩ bảo tôi phải uống thuốc hôm nay',
    expectedTokens: ['bac_si', 'toi', 'uong_thuoc', 'hom_nay'],
    forbiddenTokens: ['gio_bao'],
    expectedNmm: 'neutral'
  },
  {
    id: 50,
    category: 'health_sos',
    sentence: 'Y tá đang chăm sóc người khiếm thính ở bệnh viện',
    expectedTokens: ['y_ta', 'khiem_thinh', 'di_benh_vien'],
    forbiddenTokens: ['bac_si'],
    expectedNmm: 'neutral'
  },

  // ===== 6. Gia đình & Tình cảm (51-60) =====
  {
    id: 51,
    category: 'family_emotion',
    sentence: 'Tôi yêu thương gia đình của tôi',
    expectedTokens: ['toi', 'yeu_thuong', 'gia_dinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 52,
    category: 'family_emotion',
    sentence: 'Ông bà rất yêu thương con cái',
    expectedTokens: ['ong_ba', 'yeu_thuong', 'con_cai'],
    expectedNmm: 'neutral'
  },
  {
    id: 53,
    category: 'family_emotion',
    sentence: 'Anh trai và chị gái chăm sóc em út',
    expectedTokens: ['anh_trai', 'chi_gai', 'em_ut'],
    expectedNmm: 'neutral'
  },
  {
    id: 54,
    category: 'family_emotion',
    sentence: 'Hôm nay bố mẹ đi thăm chú bác',
    expectedTokens: ['hom_nay', 'bo_oi', 'me_oi', 'chu_bac'],
    expectedNmm: 'neutral'
  },
  {
    id: 55,
    category: 'family_emotion',
    sentence: 'Tôi yêu bạn rất nhiều',
    expectedTokens: ['yeu_thuong'],
    expectedNmm: 'neutral'
  },
  {
    id: 56,
    category: 'family_emotion',
    sentence: 'Người yêu tôi là người khiếm thính',
    expectedTokens: ['nguoi_yeu', 'toi', 'khiem_thinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 57,
    category: 'family_emotion',
    sentence: 'Anh chị em trong gia đình rất vui vẻ',
    expectedTokens: ['anh_chi_em', 'gia_dinh', ['rat_vui', 'vui_ve']],
    expectedNmm: 'neutral'
  },
  {
    id: 58,
    category: 'family_emotion',
    sentence: 'Mẹ ơi, hôm nay em rất vui',
    expectedTokens: ['me_oi', 'hom_nay', 'toi', 'rat_vui'],
    expectedNmm: 'neutral'
  },
  {
    id: 59,
    category: 'family_emotion',
    sentence: 'Bố ơi, bạn bè tôi đến nhà chơi',
    expectedTokens: ['bo_oi', 'ban_be', 'toi', 'gia_dinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 60,
    category: 'family_emotion',
    sentence: 'Tôi muốn giao tiếp và làm quen với bạn bè',
    expectedTokens: ['toi', 'muon', 'giao_tiep', 'lam_quen', 'ban_be'],
    expectedNmm: 'neutral'
  },

  // ===== 7. Học tập & Nghề nghiệp (61-70) =====
  {
    id: 61,
    category: 'education_work',
    sentence: 'Hôm nay tôi đi học ở trường học',
    expectedTokens: ['hom_nay', 'toi', 'hoc_tap', 'truong_hoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 62,
    category: 'education_work',
    sentence: 'Thầy cô giáo dạy tôi học bài trong lớp học',
    expectedTokens: [['thay_co', 'giao_vien'], 'toi', 'hoc_tap', 'lop_hoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 63,
    category: 'education_work',
    sentence: 'Tôi mang sách vở và bút viết đến thư viện',
    expectedTokens: ['toi', 'sach_vo', 'but_viet', 'thu_vien'],
    expectedNmm: 'neutral'
  },
  {
    id: 64,
    category: 'education_work',
    sentence: 'Ngày mai tôi có kỳ thi nên phải làm bài tập',
    expectedTokens: ['ngay_mai', 'toi', 'thi_cu', 'bai_tap'],
    expectedNmm: 'neutral'
  },
  {
    id: 65,
    category: 'education_work',
    sentence: 'Bố tôi là kỹ sư, mẹ tôi là giáo viên',
    expectedTokens: ['bo_oi', 'toi', 'ky_su', 'me_oi', 'giao_vien'],
    expectedNmm: 'neutral'
  },
  {
    id: 66,
    category: 'education_work',
    sentence: 'Chú bộ đội và công an bảo vệ hòa bình',
    expectedTokens: ['bo_doi', 'cong_an', 'chien_thang'],
    forbiddenTokens: ['gio_bao'],
    expectedNmm: 'neutral'
  },
  {
    id: 67,
    category: 'education_work',
    sentence: 'Bác nông dân và công nhân làm việc chăm chỉ',
    expectedTokens: ['nong_dan', 'cong_nhan'],
    forbiddenTokens: ['ban'],
    expectedNmm: 'neutral'
  },
  {
    id: 68,
    category: 'education_work',
    sentence: 'Bác tài xế lái xe rất bình tĩnh',
    expectedTokens: ['tai_xe', 'binh_tinh'],
    expectedNmm: 'neutral'
  },
  {
    id: 69,
    category: 'education_work',
    sentence: 'Họ và tên giáo viên của lớp học này',
    expectedTokens: ['ho_ten', 'giao_vien', 'lop_hoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 70,
    category: 'education_work',
    sentence: 'Bạn bè cùng học tập tại thư viện trường học',
    expectedTokens: ['ban_be', 'hoc_tap', 'thu_vien', 'truong_hoc'],
    expectedNmm: 'neutral'
  },

  // ===== 8. Thời gian, Thời tiết & Thiên nhiên (71-80) =====
  {
    id: 71,
    category: 'time_weather_nature',
    sentence: 'Hôm nay trời nắng và nóng quá',
    expectedTokens: ['hom_nay', 'troi_nang', 'troi_nong'],
    expectedNmm: 'neutral'
  },
  {
    id: 72,
    category: 'time_weather_nature',
    sentence: 'Mùa đông trời lạnh và có gió bão',
    expectedTokens: ['mua_dong', 'troi_lanh', 'gio_bao'],
    expectedNmm: 'neutral'
  },
  {
    id: 73,
    category: 'time_weather_nature',
    sentence: 'Trời mưa to có sấm chớp ngoài trời',
    expectedTokens: ['troi_mua', 'sam_chop'],
    expectedNmm: 'neutral'
  },
  {
    id: 74,
    category: 'time_weather_nature',
    sentence: 'Sau cơn mưa có mặt trời và cầu vồng',
    expectedTokens: ['troi_mua', 'mat_troi', 'cau_vong'],
    expectedNmm: 'neutral'
  },
  {
    id: 75,
    category: 'time_weather_nature',
    sentence: 'Mùa xuân cây xanh và bông hoa rất tốt',
    expectedTokens: ['mua_xuan', 'cay_xanh', 'bong_hoa', 'tuyet_voi'],
    expectedNmm: 'affirmation'
  },
  {
    id: 76,
    category: 'time_weather_nature',
    sentence: 'Mùa thu có mây trắng và mặt trăng',
    expectedTokens: ['mua_thu', 'may_troi', 'mat_trang'],
    expectedNmm: 'neutral'
  },
  {
    id: 77,
    category: 'time_weather_nature',
    sentence: 'Con chó và con mèo chơi dưới cây xanh',
    expectedTokens: ['con_cho', 'con_meo', 'cay_xanh'],
    expectedNmm: 'neutral'
  },
  {
    id: 78,
    category: 'time_weather_nature',
    sentence: 'Con chim bay gần mây trời',
    expectedTokens: ['con_chim', 'may_troi'],
    expectedNmm: 'neutral'
  },
  {
    id: 79,
    category: 'time_weather_nature',
    sentence: 'Nông dân nuôi con bò, con lợn và con ngựa',
    expectedTokens: ['nong_dan', 'con_bo', 'con_lon', 'con_ngua'],
    expectedNmm: 'neutral'
  },
  {
    id: 80,
    category: 'time_weather_nature',
    sentence: 'Ngày mai trời nắng, tôi xem bông hoa',
    expectedTokens: ['ngay_mai', 'troi_nang', 'toi', 'bong_hoa'],
    expectedNmm: 'neutral'
  },

  // ===== 9. Giao thông, Vị trí & Mua sắm (81-90) =====
  {
    id: 81,
    category: 'transport_location_shop',
    sentence: 'Hôm nay tôi đi xe máy đến trường học',
    expectedTokens: ['hom_nay', 'toi', 'xe_may', 'truong_hoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 82,
    category: 'transport_location_shop',
    sentence: 'Anh trai đi xe đạp đến thư viện',
    expectedTokens: ['anh_trai', 'xe_dap', 'thu_vien'],
    expectedNmm: 'neutral'
  },
  {
    id: 83,
    category: 'transport_location_shop',
    sentence: 'Gia đình tôi đi ô tô về thăm ông bà',
    expectedTokens: ['gia_dinh', 'toi', 'o_to', 'ong_ba'],
    expectedNmm: 'neutral'
  },
  {
    id: 84,
    category: 'transport_location_shop',
    sentence: 'Ngày mai tôi đi máy bay hoặc tàu hỏa',
    expectedTokens: ['ngay_mai', 'toi', 'may_bay', 'tau_hoa'],
    expectedNmm: 'neutral'
  },
  {
    id: 85,
    category: 'transport_location_shop',
    sentence: 'Trạm xe buýt ở đối diện bệnh viện',
    expectedTokens: ['tram_xe_buyt', 'doi_dien', 'di_benh_vien'],
    expectedNmm: 'neutral'
  },
  {
    id: 86,
    category: 'transport_location_shop',
    sentence: 'Mẹ đi chợ mua con cá và hoa tươi',
    expectedTokens: ['me_oi', 'cho_mua_ban', 'con_ca', 'bong_hoa'],
    forbiddenTokens: ['troi_mua'],
    expectedNmm: 'neutral'
  },
  {
    id: 87,
    category: 'transport_location_shop',
    sentence: 'Siêu thị ở đối diện trường học phải không?',
    expectedTokens: ['cho_mua_ban', 'doi_dien', 'truong_hoc'],
    expectedNmm: 'question'
  },
  {
    id: 88,
    category: 'transport_location_shop',
    sentence: 'Quyển sách này giá bao nhiêu tiền?',
    expectedTokens: ['sach_vo', 'bao_nhieu_tien'],
    expectedNmm: 'question'
  },
  {
    id: 89,
    category: 'transport_location_shop',
    sentence: 'Tài xế xe buýt dừng lại ở trạm xe buýt',
    expectedTokens: ['tai_xe', 'tram_xe_buyt', 'dung_lai'],
    expectedNmm: 'neutral'
  },
  {
    id: 90,
    category: 'transport_location_shop',
    sentence: 'Tôi muốn mua thuốc ở đối diện chợ',
    expectedTokens: ['toi', 'muon', 'uong_thuoc', 'doi_dien', 'cho_mua_ban'],
    expectedNmm: 'neutral'
  },

  // ===== 10. Câu phức dài, Tên riêng & Tiếng Việt không dấu (91-100) =====
  {
    id: 91,
    category: 'complex_names_nodiacritic',
    sentence: 'Xin chào, tôi tên là Nam, rất vui làm quen',
    expectedTokens: ['chao_ban', 'toi', 'ten_gi', 'letter_n', 'letter_a', 'letter_m', 'lam_quen'],
    expectedNmm: 'neutral'
  },
  {
    id: 92,
    category: 'complex_names_nodiacritic',
    sentence: 'Chào bạn Linh, hôm nay bạn khỏe không?',
    expectedTokens: ['chao_ban', 'letter_l', 'letter_i', 'letter_n', 'letter_h', 'hom_nay', 'khoe_khong'],
    expectedNmm: 'question'
  },
  {
    id: 93,
    category: 'complex_names_nodiacritic',
    sentence: 'Bạn Đức và bạn Ánh đi học ở trường học',
    expectedTokens: ['ban', 'letter_d', 'letter_u', 'letter_c', 'letter_a', 'letter_n', 'letter_h', 'hoc_tap', 'truong_hoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 94,
    category: 'complex_names_nodiacritic',
    sentence: 'Toi doi bung muon an com va uong nuoc',
    expectedTokens: ['toi', 'doi_bung', 'uong_nuoc'],
    expectedNmm: 'neutral'
  },
  {
    id: 95,
    category: 'complex_names_nodiacritic',
    sentence: 'Hom nay troi mua to, toi khong di hoc',
    expectedTokens: ['hom_nay', 'troi_mua', 'toi', 'khong_dong_y', 'hoc_tap'],
    expectedNmm: 'negation'
  },
  {
    id: 96,
    category: 'complex_names_nodiacritic',
    sentence: 'Xin chao ban, ban co khoe khong?',
    expectedTokens: ['chao_ban', 'khoe_khong'],
    expectedNmm: 'question'
  },
  {
    id: 97,
    category: 'complex_names_nodiacritic',
    sentence: 'Cam on bac si da giup do gia dinh toi',
    expectedTokens: ['cam_on', 'bac_si', 'giup_do', 'gia_dinh', 'toi'],
    expectedNmm: 'affirmation'
  },
  {
    id: 98,
    category: 'complex_names_nodiacritic',
    sentence: 'Ngay mai bo me va anh trai di benh vien kham benh',
    expectedTokens: ['ngay_mai', 'bo_oi', 'me_oi', 'anh_trai', 'di_benh_vien', 'kham_benh'],
    expectedNmm: 'neutral'
  },
  {
    id: 99,
    category: 'complex_names_nodiacritic',
    sentence: 'Nha ve sinh o dau va sach vo bao nhieu tien?',
    expectedTokens: ['ve_sinh', 'o_dau', 'sach_vo', 'bao_nhieu_tien'],
    expectedNmm: 'question'
  },
  {
    id: 100,
    category: 'complex_names_nodiacritic',
    sentence: 'Hôm nay trời lạnh nhưng Minh vẫn đi xe đạp đến lớp học làm bài tập với thầy cô giáo',
    expectedTokens: ['hom_nay', 'troi_lanh', 'letter_m', 'letter_i', 'letter_n', 'letter_h', 'xe_dap', 'lop_hoc', 'bai_tap', ['thay_co', 'giao_vien']],
    forbiddenTokens: ['toi'],
    expectedNmm: 'neutral'
  }
];

function isValidResolvedPose(resolvedKey) {
  if (!resolvedKey || typeof resolvedKey !== 'string') return false;
  if (resolvedKey.startsWith('letter_')) {
    return /^letter_[a-z0-9]$/.test(resolvedKey);
  }
  return true;
}

export function run100SentenceBenchmark() {
  const resolvePoseKey = (tok) => ThreeAvatarRenderer.prototype._resolvePoseKey.call({}, tok);
  const results = [];
  const categoryStats = Object.fromEntries(
    BENCHMARK_CATEGORIES.map((c) => [
      c.id,
      { id: c.id, name: c.name, total: 0, passed: 0, semanticPassed: 0, nmmPassed: 0, posePassed: 0 }
    ])
  );

  let totalPassed = 0;
  let totalSemanticPassed = 0;
  let totalNmmPassed = 0;
  let totalPosePassed = 0;
  let totalTokensEmitted = 0;
  let totalUnresolvableTokens = 0;
  let totalCorruptedLetters = 0;

  for (const item of BENCHMARK_100_SENTENCES) {
    const parsed = parseVietnameseToSignGloss(item.sentence);
    const actualTokens = parsed.tokens || [];
    const actualNmm = parsed.nmmTag || 'neutral';

    // 1. Semantic core token check (0 dropped core meaning words)
    const missingExpected = [];
    for (const exp of item.expectedTokens) {
      if (Array.isArray(exp)) {
        if (!exp.some((opt) => actualTokens.includes(opt))) {
          missingExpected.push(exp.join('|'));
        }
      } else if (!actualTokens.includes(exp)) {
        missingExpected.push(exp);
      }
    }

    // 2. Forbidden / mistranslated token check
    const foundForbidden = (item.forbiddenTokens || []).filter((f) => actualTokens.includes(f));

    const semanticPass = actualTokens.length > 0 && missingExpected.length === 0 && foundForbidden.length === 0;

    // 3. NMM accuracy check
    const nmmPass = actualNmm === item.expectedNmm;

    // 4. Pose resolution check via ThreeAvatarRenderer._resolvePoseKey()
    const resolvedPoses = [];
    const unresolvableTokens = [];
    for (const tok of actualTokens) {
      totalTokensEmitted += 1;
      const resolved = resolvePoseKey(tok);
      resolvedPoses.push({ token: tok, resolvedPose: resolved });
      if (!resolved) {
        unresolvableTokens.push({ token: tok, resolvedPose: null, reason: 'null_pose' });
        totalUnresolvableTokens += 1;
      } else if (!isValidResolvedPose(resolved)) {
        unresolvableTokens.push({ token: tok, resolvedPose: resolved, reason: 'corrupted_letter_hijack' });
        totalUnresolvableTokens += 1;
        totalCorruptedLetters += 1;
      }
    }
    const posePass = actualTokens.length > 0 && unresolvableTokens.length === 0;

    const passed = semanticPass && nmmPass && posePass;

    if (passed) totalPassed += 1;
    if (semanticPass) totalSemanticPassed += 1;
    if (nmmPass) totalNmmPassed += 1;
    if (posePass) totalPosePassed += 1;

    const cat = categoryStats[item.category];
    cat.total += 1;
    if (passed) cat.passed += 1;
    if (semanticPass) cat.semanticPassed += 1;
    if (nmmPass) cat.nmmPassed += 1;
    if (posePass) cat.posePassed += 1;

    results.push({
      id: item.id,
      category: item.category,
      sentence: item.sentence,
      expectedTokens: item.expectedTokens,
      forbiddenTokens: item.forbiddenTokens || [],
      expectedNmm: item.expectedNmm,
      actualTokens,
      actualNmm,
      resolvedPoses,
      semanticPass,
      nmmPass,
      posePass,
      passed,
      missingExpected,
      foundForbidden,
      unresolvableTokens
    });
  }

  const total = BENCHMARK_100_SENTENCES.length;
  const summary = {
    totalSentences: total,
    passedSentences: totalPassed,
    overallAccuracyPct: Number(((totalPassed / total) * 100).toFixed(2)),
    semanticAccuracyPct: Number(((totalSemanticPassed / total) * 100).toFixed(2)),
    nmmAccuracyPct: Number(((totalNmmPassed / total) * 100).toFixed(2)),
    poseResolutionPassPct: Number(((totalPosePassed / total) * 100).toFixed(2)),
    totalTokensEmitted,
    totalUnresolvableTokens,
    totalCorruptedLetters,
    tokenResolutionRatePct: totalTokensEmitted
      ? Number((((totalTokensEmitted - totalUnresolvableTokens) / totalTokensEmitted) * 100).toFixed(2))
      : 0,
    categories: Object.values(categoryStats).map((c) => ({
      ...c,
      accuracyPct: Number(((c.passed / c.total) * 100).toFixed(2))
    }))
  };

  return {
    generatedAt: new Date().toISOString(),
    summary,
    results
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const report = run100SentenceBenchmark();
  const outPath = path.resolve(process.cwd(), 'data/processed/vsl_100_sentences_benchmark.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');

  const s = report.summary;
  console.log('=== VSL 100-SENTENCE TRANSLATION BENCHMARK ===');
  console.log(`Overall Pass : ${s.passedSentences}/${s.totalSentences} (${s.overallAccuracyPct}%)`);
  console.log(`Semantic Pass: ${s.semanticAccuracyPct}%`);
  console.log(`NMM Pass     : ${s.nmmAccuracyPct}%`);
  console.log(`Pose Pass    : ${s.poseResolutionPassPct}% (unresolvable tokens: ${s.totalUnresolvableTokens}/${s.totalTokensEmitted})`);
  console.log('\nBy Category:');
  for (const c of s.categories) {
    console.log(`  ${c.name.padEnd(42)} ${c.passed}/${c.total} (${c.accuracyPct}%) [sem=${c.semanticPassed}, nmm=${c.nmmPassed}, pose=${c.posePassed}]`);
  }

  const failures = report.results.filter((r) => !r.passed);
  if (failures.length > 0) {
    console.log(`\nFailures (${failures.length}):`);
    for (const f of failures) {
      const reasons = [];
      if (!f.semanticPass) reasons.push(`missing=[${f.missingExpected.join(',')}] forbidden=[${f.foundForbidden.join(',')}]`);
      if (!f.nmmPass) reasons.push(`nmm=${f.actualNmm}(expected ${f.expectedNmm})`);
      if (!f.posePass) reasons.push(`unresolvable=[${f.unresolvableTokens.map((u) => `${u.token}->${u.resolvedPose}`).join(',')}]`);
      console.log(`  #${f.id} "${f.sentence}"`);
      console.log(`      tokens=[${f.actualTokens.join(', ')}] | ${reasons.join(' ; ')}`);
    }
  }
  console.log(`\nReport saved to ${outPath}`);
}
