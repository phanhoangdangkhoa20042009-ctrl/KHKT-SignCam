#pragma once

// ================= CẤU HÌNH PHẦN CỨNG MŨ SIGNCAM ESP32-S3 =================
// Bo mạch: ESP32-S3-WROOM-1 N16R8 CAM (Dual Type-C, FPC Camera Slot)
// Ánh xạ chân chuẩn xác 100% theo phần cứng bo mạch thực tế

// 1. Cấu hình Camera OV2640 NoIR (Hồng ngoại không lọc IR)
#define CAM_PIN_PWDN    -1
#define CAM_PIN_RESET   -1
#define CAM_PIN_XCLK    15  // Clock camera chuẩn xác 100% (đã xác thực sensor 0x26 tại GPIO 15)
#define CAM_PIN_SIOD    4   // SCCB SDA
#define CAM_PIN_SIOC    5   // SCCB SCL

#define CAM_PIN_D7      16  // Y9
#define CAM_PIN_D6      17  // Y8
#define CAM_PIN_D5      18  // Y7 (Chân D5 chuẩn xác 100% của bus ESP32-S3: GPIO 18, đã xác thực chụp ảnh JPEG thật qua USB)
#define CAM_PIN_D4      12  // Y6
#define CAM_PIN_D3      10  // Y5
#define CAM_PIN_D2      8   // Y4
#define CAM_PIN_D1      9   // Y3
#define CAM_PIN_D0      11  // Y2
#define CAM_PIN_VSYNC   6
#define CAM_PIN_HREF    7
#define CAM_PIN_PCLK    13

// 2. Cấu hình Đèn LED trên bo mạch & LED Hồng Ngoại IR 850nm
#define LED_PIN         48  // LED tích hợp trên bo mạch ESP32-S3
#define IR_LED_PIN      3   // Điều khiển PWM MOSFET đèn IR (tách khỏi GPIO 2 của I2S Loa)
#define IR_LEDC_CHANNEL 2
#define IR_LEDC_FREQ    5000
#define IR_LEDC_RES     8

// 3. Cấu hình Mạch Loa I2S DAC (MAX98357A 3W)
// KHÓA 2026-11-10: Đã test thực tế kêu với PINSET B (v4) - DIN 9 / BCLK 7 / LRC 8, SD -> VIN
// CẢNH BÁO XUNG ĐỘT: GPIO 7 = CAM HREF, GPIO 8 = CAM D2, GPIO 9 = CAM D1 và TFT DC. Chỉ test riêng từng khối, không chạy camera + loa cùng lúc.
#define I2S_BCLK        7
#define I2S_LRC         8
#define I2S_DOUT        9

// 4. Cấu hình Micro I2S (INMP441)
// Sử dụng các chân hàng bên trái: GPIO 40 (SCK), 41 (WS), 42 (SD)
#define I2S_MIC_SCK     40
#define I2S_MIC_WS      41
#define I2S_MIC_SD      42

// 5. Nguồn: Sạc dự phòng USB-C → ESP32 trực tiếp (KHÔNG CÓ pin Li-Po / TP4056)
#define BATTERY_ADC_PIN 1   // Dự phòng
#define CHARGE_STAT_PIN 3   // Dự phòng

// 6. Cấu hình Mạng WiFi & BLE
#define AP_SSID         "SignCam-AI-Hat"
#define AP_PASS         "SignCam2026"
#define WS_PORT         81

// 7. Cấu hình TFT LCD 1.44" SPI ST7735 (Chuẩn Hardware FSPI trên Hàng Trên ESP32-S3)
#define TFT_SCLK_PIN    12  // SCL (Hardware FSPI Clock)
#define TFT_MOSI_PIN    11  // SDA (Hardware FSPI Data)
#define TFT_CS_PIN      10  // CS  (Hardware FSPI Chip Select)
#define TFT_DC_PIN      9   // DC  (Data / Command)
#define TFT_RST_PIN     14  // RES (Reset)
