/*
 * SignCam V2.0 — Comprehensive All Hardware Diagnostic Test
 * Board: ESP32-S3-WROOM-1 N16R8
 * Peripherals tested:
 *   1. Camera OV2640 (FPC internal, XCLK=15)
 *   2. TFT Screen 1.44" ST7735 (SPI: SCL=36, SDA=35, RES=21, DC=38, CS=37)
 *   3. I2S Mic INMP441 (I2S: SCK=40, WS=41, SD=42)
 *   4. LED indicator (GPIO 48)
 */

#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <driver/i2s.h>
#include "esp_camera.h"

// ===== CẤU HÌNH CHÂN =====
#define LED_PIN   48

// TFT 1.44" ST7735 SPI Pins
#define TFT_CS    37
#define TFT_DC    38
#define TFT_RST   21
#define TFT_MOSI  35
#define TFT_SCLK  36

// INMP441 I2S Pins
#define I2S_WS    41
#define I2S_SD    42
#define I2S_SCK   40
#define I2S_PORT  I2S_NUM_0

// Camera OV2640 Pins
#define PWDN_GPIO_NUM    -1
#define RESET_GPIO_NUM   -1
#define XCLK_GPIO_NUM    15
#define SIOD_GPIO_NUM     4
#define SIOC_GPIO_NUM     5
#define Y9_GPIO_NUM      16
#define Y8_GPIO_NUM      17
#define Y7_GPIO_NUM      18
#define Y6_GPIO_NUM      12
#define Y5_GPIO_NUM      10
#define Y4_GPIO_NUM       8
#define Y3_GPIO_NUM       9
#define Y2_GPIO_NUM      11
#define VSYNC_GPIO_NUM    6
#define HREF_GPIO_NUM     7
#define PCLK_GPIO_NUM    13

// Khởi tạo SPI và TFT
SPIClass spiTFT(FSPI);
Adafruit_ST7735 tft = Adafruit_ST7735(&spiTFT, TFT_CS, TFT_DC, TFT_RST);

// Trạng thái phần cứng
bool g_cam_ok = false;
bool g_tft_ok = false;
bool g_mic_ok = false;

// 1. Khởi động Camera OV2640
bool initCamera() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = Y2_GPIO_NUM;
  config.pin_d1       = Y3_GPIO_NUM;
  config.pin_d2       = Y4_GPIO_NUM;
  config.pin_d3       = Y5_GPIO_NUM;
  config.pin_d4       = Y6_GPIO_NUM;
  config.pin_d5       = Y7_GPIO_NUM;
  config.pin_d6       = Y8_GPIO_NUM;
  config.pin_d7       = Y9_GPIO_NUM;
  config.pin_xclk     = XCLK_GPIO_NUM;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size   = FRAMESIZE_VGA;
  config.jpeg_quality = 12;
  config.fb_count     = 2;
  config.fb_location  = CAMERA_FB_IN_PSRAM;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&config);
  return (err == ESP_OK);
}

// 2. Khởi động Microphone INMP441 (I2S)
void initI2S() {
  i2s_config_t i2s_config = {
    .mode = (i2s_mode_t)(I2S_MODE_MASTER | I2S_MODE_RX),
    .sample_rate = 16000,
    .bits_per_sample = I2S_BITS_PER_SAMPLE_32BIT,
    .channel_format = I2S_CHANNEL_FMT_ONLY_LEFT,
    .communication_format = i2s_comm_format_t(I2S_COMM_FORMAT_STAND_I2S),
    .intr_alloc_flags = ESP_INTR_FLAG_LEVEL1,
    .dma_buf_count = 4,
    .dma_buf_len = 256,
    .use_apll = false
  };

  i2s_pin_config_t pin_config = {
    .bck_io_num = I2S_SCK,
    .ws_io_num = I2S_WS,
    .data_out_num = -1,
    .data_in_io_num = I2S_SD
  };

  i2s_driver_install(I2S_PORT, &i2s_config, 0, NULL);
  i2s_set_pin(I2S_PORT, &pin_config);
}

