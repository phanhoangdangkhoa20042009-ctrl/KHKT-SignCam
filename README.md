# 🦾 SignCam v2.9 - Hệ Sinh Thái Giao Tiếp Đa Phương Thức AI Cho Người Câm & Điếc (Dự án KHKT)

> Bản nâng cấp toàn diện v2.9 theo chuẩn thiết kế **Stitch AI** kết hợp công nghệ thị giác máy tính biên (Edge Vision) MediaPipe WebGL GPU, kiến trúc **8 Chế Độ Người Dùng** chuyên biệt (POV · Nói, POV · Avatar, Quan sát, Học tập, Luyện phát âm, Trợ năng khiếm thị, Trợ thính, Cài đặt), và kế thừa nguyên lý nghiên cứu từ Đại học Bách Khoa (HCMUT/HUST).

---

## 🌟 1. Hệ Thống 8 Chế Độ Chuyên Biệt (Ngăn Ngừa Nhận Sai & Nói Nhầm)

1. **Chế độ 1: POV · Nói (`pov-speak`)**
   - *Đối tượng:* Người câm (vẫn có khả năng nghe) đeo mũ camera hồng ngoại nhìn xuống bàn tay mình (Góc nhìn thứ nhất).
   - *Nguyên lý:* Bộ lọc Ego-Filter chỉ bắt tay vươn từ đáy khung hình lên (loại trừ tay người đối diện). Ký hiệu thủ ngữ dịch thành tiếng nói tiếng Việt phát to qua loa điện thoại hoặc loa I2S trên vành mũ.
2. **Chế độ 2: POV · Avatar (`pov-avatar`)**
   - *Đối tượng:* Người câm & điếc bẩm sinh (không nghe và không nói được).
   - *Nguyên lý:* Ký hiệu của người dùng dịch thành tiếng nói ra loa; Lời nói của người đối diện (thu qua micro liên tục bằng Web Speech STT) được hiển thị thành phụ đề chữ to và **Robot / Avatar ảo trên màn hình** mô phỏng lại bằng ngôn ngữ ký hiệu.
3. **Chế độ 3: Quan Sát Đối Diện (`observer`)**
   - *Đối tượng:* Người bình thường đeo mũ hoặc dùng webcam nhìn người câm đối diện.
   - *Nguyên lý:* Phân tích khung xương toàn thân (Pose) kết hợp 21 khớp ngón tay, tự động lật đối xứng góc nhìn để dịch chính xác cử chỉ của người đối diện.
4. **Chế độ 4: Trợ Thính Lọc Ồn (`hearing`)**
   - *Đối tượng:* Người nghe kém kết nối tai nghe không dây Bluetooth.
   - *Nguyên lý:* Bộ xử lý tín hiệu âm thanh số (Web Audio DSP) lọc bỏ tạp âm tần số thấp (&lt; 120Hz), nén dải động (Compressor) và khuếch đại giọng nói trực diện vào tai nghe, đồng thời hiển thị phụ đề thời gian thực.
5. **Chế độ 5: Học Tập (`learn`)**
   - *Phần 1 - Luyện phát âm:* Người câm điếc luyện nói bằng cách soi gương khẩu hình miệng (AI FaceLandmarker đo độ mở hàm, độ dẹt/tròn môi) và bắt đúng dải tần số F0 (Pitch YIN Detector tính bằng Hz) để học cách tự phát âm chuẩn xác.
   - *Phần 2 - Gia sư thủ ngữ:* Học các ký hiệu VSL qua hình mẫu chuyển động của Avatar.
6. **Chế độ 6: Luyện Phát Âm (`speech-tutor`)**
   - *Đối tượng:* Người khiếm thính luyện nói chuẩn âm bảng chữ cái, ghép từ, ghép câu.
   - *Nguyên lý:* Chấm điểm phát âm theo khẩu hình và tần số giọng nói theo cấu hình `SPEECH_TUTOR` tại `src/config/modes.js`.
7. **Chế độ 7: Trợ Năng Khiếm Thị (`blind`)**
   - *Đối tượng:* Người khiếm thị.
   - *Nguyên lý:* Đọc thủ ngữ qua Audio Description và rung Haptic, học làm ký hiệu bằng âm thanh theo cấu hình `BLIND` tại `src/config/modes.js`.
