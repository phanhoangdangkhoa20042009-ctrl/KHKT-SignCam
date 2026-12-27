# Thiết Kế Phần Cứng & Giao Thức Kết Nối (Hardware Specification)

## 1. Danh mục Linh kiện Cốt lõi (Raspberry Pi 4 Model B 4GB + OV5647)
1. **Máy tính nhúng trung tâm:** **Raspberry Pi 4 Model B (4GB RAM)** — Broadcom BCM2711 Quad-core ARM Cortex-A72 64-bit @ 1.5 GHz, 4GB LPDDR4-3200, GPU VideoCore VI, Wi-Fi băng tần kép 2.4/5.0 GHz 802.11ac, BLE 5.0, thẻ MicroSD A2 chạy Raspberry Pi OS Bookworm 64-bit (`3.456.000đ`).
2. **Cảm biến Camera POV:** **Mô-đun Camera OV5647 (5MP, tiêu cự 3.6mm)** góc rộng 130°–160° (tùy chọn NoIR ban đêm), kết nối cáp FFC **MIPI CSI-2 15-pin** vào cổng `CAMERA` (**chiếm 0 chân GPIO**), khóa cứng mode sensor binning 4:3 **`640×480 @ 58.9 FPS`** (hoặc `1296×972 @ 46 FPS`) để giữ 100% Full FoV 4:3 (`145.130đ`).
3. **Màn hình phụ đề Tiếng Việt:** TFT ST7735 1.44" `128×128` giao tiếp **Hardware SPI0** (`GPIO 11/10/8/25/27`, nguồn `3.3V`), render chữ Tiếng Việt Unicode có dấu & Avatar mini bằng `spidev` + `Pillow`.
4. **Âm thanh I2S Full-Duplex:** Micro MEMS **INMP441** (`3.3V` sạch, `GPIO 20` DIN) và mạch khuếch đại **MAX98357A** (`5V`, `GPIO 21` DOUT) dùng chung `BCLK=GPIO 18`, `LRCLK/WS=GPIO 19` + củ loa `4Ω 3W` (giới hạn mềm `30%`). Dự phòng Jack 3.5mm tích hợp trên Pi 4B / USB Audio.
5. **Nguồn & Công thái học Split-Wearable:** Vành mũ chỉ mang cụm cảm biến siêu nhẹ (< 35g); **Raspberry Pi 4 Model B** (gắn tản nhiệt nhôm) và **Powerbank USB-C PD 5V/3A (15W)** đặt trong hộp đeo thắt lưng/túi áo.

## 2. Bản đồ Chân 40-Pin BCM Tóm tắt
| Ngoại vi | Chân BCM (Vật lý) | Cấu hình `/boot/firmware/config.txt` |
|---|---|---|
| Camera OV5647 | Cổng `CAMERA` MIPI CSI-2 (0 GPIO) | `camera_auto_detect=0` + `dtoverlay=ov5647` |
| TFT ST7735 1.44" | `SCLK=11 (P23)`, `MOSI=10 (P19)`, `CE0=8 (P24)`, `DC=25 (P22)`, `RST=27 (P13)`, `VCC/BLK=3.3V` | `dtparam=spi=on` |
| I2S Full-Duplex (Mic + Loa) | `BCLK=18 (P12)`, `WS=19 (P35)`, `Mic DIN=20 (P38, 3.3V)`, `Loa DOUT=21 (P40, 5V)` | `dtparam=i2s=on` + `dtoverlay=googlevoicehat-soundcard` |

## 3. Mạng Cục Bộ & Kiến Trúc Edge-AI Kép
- **Hotspot `SignCam-AI` (5GHz/2.4GHz):** Cấu hình qua `NetworkManager` với IP tĩnh **`192.168.4.1/24`** và mDNS **`signcam.local`**.
- **Chế độ 1 — Companion Streamer:** Dịch vụ `scripts/rpi4_edge/` phát WebSocket **`ws://192.168.4.1:81`** (giao thức PULL `'f'`, `DISP:`, `VOL:`, `botmode`) và HTTP **`http://192.168.4.1`** (`/stream`, `/stream.mjpg`, `/status`, `/display`, `/play_pcm`), tương thích ngược 100% với WebApp & Android APK.
- **Chế độ 2 — Standalone On-Board Edge-AI:** Chạy trực tiếp ứng dụng PWA và suy luận `onnxruntime` ARM64 ngay trên 4GB RAM của Raspberry Pi 4 Model B mà không phụ thuộc điện thoại cấu hình cao.
