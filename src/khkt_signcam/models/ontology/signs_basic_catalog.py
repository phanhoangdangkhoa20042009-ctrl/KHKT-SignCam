"""
Chức năng duy nhất: Danh mục dữ liệu hình thái 5 thành tố cho nhóm ký hiệu cơ sở Chủ đề 1-5 (Chữ cái, Bản thân, Gia đình, Trường học, Nghề nghiệp).
Đầu vào: Không có (dữ liệu danh mục tĩnh).
Đầu ra: Danh sách SIGNS_THEMES_1_TO_5_BASE (29 ký hiệu) theo thứ tự chỉ mục chuẩn.
Phụ thuộc: Không có phụ thuộc nội bộ (chỉ typing chuẩn).
"""

from typing import Any, Dict, List

SIGNS_THEMES_1_TO_5_BASE: List[Dict[str, Any]] = [
    # THEME 1: BẢNG CHỮ CÁI & CHỮ SỐ
    {
        "sign_id": "vsl_thiep_th01_001",
        "sign_key": "letter_a",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Chữ A",
        "gloss_en": "Letter A",
        "page_number": 24,
        "morphology": {
            "handshape": "FIST",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Chữ cái A đầu tiên trong bảng chữ cái",
        "vsl_grammar_gloss": "CHỮ_CÁI A ĐẦU_TIÊN"
    },
    {
        "sign_id": "vsl_thiep_th01_002",
        "sign_key": "letter_b",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Chữ B",
        "gloss_en": "Letter B",
        "page_number": 25,
        "morphology": {
            "handshape": "OPEN_FLAT_4_THUMB_IN",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Chữ B trong bảng chữ cái",
        "vsl_grammar_gloss": "CHỮ_CÁI B"
    },
    {
        "sign_id": "vsl_thiep_th01_003",
        "sign_key": "letter_c",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Chữ C",
        "gloss_en": "Letter C",
        "page_number": 26,
        "morphology": {
            "handshape": "CUP_CURVED",
            "orientation": "PALM_LEFTWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Chữ C trong bảng chữ cái",
        "vsl_grammar_gloss": "CHỮ_CÁI C"
    },
    {
        "sign_id": "vsl_thiep_th01_004",
        "sign_key": "letter_d",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Chữ D",
        "gloss_en": "Letter D",
        "page_number": 27,
        "morphology": {
            "handshape": "INDEX_UP_RING_O",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Chữ D trong bảng chữ cái",
        "vsl_grammar_gloss": "CHỮ_CÁI D"
    },
    {
        "sign_id": "vsl_thiep_th01_005",
        "sign_key": "number_1",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Số 1",
        "gloss_en": "Number 1",
        "page_number": 35,
        "morphology": {
            "handshape": "INDEX_UP",
            "orientation": "PALM_INWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Tôi có một người bạn",
        "vsl_grammar_gloss": "TÔI BẠN MỘT CÓ"
    },
    {
        "sign_id": "vsl_thiep_th01_006",
        "sign_key": "number_2",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Số 2",
        "gloss_en": "Number 2",
        "page_number": 36,
        "morphology": {
            "handshape": "PEACE_TWO",
            "orientation": "PALM_INWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Hai người cùng đi",
        "vsl_grammar_gloss": "NGƯỜI HAI CÙNG ĐI"
    },
    {
        "sign_id": "vsl_thiep_th01_007",
        "sign_key": "number_5",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Số 5",
        "gloss_en": "Number 5",
        "page_number": 38,
        "morphology": {
            "handshape": "OPEN_FLAT_5",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_RIGHT",
            "movement": "STATIC",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Năm bông hoa",
        "vsl_grammar_gloss": "HOA NĂM"
    },
    {
        "sign_id": "vsl_thiep_th01_008",
        "sign_key": "number_10",
        "theme_id": "theme_1_alphabet_numbers",
        "theme_index": 1,
        "gloss_vi": "Số 10",
        "gloss_en": "Number 10",
        "page_number": 40,
        "morphology": {
            "handshape": "FIST_THUMB_WIGGLE",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_RIGHT",
            "movement": "SHAKE_WRIST",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Mười điểm kiểm tra",
        "vsl_grammar_gloss": "ĐIỂM_KIỂM_TRA MƯỜI"
    },

    # THEME 2: BẢN THÂN & NHẬN DIỆN
    {
        "sign_id": "vsl_thiep_th02_001",
        "sign_key": "toi",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Tôi",
        "gloss_en": "I / Me",
        "page_number": 45,
        "morphology": {
            "handshape": "INDEX_POINT",
            "orientation": "PALM_INWARD",
            "location": "CHEST_CENTER",
            "movement": "TAP_CHEST_ONCE",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Tôi là người khiếm thính",
        "vsl_grammar_gloss": "TÔI KHIẾM_THÍNH"
    },
    {
        "sign_id": "vsl_thiep_th02_002",
        "sign_key": "ban",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Bạn",
        "gloss_en": "You",
        "page_number": 46,
        "morphology": {
            "handshape": "INDEX_POINT",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_FORWARD",
            "movement": "POINT_FORWARD",
            "non_manual_marker": "EYE_CONTACT"
        },
        "usage_example_vi": "Bạn học tiếng ký hiệu không?",
        "vsl_grammar_gloss": "BẠN KÝ_HIỆU HỌC KHÔNG"
    },
    {
        "sign_id": "vsl_thiep_th02_003",
        "sign_key": "ten_gi",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Tên là gì",
        "gloss_en": "What is your name",
        "page_number": 48,
        "morphology": {
            "handshape": "PEACE_TWO",
            "orientation": "PALM_INWARD",
            "location": "CHEST_FORWARD",
            "movement": "FINGERS_CROSS_TAP",
            "non_manual_marker": "EYEBROW_FURROW_QUESTION"
        },
        "usage_example_vi": "Bạn tên là gì?",
        "vsl_grammar_gloss": "BẠN TÊN GÌ"
    },
    {
        "sign_id": "vsl_thiep_th02_004",
        "sign_key": "khoe_khong",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Khỏe không",
        "gloss_en": "How are you",
        "page_number": 50,
        "morphology": {
            "handshape": "FIST_DUAL",
            "orientation": "PALM_INWARD",
            "location": "SHOULDERS_PULL",
            "movement": "DOWNWARD_PULL",
            "non_manual_marker": "EYEBROW_RAISE_QUESTION"
        },
        "usage_example_vi": "Hôm nay bạn khỏe không?",
        "vsl_grammar_gloss": "HÔM_NAY BẠN KHỎE KHÔNG"
    },
    {
        "sign_id": "vsl_thiep_th02_005",
        "sign_key": "rat_vui",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Rất vui",
        "gloss_en": "Very happy",
        "page_number": 52,
        "morphology": {
            "handshape": "OPEN_FLAT_5",
            "orientation": "PALM_INWARD",
            "location": "CHEST_UPPER",
            "movement": "CIRCULAR_SWEEP",
            "non_manual_marker": "SMILE_WIDE"
        },
        "usage_example_vi": "Tôi rất vui được gặp bạn",
        "vsl_grammar_gloss": "TÔI GẶP BẠN RẤT_VUI"
    },
    {
        "sign_id": "vsl_thiep_th02_006",
        "sign_key": "met_moi",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Mệt mỏi",
        "gloss_en": "Tired",
        "page_number": 55,
        "morphology": {
            "handshape": "BENT_FLAT",
            "orientation": "PALM_INWARD",
            "location": "CHEST_COLLAPSE",
            "movement": "DOWNWARD_SLUMP",
            "non_manual_marker": "MOUTH_PUFF_EXHALE"
        },
        "usage_example_vi": "Hôm nay tôi thấy mệt mỏi",
        "vsl_grammar_gloss": "HÔM_NAY TÔI MỆT"
    },
    {
        "sign_id": "vsl_thiep_th02_007",
        "sign_key": "yeu_thuong",
        "theme_id": "theme_2_self_identity",
        "theme_index": 2,
        "gloss_vi": "Tôi yêu bạn",
        "gloss_en": "I love you (ILY)",
        "page_number": 58,
        "morphology": {
            "handshape": "ILY_SIGN",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_HIGH",
            "movement": "STATIC_OR_GENTLE_PULSE",
            "non_manual_marker": "SMILE_AFFECTION"
        },
        "usage_example_vi": "Tôi yêu thương gia đình",
        "vsl_grammar_gloss": "TÔI GIA_ĐÌNH YÊU"
    },

    # THEME 3: GIA ĐÌNH & HỌ HÀNG
    {
        "sign_id": "vsl_thiep_th03_001",
        "sign_key": "bo_oi",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Bố / Cha",
        "gloss_en": "Father",
        "page_number": 63,
        "morphology": {
            "handshape": "THUMB_EXTENDED_UP",
            "orientation": "PALM_LEFTWARD",
            "location": "CHIN_OR_UPPER_LIP",
            "movement": "TAP_2X",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Bố tôi là kỹ sư",
        "vsl_grammar_gloss": "BỐ TÔI KỸ_SƯ"
    },
    {
        "sign_id": "vsl_thiep_th03_002",
        "sign_key": "me_oi",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Mẹ",
        "gloss_en": "Mother",
        "page_number": 64,
        "morphology": {
            "handshape": "OPEN_FLAT_5",
            "orientation": "PALM_INWARD",
            "location": "CHEEK_RIGHT",
            "movement": "TAP_GENTLE_2X",
            "non_manual_marker": "GENTLE_SMILE"
        },
        "usage_example_vi": "Mẹ tôi đi chợ mua thức ăn",
        "vsl_grammar_gloss": "MẸ TÔI CHỢ ĐI THỨC_ĂN MUA"
    },
    {
        "sign_id": "vsl_thiep_th03_003",
        "sign_key": "ong_ba",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Ông bà",
        "gloss_en": "Grandparents",
        "page_number": 68,
        "morphology": {
            "handshape": "CURVED_C_OR_CHIN_STROKE",
            "orientation": "PALM_INWARD",
            "location": "CHIN_BEARD_STROKE",
            "movement": "DOWNWARD_STROKE",
            "non_manual_marker": "RESPECTFUL"
        },
        "usage_example_vi": "Ông bà đã già",
        "vsl_grammar_gloss": "ÔNG_BÀ GIÀ RỒI"
    },
    {
        "sign_id": "vsl_thiep_th03_004",
        "sign_key": "anh_chi_em",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Anh chị em",
        "gloss_en": "Siblings",
        "page_number": 72,
        "morphology": {
            "handshape": "INDEX_PARALLEL",
            "orientation": "PALM_INWARD",
            "location": "CHEST_CENTER",
            "movement": "PARALLEL_RUB",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Chúng tôi là anh chị em",
        "vsl_grammar_gloss": "CHÚNG_TÔI ANH_CHỊ_EM"
    },
    {
        "sign_id": "vsl_thiep_th03_005",
        "sign_key": "gia_dinh",
        "theme_id": "theme_3_family_relatives",
        "theme_index": 3,
        "gloss_vi": "Gia đình",
        "gloss_en": "Family",
        "page_number": 75,
        "morphology": {
            "handshape": "OPEN_ROOF_SHAPE",
            "orientation": "PALMS_DOWN_ANGLED",
            "location": "CHEST_HIGH",
            "movement": "ROOF_TO_ENCLOSURE",
            "non_manual_marker": "WARM_EXPRESSION"
        },
        "usage_example_vi": "Gia đình tôi rất hạnh phúc",
        "vsl_grammar_gloss": "GIA_ĐÌNH TÔI HẠNH_PHÚC RẤT"
    },

    # THEME 4: TRƯỜNG HỌC & HỌC TẬP
    {
        "sign_id": "vsl_thiep_th04_001",
        "sign_key": "truong_hoc",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Trường học",
        "gloss_en": "School",
        "page_number": 83,
        "morphology": {
            "handshape": "OPEN_FLAT_CLAP",
            "orientation": "PALM_MEETING",
            "location": "CHEST_FRONT",
            "movement": "CLAP_HORIZONTAL_2X",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Trường học của em rất đẹp",
        "vsl_grammar_gloss": "TRƯỜNG_HỌC EM ĐẸP RẤT"
    },
    {
        "sign_id": "vsl_thiep_th04_002",
        "sign_key": "thay_co",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Thầy cô giáo",
        "gloss_en": "Teacher",
        "page_number": 86,
        "morphology": {
            "handshape": "PINCH_AT_TEMPLES",
            "orientation": "PALMS_OUTWARD",
            "location": "TEMPLES_OUT",
            "movement": "MOVE_FORWARD_OPEN",
            "non_manual_marker": "RESPECTFUL"
        },
        "usage_example_vi": "Thầy cô dạy chúng em học",
        "vsl_grammar_gloss": "THẦY_CÔ DẠY CHÚNG_EM HỌC"
    },
    {
        "sign_id": "vsl_thiep_th04_003",
        "sign_key": "ban_be",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Bạn bè",
        "gloss_en": "Friends / Classmates",
        "page_number": 89,
        "morphology": {
            "handshape": "HOOK_INDEX_DUAL",
            "orientation": "PALMS_INTERLOCK",
            "location": "CHEST_FRONT",
            "movement": "INTERLOCK_AND_REVERSE",
            "non_manual_marker": "FRIENDLY_SMILE"
        },
        "usage_example_vi": "Bạn bè cùng giúp đỡ nhau",
        "vsl_grammar_gloss": "BẠN_BÈ CÙNG GIÚP_ĐỠ NHAU"
    },
    {
        "sign_id": "vsl_thiep_th04_004",
        "sign_key": "hoc_tap",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Học tập / Đi học",
        "gloss_en": "Study / Go to school",
        "page_number": 92,
        "morphology": {
            "handshape": "OPEN_PALM_BASE_FLAT",
            "orientation": "PALM_UP_RIGHT_TAPS",
            "location": "CHEST_FRONT",
            "movement": "GRASP_FROM_BOOK_TO_FOREHEAD",
            "non_manual_marker": "FOCUSED"
        },
        "usage_example_vi": "Mỗi ngày em chăm chỉ học tập",
        "vsl_grammar_gloss": "MỖI_NGÀY EM HỌC_TẬP CHĂM_CHỈ"
    },
    {
        "sign_id": "vsl_thiep_th04_005",
        "sign_key": "sach_vo",
        "theme_id": "theme_4_school_education",
        "theme_index": 4,
        "gloss_vi": "Sách vở",
        "gloss_en": "Book / Notebook",
        "page_number": 95,
        "morphology": {
            "handshape": "PALMS_TOGETHER_OPEN",
            "orientation": "PALMS_FACING_THEN_OPEN_UP",
            "location": "CHEST_FRONT",
            "movement": "OPEN_BOOK_MOTION",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Mở sách vở trang số mười",
        "vsl_grammar_gloss": "SÁCH MỞ TRANG MƯỜI"
    },

    # THEME 5: NGHỀ NGHIỆP & XÃ HỘI
    {
        "sign_id": "vsl_thiep_th05_001",
        "sign_key": "bac_si",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Bác sĩ",
        "gloss_en": "Doctor",
        "page_number": 105,
        "morphology": {
            "handshape": "PEACE_TWO_FINGERS",
            "orientation": "PALM_INWARD",
            "location": "WRIST_PULSE",
            "movement": "TAP_WRIST_PULSE_2X",
            "non_manual_marker": "SERIOUS"
        },
        "usage_example_vi": "Bác sĩ chữa bệnh cho mọi người",
        "vsl_grammar_gloss": "BÁC_SĨ MỌI_NGƯỜI BỆNH CHỮA"
    },
    {
        "sign_id": "vsl_thiep_th05_002",
        "sign_key": "kham_benh",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Khám bệnh",
        "gloss_en": "Medical examination",
        "page_number": 108,
        "morphology": {
            "handshape": "FLAT_HAND_STETHOSCOPE",
            "orientation": "PALM_INWARD",
            "location": "CHEST_LEFT_RIGHT",
            "movement": "TAP_CHEST_POINTS",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Tôi đi khám bệnh",
        "vsl_grammar_gloss": "TÔI BỆNH KHÁM ĐI"
    },
    {
        "sign_id": "vsl_thiep_th05_003",
        "sign_key": "cong_nhan",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Công nhân",
        "gloss_en": "Worker",
        "page_number": 112,
        "morphology": {
            "handshape": "FIST_HAMMER",
            "orientation": "PALMS_PERPENDICULAR",
            "location": "CHEST_FRONT",
            "movement": "HAMMERING_MOTION",
            "non_manual_marker": "DETERMINED"
        },
        "usage_example_vi": "Công nhân làm việc trong nhà máy",
        "vsl_grammar_gloss": "CÔNG_NHÂN NHÀ_MÁY LÀM_VIỆC"
    },
    {
        "sign_id": "vsl_thiep_th05_004",
        "sign_key": "cong_an",
        "theme_id": "theme_5_occupations_society",
        "theme_index": 5,
        "gloss_vi": "Công an",
        "gloss_en": "Police officer",
        "page_number": 116,
        "morphology": {
            "handshape": "CUP_HAND_AT_FOREHEAD",
            "orientation": "PALM_LEFTWARD",
            "location": "FOREHEAD_HAT_CREST",
            "movement": "TAP_FOREHEAD_BRIM",
            "non_manual_marker": "FIRM"
        },
        "usage_example_vi": "Chú công an hướng dẫn giao thông",
        "vsl_grammar_gloss": "CÔNG_AN GIAO_THÔNG HƯỚNG_DẪN"
    }
]
