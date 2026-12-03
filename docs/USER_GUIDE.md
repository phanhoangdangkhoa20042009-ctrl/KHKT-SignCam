++ b/docs/USER_GUIDE.md
# User Guide — KHKT-SignCam

## 8 Modes Overview

### 1. POV_SPEAK — Two-Way Translation
**Purpose:** Ký hiệu ↔ Giọng nói (người câm ký hiệu, người nghe phát âm)
**How to use:**
- Bật camera, thực hiện ký thủ ngữ trước camera
- Kết quả hiển thị trên màn hình và phát qua loa ESP32
- Có thể nhập text vào ô để avatar ký hiệu lại

### 2. POV_AVATAR — Robot Avatar Sign Demo
**Purpose:** Robot 3D thực hiện ký hiệu VSL cho người khiếm thính
**How to use:**
- Chọn cụm từ từ kho từ điển hoặc nhập câu tùy ý
- Bấm "Dịch Sang VSL" để avatar thực hiện
- Điều khiển tốc độ (0.5x - 2.0x), pause/play, bước trước/sau

### 3. OBSERVER — Observe & Translate
**Purpose:** Người bình thường quan sát & dịch ký hiệu người đối diện
**How to use:**
- Camera trước quay người đối diện ký hiệu
- Hệ thống nhận diện và hiển thị dịch nghĩa

### 4. LEARN — Sign Tutor
**Purpose:** Học ký hiệu theo 10 chủ đề giáo trình
**How to use:**
1. **Xem & Học:** Xem video mẫu + Avatar 3D demo + hướng dẫn 3 bước
2. **Thực Hành:** Webcam mirror + AI chấm điểm real-time
3. **Chấm Điểm:** Chi tiết từng ngón tay, tốc độ, độ chính xác
4. **Tiến Độ:** Biểu đồ cải thiện, streak, badge, certificate

### 5. SPEECH_TUTOR — Speech Practice for Deaf
**Purpose:** Luyện phát âm chuẩn tiếng Việt
**How to use:**
- Chọn danh mục (bảng chữ cái, từ đơn, câu giao tiếp, thanh điệu, thiếu nhi)
- Nghe gợi âm mẫu qua loa
- Phát âm trước micro, AI phân tích cao độ, phổ tần, chấm điểm

### 6. BLIND — Mobility & Object Finder
**Purpose:** Radar 180°, dẫn đường, tránh vật cản, tìm đồ bằng giọng nói
**How to use:**
- Chọn môi trường (Ngoài đường, Trong nhà, Nơi công cộng, Chỉ nguy hiểm)
- Bật camera, hệ thống nhận diện vật cản
- Nhập tên đồ vật cần tìm, hệ thống hướng dẫn lấy đồ

### 7. HEARING — DSP Hearing Assist
**Purpose:** Lọc tiếng ồn, tăng âm giọng nói đối diện
**How to use:**
- Kết nối tai nghe Bluetooth
- Điều chỉnh độ khuyếch đại (1.0x - 4.0x)
- Bật khử tạp âm nền, lọc tần số thấp

### 8. SETTINGS — System Configuration
**Purpose:** Quản lý phần cứng, giao diện, ngôn ngữ
**How to use:**
- Tùy chỉnh cỡ chữ, chủ đề màu, ngôn ngữ
- Kết nối BLE ESP32, WiFi ESP32
- Điều khiển loa ESP32 (MAX98357A), màn hình TFT ST7735

## Troubleshooting Common Issues
- **Không có tiếng:** Kiểm tra nút âm lượng, quyền micro, kết nối ESP32
- **Không nhận diện ký hiệu:** Đưa tay vào giữa khung hình, tránh sat mép
- **Camera không mở:** Cấp quyền camera trong trình duyệt, tải lại trang