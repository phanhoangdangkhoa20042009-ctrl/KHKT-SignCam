# 🧠 PROJECT MEMORY & KNOWLEDGE HUB (TencentDB Agent Memory Standard)
> Dự án: **SignCam v2.9 (suachuadanhda)** — Hệ sinh thái Trợ lý AI Đa Giác Quan KHKT 2026
> Chủ nhiệm đề tài: **Khoa Phan** (`Develop by KhoaPhan`)
> Phiên bản trí nhớ: **v1.0 (L2 Knowledge Tier)**

---

## 📌 L1: THÔNG TIN CHỦ NHIỆM & NGUYÊN TẮC LÀM VIỆC
- **Chủ nhiệm:** Khoa Phan.
- **Phong cách làm việc:** Trực diện, hành động trước (Action-first), không báo cáo lý thuyết sáo rỗng, làm đúng yêu cầu, không tự ý refactor phá hoại mã nguồn đang chạy.
- **Ngôn ngữ bắt buộc:** Tiếng Việt chuẩn 100% trên toàn bộ giao diện và phát âm giọng nói (TTS). Khóa triệt để phát âm tiếng Anh hay tiếng bồi.
- **Thẩm mỹ giao diện:** Cao cấp (ThreeUI + Awesome Design Skills), WebGL 3D, Cyber/Neon/Modern HSL dark/light modes, chuyển trang mượt mà không delay giả tạo.

---

## 🏛️ L2: KIẾN TRÚC HỆ THỐNG & CODE-GRAPH
- **Mã nguồn chính:** Vanilla JavaScript (ES6+ Modules), Three.js (WebGL 3D Avatar), MediaPipe Tasks Vision (`@mediapipe/tasks-vision`), Vite 5.4.
- **Hosting & Deploy:** Firebase Hosting (`suachuadanhda-bnh.web.app`), target `/` và `/spa`.
- **Luồng xử lý Vision:**
  - `FrameSource` (chuẩn hóa kích thước 256x192) -> `HandEngine` (21 landmarks) -> `PrimarySignerTracker` -> `MotionSegmenter` (chuỗi động) & `HierarchicalDTW` -> `SpeechSpeaker` (TTS Tiếng Việt).
- **Bộ kiểm thử tự động:** Vitest (59 test files, 423 tests) + pytest (45 tests) — **Bắt buộc 100% Pass** trước mỗi lần bàn giao/deploy. Baseline 2026-11-05, xem BASELINE_STAGE0.md.
- **Cẩm nang Tác chiến & Nạp Firmware / Android:** Chi tiết tại `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md` (Hướng dẫn quy trình nạp code ESP32-S3, sửa lỗi crash loop TFT/PSRAM, đóng gói Android APK và hướng dẫn người dùng cuối).

---

## ⛔ BẢO VỆ NGUYÊN VẸN (ANTI-DESTRUCTION CONTRACT)
1. Tuyệt đối không tự ý xóa, sửa hoặc làm thay đổi logic các module đã test pass nếu chưa có sự chỉ đạo cụ thể của Chủ nhiệm.
2. Mọi thay đổi phải đi qua quy trình kiểm thử `npm test` để xác minh không gây lỗi dây chuyền.
3. Luôn giữ thư mục gốc sạch theo chuẩn Cookiecutter.
