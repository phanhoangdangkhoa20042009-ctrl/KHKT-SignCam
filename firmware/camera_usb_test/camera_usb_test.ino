/*
 * SignCam V2.0 — USB Direct Camera Test (Zero-WiFi)
 * Stream & Capture JPEG frames directly over USB Serial to PC
 * Board: ESP32-S3-WROOM-1 N16R8
 * Camera: TY-OV2640-75MM-V1.0
 */

#include "esp_camera.h"
#include <Arduino.h>

#define LED_PIN 48

// Pin config chuẩn cho ESP32-S3 Dual Type-C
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

bool g_cam_ok = false;
uint32_t g_frame_counter = 0;

bool initCam(int xclk) {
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
  config.pin_xclk     = xclk;
  config.pin_pclk     = PCLK_GPIO_NUM;
  config.pin_vsync    = VSYNC_GPIO_NUM;
  config.pin_href     = HREF_GPIO_NUM;
  config.pin_sscb_sda = SIOD_GPIO_NUM;
  config.pin_sscb_scl = SIOC_GPIO_NUM;
  config.pin_pwdn     = PWDN_GPIO_NUM;
  config.pin_reset    = RESET_GPIO_NUM;
  config.xclk_freq_hz = 20000000;
  config.pixel_format = PIXFORMAT_JPEG;
  config.frame_size   = FRAMESIZE_VGA;   // 640x480
  config.jpeg_quality = 10;              // Chất lượng cao
  config.fb_count     = 2;
  config.fb_location  = CAMERA_FB_IN_PSRAM;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&config);
  return (err == ESP_OK);
}

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  // Đợi cổng USB CDC kết nối
  delay(2000);

  Serial.println("\n=== SIGNCAM_USB_CAMERA_TEST_START ===");

  g_cam_ok = initCam(15);
  if (!g_cam_ok) {
    g_cam_ok = initCam(10);
  }

  if (g_cam_ok) {
    Serial.println("[CAMERA] STATUS: INIT_SUCCESS");
    digitalWrite(LED_PIN, HIGH); // Bật LED báo hiệu cam OK

    // Test capture 1 frame ngay lập tức
    camera_fb_t *fb = esp_camera_fb_get();
    if (fb && fb->len > 0) {
      Serial.printf("[CAMERA] TEST_FRAME_OK: Size=%u bytes, Width=%d, Height=%d\n",
                    fb->len, fb->width, fb->height);
      // Kiểm tra header JPEG (0xFF 0xD8)
      if (fb->buf[0] == 0xFF && fb->buf[1] == 0xD8) {
        Serial.println("[CAMERA] JPEG_HEADER_CHECK: PASS (0xFF 0xD8)");
      } else {
        Serial.println("[CAMERA] JPEG_HEADER_CHECK: INVALID");
      }
      esp_camera_fb_return(fb);
    } else {
      Serial.println("[CAMERA] TEST_FRAME_FAIL: fb is NULL");
    }
  } else {
    Serial.println("[CAMERA] STATUS: INIT_FAILED");
  }

  Serial.println("=== SIGNCAM_READY_FOR_COMMANDS ===");
}

void sendFrame() {
  if (!g_cam_ok) {
    Serial.println("ERR:CAMERA_NOT_READY");
    return;
  }

  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb) {
    Serial.println("ERR:CAPTURE_FAILED");
    return;
  }

  Serial.printf(">>>IMAGE_START:%u\n", fb->len);
  Serial.write(fb->buf, fb->len);
  Serial.flush();
  Serial.println("\n<<<IMAGE_END>>>");

  esp_camera_fb_return(fb);
  g_frame_counter++;
}

void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd == "SNAP" || cmd == "CAPTURE") {
      sendFrame();
    } else if (cmd == "PING") {
      Serial.printf("PONG:frames=%u,heap=%u\n", g_frame_counter, ESP.getFreeHeap());
    } else if (cmd == "LED_ON") {
      digitalWrite(LED_PIN, HIGH);
      Serial.println("OK:LED_ON");
    } else if (cmd == "LED_OFF") {
      digitalWrite(LED_PIN, LOW);
      Serial.println("OK:LED_OFF");
    }
  }

  // Tự động test capture ngầm mỗi 2 giây để đo FPS & bộ nhớ
  static uint32_t lastCheck = 0;
  if (millis() - lastCheck > 2000) {
    lastCheck = millis();
    if (g_cam_ok) {
      camera_fb_t *fb = esp_camera_fb_get();
      if (fb) {
        g_frame_counter++;
        Serial.printf("[HEARTBEAT] Frame #%u captured | Size=%u bytes | FreeHeap=%u\n",
                      g_frame_counter, fb->len, ESP.getFreeHeap());
        esp_camera_fb_return(fb);
      }
    }
  }
}
