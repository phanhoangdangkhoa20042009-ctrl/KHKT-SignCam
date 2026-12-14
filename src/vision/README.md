# Phân hệ Cha: `src/vision/` — Thị Giác Máy Tính & Trích Xuất Mốc MediaPipe

## Vai trò phân hệ Cha
Đảm nhiệm toàn bộ tầng thị giác thời gian thực trên thiết bị (100% cục bộ từ `/wasm` và `public/models/`): chuẩn hóa khung hình, nạp MediaPipe ngoại tuyến, phát hiện 21 mốc bàn tay, khung xương cơ thể, mốc khuôn mặt/khẩu hình, tăng cường ánh sáng (CLAHE/Retinex), hiệu chỉnh méo ống kính, theo dõi người ký chính và khôi phục khớp bị che khuất.

## Cấu trúc Cha → Mẹ → Con
| Tệp / Thư mục | Vai trò đơn nhiệm |
|---|---|
| `mediapipeLoader.js` | Nạp WASM MediaPipe cục bộ từ `/wasm` (không gọi CDN), đảm bảo khởi động nhanh và hoạt động 100% offline. |
| `frameSource.js` | Chuẩn hóa khung hình về độ phân giải xử lý `480×360` và đảm bảo timestamp tăng nghiêm ngặt cho MediaPipe VIDEO mode. |
| `handEngine.js` | Nhận diện 21 khớp bàn tay (`HandLandmarker`) chạy GPU WebGL, tích hợp sẵn Quality Gate 3 (`FrameQualityChecker`) và bộ lọc mượt `OneEuroFilter`. |
| `poseEngine.js` | Nhận diện khung xương người đối diện (`PoseLandmarker`), chỉ nạp lười (lazy load) khi vào chế độ Observer để tiết kiệm GPU. |
| `faceEngine.js` | Nhận diện khuôn mặt và chỉ số khẩu hình miệng (`jawOpen`, `lipStretch`, `lipRound`) bằng `FaceLandmarker` phục vụ Speech Tutor & NMM. |
| `primarySignerTracker.js` | Định vị và bám sát người ký hiệu chính trước ống kính, lọc nhiễu đám đông (`Anti-Crowd Interference`). |
| `smoothing.js` | Cung cấp bộ lọc làm mượt EMA thích ứng và One-Euro giữ độ trễ thấp. |
| `kinematicInfiller.js` | Khôi phục khớp ngón tay bị che khuất theo ràng buộc giải phẫu học (`theta_DIP ≈ 2/3 theta_PIP`). |
| `claheEnhancer.js` | Cân bằng sáng thích ứng cục bộ vùng bàn tay (Hand-ROI CLAHE) trong kênh độ sáng `Y`. |
| `retinexEnhancer.js` | Tăng cường ánh sáng Bilateral Retinex vùng bàn tay khi thiếu sáng, ngược sáng hoặc đổ bóng mạnh. |
| `lensUndistortionCalibrator.js` | Hiệu chỉnh méo thấu kính cầu (Brown-Conrady) và phối cảnh đường chân trời cho camera di động/mũ. |
| [`filters/`](./filters/README.md) | **[MẸ]** Bộ lọc chất lượng khung hình (Quality Gate 3) và bộ lọc One-Euro viết bằng TypeScript nghiêm ngặt. |

## Quy tắc an toàn & Hiệu năng
- Không tải trọng số mô hình từ CDN bên ngoài; luôn đọc từ `public/models/` và `/wasm`.
- Mọi thay đổi trong `handEngine.js` hoặc `filters/` phải chạy lại `node scripts/benchmark-3tier-latency.mjs` để xác nhận không giảm tốc độ Tầng 1 và giữ Quality Gate 3 hoạt động chuẩn.
