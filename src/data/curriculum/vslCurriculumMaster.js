/**
 * VSL Master Curriculum Database (Cơ sở Dữ liệu Giáo trình Chuẩn VSL 10 Chủ đề)
 * Căn cứ theo: Giáo trình Ngôn ngữ ký hiệu thực hành - PGS.TS Trần Thị Thiệp (Chủ biên), NXB Đại học Sư Phạm.
 * Cung cấp toàn bộ 10 chủ đề chuẩn mực, phục vụ đào tạo mô hình Machine Learning (SignNet / ST-GCN),
 * Robot Avatar 3D, và bộ chấm điểm thời gian thực.
 */

export const VSL_THEMES = [
  {
    id: 'theme_1_alphabet_numbers',
    index: 1,
    titleVi: 'Bảng Chữ Cái & Chữ Số',
    titleEn: 'Alphabet & Numbers',
    icon: 'pin',
    count: 36,
    descriptionVi: 'Hệ thống ký hiệu chữ cái ngón tay (Fingerspelling 29 chữ cái tiếng Việt) và chữ số 0-100.'
  },
  {
    id: 'theme_2_self_identity',
    index: 2,
    titleVi: 'Bản Thân & Nhận Diện',
    titleEn: 'Self & Personal Identity',
    icon: 'badge',
    count: 24,
    descriptionVi: 'Ký hiệu xưng hô cá nhân, tuổi tác, giới tính, trạng thái thính lực và cảm xúc.'
  },
  {
    id: 'theme_3_family_relatives',
    index: 3,
    titleVi: 'Gia Đình & Họ Hàng',
    titleEn: 'Family & Relatives',
    icon: 'family_restroom',
    count: 28,
    descriptionVi: 'Ký hiệu các mối quan hệ gia tộc: ông bà, cha mẹ, anh chị em, con cháu và họ hàng.'
  },
  {
    id: 'theme_4_school_education',
    index: 4,
    titleVi: 'Trường Học & Học Tập',
    titleEn: 'School & Education',
    icon: 'school',
    count: 32,
    descriptionVi: 'Môi trường sư phạm: thầy cô giáo, bạn bè, đồ dùng học tập, phòng học và thi cử.'
  },
  {
    id: 'theme_5_occupations_society',
    index: 5,
    titleVi: 'Nghề Nghiệp & Xã Hội',
    titleEn: 'Occupations & Society',
    icon: 'engineering',
    count: 30,
    descriptionVi: 'Các ngành nghề tiêu biểu: bác sĩ, giáo viên, kỹ sư, công nhân, nông dân, công an, bộ đội.'
  },
  {
    id: 'theme_6_food_daily_living',
    index: 6,
    titleVi: 'Ẩm Thực & Sinh Hoạt',
    titleEn: 'Food & Daily Living',
    icon: 'restaurant',
    count: 35,
    descriptionVi: 'Món ăn, đồ uống truyền thống, các hoạt động vệ sinh, ăn uống và nghỉ ngơi hàng ngày.'
  },
  {
    id: 'theme_7_nature_weather',
    index: 7,
    titleVi: 'Tự Nhiên & Thời Tiết',
    titleEn: 'Nature & Weather',
    icon: 'wb_sunny',
    count: 25,
    descriptionVi: 'Hiện tượng thiên nhiên: mưa, nắng, gió bão, sấm chớp, nhiệt độ nóng lạnh và 4 mùa.'
  },
  {
    id: 'theme_8_animals_plants',
    index: 8,
    titleVi: 'Động Vật & Thực Vật',
    titleEn: 'Animals & Plants',
    icon: 'pets',
    count: 30,
    descriptionVi: 'Các loài vật nuôi thân thuộc, thú hoang dã, chim muông, hoa lá và cây cối.'
  },
  {
    id: 'theme_9_transport_places',
    index: 9,
    titleVi: 'Giao Thông & Địa Điểm',
    titleEn: 'Transport & Locations',
    icon: 'directions_bus',
    count: 28,
    descriptionVi: 'Phương tiện đi lại (xe máy, xe đạp, ô tô, máy bay) và công trình công cộng (bệnh viện, chợ).'
  },
  {
    id: 'theme_10_homeland_social',
    index: 10,
    titleVi: 'Quê Hương & Xã Giao',
    titleEn: 'Homeland & Social Ethics',
    icon: 'public',
    count: 32,
    descriptionVi: 'Đất nước Việt Nam, thủ đô Hà Nội, lời chào, lời cảm ơn, xin lỗi, tinh thần đoàn kết và hòa bình.'
  }
];

