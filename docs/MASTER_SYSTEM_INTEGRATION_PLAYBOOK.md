# CẨM NANG HỆ THỐNG & KẾ HOẠCH TÍCH HỢP TOÀN DIỆN (SYSTEM MASTER PLAYBOOK)
## Quy Chuẩn Vận Hành Raspberry Pi 4 Model B (4GB) + Camera OV5647, Dịch Vụ Edge Daemon, Kiểm Thử Regression & Đóng Gói Android APK

> **Dự án:** SignCam AI v2.9 — Hệ sinh thái Trợ lý Đa Giác Quan KHKT 2026
> **Nền tảng phần cứng chuẩn:** **Raspberry Pi 4 Model B (4GB RAM)** + **Camera OV5647 (5MP, 3.6mm, MIPI CSI-2)** + **Raspberry Pi OS Bookworm 64-bit**
> **Lưu trữ đối chiếu MCU cũ:** Thư mục `firmware/` và `archive/esp32s3-baseline-2026-12/`

---

## 1. HỆ THỐNG NGUYÊN TẮC BẤT BIẾN
1. **Đọc trước khi sửa (Gate A):** Kiểm tra mã nguồn và cấu hình trước khi chỉnh sửa.
2. **Bảo vệ Regression (Gate C):** Không làm suy giảm baseline kiểm thử (**1.154/1.154 Vitest**, **218+ Pytest**, **0 lỗi Typecheck**, **89/89 Playwright**, `npm run build` PASS).
3. **HTML Byte-Parity:** Chỉ sửa `app.html` (giữ `<!DOCTYPE html>` ở byte 0 dòng 1), sau đó chạy `node scripts/build/sync-spa-html.mjs --write` để đồng bộ byte-for-byte sang `spa.html`.
4. **Quyền riêng tư biên (Local-Only):** Camera, micro và tọa độ khung xương chỉ xử lý cục bộ tại thiết bị; nhánh trực tuyến mở rộng luôn mặc định tắt.
5. **An toàn phần cứng 3.3V & nguồn 5V/3A:** Không đưa 5V vào bất kỳ chân GPIO 3.3V hay chân VDD của Micro INMP441; cấp nguồn chuẩn 5V/3A (15W) cho Pi 4B.

---

## 2. QUY TRÌNH 1: KIỂM THỬ REGRESSION TOÀN HỆ THỐNG

```bash
# 1. Xác thực đồng bộ app.html <-> spa.html
node scripts/build/sync-spa-html.mjs --check

# 2. Kiểm tra kiểu tĩnh TypeScript
npm run typecheck

# 3. Kiểm thử đơn vị & tích hợp JavaScript (Vitest)
npx vitest run

# 4. Kiểm thử Python ML, Token Proxy & Raspberry Pi 4 Edge Daemon
.\.venv\Scripts\python.exe -m pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py tests/test_rpi4_edge_daemon.py -q

# 5. Kiểm chứng đóng gói Production (Vite + copy WASM)
npm run build
```

---

## 3. QUY TRÌNH 2: CÀI ĐẶT RASPBERRY PI 4 MODEL B (4GB) & DỊCH VỤ EDGE DAEMON

### 3.1. Chuẩn bị phần cứng 40-Pin BCM & MIPI CSI-2
- **Camera OV5647:** Cắm cáp FFC 15-pin vào cổng `CAMERA` giữa cổng HDMI và Audio 3.5mm (mặt tiếp điểm hướng về phía cổng HDMI). **Chiếm 0 chân GPIO**.
- **TFT ST7735 1.44" (Hardware SPI0):** `SCLK=GPIO11 (Pin 23)`, `MOSI=GPIO10 (Pin 19)`, `CE0=GPIO8 (Pin 24)`, `DC=GPIO25 (Pin 22)`, `RST=GPIO27 (Pin 13)`, `VCC/BLK=3.3V (Pin 1)`.
- **I2S Full-Duplex (INMP441 + MAX98357A):** `BCLK=GPIO18 (Pin 12)`, `LRCLK/WS=GPIO19 (Pin 35)`, `Mic DIN=GPIO20 (Pin 38, 3.3V)`, `Loa DOUT=GPIO21 (Pin 40, 5V)`.

