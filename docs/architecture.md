# 🏛️ SignCam v2 - Kiến Trúc Hệ Thống (System Architecture)

## 1. Tổng quan
SignCam v2 là hệ sinh thái giao tiếp đa phương thức thời gian thực dành cho người khiếm thính, khiếm thanh và khiếm thị. Hệ thống kết hợp thị giác máy tính biên (Edge Vision), chuẩn hóa động học, đối sánh chuỗi phi tuyến (DTW), tổng hợp/nhận diện giọng nói (TTS/STT), xử lý tín hiệu âm thanh số (DSP) và nền tảng máy tính nhúng đeo tách khối **Raspberry Pi 4 Model B (4GB RAM) + Camera OV5647 (5MP MIPI CSI-2)**.

## 2. Kiến trúc 8 Chế Độ (User Modes)
Để triệt tiêu hiện tượng nhận diện nhầm và nói sai ý, hệ thống tách thành 8 chế độ hoạt động độc lập:
1. **POV · Nói (`pov-speak`)**: Người câm (còn khả năng nghe) đeo mũ có camera nhìn xuống bàn tay mình (Góc nhìn thứ nhất). Ký hiệu tay được phân tích và loa phát ra tiếng nói tiếng Việt/Anh.
2. **POV · Avatar (`pov-avatar`)**: Người câm điếc bẩm sinh (không nghe và không nói được). Ký hiệu của họ phát ra loa; lời nói của người đối diện (thu qua mic) được chuyển thành phụ đề chữ to và Robot/Avatar 2D/3D trên màn hình mô phỏng lại bằng ngôn ngữ ký hiệu.
3. **Quan Sát Đối Diện (`observer`)**: Người bình thường đeo mũ hoặc dùng webcam nhìn người câm đối diện. Hệ thống kết hợp phân tích toàn thân (Pose) và 2 bàn tay, lật đối xứng góc nhìn để dịch chính xác.
4. **Trợ Thính Lọc Ồn (`hearing`)**: Người nghe kém kết nối tai nghe Bluetooth. Bộ xử lý tín hiệu số (DSP) lọc bỏ tạp âm tần số thấp (< 120Hz), nén dải động (Compressor) và khuếch đại giọng nói trực diện kèm phụ đề.
5. **Học Tập (`learn`)**:
   - Luyện phát âm: Phân tích khẩu hình miệng (độ mở hàm, độ dẹt môi, độ tròn môi) qua FaceLandmarker + bắt dải tần số F0 (Pitch YIN) trong thời gian thực.
   - Học thủ ngữ: Thư viện cử chỉ mẫu với avatar hướng dẫn từng bước.
6. **Luyện Phát Âm (`speech-tutor`)**: Người khiếm thính luyện nói chuẩn âm bảng chữ cái, ghép từ, ghép câu theo cấu hình SPEECH_TUTOR tại src/config/modes.js.
7. **Trợ Năng Khiếm Thị (`blind`)**: Người khiếm thị đọc thủ ngữ qua Audio Description và rung Haptic, học làm ký hiệu bằng âm thanh theo cấu hình BLIND tại src/config/modes.js.
8. **Cài Đặt Hệ Thống (`settings`)**: Quản lý cỡ chữ, giao diện, camera, âm thanh và thiết bị IoT theo cấu hình SETTINGS tại src/config/modes.js.

## 3. Quy trình Xử lý Thị giác Tối ưu 60 FPS
```
Camera Feed (640x480)
      │
      ▼
FrameSource (Downscale 256x192, Giảm 6x GPU Bandwidth)
      │
      ├───────────────────────────────┐
      ▼ (Mọi chế độ)                  ▼ (Chỉ Observer)
HandLandmarker (GPU Local WASM)  PoseLandmarker (Lazy Load)
      │                               │
      ▼                               ▼
MultiPointSmoother (One-Euro Filter: Mịn khi tĩnh, tức thì khi động)
      │
      ▼
Trích xuất Đặc trưng (162 chiều - Kế thừa tiêu chuẩn Bách Khoa)
      │
      ▼
Phát hiện Ký hiệu Tĩnh (Static Heuristic: OK, Thumbs, I Love You, Peace...)
      │ (Nếu không phải ký hiệu tĩnh)
      ▼
Motion Segmenter (FSM Năng lượng Động học: IDLE -> GESTURING -> COOLDOWN)
      │
      ▼
Resampler (Nội suy phi tuyến về chuẩn 35 timesteps)
      │
      ▼
Sakoe-Chiba DTW Classifier (kNN với dải Sakoe-Chiba)
      │
      ▼
Decision Gate (Kiểm tra Confidence >= 0.65, Margin >= 0.08, Debounce)
      │
      ▼
Phát âm thanh TTS / Hiển thị Subtitle / Gửi lệnh Loa MAX98357A & TFT ST7735 (Raspberry Pi 4B)
```
