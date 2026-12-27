# Hướng Dẫn Sử Dụng — KHKT-SignCam (Raspberry Pi 4 Model B + OV5647)

## Tổng Quan 8 Chế Độ Trợ Năng

### 1. POV_SPEAK — Dịch Ngôn Ngữ Ký Hiệu Góc Nhìn Người Đeo (2 Chiều)
- **Mục đích:** Người khiếm thính/khiếm thanh ký hiệu trước ngực → hệ thống dịch sang giọng nói tiếng Việt và phụ đề chữ lớn.
- **Cách dùng:** Đeo mũ gắn cụm Camera OV5647 siêu nhẹ (< 35g) nối hộp điều khiển Raspberry Pi 4 Model B (4GB) đeo hông; thực hiện cử chỉ để hệ thống phát tiếng Việt qua loa MAX98357A và hiển thị chữ có dấu trên màn hình TFT ST7735 1.44".

### 2. POV_AVATAR — Robot Avatar 3D Diễn Hoạt Ký Hiệu VSL
- **Mục đích:** Chuyển lời nói hoặc văn bản của người nghe thành động tác Robot 3D minh họa 379 ký hiệu VSL chuẩn giải phẫu.
- **Cách dùng:** Nói qua micro INMP441 hoặc nhập câu tiếng Việt, tùy chỉnh tốc độ phát (`0.5x – 2.0x`), tạm dừng hoặc xem từng bước.

### 3. OBSERVER — Quan Sát Đối Diện
- **Mục đích:** Người bình thường hướng camera về phía người khiếm thính để dịch cử chỉ kết hợp bàn tay và thân trên.

### 4. LEARN — Học Ngôn Ngữ Ký Hiệu AI
- **Mục đích:** Tự học theo giáo trình 24 bài lõi có video mẫu, Robot 3D minh họa và bộ chấm điểm AI liên tục `0–100%` kèm góp ý chỉnh từng khớp ngón tay bằng tiếng Việt.

### 5. SPEECH_TUTOR — Luyện Phát Âm Khiếm Thính
- **Mục đích:** Luyện phát âm bảng chữ cái, từ đơn, câu giao tiếp và 6 thanh điệu tiếng Việt qua gương khẩu hình trực quan và đo cao độ (YIN F0).

### 6. BLIND — Dẫn Đường & Cảnh Báo Vật Cản Khiếm Thị
- **Mục đích:** Phát hiện vật cản và đồ vật sinh hoạt ngoại tuyến (`EfficientDet-Lite0`), ước lượng thời gian tiếp cận (TTC), cảnh báo bằng giọng nói tiếng Việt và 12 mẫu rung xúc giác. Nhánh tìm đồ trực tuyến mở rộng luôn mặc định tắt để bảo vệ quyền riêng tư.

### 7. HEARING — Trợ Thính Lọc Ồn DSP
- **Mục đích:** Lọc tạp âm nền tần số thấp, nén dải động và khuếch đại giọng nói ra tai nghe không dây kèm phụ đề chữ lớn.

### 8. SETTINGS — Cài Đặt Hệ Thống & Kết Nối Raspberry Pi 4B
- **Mục đích:** Tùy chỉnh cỡ chữ, tương phản cao, ngôn ngữ (Việt/Anh) và kết nối Wi-Fi Hotspot `SignCam-AI` (`192.168.4.1` hoặc `signcam.local`) tới Raspberry Pi 4 Model B (4GB RAM), kiểm tra Camera OV5647, màn hình TFT ST7735, micro INMP441 và loa MAX98357A.
