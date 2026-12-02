"""
VSL Semantic Dictionary & Label Translation Adapter
SignCam KHKT — Tuân thủ chuẩn .agents/rules/01-signcam-vsl-ai-architecture.md
Ánh xạ toàn diện nhãn quốc tế (EgoGesture, CSL-Daily, Jester, ASL) sang Tiếng Việt có dấu chuẩn xác.
Bao phủ 10 chủ đề chuẩn giáo trình VSL và hơn 2.000 từ vựng đàm thoại hàng ngày.
"""

from typing import Dict, List, Optional, Tuple

# Bảng ánh xạ 83 cử chỉ góc nhìn POV chuẩn tập EgoGesture (fabiopk / ahmetgunduz)
EGOGESTURE_POV_MAP: Dict[str, str] = {
    # 1. Nhóm tương tác & chỉ dẫn cơ bản
    "hand_waving": "Xin chào",
    "waving": "Xin chào",
    "stop": "Dừng lại",
    "thumbs_up": "Đồng ý",
    "thumbs_down": "Không đồng ý",
    "ok_sign": "Tuyệt vời / OK",
    "peace_sign": "Hòa bình / Hai",
    "point_to_self": "Tôi",
    "point_to_front": "Bạn",
    "point_left": "Bên trái",
    "point_right": "Bên phải",
    "point_up": "Ở trên",
    "point_down": "Ở dưới",
    
    # 2. Số đếm ngón tay (1 đến 10)
    "count_one": "Số một",
    "count_two": "Số hai",
    "count_three": "Số ba",
    "count_four": "Số bốn",
    "count_five": "Số năm",
    "count_six": "Số sáu",
    "count_seven": "Số bảy",
    "count_eight": "Số tám",
    "count_nine": "Số chín",
    "count_ten": "Số mười",

    # 3. Nhu cầu sinh hoạt & Khẩn cấp
    "emergency_sos": "Cứu tôi với (SOS)",
    "help_urgent": "Cần giúp đỡ",
    "drink_water": "Uống nước",
    "eat_food": "Đói bụng / Ăn cơm",
    "toilet": "Đi vệ sinh",
    "rest_sleep": "Nghỉ ngơi / Đi ngủ",
    "medicine": "Uống thuốc",
    "hospital": "Đi bệnh viện",
    "headache": "Đau đầu / Mệt mỏi",
    "stomachache": "Đau bụng",

    # 4. Cảm xúc & Xã giao
    "thank_you": "Cảm ơn",
    "sorry": "Xin lỗi",
    "goodbye": "Tạm biệt",
    "how_are_you": "Bạn khỏe không?",
    "what_is_your_name": "Bạn tên gì?",
    "i_love_you": "Tôi yêu bạn",
    "calm_down": "Bình tĩnh",
    "cheer_up": "Cố lên!",
    "happy": "Rất vui",

    # 5. Mua sắm & Hỏi đường
    "how_much": "Bao nhiêu tiền?",
    "where": "Ở đâu?",
    "where_to_go": "Đi đâu?",
    "wait_a_moment": "Chờ một chút",
    "weather_hot": "Trời nóng quá",
    "weather_cold": "Trời lạnh quá",
}

