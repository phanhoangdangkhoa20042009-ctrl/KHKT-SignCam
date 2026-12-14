"""
VSL ONNX Exporter, INT8 Quantization & Paired Manifest Pipeline
Xuất mô hình SignNet / SignNet 2.0 sang định dạng ONNX FP32 tự chứa, lượng tử hóa INT8,
kiểm chứng tương đương số học PyTorch vs ONNXRuntime (`max_abs_diff < 1e-3`), và ghi
paired manifest JSON cho Web Runtime (`SignNetInference`).
"""

from __future__ import annotations

import copy
import json
import logging
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from onnxruntime.quantization import QuantType, quantize_dynamic

from ..config import PROJECT_ROOT
from .vsl_signnet2 import SignNet2

logger = logging.getLogger(__name__)

PUBLIC_MODELS_DIR = PROJECT_ROOT / "public" / "models"
DEFAULT_FP32_PATH = PUBLIC_MODELS_DIR / "signnet2_fp32.onnx"
DEFAULT_INT8_PATH = PUBLIC_MODELS_DIR / "signnet2_int8.onnx"
DEFAULT_VSL_FP32_PATH = PUBLIC_MODELS_DIR / "signnet_vsl_fp32.onnx"
DEFAULT_VSL_INT8_PATH = PUBLIC_MODELS_DIR / "signnet_vsl_int8.onnx"
DEFAULT_VSL_MANIFEST_PATH = PUBLIC_MODELS_DIR / "signnet_vsl_manifest.json"


def _make_self_contained_onnx(onnx_path: Path) -> None:
    """Đảm bảo tệp ONNX tự chứa hoàn toàn trọng số (không để lại tệp `.onnx.data`)."""
    loaded = onnx.load(str(onnx_path), load_external_data=True)
    onnx.save_model(loaded, str(onnx_path), save_as_external_data=False)
    ext_data = Path(f"{onnx_path}.data")
    if ext_data.exists():
        ext_data.unlink(missing_ok=True)
    onnx.checker.check_model(onnx.load(str(onnx_path)))


def export_signnet_to_onnx(
    model: nn.Module,
    output_path: Optional[Path] = None,
    input_name: str = "landmarks",
    output_name: str = "logits",
    seq_len: int = 35,
    feature_dim: int = 162,
    opset_version: int = 14,
) -> Path:
    """
    Xuất mô hình SignNet (single-head logits) sang ONNX FP32 tự chứa với dynamic batch_size.
    Đầu vào: Tensor (B, seq_len, feature_dim)
    Đầu ra: logits (B, num_classes)
    """
    out_path = Path(output_path) if output_path is not None else DEFAULT_VSL_FP32_PATH
    out_path.parent.mkdir(parents=True, exist_ok=True)

    model_cpu = copy.deepcopy(model).to("cpu").eval()
    dummy_input = torch.randn(1, seq_len, feature_dim, dtype=torch.float32)

    torch.onnx.export(
        model_cpu,
        dummy_input,
        str(out_path),
        export_params=True,
        opset_version=opset_version,
        do_constant_folding=True,
        input_names=[input_name],
        output_names=[output_name],
        dynamic_axes={
            input_name: {0: "batch_size"},
            output_name: {0: "batch_size"},
        },
        dynamo=False,
    )
    _make_self_contained_onnx(out_path)
    logger.info(
        "Đã xuất thành công SignNet ONNX FP32 tại: %s (Kích thước: %d bytes)",
        out_path,
        out_path.stat().st_size,
    )
    return out_path


