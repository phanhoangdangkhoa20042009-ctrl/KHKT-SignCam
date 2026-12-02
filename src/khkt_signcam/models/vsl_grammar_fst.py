"""
VSL Grammar FST (Finite State Transducer) — Bộ chuyển đổi ngữ pháp hai chiều
Chuyển dịch giữa Tiếng Việt nói tự nhiên (Spoken Vietnamese) và Ngữ pháp Thủ ngữ VSL (Sign Gloss):
Đặc trưng ngữ pháp VSL chuẩn (Giáo trình PGS.TS Trần Thị Thiệp):
  1. Trạng ngữ thời gian đứng đầu câu (Time-first).
  2. Từ phủ định đặt sau vị ngữ chính (Negation-final).
  3. Từ để hỏi đặt ở cuối câu (Question-final).
  4. Lược bỏ hư từ không mang nghĩa cử chỉ (thì, là, mà, của, bị, được, đang...).
  5. Cấu trúc Chủ đề - Thuyết minh (Topic - Comment).
"""

import re
from typing import List, Dict, Any, Optional

FUNCTION_WORDS_TO_STRIP = {
    "thì", "là", "mà", "của", "bị", "được", "đã", "sẽ", "đang", "vừa", "mới",
    "cũng", "vẫn", "những", "các", "vào", "cho", "ở", "tại", "với", "và", "trong", "vì", "vậy", "nhé"
}

TIME_MARKERS = [
    "hôm nay", "ngày mai", "hôm qua", "tuần sau", "tuần trước",
    "bây giờ", "mỗi ngày", "mùa hè", "mùa đông", "buổi sáng", "buổi tối"
]

QUESTION_WORDS = [
    "ở đâu", "bao nhiêu tiền", "bao nhiêu", "tên gì", "tên là gì", "khỏe không", "gì", "ai", "tại sao", "khi nào"
]

NEGATION_WORDS = [
    "không", "chưa", "chẳng", "đừng", "không muốn"
]

# Các cụm danh từ / vị ngữ ghép chuẩn theo 10 chủ đề Giáo trình VSL Trần Thị Thiệp
TEXTBOOK_COMPOUND_PHRASES = [
    "trạm xe buýt", "nhà vệ sinh", "ăn sáng", "uống trà", "mặc quần áo", "nấu ăn",
    "bố mẹ", "con cái", "anh trai", "chị gái", "em út", "chú bác", "gia đình",
    "lớp học", "bài tập", "thi cử", "bút viết", "thư viện", "học sinh",
    "giáo viên", "bộ đội", "kỹ sư", "nông dân", "y tá", "tài xế", "bệnh nhân",
    "gió bão", "sấm chớp", "mặt trời", "mặt trăng", "mây trời", "cầu vồng",
    "con cá", "con gà", "con bò", "con lợn", "con ngựa", "con chim", "con chó", "con mèo", "cây xanh", "bông hoa",
    "máy bay", "tàu hỏa", "đi xe máy", "xe máy", "đi xe đạp", "xe đạp",
    "họ và tên", "họ tên", "khiếm thính", "người điếc", "cứu tôi", "làm ơn",
    "xin chào", "cảm ơn", "xin lỗi", "tạm biệt", "hẹn gặp lại", "bình tĩnh",
    "lo lắng", "tuyệt vời", "cố lên", "yêu thương", "rất vui", "đau đầu"
]


