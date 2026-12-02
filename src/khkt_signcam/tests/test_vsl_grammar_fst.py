"""
Unit test kiểm thử VSL Grammar FST chuyển đổi ngữ pháp hai chiều
"""

import pytest
from src.khkt_signcam.models.vsl_grammar_fst import (
    spoken_vietnamese_to_vsl_gloss,
    vsl_gloss_to_spoken_vietnamese,
    normalize_vietnamese_text
)


def test_time_first_rule():
    # Câu có từ chỉ thời gian ở giữa hoặc cuối -> đưa lên đầu trong Gloss
    sent = "Tôi đi học vào hôm nay"
    glosses = spoken_vietnamese_to_vsl_gloss(sent)
    assert glosses[0] == "HÔM_NAY"
    assert "TÔI" in glosses
    assert "HỌC" in glosses
    # Lược bỏ hư từ "vào"
    assert "vào" not in [g.lower() for g in glosses]


def test_negation_final_rule():
    # Từ phủ định "không" đưa về sau động từ trong VSL
    sent = "Tôi không ăn cơm"
    glosses = spoken_vietnamese_to_vsl_gloss(sent)
    assert glosses[-1] == "KHÔNG"
    assert "ĂN" in glosses
    assert "CƠM" in glosses


def test_question_final_rule():
    sent = "Nhà vệ sinh ở đâu vậy"
    glosses = spoken_vietnamese_to_vsl_gloss(sent)
    assert glosses[-1] == "Ở_ĐÂU"


def test_function_words_stripped():
    sent = "Tôi đã được mẹ mua cho quyển sách"
    glosses = spoken_vietnamese_to_vsl_gloss(sent)
    lowers = [g.lower() for g in glosses]
    # "đã", "được" bị loại bỏ
    assert "đã" not in lowers
    assert "được" not in lowers
    assert "mẹ" in lowers or "MẸ" in glosses


def test_vsl_gloss_to_spoken_vietnamese():
    # Nghi vấn
    glosses_q = ["NHÀ_VỆ_SINH", "Ở_ĐÂU"]
    spoken_q = vsl_gloss_to_spoken_vietnamese(glosses_q)
    assert spoken_q.endswith("?")
    assert "Nhà vệ sinh ở đâu" in spoken_q

    # Kính ngữ
    spoken_polite = vsl_gloss_to_spoken_vietnamese(glosses_q, add_politeness=True)
    assert spoken_polite.endswith("ạ?") or "ạ?" in spoken_polite

    # Trần thuật phủ định
    glosses_neg = ["TÔI", "ĂN", "CƠM", "KHÔNG"]
    spoken_neg = vsl_gloss_to_spoken_vietnamese(glosses_neg)
    assert spoken_neg.endswith(".")
    assert "Tôi không" in spoken_neg


def test_empty_and_edge_cases():
    assert spoken_vietnamese_to_vsl_gloss("") == []
    assert spoken_vietnamese_to_vsl_gloss("   ") == []
    assert vsl_gloss_to_spoken_vietnamese([]) == ""


# 10 Test Cases bổ sung theo đúng 10 chủ đề Giáo trình VSL Trần Thị Thiệp
def test_theme_01_alphabet_number_sentence():
    sent = "Tôi học chữ cái E và số 0"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "TÔI" in gloss
    assert "HỌC" in gloss


def test_theme_02_identity_and_hearing_status():
    sent = "Hôm nay tôi rất vui vẻ vì là người điếc"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert gloss[0] == "HÔM_NAY"
    assert "VUI_VẺ" in gloss or "RẤT_VUI" in gloss
    assert "NGƯỜI_ĐIẾC" in gloss


def test_theme_03_family_affection():
    sent = "Bố mẹ rất yêu thương con cái"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "BỐ_MẸ" in gloss
    assert "CON_CÁI" in gloss
    assert "YÊU_THƯƠNG" in gloss


def test_theme_04_school_homework_exam():
    sent = "Ngày mai học sinh thi cử làm bài tập"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert gloss[0] == "NGÀY_MAI"
    assert "HỌC_SINH" in gloss
    assert "THI_CỬ" in gloss
    assert "BÀI_TẬP" in gloss


def test_theme_05_society_occupations():
    sent = "Cô y tá và bác tài xế giúp đỡ người bệnh"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "Y_TÁ" in gloss
    assert "TÀI_XẾ" in gloss
    assert "GIÚP_ĐỠ" in gloss or "GIÚP" in gloss


def test_theme_06_food_cooking_daily():
    sent = "Mẹ đang nấu ăn và uống trà"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "MẸ" in gloss
    assert "NẤU_ĂN" in gloss
    assert "UỐNG_TRÀ" in gloss


def test_theme_07_weather_thunder_rain():
    sent = "Trời mưa có sấm chớp rất to"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "TRỜI_MƯA" in gloss or "MƯA" in gloss
    assert "SẤM_CHỚP" in gloss


def test_theme_08_animals_nature():
    sent = "Con cá và con chim trong vườn cây xanh"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "CON_CÁ" in gloss
    assert "CON_CHIM" in gloss
    assert "CÂY_XANH" in gloss


def test_theme_09_transport_bus_stop():
    sent = "Trạm xe buýt ở đâu"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "TRẠM_XE_BUÝT" in gloss
    assert gloss[-1] == "Ở_ĐÂU"


def test_theme_10_social_calm_encouragement():
    sent = "Hãy bình tĩnh đừng lo lắng"
    gloss = spoken_vietnamese_to_vsl_gloss(sent)
    assert "BÌNH_TĨNH" in gloss
    assert "ĐỪNG" in gloss
    assert "LO_LẮNG" in gloss
