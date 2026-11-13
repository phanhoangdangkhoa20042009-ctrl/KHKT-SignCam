"""
Kiểm thử tự động cho mô hình 26 Chữ Cái Ngón Tay ASL (ASL Fingerspelling Tests)
"""

import json
from pathlib import Path
import numpy as np
import pytest

from src.khkt_signcam.config import PROCESSED_DATA_DIR, RAW_DATA_DIR
from src.khkt_signcam.models.train_asl_fingerspelling import (
    ASL_LETTERS,
    ASL_LETTER_METADATA,
    load_asl_dataset
)

def test_asl_dataset_and_metadata():
    """Kiểm tra cấu trúc và tính hợp lệ của bộ 26 chữ cái"""
    assert len(ASL_LETTERS) == 26
    assert ASL_LETTERS[0] == 'A'
    assert ASL_LETTERS[-1] == 'Z'

    for letter in ASL_LETTERS:
        meta = ASL_LETTER_METADATA[letter]
        assert meta['letter'] == letter
        assert 'Chữ cái' in meta['spoken_name']

def test_asl_model_evaluation_and_js_export():
    """Kiểm tra báo cáo kiểm định độc lập và tệp JavaScript on-device"""
    eval_path = PROCESSED_DATA_DIR / "asl_fingerspelling_model.json"
    assert eval_path.exists(), "Chưa tìm thấy asl_fingerspelling_model.json"

    with open(eval_path, 'r', encoding='utf-8') as f:
        data = json.load(f)

    assert data["total_samples"] == 5080
    assert data["test_accuracy"] >= 0.94
    assert len(data["classes"]) == 26
    assert data["feature_dim"] == 86

    js_path = Path("src/recognition/aslFingerspellingClassifier.js")
    assert js_path.exists(), "Chưa tìm thấy file JS aslFingerspellingClassifier.js"
    content = js_path.read_text(encoding='utf-8')
    assert "export function predictAslLetter" in content
    assert "export function normalizeAslFeatures" in content
    assert "export const ASL_LETTERS" in content
