"""
Chức năng duy nhất: Danh mục dữ liệu hình thái 5 thành tố cho nhóm ký hiệu mở rộng Chủ đề 1-9 bổ sung vào bộ giáo trình chuẩn.
Đầu vào: Không có (dữ liệu danh mục tĩnh).
Đầu ra: Danh sách SIGNS_EXTENDED_ADDITIONS (43 ký hiệu) giữ đúng thứ tự nối tiếp sau bộ cơ sở.
Phụ thuộc: Không có phụ thuộc nội bộ (chỉ typing chuẩn).
"""

from typing import Any, Dict, List

SIGNS_EXTENDED_ADDITIONS: List[Dict[str, Any]] = [
    # THEME 1 (+2)
    {
        "sign_id": "vsl_thiep_th01_009",
        "sign_key": "letter_e",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Chữ E",
        "gloss_en": "Letter E",
        "page_number": 28,
        "morphology": {"handshape": "CURVED_E", "orientation": "PALM_FORWARD", "location": "CHEST_RIGHT", "movement": "STATIC", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Chữ cái E trong bảng chữ cái",
        "vsl_grammar_gloss": "CHỮ_CÁI E"
    },
    {
        "sign_id": "vsl_thiep_th01_010",
        "sign_key": "number_0",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Số 0",
        "gloss_en": "Number 0",
        "page_number": 34,
        "morphology": {"handshape": "ZERO_O", "orientation": "PALM_FORWARD", "location": "CHEST_RIGHT", "movement": "STATIC", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Số không bắt đầu dãy số",
        "vsl_grammar_gloss": "SỐ KHÔNG"
    },
    # THEME 2 (+3)
    {
        "sign_id": "vsl_thiep_th02_008",
        "sign_key": "ho_ten",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Họ và tên",
        "gloss_en": "Full name",
        "page_number": 46,
        "morphology": {"handshape": "INDEX_POINT", "orientation": "PALM_INWARD", "location": "CHEST_CENTER", "movement": "HORIZONTAL_SWEEP", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Họ và tên của bạn là gì",
        "vsl_grammar_gloss": "BẠN HỌ_TÊN GÌ"
    },
    {
        "sign_id": "vsl_thiep_th02_009",
        "sign_key": "vui_ve",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Vui vẻ",
        "gloss_en": "Joyful / Happy",
        "page_number": 52,
        "morphology": {"handshape": "OPEN_FLAT_5", "orientation": "PALMS_INWARD_DUAL", "location": "CHEST_HIGH", "movement": "SHAKE_DUAL_HANDS", "non_manual_marker": "HAPPY_SMILE"},
        "usage_example_vi": "Hôm nay tôi rất vui vẻ",
        "vsl_grammar_gloss": "HÔM_NAY TÔI VUI_VẺ RẤT"
    },
    {
        "sign_id": "vsl_thiep_th02_010",
        "sign_key": "khiem_thinh",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Khiếm thính / Điếc",
        "gloss_en": "Deaf / Hard of Hearing",
        "page_number": 58,
        "morphology": {"handshape": "EAR_TOUCH", "orientation": "PALM_INWARD", "location": "EARS_HEAD", "movement": "EAR_TO_MOUTH_TAP", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Tôi là người khiếm thính",
        "vsl_grammar_gloss": "TÔI NGƯỜI_ĐIẾC"
    },
    # THEME 3 (+5)
    {
        "sign_id": "vsl_thiep_th03_006",
        "sign_key": "con_cai",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Con cái",
        "gloss_en": "Children",
        "page_number": 68,
        "morphology": {"handshape": "SMALL_HEIGHT_PAT", "orientation": "PALM_DOWNWARD", "location": "WAIST_HIGH", "movement": "DOWNWARD_PAT_2X", "non_manual_marker": "WARM_AFFECTION"},
        "usage_example_vi": "Bố mẹ yêu thương con cái",
        "vsl_grammar_gloss": "BỐ_MẸ CON_CÁI YÊU_THƯƠNG"
    },
    {
        "sign_id": "vsl_thiep_th03_007",
        "sign_key": "anh_trai",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Anh trai",
        "gloss_en": "Older brother",
        "page_number": 71,
        "morphology": {"handshape": "THUMB_UP", "orientation": "PALM_INWARD", "location": "CHIN", "movement": "UPWARD_LIFT", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Anh trai tôi đang đi học",
        "vsl_grammar_gloss": "ANH_TRAI TÔI HỌC ĐI"
    },
    {
        "sign_id": "vsl_thiep_th03_008",
        "sign_key": "chi_gai",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Chị gái",
        "gloss_en": "Older sister",
        "page_number": 73,
        "morphology": {"handshape": "INDEX_POINT", "orientation": "PALM_INWARD", "location": "CHEEK_RIGHT", "movement": "STROKE_CHEEK_THEN_OPEN", "non_manual_marker": "GENTLE_SMILE"},
        "usage_example_vi": "Chị gái tôi nấu ăn ngon",
        "vsl_grammar_gloss": "CHỊ_GÁI TÔI NẤU_ĂN NGON"
    },
    {
        "sign_id": "vsl_thiep_th03_009",
        "sign_key": "em_ut",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Em út",
        "gloss_en": "Youngest sibling",
        "page_number": 76,
        "morphology": {"handshape": "PINKY_EXTENDED", "orientation": "PALM_INWARD", "location": "WAIST_HIGH", "movement": "STATIC", "non_manual_marker": "AFFECTIONATE"},
        "usage_example_vi": "Gia đình tôi có em út rất ngoan",
        "vsl_grammar_gloss": "GIA_ĐÌNH TÔI EM_ÚT NGOAN"
    },
    {
        "sign_id": "vsl_thiep_th03_010",
        "sign_key": "chu_bac",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Chú bác",
        "gloss_en": "Uncle",
        "page_number": 79,
        "morphology": {"handshape": "FIST", "orientation": "PALM_INWARD", "location": "SHOULDER_RIGHT", "movement": "TAP_2X", "non_manual_marker": "RESPECT"},
        "usage_example_vi": "Chú bác đến thăm nhà",
        "vsl_grammar_gloss": "CHÚ_BÁC NHÀ THĂM ĐẾN"
    },
    # THEME 4 (+5)
    {
        "sign_id": "vsl_thiep_th04_006",
        "sign_key": "lop_hoc",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Lớp học",
        "gloss_en": "Classroom",
        "page_number": 87,
        "morphology": {"handshape": "CUP_C_HAND", "orientation": "PALMS_FACING_DUAL", "location": "CHEST_FRONT", "movement": "OUTLINE_SQUARE_BOX", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Lớp học của chúng tôi rất sạch đẹp",
        "vsl_grammar_gloss": "LỚP_HỌC CHÚNG_TÔI ĐẸP SẠCH"
    },
    {
        "sign_id": "vsl_thiep_th04_007",
        "sign_key": "bai_tap",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Bài tập",
        "gloss_en": "Homework / Exercise",
        "page_number": 91,
        "morphology": {"handshape": "WRITING_PEN", "orientation": "PALM_DOWNWARD", "location": "CHEST_CENTER", "movement": "WRITING_MOTION", "non_manual_marker": "FOCUSED_BROWS"},
        "usage_example_vi": "Học sinh chăm chỉ làm bài tập",
        "vsl_grammar_gloss": "HỌC_SINH BÀI_TẬP LÀM CHĂM_CHỈ"
    },
    {
        "sign_id": "vsl_thiep_th04_008",
        "sign_key": "thi_cu",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Thi cử",
        "gloss_en": "Exam / Test",
        "page_number": 95,
        "morphology": {"handshape": "INDEX_POINT", "orientation": "PALM_DOWNWARD", "location": "CHEST_HIGH", "movement": "CHECKMARK_IN_AIR", "non_manual_marker": "SERIOUS_NEUTRAL"},
        "usage_example_vi": "Ngày mai cả lớp thi tốt nghiệp",
        "vsl_grammar_gloss": "NGÀY_MAI LỚP THI TỐT_NGHIỆP"
    },
    {
        "sign_id": "vsl_thiep_th04_009",
        "sign_key": "but_viet",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Bút viết",
        "gloss_en": "Pen / Pencil",
        "page_number": 98,
        "morphology": {"handshape": "WRITING_PEN", "orientation": "PALM_FORWARD", "location": "CHEST_RIGHT", "movement": "STATIC", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Cho tôi mượn bút viết",
        "vsl_grammar_gloss": "TÔI BÚT MƯỢN CHO"
    },
    {
        "sign_id": "vsl_thiep_th04_010",
        "sign_key": "thu_vien",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Thư viện",
        "gloss_en": "Library",
        "page_number": 101,
        "morphology": {"handshape": "PALMS_TOGETHER_OPEN", "orientation": "PALMS_UPWARD_DUAL", "location": "CHEST_HIGH", "movement": "OPEN_BOOK_THEN_HIGH_SHELF", "non_manual_marker": "QUIET_NEUTRAL"},
        "usage_example_vi": "Đến thư viện đọc sách",
        "vsl_grammar_gloss": "THƯ_VIỆN SÁCH ĐỌC ĐẾN"
    },
    # THEME 5 (+6)
    {
        "sign_id": "vsl_thiep_th05_005",
        "sign_key": "giao_vien",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Giáo viên",
        "gloss_en": "Teacher",
        "page_number": 111,
        "morphology": {"handshape": "OPEN_FLAT_5", "orientation": "PALMS_FORWARD_DUAL", "location": "CHEST_HIGH", "movement": "INSTRUCTING_FORWARD_SWEEP", "non_manual_marker": "AUTHORITATIVE_WARM"},
        "usage_example_vi": "Giáo viên đang giảng bài",
        "vsl_grammar_gloss": "GIÁO_VIÊN BÀI GIẢNG"
    },
    {
        "sign_id": "vsl_thiep_th05_006",
        "sign_key": "bo_doi",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Bộ đội",
        "gloss_en": "Soldier",
        "page_number": 114,
        "morphology": {"handshape": "SALUTE_FLAT", "orientation": "PALM_DOWNWARD", "location": "TEMPLE_RIGHT", "movement": "SALUTE_PULSE", "non_manual_marker": "PROUD_FIRM"},
        "usage_example_vi": "Chú tôi là bộ đội",
        "vsl_grammar_gloss": "CHÚ TÔI BỘ_ĐỘI"
    },
    {
        "sign_id": "vsl_thiep_th05_007",
        "sign_key": "ky_su",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Kỹ sư",
        "gloss_en": "Engineer",
        "page_number": 117,
        "morphology": {"handshape": "CALIPER_INDEX_THUMB", "orientation": "PALM_FORWARD", "location": "CHEST_FRONT", "movement": "MEASURING_CALIPER_2X", "non_manual_marker": "ANALYTICAL"},
        "usage_example_vi": "Kỹ sư thiết kế cầu đường",
        "vsl_grammar_gloss": "KỸ_SƯ CẦU THIẾT_KẾ"
    },
    {
        "sign_id": "vsl_thiep_th05_008",
        "sign_key": "nong_dan",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Nông dân",
        "gloss_en": "Farmer",
        "page_number": 119,
        "morphology": {"handshape": "CONICAL_HAT", "orientation": "PALMS_DOWNWARD_DUAL", "location": "HEAD_TOP", "movement": "HAT_OUTLINE_OVERHEAD", "non_manual_marker": "HARDWORKING_WARM"},
        "usage_example_vi": "Bác nông dân gặt lúa trên đồng",
        "vsl_grammar_gloss": "BÁC NÔNG_DÂN LÚA GẶT"
    },
    {
        "sign_id": "vsl_thiep_th05_009",
        "sign_key": "y_ta",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Y tá",
        "gloss_en": "Nurse",
        "page_number": 121,
        "morphology": {"handshape": "CROSS_FINGERS", "orientation": "PALM_INWARD", "location": "LEFT_UPPER_ARM", "movement": "TAP_CROSS_2X", "non_manual_marker": "CARING_COMPASSIONATE"},
        "usage_example_vi": "Cô y tá chăm sóc bệnh nhân",
        "vsl_grammar_gloss": "CÔ Y_TÁ BỆNH_NHÂN CHĂM_SÓC"
    },
    {
        "sign_id": "vsl_thiep_th05_010",
        "sign_key": "tai_xe",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Tài xế",
        "gloss_en": "Driver",
        "page_number": 123,
        "morphology": {"handshape": "FISTS_STEERING_WHEEL", "orientation": "PALMS_INWARD_DUAL", "location": "CHEST_FRONT", "movement": "STEERING_ROTATION_2X", "non_manual_marker": "ATTENTIVE"},
        "usage_example_vi": "Bác tài xế lái xe cẩn thận",
        "vsl_grammar_gloss": "BÁC TÀI_XẾ XE LÁI CẨN_THẬN"
    },
    # THEME 6 (+5)
    {
        "sign_id": "vsl_thiep_th06_006",
        "sign_key": "an_sang",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Ăn sáng",
        "gloss_en": "Breakfast",
        "page_number": 133,
        "morphology": {"handshape": "PINCH_O_OR_CHOPSTICKS", "orientation": "PALM_INWARD", "location": "MOUTH", "movement": "TAP_2X_AND_SUN_UP", "non_manual_marker": "CHEWING_SMILE"},
        "usage_example_vi": "Buổi sáng thức dậy ăn sáng",
        "vsl_grammar_gloss": "BUỔI_SÁNG DẬY ĂN_SÁNG"
    },
    {
        "sign_id": "vsl_thiep_th06_007",
        "sign_key": "uong_tra",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Uống trà",
        "gloss_en": "Drink tea",
        "page_number": 136,
        "morphology": {"handshape": "PINCH_TEACUP", "orientation": "PALM_INWARD", "location": "MOUTH", "movement": "LIFT_TO_MOUTH_2X", "non_manual_marker": "SAVORING"},
        "usage_example_vi": "Mời ông uống trà",
        "vsl_grammar_gloss": "ÔNG TRÀ UỐNG MỜI"
    },
    {
        "sign_id": "vsl_thiep_th06_008",
        "sign_key": "tam_rua",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Tắm rửa",
        "gloss_en": "Take a bath",
        "page_number": 139,
        "morphology": {"handshape": "OPEN_FLAT_5", "orientation": "PALMS_INWARD_DUAL", "location": "SHOULDERS_PULL", "movement": "RUB_CHEST_AND_ARMS", "non_manual_marker": "REFRESHING"},
        "usage_example_vi": "Trời nóng đi tắm rửa",
        "vsl_grammar_gloss": "TRỜI_NÓNG TẮM ĐI"
    },
    {
        "sign_id": "vsl_thiep_th06_009",
        "sign_key": "mac_quan_ao",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Mặc quần áo",
        "gloss_en": "Get dressed",
        "page_number": 142,
        "morphology": {"handshape": "LAPEL_PULL", "orientation": "PALMS_INWARD_DUAL", "location": "LAPEL_RIGHT", "movement": "PULL_DOWN_2X", "non_manual_marker": "NEUTRAL"},
        "usage_example_vi": "Mặc quần áo mới đi học",
        "vsl_grammar_gloss": "QUẦN_ÁO MỚI MẶC HỌC ĐI"
    },
    {
        "sign_id": "vsl_thiep_th06_010",
        "sign_key": "nau_an",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Nấu ăn",
        "gloss_en": "Cooking",
        "page_number": 145,
        "morphology": {"handshape": "STIR_POT", "orientation": "PALM_DOWNWARD", "location": "CHEST_LOW", "movement": "CIRCULAR_STIR_3X", "non_manual_marker": "DELICIOUS_ENGAGED"},
        "usage_example_vi": "Mẹ đang nấu ăn trong bếp",
        "vsl_grammar_gloss": "MẸ BẾP NẤU_ĂN"
    },
    # THEME 7 (+6)
    {
        "sign_id": "vsl_thiep_th07_005",
        "sign_key": "gio_bao",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Gió bão",
        "gloss_en": "Storm / Gale",
        "page_number": 153,
        "morphology": {"handshape": "SWEEP_STORM", "orientation": "PALMS_INWARD_DUAL", "location": "CHEST_FRONT", "movement": "STRONG_SWEEP_LEFT_RIGHT_2X", "non_manual_marker": "PUFF_CHEEKS_STORM"},
        "usage_example_vi": "Gió bão thổi rất mạnh",
        "vsl_grammar_gloss": "GIÓ_BÃO MẠNH THỔI RẤT"
    },
    {
        "sign_id": "vsl_thiep_th07_006",
        "sign_key": "sam_chop",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Sấm chớp",
        "gloss_en": "Thunder and Lightning",
        "page_number": 156,
        "morphology": {"handshape": "ZIGZAG_INDEX", "orientation": "PALM_FORWARD", "location": "OVERHEAD", "movement": "ZIGZAG_DOWNWARD_FAST", "non_manual_marker": "STARTLED_EYES"},
        "usage_example_vi": "Trời mưa có sấm chớp",
        "vsl_grammar_gloss": "TRỜI_MƯA SẤM_CHỚP CÓ"
    },
    {
        "sign_id": "vsl_thiep_th07_007",
        "sign_key": "mat_troi",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Mặt trời",
        "gloss_en": "Sun",
        "page_number": 158,
        "morphology": {"handshape": "PINCH_TO_OPEN_SUNBURST", "orientation": "PALM_FORWARD", "location": "HIGH_RIGHT", "movement": "OPEN_SUNBURST_EXPAND", "non_manual_marker": "SQUINTING_SUNNY"},
        "usage_example_vi": "Mặt trời mọc buổi sáng",
        "vsl_grammar_gloss": "BUỔI_SÁNG MẶT_TRỜI MỌC"
    },
    {
        "sign_id": "vsl_thiep_th07_008",
        "sign_key": "mat_trang",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Mặt trăng",
        "gloss_en": "Moon",
        "page_number": 160,
        "morphology": {"handshape": "CRESCENT_C", "orientation": "PALM_LEFTWARD", "location": "FOREHEAD", "movement": "CURVED_CRESCENT_HOLD", "non_manual_marker": "SERENE_PEACEFUL"},
        "usage_example_vi": "Mặt trăng tròn vào ban đêm",
        "vsl_grammar_gloss": "BAN_ĐÊM MẶT_TRĂNG TRÒN"
    },
    {
        "sign_id": "vsl_thiep_th07_009",
        "sign_key": "may_troi",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Mây trời",
        "gloss_en": "Clouds",
        "page_number": 162,
        "morphology": {"handshape": "WAVY_CLOUDS", "orientation": "PALMS_DOWNWARD_DUAL", "location": "OVERHEAD", "movement": "WAVY_DRIFT_FORWARD", "non_manual_marker": "GAZING_UPWARD"},
        "usage_example_vi": "Mây trắng bay lơ lửng trên trời",
        "vsl_grammar_gloss": "TRỜI MÂY_TRẮNG BAY"
    },
    {
        "sign_id": "vsl_thiep_th07_010",
        "sign_key": "cau_vong",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Cầu vồng",
        "gloss_en": "Rainbow",
        "page_number": 164,
        "morphology": {"handshape": "ARCH_OVERHEAD", "orientation": "PALM_FORWARD", "location": "HIGH_ARCH", "movement": "ARCH_SWEEP_LEFT_TO_RIGHT", "non_manual_marker": "AWE_WONDER"},
        "usage_example_vi": "Sau cơn mưa xuất hiện cầu vồng",
        "vsl_grammar_gloss": "MƯA XONG CẦU_VỒNG XUẤT_HIỆN"
    },
    # THEME 8 (+7)
    {
        "sign_id": "vsl_thiep_th08_004",
        "sign_key": "con_ca",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con cá",
        "gloss_en": "Fish",
        "page_number": 171,
        "morphology": {"handshape": "FLAT_FISH_SWIM", "orientation": "PALM_INWARD", "location": "CHEST_FRONT", "movement": "SWIM_FORWARD_SINUSOIDAL", "non_manual_marker": "FISH_MOUTH_PUCKER"},
        "usage_example_vi": "Con cá đang bơi dưới nước",
        "vsl_grammar_gloss": "NƯỚC DƯỚI CÁ BƠI"
    },
    {
        "sign_id": "vsl_thiep_th08_005",
        "sign_key": "con_ga",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con gà",
        "gloss_en": "Chicken",
        "page_number": 173,
        "morphology": {"handshape": "BEAK_TAP", "orientation": "PALM_DOWNWARD", "location": "CHIN", "movement": "BEAK_PECK_CHIN_2X", "non_manual_marker": "PECKING_SOUNDLESS"},
        "usage_example_vi": "Con gà gáy sáng sớm",
        "vsl_grammar_gloss": "SÁNG_SỚM GÀ GÁY"
    },
    {
        "sign_id": "vsl_thiep_th08_006",
        "sign_key": "con_bo",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con bò",
        "gloss_en": "Cow / Ox",
        "page_number": 175,
        "morphology": {"handshape": "HORNS_BULL", "orientation": "PALMS_FORWARD_DUAL", "location": "TEMPLES_OUT", "movement": "UPWARD_HORNS_THRUST", "non_manual_marker": "FIRM_MOO_FACIAL"},
        "usage_example_vi": "Con bò ăn cỏ trên đồi",
        "vsl_grammar_gloss": "ĐỒI TRÊN BÒ CỎ ĂN"
    },
    {
        "sign_id": "vsl_thiep_th08_007",
        "sign_key": "con_lon",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con lợn",
        "gloss_en": "Pig",
        "page_number": 177,
        "morphology": {"handshape": "FIST", "orientation": "PALM_INWARD", "location": "NOSE", "movement": "RUB_NOSE_CIRCULAR_2X", "non_manual_marker": "SNOUT_PUFF"},
        "usage_example_vi": "Con lợn béo tròn",
        "vsl_grammar_gloss": "CON_LỢN BÉO TRÒN"
    },
    {
        "sign_id": "vsl_thiep_th08_008",
        "sign_key": "con_ngua",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con ngựa",
        "gloss_en": "Horse",
        "page_number": 179,
        "morphology": {"handshape": "GALLOP_TWO", "orientation": "PALM_DOWNWARD", "location": "CHEST_FRONT", "movement": "GALLOP_FORWARD_2X", "non_manual_marker": "RHYTHMIC_MOTION"},
        "usage_example_vi": "Con ngựa phi rất nhanh",
        "vsl_grammar_gloss": "CON_NGỰA NHANH PHI RẤT"
    },
    {
        "sign_id": "vsl_thiep_th08_009",
        "sign_key": "cay_xanh",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Cây xanh",
        "gloss_en": "Green tree",
        "page_number": 180,
        "morphology": {"handshape": "TREE_BRANCHES", "orientation": "PALM_FORWARD", "location": "UPRIGHT_ARM", "movement": "SWAYING_BRANCHES_LIGHTLY", "non_manual_marker": "FRESH_SMILE"},
        "usage_example_vi": "Trồng nhiều cây xanh bảo vệ môi trường",
        "vsl_grammar_gloss": "CÂY_XANH TRỒNG MÔI_TRƯỜNG BẢO_VỆ"
    },
    {
        "sign_id": "vsl_thiep_th08_010",
        "sign_key": "bong_hoa",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Bông hoa",
        "gloss_en": "Flower",
        "page_number": 182,
        "morphology": {"handshape": "BLOOM_BUD_TO_OPEN", "orientation": "PALM_UPWARD", "location": "CHEST_HIGH", "movement": "BLOOM_EXPAND_UPWARD", "non_manual_marker": "DELIGHTED_SMILE"},
        "usage_example_vi": "Bông hoa nở rất đẹp",
        "vsl_grammar_gloss": "BÔNG_HOA NỞ ĐẸP RẤT"
    },
    # THEME 9 (+4)
    {
        "sign_id": "vsl_thiep_th09_007",
        "sign_key": "may_bay",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Máy bay",
        "gloss_en": "Airplane",
        "page_number": 193,
        "morphology": {"handshape": "ILY_SIGN", "orientation": "PALM_DOWNWARD", "location": "OVERHEAD", "movement": "SWEEP_FORWARD_HIGH", "non_manual_marker": "LOOKING_UPWARD"},
        "usage_example_vi": "Máy bay bay trên bầu trời",
        "vsl_grammar_gloss": "TRỜI TRÊN MÁY_BAY BAY"
    },
    {
        "sign_id": "vsl_thiep_th09_008",
        "sign_key": "tau_hoa",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Tàu hỏa",
        "gloss_en": "Train",
        "page_number": 195,
        "morphology": {"handshape": "FISTS_DUAL", "orientation": "PALMS_INWARD_DUAL", "location": "CHEST_LOW", "movement": "PISTON_WHEEL_ROLL_FORWARD", "non_manual_marker": "PUFFING_RHYTHM"},
        "usage_example_vi": "Tàu hỏa chạy trên đường ray",
        "vsl_grammar_gloss": "ĐƯỜNG_RAY TÀU_HỎA CHẠY"
    },
    {
        "sign_id": "vsl_thiep_th09_009",
        "sign_key": "tram_xe_buyt",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Trạm xe buýt",
        "gloss_en": "Bus stop",
        "page_number": 197,
        "morphology": {"handshape": "OPEN_FLAT_5", "orientation": "PALM_FORWARD", "location": "CHEST_RIGHT", "movement": "HOLD_STOP_SIGN", "non_manual_marker": "WAITING_LOOK"},
        "usage_example_vi": "Đứng đợi ở trạm xe buýt",
        "vsl_grammar_gloss": "TRẠM_XE_BUÝT ĐỢI ĐỨNG"
    },
    {
        "sign_id": "vsl_thiep_th09_010",
        "sign_key": "cho_mua_ban",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Chợ / Siêu thị",
        "gloss_en": "Market / Grocery store",
        "page_number": 198,
        "morphology": {"handshape": "EXCHANGE_HANDS", "orientation": "PALMS_UPWARD_DUAL", "location": "CHEST_FRONT", "movement": "PASS_HANDS_BACK_FORTH_2X", "non_manual_marker": "ACTIVE_LIVELY"},
        "usage_example_vi": "Đi chợ mua đồ ăn",
        "vsl_grammar_gloss": "CHỢ ĐỒ_ĂN MUA ĐI"
    }
]
