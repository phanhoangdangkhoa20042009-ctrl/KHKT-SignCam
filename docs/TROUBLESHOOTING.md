++ b/docs/TROUBLESHOOTING.md
# Troubleshooting — KHKT-SignCam

## Common Issues & Fixes

### 1. Không có tiếng phát ra (TTS)
**Nguyên nhân:** `muteComputerSpeaker` mặc định true, ESP32 không kết nối
**Cách khắc phục:**
- Nhấn nút âm lượng (volume_up) trên toolbar
- Kiểm tra kết nối ESP32 (WebSocket ws://192.168.4.1:81)
- Trình duyệt: Chrome/Edge, cấp quyền micro

### 2. Không nhận diện ký hiệu (MediaPipe)
**Nguyên nhân:** Tay sát mép khung hình, frame quality thấp
**Cách khắc phục:**
- Đưa tay vào giữa khung hình (tránh mép)
- Đảm bảo ánh sáng đủ, không bị ch rét
- Kiểm tra toast notification: "Tín hiệu tay bị nhiễu"

### 3. Camera không mở
**Nguyên nhân:** Không có quyền camera, HTTPS + ESP32 USB (Mixed Content)
**Cách khắc phục:**
- Cấp quyền camera trong cài đặt trình duyệt
- Tải lại trang
- Trên HTTPS: hệ thống tự động fallback sang webcam user

### 4. Avatar 3D không hiển thị
**Nguyên nhân:** VRM model chưa load xong, WebGL không hỗ trợ
**Cách khắc phục:**
- Chờ 2-3 giây cho VRM engine load
- Thử trình duyệt khác (Chrome khuyến khích)
- Kiểm tra console để xem lỗi Three.js

### 5. TTS phát âm sai tiếng Việt
**Nguyên nhân:** Không có giọng tiếng Việt cục bộ
**Cách khắc phục:**
- Cài đặt gói ngôn ngữ tiếng Việt cho Windows
- Sử dụng Chrome (có Google TTS tiếng Việt)
- Hệ thống tự động fallback qua Audio Stream (Google TTS online)

### 6. Build lỗi (Vite)
**Nguyên nhân:** Thiếu WASM/ORT files, module không tương thích
**Cách khắc phục:**
- Chạy `npm run postinstall` (copy WASM/ORT)
- Chạy `npm run build` lại
- Kiểm tra `public/ort-wasm/` có 8 file

### 7. Playwright test lỗi
**Nguyên nhân:** Dev server không chạy, trình duyệt chưa cài
**Cách khắc phục:**
- Chạy `npm run dev` trước khi test
- Chạy `npx playwright install chromium`
- Kiểm tra `http://localhost:5173` có truy cập được

### 8. ESP32 không kết nối
**Nguyên nhân:** WiFi không đúng, cổng 81 bị chặn
**Cách khắc phục:**
- Kiểm tra ESP32-S3 đang phát WiFi AP "SignCam-AI"
- Kết nối WiFi, truy cập http://192.168.4.1:81
- Kiểm tra firmware đã upload (tag: firmware-working-20261119)

## Where to Get Help
- Console log (F12 → Console): xem lỗi JavaScript
- Network tab (F12 → Network): xem API call thất bại
- Performance tab (F12 → Performance): xem FPS
- Test results: `test-results/` thư mục