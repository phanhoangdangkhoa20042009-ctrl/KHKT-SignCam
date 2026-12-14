# ESP32-S3 Hardware Bridge (`scripts/esp32_bridge/`)

Gói cầu nối phần cứng cục bộ (Cha → Mẹ → Con) chạy trên PC, kết nối trực tiếp ESP32-S3 qua USB Serial (`COM8 @ 921600 baud`) và cung cấp giao diện web + REST/MJPEG API tại `http://127.0.0.1:5000/`.

## Kiến trúc Cha → Mẹ → Con

```text
scripts/web_viewer.py                # Shim tương thích ngược (entrypoint CLI & re-export)
└── scripts/esp32_bridge/
    ├── __init__.py                  # Facade xuất công khai toàn bộ API gói
    ├── cli.py                       # Khởi chạy ThreadingHTTPServer + luồng serial_worker
    ├── serial_transport.py          # Giao thức UART, reconnect, BridgeState, chụp On-Demand
    ├── audio_streamer.py            # Truyền PCM 16-bit (512B / 14ms) xuống loa MAX98357A
    ├── http_handlers.py             # Bộ xử lý REST / MJPEG / TTS / APK & tải dashboard.html
    └── dashboard.html               # Giao diện quản trị phần cứng ESP32-S3
```

## Cách chạy

```bash
# Cách cũ (giữ tương thích ngược 100%)
python scripts/web_viewer.py

# Hoặc chạy trực tiếp module CLI
python -m scripts.esp32_bridge.cli
```

## Các Endpoint HTTP chính

| Endpoint | Phương thức | Mô tả |
|---|---|---|
| `/` hoặc `/index.html` | GET | Bảng điều khiển phần cứng (`dashboard.html`) |
| `/stream.mjpg` | GET | Luồng video MJPEG từ camera OV2640 (chế độ On-Demand 4s bảo vệ bus SPI ST7735) |
| `/snapshot` | GET | Ảnh JPEG tĩnh mới nhất |
| `/status`, `/mic`, `/ping` | GET | Trạng thái thiết bị, FPS, mức micro INMP441, âm lượng, góc xoay TFT |
| `/display`, `/rotate`, `/volume` | GET / POST | Hiển thị chữ trên ST7735, xoay màn hình (0–3), chỉnh âm lượng loa |
| `/cam_flip` | GET | Lật dọc (`v`) / gương ngang (`h`) camera OV2640 |
| `/beep`, `/speak`, `/play_pcm`, `/tts_proxy` | GET / POST | Phát beep, đọc TTS hoặc truyền PCM 16-bit xuống loa MAX98357A |
| `/recognition`, `/recognition/simulate` | GET | Đọc hoặc giả lập kết quả nhận diện Dual-Engine AI |
| `/apk` | GET | Tải gói Android APK cục bộ |
