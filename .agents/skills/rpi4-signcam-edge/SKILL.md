---
name: rpi4-signcam-edge
description: Skill chuyên biệt vận hành, debug và tối ưu Raspberry Pi 4 Model B (4GB, Bookworm 64-bit) + Camera OV5647 + ST7735 SPI0 + I2S INMP441/MAX98357A + Edge SQLite Daemon của dự án KHKT-SignCam. Kích hoạt khi làm việc với `scripts/rpi4_edge/`, `src/hardware/rpi4Controller.js`, GPIO/SPI/I2S, Hotspot `SignCam-AI`, hoặc đóng gói ảnh thẻ SD RPi4.
---

# RPi 4B + OV5647 SignCam Edge Skill

## 1. Tài liệu nguồn bắt buộc đọc trước
1. `docs/HARDWARE_SIGNCAM.md` — Sơ đồ chân 40-pin BCM, nguồn điện, cảnh báo phần cứng.
2. `scripts/rpi4_edge/config.py` — Cấu hình chuẩn SPI0, I2S, OV5647, HTTP `:80`, WS `:81`, SQLite.
3. `.agents/rules/03-rpi4-hardware-and-edge.md` — Quy tắc khóa phần cứng và danh sách công cụ chọn lọc.

## 2. Quy trình kiểm tra & Debug phần cứng RPi 4B
### A. Camera OV5647 (MIPI CSI-2)
- Kiểm tra giữ nguyên mode 4:3 Full FoV (`640x480 @ 58.9fps` hoặc `1296x972 @ 46fps`). Không chuyển `1920x1080` để tránh crop mất ngón tay ở rìa khung hình.
- Kiểm tra service `scripts/rpi4_edge/camera_service.py` và ngưỡng JPEG quality (`75`, range `30..95`).

### B. Màn hình ST7735 (Hardware SPI0) & Âm thanh I2S
- Xác nhận không trùng chân BCM:
  - SPI0: `11 (SCLK), 10 (MOSI), 8 (CE0), 25 (DC), 27 (RST)`.
  - I2S: `18 (BCLK), 19 (LRCLK), 20 (INMP441 SD - 3.3V), 21 (MAX98357A DIN - 5V)`.
- Nếu tối ưu tốc độ vẽ frame lên ST7735, tham khảo kỹ thuật đẩy buffer `RGB565` (mẫu `RV565`) và chỉ cập nhật vùng chữ thay đổi để chống nháy.

### C. Edge Daemon, SQLite WAL & Hotspot `SignCam-AI`
- Kiểm tra `scripts/rpi4_edge/server.py`, `database.py`, `signcam-edge.service`.
- Xác nhận đồng bộ 2 chiều với Frontend (`src/data/edgeDatabaseClient.js`, `src/hardware/rpi4Controller.js`) qua `192.168.4.1` / `signcam.local` (`:80` HTTP, `:81` WS).
- Chạy test kiểm chứng sau khi sửa:
  ```bash
  pytest tests/ -k "rpi4"
  npx vitest run
  ```

### D. Vận hành thực địa & Đóng gói Image (khi cần)
- Đo nhiệt độ/throttling trên RPi 4 khi stream 58.9fps liên tục bằng `stressberry` hoặc `vcgencmd measure_temp`.
- Quản trị Hotspot `SignCam-AI` bằng `RaspAP-webgui` hoặc `hostapd` chuẩn Bookworm.
- Đóng gói thẻ SD hoàn chỉnh để sao lưu/nhân bản bằng `sdm` + `PiShrink`.
