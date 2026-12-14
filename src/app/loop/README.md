# Phân hệ Mẹ: `src/app/loop/` — Vòng Lặp Suy Luận Chính & Quality Gate 3

## Vai trò phân hệ Mẹ
Chạy vòng lặp khung hình `requestAnimationFrame` 60Hz cho toàn bộ pipeline nhận diện thủ ngữ, đo FPS, lọc khung hình nhiễu (Quality Gate 3) và điều phối suy luận tối ưu độ trễ thấp (Tier 2).

## Danh sách file Con & Chức năng duy nhất
| File Con | Chức năng duy nhất |
|---|---|
| `inferenceLoopController.js` | Thực thi `_loop(timestamp)` với khử trùng khung hình video (`_lastVideoTime`), DOM ref `stripAiStatus` đã cache (không gọi `getElementById` mỗi tick), điều tiết `FaceEngine` qua `AdaptiveBudgetController`, cổng `isFrameQualityBlocked` (Quality Gate 3), đánh giá Tutor, dự phòng `SignNetInference` và xử lý kết quả nhận diện `_handleSignDetected`. |

## Đầu vào / Đầu ra
- **Đầu vào**: Instance `app` (`SignCamApp`), dấu thời gian `timestamp`, kết quả landmark từ MediaPipe và cờ chất lượng khung hình.
- **Đầu ra**: Cập nhật khung xương 2D, phản hồi Tutor/Quiz, điều khiển Robot 3D bám tay thật, phát giọng nói TTS và cập nhật HUD FPS/độ trễ.
