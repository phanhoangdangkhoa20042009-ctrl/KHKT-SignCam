"""
Kiểm thử Mô hình Ngôn ngữ Thống kê VSL Bigram
Xác thực tính toàn vẹn của phân phối xác suất và làm mịn Jelinek-Mercer
"""

import math
import pytest
from src.khkt_signcam.models.train_vsl_bigrams import train_bigram_language_model, VSL_CONVERSATIONAL_CORPUS

def test_bigram_training_output():
    """Kiểm tra cấu trúc và tính chất toán học của mô hình Bigram"""
    model = train_bigram_language_model(corpus=VSL_CONVERSATIONAL_CORPUS, smoothing_lambda=0.75)
    
    assert "metadata" in model
    assert "unigram_frequencies" in model
    assert "bigram_priors" in model

    metadata = model["metadata"]
    assert metadata["corpus_sentences"] == len(VSL_CONVERSATIONAL_CORPUS)
    assert metadata["vocabulary_size"] > 30

    # Tổng tần suất unigram phải xấp xỉ 1.0
    unigrams = model["unigram_frequencies"]
    total_uni_prob = sum(unigrams.values())
    assert math.isclose(total_uni_prob, 1.0, abs_tol=1e-4)

    # Các xác suất Bigram phải nằm nghiêm ngặt trong khoảng (0, 1]
    bigrams = model["bigram_priors"]
    assert len(bigrams) >= 50
    for pair, prob in bigrams.items():
        assert 0.0 < prob <= 1.0, f"Xác suất không hợp lệ cho {pair}: {prob}"

def test_dialect_and_accessibility_transitions():
    """Kiểm tra sự tồn tại của các cặp chuyển tiếp đặc thù phương ngữ và người Điếc"""
    model = train_bigram_language_model()
    priors = model["bigram_priors"]

    # Chuyển tiếp phương ngữ
    assert "dia_chi_bac->o_dau" in priors
    assert "dia_chi_nam->o_dau" in priors
    assert "dia_chi_trung->o_dau" in priors

    # Chuyển tiếp người khuyết tật & cộng đồng Điếc
    assert "nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac" in priors
    assert "tuan_le_nguoi_diec_nam->ngon_ngu_ky_hieu_nam" in priors

    # Chuyển tiếp y tế & gia đình
    assert "thay_thuoc_bac->kham_benh" in priors
    assert "gia_dinh_bac->ngay_cua_me" in priors
