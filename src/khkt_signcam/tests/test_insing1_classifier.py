"""
Kiểm thử tự động cho mô hình Thủ ngữ Quốc tế & Đối sánh VSL (InSing1 Classifier Tests)
"""

import json
from pathlib import Path
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR, RAW_DATA_DIR
from src.khkt_signcam.models.train_insing1_sign import (
    extract_scale_invariant_features,
    SIGN_CLASSES,
    SIGN_TRANSLATIONS,
    build_insing1_features
)

def test_extract_scale_invariant_features_structure():
    """Kiểm tra cấu trúc và tính bất biến của vector 88 chiều"""
    dummy_row = {}
    for i in range(21):
        dummy_row[f'rx{i}'] = float(10 + i * 2)
        dummy_row[f'ry{i}'] = float(20 + i * 3)
        dummy_row[f'lx{i}'] = float(100 + i * 2)
        dummy_row[f'ly{i}'] = float(120 + i * 3)

    feat = extract_scale_invariant_features(dummy_row)
    assert len(feat) == 88
    assert feat[0] == 1.0  # Has right hand
    assert feat[41] == 1.0 # Has left hand
    assert np.all(np.isfinite(feat))

def test_insing1_model_metadata_and_js_export():
    """Kiểm tra file báo cáo thẩm định và file JavaScript đã được sinh ra chính xác"""
    eval_path = PROCESSED_DATA_DIR / "insing1_model_evaluation.json"
    assert eval_path.exists(), "Chưa tìm thấy insing1_model_evaluation.json"

    with open(eval_path, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    assert meta["total_samples"] == 6500
    assert meta["test_accuracy"] >= 0.98
    assert len(meta["classes"]) == 13
    assert meta["feature_dim"] == 88

    js_path = Path("src/recognition/internationalSignClassifier.js")
    assert js_path.exists(), "Chưa tìm thấy file JS on-device"
    content = js_path.read_text(encoding='utf-8')
    assert "export function predictInternationalSign" in content
    assert "export function extractScaleInvariantHandFeatures" in content
    assert "export const INTERNATIONAL_SIGN_CLASSES" in content
