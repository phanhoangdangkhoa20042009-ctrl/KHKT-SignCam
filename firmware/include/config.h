#pragma once

// ==============================================================================
// CẤU HÌNH PHẦN CỨNG SIGNCAM IOT HAT — ESP32-S3 N16R8
// Kiểm định chuyên sâu: LOA BÍP 1S TRONG 15S + ĐÈN 48 CHỚP ĐỒNG BỘ + CAM 60 FPS 1080P
// ==============================================================================

// 1. MÀN HÌNH TFT 1.44" ST7735 (SPI ĐỘC LẬP MỚI — TRIỆT TIÊU 100% XUNG ĐỘT)
#define TFT_SCLK_PIN    21  // SCL (CLK)  - Hàng Dưới, lỗ 4
#define TFT_MOSI_PIN    47  // SDA (MOSI) - Hàng Dưới, lỗ 5
#define TFT_CS_PIN      -1  // CS         - Nối thẳng GND (Hàng Dưới, lỗ 1)
#define TFT_DC_PIN      38  // DC (A0)    - Hàng Dưới, lỗ 12
#define TFT_RST_PIN     14  // RES (RST)  - Hàng Trên, lỗ 2

#define TFT_OLD_SCLK    12  // Bộ chân cũ trùng Camera (không dùng nữa)
#define TFT_OLD_MOSI    11
#define TFT_OLD_CS      10
#define TFT_OLD_DC      9

#define TFT_LOWER_SCLK  36  // Dự phòng Hàng Dưới
#define TFT_LOWER_MOSI  35
#define TFT_LOWER_CS    37
#define TFT_LOWER_DC    38
#define TFT_LOWER_RST   21

// 2. MICROPHONE I2S (INMP441 - 6 chân)
#define I2S_MIC_SCK     40  // SCK - Hàng Dưới
#define I2S_MIC_WS      41  // WS  - Hàng Dưới
#define I2S_MIC_SD      42  // SD  - Hàng Dưới
#define I2S_MIC_SCK_ALT 4   // SCK dự phòng

// 3. LOA I2S DAC (MAX98357A 3W - 5 chân)
// Bộ chân Hàng Dưới (Ưu tiên, độc lập không trùng chân 9 của TFT):
#define I2S_SPK_BCLK    2   // BCLK - Hàng Dưới
#define I2S_SPK_LRC     39  // LRC  - Hàng Dưới
#define I2S_SPK_DOUT    1   // DIN  - Hàng Dưới

// Bộ chân Hàng Trên (Dự phòng):
#define I2S_SPK_BCLK_ALT 7
#define I2S_SPK_LRC_ALT  8
#define I2S_SPK_DOUT_ALT 9

// Còi Buzzer phụ (nếu dùng còi 5V/3.3V nối chân 4)
#define BUZZER_PIN      4

// 4. ĐÈN LED TÍCH HỢP TRÊN BO MẠCH
#define LED_PIN         48  // WS2812 RGB NeoPixel tích hợp

// 5. CAMERA OV2640 (DVP 8-BIT)
#define CAM_PIN_PWDN    -1
#define CAM_PIN_RESET   -1
#define CAM_PIN_XCLK    15
#define CAM_PIN_SIOD    4
#define CAM_PIN_SIOC    5
#define CAM_PIN_D7      16
#define CAM_PIN_D6      17
#define CAM_PIN_D5      18
#define CAM_PIN_D4      12
#define CAM_PIN_D3      10
#define CAM_PIN_D2      8
#define CAM_PIN_D1      9
#define CAM_PIN_D0      11
#define CAM_PIN_VSYNC   6
#define CAM_PIN_HREF    7
#define CAM_PIN_PCLK    13
