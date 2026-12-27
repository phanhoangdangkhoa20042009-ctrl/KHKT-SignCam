# SignCam Edge Daemon — Raspberry Pi 4 Model B (4GB RAM) + Camera OV5647

Dịch vụ Python chạy trên **Raspberry Pi OS Bookworm 64-bit**, điều khiển đồng thời:
- **Camera OV5647 (5MP, 3.6mm, MIPI CSI-2):** khóa mode sensor binning 4:3 **`640×480 @ 58.9 FPS`** (giữ 100% Full FoV 4:3, không bị crop 16:9), Zero-Lag Latest-Frame.
- **Màn hình TFT ST7735 1.44" (Hardware SPI0):** `GPIO 11/10/8/25/27`, hiển thị chữ Tiếng Việt Unicode có dấu và Avatar mini (`botmode`).
- **Âm thanh I2S Full-Duplex (ALSA):** `BCLK=18`, `WS=19`, `INMP441 DIN=20 (3.3V)`, `MAX98357A DOUT=21 (5V)`, giới hạn âm lượng mềm mặc định `30%`.
- **Tương thích giao thức 100%:** HTTP `:80` (`/status`, `/signcam_id`, `/stream`, `/stream.mjpg`, `/display`, `/play_pcm`) và WebSocket `:81` (PULL `'f'`, `DISP:`, `VOL:`, `PING`, `botmode` + JSON commands).
- **CSDL SQLite WAL cục bộ (`database.py`):** Lưu cấu hình thiết bị OV5647 4:3, danh mục bài giảng VSL, mẫu cử chỉ `35×162` đồng bộ 2 chiều (`/api/signs/sync`), telemetry (`/api/telemetry`) và phiên dịch an toàn quyền riêng tư (`/api/sessions`).

## Cài đặt nhanh trên Raspberry Pi 4B
```bash
chmod +x scripts/rpi4_edge/setup_rpi4_bookworm.sh
sudo ./scripts/rpi4_edge/setup_rpi4_bookworm.sh
sudo reboot
```

## Chạy kiểm thử tự động trên Windows / Linux CI
```bash
.\.venv\Scripts\python.exe -m pytest tests/test_rpi4_edge_daemon.py -q
```