def export_signnet2_to_onnx(
    model: SignNet2,
    output_path: Optional[Path] = None,
    opset_version: int = 17,
) -> Path:
    """
    Xuất mô hình SignNet 2.0 sang file ONNX FP32 tự chứa.
    Đầu vào: Tensor (B, 35, 162)
    Đầu ra: logits_coarse (B, 10), logits_fine (B, num_classes)
    """
    out_path = Path(output_path) if output_path is not None else DEFAULT_FP32_PATH
    out_path.parent.mkdir(parents=True, exist_ok=True)
    model_cpu = copy.deepcopy(model).to("cpu").eval()

    dummy_input = torch.randn(1, 35, 162, dtype=torch.float32)

    torch.onnx.export(
        model_cpu,
        dummy_input,
        str(out_path),
        export_params=True,
        opset_version=opset_version,
        do_constant_folding=True,
        input_names=["input"],
        output_names=["coarse_output", "fine_output"],
        dynamic_axes={
            "input": {0: "batch_size"},
            "coarse_output": {0: "batch_size"},
            "fine_output": {0: "batch_size"},
        },
        dynamo=False,
    )

    _make_self_contained_onnx(out_path)
    logger.info(
        "Đã xuất thành công mô hình ONNX FP32 tại: %s (Kích thước: %d bytes)",
        out_path,
        out_path.stat().st_size,
    )
    return out_path


def quantize_onnx_to_int8(
    fp32_path: Path,
    output_path: Path,
) -> Path:
    """
    Lượng tử hóa động (Dynamic Quantization) ONNX FP32 -> INT8.
    """
    fp32_p = Path(fp32_path)
    out_p = Path(output_path)
    out_p.parent.mkdir(parents=True, exist_ok=True)

    quantize_dynamic(
        model_input=str(fp32_p),
        model_output=str(out_p),
        weight_type=QuantType.QInt8,
    )
    logger.info(
        "Đã lượng tử hóa INT8 thành công tại: %s (Kích thước: %d bytes)",
        out_p,
        out_p.stat().st_size,
    )
    return out_p


def quantize_signnet2_to_int8(
    fp32_path: Optional[Path] = None,
    output_path: Optional[Path] = None,
) -> Path:
    """
    Lượng tử hóa động (Dynamic Quantization) SignNet 2.0 ONNX FP32 -> INT8.
    Giảm kích thước mô hình ~4 lần, tăng tốc suy luận CPU/WASM.
    """
    return quantize_onnx_to_int8(
        fp32_path=Path(fp32_path) if fp32_path is not None else DEFAULT_FP32_PATH,
        output_path=Path(output_path) if output_path is not None else DEFAULT_INT8_PATH,
    )


