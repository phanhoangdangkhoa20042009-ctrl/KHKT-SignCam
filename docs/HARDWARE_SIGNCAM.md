# HARDWARE_SIGNCAM.md — Thông Số & Sơ Đồ Mạch SignCam Hat (Raspberry Pi 4 Model B 4GB + OV5647)

> [!IMPORTANT]
> **NGUỒN SỰ THẬT DUY NHẤT VỀ PHẦN CỨNG SIGNCAM (Phiên bản 2026 — Embedded Linux SBC).**
> Nền tảng phần cứng chuẩn của dự án là **Raspberry Pi 4 Model B (4GB RAM)** kết hợp **Mô-đun Camera OV5647 (5MP, tiêu cự 3.6mm, MIPI CSI-2)**.
> *(Lưu ý: Bản lưu trữ cấu hình MCU cũ ESP32-S3 được giữ nguyên tại `archive/esp32s3-baseline-2026-12/` và `firmware/` để đối chiếu lịch sử.)*

---

## 1. TỔNG QUAN HỆ THỐNG (KIẾN TRÚC SPLIT-WEARABLE)

Thiết kế **Split-Wearable (Đeo tách khối công thái học)** đặt cụm cảm biến siêu nhẹ (< 35g: Camera OV5647 + Micro INMP441 + Màn hình TFT ST7735) trên vành mũ lưỡi trai, kết nối cáp mềm xuống hộp điều khiển đeo thắt lưng/túi áo chứa **Raspberry Pi 4 Model B (4GB RAM)** (kèm tản nhiệt nhôm thụ động) và **Powerbank USB-C PD 5V / 3A (15W)** — triệt tiêu hoàn toàn sức nặng cổ và nhiệt lượng trên đầu người đội.

| Thành phần | Model chuẩn Datasheet | Giao tiếp phần cứng | Nguồn cấp | Vị trí lắp đặt |
|---|---|---|---|---|
| **Máy tính nhúng trung tâm** | **Raspberry Pi 4 Model B (4GB RAM)** | SoC Broadcom BCM2711, ARM64 | **5V / 3A USB-C (15W)** | Hộp đeo thắt lưng / túi áo (tản nhiệt nhôm) |
| **Camera góc nhìn POV** | **Mô-đun Camera OV5647 (5MP, 3.6mm)** | **MIPI CSI-2 2-lane** (cáp FFC 15-pin, **0 chân GPIO**) | Cấp trực tiếp qua cổng `CAMERA` CSI | Mép trước lưỡi trai mũ (nghiêng 40°–45°) |
| **Màn hình phụ đề Tiếng Việt** | **TFT ST7735 1.44" 128×128** | **Hardware SPI0** (Header 40-pin BCM) | **3.3V** (Pin 1 / Pin 17) | Mặt trước vành mũ hướng người đối diện |
| **Micro kỹ thuật số** | **INMP441 MEMS I2S** | **PCM/I2S Full-Duplex** (Data In) | **3.3V sạch** (CẤM cắm 5V!) | Mép trước vành mũ hướng người nói |
| **Loa khuếch đại số** | **MAX98357A Class-D + Loa 4Ω 3W** | **PCM/I2S Full-Duplex** (Data Out) | **5V** (Pin 2 / Pin 4) | Hông vành mũ (hoặc dự phòng Jack 3.5mm / USB) |

---

## 2. THÔNG SỐ KỸ THUẬT RASPBERRY PI 4 MODEL B (4GB RAM) & OV5647

### 2.1. Máy tính nhúng Raspberry Pi 4 Model B (4GB RAM)
| Thông số | Giá trị chuẩn Datasheet |
|---|---|
| SoC / CPU | **Broadcom BCM2711**, Quad-core ARM Cortex-A72 (ARMv8 64-bit) @ **1.5 GHz** |
| Bộ nhớ RAM | **4GB LPDDR4-3200 SDRAM** (đủ chạy đồng thời Edge Daemon + PWA + `onnxruntime` ARM64) |
| Đồ họa / ISP | GPU **VideoCore VI** + bộ xử lý ảnh phần cứng ISP tích hợp (DMA zero-copy) |
| Lưu trữ | Thẻ **MicroSD 32GB/64GB chuẩn A2**, chạy **Raspberry Pi OS Bookworm (64-bit)** |
| Kết nối không dây | Wi-Fi băng tần kép **2.4 GHz & 5.0 GHz IEEE 802.11ac**, **Bluetooth 5.0 / BLE** |
| Cổng ngoại vi | 2 × USB 3.0, 2 × USB 2.0, Gigabit Ethernet, 2 × Micro-HDMI, **1 × cổng CAMERA MIPI CSI-2 15-pin**, **Header 40-pin GPIO (logic 3.3V)**, Jack Audio 3.5mm |
| Yêu cầu nguồn | **5V DC / 3A (15W)** qua cổng USB-C |

