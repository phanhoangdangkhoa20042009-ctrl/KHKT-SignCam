"""
Non-Manual Markers (NMM) Engine — Bộ nhận diện biểu cảm phi thủ chi
Phân tích 52 Facial Blendshapes từ MediaPipe FaceLandmarker để nhận diện các dấu hiệu ngữ pháp VSL:
- Nhướng mày (Eyebrow Raise): Câu hỏi Có/Không (Yes/No Question)
- Cau mày (Eyebrow Furrow): Câu hỏi từ để hỏi (Wh-Question: Ở đâu, Bao nhiêu, Cái gì, Ai)
- Lắc đầu / Cười / Khẳng định: Phủ định (Negation), Đồng ý (Affirmation)
"""

from typing import Dict, Any, Optional


def analyze_facial_blendshapes(
    blendshapes: Dict[str, float],
    head_euler_angles: Optional[Dict[str, float]] = None
) -> Dict[str, Any]:
    """
    Phân tích các giá trị blendshapes khuôn mặt [0.0, 1.0] và góc quay đầu.
    Trả về cấu trúc ngữ pháp phi thủ chi chuẩn hóa.
    """
    if blendshapes is None:
        blendshapes = {}
    if head_euler_angles is None:
        head_euler_angles = {}

    brow_up_l = blendshapes.get("browOuterUpLeft", 0.0)
    brow_up_r = blendshapes.get("browOuterUpRight", 0.0)
    brow_inner_up = blendshapes.get("browInnerUp", 0.0)
    brow_down_l = blendshapes.get("browDownLeft", 0.0)
    brow_down_r = blendshapes.get("browDownRight", 0.0)

    mouth_smile_l = blendshapes.get("mouthSmileLeft", 0.0)
    mouth_smile_r = blendshapes.get("mouthSmileRight", 0.0)
    jaw_open = blendshapes.get("jawOpen", 0.0)

    head_yaw = head_euler_angles.get("yaw", 0.0)      # Lắc đầu trái phải
    head_pitch = head_euler_angles.get("pitch", 0.0)  # Gật đầu lên xuống

    avg_brow_raise = (brow_up_l + brow_up_r + brow_inner_up) / 3.0
    avg_brow_furrow = (brow_down_l + brow_down_r) / 2.0
    avg_smile = (mouth_smile_l + mouth_smile_r) / 2.0

    # 1. Phát hiện câu hỏi ngữ pháp
    question_type = "NONE"
    if avg_brow_raise > 0.35 and avg_brow_raise > avg_brow_furrow + 0.15:
        question_type = "YES_NO_QUESTION"
    elif avg_brow_furrow > 0.35:
        question_type = "WH_QUESTION"

    # 2. Phát hiện phủ định hoặc khẳng định
    polarity = "NEUTRAL"
    if abs(head_yaw) > 15.0 or (avg_brow_furrow > 0.40 and avg_smile < 0.15):
        polarity = "NEGATION"
    elif head_pitch > 10.0 or avg_smile > 0.45:
        polarity = "AFFIRMATION"

    return {
        "question_type": question_type,
        "polarity": polarity,
        "brow_raise_score": round(float(avg_brow_raise), 3),
        "brow_furrow_score": round(float(avg_brow_furrow), 3),
        "smile_score": round(float(avg_smile), 3),
        "jaw_open_score": round(float(jaw_open), 3),
        "is_grammatical_marker_active": (question_type != "NONE" or polarity != "NEUTRAL")
    }
