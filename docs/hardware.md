# ⚙️ Thiết Kế Phần Cứng & Kết Nối Thiết Bị (Hardware Specification)

## 1. Danh sách Linh kiện (Bill of Materials - BOM)
1. **Vi điều khiển chính:** ESP32-S3 N16R8 CAM (wmrx88.vn) — ESP32-S3 Dual-Core 240MHz, 8MB PSRAM, cổng kết nối camera FPC 24-pin, USB Type-C. Đây là board khóa cứng theo firmware/include/config.h:4 và firmware/platformio.ini (board=lolin_s3), không phải XIAO ESP32-S3 Sense.
2. **Cảm biến Camera:** Module OV2640 **NoIR** (Không kính lọc IR, góc rộng 120°–160°) + Kính lọc dải thông hồng ngoại IR-Pass 850nm.
3. **Đèn rọi hồng ngoại:** 6–8 bóng LED IR 850nm 5mm bố trí quanh ống kính.
4. **Mạch công suất LED:** 1 MOSFET kênh N Logic-Level (AO3400 hoặc IRLZ44N) điều khiển độ sáng bằng PWM từ ESP32.
5. **Mạch khuếch đại âm thanh:** Module DAC I2S MAX98357A 3W nối với Loa mini 4Ω 3W gắn trên vành mũ.
6. **Mạch Micro I2S:** Cảm biến micro kỹ thuật số MEMS INMP441 độ nhạy cao.
7. **Nguồn điện:** Sạc dự phòng (Powerbank) USB-C 5V cấp trực tiếp cho ESP32-S3, bố trí ở hộp sau gáy làm đối trọng. KHÔNG sử dụng pin Li-Po rời và KHÔNG có mạch sạc TP4056, theo firmware/include/config.h:41-44.
8. **Đo pin / Trạng thái nguồn:** Không kết nối. GPIO 1 (ADC pin) và GPIO 3 (STAT sạc) để trống; telemetry `bat:` qua BLE chỉ báo nguồn USB (100%, đang cấp nguồn) do firmware/src/main.cpp readBatteryPercent()/isBatteryCharging() trả giá trị cố định cho nguồn Powerbank.

## 2. Sơ đồ nối dây (Pin Map - ESP32-S3 N16R8 CAM)

| Chức năng | Chân ESP32 | Ghi chú |
|---|---|---|
| Camera D0 - D7 | GPIO 11, 9, 8, 10, 12, 46, 17, 16 | Xe buýt dữ liệu song song 8-bit |
| Camera XCLK / PCLK | GPIO 15 / GPIO 13 | Xung nhịp hệ thống camera |
| Camera VSYNC / HREF | GPIO 6 / GPIO 7 | Xung đồng bộ khung hình |
| Camera SIOD / SIOC | GPIO 4 / GPIO 5 | Giao tiếp điều khiển I2C camera |
| Đèn LED IR 850nm | GPIO 2 | Điều khiển xung PWM (Channel 2) |
| Loa MAX98357A I2S | BCLK: GPIO 7, LRC: GPIO 8, DIN: GPIO 9 | Giao tiếp âm thanh kỹ thuật số |
| Micro INMP441 I2S | SCK: GPIO 4, WS: GPIO 5, SD: GPIO 6 | Giao tiếp thu âm kỹ thuật số |
| Màn hình TFT ST7735 1.44 inch SPI | SCLK: GPIO 36, MOSI: GPIO 35, CS: GPIO 34, DC: GPIO 33, RST: GPIO 21, BL: 3.3V | Hiển thị trạng thái hệ thống, BL nối thẳng 3.3V |
| Đo Pin ADC | GPIO 1 | Không kết nối (nguồn Powerbank USB-C) |
| Trạng thái sạc TP4056 | GPIO 3 | Không kết nối (không có TP4056) |

## 3. Giao thức Kết nối Không Dây
- **WiFi SoftAP (ws://192.168.4.1:81):** ESP32 tự phát mạng WiFi `SignCam-AI-Hat` (mật khẩu `SignCam2026`). Ứng dụng kết nối WebSocket và kéo ảnh (Pull Model) tốc độ cao để đảm bảo độ trễ thấp nhất.
- **Bluetooth Low Energy (BLE):** Sử dụng dịch vụ Nordic UART Service (NUS UUID: `6E400001-B5A3-F393-E0A9-E50E24DCCA9E`). ESP32 tự động phát sóng telemetry nguồn Powerbank (`bat:100,1` — 100%, đang cấp nguồn USB, không có Li-Po/TP4056), nhận lệnh điều chỉnh đèn IR (`ir:180`) và lệnh phát âm thanh.