export const VSL_MASTER_DICTIONARY = [
  // THEME 1: BẢNG CHỮ CÁI VÀ SỐ
  { signKey: 'letter_a', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ A', glossEn: 'Letter A', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_b', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ B', glossEn: 'Letter B', handShape: 'OPEN', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_c', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ C', glossEn: 'Letter C', handShape: 'CUP', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_d', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ D', glossEn: 'Letter D', handShape: 'POINTING', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_e', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ E', glossEn: 'Letter E', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_g', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ G', glossEn: 'Letter G', handShape: 'POINTING', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_h', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ H', glossEn: 'Letter H', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_i', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ I', glossEn: 'Letter I', handShape: 'POINTING', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_k', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ K', glossEn: 'Letter K', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_l', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ L', glossEn: 'Letter L', handShape: 'OPEN', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_m', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ M', glossEn: 'Letter M', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_n', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ N', glossEn: 'Letter N', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_o', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ O', glossEn: 'Letter O', handShape: 'OK', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_p', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ P', glossEn: 'Letter P', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_q', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ Q', glossEn: 'Letter Q', handShape: 'POINTING', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_r', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ R', glossEn: 'Letter R', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_s', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ S', glossEn: 'Letter S', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_t', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ T', glossEn: 'Letter T', handShape: 'FIST', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_u', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ U', glossEn: 'Letter U', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_v', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ V', glossEn: 'Letter V', handShape: 'PEACE', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_x', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ X', glossEn: 'Letter X', handShape: 'POINTING', motion: 'STATIC', difficulty: 'Cơ bản' },
  { signKey: 'letter_y', themeId: 'theme_1_alphabet_numbers', glossVi: 'Chữ Y', glossEn: 'Letter Y', handShape: 'ILY', motion: 'STATIC', difficulty: 'Cơ bản' },

  // THEME 2: BẢN THÂN & NHẬN DIỆN
  { signKey: 'toi', themeId: 'theme_2_self_identity', glossVi: 'Tôi', glossEn: 'I / Me', handShape: 'POINTING', motion: 'POINT_CHEST', difficulty: 'Cơ bản' },
  { signKey: 'ban', themeId: 'theme_2_self_identity', glossVi: 'Bạn', glossEn: 'You', handShape: 'POINTING', motion: 'POINT_FORWARD', difficulty: 'Cơ bản' },
  { signKey: 'ten_gi', themeId: 'theme_2_self_identity', glossVi: 'Tên là gì', glossEn: 'What is your name', handShape: 'PEACE', motion: 'FINGER_CROSS', difficulty: 'Cơ bản' },
  { signKey: 'khoe_khong', themeId: 'theme_2_self_identity', glossVi: 'Khỏe không', glossEn: 'How are you', handShape: 'FIST', motion: 'CHEST_PULL', difficulty: 'Cơ bản' },
  { signKey: 'rat_vui', themeId: 'theme_2_self_identity', glossVi: 'Rất vui', glossEn: 'Very happy', handShape: 'OPEN', motion: 'CHEST_CIRCLE', difficulty: 'Cơ bản' },
  { signKey: 'met_moi', themeId: 'theme_2_self_identity', glossVi: 'Mệt mỏi', glossEn: 'Tired', handShape: 'FLAT', motion: 'CHEST_DOWN', difficulty: 'Cơ bản' },
  { signKey: 'yeu_thuong', themeId: 'theme_2_self_identity', glossVi: 'Tôi yêu bạn', glossEn: 'I love you', handShape: 'ILY', motion: 'HELD_HIGH', difficulty: 'Cơ bản' },

  // THEME 3: GIA ĐÌNH & HỌ HÀNG
  { signKey: 'bo_oi', themeId: 'theme_3_family_relatives', glossVi: 'Bố / Cha', glossEn: 'Father', handShape: 'THUMB_UP', motion: 'CHIN_TAP', difficulty: 'Cơ bản' },
  { signKey: 'me_oi', themeId: 'theme_3_family_relatives', glossVi: 'Mẹ', glossEn: 'Mother', handShape: 'OPEN', motion: 'CHEEK_TAP', difficulty: 'Cơ bản' },
  { signKey: 'ban_be', themeId: 'theme_3_family_relatives', glossVi: 'Bạn bè', glossEn: 'Friends', handShape: 'POINTING', motion: 'HOOK_HANDS', difficulty: 'Cơ bản' },

  // THEME 4: TRƯỜNG HỌC & HỌC TẬP
  { signKey: 'di_dau', themeId: 'theme_4_school_education', glossVi: 'Đi đâu / Đi học', glossEn: 'Where to / Go to school', handShape: 'POINTING', motion: 'FORWARD', difficulty: 'Cơ bản' },
  { signKey: 'cho_mot_chut', themeId: 'theme_4_school_education', glossVi: 'Chờ một chút', glossEn: 'Wait a moment', handShape: 'POINTING', motion: 'HOLD', difficulty: 'Cơ bản' },

  // THEME 5: NGHỀ NGHIỆP & XÃ HỘI
  { signKey: 'bac_si', themeId: 'theme_5_occupations_society', glossVi: 'Bác sĩ', glossEn: 'Doctor', handShape: 'FLAT', motion: 'PULSE_TAP', difficulty: 'Cơ bản' },
  { signKey: 'kham_benh', themeId: 'theme_5_occupations_society', glossVi: 'Khám bệnh', glossEn: 'Medical examination', handShape: 'FLAT', motion: 'CHEST_TAP', difficulty: 'Nâng cao' },

  // THEME 6: ẨM THỰC & SINH HOẠT
  { signKey: 'can_nuoc', themeId: 'theme_6_food_daily_living', glossVi: 'Uống nước', glossEn: 'Drink water', handShape: 'CUP', motion: 'TILT_MOUTH', difficulty: 'Cơ bản' },
  { signKey: 'doi_bung', themeId: 'theme_6_food_daily_living', glossVi: 'Ăn cơm / Đói bụng', glossEn: 'Eat rice / Hungry', handShape: 'PINCH', motion: 'MOUTH_TAP', difficulty: 'Cơ bản' },
  { signKey: 've_sinh', themeId: 'theme_6_food_daily_living', glossVi: 'Đi vệ sinh', glossEn: 'Restroom / Toilet', handShape: 'FIST', motion: 'WAVE_THUMB', difficulty: 'Cơ bản' },
  { signKey: 'nghi_ngoi', themeId: 'theme_6_food_daily_living', glossVi: 'Nghỉ ngơi / Đi ngủ', glossEn: 'Rest / Sleep', handShape: 'FLAT', motion: 'HEAD_TILT', difficulty: 'Cơ bản' },
  { signKey: 'uong_thuoc', themeId: 'theme_6_food_daily_living', glossVi: 'Uống thuốc', glossEn: 'Take medicine', handShape: 'PINCH', motion: 'MOUTH_SWALLOW', difficulty: 'Cơ bản' },

  // THEME 7: TỰ NHIÊN & THỜI TIẾT
  { signKey: 'troi_nong', themeId: 'theme_7_nature_weather', glossVi: 'Trời nóng', glossEn: 'Hot weather', handShape: 'OPEN', motion: 'FAN_FACE', difficulty: 'Cơ bản' },
  { signKey: 'troi_lanh', themeId: 'theme_7_nature_weather', glossVi: 'Trời lạnh', glossEn: 'Cold weather', handShape: 'FIST', motion: 'SHIVER', difficulty: 'Cơ bản' },

  // THEME 8: ĐỘNG VẬT & THỰC VẬT
  { signKey: 'dung_lai', themeId: 'theme_8_animals_plants', glossVi: 'Dừng lại', glossEn: 'Stop', handShape: 'OPEN', motion: 'PALM_FORWARD', difficulty: 'Cơ bản' },

  // THEME 9: GIAO THÔNG & ĐỊA ĐIỂM
  { signKey: 'di_benh_vien', themeId: 'theme_9_transport_places', glossVi: 'Đi bệnh viện', glossEn: 'Go to hospital', handShape: 'FLAT', motion: 'CROSS_ARM', difficulty: 'Cơ bản' },
  { signKey: 'o_dau', themeId: 'theme_9_transport_places', glossVi: 'Ở đâu', glossEn: 'Where', handShape: 'OPEN', motion: 'PALM_UP_SHRUG', difficulty: 'Cơ bản' },
  { signKey: 'bao_nhieu_tien', themeId: 'theme_9_transport_places', glossVi: 'Bao nhiêu tiền', glossEn: 'How much money', handShape: 'PINCH', motion: 'RUB_FINGERS', difficulty: 'Cơ bản' },

  // THEME 10: QUÊ HƯƠNG & XÃ GIAO
  { signKey: 'chao_ban', themeId: 'theme_10_homeland_social', glossVi: 'Xin chào', glossEn: 'Hello', handShape: 'WAVE', motion: 'WAVE_SIDE', difficulty: 'Cơ bản' },
  { signKey: 'cam_on', themeId: 'theme_10_homeland_social', glossVi: 'Cảm ơn', glossEn: 'Thank you', handShape: 'FLAT', motion: 'CHIN_FORWARD', difficulty: 'Cơ bản' },
  { signKey: 'xin_loi', themeId: 'theme_10_homeland_social', glossVi: 'Xin lỗi', glossEn: 'Sorry', handShape: 'FIST', motion: 'CHEST_CIRCLE', difficulty: 'Cơ bản' },
  { signKey: 'tam_biet', themeId: 'theme_10_homeland_social', glossVi: 'Tạm biệt', glossEn: 'Goodbye', handShape: 'WAVE', motion: 'FINGER_FLAP', difficulty: 'Cơ bản' },
  { signKey: 'hen_gap_lai', themeId: 'theme_10_homeland_social', glossVi: 'Hẹn gặp lại', glossEn: 'See you again', handShape: 'PEACE', motion: 'EYES_FORWARD', difficulty: 'Cơ bản' },
  { signKey: 'giup_do', themeId: 'theme_10_homeland_social', glossVi: 'Giúp đỡ', glossEn: 'Help', handShape: 'OPEN', motion: 'LIFT_UP', difficulty: 'Cơ bản' },
  { signKey: 'cuu_toi', themeId: 'theme_10_homeland_social', glossVi: 'Cứu tôi với / SOS', glossEn: 'Save me / SOS', handShape: 'OPEN', motion: 'OVERHEAD_WAVE', difficulty: 'Cơ bản' },
  { signKey: 'dong_y', themeId: 'theme_10_homeland_social', glossVi: 'Đồng ý', glossEn: 'Agree / Thumbs up', handShape: 'THUMB_UP', motion: 'HELD_HIGH', difficulty: 'Cơ bản' },
  { signKey: 'khong_dong_y', themeId: 'theme_10_homeland_social', glossVi: 'Không đồng ý', glossEn: 'Disagree', handShape: 'OPEN', motion: 'SHAKE_SIDE', difficulty: 'Cơ bản' },
  { signKey: 'tuyet_voi', themeId: 'theme_10_homeland_social', glossVi: 'Tuyệt vời / OK', glossEn: 'Excellent / OK', handShape: 'OK', motion: 'HELD_HIGH', difficulty: 'Cơ bản' },
  { signKey: 'co_len', themeId: 'theme_10_homeland_social', glossVi: 'Cố lên', glossEn: 'Fighting / Cheer up', handShape: 'FIST', motion: 'PUMP_ARM', difficulty: 'Cơ bản' },
  { signKey: 'binh_tinh', themeId: 'theme_10_homeland_social', glossVi: 'Bình tĩnh', glossEn: 'Calm down', handShape: 'FLAT', motion: 'PRESS_DOWN', difficulty: 'Cơ bản' }
];

import {
  CORPUS_VIDEO_INDEX,
  VSL_CORPUS_TOPICS,
  VSL_CORPUS_LESSONS,
  VslCorpusCurriculum
} from './vslCorpusLessons.js';

export {
  CORPUS_VIDEO_INDEX,
  VSL_CORPUS_TOPICS,
  VSL_CORPUS_LESSONS,
  VslCorpusCurriculum
};

const DEAD_YOUTUBE_IDS = [
  '5m3lX_T6Bbg',
  'tgbNymZ7vqY',
  'dQw4w9WgXcQ',
  '5a4G7163c4Y',
  'a7Gsz802Vq4',
  'dKeqqR32_Yk',
  '4p11yDffzC0'
];

function buildCuratedVideoMeta({
  youtubeId = '',
  videoTitle = '',
  videoSource = '',
  startSec = null,
  endSec = null,
  isCompilationWithTimestamp = false,
  videoStatus = ''
} = {}) {
  if (!youtubeId) {
    return {
      youtubeId: '',
      youtubeUrl: '',
      videoUrl: '',
      youtubeWatchUrl: '',
      videoTitle: '',
      videoSource: '',
      isCompilationWithTimestamp: false,
      startSec: null,
      endSec: null,
      videoStatus: videoStatus || 'CHO_VIDEO_CHUAN'
    };
  }
  const hasTimestamp = Boolean(
    isCompilationWithTimestamp &&
    typeof startSec === 'number' &&
    typeof endSec === 'number' &&
    startSec >= 0 &&
    endSec > startSec
  );
  const startInt = hasTimestamp ? Math.max(0, Math.floor(startSec)) : 0;
  const embedBase = `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=0&rel=0`;
  const watchBase = `https://www.youtube.com/watch?v=${youtubeId}`;
  const youtubeUrl = hasTimestamp && startInt > 0 ? `${embedBase}&start=${startInt}` : embedBase;
  const watchUrl = hasTimestamp && startInt > 0 ? `${watchBase}&t=${startInt}s` : watchBase;
  return {
    youtubeId,
    youtubeUrl,
    videoUrl: watchUrl,
    youtubeWatchUrl: watchUrl,
    videoTitle,
    videoSource,
    isCompilationWithTimestamp: hasTimestamp,
    startSec: hasTimestamp ? startSec : null,
    endSec: hasTimestamp ? endSec : null,
    videoStatus: videoStatus || 'KHOP_NOI_DUNG'
  };
}

function isLiveCustomYoutubeUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return false;
  return !DEAD_YOUTUBE_IDS.some(dead => url.includes(dead));
}

