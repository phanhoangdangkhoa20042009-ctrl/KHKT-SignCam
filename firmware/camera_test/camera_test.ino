/*
 * SignCam V2.0 — Dual-Mode Camera & Mobile AP Server
 * Board: ESP32-S3-WROOM-1 N16R8 (Dual Type-C, TF Card)
 * Camera: TY-OV2640-75MM-V1.0
 * 
 * TÍNH NĂNG ĐẶC BIỆT:
 * 1. Tự phát WiFi Access Point: "SignCam-AI" (Mật khẩu: "12345678")
 *    -> Điện thoại chỉ cần kết nối WiFi này, truy cập http://192.168.4.1 là xem cam & điều khiển ngay!
 * 2. Đồng thời kết nối WiFi nhà nếu có
 * 3. Hỗ trợ đầy đủ Web App + Mobile App (Capacitor)
 */

#include "esp_camera.h"
#include <WiFi.h>
#include "esp_http_server.h"

// ===== CẤU HÌNH WIFI =====
const char* ap_ssid      = "SignCam-AI";      // Tên WiFi do ESP32 tự phát
const char* ap_password  = "12345678";        // Mật khẩu WiFi tự phát
const char* sta_ssid     = "KhoaPhannnnnnnnnnnnnnnnnnnnnnnnn"; // WiFi máy tính đang dùng
const char* sta_password = "aimabiet";

// Đèn LED tích hợp trên board ESP32-S3 CAM
#define LED_PIN 48

// ===== CẤU HÌNH CHÂN CAMERA CHO ESP32-S3 DUAL TYPE-C (CHÍNH XÁC 100%) =====
#define PWDN_GPIO_NUM    -1
#define RESET_GPIO_NUM   -1
#define XCLK_GPIO_NUM    15  // Dự phòng: 10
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

httpd_handle_t stream_httpd = NULL;
bool g_camera_ready = false;

