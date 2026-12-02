"""
VSL Label Translation Dictionary — Ánh xạ ngữ nghĩa toàn diện cho hệ thống AI Kép.
Ánh xạ nhãn cử chỉ quốc tế (EgoGesture, 20BN-Jester) và từ vị ký hiệu CSL-Daily sang Tiếng Việt có dấu chuẩn xác.
"""

from typing import Dict, Any, Optional

# 1. BẢNG ÁNH XẠ CỬ CHỈ GÓC NHÌN POV (EgoGesture / Jester -> Tiếng Việt)
# Đáp ứng phản xạ tức thì (<12ms) cho góc nhìn camera trên mũ nhìn xuống tay
POV_GESTURE_MAP: Dict[str, Dict[str, Any]] = {
    # Nhóm chào hỏi & xã giao
    "hand_waving": {"vi": "Xin chào", "category": "social", "priority": 1, "tft_display": "XIN CHÀO"},
    "nodding_hand": {"vi": "Chào bạn", "category": "social", "priority": 1, "tft_display": "CHÀO BẠN"},
    "thumbs_up": {"vi": "Đồng ý", "category": "confirmation", "priority": 1, "tft_display": "ĐỒNG Ý"},
    "thumbs_down": {"vi": "Không đồng ý", "category": "confirmation", "priority": 1, "tft_display": "TỪ CHỐI"},
    "ok_sign": {"vi": "Tuyệt vời", "category": "confirmation", "priority": 1, "tft_display": "TUYỆT VỜI"},
    "peace_sign": {"vi": "Hòa bình", "category": "social", "priority": 1, "tft_display": "CHIẾN THẮNG"},
    "clapping": {"vi": "Hoan hô", "category": "social", "priority": 1, "tft_display": "HOAN HÔ"},
    
    # Nhóm khẩn cấp & trợ giúp (Ưu tiên cao nhất)
    "help_urgent": {"vi": "Cứu tôi với", "category": "emergency", "priority": 5, "tft_display": "CỨU TÔI!"},
    "urgent_wave": {"vi": "Khẩn cấp SOS", "category": "emergency", "priority": 5, "tft_display": "SOS KHẨN CẤP"},
    "need_help": {"vi": "Cần giúp đỡ", "category": "emergency", "priority": 4, "tft_display": "CẦN GIÚP ĐỠ"},
    "stop_hand": {"vi": "Dừng lại", "category": "command", "priority": 4, "tft_display": "DỪNG LẠI"},
    "wait_hand": {"vi": "Chờ một chút", "category": "command", "priority": 2, "tft_display": "CHỜ CHÚT"},
    
    # Nhóm số đếm bàn tay (1 - 5)
    "finger_count_1": {"vi": "Số một", "category": "number", "priority": 2, "tft_display": "SỐ 1"},
    "finger_count_2": {"vi": "Số hai", "category": "number", "priority": 2, "tft_display": "SỐ 2"},
    "finger_count_3": {"vi": "Số ba", "category": "number", "priority": 2, "tft_display": "SỐ 3"},
    "finger_count_4": {"vi": "Số bốn", "category": "number", "priority": 2, "tft_display": "SỐ 4"},
    "finger_count_5": {"vi": "Số năm", "category": "number", "priority": 2, "tft_display": "SỐ 5"},
    
    # Nhóm chỉ hướng & điều hướng
    "pointing_left": {"vi": "Ở bên trái", "category": "navigation", "priority": 2, "tft_display": "BÊN TRÁI"},
    "pointing_right": {"vi": "Ở bên phải", "category": "navigation", "priority": 2, "tft_display": "BÊN PHẢI"},
    "pointing_front": {"vi": "Ở phía trước", "category": "navigation", "priority": 2, "tft_display": "PHÍA TRƯỚC"},
    "pointing_self": {"vi": "Tôi", "category": "pronoun", "priority": 2, "tft_display": "TÔI"},
    
    # Nhóm thao tác giao tiếp thường nhật
    "fist_hold": {"vi": "Cố lên", "category": "social", "priority": 2, "tft_display": "CỐ LÊN!"},
    "open_palm_front": {"vi": "Bình tĩnh", "category": "social", "priority": 2, "tft_display": "BÌNH TĨNH"},
    "swipe_left": {"vi": "Kế tiếp", "category": "control", "priority": 1, "tft_display": "KẾ TIẾP"},
    "swipe_right": {"vi": "Quay lại", "category": "control", "priority": 1, "tft_display": "QUAY LẠI"},
    "eat_gesture": {"vi": "Đói bụng", "category": "needs", "priority": 3, "tft_display": "ĐÓI BỤNG"},
    "drink_gesture": {"vi": "Muốn uống nước", "category": "needs", "priority": 3, "tft_display": "UỐNG NƯỚC"}
}