def verify_pytorch_onnx_parity(
    model: nn.Module,
    onnx_path: Path,
    sample_input: Optional[np.ndarray] = None,
    max_abs_tol: float = 1e-3,
    input_name: Optional[str] = None,
    output_index: Optional[int] = None,
    strict: bool = True,
) -> Dict[str, Any]:
    """
    Kiểm chứng tương đương số học giữa PyTorch và ONNX Runtime (`max_abs_diff < max_abs_tol`).
    Hỗ trợ cả mô hình 1 đầu ra (SignNet) lẫn đa đầu ra (SignNet2).
    """
    model_cpu = copy.deepcopy(model).to("cpu").eval()
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    resolved_input_name = input_name or sess.get_inputs()[0].name

    if sample_input is None:
        rng = np.random.default_rng(42)
        x_np = rng.standard_normal((4, 35, 162)).astype(np.float32)
    else:
        x_np = np.asarray(sample_input, dtype=np.float32)

    def _run_pt(arr: np.ndarray) -> np.ndarray:
        with torch.no_grad():
            out = model_cpu(torch.from_numpy(arr))
        if isinstance(out, (tuple, list)):
            idx = -1 if output_index is None else output_index
            return out[idx].cpu().numpy()
        return out.cpu().numpy()

    def _run_ort(arr: np.ndarray) -> np.ndarray:
        outs = sess.run(None, {resolved_input_name: arr})
        if len(outs) > 1:
            idx = -1 if output_index is None else output_index
            return np.asarray(outs[idx], dtype=np.float32)
        return np.asarray(outs[0], dtype=np.float32)

    pt_one = _run_pt(x_np[:1])
    ort_one = _run_ort(x_np[:1])
    batch1_max_diff = float(np.max(np.abs(pt_one - ort_one)))

    pt_chunks: List[np.ndarray] = []
    ort_chunks: List[np.ndarray] = []
    for i in range(0, len(x_np), 64):
        xb = x_np[i : i + 64]
        pt_chunks.append(_run_pt(xb))
        ort_chunks.append(_run_ort(xb))

    pt_all = np.concatenate(pt_chunks, axis=0)
    ort_all = np.concatenate(ort_chunks, axis=0)

    abs_diff = np.abs(pt_all - ort_all)
    max_abs_diff = float(np.max(abs_diff))
    mean_abs_diff = float(np.mean(abs_diff))
    argmax_match_rate = float(np.mean(np.argmax(pt_all, axis=1) == np.argmax(ort_all, axis=1)) * 100.0)

    pt_flat = pt_all.reshape(-1)
    ort_flat = ort_all.reshape(-1)
    denom = float(np.linalg.norm(pt_flat) * np.linalg.norm(ort_flat)) + 1e-8
    cosine_similarity = float(np.dot(pt_flat, ort_flat) / denom)

    passed = bool(max_abs_diff < max_abs_tol and batch1_max_diff < max_abs_tol)
    result = {
        "onnx_path": str(onnx_path),
        "input_name": resolved_input_name,
        "batch1_max_abs_diff": batch1_max_diff,
        "max_abs_diff": max_abs_diff,
        "mean_abs_diff": mean_abs_diff,
        "cosine_similarity": round(cosine_similarity, 6),
        "argmax_match_rate": round(argmax_match_rate, 2),
        "tolerance": float(max_abs_tol),
        "num_samples_checked": int(len(x_np)),
        "passed": passed,
    }
    if strict and not passed:
        raise RuntimeError(
            f"PyTorch vs ONNX parity FAILED ({onnx_path}): max_abs_diff={max_abs_diff:.6g} >= {max_abs_tol}, "
            f"batch1_max_abs_diff={batch1_max_diff:.6g}"
        )
    return result


def write_onnx_model_manifest(
    manifest_path: Path,
    model_path: str,
    labels: Sequence[str],
    input_name: str = "landmarks",
    output_name: str = "logits",
    feature_dim: int = 162,
    seq_len: int = 35,
    feature_layout: str = "observer_162",
    labels_vi: Optional[Dict[str, str]] = None,
    extra: Optional[Dict[str, Any]] = None,
) -> Path:
    """
    Ghi tệp manifest JSON ghép cặp với mô hình ONNX để `SignNetInference` trên Web nạp đúng
    bảng nhãn, tên tensor I/O và layout đặc trưng (chống lệch bảng nhãn SignNet / SignNet 2.0).
    """
    out_path = Path(manifest_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)

    payload: Dict[str, Any] = {
        "modelPath": str(model_path),
        "inputName": str(input_name),
        "outputName": str(output_name),
        "featureDim": int(feature_dim),
        "seqLen": int(seq_len),
        "featureLayout": str(feature_layout),
        "numClasses": len(labels),
        "labels": list(labels),
    }
    if labels_vi is not None:
        payload["labelsVi"] = dict(labels_vi)
    if extra:
        payload.update(extra)

    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info("Đã ghi paired ONNX manifest tại: %s (%d labels)", out_path, len(labels))
    return out_path