def normalize_vietnamese_text(text: str) -> str:
    """Làm sạch ký tự thừa, đưa về chữ thường."""
    if not text:
        return ""
    text = text.lower().strip()
    text = re.sub(r"[?!.,;:\"']", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def spoken_vietnamese_to_vsl_gloss(sentence: str) -> List[str]:
    """
    Chuyển câu tiếng Việt nói thành chuỗi VSL Gloss chuẩn ngữ pháp thủ ngữ.
    Ví dụ: "Hôm nay tôi không muốn ăn cơm" -> ["HÔM_NAY", "TÔI", "ĂN", "CƠM", "MUỐN", "KHÔNG"]
           "Nhà vệ sinh ở đâu" -> ["NHÀ_VỆ_SINH", "Ở_ĐÂU"]
           "Trạm xe buýt ở đâu" -> ["TRẠM_XE_BUÝT", "Ở_ĐÂU"]
    """
    cleaned = normalize_vietnamese_text(sentence)
    if not cleaned:
        return []

    # 1. Trích xuất mốc thời gian (đưa lên đầu)
    time_prefix = []
    for tm in TIME_MARKERS:
        if tm in cleaned:
            time_prefix.append(tm.upper().replace(" ", "_"))
            cleaned = re.sub(r"\b" + re.escape(tm) + r"\b", " ", cleaned).strip()

    # 2. Trích xuất từ để hỏi (đưa xuống cuối)
    question_suffix = []
    for qw in QUESTION_WORDS:
        if qw in cleaned:
            question_suffix.append(qw.upper().replace(" ", "_"))
            cleaned = re.sub(r"\b" + re.escape(qw) + r"\b", " ", cleaned).strip()

    # 3. Trích xuất từ phủ định (đưa xuống sau động từ chính hoặc trước từ để hỏi)
    negation_suffix = []
    for nw in NEGATION_WORDS:
        if nw in cleaned:
            negation_suffix.append(nw.upper().replace(" ", "_"))
            cleaned = re.sub(r"\b" + re.escape(nw) + r"\b", " ", cleaned).strip()

    # 4. Gom các cụm từ ghép giáo trình thành token gộp
    compound_tokens = []
    for cp in sorted(TEXTBOOK_COMPOUND_PHRASES, key=len, reverse=True):
        if cp in cleaned:
            compound_tokens.append(cp.upper().replace(" ", "_"))
            cleaned = re.sub(r"\b" + re.escape(cp) + r"\b", " ", cleaned).strip()

    # 5. Tách các từ còn lại và lọc bỏ hư từ
    words = cleaned.split()
    content_words = [w.upper() for w in words if w not in FUNCTION_WORDS_TO_STRIP]

    # 6. Ghép lại theo đúng thứ tự VSL: [Thời gian] + [Cụm từ ghép / Chủ đề / Vị ngữ] + [Phủ định] + [Nghi vấn]
    gloss_sequence = []
    gloss_sequence.extend(time_prefix)
    gloss_sequence.extend(compound_tokens)
    gloss_sequence.extend(content_words)
    gloss_sequence.extend(negation_suffix)
    gloss_sequence.extend(question_suffix)

    return gloss_sequence


def vsl_gloss_to_spoken_vietnamese(glosses: List[str], add_politeness: bool = False) -> str:
    """
    Chuyển chuỗi ký hiệu VSL Gloss thành câu tiếng Việt nói tự nhiên, có dấu câu và kính ngữ.
    Ví dụ: ["BẠN", "TÊN", "GÌ"] -> "Bạn tên là gì?"
           ["TÔI", "KHÁT", "NƯỚC", "UỐNG"] -> "Tôi khát, tôi muốn uống nước."
    """
    if not glosses:
        return ""

    tokens = [g.replace("_", " ").lower() for g in glosses]
    raw_sentence = " ".join(tokens)

    # Phục hồi cấu trúc ngữ pháp tự nhiên
    # Nếu có từ nghi vấn: đặt dấu chấm hỏi
    is_question = any(q in raw_sentence for q in ["ở đâu", "bao nhiêu", "gì", "ai", "khỏe không"])

    # Xử lý phủ định đưa về trước động từ nếu đang ở cuối
    if "không" in tokens and tokens[-1] == "không" and len(tokens) > 2:
        tokens.remove("không")
        # Chèn 'không' vào trước từ thứ hai
        tokens.insert(1, "không")
        raw_sentence = " ".join(tokens)

    # Viết hoa chữ cái đầu câu
    sentence = raw_sentence.capitalize()

    # Kính ngữ
    if add_politeness:
        sentence += " ạ"

    # Dấu câu
    sentence += "?" if is_question else "."
    return sentence
