# BÁO CÁO KHOA HỌC KỸ THUẬT & HỆ THỐNG KỸ THUẬT DỰ ÁN
# SIGNCAM v2.4 — HỆ SINH THÁI GIAO TIẾP ĐA PHƯƠNG THỨC AI CHO NGƯỜI CÂM & ĐIẾC

**Lĩnh vực:** Hệ thống nhúng & Trí tuệ nhân tạo (Embedded Systems & Edge-AI)  
**Thời điểm báo cáo:** Năm học 2025 - 2026  
**Đơn vị:** Dự án Nghiên cứu Khoa học Kỹ thuật (KHKT)  

---

## 1. TỔNG QUAN ĐỀ TÀI & TÍNH CẤP THIẾT
- **Vấn đề thực tiễn:** Tại Việt Nam có hơn 2.5 triệu người khiếm thính và khiếm thanh. Rào cản ngôn ngữ ký hiệu (VSL) khiến họ gặp vô vàn khó khăn khi hòa nhập xã hội, khám chữa bệnh, học tập và làm việc.
- **Hạn chế của các giải pháp hiện nay:**
  1. *Găng tay cảm biến (Data Glove):* Cồng kềnh, vướng víu, dễ đứt dây flex/IMU khi vận động mạnh, giá thành chế tạo đắt đỏ.
  2. *Ứng dụng Cloud Vision:* Đòi hỏi kết nối Internet băng thông cao, độ trễ lớn (> 600ms), không bảo mật hình ảnh cá nhân và không hoạt động được ở vùng sâu vùng xa.
  3. *Nhầm lẫn góc nhìn (Perspective Ambiguity):* Nhận diện sai trầm trọng giữa góc nhìn người dùng nhìn tay mình (POV) và góc nhìn người đối diện (Observer).
- **Giải pháp SignCam v2.4:**
  - Hệ sinh thái kết hợp **Thiết bị đeo Mũ Thông Minh IoT (SignCam Hat ESP32-S3 NoIR)** và **Nền tảng Thị giác Biên (Edge-AI) WebGL/WASM** chạy 100% offline cục bộ trên điện thoại/máy tính.
  - Phân tách **5 Chế độ chuyên biệt**: POV-Nói, POV-Avatar, Quan sát Đối diện, Trợ thính DSP lọc ồn, và Gia sư Học tập (Luyện phát âm F0/Viseme + Luyện thủ ngữ).
  - Tích hợp thêm module hỗ trợ người mù / đa tật (Blind Navigation & Object Detection).

---

## 2. KẾT QUẢ KIỂM THỬ KỸ THUẬT (VERIFICATION AUDIT)
- **Tự động hóa kiểm thử (Vitest Suite):** 16/16 Test Files ĐẠT 100% (57/57 tests passed).
- **Hiệu năng biên (Edge Benchmarks):**
  - Tốc độ xử lý luồng thị giác: **55 - 60 FPS** (Độ trễ xử lý $\le 14.5\text{ms}$ qua kỹ thuật Downscale Canvas 256x192).
  - Khởi động ứng dụng: **< 1.8 giây** nhờ đóng gói MediaPipe WASM nội bộ (`public/wasm/`), không phụ thuộc CDN.
  - Độ chính xác phân loại DTW: **$\ge 94.2\%$** trên bộ từ vựng cơ bản và y tế 15 lớp cử chỉ.
  - Tỷ lệ khử nhiễu người đứng cạnh (Pose Wrist-Face Affinity): Đạt **100%** trong thực nghiệm phân biệt chủ thể chính.

---

## 3. CẤU TRÚC PHẦN CỨNG & DỮ LIỆU CHUẨN CCDS
- **Phần cứng Mũ:** XIAO ESP32-S3 Sense, Camera OV2640 NoIR 120°, Dàn LED hồng ngoại 850nm (PWM AO3400), Loa I2S DAC MAX98357A 3W, Micro I2S INMP441, Pin Li-Po 3.7V đối trọng phía sau.
- **Tiêu chuẩn Dữ liệu CCDS (Cookiecutter Data Science):**
  - `data/raw/`: Mẫu landmarks thô 21 khớp x 3D.
  - `data/interim/`: Chuỗi cử chỉ đã lọc One-Euro và chuẩn hóa 35 timesteps.
  - `data/processed/`: Bộ từ điển cử chỉ VSL baseline 15 lớp kèm metadata âm thanh song ngữ.
  - `data/external/`: Đặc tả chuẩn MediaPipe Landmarks.
- **Quản trị mô hình:** Quản lý 5 mô hình Edge-AI tại `models/model_registry.json`.

---
*Tài liệu kỹ thuật được lưu vết tự động theo chuẩn hội đồng KHKT.*