# 2. BẢNG ÁNH XẠ CÂU LIÊN TỤC (SLRT TwoStream / CSL-Daily Gloss -> Tiếng Việt)
# Bao phủ 10 chủ đề chuẩn theo Giáo trình Ngôn ngữ Ký hiệu Thực hành Trần Thị Thiệp
CONTINUOUS_VSL_GLOSS_MAP: Dict[str, str] = {
    # Chủ đề 1: Chào hỏi & Làm quen
    "HELLO": "Xin chào",
    "GOODBYE": "Tạm biệt",
    "THANK": "Cảm ơn",
    "SORRY": "Xin lỗi",
    "PLEASE": "Làm ơn",
    "YOU_HEALTH_HOW": "Bạn khỏe không",
    "ME_HEALTH_GOOD": "Tôi khỏe",
    "YOU_NAME_WHAT": "Bạn tên gì",
    "ME_NAME": "Tôi tên là",
    "NICE_MEET_YOU": "Rất vui được gặp bạn",
    "SEE_YOU_AGAIN": "Hẹn gặp lại",

    # Chủ đề 2: Gia đình & Bản thân
    "FAMILY": "Gia đình",
    "FATHER": "Bố",
    "MOTHER": "Mẹ",
    "BROTHER": "Anh em",
    "SISTER": "Chị em",
    "GRANDFATHER": "Ông",
    "GRANDMOTHER": "Bà",
    "HOME": "Nhà",
    "LOVE": "Yêu thương",

    # Chủ đề 3: Sinh hoạt & Đồ dùng
    "EAT": "Ăn cơm",
    "DRINK": "Uống nước",
    "HUNGRY": "Đói bụng",
    "THIRSTY": "Khát nước",
    "REST": "Nghỉ ngơi",
    "SLEEP": "Đi ngủ",
    "BATH": "Tắm rửa",
    "CLOTHES": "Quần áo",
    "TOILET": "Đi vệ sinh",

    # Chủ đề 4: Y tế & Sức khỏe khẩn cấp
    "HELP": "Cần giúp đỡ",
    "EMERGENCY": "Cứu tôi với",
    "HOSPITAL": "Bệnh viện",
    "DOCTOR": "Bác sĩ",
    "NURSE": "Y tá",
    "MEDICINE": "Thuốc",
    "HEADACHE": "Đau đầu",
    "STOMACHACHE": "Đau bụng",
    "TIRED": "Mệt mỏi",
    "PAIN": "Bị đau",
    "DANGER": "Nguy hiểm",

    # Chủ đề 5: Trường học & Học tập
    "SCHOOL": "Trường học",
    "TEACHER": "Thầy cô giáo",
    "STUDY": "Học tập",
    "BOOK": "Sách vở",
    "PEN": "Bút viết",
    "EXAM": "Thi cử",
    "CLASS": "Lớp học",
    "LIBRARY": "Thư viện",

    # Chủ đề 6: Giao thông & Đi lại
    "WHERE": "Ở đâu",
    "WHERE_GO": "Đi đâu",
    "BUS": "Xe buýt",
    "CAR": "Ô tô",
    "MOTORBIKE": "Xe máy",
    "BICYCLE": "Xe đạp",
    "AIRPLANE": "Máy bay",
    "TRAIN": "Tàu hỏa",
    "MAP": "Bản đồ",

    # Chủ đề 7: Mua sắm & Tiền bạc
    "HOW_MUCH": "Bao nhiêu tiền",
    "MONEY": "Tiền",
    "EXPENSIVE": "Đắt quá",
    "CHEAP": "Rẻ",
    "BUY": "Mua",
    "SELL": "Bán",
    "MARKET": "Chợ",

    # Chủ đề 8: Thời tiết & Môi trường
    "HOT": "Trời nóng",
    "COLD": "Trời lạnh",
    "RAIN": "Trời mưa",
    "SUNNY": "Trời nắng",
    "WIND": "Gió bão",
    "TODAY": "Hôm nay",
    "TOMORROW": "Ngày mai",
    "YESTERDAY": "Hôm qua",

    # Chủ đề 9: Nghề nghiệp & Xã hội
    "WORKER": "Công nhân",
    "POLICE": "Công an",
    "SOLDIER": "Bộ đội",
    "ENGINEER": "Kỹ sư",
    "FARMER": "Nông dân",
    "DRIVER": "Tài xế",

    # Chủ đề 10: Động vật & Thiên nhiên
    "DOG": "Con chó",
    "CAT": "Con mèo",
    "BIRD": "Con chim",
    "FISH": "Con cá",
    "TREE": "Cây xanh",
    "FLOWER": "Bông hoa"
}

def translate_pov_gesture(gesture_name: str) -> Optional[Dict[str, Any]]:
    """Dịch cử chỉ góc nhìn POV sang tiếng Việt có dấu chuẩn."""
    return POV_GESTURE_MAP.get(gesture_name.lower().strip())

def translate_continuous_gloss_sequence(gloss_tokens: list) -> str:
    """Dịch chuỗi từ vị liên tục sang câu tiếng Việt có dấu hoàn chỉnh."""
    if not gloss_tokens:
        return ""
    translated_words = []
    for token in gloss_tokens:
        tok_clean = str(token).upper().strip()
        word_vi = CONTINUOUS_VSL_GLOSS_MAP.get(tok_clean, tok_clean)
        translated_words.append(word_vi)
    return " ".join(translated_words)
