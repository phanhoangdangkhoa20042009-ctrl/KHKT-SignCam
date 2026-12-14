# KHKT-SignCam VSL v4 — Decision Log & Rollback Guide

## Quyết định chốt sẵn (từ Chủ nhiệm)
- **D1 — Camera:** Ưu tiên camera mũ ESP32 cho cả POV và Observer khi kết nối; fallback webcam/camera điện thoại có nhãn nguồn rõ ràng; benchmark tách riêng từng nguồn.
- **D2 — Gemini:** Tắt mặc định; 100% dịch VSL chạy cục bộ, không gọi `synthesizeWithGemini`.
- **D3 — Bố cục TFT 128×128 (`botmode=on`):** Vùng trên `Y=0..97` (128×98) hiển thị robot crop sát thân trên + 2 tay trên nền đen `#000000`; vùng đáy `Y=98..127` (128×30) hiển thị phụ đề tiếng Việt có dấu Size 1–2. Khi `botmode=off`, giữ nguyên giao diện chữ to Size 3 cũ.
- **D4 — Kiến trúc truyền hình robot sang TFT:** Dùng chung 1 kết nối WebSocket port 81; Core 0 chỉ nhận `WStype_BIN` và copy vào PSRAM double-buffer; CHỈ Core 1 vẽ lên ST7735; đánh giá Software SPI vs `SPIClass(HSPI)` trên đúng chân GPIO 21/47 (0 đổi dây).
- **D5 — Android WebView & Native:** Giữ `androidScheme` mặc định (`https`), bật `android.allowMixedContent: true`; triển khai Back, pause/resume, Edge-to-Edge insets (`targetSdk=36`), và dự phòng Android `TextToSpeech` (`vi-VN`) trực tiếp trong `MainActivity.java` không cài thêm plugin ngoài.
- **D6 — Thứ tự tích hợp & đóng gói:** Thực thi tuần tự logic `Phase 0 → 1 → 2 → 3 → 4 → 5 → 6` (các tác vụ độc lập chạy song song theo wave, đồng bộ `cap sync android` & build APK chạy cuối cùng ở Phase 6 để bao gồm toàn bộ thay đổi).

## Quyết định phát sinh trong phiên tự chạy
- **D7 — Chiến lược song song hóa Swarm (Wave Parallelism):** Thay vì spawn 50 agent cùng sửa trùng file trên 1 working tree (gây xung đột merge & 429 quota), chia thành các wave 6–8 agent chuyên biệt sở hữu file hoàn toàn tách biệt (disjoint file ownership) để đạt tốc độ cao nhất mà vẫn an toàn tuyệt đối. *Cách hoàn tác:* không ảnh hưởng mã nguồn.
