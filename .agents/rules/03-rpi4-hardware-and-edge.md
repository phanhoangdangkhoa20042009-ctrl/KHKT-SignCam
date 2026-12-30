# RULE: RASPBERRY PI 4B (4GB) + OV5647 EDGE HARDWARE & TOOLING

> **Hiệu lực:** Bắt buộc áp dụng cho mọi tác vụ liên quan đến phần cứng đeo/cầm tay, camera POV, màn hình TFT, loa/mic I2S, Hotspot `SignCam-AI`, và daemon `scripts/rpi4_edge/`.
> **Nguồn sự thật phần cứng:** `docs/HARDWARE_SIGNCAM.md` & `scripts/rpi4_edge/config.py`.

---

## 1. KHÓA PHẦN CỨNG CHUẨN (ĐÃ BỎ HOÀN TOÀN ESP32-S3 / OV2640)
- **Máy tính nhúng:** Raspberry Pi 4 Model B (4GB RAM), BCM2711 4x1.5GHz, Raspberry Pi OS Bookworm 64-bit, nguồn USB-C PD 5V/3A (15W).
- **Camera POV:** OV5647 (5MP, 3.6mm, MIPI CSI-2 15-pin, 0 GPIO).
  - **BẮT BUỘC** dùng mode `640x480 @ 58.9 FPS` (4:3 Full FoV) hoặc `1296x972 @ 46 FPS`.
  - **CẤM** dùng `1920x1080` vì sẽ crop cảm biến 4:3 làm hẹp góc nhìn thủ ngữ POV.
- **Màn hình TFT ST7735 1.44" (128x128, Hardware SPI0):**
  - `SCLK=BCM11 (Pin 23)`, `MOSI=BCM10 (Pin 19)`, `CE0=BCM8 (Pin 24)`, `DC=BCM25 (Pin 22)`, `RST=BCM27 (Pin 13)`, `VCC=3.3V`.
- **Âm thanh I2S Full-Duplex (chung BCLK/LRCLK):**
  - `BCLK=BCM18 (Pin 12)`, `LRCLK=BCM19 (Pin 35)`.
  - **Mic INMP441:** `SD=BCM20 (Pin 38)`, **BẮT BUỘC cấp 3.3V** (cấm 5V).
  - **Loa MAX98357A:** `DIN=BCM21 (Pin 40)`, cấp **5V**, âm lượng mặc định `30%`.
- **Mạng & Edge Daemon:**
  - Hotspot `SignCam-AI` (`192.168.4.1`, mDNS `signcam.local`), HTTP `:80`, WebSocket `:81`.
  - SQLite WAL lưu cục bộ tại `data/rpi4_edge.sqlite3` đồng bộ 2 chiều với Frontend IndexedDB.
  - Luôn giữ fallback Camera điện thoại / Webcam khi chưa kết nối Pi 4B.

---

## 2. CÔNG CỤ CHỌN LỌC TỪ `awesome-raspberry-pi` (CHỈ DÙNG ĐÚNG NHU CẦU)
Không cài đặt dàn trải; chỉ áp dụng các công cụ đã chọn lọc sau khi cần mở rộng hoặc vận hành RPi 4B:
1. **Quản trị Hotspot `SignCam-AI`:** `RaspAP-webgui` (quản lý `hostapd`/Wi-Fi qua web) hoặc `iotwifi` (AP + Client đồng thời trong Docker 8MB).
2. **Giám sát nhiệt & chống throttling AI:** `stressberry` (đo nhiệt độ khi chạy camera 58.9fps + MediaPipe) và `Pi Temperature Exporter` / `RPI tempmon`.
3. **Tối ưu streaming Video/Audio & màn SPI:** Tham khảo kiến trúc `Streaming-Rpi` (video <300ms + two-way audio) và `RV565` (đẩy RGB565 tốc độ cao ra màn hình SPI).
4. **Nâng cấp Voice AI offline trên mic INMP441:** `VoxRT` (wake-word, VAD, keyword spotting, streaming ASR tiêu tốn CPU thấp).
5. **Đóng gói & nhân bản thẻ nhớ SD Bookworm:** `sdm` / `pi-gen` / `PiShrink` (tạo ảnh `.img` chuẩn hóa, rút gọn dung lượng để flash nhanh).
6. **Debug ngoài hiện trường:** App `RaspController` hoặc `Termius`/`Wardterm` qua Hotspot `SignCam-AI`.
