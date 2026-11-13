# ⚙️ Sơ Đồ Cấu Trúc Phần Cứng & Danh Mục Linh Kiện (Hardware Schematic & BOM)
## Hệ Sinh Thái Mũ Thông Minh SignCam Hat ESP32-S3 (Dự án KHKT)

---

## 1. Bản Vẽ Cấu Trúc & Sơ Đồ Phối Cảnh Hệ Thống (Schematic Diagram)

![SignCam AI Smart Hat Hardware Schematic Diagram](file:///d:/Dowload/KHKT/reports/figures/signcam_hardware_schematic_1791087338539.jpg)

*Hình 1: Sơ đồ bóc tách linh kiện (Exploded View) và bố trí vật lý các module trên Mũ Thông Minh SignCam Hat.*

---

## 2. Sơ Đồ Khối Cấu Trúc Phần Cứng (Hardware Block Diagram)

```mermaid
graph TD
    subgraph POWER_MODULE ["1. Khối Nguồn (Phía sau Mũ - Đối trọng)"]
        BAT["Powerbank 5V USB-C"] -->|5V USB-C| SW["Công tắc gạt Nguồn"]
        SW -->|VBUS / 5V| ESP_5V["Đường cấp nguồn 5V"]
        GPIO3["GPIO 3 - Không kết nối (không có TP4056)"]
        GPIO1["GPIO 1 - Không kết nối (không đo ADC)"]
    end

    subgraph MCU_HUB ["2. Khối Vi Điều Khiển Trung Tâm (ESP32-S3 N16R8 CAM)"]
        ESP["ESP32-S3 N16R8 CAM (wmrx88.vn)<br>• Dual-Core 240MHz<br>• 8MB PSRAM, 16MB Flash<br>• WiFi SoftAP + BLE 5.0"]
    end

    subgraph VISION_MODULE ["3. Khối Thị Giác Góc Rộng (Lưỡi trai phía trước)"]
        CAM["Camera OV2640 NoIR 120°-160°"] ===|Cáp FPC 24-Pin D0-D7, VSYNC, HREF, PCLK| ESP
        MOSFET["MOSFET AO3400 (Kênh N)"] ---|GPIO 2 (LEDC PWM 5000Hz)| ESP
        MOSFET -->|Dòng cấp PWM| IR_LEDS["Dàn 6-8 LED Hồng Ngoại 850nm"]
    end

    subgraph AUDIO_IN_MODULE ["4. Khối Thu Âm Kỹ Thuật Số (Mặt trước vành mũ)"]
        INMP["Micro MEMS I2S INMP441"] -->|GPIO 4 (SCK Clock)| ESP
        INMP -->|GPIO 5 (WS Word Select)| ESP
        INMP -->|GPIO 6 (SD Serial Data In)| ESP
    end

    subgraph AUDIO_OUT_MODULE ["5. Khối Phát Âm Thanh (Bên hông vành mũ)"]
        MAX["Mạch giải mã DAC I2S MAX98357A 3W"] <--|GPIO 7 (BCLK Clock)| ESP
        MAX <--|GPIO 8 (LRC Word Select)| ESP
        MAX <--|GPIO 9 (DIN Data Out)| ESP
        MAX -->|Tín hiệu công suất Class D| SPK["Củ Loa Mini 4Ω 3W"]
        CAP["Tụ hóa Low ESR 1000µF / 6.3V"] -.->|Chống sụt áp tức thời| MAX
    end

    ESP_5V --> ESP
    ESP -->|3.3V Sạch| INMP
    ESP_5V --> MAX
```

---

## 3. Bảng Danh Mục Thiết Bị & Linh Kiện Cụ Thể (Bill of Materials - BOM)

| STT | Tên Thiết Bị / Linh Kiện | Mã Hiệu Kỹ Thuật (Part Number) | Thông Số Kỹ Thuật Cụ Thể | Vị Trí Lắp Ráp Trên Mũ | Vai Trò & Chức Năng |
|:---:|:---|:---|:---|:---|:---|
| **1** | **Bo mạch vi điều khiển trung tâm** | **ESP32-S3 N16R8 CAM (wmrx88.vn)** | • SoC: ESP32-S3 Dual-Core LX7 240MHz<br>• Bộ nhớ: **8MB PSRAM**, 16MB Flash<br>• Không dây: WiFi 802.11 b/g/n, BLE 5.0<br>• Cổng: USB Type-C, Socket FPC Camera 24-Pin | Hộp điều khiển phía sau nón (Gắn kèm Powerbank USB-C) | Xử lý nén ảnh JPEG, phát WiFi SoftAP WebSocket (`ws://192.168.4.1:81`), phát BLE Telemetry, xử lý âm thanh I2S |
| **2** | **Cảm biến Camera góc rộng NoIR** | **Module Camera OV2640 NoIR Fisheye** | • Độ phân giải: 2 Megapixel (1600x1200)<br>• Góc nhìn: **120° – 160° Wide-Angle**<br>• Bộ lọc: **NoIR (Không lọc hồng ngoại)**<br>• Giao tiếp: Cáp FPC 24-pin DVP Parallel | Mép chính giữa lưỡi trai nón, nghiêng chúc xuống $40^\circ - 45^\circ$ | Thu nhận toàn bộ cử chỉ bàn tay từ góc nhìn thứ nhất (POV); bắt trọn phổ sáng hồng ngoại 850nm ban đêm |
| **3** | **Module Micro kỹ thuật số** | **Micro MEMS I2S INMP441** | • Chuẩn giao tiếp: I2S Digital Audio<br>• Độ phân giải: 24-bit PCM<br>• Độ nhạy: -26 dBFS, SNR: 61 dBA<br>• Tần số đáp ứng: 60Hz – 15kHz | Mép trước vành mũ, chĩa về người đối diện | Thu âm tiếng nói người đối diện trong chế độ POV Avatar, thu âm người nói ở chế độ Trợ thính khử ồn |
| **4** | **Module Khuếch đại âm thanh số** | **DAC I2S MAX98357A** | • Mạch khuếch đại: Class D tích hợp DAC<br>• Công suất: **3.2W** (ở tải 4Ω, nguồn 5V)<br>• Hiệu suất: > 92% (Không tỏa nhiệt)<br>• Tốc độ lấy mẫu: 8kHz – 96kHz | Hông vành nón (gần vị trí tai) | Chuyển đổi dữ liệu âm thanh số từ ESP32 phát to ra loa ngoài không bị rè nhiễu tín hiệu |
| **5** | **Củ Loa Mini** | **Speaker Mini 4Ω 3W** | • Trở kháng: $4\Omega$<br>• Công suất định mức: $3\text{W}$<br>• Đường kính: $\Phi 28\text{mm} - 36\text{mm}$ | Vành hông mũ hướng về phía trước | Phát to tiếng nói Tiếng Việt khi hệ thống dịch ngôn ngữ ký hiệu ra giọng nói |
| **6** | **Nguồn di động Powerbank USB-C** | **Powerbank 5V USB-C** (cấp trực tiếp cho ESP32-S3, không qua mạch sạc rời) | • Điện áp ra: 5V qua cổng USB-C<br>• Cấp trực tiếp cho ESP32-S3, không qua mạch sạc rời<br>• Dung lượng theo powerbank thực tế sử dụng | Gắn trong hộp sau gáy nón | Cấp nguồn 5V liên tục; làm đối trọng công thái học cân bằng mũ |
| **7** | **Quản lý nguồn (Không dùng module sạc riêng)** | **Không dùng TP4056** | • Không lắp module sạc/bảo vệ rời<br>• Powerbank tự quản lý sạc/xả nội bộ<br>• Không có chân STAT nối về ESP32 | Cạnh hộp nguồn phía sau nón | ESP32 chỉ nhận 5V qua USB-C; không đọc trạng thái sạc |
| **8** | **Đèn rọi hồng ngoại ban đêm** | **6 – 8 bóng LED IR 850nm $\Phi 5\text{mm}$** | • Bước sóng: $850\text{nm}$ (Tối ưu cho OV2640)<br>• Điện áp thuận: $1.4\text{V} - 1.6\text{V}$<br>• Dòng định mức: $20\text{mA} - 40\text{mA}$/bóng | Bố trí đều 2 bên ống kính camera lưỡi trai | Rọi sáng bàn tay trong bóng tối mà mắt thường không nhìn thấy, không gây chói mắt người đội |
| **9** | **Mạch công suất điều khiển LED** | **MOSFET kênh N Logic-Level AO3400** (hoặc IRLZ44N) | • Điện áp mở cổng: $V_{GS(th)} \approx 1.2\text{V} - 2.5\text{V}$<br>• Dòng chịu tải: $I_D \le 5.7\text{A}$<br>• Trở kháng dẫn $R_{DS(on)} < 30\text{m}\Omega$ | Trên bo mạch điều khiển phụ | Điều chỉnh độ sáng đèn IR bằng tín hiệu xung PWM (LEDC Channel 2) từ 0% đến 100% |
| **10** | **Cầu điện trở đo pin (Không lắp)** | **Không lắp điện trở chia áp** | • Không lắp cầu 100k/100k<br>• GPIO 1 để trống, không đo ADC | Không lắp | Không đo điện áp pin; telemetry bat: chỉ báo nguồn USB 100% |
| **11** | **Điện trở đệm & Tụ lọc nguồn** | • Trở $220\Omega$ (Gate)<br>• Trở $10\text{k}\Omega$ (Pull-down Gate)<br>• Tụ hóa Low ESR $1000\mu\text{F}/6.3\text{V}$ | Tụ điện phân trở kháng thấp (Low ESR) | Mắc song song cực nguồn cấp cho Loa MAX98357A | Chống hiện tượng sụt áp nguồn (Brownout Reset) của ESP32 khi loa đánh âm lượng lớn |
| **12** | **Công tắc nguồn & Dây nối** | • Công tắc gạt 3 chân (Slide Switch)<br>• Dây điện silicon dẻo 28AWG / 30AWG | Dây nhiều sợi bọc silicon chịu gập | Luồn dọc mép đường chỉ may của nón | Bật/tắt nguồn toàn hệ thống và dẫn truyền tín hiệu bền bỉ |
| **13** | **Màn hình hiển thị trạng thái** | **TFT LCD 1.44 inch ST7735 128x128 SPI** | • Giao tiếp: SPI SCLK GPIO 36, MOSI GPIO 35, CS GPIO 34, DC GPIO 33, RST GPIO 21<br>• Đèn nền BL nối thẳng 3.3V<br>• Thư viện: TFT_eSPI theo firmware/platformio.ini | Hộp điều khiển trên mũ | Hiển thị trạng thái SignCam Ready, lỗi camera và trạng thái kết nối WiFi/BLE |

---

## 4. Bảng Sơ Đồ Phân Bổ Chân Nối (Pinout Matrix Table)

| Chân Module Ngoại Vi | Ký Hiệu Chân | Nối Vào Chân ESP32-S3 | Chế Độ Hoạt Động (I/O Mode) | Mô Tả Chức Năng Kỹ Thuật |
|:---|:---:|:---:|:---:|:---|
| **Camera OV2640** | FPC 24-Pin | Socket FPC Camera | Parallel DVP Bus | Truyền song song 8-bit dữ liệu ảnh JPEG tốc độ 20MHz |
| **Micro INMP441** | **SCK** | **GPIO 4** | I2S Clock Out | Xung nhịp đồng bộ bit thu âm kỹ thuật số |
| **Micro INMP441** | **WS** | **GPIO 5** | I2S Word Select | Chọn kênh âm thanh (Trái/Phải) |
| **Micro INMP441** | **SD** | **GPIO 6** | I2S Data In | Dữ liệu luồng âm thanh PCM đi vào vi điều khiển |
| **Micro INMP441** | **L/R** | **GND** | Ground | Thiết lập micro thu kênh Mono bên Trái |
| **Micro INMP441** | **VDD / GND** | **3.3V / GND** | Power Supply | Cấp nguồn sạch $3.3\text{V}$ từ bộ ổn áp LDO của bo mạch |
| **Loa MAX98357A** | **BCLK** | **GPIO 7** | I2S Clock Out | Xung nhịp bit giải mã âm thanh DAC |
| **Loa MAX98357A** | **LRC** | **GPIO 8** | I2S Word Select | Đồng bộ khung âm thanh DAC |
| **Loa MAX98357A** | **DIN** | **GPIO 9** | I2S Data Out | Dữ liệu âm thanh tiếng nói phát ra từ ESP32 |
| **Loa MAX98357A** | **GAIN** | **GND** | Configuration | Cố định mức tăng ích khuếch đại chuẩn $12\text{dB}$ |
| **Loa MAX98357A** | **VIN / GND** | **5V (VBUS) / GND** | Power Supply | Nguồn công suất 5V để đạt âm lượng tối đa $3.2\text{W}$ |
| **Đèn LED IR 850nm** | **Gate MOSFET**| **GPIO 2** | LEDC PWM Out | Xung PWM tần số $5000\text{Hz}$, độ phân giải 8-bit ($0 - 255$) |
| **Cầu phân áp Pin (Không lắp)** | **V-DIV** | **GPIO 1** | Không kết nối | Không đo ADC; telemetry bat: chỉ báo nguồn Powerbank USB-C 100% |
| **Màn hình TFT ST7735** | **SCLK / MOSI** | **GPIO 36 / GPIO 35** | SPI Clock / Data Out | Xung nhịp và dữ liệu SPI cho màn hình 1.44 inch |
| **Màn hình TFT ST7735** | **CS / DC / RST** | **GPIO 34 / GPIO 33 / GPIO 21** | SPI / Digital Out | Chọn chip, chọn lệnh/dữ liệu và reset màn hình |
| **Màn hình TFT ST7735** | **BL / VCC / GND** | **3.3V / 3.3V / GND** | Power Supply | Đèn nền nối thẳng 3.3V, luôn sáng khi có nguồn |
| **Trạng thái sạc (Không dùng)** | **STAT** | **GPIO 3** | Không kết nối | Không có TP4056 — nguồn Powerbank USB-C cấp trực tiếp |

---

## 5. Sơ Đồ Mạch Điện Nguyên Lý Nối Dây (ASCII Circuit Schema)

```
                       +---------------------------------------+
                       |         POWERBANK 5V USB-C         |
                       +-------------------+-------------------+
                                 (+)       |       (-)
                                  |        |        |
                                  |   [Công tắc]    |
                                  |        |        |
                         +--------+--------+--------+--------+
                         |  VBUS 5V                       GND |
                         |       POWERBANK USB-C 5V           |
                         |  USB-C 5V OUT          (Type-C)  |
                         +----+------+-------+---------------+
                              |      |       |
              +---------------+      |       +-------------------------+ (Không nối — GPIO 3 để trống, không có TP4056)
              |                      |                                 |
              |     +----------------+--------------------------+      |
              |     |                                           |      |
              ▼     ▼                                           |      |
        [Không lắp cầu phân áp]                                       |      |
        VBUS 5V (USB-C)                                      |      |
              |                                                 |      |
           [Khong lap]                                              |      |
              |                                                 |      |
              +----------> GPIO 1 không kết nối (không đo ADC)         |      |
              |                                                 |      |
           [Khong lap]                                              |      |
              |                                                 |      |
             GND                                                |      |
                                                                |      |
                                                                |      |
       +--------------------------------------------------------+------+-----+
       |                     ESP32-S3 N16R8 CAM (wmrx88.vn)                 |
       |                                                                      |
       |  [Cổng Camera FPC 24-Pin] <=====> Cáp FPC của Camera OV2640 NoIR 120°|
       |                                                                      |
       |  5V (VBUS)     3.3V       GND      GPIO 2    GPIO 1   GPIO 3         |
       +----+------------+----------+---------+---------+--------+------------+
            |            |          |         |
            |            |          |         +---> [Trở 220Ω] ---> Gate MOSFET (AO3400)
            |            |          |                                   |        |
            |            |          |               +-----[Trở 10kΩ]----+        |
            |            |          |               | (Kéo xả xuống GND)         |
            |            |          |              GND                           |
            |            |          |                                            |
            |            |          |       +--[ Dàn 6-8 LED IR 850nm ]<---------+ (Drain)
            |            |          |       |           |
            |            |          +-------+-----------+ (Source nối GND)
            |            |                  |
            |            |              (+) Nối nguồn 3.3V hoặc 5V (qua trở hạn dòng)
            |            |
            |   +--------+----------------------------+
            |   | (Nguồn 3.3V sạch cho Micro)         |
            |   |                                     |
            |   |          MICRO I2S INMP441          |
            |   |        +-------------------+        |
            |   +------->| VDD           GND |<-------+
            |            | L/R (Nối GND)     |        |
            | (GPIO 4) ->| SCK               |        |
            | (GPIO 5) ->| WS                |        |
            | (GPIO 6) ->| SD                |        |
            |            +-------------------+        |
            |                                         |
            +--------+----------------------------+   |
                     | (Nguồn công suất cho Loa)  |   |
                     |                            |   |
                     |      DAC I2S MAX98357A     |   |
                     |    +-------------------+   |   |
                     +--->| VIN           GND |<--+---+
                          | GAIN (Nối GND)    |   |
              (GPIO 7) -->| BCLK              |   |
              (GPIO 8) -->| LRC               |   |
              (GPIO 9) -->| DIN               |   |
                          |      SPK+   SPK-  |   |
                          +--------+-----+----+   |
                                   |     |        |
                                  [CỦ LOA 4Ω 3W]  |
                                                  |
                 [ Tụ hóa Low ESR 1000µF / 6.3V ]-+ (Mắc song song cực nguồn chống sụt áp)
```

---

## 6. Hướng Dẫn Lắp Ráp Vật Lý & Chuẩn Công Thái Học (Ergonomics)

1. **Phân bổ trọng lượng cân bằng (Weight Distribution):**
   - Đặt cụm Camera OV2640 và LED IR nhẹ (khoảng $12\text{g}$) ở **phía trước lưỡi trai**.
   - Đặt cụm Bo mạch ESP32-S3 và Powerbank USB-C 5V ($45\text{g}$) ở **phía sau gáy nón**.
   - Cách bố trí này tạo thế **đối trọng tự nhiên**, triệt tiêu lực kéo trì xuống sống mũi, giúp người dùng đội thoải mái suốt ngày dài.
2. **Kỹ thuật đi dây thẩm mỹ & chống đứt gãy:**
   - Sử dụng dây điện lõi nhiều sợi bọc silicon mềm dẻo (AWG 28 / AWG 30).
   - Luồn dây dọc theo đường viền may bên trong nón mũ, cố định bằng keo silicon mềm hoặc băng dính vải kỹ thuật.
3. **Chống nhiễu và bảo vệ mạch:**
   - Dây I2S của Micro và Loa cần đi cách xa đường dây xung PWM của đèn LED IR để tránh hiện tượng cảm ứng tiếng "è è" vào loa.
   - Bắt buộc gắn tụ hóa **$1000\mu\text{F} / 6.3\text{V}$ Low ESR** ngay sát chân nguồn module Loa MAX98357A để hấp thụ xung dòng tức thời khi phát âm thanh công suất lớn.

