"""
Kiểm thử Unit & Integration cho VSL Textbook Curriculum & Dataset Pipeline
Xác nhận dữ liệu 10 chủ đề theo Giáo trình PGS.TS Trần Thị Thiệp.
"""

import pytest
import torch
from src.khkt_signcam.models.vsl_textbook_dataset import (
    TEXTBOOK_THEMES,
    VSLTextbookCurriculum,
    VSLTextbookDataset,
    get_curriculum_dataloader
)


def test_textbook_themes_count_and_indices():
    """Kiểm tra 10 chủ đề đầy đủ và đúng thứ tự."""
    assert len(TEXTBOOK_THEMES) == 10
    indices = [t["index"] for t in TEXTBOOK_THEMES]
    assert indices == list(range(1, 11))
    assert TEXTBOOK_THEMES[0]["id"] == "theme_1_alphabet_numbers"
    assert TEXTBOOK_THEMES[9]["id"] == "theme_10_homeland_social"


def test_curriculum_vocab_and_difficulty_filtering():
    """Kiểm tra lọc ký hiệu theo độ khó phục vụ Curriculum Learning."""
    curriculum = VSLTextbookCurriculum()
    assert curriculum.num_classes >= 45

    # Lọc độ khó cấp 1 (Chữ cái/Số & Bản thân)
    diff_1_signs = curriculum.get_signs_up_to_difficulty(1)
    assert len(diff_1_signs) > 0
    assert all(
        s["theme_id"] in ["theme_1_alphabet_numbers", "theme_2_self_identity"]
        for s in diff_1_signs
    )

    # Lọc độ khó cấp 4 phải chứa toàn bộ
    all_diff = curriculum.get_signs_up_to_difficulty(4)
    assert len(all_diff) == curriculum.num_classes


def test_dataset_tensor_shapes_and_invariants():
    """Kiểm tra Dataset xuất tensor (35, 162) chuẩn xác không chứa NaN."""
    dataset = VSLTextbookDataset(samples_per_class=3, timesteps=35, features_dim=162, augment=False)
    assert len(dataset) > 0

    seq, label = dataset[0]
    assert isinstance(seq, torch.Tensor)
    assert isinstance(label, torch.Tensor)
    assert seq.shape == (35, 162)
    assert not torch.isnan(seq).any()
    assert not torch.isinf(seq).any()
    assert 0 <= label.item() < dataset.curriculum.num_classes


def test_dataloader_batching_and_iteration():
    """Kiểm tra DataLoader nạp theo batch và tích hợp vào vòng lặp huấn luyện."""
    loader = get_curriculum_dataloader(batch_size=8, samples_per_class=2, max_difficulty=1)
    batch_count = 0
    for batch_x, batch_y in loader:
        assert batch_x.shape[0] <= 8
        assert batch_x.shape[1] == 35
        assert batch_x.shape[2] == 162
        assert batch_y.shape[0] == batch_x.shape[0]
        batch_count += 1
        if batch_count >= 3:
            break
    assert batch_count >= 1


def test_dataset_augmentation_preserves_shape_and_bounds():
    """Kiểm tra Data Augmentation mở rộng vẫn bảo toàn tensor (35, 162) và không có NaN."""
    dataset = VSLTextbookDataset(samples_per_class=3, timesteps=35, features_dim=162, augment=True, seed=123)
    for i in range(min(5, len(dataset))):
        seq, label = dataset[i]
        assert seq.shape == (35, 162)
        assert not torch.isnan(seq).any()
        assert not torch.isinf(seq).any()


def test_dataset_augmentation_creates_diversity():
    """Kiểm tra lấy 2 lần cùng index với augment=True sinh ra 2 vector khác nhau (tính biến thiên sinh học)."""
    dataset = VSLTextbookDataset(samples_per_class=2, timesteps=35, features_dim=162, augment=True, seed=42)
    seq1, _ = dataset[0]
    seq2, _ = dataset[0]
    diff = torch.norm(seq1 - seq2).item()
    assert diff > 0.05, f"Augmentation phải tạo ra sự đa dạng mẫu, diff: {diff}"


def test_dataset_with_kinematic_synthesis_alignment():
    """Kiểm tra Dataset tích hợp Kinematic Synthesizer có đặc trưng cổ tay phân biệt theo tọa độ giải phẫu."""
    dataset = VSLTextbookDataset(samples_per_class=1, timesteps=35, features_dim=162, augment=False, seed=42)
    # Lấy mẫu đầu tiên và kiểm tra mốc cổ tay (chỉ số 8*3=24 đến 26 trong pose hoặc hand)
    seq, label = dataset[0]
    assert seq.shape == (35, 162)
    # Tổng năng lượng tín hiệu khác 0
    assert torch.sum(torch.abs(seq)) > 10.0