### 2.2. Mô-đun Camera OV5647 (5MP, tiêu cự 3.6mm) & Tối ưu Trường nhìn Full FoV 4:3
| Thông số | Giá trị & Lập luận kỹ thuật |
|---|---|
| Cảm biến ảnh | CMOS **OV5647** 5 Megapixel (`2592 × 1944`), kích thước điểm ảnh 1.4 µm |
| Ống kính | M12 tiêu cự **3.6mm** góc rộng (`130°–160°`, hỗ trợ phiên bản NoIR/IR ban đêm) |
| Giao tiếp | **MIPI CSI-2 (2-lane)** qua cáp dẹt **FFC 15-pin** → cắm trực tiếp cổng `CAMERA` trên Pi 4B (**chiếm 0 chân GPIO** trên Header 40-pin, triệt tiêu hoàn toàn xung đột bus với màn hình SPI và âm thanh I2S) |
| **Tối ưu quang học POV (BẮT BUỘC)** | **Không dùng mode `1920×1080 @ 30fps`** vì OV5647 cắt khung tâm (16:9 crop) làm mất góc rộng bàn tay POV.<br>**Khóa cứng mode sensor binning 4:3 `640×480 @ 58.9 FPS`** (hoặc **`1296×972 @ 46 FPS`**) qua `Picamera2` / `libcamera` DMA zero-copy để bảo toàn **100% trường nhìn Full FoV 4:3** và tốc độ gần 60 FPS, khớp trực tiếp đầu vào `256×192` của MediaPipe. |

---

## 3. MA TRẬN PHÂN BỔ CHÂN 40-PIN HEADER BCM (KHÔNG XUNG ĐỘT 100%)

> [!CAUTION]
> **QUY TẮC BẢO VỆ LOGIC 3.3V TRÊN RASPBERRY PI 4B:**
> - Toàn bộ chân GPIO của BCM2711 hoạt động ở mức logic **3.3V** (KHÔNG chịu được 5V — đưa 5V vào chân GPIO sẽ hỏng SoC vĩnh viễn).
> - **Micro INMP441** chỉ chịu tối đa **3.6V** — BẮT BUỘC nối chân nguồn `3.3V` (Pin 1 hoặc Pin 17), **TUYỆT ĐỐI KHÔNG** cắm vào Pin 2/4 (`5V`).
> - **Loa MAX98357A** dùng nguồn công suất `5V` (Pin 2 hoặc Pin 4) kèm giới hạn âm lượng phần mềm mặc định `30%`, trong khi 3 chân tín hiệu I2S (`BCLK`, `LRC`, `DIN`) nhận tín hiệu logic `3.3V` chuẩn từ Pi 4B.

### 3.1. Bus Hardware SPI0 — Màn hình TFT ST7735 1.44" (128×128)
Kích hoạt qua `dtparam=spi=on` trong `/boot/firmware/config.txt`:

| Chân module ST7735 | Chức năng | GPIO (BCM) | Chân vật lý (Header 40-pin) | Ghi chú |
|---|---|---|---|---|
| **SCL (SCLK)** | SPI0 Clock | **GPIO 11** | **Pin 23** | Hardware SPI0 SCLK |
| **SDA (MOSI)** | SPI0 Data Out | **GPIO 10** | **Pin 19** | Hardware SPI0 MOSI |
| **CS** | SPI0 Chip Select 0 | **GPIO 8** | **Pin 24** | Hardware SPI0 CE0 |
| **DC (A0)** | Data / Command | **GPIO 25** | **Pin 22** | GPIO Digital Out |
| **RES (RST)** | Hardware Reset | **GPIO 27** | **Pin 13** | GPIO Digital Out |
| **VCC & BLK** | Nguồn & Đèn nền | **3.3V** | **Pin 1** (hoặc **Pin 17**) | Cấp 3.3V sạch |
| **GND** | Mass chung | **GND** | **Pin 6** (hoặc **Pin 9/25**) | Mass hệ thống |