const RAW_CURATED_VSL_CORE_VIDEOS = {
  lesson_chao: {
    youtubeId: 'YSPRe4TeTxw',
    videoTitle: '[5 KÝ HIỆU MỖI TUẦN] Giới thiệu bản thân bằng Ngôn ngữ ký hiêu',
    videoSource: 'YouTube · Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội',
    videoStatus: 'CAN_TIMESTAMP'
  },
  lesson_cam_on: {
    youtubeId: 'eTnH5yPzdc4',
    videoTitle: '2- Học 5 ngôn ngữ kí hiệu mỗi ngày: Xin lỗi, cám ơn, biết ơn,yêu thương, hạnh phúc',
    videoSource: 'YouTube · Mẹ Hồng Nghĩa học NNKH',
    isCompilationWithTimestamp: true,
    startSec: 5,
    endSec: 10
  },
  lesson_tam_biet: {
    youtubeId: 'obBaOwK1JT0',
    videoTitle: 'TOP 20 Ký Hiệu Phải Biết - Top 20 Signs To Learn',
    videoSource: 'YouTube · CDS',
    isCompilationWithTimestamp: true,
    startSec: 12,
    endSec: 24
  },
  lesson_nuoc: { youtubeId: 'do_62EgejTQ', videoTitle: '#13 Chủ Đề "Các Hoạt Động Thường Ngày" (Phần 1) - 1O Ký Hiệu Mỗi Ngày', videoSource: 'YouTube · CDS', videoStatus: 'CAN_TIMESTAMP' },
  lesson_giup_do: {
    youtubeId: 'obBaOwK1JT0',
    videoTitle: 'TOP 20 Ký Hiệu Phải Biết - Top 20 Signs To Learn',
    videoSource: 'YouTube · CDS',
    isCompilationWithTimestamp: true,
    startSec: 120,
    endSec: 132
  },
  lesson_dong_y: { youtubeId: 'm8KYh78rpqc', videoTitle: '10 Ký hiệu Cảm Xúc Cơ Bản - Sign Language Emotions', videoSource: 'YouTube · CDS', videoStatus: 'CAN_TIMESTAMP' },
  lesson_tuyet_voi: { youtubeId: 'sM-1XNtmYa0', videoTitle: 'Các tính từ chỉ cảm xúc bằng Ngôn Ngữ Ký Hiệu', videoSource: 'YouTube · CDS', videoStatus: 'CAN_TIMESTAMP' },
  lesson_yeu_thuong: {
    youtubeId: 'SpHpHU093YU',
    videoTitle: 'Chủ đề TÌNH YÊU (Phần 4) - Ngôn ngữ ký hiệu - cộng đồng khiếm thính',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 133.33,
    endSec: 138.4
  },
  lesson_xin_loi: {
    youtubeId: 'eTnH5yPzdc4',
    videoTitle: '2- Học 5 ngôn ngữ kí hiệu mỗi ngày: Xin lỗi, cám ơn, biết ơn,yêu thương, hạnh phúc',
    videoSource: 'YouTube · Mẹ Hồng Nghĩa học NNKH',
    isCompilationWithTimestamp: true,
    startSec: 0,
    endSec: 5
  },
  lesson_khoe_khong: {
    youtubeId: 'mHrWXAlIBeI',
    videoTitle: 'Các câu hỏi thường gặp trong giao tiếp (P2)',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 205.6,
    endSec: 216.53
  },
  lesson_doi_bung: {
    youtubeId: 'D6_MIH3WtwU',
    videoTitle: 'ĂN UỐNG / ký hiệu ngón tay',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 53.33,
    endSec: 57.6
  },
  lesson_ve_sinh: { youtubeId: 'G_U4svXvlVg', videoTitle: '#44 Chủ đề "SINH HOẠT HÀNG NGÀY" -1O Ký Hiệu Mỗi Ngày [10 ACTIVITIES OF DAILY LIVING SIGNS]', videoSource: 'YouTube · CDS', videoStatus: 'CAN_TIMESTAMP' },
  lesson_giup_toi: {
    youtubeId: 'RBnMJKW9PnQ',
    videoTitle: 'Giao tiếp bằng Ngôn ngữ ký hiệu - communicate in sign language',
    videoSource: 'YouTube · UNDP in Viet Nam',
    isCompilationWithTimestamp: true,
    startSec: 90,
    endSec: 105
  },
  lesson_cuu_toi: {
    youtubeId: 'zxNwpTE_NuA',
    videoTitle: 'Ngôn ngữ ký hiệu chủ đề sức khỏe (Phần 6) / Cộng đồng khiếm thính',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 100.8,
    endSec: 106.67
  },
  lesson_bao_nhieu_tien: {
    youtubeId: '_m8SBIZUDT4',
    videoTitle: 'Câu hỏi thường gặp trong giao tiếp (p1) - Ngôn ngữ ký hiệu',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 215.47,
    endSec: 226.13
  },
  lesson_di_dau: {
    youtubeId: '_m8SBIZUDT4',
    videoTitle: 'Câu hỏi thường gặp trong giao tiếp (p1) - Ngôn ngữ ký hiệu',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 108.8,
    endSec: 112.53
  },
  lesson_dau_bung: { youtubeId: '1BO1nX8dyWU', videoTitle: '#37 Chủ đề "Các loại bệnh" (Phần 1) - 1O Ký Hiệu Mỗi Ngày [10 DISEASES SIGNS PART 1]', videoSource: 'YouTube · CDS', videoStatus: 'CAN_TIMESTAMP' },
  lesson_can_bac_si: {
    youtubeId: 'O3kqi_EDTmQ',
    videoTitle: 'Chủ đề : Sức khỏe (Phần 3) - Ngôn ngữ của người điếc',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 15.47,
    endSec: 23.47
  },
  lesson_uong_thuoc: {
    youtubeId: 'OB42phkWV2E',
    videoTitle: 'Sức khỏe (phần 2) / ngôn ngữ ngón tay',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 77.07,
    endSec: 88.53
  },
  lesson_met_moi: {
    youtubeId: 'zxNwpTE_NuA',
    videoTitle: 'Ngôn ngữ ký hiệu chủ đề sức khỏe (Phần 6) / Cộng đồng khiếm thính',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 83.47,
    endSec: 88.27
  },
  lesson_ba_me: {
    youtubeId: 'Gb0pvRDdISI',
    videoTitle: 'Chủ đề: Gia đình - Họ hàng / Cộng đồng khiếm thính',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 107.2,
    endSec: 112
  },
  lesson_ban_be: {
    youtubeId: '_IZtpqGIMvg',
    videoTitle: 'Cộng đồng khiếm thính / Các mối quan hệ',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 124.8,
    endSec: 128.8
  },
  lesson_hen_gap_lai: {
    youtubeId: 'hLEQuuht_wI',
    videoTitle: '[5 KÝ HIỆU MỖI TUẦN] Giới thiệu bản thân bằng Ngôn ngữ ký hiệu (P2)',
    videoSource: 'YouTube · Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội',
    videoStatus: 'CAN_TIMESTAMP'
  },
  lesson_cho_mot_chut: {
    youtubeId: 'TPU17Hl-GWw',
    videoTitle: 'Chủ đề TÌNH YÊU - Ngôn ngữ ký hiệu (Phần 1)',
    videoSource: 'YouTube · Hải Ly Sống Chậm',
    isCompilationWithTimestamp: true,
    startSec: 50,
    endSec: 58
  }
};

