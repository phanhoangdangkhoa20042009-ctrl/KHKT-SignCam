# HARDWARE_SIGNCAM.md — Thông Số & Sơ Đồ Mạch SignCam IoT Hat

> [!IMPORTANT]
> **BẮT BUỘC ĐỌC FILE NÀY** trước khi vẽ sơ đồ, phân tích mạch, thêm linh kiện,
> debug phần cứng, chọn GPIO, hoặc bất kỳ tác vụ liên quan đến phần cứng SignCam.
> File này là nguồn sự thật duy nhất về pinout và thông số linh kiện.

---

## 1. TỔNG QUAN HỆ THỐNG

| Thành phần | Model | Giao tiếp | Trạng thái |
|---|---|---|---|
| Vi điều khiển | ESP32-S3 N16R8 | — | ✅ Đang dùng |
| Màn hình | TFT ST7735 1.44" 128×128 | SPI | ✅ Đã nối dây |
| Microphone | INMP441 | I2S | ✅ Đã nối dây |
| Loa / Amp | MAX98357A | I2S | 🔧 Chờ nối |
| Camera | OV2640 160° 850nm | DVP 8-bit | 🔧 Chờ nối |

---

## 2. ESP32-S3 N16R8

![ESP32-S3 Block Diagram](hardware/esp32s3_block_diagram.jpg)
![ESP32-S3 Thông số](hardware/esp32s3_specs.jpg)
![ESP32-S3 WiFi & Bluetooth](hardware/esp32s3_wifi_bt_specs.jpg)

### Thông số chính (từ datasheet)
| Thông số | Giá trị |
|---|---|
| CPU | Xtensa dual-core 32-bit LX7, up to **240 MHz** |
| Flash | **16 MB** (N16) |
| PSRAM | **8 MB** (R8) — OPI PSRAM |
| ROM | 384 KB |
| SRAM | 512 KB |
| RTCSRAM | 16 KB |
| Working Voltage | **3.0V – 3.6V** |
| GPIOs | Up to **45** |
| ADC | 2 × 12-bit (up to 20 channels) |
| I2C | 2 interfaces |
| **I2S** | **2 interfaces** |
| **SPI** | **4 interfaces** |
| UART | 3 interfaces |
| USB | 1 × USB OTG |
| WiFi | 802.11 b/g/n, 2.4 GHz, up to 150 Mbps |
| Bluetooth | BT5, BLE, Bluetooth Mesh |
| Temperature | -40°C đến +65°C |

### GPIO đã phân bổ

| GPIO | Chức năng | Linh kiện | Ghi chú |
|---|---|---|---|
| **12** | SPI SCLK (SCL) | TFT ST7735 | Hardware FSPI Clock (HÀNG TRÊN, lỗ 4) |
| **11** | SPI MOSI (SDA) | TFT ST7735 | Hardware FSPI Data (HÀNG TRÊN, lỗ 5) |
| **10** | SPI CS | TFT ST7735 | Hardware FSPI Chip Select (HÀNG TRÊN, lỗ 6) |
| **9** | SPI DC | TFT ST7735 | Data/Command (HÀNG TRÊN, lỗ 7) |
| **14** | SPI RST (RES) | TFT ST7735 | Reset (HÀNG TRÊN, lỗ 2) |
| **40** | I2S SCK | INMP441 Mic | Bit Clock (HÀNG DƯỚI) |
| **41** | I2S WS | INMP441 Mic | Word Select (HÀNG DƯỚI) |
| **42** | I2S SD | INMP441 Mic | Data In (HÀNG DƯỚI) |
| **7** | I2S BCLK | MAX98357A Loa | Bit Clock - KHÓA 2026-11-10, đã test kêu (PINSET B) |
| **8** | I2S LRC | MAX98357A Loa | Word Select - KHÓA 2026-11-10, đã test kêu (PINSET B) |
| **9** | I2S DIN | MAX98357A Loa | Data Out ESP32 -> Loa - KHÓA 2026-11-10, đã test kêu (PINSET B) |

### Lưu ý quan trọng về GPIO trên ESP32-S3 N16R8 (Octal PSRAM 8MB)
> [!CAUTION]
> 1. **GPIO 33, 34, 35, 36, 37**: BỊ KHÓA BỞI OCTAL PSRAM (OPI PSRAM)! Tuyệt đối KHÔNG cắm ngoại vi vào các chân này vì bus bộ nhớ chiếm dụng, cắm vào màn hình sẽ mất tín hiệu SDA/MOSI dẫn đến màn hình trắng xóa 100%.
> 2. **GPIO 19 (D-) & GPIO 20 (D+)**: Chân USB Native. Không cắm ngoại vi khi dùng cổng USB phía dưới.
> 3. **GPIO 45, 46, 0, 48**: Chân Strapping / Bootloader / RGB LED.
> 4. **GPIO 8, 17, 18**: BỎ theo yêu cầu thiết kế.