def export_signnet_bundle(
    model: nn.Module,
    labels: Sequence[str],
    fp32_path: Path = DEFAULT_VSL_FP32_PATH,
    int8_path: Path = DEFAULT_VSL_INT8_PATH,
    manifest_path: Path = DEFAULT_VSL_MANIFEST_PATH,
    web_model_path: Optional[str] = None,
    labels_vi: Optional[Dict[str, str]] = None,
    sample_input: Optional[np.ndarray] = None,
    input_name: str = "landmarks",
    output_name: str = "logits",
    feature_dim: int = 162,
    seq_len: int = 35,
    feature_layout: str = "observer_162",
    max_abs_tol: float = 1e-3,
    extra_manifest_fields: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Xuất trọn bộ sản phẩm suy luận Web:
    1. ONNX FP32 tự chứa + kiểm chứng PyTorch vs ONNXRuntime parity (`max_abs_diff < 1e-3`).
    2. ONNX INT8 (Dynamic Quantized) + đo latency & cosine consistency vs PyTorch.
    3. Paired manifest JSON (`public/models/signnet_vsl_manifest.json`).
    """
    exported_fp32 = export_signnet_to_onnx(
        model=model,
        output_path=fp32_path,
        input_name=input_name,
        output_name=output_name,
        seq_len=seq_len,
        feature_dim=feature_dim,
    )
    fp32_parity = verify_pytorch_onnx_parity(
        model=model,
        onnx_path=exported_fp32,
        sample_input=sample_input,
        max_abs_tol=max_abs_tol,
        input_name=input_name,
        strict=True,
    )

    exported_int8 = quantize_onnx_to_int8(exported_fp32, int8_path)
    ok_fp32, latency_fp32 = verify_onnx_inference(exported_fp32, timesteps=seq_len, features_dim=feature_dim)
    ok_int8, latency_int8 = verify_onnx_inference(exported_int8, timesteps=seq_len, features_dim=feature_dim)
    int8_parity = verify_pytorch_onnx_parity(
        model=model,
        onnx_path=exported_int8,
        sample_input=sample_input,
        max_abs_tol=max_abs_tol,
        input_name=input_name,
        strict=False,
    )

    resolved_web_path = web_model_path or f"/models/{exported_int8.name}"
    extra: Dict[str, Any] = {
        "fp32ModelPath": f"/models/{exported_fp32.name}",
        "fp32SizeBytes": int(exported_fp32.stat().st_size),
        "int8SizeBytes": int(exported_int8.stat().st_size),
        "fp32LatencyMs": round(latency_fp32, 2),
        "int8LatencyMs": round(latency_int8, 2),
        "fp32Parity": fp32_parity,
        "int8Consistency": {
            "cosine_similarity": int8_parity["cosine_similarity"],
            "argmax_match_rate": int8_parity["argmax_match_rate"],
            "max_abs_diff": int8_parity["max_abs_diff"],
        },
    }
    if extra_manifest_fields:
        extra.update(extra_manifest_fields)

    written_manifest = write_onnx_model_manifest(
        manifest_path=manifest_path,
        model_path=resolved_web_path,
        labels=labels,
        input_name=input_name,
        output_name=output_name,
        feature_dim=feature_dim,
        seq_len=seq_len,
        feature_layout=feature_layout,
        labels_vi=labels_vi,
        extra=extra,
    )
    return {
        "fp32_path": str(exported_fp32),
        "int8_path": str(exported_int8),
        "manifest_path": str(written_manifest),
        "fp32_ok": ok_fp32,
        "int8_ok": ok_int8,
        "fp32_latency_ms": round(latency_fp32, 2),
        "int8_latency_ms": round(latency_int8, 2),
        "fp32_parity": fp32_parity,
        "int8_parity": int8_parity,
    }


def verify_onnx_inference(
    onnx_path: Path,
    batch_size: int = 1,
    timesteps: int = 35,
    features_dim: int = 162,
) -> Tuple[bool, float]:
    """
    Kiểm thử nạp mô hình vào ONNX Runtime và đo đạc độ trễ suy luận (Latency benchmark).
    Trả về: (thành công: bool, độ trễ trung bình ms: float).
    """
    session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    input_name = session.get_inputs()[0].name

    sample = np.random.randn(batch_size, timesteps, features_dim).astype(np.float32)

    # Warmup
    for _ in range(5):
        _ = session.run(None, {input_name: sample})

    # Benchmark 20 runs
    latencies: List[float] = []
    for _ in range(20):
        t0 = time.perf_counter()
        outputs = session.run(None, {input_name: sample})
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0)

    avg_ms = float(np.mean(latencies))
    logger.info(
        "Kiểm thử %s: Output count=%d, Latency trung bình=%.2f ms",
        Path(onnx_path).name,
        len(outputs),
        avg_ms,
    )
    return True, avg_ms
