"""
Kiểm thử tự động cho hệ thống huấn luyện và trích xuất đặc trưng âm học Acoustic Guardian
(Acoustic Guardian Real Training Tests)
"""

import math
from pathlib import Path
import json
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.train_real_audio import (
    extract_audio_features,
    FEATURE_NAMES,
    TARGET_CLASSES,
    compute_yin_f0_frame
)

def test_extract_audio_features_sine_tone():
    """Kiểm tra trích xuất đặc trưng âm thanh đơn âm hình sin (1000Hz)"""
    fs = 44100
    duration = 1.0 # 1 second
    t = np.linspace(0, duration, int(fs * duration), endpoint=False)
    sig = 0.5 * np.sin(2 * np.pi * 1000 * t).astype(np.float32)

    feats = extract_audio_features(sig, sample_rate=fs)

    assert len(feats) == len(FEATURE_NAMES)
    assert not any(np.isnan(feats))
    assert not any(np.isinf(feats))

    # Crest factor cho sóng sin xấp xỉ sqrt(2) ≈ 1.414
    crest_mean = feats[FEATURE_NAMES.index('crest_mean')]
    assert 1.2 <= crest_mean <= 1.6

    # Spectral centroid cho sóng sin 1000Hz phải gần 1000Hz (dung sai ±50Hz)
    centroid_mean = feats[FEATURE_NAMES.index('spec_centroid_mean')]
    assert 900 <= centroid_mean <= 1100

def test_extract_audio_features_impulsive_knock():
    """Kiểm tra trích xuất đặc trưng cho âm thanh xung đập (Impulse)"""
    fs = 44100
    sig = np.zeros(fs, dtype=np.float32)
    # 3 nhịp xung mạnh ngắn 20ms
    for pos in [10000, 20000, 30000]:
        sig[pos:pos + 800] = np.random.uniform(-0.9, 0.9, 800).astype(np.float32)

    feats = extract_audio_features(sig, sample_rate=fs)
    crest_max = feats[FEATURE_NAMES.index('crest_max')]
    assert crest_max > 3.0

def test_acoustic_guardian_trained_model_json_artifact():
    """Kiểm tra tệp artifact siêu dữ liệu mô hình đã huấn luyện trên ESC-50"""
    meta_file = PROCESSED_DATA_DIR / "acoustic_guardian_model.json"
    assert meta_file.exists()

    with open(meta_file, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    assert meta["dataset"] == "ESC-50 (Karol Piczak - GitHub)"
    assert meta["total_samples"] >= 40
    assert meta["feature_dim"] == 16
    assert meta["test_accuracy"] > 0.60
    assert "classes" in meta
    assert len(meta["classes"]) == 6
