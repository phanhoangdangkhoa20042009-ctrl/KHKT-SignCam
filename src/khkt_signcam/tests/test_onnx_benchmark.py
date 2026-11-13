"""
Kiểm thử Bộ Đo kiểm Hiệu năng ONNX Runtime (Latency & Throughput Verification)
Đảm bảo tất cả mô hình nơ-ron đều đạt chỉ tiêu thời gian thực (> 60 FPS / Latency < 16.6ms)
"""

import os
import pytest
from src.khkt_signcam.benchmarks.onnx_latency_benchmark import benchmark_session, MODEL_SPECS


def test_signnet_benchmark_throughput():
    """Kiểm tra mô hình SignNet đạt trên 60 FPS trên 1 thread CPU"""
    spec = MODEL_SPECS[0]
    res = benchmark_session(spec["int8_path"], spec["input_name"], spec["input_shape"], warmup=5, runs=20)
    assert res is not None
    assert res["mean_latency_ms"] < 16.6  # < 16.6ms là điều kiện cần cho 60 FPS
    assert res["fps_throughput"] >= 60.0


def test_mouthnet_benchmark_throughput():
    """Kiểm tra mô hình MouthShapeNet đạt trên 60 FPS trên 1 thread CPU"""
    spec = MODEL_SPECS[1]
    res = benchmark_session(spec["int8_path"], spec["input_name"], spec["input_shape"], warmup=5, runs=20)
    assert res is not None
    assert res["mean_latency_ms"] < 16.6
    assert res["fps_throughput"] >= 60.0


def test_audionet_benchmark_throughput():
    """Kiểm tra mô hình AudioMelNet đạt trên 60 FPS trên 1 thread CPU"""
    spec = MODEL_SPECS[2]
    res = benchmark_session(spec["int8_path"], spec["input_name"], spec["input_shape"], warmup=5, runs=20)
    assert res is not None
    assert res["mean_latency_ms"] < 16.6
    assert res["fps_throughput"] >= 60.0


def test_visionnet_benchmark_throughput():
    """Kiểm tra mô hình EssentialVisionNet đạt trên 60 FPS trên 1 thread CPU"""
    spec = MODEL_SPECS[3]
    res = benchmark_session(spec["int8_path"], spec["input_name"], spec["input_shape"], warmup=5, runs=20)
    assert res is not None
    assert res["mean_latency_ms"] < 16.6
    assert res["fps_throughput"] >= 60.0