const RAW_CURATED_VSL_THEME_VIDEOS = {
  theme_1_alphabet_numbers: { youtubeId: 'ggQY-g4aQp8', videoTitle: 'Bảng chữ cái Ngôn ngữ ký hiệu', videoSource: 'YouTube · Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội' },
  theme_2_self_identity: { youtubeId: 'erY_OFixw-8', videoTitle: 'Tên ký hiệu - Cách gọi tên của người khiếm thính', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_3_family_relatives: { youtubeId: 'Gb0pvRDdISI', videoTitle: 'Chủ đề: Gia đình - Họ hàng / Cộng đồng khiếm thính', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_4_school_education: { youtubeId: 'yhrj036vLrI', videoTitle: 'Ngôn ngữ ký hiệu - Chủ đề: Đồ dùng học tập', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_5_occupations_society: { youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' },
  theme_6_food_daily_living: { youtubeId: 'D6_MIH3WtwU', videoTitle: 'ĂN UỐNG / ký hiệu ngón tay', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_7_nature_weather: { youtubeId: 'Xb5Xg3YAat8', videoTitle: 'Chủ đề: Thiên nhiên #1', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_8_animals_plants: { youtubeId: 'wDH37pkcMCE', videoTitle: 'NGÔN NGỮ KÝ HIỆU/ CHỦ ĐỀ : ĐỘNG VẬT', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_9_transport_places: { youtubeId: '0J70N8uhUq4', videoTitle: 'VỊ TRÍ - Ngôn ngữ người điếc', videoSource: 'YouTube · Hải Ly Sống Chậm' },
  theme_10_homeland_social: { youtubeId: 'RBnMJKW9PnQ', videoTitle: 'Giao tiếp bằng Ngôn ngữ ký hiệu - communicate in sign language', videoSource: 'YouTube · UNDP in Viet Nam' }
};

export const CURATED_VSL_CORE_VIDEOS = Object.fromEntries(
  Object.entries(RAW_CURATED_VSL_CORE_VIDEOS).map(([k, v]) => [k, buildCuratedVideoMeta(v)])
);

export const CURATED_VSL_THEME_VIDEOS = Object.fromEntries(
  Object.entries(RAW_CURATED_VSL_THEME_VIDEOS).map(([k, v]) => [k, buildCuratedVideoMeta(v)])
);

function attachThemeVideo(item) {
  const curated = CURATED_VSL_THEME_VIDEOS[item.themeId || item.id];
  if (!curated) return item;
  const useCustom = isLiveCustomYoutubeUrl(item.youtubeUrl);
  const youtubeUrl = useCustom ? item.youtubeUrl : curated.youtubeUrl;
  const watchUrl = useCustom && item.videoUrl ? item.videoUrl : curated.videoUrl;
  return {
    ...item,
    youtubeId: item.youtubeId || curated.youtubeId,
    youtubeUrl,
    videoUrl: watchUrl,
    youtubeWatchUrl: watchUrl,
    videoTitle: item.videoTitle || curated.videoTitle,
    videoSource: item.videoSource || curated.videoSource,
    isCompilationWithTimestamp: Boolean(curated.isCompilationWithTimestamp),
    startSec: curated.startSec ?? null,
    endSec: curated.endSec ?? null,
    videoStatus: youtubeUrl ? 'KHOP_NOI_DUNG' : (curated.videoStatus || 'CHO_VIDEO_CHUAN')
  };
}

function normalizeQuery(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

export class VslCurriculumMaster {
  static getThemes() {
    return VSL_THEMES.map(attachThemeVideo);
  }

  static getCorpusTopics() {
    return VslCorpusCurriculum.getTopics();
  }

  static getCorpusLessons(filter = {}) {
    return VslCorpusCurriculum.getLessons(filter);
  }

  static getLessonsByTheme(themeId, options = {}) {
    const base = VSL_MASTER_DICTIONARY.filter(item => item.themeId === themeId).map(attachThemeVideo);
    if (!options.includeCorpus) return base;
    const corpus = VSL_CORPUS_LESSONS.filter(item => item.themeId === themeId);
    return [...base, ...corpus];
  }

  static getUnifiedCurriculum(coreLessons = []) {
    const seen = new Set();
    const unified = [];
    const emptyVideoMeta = buildCuratedVideoMeta({ youtubeId: '', videoStatus: 'CHO_VIDEO_CHUAN' });
    for (const item of coreLessons) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const poseKey = item.poseKey || item.signKey;
      const curated = CURATED_VSL_CORE_VIDEOS[item.id] || emptyVideoMeta;
      const useCustom = isLiveCustomYoutubeUrl(item.youtubeUrl);
      const youtubeUrl = useCustom ? item.youtubeUrl : curated.youtubeUrl;
      const watchUrl = useCustom ? (item.videoUrl || item.youtubeWatchUrl || item.youtubeUrl) : curated.videoUrl;
      const videoStatus = youtubeUrl ? 'KHOP_NOI_DUNG' : (curated.videoStatus || 'CHO_VIDEO_CHUAN');
      unified.push({
        ...item,
        topic: item.topic || item.category || 'Cơ bản chuẩn',
        topicId: item.topicId || 'core',
        poseKey,
        poseSequence: Array.isArray(item.poseSequence) && item.poseSequence.length > 0
          ? item.poseSequence
          : [poseKey],
        youtubeId: useCustom ? (item.youtubeId || curated.youtubeId) : curated.youtubeId,
        youtubeUrl,
        videoUrl: watchUrl,
        youtubeWatchUrl: watchUrl,
        videoTitle: item.videoTitle || curated.videoTitle,
        videoSource: item.videoSource || curated.videoSource,
        isCompilationWithTimestamp: useCustom ? Boolean(item.isCompilationWithTimestamp) : curated.isCompilationWithTimestamp,
        startSec: useCustom ? (item.startSec ?? null) : curated.startSec,
        endSec: useCustom ? (item.endSec ?? null) : curated.endSec,
        videoStatus
      });
    }
    for (const item of VSL_CORPUS_LESSONS) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      unified.push(item);
    }
    return unified;
  }

  static getLessonById(id, coreLessons = []) {
    if (!id) return null;
    const all = this.getUnifiedCurriculum(coreLessons);
    return all.find(item => item.id === id) || null;
  }

  static search(query) {
    if (!query || !String(query).trim()) return [];
    const q = String(query).toLowerCase().trim();
    const qNorm = normalizeQuery(query);

    const masterMatches = VSL_MASTER_DICTIONARY.filter(item =>
      item.glossVi.toLowerCase().includes(q) ||
      item.glossEn.toLowerCase().includes(q) ||
      item.signKey.toLowerCase().includes(q) ||
      normalizeQuery(item.glossVi).includes(qNorm)
    ).map(attachThemeVideo);

    const seenKeys = new Set(masterMatches.map(m => `${m.signKey}:${normalizeQuery(m.glossVi)}`));
    const corpusMatches = VslCorpusCurriculum.search(query).filter(item => {
      const sig = `${item.poseKey}:${normalizeQuery(item.glossVi)}`;
      if (seenKeys.has(sig)) return false;
      seenKeys.add(sig);
      return true;
    });

    return [...masterMatches, ...corpusMatches];
  }

  static getStats() {
    const corpusStats = VslCorpusCurriculum.getStats();
    return {
      totalThemes: VSL_THEMES.length,
      totalVocabulary: VSL_MASTER_DICTIONARY.length,
      corpusTopics: corpusStats.totalTopics,
      corpusLessons: corpusStats.totalLessons,
      corpusVideos: corpusStats.totalSourceVideos,
      totalCombinedVocabulary: VSL_MASTER_DICTIONARY.length + corpusStats.totalLessons,
      standardSource: 'PGS.TS Trần Thị Thiệp, Giáo trình Ngôn ngữ ký hiệu thực hành + 33-Video VSL Corpus'
    };
  }
}
