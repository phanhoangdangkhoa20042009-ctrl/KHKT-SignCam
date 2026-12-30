# HARDWARE SIGNCAM — TÀI LIỆU PHẦN CỨNG CHUẨN (RASPBERRY PI 4B + OV5647)

> **Single Source of Truth cho toàn bộ phần cứng KHKT-SignCam.**
> Cập nhật: 2026-12-29 (Đã chuyển hoàn toàn sang **Raspberry Pi 4 Model B 4GB + OV5647**; tài liệu ESP32-S3/OV2640 cũ đã lưu trữ tại `archive/cleanup-2026-12/legacy-esp32-docs/`).
> Tham chiếu code gốc: [`scripts/rpi4_edge/config.py`](file:///c:/Users/Admin/.gemini/antigravity/scratch/KHKT-SignCam/scripts/rpi4_edge/config.py).

---

## 1. BO MẠCH TRUNG TÂM & MẠNG
- **Trung tâm xử lý:** Raspberry Pi 4 Model B (4GB RAM), SoC Broadcom BCM2711 (Quad-Core Cortex-A72 @ 1.5GHz).
- **Hệ điều hành:** Raspberry Pi OS Bookworm 64-bit.
- **Nguồn điện:** USB-C PD 5V / 3A (15W) ổn định.
- **Mạng cục bộ (Local-Only):**
  - Wi-Fi Hotspot: `SignCam-AI`
  - IP tĩnh: `192.168.4.1` | mDNS: `signcam.local`
  - HTTP API: Port `80` | WebSocket Stream: Port `81`
  - SQLite WAL Edge DB: `data/rpi4_edge.sqlite3`
- **Fallback:** Giữ Camera điện thoại / Webcam máy tính làm nguồn dự phòng khi chưa kết nối RPi 4B.

---

## 2. CAMERA POV — OV5647 (MIPI CSI-2)
- **Giao tiếp:** Cáp dẹt MIPI CSI-2 15-pin (0 chân GPIO).
- **Cấu hình khóa chuẩn (`CameraPovConfig`):**
  - Độ phân giải: `640x480` @ `58.9 FPS` (Sensor mode `4:3` Full FoV; phương án nét hơn: `1296x972 @ 46 FPS`).
  - `hflip = True`, `vflip = True`, `jpeg_quality = 75`.
  - **Cảnh báo:** KHÔNG dùng mode `1920x1080` vì sẽ crop cảm biến 4:3 làm hẹp góc nhìn bàn tay.

---

## 3. SƠ ĐỒ CHÂN HEADER 40-PIN (ĐÁNH SỐ BCM)

### A. Màn hình TFT ST7735 1.44" (128×128, Hardware SPI0)
| Tín hiệu TFT | Chân BCM | Chân Vật Lý (Header 40-pin) | Nguồn / Ghi chú |
|---|---|---|---|
| `SCL` (SCLK) | `BCM 11` | Pin 23 | Hardware SPI0 |
| `SDA` (MOSI) | `BCM 10` | Pin 19 | Hardware SPI0 |
| `CS` (CE0) | `BCM 8` | Pin 24 | SPI0 CE0 |
| `DC` | `BCM 25` | Pin 22 | Data/Command |
| `RES` (RST) | `BCM 27` | Pin 13 | Reset |
| `VCC` / `BLK` | — | **Pin 1** (`3.3V`) | Cấp nguồn 3.3V logic & đèn nền |
| `GND` | — | **Pin 6** (`GND`) | Nối đất chung |

### B. Micro INMP441 & Loa MAX98357A (I2S Full-Duplex)
Cả Mic và Loa dùng chung xung nhịp `BCLK` và `LRCLK`:

| Thiết bị | Tín hiệu | Chân BCM | Chân Vật Lý | Cảnh báo nguồn |
|---|---|---|---|---|
| **Chung (I2S)** | `BCLK` / `SCK` | `BCM 18` | Pin 12 | Chung cho cả Mic & Loa |
| **Chung (I2S)** | `LRCLK` / `WS` | `BCM 19` | Pin 35 | Chung cho cả Mic & Loa |
| **Mic INMP441** | `SD` (DIN vào Pi) | `BCM 20` | Pin 38 | Dữ liệu âm thanh I2S vào Pi |
| **Mic INMP441** | `VDD` | — | **Pin 17 (`3.3V`)** | **CHỈ CẤP 3.3V — CẤM CẤP 5V (CHÁY IC)** |
| **Mic INMP441** | `L/R` | — | **Pin 34 (`GND`)** | Kéo xuống GND chọn kênh trái |
| **Mic INMP441** | `GND` | — | **Pin 39 (`GND`)** | Nối đất Micro |
| **Loa MAX98357A** | `DIN` (DOUT từ Pi) | `BCM 21` | Pin 40 | Dữ liệu âm thanh I2S ra Loa |
| **Loa MAX98357A** | `VIN` | — | **Pin 2 / Pin 4 (`5V`)** | Cấp **5V** + hàn tụ lọc **`1000µF / 6.3V`** song song `Vin/GND`, âm lượng mặc định `30%` |
| **Loa MAX98357A** | `GND` | — | **Pin 14 (`GND`)** | Nối đất công suất loa & chân âm tụ `1000µF / 6.3V` |

---

## 4. DAEMON & KIỂM THỬ NHANH
- Service systemd: `scripts/rpi4_edge/signcam-edge.service` (`Restart=always`, `WatchdogSec=30`, `ExecStartPre` Boot POST)
- Script cài đặt 1 lệnh (Plug-and-Play, idempotent): `scripts/rpi4_edge/install_and_provision.sh`
- Tự kiểm tra phần cứng 5 phân hệ (POST) & API: `scripts/rpi4_edge/selftest.py`, `GET /api/health/hardware`
- Controller phía Web: `src/hardware/rpi4Controller.js`, `src/data/edgeDatabaseClient.js`, `src/ui/mobileControllerUI.js`