---

## 3. MÀN HÌNH TFT ST7735 1.44"

![TFT ST7735 mặt trước](hardware/tft_st7735_1.44_front.jpg)
![TFT ST7735 demo hiển thị](hardware/tft_st7735_1.44_demo.jpg)

### Thông số
| Thông số | Giá trị |
|---|---|
| Model chip | ST7735 / ST7735S |
| Kích thước | 1.44 inch |
| Độ phân giải | **128 × 128** pixel |
| Màu sắc | RGB (65K màu, 16-bit) |
| Giao tiếp | **SPI** (4-wire) |
| Điện áp | **3.3V** (Cắm ray 3V3 hàng trên góc phải) |
| Backlight | Tích hợp, điều khiển qua chân BLK (cắm 3.3V) |
| Loại | **Normally White** — trắng màn khi mất MOSI/chưa khởi tạo |

### Chân module vật lý (8 chân, từ trái sang phải trên PCB)

```
GND  VCC  SCL  SDA  RES  DC   CS   BLK
 |    |    |    |    |    |    |    |
GND  3V3  12   11   14   9    10   3V3
[HÀNG DƯỚI]  [-------- HÀNG TRÊN TOÀN BỘ --------]
```

| Chân module | Tên khác | Nối vào ESP32-S3 | Vị trí trên bo |
|---|---|---|---|
| **GND** | Ground | **GND** | Hàng Dưới, lỗ 1 (ngoài cùng bên trái) |
| **VCC** | Power | **3V3** | Hàng Trên, lỗ 20 (ngoài cùng bên phải) |
| **SCL** | SCK / Clock | **GPIO 12** | Hàng Trên, lỗ 4 (chuẩn Hardware FSPI CLK) |
| **SDA** | MOSI / Data | **GPIO 11** | Hàng Trên, lỗ 5 (chuẩn Hardware FSPI MOSI) |
| **RES** | RST / Reset | **GPIO 14** | Hàng Trên, lỗ 2 (cạnh chân 5V) |
| **DC** | A0 / RS | **GPIO 9** | Hàng Trên, lỗ 7 (cạnh chân CS) |
| **CS** | Chip Select | **GPIO 10** | Hàng Trên, lỗ 6 (chuẩn Hardware FSPI CS) |
| **BLK** | Backlight | **3V3** | Hàng Trên, cắm chung ray 3.3V với VCC |

### Thư viện & cấu hình PlatformIO
```cpp
// config.h
#define TFT_SCLK_PIN 12
#define TFT_MOSI_PIN 11
#define TFT_CS_PIN   10
#define TFT_DC_PIN   9
#define TFT_RST_PIN  14

// main.cpp
Adafruit_ST7735 tft = Adafruit_ST7735(TFT_CS_PIN, TFT_DC_PIN, TFT_RST_PIN);
SPI.begin(TFT_SCLK_PIN, -1, TFT_MOSI_PIN, TFT_CS_PIN);
tft.initR(INITR_144GREENTAB);  // cho module 1.44" 128x128
```

---

## 4. MICROPHONE INMP441

![INMP441 Module & Pinout](hardware/inmp441_module_pinout.jpg)
![INMP441 Schematic & Notes](hardware/inmp441_schematic_notes.jpg)

### Thông số
| Thông số | Giá trị |
|---|---|
| Model | **INMP441** (chip SMD432) |
| Hình dạng module | **Tròn**, PCB đen, 6 chân hàn vàng |
| Giao tiếp | **I2S** (digital output) |
| Điện áp VDD | **1.8V – 3.3V** (max **3.6V** — TUYỆT ĐỐI không cắm 5V) |
| Độ nhạy | -26 dBFS |
| SNR | 61 dBA |
| Tần số | 100 Hz – 15 kHz |

### Pinout thực tế module tròn (6 chân)

```
      GND  VDD  LR
       o    o    o
          MIC
       o    o    o
      WS   SCK  SD
```

| Chân module | Tên đầy đủ | Nối vào ESP32-S3 | Ghi chú |
|---|---|---|---|
| **GND** | Ground | GND | |
| **VDD** | Power | Ray **3.3V** (CHUNG với VCC TFT) | KHÔNG cắm 5V |
| **LR** | L/R Clock — chọn kênh Left/Right | **GND** | GND = kênh Trái (Mono Left) |
| **WS** | Word Select — đồng bộ dữ liệu | GPIO **41** | I2S LRCK |
| **SCK** | Serial Clock — xung clock I2S | GPIO **40** | I2S BCLK |
| **SD** | Serial Data — dữ liệu âm thanh số (data out) | GPIO **42** | I2S DIN của ESP32 |

