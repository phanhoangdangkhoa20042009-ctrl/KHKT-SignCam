"""
Bộ Công cụ Đo kiểm Hiệu năng & Tốc độ Suy luận ONNX (ONNX Latency & FPS Benchmark)
Dành cho Dự án KHKT SignCam (Trợ thính & Thị giác máy tính AI)
Đo kiểm chính xác thời gian suy luận (Latency ms), Tốc độ xử lý (FPS) và Mức tiêu thụ bộ nhớ
của cả 4 mô hình nơ-ron trước và sau Lượng tử hóa INT8.
Mục tiêu chuẩn hóa: > 60 FPS (Độ trễ < 16.6ms trên CPU/WASM)
"""

import os
import sys
import time
import json
import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

BENCHMARK_REPORT = "data/processed/inference_benchmark_report.json"

MODEL_SPECS = [
    {
        "name": "SignNet (VSL 161 classes, Dual-View POV/Góc 3)",
        "fp32_path": "data/processed/signnet.onnx",
        "int8_path": "data/processed/signnet_int8.onnx",
        "input_name": "landmarks",
        "input_shape": (1, 35, 162),
        "target_fps": 60,
    },
    {
        "name": "MouthShapeNet (12 Nguyên âm + 6 Khẩu hình)",
        "fp32_path": "data/processed/mouthnet.onnx",
        "int8_path": "data/processed/mouthnet_int8.onnx",
        "input_name": "lip_landmarks",
        "input_shape": (1, 15, 40),
        "target_fps": 60,
    },
    {
        "name": "AudioMelNet (15 Lớp Âm thanh Môi trường & Tiếng khóc)",
        "fp32_path": "data/processed/audionet.onnx",
        "int8_path": "data/processed/audionet_int8.onnx",
        "input_name": "audio_spectrogram",
        "input_shape": (1, 1, 128, 64),
        "target_fps": 60,
    },
    {
        "name": "EssentialVisionNet (Tiền Polymer VN & Đồ vật FPV)",
        "fp32_path": "data/processed/visionnet.onnx",
        "int8_path": "data/processed/visionnet_int8.onnx",
        "input_name": "vision_features",
        "input_shape": (1, 32),
        "target_fps": 60,
    },
]


def benchmark_session(model_path, input_name, input_shape, warmup=30, runs=100):
    """Đo kiểm latency P50, P90, P99 và FPS của một phiên ONNX Runtime"""
    if not os.path.exists(model_path):
        return None

    opts = ort.SessionOptions()
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    opts.intra_op_num_threads = 1  # Đo kiểm trên 1 luồng CPU khắt khe nhất

    session = ort.InferenceSession(model_path, sess_options=opts, providers=["CPUExecutionProvider"])
    dummy_input = np.random.randn(*input_shape).astype(np.float32)

    # Warmup
    for _ in range(warmup):
        session.run(None, {input_name: dummy_input})

    # Benchmark runs
    latencies = []
    for _ in range(runs):
        t0 = time.perf_counter()
        session.run(None, {input_name: dummy_input})
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0)  # ms

    latencies = np.array(latencies)
    mean_lat = float(np.mean(latencies))
    std_lat = float(np.std(latencies))
    p50 = float(np.percentile(latencies, 50))
    p90 = float(np.percentile(latencies, 90))
    p99 = float(np.percentile(latencies, 99))
    fps = float(1000.0 / mean_lat) if mean_lat > 0 else 0.0

    file_size_kb = round(os.path.getsize(model_path) / 1024.0, 1)

    return {
        "file_size_kb": file_size_kb,
        "mean_latency_ms": round(mean_lat, 2),
        "std_latency_ms": round(std_lat, 2),
        "p50_latency_ms": round(p50, 2),
        "p90_latency_ms": round(p90, 2),
        "p99_latency_ms": round(p99, 2),
        "fps_throughput": round(fps, 1),
    }


def run_full_benchmark():
    print("=================================================================")
    print("   BỘ ĐO KIỂM HIỆU NĂNG TỐC ĐỘ ONNX RUNTIME (KHKT SIGNCAM)")
    print("=================================================================")
    results = {}

    for spec in MODEL_SPECS:
        name = spec["name"]
        print(f"\n--> Đang đo kiểm: {name}")

        fp32_res = benchmark_session(spec["fp32_path"], spec["input_name"], spec["input_shape"])
        int8_res = benchmark_session(spec["int8_path"], spec["input_name"], spec["input_shape"])

        if fp32_res:
            print(f"   [FP32] Size: {fp32_res['file_size_kb']} KB | Latency: {fp32_res['mean_latency_ms']} ms | FPS: {fp32_res['fps_throughput']}")
        if int8_res:
            speedup = round((fp32_res["mean_latency_ms"] / int8_res["mean_latency_ms"]), 2) if fp32_res else 1.0
            print(f"   [INT8] Size: {int8_res['file_size_kb']} KB | Latency: {int8_res['mean_latency_ms']} ms | FPS: {int8_res['fps_throughput']} (Tăng tốc {speedup}x)")

        meets_target = (int8_res["fps_throughput"] >= spec["target_fps"]) if int8_res else False

        results[name] = {
            "target_fps": spec["target_fps"],
            "meets_target": meets_target,
            "fp32": fp32_res,
            "int8": int8_res,
        }

    report = {
        "benchmark_title": "Báo cáo Thực nghiệm Hiệu năng & Tốc độ Suy luận ONNX Runtime 60 FPS",
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "hardware_environment": {
            "platform": sys.platform,
            "execution_threads": 1,
            "provider": "CPUExecutionProvider",
        },
        "models": results,
    }

    os.makedirs(os.path.dirname(BENCHMARK_REPORT), exist_ok=True)
    with open(BENCHMARK_REPORT, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"\n Đã xuất báo cáo hiệu năng khoa học tại: {BENCHMARK_REPORT}")
    return report


if __name__ == "__main__":
    run_full_benchmark()
