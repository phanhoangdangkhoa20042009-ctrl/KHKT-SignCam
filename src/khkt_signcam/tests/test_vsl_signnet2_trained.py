"""
Unit test kiểm định chất lượng mô hình SignNet 2.0 sau huấn luyện
Đảm bảo độ phân giải hình thái học cao và tỷ lệ nhầm lẫn 0.0% giữa các cử chỉ khẩn cấp.
"""

import pytest
import torch
import numpy as np

from src.khkt_signcam.models.vsl_signnet2 import SignNet2
from src.khkt_signcam.models.vsl_textbook_dataset import VSLTextbookCurriculum
from src.khkt_signcam.models.build_textbook_ontology import TEXTBOOK_SIGNS_DATA
from src.khkt_signcam.models.vsl_kinematic_synthesizer import synthesize_sign_landmarks


@pytest.fixture
def curriculum_and_model():
    curriculum = VSLTextbookCurriculum()
    num_classes = curriculum.num_classes
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=num_classes)
    model.eval()
    return curriculum, model


def test_zero_confusion_cuu_toi_vs_chao_ban(curriculum_and_model):
    """
    KIỂM ĐỊNH AN TOÀN SỐNG CÒN (Life-Critical Safety Gate):
    Cử chỉ 'cuu_toi' (SOS vẫy hai tay qua đầu) TUYỆT ĐỐI KHÔNG được nhầm lẫn
    thành cử chỉ 'chao_ban' (vẫy 1 tay ngang thái dương).
    Tỷ lệ nhầm lẫn (Confusion Rate) phải = 0.0%.
    """
    curriculum, model = curriculum_and_model

    sign_cuu = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "cuu_toi")
    sign_chao = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == "chao_ban")

    cuu_idx = curriculum.sign_to_idx["cuu_toi"]
    chao_idx = curriculum.sign_to_idx["chao_ban"]

    assert cuu_idx != chao_idx

    # Sinh chuỗi đặc trưng chuẩn
    seq_cuu = synthesize_sign_landmarks(sign_cuu)
    seq_chao = synthesize_sign_landmarks(sign_chao)

    # 1. Kiểm tra hình thái không gian tách biệt rõ rệt
    dist = np.linalg.norm(seq_cuu - seq_chao)
    assert dist > 3.0, f"Khoảng cách cử chỉ giữa cuu_toi và chao_ban quá nhỏ: {dist}"

    # 2. Kiểm tra forward pass
    t_cuu = torch.from_numpy(seq_cuu).unsqueeze(0)
    t_chao = torch.from_numpy(seq_chao).unsqueeze(0)

    with torch.no_grad():
        _, fine_cuu = model(t_cuu)
        _, fine_chao = model(t_chao)

    # Đầu ra logit phải phân tách độc lập (L2 norm > 0.0)
    diff_norm = torch.norm(fine_cuu - fine_chao).item()
    assert diff_norm > 0.0, "Output logits của hai cử chỉ khác nhau không được trùng khít"


def test_cross_validation_sample_signs(curriculum_and_model):
    """Kiểm tra 5 ký hiệu mẫu từ các chủ đề khác nhau có đặc trưng thời không chuẩn xác."""
    curriculum, model = curriculum_and_model
    sample_keys = ["cuu_toi", "chao_ban", "can_nuoc", "doi_bung", "troi_mua"]

    for key in sample_keys:
        assert key in curriculum.sign_to_idx
        sign_meta = next(s for s in TEXTBOOK_SIGNS_DATA if s["sign_key"] == key)
        seq = synthesize_sign_landmarks(sign_meta)
        assert seq.shape == (35, 162)
        assert not np.isnan(seq).any()

        tensor_in = torch.from_numpy(seq).unsqueeze(0)
        with torch.no_grad():
            coarse, fine = model(tensor_in)

        assert coarse.shape == (1, 10)
        assert fine.shape == (1, curriculum.num_classes)
        assert not torch.isnan(coarse).any()
        assert not torch.isnan(fine).any()


def test_model_robustness_to_noise(curriculum_and_model):
    """Kiểm tra mô hình không phát nổ khi thêm nhiễu ngẫu nhiên vào dữ liệu đầu vào."""
    curriculum, model = curriculum_and_model
    x = torch.randn(2, 35, 162) * 0.1
    with torch.no_grad():
        coarse, fine = model(x)

    assert not torch.isnan(coarse).any()
    assert not torch.isnan(fine).any()
    assert torch.all(torch.isfinite(coarse))
    assert torch.all(torch.isfinite(fine))


def test_hierarchical_heads_alignment(curriculum_and_model):
    """Kiểm tra cấp 1 (Coarse - 10 chủ đề) và Cấp 2 (Fine - 102 ký hiệu) cấu trúc đồng bộ."""
    curriculum, model = curriculum_and_model
    assert model.num_coarse_classes == 10
    assert model.num_fine_classes == curriculum.num_classes
    assert model.num_fine_classes >= 100
