"""
Unit test kiểm thử Kinematic Synthesizer sinh chuỗi landmarks 3D chuẩn giải phẫu
"""

import numpy as np
import pytest
from src.khkt_signcam.models.build_textbook_ontology import TEXTBOOK_SIGNS_DATA
from src.khkt_signcam.models.vsl_kinematic_synthesizer import (
    synthesize_sign_landmarks,
    synthesize_batch,
    FEATURE_DIM,
    TIMESTEPS
)


def test_synthesize_sign_shape_and_range():
    sample_sign = TEXTBOOK_SIGNS_DATA[0]  # Chữ A
    seq = synthesize_sign_landmarks(sample_sign)

    assert isinstance(seq, np.ndarray)
    assert seq.shape == (TIMESTEPS, FEATURE_DIM)
    assert not np.isnan(seq).any(), "Dữ liệu không được chứa NaN"
    assert not np.isinf(seq).any(), "Dữ liệu không được chứa Inf"

    # Giá trị tọa độ chuẩn hóa thường nằm trong [-1.0, 1.5]
    assert np.all(seq >= -1.0) and np.all(seq <= 1.5)


def test_synthesize_all_ontology_signs():
    for sign in TEXTBOOK_SIGNS_DATA:
        seq = synthesize_sign_landmarks(sign)
        assert seq.shape == (35, 162)
        assert not np.isnan(seq).any()


def test_distinct_signs_have_distinct_features():
    # Lấy 3 ký hiệu rất khác nhau:
    # 1. Chào bạn (Wave tại thái dương)
    # 2. Cứu tôi (Wave 2 tay qua đầu)
    # 3. Uống nước (Đưa cốc lên miệng)
    sign_chao = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "chao_ban")
    sign_cuu = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "cuu_toi")
    sign_uong = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "can_nuoc")

    seq_chao = synthesize_sign_landmarks(sign_chao)
    seq_cuu = synthesize_sign_landmarks(sign_cuu)
    seq_uong = synthesize_sign_landmarks(sign_uong)

    # Khoảng cách Euclidean giữa các ký hiệu phải đủ lớn (d > 2.0)
    dist_chao_cuu = np.linalg.norm(seq_chao - seq_cuu)
    dist_chao_uong = np.linalg.norm(seq_chao - seq_uong)
    dist_cuu_uong = np.linalg.norm(seq_cuu - seq_uong)

    assert dist_chao_cuu > 2.0, f"Khoảng cách quá nhỏ: {dist_chao_cuu}"
    assert dist_chao_uong > 2.0, f"Khoảng cách quá nhỏ: {dist_chao_uong}"
    assert dist_cuu_uong > 2.0, f"Khoảng cách quá nhỏ: {dist_cuu_uong}"


def test_synthesize_batch():
    subset = TEXTBOOK_SIGNS_DATA[:5]
    batch = synthesize_batch(subset)
    assert batch.shape == (5, TIMESTEPS, FEATURE_DIM)
    assert batch.dtype == np.float32


def test_kinematic_smoothness():
    # Kiểm tra độ trơn tru sinh học: chênh lệch vị trí giữa 2 frame liên tiếp không nhảy đột ngột
    sample_sign = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "chao_ban")
    seq = synthesize_sign_landmarks(sample_sign)

    diffs = np.diff(seq, axis=0)  # (34, 162)
    max_frame_diff = np.max(np.abs(diffs))

    # Tốc độ di chuyển lớn nhất của khớp xương giữa 2 frame không quá 0.25 (mượt mà)
    assert max_frame_diff < 0.25, f"Đột biến chuyển động quá lớn: {max_frame_diff}"
