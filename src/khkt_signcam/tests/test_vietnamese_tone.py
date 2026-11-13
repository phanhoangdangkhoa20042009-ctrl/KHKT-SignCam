"""
Kiểm thử tự động cho mô hình Phân loại 6 Thanh Điệu Tiếng Việt (Vietnamese Tone Tests)
"""

import json
from pathlib import Path
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.train_vietnamese_tone import (
    generate_vietnamese_tone_dataset,
    train_and_evaluate_tone_model,
    TONE_CLASSES,
    TONE_METADATA,
    TONE_FEATURE_NAMES
)

def test_generate_vietnamese_tone_dataset():
    """Kiểm tra việc tạo tập dữ liệu quỹ đạo F0 6 thanh điệu"""
    samples_per_tone = 20
    X, y = generate_vietnamese_tone_dataset(samples_per_tone=samples_per_tone, random_seed=99)

    total_expected = len(TONE_CLASSES) * samples_per_tone
    assert X.shape == (total_expected, len(TONE_FEATURE_NAMES))
    assert len(y) == total_expected
    assert np.all(np.isfinite(X))
    assert set(np.unique(y)) == set(range(len(TONE_CLASSES)))

def test_tone_model_metadata_and_export():
    """Kiểm tra báo cáo thẩm định mô hình thanh điệu và mã nguồn JavaScript"""
    meta_path = PROCESSED_DATA_DIR / "vietnamese_tone_model.json"
    assert meta_path.exists()

    with open(meta_path, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    assert meta["total_samples"] == 1800
    assert meta["test_accuracy"] >= 0.95
    assert len(meta["classes"]) == 6

    js_path = Path("src/audio/vietnameseToneClassifier.js")
    assert js_path.exists()
    content = js_path.read_text(encoding='utf-8')
    assert "export function predictVietnameseTone" in content
    assert "export function extractToneFeatures" in content
    assert "export const VIETNAMESE_TONE_CLASSES" in content