// HTML giao diện điều khiển trên điện thoại (nhúng thẳng vào ESP32)
static const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>SignCam Mobile</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0b0f19; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 12px; }
    .card { background: #1f2937; border-radius: 16px; padding: 16px; margin-bottom: 12px; border: 1px solid #374151; }
    .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .badge { background: #059669; color: #fff; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .stream-box { width: 100%; border-radius: 12px; overflow: hidden; background: #000; aspect-ratio: 4/3; position: relative; }
    .stream-img { width: 100%; height: 100%; object-fit: contain; }
    .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
    button { background: #3b82f6; color: #fff; border: none; padding: 12px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; transition: 0.15s; }
    button:active { transform: scale(0.97); }
    button.alt { background: #374151; }
    .info { font-size: 13px; color: #9ca3af; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h2 style="font-size: 18px; font-weight: 700;">🎥 SignCam V2.0</h2>
      <span class="badge" id="statusBadge">ONLINE</span>
    </div>
    <div class="stream-box">
      <img class="stream-img" src="/stream" id="camStream" alt="Camera Stream" />
    </div>
    <div class="btn-grid">
      <button onclick="toggleLed(1)">💡 Bật Đèn</button>
      <button onclick="toggleLed(0)" class="alt">🔦 Tắt Đèn</button>
      <button onclick="changeRes('VGA')" class="alt">VGA (Chuẩn)</button>
      <button onclick="changeRes('QVGA')" class="alt">QVGA (Nhanh)</button>
    </div>
  </div>

  <div class="card info">
    <p><b>📶 WiFi AP:</b> SignCam-AI (192.168.4.1)</p>
    <p><b>⚡ Cảm biến:</b> OV2640 2MP (Góc FOV 75°)</p>
    <p><b>🧠 Hệ thống:</b> Sẵn sàng kết nối SignCam Web App & Android App</p>
  </div>

  <script>
    function toggleLed(val) {
      fetch('/led?val=' + val).catch(()=>{});
    }
    function changeRes(res) {
      fetch('/res?val=' + res).then(() => {
        const img = document.getElementById('camStream');
        img.src = '/stream?t=' + Date.now();
      }).catch(()=>{});
    }
  </script>
</body>
</html>
)rawliteral";

#define PART_BOUNDARY "123456789000000000000987654321"
static const char* STREAM_CONTENT_TYPE = "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char* STREAM_BOUNDARY = "\r\n--" PART_BOUNDARY "\r\n";
static const char* STREAM_PART = "Content-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

// Phục vụ giao diện HTML chính
static esp_err_t index_handler(httpd_req_t *req) {
  httpd_resp_set_type(req, "text/html");
  return httpd_resp_send(req, INDEX_HTML, HTTPD_RESP_USE_STRLEN);
}

// Phục vụ MJPEG stream
static esp_err_t stream_handler(httpd_req_t *req) {
  camera_fb_t * fb = NULL;
  esp_err_t res = ESP_OK;
  char part_buf[64];

  res = httpd_resp_set_type(req, STREAM_CONTENT_TYPE);
  if(res != ESP_OK) return res;

  while(true) {
    fb = esp_camera_fb_get();
    if (!fb) {
      res = ESP_FAIL;
    } else {
      size_t hlen = snprintf(part_buf, 64, STREAM_PART, fb->len);
      res = httpd_resp_send_chunk(req, STREAM_BOUNDARY, strlen(STREAM_BOUNDARY));
      if(res == ESP_OK) res = httpd_resp_send_chunk(req, part_buf, hlen);
      if(res == ESP_OK) res = httpd_resp_send_chunk(req, (const char *)fb->buf, fb->len);
      esp_camera_fb_return(fb);
    }
    if(res != ESP_OK) break;
  }
  return res;
}

// Chụp ảnh đơn (Snapshot)
static esp_err_t snapshot_handler(httpd_req_t *req) {
  camera_fb_t * fb = esp_camera_fb_get();
  if (!fb) {
    httpd_resp_send_500(req);
    return ESP_FAIL;
  }
  httpd_resp_set_type(req, "image/jpeg");
  httpd_resp_set_hdr(req, "Content-Disposition", "inline; filename=capture.jpg");
  esp_err_t res = httpd_resp_send(req, (const char *)fb->buf, fb->len);
  esp_camera_fb_return(fb);
  return res;
}

// Bật/tắt đèn LED
static esp_err_t led_handler(httpd_req_t *req) {
  char buf[32];
  if (httpd_req_get_url_query_str(req, buf, sizeof(buf)) == ESP_OK) {
    char val[4];
    if (httpd_query_key_value(buf, "val", val, sizeof(val)) == ESP_OK) {
      digitalWrite(LED_PIN, atoi(val) ? HIGH : LOW);
    }
  }
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

// Đổi độ phân giải
static esp_err_t res_handler(httpd_req_t *req) {
  char buf[32];
  if (httpd_req_get_url_query_str(req, buf, sizeof(buf)) == ESP_OK) {
    char val[16];
    if (httpd_query_key_value(buf, "val", val, sizeof(val)) == ESP_OK) {
      sensor_t * s = esp_camera_sensor_get();
      if (s) {
        if (strcmp(val, "QVGA") == 0) s->set_framesize(s, FRAMESIZE_QVGA);
        else if (strcmp(val, "VGA") == 0) s->set_framesize(s, FRAMESIZE_VGA);
      }
    }
  }
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

void startWebServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;

  httpd_uri_t index_uri = { .uri = "/", .method = HTTP_GET, .handler = index_handler, .user_ctx = NULL };
  httpd_uri_t stream_uri = { .uri = "/stream", .method = HTTP_GET, .handler = stream_handler, .user_ctx = NULL };
  httpd_uri_t snap_uri = { .uri = "/snapshot", .method = HTTP_GET, .handler = snapshot_handler, .user_ctx = NULL };
  httpd_uri_t led_uri = { .uri = "/led", .method = HTTP_GET, .handler = led_handler, .user_ctx = NULL };
  httpd_uri_t res_uri = { .uri = "/res", .method = HTTP_GET, .handler = res_handler, .user_ctx = NULL };

  if (httpd_start(&stream_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(stream_httpd, &index_uri);
    httpd_register_uri_handler(stream_httpd, &stream_uri);
    httpd_register_uri_handler(stream_httpd, &snap_uri);
    httpd_register_uri_handler(stream_httpd, &led_uri);
    httpd_register_uri_handler(stream_httpd, &res_uri);
    Serial.println("[HTTP] Web Server started on port 80!");
  }
}

bool initCamera(int xclk_pin) {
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
  config.pin_xclk     = xclk_pin;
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
  if (err == ESP_OK) {
    Serial.printf("[CAM] OV2640 init SUCCESS (XCLK=%d)!\n", xclk_pin);
    return true;
  }
  Serial.printf("[CAM] Init failed with XCLK=%d (0x%x)\n", xclk_pin, err);
  return false;
}

void setup() {
  Serial.begin(115200);
  delay(1500);

  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, LOW);

  Serial.println("\n==========================================");
  Serial.println("  SignCam V2.0 — ESP32-S3 Camera Server  ");
  Serial.println("==========================================");

  // 1. Thử khởi động Camera (XCLK=15 trước, nếu không được thử XCLK=10)
  g_camera_ready = initCamera(15);
  if (!g_camera_ready) {
    g_camera_ready = initCamera(10);
  }

  // 2. BẬT CHẾ ĐỘ ACCESS POINT (AP) — Tự phát WiFi riêng 2.4GHz (Channel 1)
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  WiFi.softAP(ap_ssid, ap_password, 1, 0, 4);
  Serial.printf("\n[AP] Đã phát mạng WiFi: %s\n", ap_ssid);
  Serial.printf("[AP] Mật khẩu WiFi: %s\n", ap_password);
  Serial.printf("[AP] Địa chỉ truy cập: http://%s/\n", WiFi.softAPIP().toString().c_str());

  // 3. Khởi động Web Server phục vụ stream & điều khiển
  startWebServer();

  // Nháy LED 2 lần báo hiệu khởi động hoàn tất
  for (int i = 0; i < 2; i++) {
    digitalWrite(LED_PIN, HIGH); delay(150);
    digitalWrite(LED_PIN, LOW); delay(150);
  }

  Serial.println("\n>>> HỆ THỐNG ĐÃ SẴN SÀNG! <<<");
  Serial.println("Hãy lấy điện thoại kết nối vào WiFi: SignCam-AI");
  Serial.println("Sau đó mở trình duyệt gõ: http://192.168.4.1/\n");
}

void loop() {
  delay(10000);
}
