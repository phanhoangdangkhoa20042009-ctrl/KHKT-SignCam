"""
Trình tạo Ontology Tri thức 10 Chủ đề Giáo trình Ngôn ngữ ký hiệu thực hành
Tác giả: PGS.TS Trần Thị Thiệp (Chủ biên), NXB Đại học Sư Phạm Hà Nội.
Xuất ra: data/processed/vsl_textbook_ontology.json
"""

import json
import logging
from pathlib import Path
from typing import Dict, Any, List
from ..config import PROCESSED_DATA_DIR

logger = logging.getLogger(__name__)

ONTOLOGY_OUTPUT_PATH = PROCESSED_DATA_DIR / "vsl_textbook_ontology.json"

TEXTBOOK_THEMES_METADATA = [
    {
        "id": "theme_1_alphabet_numbers",
        "index": 1,
        "name_vi": "Bảng Chữ Cái & Chữ Số",
        "name_en": "Alphabet & Numbers",
        "page_start": 23,
        "page_end": 42,
        "difficulty": 1,
        "description": "Bảng chữ cái ngón tay tiếng Việt (29 chữ cái) và hệ thống chữ số (0 - 100)."
    },
    {
        "id": "theme_2_self_identity",
        "index": 2,
        "name_vi": "Bản Thân & Nhận Diện",
        "name_en": "Self & Personal Identity",
        "page_start": 43,
        "page_end": 60,
        "difficulty": 1,
        "description": "Đại từ xưng hô, nhận diện cá nhân, cảm xúc, sức khỏe và trạng thái thính lực."
    },
    {
        "id": "theme_3_family_relatives",
        "index": 3,
        "name_vi": "Gia Đình & Họ Hàng",
        "name_en": "Family & Relatives",
        "page_start": 61,
        "page_end": 80,
        "difficulty": 2,
        "description": "Các mối quan hệ gia tộc, xưng hô thế hệ: ông bà, bố mẹ, anh chị em, con cháu."
    },
    {
        "id": "theme_4_school_education",
        "index": 4,
        "name_vi": "Trường Học & Học Tập",
        "name_en": "School & Education",
        "page_start": 81,
        "page_end": 102,
        "difficulty": 2,
        "description": "Môi trường học đường, thầy cô giáo, bạn bè, đồ dùng học tập, phòng học và thi cử."
    },
    {
        "id": "theme_5_occupations_society",
        "index": 5,
        "name_vi": "Nghề Nghiệp & Xã Hội",
        "name_en": "Occupations & Society",
        "page_start": 103,
        "page_end": 124,
        "difficulty": 3,
        "description": "Các ngành nghề xã hội: bác sĩ, giáo viên, công nhân, công an, bộ đội, kỹ sư."
    },
    {
        "id": "theme_6_food_daily_living",
        "index": 6,
        "name_vi": "Ẩm Thực & Sinh Hoạt",
        "name_en": "Food & Daily Living",
        "page_start": 125,
        "page_end": 146,
        "difficulty": 2,
        "description": "Đồ ăn thức uống, nhu cầu sinh hoạt hàng ngày: đói, khát, vệ sinh, nghỉ ngơi, uống thuốc."
    },
    {
        "id": "theme_7_nature_weather",
        "index": 7,
        "name_vi": "Tự Nhiên & Thời Tiết",
        "name_en": "Nature & Weather",
        "page_start": 147,
        "page_end": 164,
        "difficulty": 3,
        "description": "Hiện tượng tự nhiên, thời tiết: mưa, nắng, gió bão, sấm chớp, nhiệt độ nóng lạnh."
    },
    {
        "id": "theme_8_animals_plants",
        "index": 8,
        "name_vi": "Động Vật & Thực Vật",
        "name_en": "Animals & Plants",
        "page_start": 165,
        "page_end": 182,
        "difficulty": 3,
        "description": "Các loài động vật nuôi, thú hoang dã, chim muông, hoa lá cây cối và bảo vệ thiên nhiên."
    },
    {
        "id": "theme_9_transport_places",
        "index": 9,
        "name_vi": "Giao Thông & Địa Điểm",
        "name_en": "Transport & Locations",
        "page_start": 183,
        "page_end": 198,
        "difficulty": 4,
        "description": "Phương tiện giao thông: xe máy, ô tô, xe đạp, bệnh viện, trạm xe buýt, câu hỏi ở đâu, bao nhiêu tiền."
    },
    {
        "id": "theme_10_homeland_social",
        "index": 10,
        "name_vi": "Quê Hương & Xã Giao",
        "name_en": "Homeland & Social Ethics",
        "page_start": 199,
        "page_end": 210,
        "difficulty": 2,
        "description": "Lời chào hỏi, cảm ơn, xin lỗi, cứu giúp khẩn cấp (SOS), hòa bình, đoàn kết và ứng xử xã hội."
    }
]

