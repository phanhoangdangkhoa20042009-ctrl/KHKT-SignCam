"""
Kiểm thử tự động cho mô hình ngôn ngữ Trigram VSL (VSL Trigram LM Tests)
"""

import math
from pathlib import Path
import json
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.train_vsl_trigrams import (
    train_trigram_language_model,
    compute_perplexity
)

def test_trigram_language_model_training():
    """Kiểm tra quy trình huấn luyện mô hình Trigram VSL với nội suy Jelinek-Mercer"""
    lm = train_trigram_language_model()

    assert "unigrams" in lm
    assert "bigrams" in lm
    assert "trigrams" in lm

    assert len(lm["unigrams"]) > 50
    assert len(lm["bigrams"]) > 100
    assert len(lm["trigrams"]) > 100

    # Kiểm tra xác suất nội suy của một số cụm 3 từ phổ biến
    assert "chao_ban->khoe->cam_on" in lm["trigrams"]
    p_trigram = lm["trigrams"]["chao_ban->khoe->cam_on"]
    assert 0.5 <= p_trigram <= 1.0

    assert "nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac->ky_nang" in lm["trigrams"]
    p_comm = lm["trigrams"]["nguoi_khuyet_tat_bac->ngon_ngu_ky_hieu_bac->ky_nang"]
    assert p_comm > 0.4

def test_trigram_perplexity_convergence():
    """Kiểm tra độ hỗn loạn Perplexity hội tụ tốt trên tập câu kiểm thử độc lập"""
    lm = train_trigram_language_model()
    ppl, n_eval = compute_perplexity(lm)

    assert n_eval > 15
    assert not math.isinf(ppl)
    assert not math.isnan(ppl)
    assert ppl < 20.0  # PPL dưới 20 biểu thị mô hình dự đoán rất chuẩn xác

def test_vsl_trigrams_json_artifact():
    """Kiểm tra tệp artifact vsl_trigrams_trained.json tồn tại và toàn vẹn"""
    f = PROCESSED_DATA_DIR / "vsl_trigrams_trained.json"
    assert f.exists()

    with open(f, 'r', encoding='utf-8') as fp:
        data = json.load(fp)

    assert data["metadata"]["perplexity"] < 20.0
    assert "trigrams" in data
    assert len(data["trigrams"]) >= 150
