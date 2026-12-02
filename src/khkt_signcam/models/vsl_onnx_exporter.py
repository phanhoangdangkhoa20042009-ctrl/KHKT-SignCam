"""
VSL ONNX Exporter & INT8 Quantization Pipeline
Xuất mô hình SignNet 2.0 sang định dạng ONNX chuẩn và lượng tử hóa INT8 (Dynamic Quantization)
phục vụ chạy suy luận thời gian thực trên Web SIMD (ONNX Runtime Web) với độ trễ <= 14.5ms.
"""

import os
import logging
from pathlib import Path
from typing import Tuple, Optional
import torch
import onnx
import onnxruntime as ort
from onnxruntime.quantization import quantize_dynamic, QuantType

from ..config import PROJECT_ROOT, PROCESSED_DATA_DIR
from .vsl_signnet2 import SignNet2

logger = logging.getLogger(__name__)

PUBLIC_MODELS_DIR = PROJECT_ROOT / "public" / "models"
DEFAULT_FP32_PATH = PUBLIC_MODELS_DIR / "signnet2_fp32.onnx"
DEFAULT_INT8_PATH = PUBLIC_MODELS_DIR / "signnet2_int8.onnx"


def export_signnet2_to_onnx(
    model: SignNet2,
    output_path: Optional[Path] = None,
    opset_version: int = 17
) -> Path:
    """
    Xuất mô hình SignNet 2.0 sang file ONNX FP32.
    Đầu vào: Tensor (B, 35, 162)
    Đầu ra: logits_coarse (B, 10), logits_fine (B, num_classes)
    """
    if output_path is None:
        output_path = DEFAULT_FP32_PATH

    output_path.parent.mkdir(parents=True, exist_ok=True)
    model.eval()

    dummy_input = torch.randn(1, 35, 162, dtype=torch.float32)

    torch.onnx.export(
        model,
        dummy_input,
        str(output_path),
        export_params=True,
        opset_version=opset_version,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["coarse_output", "fine_output"],
        dynamic_axes={
            "input": {0: "batch_size"},
            "coarse_output": {0: "batch_size"},
            "fine_output": {0: "batch_size"}
        }
    )

    # Kiểm tra tính hợp lệ của file ONNX vừa sinh
    onnx_model = onnx.load(str(output_path))
    onnx.checker.check_model(onnx_model)
    logger.info("Đã xuất thành công mô hình ONNX FP32 tại: %s (Kích thước: %d bytes)",
                output_path, output_path.stat().st_size)
    return output_path


def quantize_signnet2_to_int8(
    fp32_path: Optional[Path] = None,
    output_path: Optional[Path] = None
) -> Path:
    """
    Lượng tử hóa động (Dynamic Quantization) ONNX FP32 -> INT8.
    Giảm kích thước mô hình ~4 lần, tăng tốc suy luận CPU/WASM.
    """
    if fp32_path is None:
        fp32_path = DEFAULT_FP32_PATH
    if output_path is None:
        output_path = DEFAULT_INT8_PATH

    output_path.parent.mkdir(parents=True, exist_ok=True)

    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(output_path),
        weight_type=QuantType.QInt8
    )

    logger.info("Đã lượng tử hóa INT8 thành công tại: %s (Kích thước: %d bytes)",
                output_path, output_path.stat().st_size)
    return output_path


def verify_onnx_inference(
    onnx_path: Path,
    batch_size: int = 1,
    timesteps: int = 35,
    features_dim: int = 162
) -> Tuple[bool, float]:
    """
    Kiểm thử nạp mô hình vào ONNX Runtime và đo đạc độ trễ suy luận (Latency benchmark).
    Trả về: (thành công: bool, độ trễ trung bình ms: float).
    """
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    import time
    import numpy as np

    sample = np.random.randn(batch_size, timesteps, features_dim).astype(np.float32)

    # Warmup
    for _ in range(5):
        _ = session.run(None, {input_name: sample})

    # Benchmark 20 runs
    latencies = []
    for _ in range(20):
        t0 = time.perf_counter()
        outputs = session.run(None, {input_name: sample})
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0)

    avg_ms = float(np.mean(latencies))
    logger.info("Kiểm thử %s: Output count=%d, Latency trung bình=%.2f ms",
                onnx_path.name, len(outputs), avg_ms)
    return True, avg_ms
