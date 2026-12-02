"""
Unit test kiểm thử mô hình SignNet 2.0 PyTorch Lightning Module
"""

import pytest
import torch
from src.khkt_signcam.models.vsl_signnet2 import SignNet2


def test_signnet2_forward_shape():
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    model.eval()

    # Batch test: 4 mẫu, 35 timesteps, 162 features
    x = torch.randn(4, 35, 162)
    with torch.no_grad():
        logits_coarse, logits_fine = model(x)

    assert logits_coarse.shape == (4, 10), f"Coarse logits shape sai: {logits_coarse.shape}"
    assert logits_fine.shape == (4, 56), f"Fine logits shape sai: {logits_fine.shape}"
    assert not torch.isnan(logits_coarse).any()
    assert not torch.isnan(logits_fine).any()


def test_signnet2_parameter_count_budget():
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    total_params = sum(p.numel() for p in model.parameters() if p.requires_grad)

    # Đảm bảo nhẹ hơn 2 triệu tham số để chạy mượt mà trên Edge WebAssembly / Mobile
    assert total_params < 2_000_000, f"Mô hình quá nặng ({total_params} tham số > 2,000,000)"
    assert total_params > 100_000, f"Mô hình quá nhỏ ({total_params} tham số)"


def test_signnet2_gradient_flow():
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    model.train()

    x = torch.randn(2, 35, 162)
    y_coarse = torch.tensor([1, 4], dtype=torch.long)
    y_fine = torch.tensor([5, 20], dtype=torch.long)

    logits_coarse, logits_fine = model(x)
    loss = torch.nn.functional.cross_entropy(logits_coarse, y_coarse) + \
           torch.nn.functional.cross_entropy(logits_fine, y_fine)

    loss.backward()

    # Kiểm tra gradient các tầng chính không bị None và không bị NaN
    for name, param in model.named_parameters():
        if param.requires_grad:
            assert param.grad is not None, f"Gradient tại {name} là None"
            assert not torch.isnan(param.grad).any(), f"Gradient tại {name} chứa NaN"


def test_signnet2_training_step():
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    batch = (torch.randn(3, 35, 162), torch.tensor([0, 1, 2], dtype=torch.long))

    loss = model.training_step(batch, batch_idx=0)
    assert isinstance(loss, torch.Tensor)
    assert loss.dim() == 0  # scalar
    assert not torch.isnan(loss)


def test_signnet2_single_sample_inference():
    # Phục vụ cho WebAssembly / ONNX runtime: batch_size = 1
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    model.eval()

    single_x = torch.randn(1, 35, 162)
    with torch.no_grad():
        c_out, f_out = model(single_x)

    assert c_out.shape == (1, 10)
    assert f_out.shape == (1, 56)
