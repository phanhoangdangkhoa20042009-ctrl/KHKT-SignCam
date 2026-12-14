# Đo Hiệu Năng Suy Luận ONNX — `src/khkt_signcam/benchmarks/`

Gói Mẹ đo thông lượng và độ trễ suy luận trên CPU cho các mô hình ONNX (mục tiêu chạy cục bộ mượt 60 FPS).

## Thành phần Con

| Tệp | Chức năng chính |
|---|---|
| `onnx_latency_benchmark.py` | Benchmark thông lượng và latency (ms/frame) cho `SignNet`, `MouthNet`, `AudioNet` và `VisionNet` |
