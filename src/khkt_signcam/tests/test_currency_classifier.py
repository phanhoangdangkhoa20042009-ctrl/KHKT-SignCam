"""
Kiểm thử tự động cho mô hình Phân loại Tiền Polymer Việt Nam (Currency Classifier Tests)
"""

import json
from pathlib import Path
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.train_currency_classifier import (
    generate_currency_dataset,
    CURRENCY_CLASSES,
    CURRENCY_METADATA,
    CURRENCY_FEATURE_NAMES
)

def test_generate_currency_dataset():
    """Kiểm tra việc tạo tập dữ liệu quang học tiền Polymer"""
    samples_per_class = 20
    X, y = generate_currency_dataset(samples_per_class=samples_per_class, random_seed=88)

    total_expected = len(CURRENCY_CLASSES) * samples_per_class
    assert X.shape == (total_expected, len(CURRENCY_FEATURE_NAMES))
    assert len(y) == total_expected
    assert np.all(np.isfinite(X))
    assert set(np.unique(y)) == set(range(len(CURRENCY_CLASSES)))

def test_currency_model_evaluation_and_js_export():
    """Kiểm tra file báo cáo thẩm định và file JavaScript on-device"""
    eval_path = PROCESSED_DATA_DIR / "vietnamese_currency_model.json"
    assert eval_path.exists(), "Chưa tìm thấy vietnamese_currency_model.json"

    with open(eval_path, 'r', encoding='utf-8') as f:
        meta = json.load(f)

    assert meta["total_samples"] == 1800
    assert meta["test_accuracy"] >= 0.98
    assert len(meta["classes"]) == 6

    js_path = Path("src/blind/vietnameseCurrencyClassifier.js")
    assert js_path.exists()
    content = js_path.read_text(encoding='utf-8')
    assert "export function predictCurrencyDenomination" in content
    assert "export function extractCurrencyFeatures" in content
    assert "export const CURRENCY_CLASSES" in content