### 3.2. Bus PCM/I2S Full-Duplex — Micro INMP441 & Loa MAX98357A
Kích hoạt đồng thời thu & phát qua `dtoverlay=googlevoicehat-soundcard` (hoặc cấu hình ALSA I2S Full-Duplex) trên chung đường xung nhịp `BCLK` và `LRCLK/WS`:

| Linh kiện | Chân module | GPIO (BCM) | Chân vật lý (Header 40-pin) | Nguồn & Ghi chú |
|---|---|---|---|---|
| **Chung (Mic + Loa)** | **SCK / BCLK** | **GPIO 18** | **Pin 12** | PCM_CLK (Bit Clock chung I2S) |
| **Chung (Mic + Loa)** | **WS / LRC** | **GPIO 19** | **Pin 35** | PCM_FS (Word Select / LRCLK chung) |
| **Micro INMP441** | **SD** (Data Out → Pi In) | **GPIO 20** | **Pin 38** | PCM_DIN (Dữ liệu thu âm vào Pi) |
| **Micro INMP441** | **VDD / L-R / GND** | **3.3V / GND / GND** | **Pin 17 / Pin 34 / Pin 39** | Kênh Trái (Mono Left). **CẤM cắm 5V!** |
| **Loa MAX98357A** | **DIN** (Pi Out → Loa) | **GPIO 21** | **Pin 40** | PCM_DOUT (Dữ liệu phát tiếng Việt) |
| **Loa MAX98357A** | **VIN / GND** | **5V / GND** | **Pin 2 (hoặc Pin 4) / Pin 14** | Công suất Class-D 3W, tải 4Ω (âm lượng mềm mặc định 30%) |

*(Dự phòng linh hoạt: Khi demo tại hội trường hoặc khiếm thính dùng tai nghe, Pi 4B hỗ trợ trực tiếp cổng **Audio 3.5mm** tích hợp, **USB Mic/Loa** và **Bluetooth 5.0** qua ALSA/PulseAudio.)*

---

## 4. CẤU HÌNH HỆ ĐIỀU HÀNH RASPBERRY PI OS BOOKWORM 64-BIT

### 4.1. Cấu hình `/boot/firmware/config.txt`
```ini
# Kích hoạt Camera OV5647 qua MIPI CSI-2 (libcamera / Picamera2)
camera_auto_detect=0
dtoverlay=ov5647

# Kích hoạt Hardware SPI0 cho màn hình phụ đề TFT ST7735 1.44"
dtparam=spi=on

# Kích hoạt Bus PCM/I2S Full-Duplex cho Micro INMP441 + Loa MAX98357A
dtparam=i2s=on
dtoverlay=googlevoicehat-soundcard
```

### 4.2. Cấu hình Hotspot `NetworkManager` (Ép tĩnh IP `192.168.4.1/24` + mDNS `signcam.local`)
Giữ tương thích tức thì 100% với WebApp & Android APK mà không cần đổi địa chỉ mặc định:
```bash
sudo hostnamectl set-hostname signcam
sudo nmcli con add type wifi ifname wlan0 con-name SignCam-AI autoconnect yes ssid SignCam-AI
sudo nmcli con modify SignCam-AI 802-11-wireless.mode ap 802-11-wireless.band a ipv4.method shared ipv4.addresses 192.168.4.1/24
sudo nmcli con modify SignCam-AI wifi-sec.key-mgmt wpa-psk wifi-sec.psk "12345678"
sudo nmcli con up SignCam-AI
```
*(Băng tần `a` kích hoạt 5 GHz giảm nhiễu hội trường; có thể đổi sang `bg` cho băng tần 2.4 GHz nếu điện thoại cũ không hỗ trợ 5 GHz.)*

---

## 5. PHÂN TÍCH NGÂN SÁCH DÒNG (5V / 3A = 15W) & TẢN NHIỆT