### Lưu ý kỹ thuật PCB (từ ảnh schematic)
> [!NOTE]
> - Cần trở **22–33Ω** nối tiếp trên đường BCLK (SCK) để hạn chế xung bị méo khi tốc độ cao
> - PCB layout: cần mass (GND) bao quanh đường tín hiệu I2S để chống nhiễu EMI
> - Tác dụng: hạn chế xung bị méo + giảm nhiễu EMI + tăng độ ổn định tín hiệu
> - Ferrite bead 600R/2A trên đường VDD giúp lọc nhiễu nguồn


---

## 7. BOARD ESP32-S3 — PINOUT VẬT LÝ

![ESP32-S3 Board Pinout](hardware/esp32s3_board_pinout.jpg)
![ESP32-S3 Peripherals](hardware/esp32s3_peripherals_specs.jpg)

### Hàng chân phía trên (từ trái sang phải trên board)
```
5V  14  13  12  11  10  9  46  8   18  17  16  15  4   EN  3V3
```

### Hàng chân phía dưới (từ trái sang phải trên board)
```
GND  19  20  21  47  48  45  0  35  36  37  38  39  40  41  42  2  1  RX  TX
```

### Thông số peripheral (từ ảnh datasheet)
| Peripheral | Số lượng |
|---|---|
| GPIO | **45** |
| SPI | **4** |
| LCD Interface | 1 (8–16 bit, RGB, I8080, MOTO6800) |
| DVP Camera | 1 (8–16 bit) |
| UART | **3** |
| I2C | **2** |
| I2S | **2** |
| RMT (TX/RX) | 1 |
| Pulse Counter | 1 |
| LED PWM | 8 channels |
| USB OTG | 1 (Full Speed) |
| USB Serial/JTAG | **1** |
| MCPWM | 2 |
| SDIO | 1 (2 card slots) |
| GDMA | 5 RX + 5 TX channels |
| TWAI (CAN 2.0) | 1 |
| SAR ADC | 2 × 12-bit, 20 channels |
| Cảm biến nhiệt độ | 1 |
| Touch GPIO | 14 |
| Timer | 4×54-bit + 1×52-bit + 3 Watchdog |

---

## 8. SƠ ĐỒ ĐẤU NỐI TỔNG THỂ

![Sơ đồ cắm dây trực quan dạng thẻ](hardware/so_do_truc_quan_de_nhin.png)
![Sơ đồ mạch điện nối dây chi tiết](hardware/wiring_diagram_full.png)

### Sơ đồ chi tiết TFT + Mic + Loa (Đã bổ sung Loa MAX98357A):
- **TFT ST7735**: Cấp 3.3V, SPI Hardware (MOSI=35, SCLK=36, CS=37, DC=38, RST=21, BLK=3.3V)
- **INMP441 Mic**: Cấp 3.3V (CHUNG ray VCC TFT), I2S (SCK=40, WS=41, SD=42, L/R=GND)
- **MAX98357A Loa**: Cấp **5V** (lấy từ chân 5V của board ESP32), I2S PINSET B đã test kêu 2026-11-10 (BCLK=7, LRC=8, DIN=9, SD=VIN, GAIN=trống)

### Nguồn điện
```
USB 5V ─────────────────────────────────┬──> VIN Loa MAX98357A
       │                                
       └──> Onboard Regulator (ESP32) ──> Ray 3.3V
                                              │
                              ┌───────────────┼───────────────┐
                           VCC TFT         VDD Mic        BLK TFT
```

> [!CAUTION]
> - **INMP441 max 3.6V** — cắm 5V là **CHÁY NGAY**.
> - **TFT ST7735 max 3.3V** — cắm ray 3.3V.
> - **MAX98357A Loa**: Cấp 5V trực tiếp từ chân 5V của ESP32-S3 để công suất ra loa đạt tối đa 3W (không được cắm 5V này sang Mic hay TFT).

---

## 9. UPLOAD FIRMWARE

| Thông tin | Giá trị |
|---|---|
| Cổng serial | **COM11** |
| Baud rate | **115200** |
| Board PlatformIO | `lolin_s3` |
| Memory type | `qio_qspi` |
| Flash size | 16MB |
| Upload command | `pio run -d firmware -e esp32s3_cam -t upload --upload-port COM11` |

---

## 10. LỊCH SỬ XÁC NHẬN

| Ngày | Xác nhận |
|---|---|
| 2026-11-05 | GPIO 35,36,37,38,21,33,34 toggle OK — ESP32-S3 phần cứng sống |
| 2026-11-05 | Màn hình chớp theo GPIO pulse 1Hz — dây nối & chip ST7735 OK |
| 2026-11-07 | SCL trên module = SCLK GPIO 36; SDA = MOSI GPIO 35 |
| 2026-11-07 | VCC TFT chung VDD Mic trên ray 3.3V — đã xác nhận an toàn |
| 2026-11-07 | Hoàn thiện sơ đồ Loa MAX98357A về HÀNG DƯỚI (VIN=5V/3V3, BCLK=2, LRC=39, DIN=1, SD=NC, GAIN=NC) |
