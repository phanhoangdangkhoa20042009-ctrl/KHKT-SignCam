# Quy trình thu thập dữ liệu VSL thật (Multi-Signer, Signer-Disjoint)

> Mục tiêu: Khắc phục triệt để **KI-05** (`signnet_vsl_int8.onnx` v6.1.0 mới chỉ đạt **56.41%** Obs / **53.85%** POV45 trên **36 lớp, N = 39**, `overfitting_detected: true` với train–test gap **18.34%**).

## 1. Baseline thực tế cần vượt qua (2026-12-30)
- **Neural 36 lớp (`N = 39` unseen-signer):**
  - Obs Front 0°: Top-1 **`56.41%`** · Top-5 **`74.36%`** · Macro-F1 **`45.94%`**
  - POV 45°: Top-1 **`53.85%`** · Top-5 **`71.79%`** · Macro-F1 **`46.03%`**
  - Static-only: Top-1 **`38.46%`**
- **Open-vocab 464/500 lớp:** Chưa có benchmark độc lập người ký — **cấm** công bố số accuracy cho 464 lớp này.
- **Model synthetic cũ (`signnet2_int8` 97.20%, `visionnet_int8` 57.00%):** Không được dùng làm bằng chứng chất lượng camera thật.

## 2. Yêu cầu dữ liệu tối thiểu trước khi retrain
1. **Số người ký độc lập:** tối thiểu **`>= 3 người ký khác nhau / lớp`** (ưu tiên **5 người** cho 24 từ cốt lõi giao tiếp/SOS).
2. **Đa góc nhìn đồng thời (hoặc quay lặp):**
   - Góc đối diện (`Obs 0°`, ngang tầm ngực/vai).
   - Góc mũ nhìn xuống (`POV 45°`, mô phỏng đúng OV5647 trên mũ RPi4B).
3. **Số mẫu/người/lớp:** tối thiểu `3` lần lặp tự nhiên (tốc độ thường, hơi nhanh, hơi chậm) ở >= `2` điều kiện ánh sáng khác nhau.
4. **Metadata bắt buộc cho mọi clip:**
   - `signer_id` (độc lập, ẩn danh: `s01`, `s02`, ...)
   - `video_id`, `label`, `dialect` (`bac` | `trung` | `nam`), `two_handed` (`true` | `false`), `verified_by` (người duyệt VSL thật).

## 3. Quy tắc chia tập (Zero Leakage)
- Chia **cứng theo `signer_id`**, không bao giờ trộn cùng 1 người ký giữa `train` và `val`/`test`.
- Mọi augmentation (nhiễu, xoay góc, mirror tay trái, scale) **CHỈ áp trên tập `train`**.

## 4. Cổng thăng hạng (Promotion Gate)
Chỉ được phép ghi đè `public/models/signnet_vsl_int8.onnx` khi bản mới đạt **TẤT CẢ**:
- Tập test `strict_signer_and_video_disjoint`, tối thiểu `>= 100` mẫu unseen-signer.
- `Obs Top-1 > 56.41%` **và** `POV45 Top-1 > 53.85%` **và** `Macro-F1 > 46.03%`.
- Khoảng cách `train–test gap <= 12%` (giảm từ `18.34%`).
- Parity FP32/INT8: `argmax match >= 99%`, `cosine similarity >= 0.999`.
- UI đã test fail-closed (từ chối đoán bừa khi confidence/margin thấp) trên Chrome thật.
