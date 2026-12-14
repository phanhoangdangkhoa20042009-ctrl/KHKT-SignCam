# Phân hệ Cha: `src/domains/` — Bộ Suy Luận ONNX Web Theo 4 Miền Chức Năng

## Vai trò phân hệ Cha
Chứa 4 lớp bọc suy luận mô hình mạng nơ-ron ONNX cục bộ chạy trực tiếp trên trình duyệt thông qua `src/core/onnxRuntime.js` (nạp trọng số từ `public/models/`, tự fallback an toàn nếu chưa có trọng số).

## Cấu trúc Cha → Mẹ → Con
| Thư mục Mẹ | Tệp Con | Vai trò đơn nhiệm |
|---|---|---|
| `sign-recognition/` | `signNetInference.js` | Suy luận mạng 1D-CNN + Bi-LSTM (`SignNet`, ~290K tham số) nhận diện thủ ngữ VSL lưỡng góc nhìn (POV & Observer). |
| `speech-tutor/` | `mouthShapeInference.js` | Suy luận `MouthNet` nhận diện 12 nguyên âm tiếng Việt và 6 trạng thái khẩu hình từ chuỗi `15 frames × 40` tọa độ môi. |
| `audio-dsp/` | `audioMelInference.js` | Suy luận `AudioNet` phân loại 15 nhóm âm thanh môi trường & tiếng khóc trẻ em từ Log-Mel Spectrogram (`1 × 128 × 64`). |
| `blind-assist/` | `essentialVisionInference.js` | Suy luận `VisionNet` nhận diện 6 mệnh giá tiền Polymer Việt Nam (`10k–500k`) và 20 vật thể thiết yếu góc nhìn thứ nhất (FPV). |

## Liên kết Backend ML
- Toàn bộ mô hình ONNX tương ứng được huấn luyện và xuất từ `src/khkt_signcam/ml/` và `src/khkt_signcam/models/`, kiểm đo độ trễ tại `src/khkt_signcam/benchmarks/`.