# Danh mục ký hiệu chi tiết trích xuất có đối chiếu hình thái 5 thành tố (Morphology)
TEXTBOOK_SIGNS_DATA = [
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
    },

    # THEME 6: ẨM THỰC & SINH HOẠT
    {
        "sign_id": "vsl_thiep_th06_001",
        "sign_key": "can_nuoc",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Uống nước",
        "gloss_en": "Drink water",
        "page_number": 128,
        "morphology": {
            "handshape": "CUP_C_HAND",
            "orientation": "PALM_INWARD",
            "location": "MOUTH",
            "movement": "TILT_TOWARD_MOUTH",
            "non_manual_marker": "SLIGHT_MOUTH_OPEN"
        },
        "usage_example_vi": "Tôi khát, tôi muốn uống nước",
        "vsl_grammar_gloss": "TÔI KHÁT NƯỚC UỐNG MUỐN"
    },
    {
        "sign_id": "vsl_thiep_th06_002",
        "sign_key": "doi_bung",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Ăn cơm / Đói bụng",
        "gloss_en": "Eat rice / Hungry",
        "page_number": 130,
        "morphology": {
            "handshape": "PINCH_O_OR_CHOPSTICKS",
            "orientation": "PALM_INWARD",
            "location": "MOUTH",
            "movement": "REPEATED_FEEDING_MOTION",
            "non_manual_marker": "MOUTH_LIP_MOVEMENT"
        },
        "usage_example_vi": "Em đói bụng, muốn ăn cơm",
        "vsl_grammar_gloss": "EM ĐÓI CƠM ĂN MUỐN"
    },
    {
        "sign_id": "vsl_thiep_th06_003",
        "sign_key": "ve_sinh",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Đi vệ sinh",
        "gloss_en": "Restroom / Toilet",
        "page_number": 135,
        "morphology": {
            "handshape": "FIST_THUMB_BETWEEN_INDEX",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_FRONT",
            "movement": "SHAKE_SIDE_TO_SIDE",
            "non_manual_marker": "URGENT_OR_NEUTRAL"
        },
        "usage_example_vi": "Cho tôi hỏi nhà vệ sinh ở đâu?",
        "vsl_grammar_gloss": "NHÀ_VỆ_SINH Ở_ĐÂU"
    },
    {
        "sign_id": "vsl_thiep_th06_004",
        "sign_key": "nghi_ngoi",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Nghỉ ngơi / Đi ngủ",
        "gloss_en": "Rest / Sleep",
        "page_number": 139,
        "morphology": {
            "handshape": "OPEN_FLAT_PILLOW",
            "orientation": "PALM_ON_CHEEK",
            "location": "CHEEK_RIGHT",
            "movement": "HEAD_TILT_ON_PALM",
            "non_manual_marker": "EYES_CLOSED_SOFT"
        },
        "usage_example_vi": "Tối rồi, tôi muốn đi ngủ",
        "vsl_grammar_gloss": "TỐI RỒI TÔI NGỦ ĐI"
    },
    {
        "sign_id": "vsl_thiep_th06_005",
        "sign_key": "uong_thuoc",
        "theme_id": "theme_6_food_daily_living",
        "theme_index": 6,
        "gloss_vi": "Uống thuốc",
        "gloss_en": "Take medicine",
        "page_number": 142,
        "morphology": {
            "handshape": "PINCH_PILL",
            "orientation": "PALM_INWARD",
            "location": "MOUTH",
            "movement": "POP_IN_MOUTH_AND_DRINK",
            "non_manual_marker": "SWALLOW_MOTION"
        },
        "usage_example_vi": "Bác sĩ dặn uống thuốc đúng giờ",
        "vsl_grammar_gloss": "BÁC_SĨ DẶN THUỐC UỐNG ĐÚNG_GIỜ"
    },

    # THEME 7: TỰ NHIÊN & THỜI TIẾT
    {
        "sign_id": "vsl_thiep_th07_001",
        "sign_key": "troi_mua",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Trời mưa",
        "gloss_en": "Raining",
        "page_number": 150,
        "morphology": {
            "handshape": "OPEN_5_CLAW_DOWN",
            "orientation": "PALMS_DOWNWARD",
            "location": "CHEST_HIGH",
            "movement": "FLUTTER_FINGERS_DOWNWARD_2X",
            "non_manual_marker": "LOOK_UP_THEN_DOWN"
        },
        "usage_example_vi": "Hôm nay trời mưa to",
        "vsl_grammar_gloss": "HÔM_NAY TRỜI MƯA TO"
    },
    {
        "sign_id": "vsl_thiep_th07_002",
        "sign_key": "troi_nang",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Trời nắng",
        "gloss_en": "Sunny",
        "page_number": 153,
        "morphology": {
            "handshape": "PINCH_TO_OPEN_SUNBURST",
            "orientation": "PALM_FORWARD",
            "location": "HIGH_RIGHT",
            "movement": "EXPAND_FROM_PINCH_TO_5",
            "non_manual_marker": "SQUINT_SLIGHTLY"
        },
        "usage_example_vi": "Mùa hè trời nắng chang chang",
        "vsl_grammar_gloss": "MÙA_HÈ TRỜI NẮNG TO"
    },
    {
        "sign_id": "vsl_thiep_th07_003",
        "sign_key": "troi_nong",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Trời nóng",
        "gloss_en": "Hot weather",
        "page_number": 156,
        "morphology": {
            "handshape": "OPEN_FLAT_FAN",
            "orientation": "PALM_INWARD",
            "location": "FACE_FRONT",
            "movement": "FAN_FACE_RAPIDLY",
            "non_manual_marker": "PUFF_BREATH"
        },
        "usage_example_vi": "Thời tiết hôm nay nóng quá",
        "vsl_grammar_gloss": "HÔM_NAY THỜI_TIẾT NÓNG QUÁ"
    },
    {
        "sign_id": "vsl_thiep_th07_004",
        "sign_key": "troi_lanh",
        "theme_id": "theme_7_nature_weather",
        "theme_index": 7,
        "gloss_vi": "Trời lạnh",
        "gloss_en": "Cold weather",
        "page_number": 160,
        "morphology": {
            "handshape": "FISTS_DUAL",
            "orientation": "PALMS_INWARD",
            "location": "CHEST_UPPER",
            "movement": "SHIVER_RAPID_HORIZONTAL",
            "non_manual_marker": "TEETH_CHATTER_SHIVER"
        },
        "usage_example_vi": "Mùa đông trời rất lạnh",
        "vsl_grammar_gloss": "MÙA_ĐÔNG TRỜI LẠNH RẤT"
    },

    # THEME 8: ĐỘNG VẬT & THỰC VẬT
    {
        "sign_id": "vsl_thiep_th08_001",
        "sign_key": "con_cho",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con chó",
        "gloss_en": "Dog",
        "page_number": 168,
        "morphology": {
            "handshape": "BENT_FLAT_EARS",
            "orientation": "PALMS_FORWARD",
            "location": "EARS_HEAD",
            "movement": "FLAP_EARS_FORWARD_2X",
            "non_manual_marker": "PANT_FRIENDLY"
        },
        "usage_example_vi": "Nhà em nuôi một con chó con",
        "vsl_grammar_gloss": "NHÀ EM CHÓ MỘT NUÔI"
    },
    {
        "sign_id": "vsl_thiep_th08_002",
        "sign_key": "con_meo",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con mèo",
        "gloss_en": "Cat",
        "page_number": 172,
        "morphology": {
            "handshape": "PINCH_THREE_WHISKERS",
            "orientation": "PALMS_OUTWARD",
            "location": "CHEEKS_BOTH_SIDES",
            "movement": "PULL_WHISKERS_OUTWARD",
            "non_manual_marker": "MEOW_LIP_SHAPE"
        },
        "usage_example_vi": "Con mèo đang bắt chuột",
        "vsl_grammar_gloss": "MÈO CHUỘT BẮT"
    },
    {
        "sign_id": "vsl_thiep_th08_003",
        "sign_key": "con_chim",
        "theme_id": "theme_8_animals_plants",
        "theme_index": 8,
        "gloss_vi": "Con chim",
        "gloss_en": "Bird",
        "page_number": 176,
        "morphology": {
            "handshape": "INDEX_THUMB_BEAK",
            "orientation": "PALM_FORWARD",
            "location": "MOUTH_FRONT",
            "movement": "BEAK_CHIRP_OPEN_CLOSE_2X",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Con chim hót trên cành cây",
        "vsl_grammar_gloss": "CHIM CÂY CÀNH TRÊN HÓT"
    },

    # THEME 9: GIAO THÔNG & ĐỊA ĐIỂM
    {
        "sign_id": "vsl_thiep_th09_001",
        "sign_key": "xe_may",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Xe máy",
        "gloss_en": "Motorbike",
        "page_number": 185,
        "morphology": {
            "handshape": "FISTS_HANDLEBAR",
            "orientation": "PALMS_DOWNWARD",
            "location": "CHEST_FRONT",
            "movement": "REV_THROTTLE_WRIST_TWIST_2X",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Bố đi làm bằng xe máy",
        "vsl_grammar_gloss": "BỐ LÀM ĐI XE_MÁY BẰNG"
    },
    {
        "sign_id": "vsl_thiep_th09_002",
        "sign_key": "xe_dap",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Xe đạp",
        "gloss_en": "Bicycle",
        "page_number": 187,
        "morphology": {
            "handshape": "FISTS_PEDAL",
            "orientation": "PALMS_INWARD",
            "location": "CHEST_FRONT",
            "movement": "CIRCULAR_PEDALING_DUAL",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Em đạp xe đạp đến trường",
        "vsl_grammar_gloss": "EM TRƯỜNG ĐI XE_ĐẠP ĐẠP"
    },
    {
        "sign_id": "vsl_thiep_th09_003",
        "sign_key": "o_to",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Ô tô",
        "gloss_en": "Car",
        "page_number": 189,
        "morphology": {
            "handshape": "FISTS_STEERING_WHEEL",
            "orientation": "PALMS_FACING",
            "location": "CHEST_FRONT",
            "movement": "STEER_WHEEL_LEFT_RIGHT",
            "non_manual_marker": "NEUTRAL"
        },
        "usage_example_vi": "Gia đình đi du lịch bằng ô tô",
        "vsl_grammar_gloss": "GIA_ĐÌNH DU_LỊCH Ô_TÔ BẰNG"
    },
    {
        "sign_id": "vsl_thiep_th09_004",
        "sign_key": "di_benh_vien",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Đi bệnh viện",
        "gloss_en": "Go to hospital",
        "page_number": 192,
        "morphology": {
            "handshape": "INDEX_CROSS_ON_ARM",
            "orientation": "PALM_INWARD",
            "location": "LEFT_UPPER_ARM",
            "movement": "DRAW_RED_CROSS",
            "non_manual_marker": "CONCERNED"
        },
        "usage_example_vi": "Bà tôi cần đi bệnh viện",
        "vsl_grammar_gloss": "BÀ TÔI BỆNH_VIỆN ĐI CẦN"
    },
    {
        "sign_id": "vsl_thiep_th09_005",
        "sign_key": "o_dau",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Ở đâu",
        "gloss_en": "Where",
        "page_number": 195,
        "morphology": {
            "handshape": "OPEN_PALMS_UP_DUAL",
            "orientation": "PALMS_UPWARD",
            "location": "WAIST_HIGH",
            "movement": "SHRUG_PALMS_SIDE_TO_SIDE",
            "non_manual_marker": "EYEBROW_FURROW_QUESTION"
        },
        "usage_example_vi": "Hiệu thuốc ở đâu?",
        "vsl_grammar_gloss": "HIỆU_THUỐC Ở_ĐÂU"
    },
    {
        "sign_id": "vsl_thiep_th09_006",
        "sign_key": "bao_nhieu_tien",
        "theme_id": "theme_9_transport_places",
        "theme_index": 9,
        "gloss_vi": "Bao nhiêu tiền",
        "gloss_en": "How much money",
        "page_number": 197,
        "morphology": {
            "handshape": "RUB_THUMB_AND_FINGERTIPS",
            "orientation": "PALM_UPWARD",
            "location": "CHEST_FRONT",
            "movement": "RUB_FINGERTIPS_CIRCULAR",
            "non_manual_marker": "EYEBROW_FURROW_QUESTION"
        },
        "usage_example_vi": "Cái áo này bao nhiêu tiền?",
        "vsl_grammar_gloss": "ÁO NÀY TIỀN BAO_NHIÊU"
    },

    # THEME 10: QUÊ HƯƠNG & XÃ GIAO
    {
        "sign_id": "vsl_thiep_th10_001",
        "sign_key": "chao_ban",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Xin chào",
        "gloss_en": "Hello",
        "page_number": 201,
        "morphology": {
            "handshape": "OPEN_FLAT_5",
            "orientation": "PALM_FORWARD",
            "location": "TEMPLE_RIGHT",
            "movement": "WAVE_SIDE_TO_SIDE_2X",
            "non_manual_marker": "WARM_SMILE"
        },
        "usage_example_vi": "Xin chào tất cả các bạn",
        "vsl_grammar_gloss": "XIN_CHÀO CÁC_BẠN TẤT_CẢ"
    },
    {
        "sign_id": "vsl_thiep_th10_002",
        "sign_key": "cam_on",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Cảm ơn",
        "gloss_en": "Thank you",
        "page_number": 202,
        "morphology": {
            "handshape": "OPEN_FLAT_4_THUMB_IN",
            "orientation": "PALM_INWARD",
            "location": "CHIN",
            "movement": "MOVE_CHIN_FORWARD_DOWN",
            "non_manual_marker": "NOD_AND_SMILE"
        },
        "usage_example_vi": "Cảm ơn bạn đã giúp đỡ tôi",
        "vsl_grammar_gloss": "BẠN GIÚP_ĐỠ TÔI CẢM_ƠN"
    },
    {
        "sign_id": "vsl_thiep_th10_003",
        "sign_key": "xin_loi",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Xin lỗi",
        "gloss_en": "Sorry",
        "page_number": 203,
        "morphology": {
            "handshape": "FIST_RUB_CHEST",
            "orientation": "PALM_INWARD",
            "location": "CHEST_CENTER",
            "movement": "CIRCULAR_RUB_HEART",
            "non_manual_marker": "APOLOGETIC_EYES"
        },
        "usage_example_vi": "Tôi xin lỗi vì đến muộn",
        "vsl_grammar_gloss": "TÔI ĐẾN MUỘN XIN_LỖI"
    },
    {
        "sign_id": "vsl_thiep_th10_004",
        "sign_key": "tam_biet",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Tạm biệt",
        "gloss_en": "Goodbye",
        "page_number": 204,
        "morphology": {
            "handshape": "OPEN_FLAT_FLAP",
            "orientation": "PALM_FORWARD",
            "location": "SHOULDER_RIGHT",
            "movement": "FINGERS_BEND_OPEN_FLAP",
            "non_manual_marker": "SMILING_FAREWELL"
        },
        "usage_example_vi": "Tạm biệt, hẹn ngày mai gặp lại",
        "vsl_grammar_gloss": "TẠM_BIỆT NGÀY_MAI GẶP LẠI"
    },
    {
        "sign_id": "vsl_thiep_th10_005",
        "sign_key": "hen_gap_lai",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Hẹn gặp lại",
        "gloss_en": "See you again",
        "page_number": 205,
        "morphology": {
            "handshape": "PEACE_TWO_FROM_EYES",
            "orientation": "PALM_INWARD",
            "location": "EYES_FORWARD",
            "movement": "FROM_EYES_SWEEP_FORWARD",
            "non_manual_marker": "SMILING"
        },
        "usage_example_vi": "Hẹn gặp lại bạn tuần sau",
        "vsl_grammar_gloss": "TUẦN SAU BẠN GẶP LẠI HẸN"
    },
    {
        "sign_id": "vsl_thiep_th10_006",
        "sign_key": "giup_do",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Giúp đỡ",
        "gloss_en": "Help",
        "page_number": 206,
        "morphology": {
            "handshape": "FIST_ON_FLAT_PALM",
            "orientation": "LEFT_PALM_UP_RIGHT_FIST_ON_IT",
            "location": "CHEST_FRONT",
            "movement": "LIFT_BOTH_HANDS_UPWARD",
            "non_manual_marker": "WILLING_SMILE"
        },
        "usage_example_vi": "Bạn có thể giúp đỡ tôi không?",
        "vsl_grammar_gloss": "BẠN TÔI GIÚP_ĐỠ CÓ_THỂ KHÔNG"
    },
    {
        "sign_id": "vsl_thiep_th10_007",
        "sign_key": "cuu_toi",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Cứu tôi với / SOS",
        "gloss_en": "Emergency Save Me / SOS",
        "page_number": 207,
        "morphology": {
            "handshape": "OPEN_BOTH_HANDS_HIGH",
            "orientation": "PALMS_FORWARD",
            "location": "OVERHEAD",
            "movement": "RAPID_CROSS_WAVE_OVERHEAD",
            "non_manual_marker": "WIDE_EYES_URGENT_DISTRESS"
        },
        "usage_example_vi": "Cứu tôi với, có người bị ngất!",
        "vsl_grammar_gloss": "CỨU TÔI NGƯỜI NGẤT CÓ"
    },
    {
        "sign_id": "vsl_thiep_th10_008",
        "sign_key": "dong_y",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Đồng ý",
        "gloss_en": "Agree / Thumbs up",
        "page_number": 208,
        "morphology": {
            "handshape": "THUMB_UP",
            "orientation": "PALM_LEFTWARD",
            "location": "CHEST_FRONT",
            "movement": "NOD_FIST_THUMB_UP",
            "non_manual_marker": "AFFIRMATIVE_NOD"
        },
        "usage_example_vi": "Tôi hoàn toàn đồng ý",
        "vsl_grammar_gloss": "TÔI ĐỒNG_Ý HOÀN_TOÀN"
    },
    {
        "sign_id": "vsl_thiep_th10_009",
        "sign_key": "khong_dong_y",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Không đồng ý",
        "gloss_en": "Disagree",
        "page_number": 209,
        "morphology": {
            "handshape": "INDEX_OR_FLAT_SHAKE",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_FRONT",
            "movement": "SHAKE_SIDE_TO_SIDE_HORIZONTAL",
            "non_manual_marker": "HEAD_SHAKE_NO"
        },
        "usage_example_vi": "Tôi không đồng ý với ý kiến này",
        "vsl_grammar_gloss": "Ý_KIẾN NÀY TÔI ĐỒNG_Ý KHÔNG"
    },
    {
        "sign_id": "vsl_thiep_th10_010",
        "sign_key": "tuyet_voi",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Tuyệt vời / OK",
        "gloss_en": "Excellent / OK",
        "page_number": 210,
        "morphology": {
            "handshape": "OK_CIRCLE",
            "orientation": "PALM_FORWARD",
            "location": "CHEST_HIGH",
            "movement": "HELD_FIRM_OR_LIGHT_PULSE",
            "non_manual_marker": "PROUD_SMILE"
        },
        "usage_example_vi": "Kết quả học tập rất tuyệt vời",
        "vsl_grammar_gloss": "KẾT_QUẢ HỌC_TẬP TUYỆT_VỜI RẤT"
    },
    {
        "sign_id": "vsl_thiep_th10_011",
        "sign_key": "co_len",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Cố lên",
        "gloss_en": "Fighting / Cheer up",
        "page_number": 210,
        "morphology": {
            "handshape": "FIST_PUMP",
            "orientation": "PALM_INWARD",
            "location": "CHEST_FRONT",
            "movement": "PUMP_DOWNWARD_FIRM_2X",
            "non_manual_marker": "DETERMINED_SMILE"
        },
        "usage_example_vi": "Mọi người cùng cố lên",
        "vsl_grammar_gloss": "MỌI_NGƯỜI CÙNG CỐ_LÊN"
    },
    {
        "sign_id": "vsl_thiep_th10_012",
        "sign_key": "binh_tinh",
        "theme_id": "theme_10_homeland_social",
        "theme_index": 10,
        "gloss_vi": "Bình tĩnh",
        "gloss_en": "Calm down",
        "page_number": 210,
        "morphology": {
            "handshape": "PALMS_DOWN_PRESS",
            "orientation": "PALMS_DOWNWARD_DUAL",
            "location": "CHEST_TO_WAIST",
            "movement": "SLOW_GENTLE_PRESS_DOWN",
            "non_manual_marker": "SOOTHING_REASSURING"
        },
        "usage_example_vi": "Hãy bình tĩnh, đừng lo lắng",
        "vsl_grammar_gloss": "BÌNH_TĨNH LO_LẮNG ĐỪNG"
    },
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


def build_textbook_ontology() -> Dict[str, Any]:
    """Tạo dictionary chuẩn cấu trúc Ontology từ giáo trình Trần Thị Thiệp."""
    return {
        "metadata": {
            "title": "VSL Master Curriculum Ontology (Giáo trình Ngôn ngữ Ký hiệu Thực hành)",
            "editor_in_chief": "PGS.TS Trần Thị Thiệp",
            "publisher": "NXB Đại học Sư Phạm Hà Nội",
            "version": "2.0.0",
            "total_themes": len(TEXTBOOK_THEMES_METADATA),
            "total_signs": len(TEXTBOOK_SIGNS_DATA),
            "standard_grammar": "SOV (Subject-Object-Verb), Time-first, Negation-final, Question-final"
        },
        "themes": TEXTBOOK_THEMES_METADATA,
        "signs": TEXTBOOK_SIGNS_DATA
    }


def save_textbook_ontology(output_path: Path = None) -> Path:
    """Lưu Ontology ra file JSON chuẩn."""
    if output_path is None:
        output_path = ONTOLOGY_OUTPUT_PATH

    output_path.parent.mkdir(parents=True, exist_ok=True)
    ontology = build_textbook_ontology()

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(ontology, f, ensure_ascii=False, indent=2)

    logger.info("Đã lưu VSL Textbook Ontology (%d signs, %d themes) tại: %s",
                len(ontology["signs"]), len(ontology["themes"]), output_path)
    return output_path


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    out = save_textbook_ontology()
    print(f"Ontology saved successfully to: {out}")
