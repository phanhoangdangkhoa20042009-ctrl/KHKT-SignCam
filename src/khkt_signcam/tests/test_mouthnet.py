"""
Kiểm thử Mô hình Mạng Nơ-ron MouthShapeNet (1D-CNN + Bi-GRU + Attention)
Phục vụ nhận diện khuôn miệng và âm vị phát âm tiếng Việt
"""

import os
import pytest
import torch
import torch.nn as nn
from src.khkt_signcam.ml.models.mouthnet import MouthShapeNet


def test_mouthnet_architecture_forward():
    """Kiểm tra cấu trúc mạng MouthShapeNet nhận input (B, 15, 40) và trả về dual heads (B, 12) và (B, 6)"""
    batch_size = 4
    model = MouthShapeNet(num_vowels=12, num_shapes=6)
    model.eval()

    dummy_input = torch.randn(batch_size, 15, 40)
    with torch.no_grad():
        vowel_logits, shape_logits = model(dummy_input)

    assert vowel_logits.shape == (batch_size, 12)
    assert shape_logits.shape == (batch_size, 6)
    assert not torch.isnan(vowel_logits).any()
    assert not torch.isnan(shape_logits).any()


def test_mouthnet_backward_step():
    """Kiểm tra quá trình tính Loss đa nhiệm và lan truyền ngược cập nhật gradient"""
    model = MouthShapeNet(num_vowels=12, num_shapes=6)
    model.train()
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    crit_vowel = nn.CrossEntropyLoss()
    crit_shape = nn.CrossEntropyLoss()

    inputs = torch.randn(2, 15, 40)
    target_vowel = torch.tensor([0, 5], dtype=torch.long)
    target_shape = torch.tensor([1, 3], dtype=torch.long)

    optimizer.zero_grad()
    v_out, s_out = model(inputs)
    loss = crit_vowel(v_out, target_vowel) + 0.5 * crit_shape(s_out, target_shape)
    loss.backward()

    has_grads = any(p.grad is not None and torch.norm(p.grad) > 0 for p in model.parameters())
    assert has_grads is True
    optimizer.step()


def test_mouthnet_onnx_export(tmp_path):
    """Kiểm tra xuất ONNX mô hình MouthShapeNet thành công"""
    model = MouthShapeNet()
    model.eval()
    dummy_input = torch.randn(1, 15, 40)
    onnx_file = os.path.join(tmp_path, "mouthnet_test.onnx")

    torch.onnx.export(
        model,
        dummy_input,
        onnx_file,
        input_names=["lip_landmarks"],
        output_names=["vowel_logits", "shape_logits"],
        dynamic_axes={"lip_landmarks": {0: "batch_size"}, "vowel_logits": {0: "batch_size"}, "shape_logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )

    assert os.path.exists(onnx_file)
    assert os.path.getsize(onnx_file) > 10000
