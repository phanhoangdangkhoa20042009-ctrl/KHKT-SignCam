# Backend ML & Data Science — `src/khkt_signcam/`

Gói Python trung tâm (tuân chuẩn Cookiecutter Data Science) phụ trách toàn bộ pipeline dữ liệu, trích xuất đặc trưng, huấn luyện mô hình AI ngoại tuyến, xuất ONNX và kiểm thử hồi quy cho **KHKT SignCam**.

## Cấu trúc Cha → Mẹ → Con

| Thư mục / Tệp | Vai trò chính |
|---|---|
| `config.py` | Đường dẫn chuẩn dự án (`RAW_DATA_DIR`, `PROCESSED_DATA_DIR`, `MODELS_DIR`) và siêu tham số cố định |
| [`data/`](./data/README.md) | Thu thập, chuẩn hóa dataset VSL thật/trực tuyến và trích xuất landmark MediaPipe từ video |
| [`features/`](./features/README.md) | Trích xuất đặc trưng hình học 162 chiều và gom cụm quỹ đạo cử chỉ bằng DTW/DBA |
| [`ml/`](./ml/README.md) | Kiến trúc mạng PyTorch (`SignNet`, `MouthNet`, `AudioNet`, `VisionNet`), PyTorch Lightning, huấn luyện liên tục & backtest |
| [`models/`](./models/README.md) | Ontology giáo trình VSL (`ontology/`), Dual-Engine, bộ tổng hợp động học, ngữ pháp FST, huấn luyện chuyên biệt và xuất ONNX |
| [`video/`](./video/README.md) | Pipeline luồng video đa luồng và camera 1080p tốc độ cao cho nhận diện thời gian thực |
| [`benchmarks/`](./benchmarks/README.md) | Đo độ trễ suy luận ONNX (FP32 / INT8) cho 4 mô hình lõi |
| [`tests/`](./tests/README.md) | Bộ kiểm thử `pytest` (29 tệp) kiểm định toàn bộ pipeline ML, Ontology và an toàn SOS |
| `utils/` | Tiện ích hỗ trợ tính toán độ tương đồng tư thế (`pose_affinity.py`) |

## Lệnh kiểm thử nhanh

```bash
.\.venv\Scripts\python.exe -m pytest src/khkt_signcam/
```
