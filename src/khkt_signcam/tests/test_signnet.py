"""
Kiểm thử Mô hình Mạng Nơ-ron SignNet (Bi-LSTM + 1D-CNN) và Dataset Pipeline
Cho hệ thống nhận diện thủ ngữ VSL góc nhìn thứ nhất (FPV)
"""

import os
import pytest
import numpy as np
import torch
import torch.nn as nn
from src.khkt_signcam.ml.models.signnet import SignNet
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset


def test_signnet_architecture_forward_pass():
    """Kiểm tra cấu trúc mạng SignNet nhận input (B, 35, 162) và trả về logits (B, 161)"""
    batch_size = 4
    num_classes = 161
    model = SignNet(num_classes=num_classes)
    model.eval()

    dummy_input = torch.randn(batch_size, 35, 162)
    with torch.no_grad():
        output = model(dummy_input)

    assert output.shape == (batch_size, num_classes)
    assert not torch.isnan(output).any()
    assert not torch.isinf(output).any()


def test_signnet_loss_and_backprop():
    """Kiểm tra quá trình tính Loss và Lan truyền ngược (Backpropagation) cập nhật trọng số"""
    model = SignNet(num_classes=161)
    model.train()
    optimizer = torch.optim.Adam(model.parameters(), lr=1e-3)
    criterion = nn.CrossEntropyLoss()

    inputs = torch.randn(2, 35, 162)
    targets = torch.tensor([0, 42], dtype=torch.long)

    optimizer.zero_grad()
    outputs = model(inputs)
    loss = criterion(outputs, targets)
    loss.backward()

    # Kiểm tra gradient đã được tính cho các lớp trọng số
    has_grads = any(p.grad is not None and torch.norm(p.grad) > 0 for p in model.parameters())
    assert has_grads is True
    optimizer.step()


def test_vsl_dataset_loading_and_augmentation():
    """Kiểm tra DataLoader nạp dữ liệu từ npz và áp dụng Data Augmentation chuẩn xác"""
    npz_path = "data/processed/real_vsl_train.npz"
    if not os.path.exists(npz_path):
        pytest.skip(f"Tệp {npz_path} không tồn tại")

    dataset = VSLDataset(npz_path, augment=True)
    assert len(dataset) > 0

    seq, label = dataset[0]
    assert seq.shape == (35, 162)
    assert isinstance(label, (int, np.integer, torch.Tensor))
    assert not torch.isnan(seq).any()


def test_signnet_onnx_export_and_inference(tmp_path):
    """Kiểm tra tính tương thích khi xuất sang định dạng ONNX phục vụ chạy On-Device Web"""
    import onnxruntime as ort

    model = SignNet(num_classes=161)
    model.eval()

    dummy_input = torch.randn(1, 35, 162)
    onnx_path = str(tmp_path / "test_signnet.onnx")

    torch.onnx.export(
        model,
        dummy_input,
        onnx_path,
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )

    assert os.path.exists(onnx_path)

    # Khởi tạo ONNX Runtime session để kiểm tra inference
    session = ort.InferenceSession(onnx_path)
    np_input = dummy_input.numpy()
    ort_outputs = session.run(None, {"landmarks": np_input})

    assert len(ort_outputs) == 1
    assert ort_outputs[0].shape == (1, 161)
