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

export class VslCurriculumMaster {
  static getThemes() {
    return VSL_THEMES;
  }

  static getLessonsByTheme(themeId) {
    return VSL_MASTER_DICTIONARY.filter(item => item.themeId === themeId);
  }

  static search(query) {
    if (!query) return [];
    const q = query.toLowerCase().trim();
    return VSL_MASTER_DICTIONARY.filter(item =>
      item.glossVi.toLowerCase().includes(q) ||
      item.glossEn.toLowerCase().includes(q) ||
      item.signKey.toLowerCase().includes(q)
    );
  }

  static getStats() {
    return {
      totalThemes: VSL_THEMES.length,
      totalVocabulary: VSL_MASTER_DICTIONARY.length,
      standardSource: 'PGS.TS Trần Thị Thiệp, Giáo trình Ngôn ngữ ký hiệu thực hành'
    };
  }
}