8. **Chế độ 8: Cài Đặt Hệ Thống (`settings`)**
   - *Đối tượng:* Mọi người dùng.
   - *Nguyên lý:* Quản lý cỡ chữ, giao diện, camera, âm thanh và thiết bị IoT theo cấu hình `SETTINGS` tại `src/config/modes.js`.

---

## 🔬 2. Tham Chiếu Nghiên Cứu ĐH Bách Khoa & Tính Pháp Lý Bản Quyền

- Dự án tham chiếu các nghiên cứu tiêu biểu tại Việt Nam: đề tài **"Speak Your Mind"** (ĐH Bách Khoa TP.HCM - HCMUT) và luận văn tốt nghiệp VSL (`thanhsang298/Viet-Nam-Sign-Language-Recognition...`).
- **Kế thừa khoa học:** Áp dụng nguyên lý biểu diễn đặc trưng kép (Relative + Absolute), cửa sổ chuẩn hóa thời gian **35 timesteps** và bổ sung bộ từ vựng y tế (Khẩu trang, Rửa tay, Sốt, Ho, Cách ly...).
- **Độc lập và tuân thủ bản quyền:** Toàn bộ thuật toán được nhóm tự viết mới 100% bằng JavaScript ES Modules hiện đại, chạy hoàn toàn trên client bằng WebGL GPU, không phụ thuộc server hay copy file model mã nguồn đóng.

---

## ⚡ 3. Tối Ưu Tốc Độ Khởi Động & Giảm Độ Trễ (< 15ms, 60 FPS)

- **Local WASM Runtime:** MediaPipe WASM runtime được tích hợp sẵn nội bộ trong thư mục `public/wasm/`, loại bỏ phụ thuộc CDN jsDelivr, cho phép ứng dụng khởi động tức thì (&lt; 2 giây) và hoạt động 100% offline không cần Internet.
- **Offscreen Canvas Downscaling (256x192):** Giảm tải 6 lần băng thông WebGL GPU so với khung hình 640x480 mà vẫn giữ trọn độ chính xác 21 khớp ngón tay.
- **One-Euro Filter:** Bộ lọc thích ứng tự động làm mịn khi bàn tay giữ yên và phản hồi tức thì khi vung tay nhanh.
- **Lật Camera Chuẩn:** Camera trước tự động lật gương (Mirrored) để người dùng soi tự nhiên; Camera sau POV giữ nguyên chiều thực tế; có nút đảo chiều thủ công lưu vào localStorage.

---

## 📡 4. Tích Hợp Phần Cứng IoT ESP32-S3 & Đóng Gói Thành App Di Động

- **Mũ SignCam ESP32-S3:** Thư mục `firmware/` cung cấp mã nguồn C++ đầy đủ cho ESP32-S3 N16R8 CAM:
  - Stream ảnh JPEG qua WiFi SoftAP WebSocket (`ws://192.168.4.1:81`).
  - Giao tiếp Bluetooth Low Energy (BLE Nordic UART Service) truyền telemetry nguồn Powerbank USB-C (không có Li-Po/TP4056) và điều khiển độ sáng đèn hồng ngoại (IR LED).
  - Kết nối Loa I2S DAC MAX98357A và Micro I2S INMP441.
- **Đóng gói App Android Native (Capacitor):** Đọc hướng dẫn chi tiết tại `docs/capacitor.md` để đóng gói web app thành file `.apk` cài đặt trực tiếp lên điện thoại Android.

---

## 🚀 5. Hướng Dẫn Chạy & Kiểm Thử

### Cài đặt và chạy:
```bash
npm install
npm run dev
```
Truy cập: `http://localhost:5173` trên máy tính hoặc `http://IP_LAN:5173` trên điện thoại.

### Chạy Unit Tests tự động:
```bash
npm run test
```
*Toàn bộ kiểm thử tự động: Vitest 423/423 tests PASS (59 test files) + pytest 45/45 PASS cho Feature Extraction, 35-step Resampler, DTW Classifier, Decision Gate, Static Heuristics và 8 Chế độ — Baseline 2026-11-05, xem BASELINE_STAGE0.md.*

### Build đóng gói sản phẩm:
```bash
npm run build
```
Bản build sản phẩm được đóng gói sạch vào thư mục `dist/` sẵn sàng deploy lên Firebase Hosting.
