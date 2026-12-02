"""
Unit test kiểm thử xuất mô hình SignNet 2.0 sang ONNX và lượng tử hóa INT8
"""

import pytest
import numpy as np
import torch
import onnx
import onnxruntime as ort
from src.khkt_signcam.models.vsl_signnet2 import SignNet2
from src.khkt_signcam.models.vsl_onnx_exporter import (
    export_signnet2_to_onnx,
    quantize_signnet2_to_int8,
    verify_onnx_inference
)


def test_export_and_quantize_pipeline(tmp_path):
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    model.eval()

    fp32_path = tmp_path / "test_signnet2_fp32.onnx"
    int8_path = tmp_path / "test_signnet2_int8.onnx"

    # 1. Xuất FP32
    exported_fp32 = export_signnet2_to_onnx(model, output_path=fp32_path)
    assert exported_fp32.exists()
    assert exported_fp32.stat().st_size > 10_000  # Graph file > 10KB

    # 2. Kiểm tra ONNX model
    onnx_m = onnx.load(str(exported_fp32))
    onnx.checker.check_model(onnx_m)

    # 3. Lượng tử hóa INT8
    exported_int8 = quantize_signnet2_to_int8(fp32_path=exported_fp32, output_path=int8_path)
    assert exported_int8.exists()
    assert exported_int8.stat().st_size > 500_000  # Mô hình INT8 chứa trọng số đầy đủ > 500KB
    assert exported_int8.stat().st_size < 3_000_000  # < 3MB (ngân sách bộ nhớ trình duyệt)

    # 4. Kiểm thử suy luận với ONNX Runtime
    ok_fp32, latency_fp32 = verify_onnx_inference(exported_fp32)
    assert ok_fp32 is True

    ok_int8, latency_int8 = verify_onnx_inference(exported_int8)
    assert ok_int8 is True
    # Độ trễ suy luận trên CPU đơn luồng thường < 25ms, đáp ứng mục tiêu thời gian thực
    assert latency_int8 < 25.0, f"Độ trễ {latency_int8:.2f}ms vượt quá 25ms"


def test_fp32_vs_int8_output_consistency(tmp_path):
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=56)
    model.eval()

    fp32_path = tmp_path / "signnet_fp32.onnx"
    int8_path = tmp_path / "signnet_int8.onnx"
    export_signnet2_to_onnx(model, fp32_path)
    quantize_signnet2_to_int8(fp32_path, int8_path)

    sess_fp32 = ort.InferenceSession(str(fp32_path), providers=["CPUExecutionProvider"])
    sess_int8 = ort.InferenceSession(str(int8_path), providers=["CPUExecutionProvider"])

    sample = np.random.randn(1, 35, 162).astype(np.float32)
    input_name = sess_fp32.get_inputs()[0].name

    out_fp32 = sess_fp32.run(None, {input_name: sample})
    out_int8 = sess_int8.run(None, {input_name: sample})

    # So sánh cosine similarity của vector phân loại giữa FP32 và INT8
    coarse_fp32 = out_fp32[0].flatten()
    coarse_int8 = out_int8[0].flatten()

    cos_sim = np.dot(coarse_fp32, coarse_int8) / (np.linalg.norm(coarse_fp32) * np.linalg.norm(coarse_int8) + 1e-8)
    assert cos_sim > 0.92, f"Độ đồng thuận giữa FP32 và INT8 quá thấp: {cos_sim:.4f}"