### 3.2. Cài đặt tự động trên Raspberry Pi OS Bookworm 64-bit
```bash
# Chạy một lần trên Raspberry Pi 4 Model B
chmod +x scripts/rpi4_edge/setup_rpi4_bookworm.sh
sudo ./scripts/rpi4_edge/setup_rpi4_bookworm.sh
sudo reboot
```
Script sẽ tự động:
1. Bật `dtoverlay=ov5647`, `dtparam=spi=on`, `dtparam=i2s=on`, `dtoverlay=googlevoicehat-soundcard` trong `/boot/firmware/config.txt`.
2. Cấu hình Hotspot `NetworkManager` (`SSID: SignCam-AI`, IP tĩnh `192.168.4.1/24`, mDNS `signcam.local`).
3. Đăng ký và kích hoạt dịch vụ `systemd` `signcam-edge.service` tự chạy khi cấp nguồn.

### 3.3. Tối ưu quang học OV5647 (Chống Crop góc nhìn POV)
- Cảm biến **OV5647** ở chế độ `1920×1080@30fps` cắt vùng tâm 16:9 làm hẹp mạnh trường nhìn bàn tay.
- `scripts/rpi4_edge/camera_service.py` khóa cứng mode **sensor binning 4:3 `640×480 @ 58.9 FPS`** (hoặc tùy chọn `1296×972 @ 46 FPS`) qua `Picamera2`/`libcamera` DMA, bảo toàn **100% Full FoV 4:3** và độ trễ khung tối thiểu (Latest-Frame, không tích lũy hàng đợi).

### 3.4. Giám sát dịch vụ trên Raspberry Pi 4B
```bash
sudo systemctl status signcam-edge.service
journalctl -u signcam-edge.service -f
vcgencmd measure_temp     # Kiểm tra nhiệt độ SoC BCM2711
vcgencmd get_throttled    # Kiểm tra trạng thái sụt áp (0x0 = ổn định)
```

---

## 4. QUY TRÌNH 3: KẾT NỐI ĐA CHẾ ĐỘ (COMPANION STREAMER & STANDALONE EDGE-AI)
- **Companion Streamer Mode (mặc định khi nối điện thoại/APK):**
  - HTTP API (`http://192.168.4.1/` hoặc `http://signcam.local/`): `/status`, `/stream`, `/stream.mjpg`, `/display?text=...`, `/play_pcm`.
  - WebSocket (`ws://192.168.4.1:81`): PULL `'f'` (trả khung JPEG mới nhất), `DISP:<chữ tiếng Việt>`, `VOL:<0.0..1.0>`, `botmode:on|off`, `PING`.
- **Standalone On-Board Edge-AI Mode:**
  - Trên 4GB RAM LPDDR4 của Raspberry Pi 4 Model B, hệ thống có thể phục vụ trực tiếp bản build `dist/` PWA cục bộ và chạy suy luận `onnxruntime` ARM64 mà không cần điện thoại cấu hình cao.

---

## 5. QUY TRÌNH 4: ĐÓNG GÓI ANDROID APK (CAPACITOR)
```bash
npm run build
npx cap sync android
cd android && .\gradlew.bat assembleDebug
```
- Xuất ra `android/app/build/outputs/apk/debug/app-debug.apk`.
- Kết nối điện thoại vào Wi-Fi `SignCam-AI`, nhập `192.168.4.1` hoặc `signcam.local` trong mục Cài đặt của ứng dụng.

---

## 6. BẢNG XỬ LÝ SỰ CỐ NHANH (TROUBLESHOOTING MATRIX)

| Hiện tượng | Nguyên nhân điển hình | Cách khắc phục ngay |
|---|---|---|
| `rpicam-hello` không thấy OV5647 | Lỏng cáp FFC 15-pin hoặc thiếu `dtoverlay=ov5647` | Tắt nguồn, lắp lại cáp FFC (mặt đồng hướng cổng HDMI), kiểm tra `/boot/firmware/config.txt` |
| Khung hình POV bị hẹp, mất ngón tay | Để nhầm mode 1080p 16:9 crop | Xác nhận `camera_service.py` dùng `640×480` (sensor binning 4:3 Full FoV) |
| `vcgencmd get_throttled` khác `0x0` | Powerbank hoặc dây USB-C không đủ dòng 5V/3A | Đổi sang Powerbank USB-C PD 5V/3A (15W) + dây ngắn lõi dày |
| Màn hình TFT ST7735 không sáng | Chưa bật `dtparam=spi=on` hoặc ngược chân DC/RST | Kiểm tra `ls /dev/spidev0.0` và đối chiếu GPIO 11/10/8/25/27 |
| Loa rè hoặc micro không thu | Thiếu overlay I2S hoặc chưa gắn tụ lọc nguồn loa | Kiểm tra `aplay -l` / `arecord -l`, giữ mức âm lượng ≤ 30% và gắn tụ 1000µF sát MAX98357A |
