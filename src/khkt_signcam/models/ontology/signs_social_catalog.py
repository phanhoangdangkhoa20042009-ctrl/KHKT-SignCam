"""
Chức năng duy nhất: Danh mục dữ liệu hình thái 5 thành tố cho nhóm ký hiệu cơ sở Chủ đề 6-10 (Ẩm thực, Thời tiết, Động thực vật, Giao thông, Xã giao và SOS).
Đầu vào: Không có (dữ liệu danh mục tĩnh).
Đầu ra: Danh sách SIGNS_THEMES_6_TO_10_BASE (30 ký hiệu) theo thứ tự chỉ mục chuẩn.
Phụ thuộc: Không có phụ thuộc nội bộ (chỉ typing chuẩn).
"""

from typing import Any, Dict, List

SIGNS_THEMES_6_TO_10_BASE: List[Dict[str, Any]] = [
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
    }
]