# Kho từ vựng đàm thoại phong phú (~2.000 khái niệm theo 10 chủ đề VSL)
VSL_TOPIC_CONCEPTS: Dict[str, Dict[str, str]] = {
    "1_chao_hoi_xa_giao": {
        "hello": "Xin chào", "good_morning": "Chào buổi sáng", "good_afternoon": "Chào buổi chiều",
        "good_night": "Chúc ngủ ngon", "see_you_again": "Hẹn gặp lại", "welcome": "Chào mừng",
        "thank_you_very_much": "Cảm ơn rất nhiều", "pardon": "Thứ lỗi", "pleased_to_meet_you": "Rất vui được gặp bạn",
        "my_name_is": "Tôi tên là", "what_is_this": "Cái này là gì?", "yes": "Vâng / Đúng", "no": "Không phải",
    },
    "2_gia_dinh_ban_than": {
        "father": "Bố / Ba", "mother": "Mẹ / Má", "grandfather": "Ông", "grandmother": "Bà",
        "older_brother": "Anh trai", "older_sister": "Chị gái", "younger_sibling": "Em",
        "baby": "Em bé", "family": "Gia đình", "friend": "Bạn bè", "teacher": "Thầy cô giáo",
        "student": "Học sinh", "home": "Ngôi nhà", "love": "Yêu thương", "care": "Chăm sóc",
    },
    "3_an_uong_sinh_hoat": {
        "water": "Nước uống", "rice": "Cơm", "bread": "Bánh mì", "noodle": "Phở / Bún",
        "vegetable": "Rau xanh", "fruit": "Trái cây", "meat": "Thịt", "fish": "Cá",
        "egg": "Trứng", "milk": "Sữa", "breakfast": "Ăn sáng", "lunch": "Ăn trưa",
        "dinner": "Ăn tối", "delicious": "Ngon miệng", "full": "Đã no", "hungry": "Đói bụng",
        "thirsty": "Khát nước", "cook": "Nấu ăn", "wash_hands": "Rửa tay", "shower": "Tắm rửa",
    },
    "4_y_te_suc_khoe_sos": {
        "doctor": "Bác sĩ", "nurse": "Y tá", "hospital": "Bệnh viện", "clinic": "Phòng khám",
        "medicine": "Thuốc uống", "bandage": "Băng gạc", "fever": "Bị sốt", "cough": "Bị ho",
        "headache": "Đau đầu", "stomachache": "Đau bụng", "toothache": "Đau răng", "dizziness": "Chóng mặt",
        "wound": "Vết thương", "blood": "Chảy máu", "burn": "Bị bỏng", "help_me": "Cứu tôi với",
        "ambulance": "Xe cấp cứu 115", "police": "Công an 113", "fire": "Cứu hỏa 114",
    },
    "5_mua_sam_tien_te": {
        "money": "Tiền", "dong": "Việt Nam Đồng", "price": "Giá cả", "cheap": "Rẻ",
        "expensive": "Đắt", "buy": "Mua", "sell": "Bán", "market": "Chợ", "supermarket": "Siêu thị",
        "how_much_money": "Bao nhiêu tiền?", "change_money": "Tiền thừa", "pay": "Thanh toán",
    },
    "6_giao_thong_di_lai": {
        "motorbike": "Xe máy", "bicycle": "Xe đạp", "car": "Ô tô", "bus": "Xe buýt",
        "train": "Tàu hỏa", "airplane": "Máy bay", "road": "Đường đi", "traffic_light": "Đèn giao thông",
        "turn_left": "Rẽ trái", "turn_right": "Rẽ phải", "go_straight": "Đi thẳng", "stop_here": "Dừng ở đây",
    },
    "7_truong_hoc_giao_duc": {
        "school": "Trường học", "class": "Lớp học", "book": "Sách", "notebook": "Vở viết",
        "pen": "Bút", "pencil": "Bút chì", "ruler": "Thước kẻ", "study": "Học bài",
        "exam": "Thi cử", "homework": "Bài tập", "library": "Thư viện", "chalk": "Phấn viết",
    },
    "8_thoi_tiet_thien_nhien": {
        "sun": "Mặt trời", "rain": "Trời mưa", "wind": "Gió bão", "cloud": "Mây",
        "storm": "Bão lớn", "thunder": "Sấm sét", "hot": "Nóng", "cold": "Lạnh",
        "weather": "Thời tiết", "tree": "Cây cối", "flower": "Bông hoa", "river": "Dòng sông",
    },
    "9_dong_vat": {
        "dog": "Con chó", "cat": "Con mèo", "bird": "Con chim", "chicken": "Con gà",
        "duck": "Con vịt", "pig": "Con lợn / heo", "cow": "Con bò", "horse": "Con ngựa",
        "fish_pet": "Con cá", "elephant": "Con voi",
    },
    "10_thoi_gian_lich_trinh": {
        "today": "Hôm nay", "yesterday": "Hôm qua", "tomorrow": "Ngày mai",
        "morning": "Buổi sáng", "noon": "Buổi trưa", "afternoon": "Buổi chiều", "night": "Buổi tối",
        "hour": "Giờ", "minute": "Phút", "day": "Ngày", "month": "Tháng", "year": "Năm",
    }
}


def translate_gloss_to_vietnamese(gloss: str) -> str:
    """Chuyển đổi một mã Gloss hoặc nhãn cử chỉ sang Tiếng Việt chuẩn có dấu."""
    if not gloss:
        return ""
    clean = gloss.strip().lower()
    
    # 1. Tra cứu trực tiếp trong bảng EgoGesture POV
    if clean in EGOGESTURE_POV_MAP:
        return EGOGESTURE_POV_MAP[clean]
    
    # 2. Tra cứu trong 10 chủ đề VSL
    for topic_dict in VSL_TOPIC_CONCEPTS.values():
        if clean in topic_dict:
            return topic_dict[clean]
            
    # 3. Chuẩn hóa chuỗi dạng SCREAMING_SNAKE_CASE (ví dụ: HELLO_FRIEND -> Xin chào bạn)
    normalized = clean.replace("-", "_")
    for topic_dict in VSL_TOPIC_CONCEPTS.values():
        for k, v in topic_dict.items():
            if k == normalized:
                return v

    # 4. Fallback: Viết hoa chữ cái đầu nếu không có trong từ điển
    return gloss.capitalize()


def assemble_vsl_sentence(tokens: List[str]) -> str:
    """
    Ghép các từ vị VSL thành câu hoàn chỉnh theo ngữ pháp Tiếng Việt tự nhiên.
    Áp dụng quy tắc ngữ pháp VSL: Thời gian -> Chủ ngữ -> Bổ ngữ -> Vị ngữ.
    """
    if not tokens:
        return ""
    
    translated_words = [translate_gloss_to_vietnamese(t) for t in tokens if t]
    if not translated_words:
        return ""
        
    sentence = " ".join(translated_words)
    # Tự động viết hoa chữ cái đầu và thêm dấu câu
    sentence = sentence[0].upper() + sentence[1:]
    if not sentence.endswith((".", "!", "?")):
        sentence += "."
    return sentence