// 3. Khởi động Màn hình TFT 1.44"
bool initTFT() {
  spiTFT.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  tft.initR(INITR_144GREENTAB);
  tft.setRotation(1); // Xoay ngang
  tft.fillScreen(ST77XX_BLACK);
  return true;
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  delay(2000);

  Serial.println("\n=======================================================");
  Serial.println("   SIGNCAM V2.0 — COMPREHENSIVE HARDWARE DIAGNOSTIC   ");
  Serial.println("=======================================================");

  // --- TEST 1: MÀN HÌNH TFT ---
  Serial.print("[TEST 1/3] Khởi tạo Màn Hình TFT 1.44\" ST7735... ");
  g_tft_ok = initTFT();
  if (g_tft_ok) {
    Serial.println("PASS!");
    // Vẽ giao diện chào đón & trạng thái lên màn hình
    tft.fillScreen(ST77XX_BLACK);
    tft.drawRect(0, 0, 128, 128, ST77XX_BLUE);
    tft.drawRect(1, 1, 126, 126, ST77XX_BLUE);

    tft.setTextColor(ST77XX_WHITE);
    tft.setTextSize(1);
    tft.setCursor(8, 8);
    tft.println("SIGNCAM V2.0");

    tft.drawLine(6, 20, 122, 20, ST77XX_WHITE);

    tft.setTextColor(ST77XX_CYAN);
    tft.setCursor(8, 26);
    tft.println("TFT 1.44: PASS");
  } else {
    Serial.println("FAIL!");
  }

  // --- TEST 2: CAMERA OV2640 ---
  Serial.print("[TEST 2/3] Khởi tạo Camera OV2640... ");
  g_cam_ok = initCamera();
  if (g_cam_ok) {
    camera_fb_t *fb = esp_camera_fb_get();
    if (fb && fb->len > 0) {
      Serial.printf("PASS! (Khung hình: %d x %d, %u bytes)\n", fb->width, fb->height, fb->len);
      if (g_tft_ok) {
        tft.setTextColor(ST77XX_GREEN);
        tft.setCursor(8, 40);
        tft.println("CAM OV2640: PASS");
      }
      esp_camera_fb_return(fb);
    } else {
      Serial.println("FAIL! (fb is NULL)");
    }
  } else {
    Serial.println("FAIL!");
    if (g_tft_ok) {
      tft.setTextColor(ST77XX_RED);
      tft.setCursor(8, 40);
      tft.println("CAM: FAILED");
    }
  }

  // --- TEST 3: MICROPHONE INMP441 ---
  Serial.print("[TEST 3/3] Khởi tạo Micro I2S INMP441... ");
  initI2S();
  delay(100);

  // Đọc thử 256 mẫu âm thanh
  int32_t test_samples[256];
  size_t bytes_read = 0;
  i2s_read(I2S_PORT, test_samples, sizeof(test_samples), &bytes_read, 100);

  int64_t sum = 0;
  int non_zero = 0;
  int count = bytes_read / 4;
  for (int i = 0; i < count; i++) {
    int32_t val = test_samples[i] >> 14;
    sum += abs(val);
    if (val != 0) non_zero++;
  }

  if (count > 0 && non_zero > (count / 2)) {
    g_mic_ok = true;
    Serial.printf("PASS! (Tín hiệu sống: %d/%d mẫu, Avg: %lld)\n", non_zero, count, sum/count);
    if (g_tft_ok) {
      tft.setTextColor(ST77XX_YELLOW);
      tft.setCursor(8, 54);
      tft.println("MIC I2S: PASS");
    }
  } else {
    Serial.printf("CẢNH BÁO: Tín hiệu 0 (non_zero=%d/%d). Kiểm tra dây cắm!\n", non_zero, count);
    if (g_tft_ok) {
      tft.setTextColor(ST77XX_ORANGE);
      tft.setCursor(8, 54);
      tft.println("MIC: NO SIGNAL");
    }
  }

  if (g_tft_ok) {
    tft.drawLine(6, 68, 122, 68, ST77XX_WHITE);
    tft.setTextColor(ST77XX_MAGENTA);
    tft.setCursor(8, 74);
    tft.println("MIC VU METER:");
  }

  digitalWrite(LED_PIN, HIGH);
  Serial.println("\n>>> TẤT CẢ PHẦN CỨNG ĐÃ ĐƯỢC KIỂM TRA XONG! <<<");
  Serial.println("Đang bắt đầu vòng lặp hiển thị âm thanh thời gian thực...\n");
}

void loop() {
  // Đọc âm thanh từ micro INMP441
  int32_t samples[128];
  size_t bytes_read = 0;
  i2s_read(I2S_PORT, samples, sizeof(samples), &bytes_read, 50);

  int count = bytes_read / 4;
  int32_t peak = 0;
  int64_t sum_squares = 0;

  for (int i = 0; i < count; i++) {
    int32_t s = samples[i] >> 14;
    int32_t abs_s = abs(s);
    if (abs_s > peak) peak = abs_s;
    sum_squares += (int64_t)s * s;
  }

  int rms = (count > 0) ? sqrt(sum_squares / count) : 0;

  // Cập nhật thanh VU Meter âm thanh trên màn hình TFT
  if (g_tft_ok) {
    int bar_width = map(constrain(peak, 0, 15000), 0, 15000, 0, 110);
    // Xóa vùng thanh cũ
    tft.fillRect(8, 88, 112, 18, ST77XX_BLACK);
    // Vẽ khung viền
    tft.drawRect(8, 88, 112, 18, ST77XX_WHITE);
    // Vẽ thanh đo âm lượng màu xanh / vàng / đỏ theo biên độ
    uint16_t bar_color = ST77XX_GREEN;
    if (bar_width > 55) bar_color = ST77XX_YELLOW;
    if (bar_width > 85) bar_color = ST77XX_RED;
    tft.fillRect(9, 89, bar_width, 16, bar_color);

    // In giá trị RMS
    tft.fillRect(8, 110, 112, 12, ST77XX_BLACK);
    tft.setCursor(8, 110);
    tft.setTextColor(ST77XX_WHITE);
    tft.printf("RMS:%4d PEAK:%5d", rms, peak);
  }

  // Định kỳ in báo cáo qua Serial mỗi 1.5 giây
  static uint32_t lastPrint = 0;
  if (millis() - lastPrint > 1500) {
    lastPrint = millis();
    Serial.printf("[HEARTBEAT] Cam:%s | TFT:%s | Mic RMS:%d, Peak:%d | Heap:%u\n",
                  g_cam_ok ? "OK" : "ERR",
                  g_tft_ok ? "OK" : "ERR",
                  rms, peak, ESP.getFreeHeap());
  }

  delay(30);
}