| Khối tiêu thụ | Điện áp | Dòng điển hình | Dòng đỉnh | Ghi chú thiết kế |
|---|---|---|---|---|
| Raspberry Pi 4 Model B (4GB, tải Edge-AI / Streamer) | 5.0 V | 0.9 – 1.4 A | 1.8 A | Gắn tản nhiệt nhôm thụ động trong hộp thông gió đeo hông |
| Camera OV5647 MIPI CSI-2 (`640×480 @ 58.9fps`) | 3.3 V (nội bộ) | 0.14 A | 0.25 A | Không gây tải trên chân GPIO |
| Màn hình TFT ST7735 1.44" (đèn nền 3.3V) | 3.3 V | 0.04 A | 0.06 A | Ổn áp 3.3V trên Pi cấp dư công suất |
| Micro INMP441 I2S | 3.3 V | 0.002 A | 0.005 A | Tiêu thụ cực thấp (~1.4 mA) |
| Loa MAX98357A + Củ loa 4Ω 3W (giới hạn 30% âm lượng) | 5.0 V | 0.15 A | 0.45 A | Gắn thêm tụ lọc `1000µF / 6.3V` Low-ESR sát chân VIN–GND |
| **Tổng cộng toàn hệ thống** | **5.0 V** | **~1.25 – 1.75 A** | **~2.55 A** | **Nằm an toàn dưới ngưỡng 3.0A (15W) của Powerbank USB-C PD 5V/3A** |

---

## 6. BẢNG DỰ TOÁN LINH KIỆN THỰC TẾ (BOM — GIÁ THAM KHẢO VIỆT NAM 2026)

| STT | Linh kiện / Vật tư | Thông số chuẩn | Đơn giá tham khảo (VNĐ) |
|:---:|---|---|---:|
| 1 | **Raspberry Pi 4 Model B (4GB RAM)** | Broadcom BCM2711 4 nhân 1.5 GHz, 4GB LPDDR4, Wi-Fi 5GHz, BLE 5.0 | **3.456.000** |
| 2 | **Mô-đun Camera OV5647 (5MP)** | Ống kính 3.6mm góc rộng 130°–160°, cáp FFC MIPI CSI-2 15-pin | **145.130** |
| 3 | Thẻ nhớ MicroSD 32GB/64GB chuẩn A2 | Cài Raspberry Pi OS Bookworm 64-bit & mô hình Edge-AI ngoại tuyến | 150.000 – 220.000 |
| 4 | Bộ tản nhiệt nhôm thụ động + hộp bảo vệ đeo hông | Tản nhiệt SoC BCM2711 + gá đeo thắt lưng (Split-Wearable) | 80.000 – 140.000 |
| 5 | Màn hình màu TFT ST7735 1.44" 128×128 SPI | Hiển thị phụ đề Tiếng Việt có dấu trên mặt trước vành mũ | 45.000 – 75.000 |
| 6 | Micro kỹ thuật số MEMS INMP441 (I2S, 3.3V) | Thu lời nói người đối diện & âm thanh môi trường | 45.000 – 70.000 |
| 7 | Mạch khuếch đại MAX98357A + Củ loa mini 4Ω 3W | Phát giọng nói tiếng Việt & cảnh báo khiếm thị | 50.000 – 100.000 |
| 8 | Mũ lưỡi trai, cáp nối mềm & tụ lọc nguồn | Kết cấu đeo đầu siêu nhẹ (< 35g cụm cảm biến trên vành mũ) | 80.000 – 130.000 |
| 9 | Powerbank USB-C PD 5V / 3A (15W, 10.000mAh) | Nguồn di động đeo hông/túi áo (tùy chọn có sẵn hoặc mua kèm) | 280.000 – 450.000 |
| — | **Tổng cụm cốt lõi (mục 1–8, chưa gồm sạc dự phòng)** | **Nền tảng SBC Edge-AI độc lập, chạy được cả Standalone không cần điện thoại mạnh** | **~4.051.130 – 4.336.130** |

> *Ghi chú phép đo thực địa:* Các thông số vận hành thực tế trên bo mạch Raspberry Pi 4 Model B vật lý sau khi đóng hộp (`[Điền số liệu thực tế: nhiệt độ SoC °C sau 30 phút]`, `[Điền số liệu thực tế: dòng tiêu thụ trung bình A]`, `[Điền số liệu thực tế: FPS thực địa qua Wi-Fi 5GHz]`) sẽ được cập nhật trực tiếp sau phiên đo kiểm thực địa.
