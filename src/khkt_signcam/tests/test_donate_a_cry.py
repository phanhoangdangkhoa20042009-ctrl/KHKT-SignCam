"""
Kiểm thử tự động cho hệ thống phân loại nhu cầu tiếng khóc DonateACry
(DonateACry Infant Cry Need Tests)
"""

import math
from pathlib import Path
import json
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.train_donate_a_cry import (
    extract_infant_cry_features,
    CRY_CLASSES,
    CRY_FEATURE_NAMES
)

def test_extract_infant_cry_features_synthetic_cry():
    """Kiểm tra trích xuất 18 đặc trưng âm học lâm sàng trên tín hiệu tiếng khóc giả lập"""
    fs = 8000
    duration = 2.0
    t = np.linspace(0, duration, int(fs * duration), endpoint=False)

    # Tiếng khóc với tần số dao động quanh 450Hz
    f0_mod = 450 + 40 * np.sin(2 * np.pi * 2.0 * t)
    phase = 2 * np.pi * np.cumsum(f0_mod) / fs
    sig = 0.6 * np.sin(phase).astype(np.float32)

    feats = extract_infant_cry_features(sig, sample_rate=fs)

    assert len(feats) == len(CRY_FEATURE_NAMES)
    assert not any(np.isnan(feats))
    assert not any(np.isinf(feats))

    f0_mean = feats[CRY_FEATURE_NAMES.index('f0_mean')]
    assert 400 <= f0_mean <= 500

    harmonicity_mean = feats[CRY_FEATURE_NAMES.index('harmonicity_mean')]
    assert harmonicity_mean > 0.60

def test_donate_a_cry_model_json_artifact():
    """Kiểm tra tệp artifact mô hình donate_a_cry_model.json tồn tại và toàn vẹn"""
    f = PROCESSED_DATA_DIR / "donate_a_cry_model.json"
    assert f.exists()

    with open(f, 'r', encoding='utf-8') as fp:
        data = json.load(fp)

    assert data["dataset"] == "DonateACry Corpus (Nooon/Donate_a_cry - Hugging Face)"
    assert data["total_samples"] >= 50
    assert data["feature_dim"] == 18
    assert "classes" in data
    assert len(data["classes"]) == 5
    assert "HUNGRY" in data["classes"]
    assert "DISCOMFORT" in data["classes"]
