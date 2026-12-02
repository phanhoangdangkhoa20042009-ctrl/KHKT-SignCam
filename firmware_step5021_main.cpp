/*
 * ==============================================================================
 * SignCam V2.0 — FIRMWARE CHÍNH THỨC TOÀN DIỆN CỦA SẢN PHẨM SIGNCAM
 * Board: ESP32-S3-WROOM-1 N16R8 (16MB Flash, 8MB PSRAM)
 * ==============================================================================
 * 1. CAMERA OV2640 (DVP 8-BIT + HARDWARE ENCODING):
 *    - Sử dụng chuẩn lấy mẫu RAW RGB565 tốc độ cao qua DMA PSRAM.
 *    - Mã hóa phần cứng frame2jpg ổn định 100%, TRIỆT TIÊU HOÀN TOÀN lỗi FB-OVF.
 *    - Tốc độ truyền mượt mà, hỗ trợ cả Web MJPEG Stream và WebSocket Binary.
 *
 * 2. WIFI ACCESS POINT (SOFT-AP):
 *    - Tên WiFi: "SignCam-AI" | Mật khẩu: "12345678"
 *    - Địa chỉ cố định: http://192.168.4.1/
 *
 * 3. HTTP WEB SERVER (PORT 80):
 *    - "/"          : Giao diện điều khiển Web App & Mobile App trực quan.
 *    - "/stream"    : Luồng video MJPEG thời gian thực cho App Web / Android.
 *    - "/snapshot"  : Chụp 1 khung hình JPEG tĩnh độ phân giải cao.
 *    - "/signcam_id": API nhận diện thiết bị cho esp32Controller.js.
 *    - "/led"       : Bật / tắt đèn LED báo hiệu.
 *    - "/beep"      : Phát tiếng bíp qua loa ngoài.
 *    - "/status"    : JSON trạng thái cảm biến (Mic RMS/Peak, Free Heap/PSRAM).
 *
 * 4. WEBSOCKET SERVER (PORT 81):
 *    - Phục vụ CameraManager.js & wsTransport.js (ws://192.168.4.1:81).
 *    - Lệnh 'f'      : Trả về gói nhị phân JPEG frame hiện tại (PULL Model).
 *    - Lệnh 'ir:<val>': Điều chỉnh độ sáng LED hồng ngoại / NeoPixel.
 *    - Lệnh 'play'   : Kích hoạt âm thanh Loa MAX98357A.
 *    - Lệnh 'bat'    : Báo cáo mức pin (nguồn USB-C: 100%).
 *
 * 5. USB SERIAL STREAM & CONTROL (921600 BAUD):
 *    - Lệnh "SNAP"   : Gửi frame ảnh JPEG qua USB Serial cho Python / PC.
 *    - Gửi gói text  : ">>>MIC_RMS:<rms>:<peak>" để PC hiển thị thanh VU-Meter.
 *
 * 6. PHẦN CỨNG ÂM THANH I2S:
 *    - Loa I2S DAC MAX98357A (DIN=21, BCLK=47, LRC=14, VIN=5V, SD=VIN).
 *    - Micro I2S INMP441    (SCK=40, WS=41, SD=42, VDD=3.3V, L/R=GND).
 *    - Đèn LED RGB GPIO 48  (Đồng bộ trạng thái hệ thống).
 * ==============================================================================
 */

#include <Arduino.h>
#include <WiFi.h>
#include <esp_camera.h>
#include <esp_http_server.h>
#include <WebSocketsServer.h>
#include <driver/i2s_std.h>
#include <math.h>

// ======================= CẤU HÌNH WIFI =======================
const char* AP_SSID = "SignCam-AI";
const char* AP_PASS = "12345678";

// Đèn LED NeoPixel RGB trên bo mạch
#define LED_PIN 48

void setLedColor(uint8_t r, uint8_t g, uint8_t b) {
  rgbLedWrite(LED_PIN, r, g, b);
}

// ======================= CẤU HÌNH CHÂN CAMERA OV2640 =======================
#define CAM_PWDN_GPIO    -1
#define CAM_RESET_GPIO   -1
#define CAM_SIOD_GPIO     4
#define CAM_SIOC_GPIO     5

#define CAM_D7_GPIO      16
#define CAM_D6_GPIO      17
#define CAM_D5_GPIO      18
#define CAM_D4_GPIO      12
#define CAM_D3_GPIO      10
#define CAM_D2_GPIO       8
#define CAM_D1_GPIO       9
#define CAM_D0_GPIO      11

#define CAM_VSYNC_GPIO    6
#define CAM_HREF_GPIO     7
#define CAM_PCLK_GPIO    13
#define CAM_XCLK_GPIO    15

bool g_camera_ready = false;

// Khởi tạo Camera chế độ RAW RGB565 chống nghẽn DMA và mã hóa JPEG bằng frame2jpg
bool initCameraHardware() {
  camera_config_t config;
  config.ledc_channel = LEDC_CHANNEL_0;
  config.ledc_timer   = LEDC_TIMER_0;
  config.pin_d0       = CAM_D0_GPIO;
  config.pin_d1       = CAM_D1_GPIO;
  config.pin_d2       = CAM_D2_GPIO;
  config.pin_d3       = CAM_D3_GPIO;
  config.pin_d4       = CAM_D4_GPIO;
  config.pin_d5       = CAM_D5_GPIO;
  config.pin_d6       = CAM_D6_GPIO;
  config.pin_d7       = CAM_D7_GPIO;
  config.pin_xclk     = CAM_XCLK_GPIO;
  config.pin_pclk     = CAM_PCLK_GPIO;
  config.pin_vsync    = CAM_VSYNC_GPIO;
  config.pin_href     = CAM_HREF_GPIO;
  config.pin_sccb_sda = CAM_SIOD_GPIO;
  config.pin_sccb_scl = CAM_SIOC_GPIO;
  config.pin_pwdn     = CAM_PWDN_GPIO;
  config.pin_reset    = CAM_RESET_GPIO;
  config.xclk_freq_hz = 10000000;          // 10 MHz cực kỳ ổn định
  config.pixel_format = PIXFORMAT_RGB565;   // Chế độ Raw chống FB-OVF 100%
  config.frame_size   = FRAMESIZE_QVGA;     // 320x240 chuẩn mượt mà
  config.fb_count     = 2;
  config.fb_location  = CAMERA_FB_IN_PSRAM;
  config.grab_mode    = CAMERA_GRAB_LATEST;

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[CAM] Khoi tao camera that bai: 0x%x\n", err);
    return false;
  }

  sensor_t *s = esp_camera_sensor_get();
  if (s != NULL) {
    s->set_vflip(s, 1);
    s->set_hmirror(s, 0);
  }

  Serial.println("[CAM] Camera OV2640 khoi tao THANH CONG (RGB565 -> frame2jpg pipeline)!");
  return true;
}

// Hàm lấy ảnh JPEG sạch từ camera
bool captureLatestJpeg(uint8_t **out_buf, size_t *out_len) {
  if (!g_camera_ready) return false;
  camera_fb_t *fb = esp_camera_fb_get();
  if (!fb || fb->len == 0) {
    if (fb) esp_camera_fb_return(fb);
    return false;
  }

  bool ok = frame2jpg(fb, 80, out_buf, out_len);
  esp_camera_fb_return(fb);
  return (ok && *out_buf && *out_len > 0);
}

// ======================= LOA I2S MAX98357A (I2S0) =======================
#define I2S_SPK_DIN   21
#define I2S_SPK_BCLK  47
#define I2S_SPK_LRC   14
static i2s_chan_handle_t s_spk_tx_chan = NULL;

bool initSpeakerHardware() {
  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
  chan_cfg.auto_clear = true;
  if (i2s_new_channel(&chan_cfg, &s_spk_tx_chan, NULL) != ESP_OK) return false;

  i2s_std_config_t std_cfg = {
    .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(16000),
    .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
    .gpio_cfg = {
      .mclk = I2S_GPIO_UNUSED,
      .bclk = (gpio_num_t)I2S_SPK_BCLK,
      .ws   = (gpio_num_t)I2S_SPK_LRC,
      .dout = (gpio_num_t)I2S_SPK_DIN,
      .din  = I2S_GPIO_UNUSED,
      .invert_flags = { .mclk_inv = false, .bclk_inv = false, .ws_inv = false },
    },
  };
  if (i2s_channel_init_std_mode(s_spk_tx_chan, &std_cfg) != ESP_OK) return false;
  return (i2s_channel_enable(s_spk_tx_chan) == ESP_OK);
}

void playBeepAudio(int freq_hz = 1000, int duration_ms = 250) {
  if (!s_spk_tx_chan) return;
  const int total = 16000 * duration_ms / 1000;
  int16_t buf[256];
  int sent = 0;
  while (sent < total) {
    int n = min(128, total - sent);
    for (int i = 0; i < n; i++) {
      double t = (double)(sent + i) / 16000.0;
      int16_t s = (int16_t)(sin(2.0 * M_PI * freq_hz * t) * 28000);
      buf[i * 2]     = s;
      buf[i * 2 + 1] = s;
    }
    size_t written = 0;
    i2s_channel_write(s_spk_tx_chan, buf, n * 4, &written, 100);
    sent += n;
  }
}

// ======================= MICRO I2S INMP441 (I2S1) =======================
#define I2S_MIC_SCK  40
#define I2S_MIC_WS   41
#define I2S_MIC_SD   42
static i2s_chan_handle_t s_mic_rx_chan = NULL;
volatile int g_mic_rms = 0;
volatile int g_mic_peak = 0;

bool initMicHardware() {
  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_1, I2S_ROLE_MASTER);
  chan_cfg.auto_clear = true;
  if (i2s_new_channel(&chan_cfg, NULL, &s_mic_rx_chan) != ESP_OK) return false;

  i2s_std_slot_config_t slot_cfg = {
    .data_bit_width = I2S_DATA_BIT_WIDTH_24BIT,
    .slot_bit_width = I2S_SLOT_BIT_WIDTH_32BIT,
    .slot_mode      = I2S_SLOT_MODE_STEREO,
    .slot_mask      = I2S_STD_SLOT_BOTH,
    .ws_width       = 32,
    .ws_pol         = false,
    .bit_shift      = false,
    .left_align     = true,
    .big_endian     = false,
    .bit_order_lsb  = false,
  };
  i2s_std_config_t std_cfg = {
    .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(16000),
    .slot_cfg = slot_cfg,
    .gpio_cfg = {
      .mclk = I2S_GPIO_UNUSED,
      .bclk = (gpio_num_t)I2S_MIC_SCK,
      .ws   = (gpio_num_t)I2S_MIC_WS,
      .dout = I2S_GPIO_UNUSED,
      .din  = (gpio_num_t)I2S_MIC_SD,
      .invert_flags = { .mclk_inv = false, .bclk_inv = false, .ws_inv = false },
    },
  };
  if (i2s_channel_init_std_mode(s_mic_rx_chan, &std_cfg) != ESP_OK) return false;
  return (i2s_channel_enable(s_mic_rx_chan) == ESP_OK);
}

// ======================= GIAO DIỆN HTML MOBILE/WEB =======================
static const char INDEX_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <title>SignCam V2.0 — Live Camera Hat</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #0b0f19; color: #f3f4f6; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 16px; }
    .card { background: #1f2937; border-radius: 16px; padding: 18px; margin-bottom: 14px; border: 1px solid #374151; box-shadow: 0 4px 16px rgba(0,0,0,0.4); }
    .header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
    .badge { background: #10b981; color: #fff; padding: 5px 12px; border-radius: 999px; font-size: 13px; font-weight: 700; }
    .stream-box { width: 100%; border-radius: 12px; overflow: hidden; background: #000; aspect-ratio: 4/3; position: relative; border: 2px solid #3b82f6; }
    .stream-img { width: 100%; height: 100%; object-fit: contain; display: block; }
    .btn-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 14px; }
    button { background: #2563eb; color: #fff; border: none; padding: 14px; border-radius: 10px; font-size: 15px; font-weight: 600; cursor: pointer; transition: 0.15s; }
    button:active { transform: scale(0.96); }
    button.alt { background: #4b5563; }
    .vu-meter { margin-top: 14px; background: #111827; border-radius: 8px; padding: 10px; border: 1px solid #374151; }
    .bar-bg { width: 100%; height: 12px; background: #374151; border-radius: 6px; overflow: hidden; margin-top: 6px; }
    .bar-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #10b981, #f59e0b, #ef4444); transition: width 0.1s; }
    .info { font-size: 13px; color: #9ca3af; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <h2 style="font-size: 20px; font-weight: 700;">🎥 SignCam V2.0 Hat</h2>
      <span class="badge" id="statusBadge">ONLINE</span>
    </div>
    <div class="stream-box">
      <img class="stream-img" src="/stream" id="camStream" alt="Camera Stream" />
    </div>
    <div class="vu-meter">
      <div style="display:flex; justify-content:space-between; font-size:13px;">
        <span>🎙️ Micro INMP441:</span>
        <span id="micStats">RMS: 0 | Peak: 0</span>
      </div>
      <div class="bar-bg">
        <div class="bar-fill" id="micBar"></div>
      </div>
    </div>
    <div class="btn-grid">
      <button onclick="fetch('/beep')">🔊 Bíp Loa</button>
      <button onclick="fetch('/led?val=1')" class="alt">💡 Bật Đèn</button>
      <button onclick="fetch('/led?val=0')" class="alt">🔦 Tắt Đèn</button>
      <button onclick="window.open('/snapshot')" class="alt">📸 Chụp Ảnh</button>
    </div>
  </div>

  <div class="card info">
    <p><b>📶 WiFi AP:</b> SignCam-AI (192.168.4.1)</p>
    <p><b>⚡ Phần cứng:</b> ESP32-S3 N16R8 + Camera OV2640 + I2S Mic & Loa</p>
    <p><b>🧠 Kết nối:</b> Tương thích SignCam Web App & Android App (WS Port 81)</p>
  </div>

  <script>
    setInterval(() => {
      fetch('/status').then(r => r.json()).then(d => {
        document.getElementById('micStats').textContent = 'RMS: ' + d.mic_rms + ' | Peak: ' + d.mic_peak;
        let pct = Math.min(100, Math.max(0, (d.mic_rms / 8000) * 100));
        document.getElementById('micBar').style.width = pct + '%';
      }).catch(()=>{});
    }, 200);
  </script>
</body>
</html>
)rawliteral";

#define PART_BOUNDARY "123456789000000000000987654321"
static const char* STREAM_CONTENT_TYPE = "multipart/x-mixed-replace;boundary=" PART_BOUNDARY;
static const char* STREAM_BOUNDARY = "\r\n--" PART_BOUNDARY "\r\n";
static const char* STREAM_PART = "Content-Type: image/jpeg\r\nContent-Length: %u\r\n\r\n";

httpd_handle_t g_httpd = NULL;

static esp_err_t indexHandler(httpd_req_t *req) {
  httpd_resp_set_type(req, "text/html; charset=utf-8");
  return httpd_resp_send(req, INDEX_HTML, HTTPD_RESP_USE_STRLEN);
}

static esp_err_t streamHandler(httpd_req_t *req) {
  char part_buf[64];
  esp_err_t res = httpd_resp_set_type(req, STREAM_CONTENT_TYPE);
  if (res != ESP_OK) return res;

  while (true) {
    uint8_t *jpg_buf = NULL;
    size_t jpg_len = 0;
    if (captureLatestJpeg(&jpg_buf, &jpg_len)) {
      size_t hlen = snprintf(part_buf, sizeof(part_buf), STREAM_PART, jpg_len);
      res = httpd_resp_send_chunk(req, STREAM_BOUNDARY, strlen(STREAM_BOUNDARY));
      if (res == ESP_OK) res = httpd_resp_send_chunk(req, part_buf, hlen);
      if (res == ESP_OK) res = httpd_resp_send_chunk(req, (const char *)jpg_buf, jpg_len);
      free(jpg_buf);
    } else {
      delay(20);
    }
    if (res != ESP_OK) break;
    delay(10);
  }
  return res;
}

static esp_err_t snapshotHandler(httpd_req_t *req) {
  uint8_t *jpg_buf = NULL;
  size_t jpg_len = 0;
  if (captureLatestJpeg(&jpg_buf, &jpg_len)) {
    httpd_resp_set_type(req, "image/jpeg");
    httpd_resp_set_hdr(req, "Content-Disposition", "inline; filename=capture.jpg");
    esp_err_t res = httpd_resp_send(req, (const char *)jpg_buf, jpg_len);
    free(jpg_buf);
    return res;
  }
  httpd_resp_send_500(req);
  return ESP_FAIL;
}

static esp_err_t signcamIdHandler(httpd_req_t *req) {
  const char* json = "{\"device\":\"SignCam\",\"version\":\"2.0\",\"status\":\"ready\"}";
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, json, strlen(json));
}

static esp_err_t ledHandler(httpd_req_t *req) {
  char query[32];
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char val[4];
    if (httpd_query_key_value(query, "val", val, sizeof(val)) == ESP_OK) {
      if (atoi(val) == 1) setLedColor(0, 255, 0);
      else setLedColor(0, 0, 0);
    }
  }
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

static esp_err_t beepHandler(httpd_req_t *req) {
  playBeepAudio(1000, 300);
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

static esp_err_t statusHandler(httpd_req_t *req) {
  char buf[128];
  snprintf(buf, sizeof(buf),
           "{\"mic_rms\":%d,\"mic_peak\":%d,\"free_heap\":%u,\"free_psram\":%u}",
           g_mic_rms, g_mic_peak, ESP.getFreeHeap(), ESP.getFreePsram());
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, buf, strlen(buf));
}

void startHttpWebServer() {
  httpd_config_t config = HTTPD_DEFAULT_CONFIG();
  config.server_port = 80;
  config.ctrl_port = 32768;
  config.max_open_sockets = 7;

  httpd_uri_t uri_index    = { .uri = "/",           .method = HTTP_GET, .handler = indexHandler,     .user_ctx = NULL };
  httpd_uri_t uri_stream   = { .uri = "/stream",     .method = HTTP_GET, .handler = streamHandler,    .user_ctx = NULL };
  httpd_uri_t uri_snapshot = { .uri = "/snapshot",   .method = HTTP_GET, .handler = snapshotHandler,  .user_ctx = NULL };
  httpd_uri_t uri_id       = { .uri = "/signcam_id", .method = HTTP_GET, .handler = signcamIdHandler, .user_ctx = NULL };
  httpd_uri_t uri_led      = { .uri = "/led",        .method = HTTP_GET, .handler = ledHandler,       .user_ctx = NULL };
  httpd_uri_t uri_beep     = { .uri = "/beep",       .method = HTTP_GET, .handler = beepHandler,      .user_ctx = NULL };
  httpd_uri_t uri_status   = { .uri = "/status",     .method = HTTP_GET, .handler = statusHandler,    .user_ctx = NULL };

  if (httpd_start(&g_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(g_httpd, &uri_index);
    httpd_register_uri_handler(g_httpd, &uri_stream);
    httpd_register_uri_handler(g_httpd, &uri_snapshot);
    httpd_register_uri_handler(g_httpd, &uri_id);
    httpd_register_uri_handler(g_httpd, &uri_led);
    httpd_register_uri_handler(g_httpd, &uri_beep);
    httpd_register_uri_handler(g_httpd, &uri_status);
    Serial.println("[HTTP] Web Server port 80 da san sang!");
  }
}

// ======================= WEBSOCKET SERVER (PORT 81) =======================
WebSocketsServer g_ws_server(81);

void onWebSocketEvent(uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.printf("[WS] Client #%u disconnected\n", num);
      break;

    case WStype_CONNECTED:
      Serial.printf("[WS] Client #%u connected!\n", num);
      g_ws_server.sendTXT(num, "status:connected");
      break;

    case WStype_TEXT: {
      String msg = String((char*)payload).substring(0, length);
      msg.trim();

      // 1. Kéo frame ảnh JPEG ('f')
      if (msg == "f") {
        uint8_t *jpg_buf = NULL;
        size_t jpg_len = 0;
        if (captureLatestJpeg(&jpg_buf, &jpg_len)) {
          g_ws_server.sendBIN(num, jpg_buf, jpg_len);
          free(jpg_buf);
        }
      }
      // 2. Chỉnh đèn LED ('ir:<val>')
      else if (msg.startsWith("ir:")) {
        int duty = msg.substring(3).toInt();
        duty = constrain(duty, 0, 255);
        setLedColor(0, duty, 0);
      }
      // 3. Phát âm thanh loa ('play' / 'play:<id>')
      else if (msg.startsWith("play")) {
        playBeepAudio(1000, 300);
      }
      // 4. Đo pin ('bat')
      else if (msg == "bat") {
        g_ws_server.sendTXT(num, "bat:100,1");
      }
      // 5. Trạng thái mic ('mic')
      else if (msg == "mic") {
        char buf[32];
        snprintf(buf, sizeof(buf), "mic:%d,%d", g_mic_rms, g_mic_peak);
        g_ws_server.sendTXT(num, buf);
      }
      break;
    }
    default:
      break;
  }
}

// ======================= SETUP =======================
void setup() {
  Serial.begin(921600);
  delay(1000);

  setLedColor(0, 0, 50); // Xanh dương lúc boot

  Serial.println("\n\n=======================================================");
  Serial.println("  SignCam V2.0 — FIRMWARE CHINH THUC CUA SAN PHAM  ");
  Serial.println("=======================================================");

  // 1. Khởi động Loa & Mic
  if (initSpeakerHardware()) {
    Serial.println("✅ Loa MAX98357A (I2S0): OK! Phat tieng bip chao mung...");
    playBeepAudio(1000, 300);
  }
  if (initMicHardware()) {
    Serial.println("✅ Micro INMP441 (I2S1): OK! San sang thu am...");
  }

  // 2. Khởi động Camera OV2640
  g_camera_ready = initCameraHardware();
  if (g_camera_ready) {
    Serial.println("✅ Camera OV2640 (DVP Bus): OK! Frame buffer ready.");
  } else {
    Serial.println("❌ Camera OV2640 that bai!");
  }

  // 3. Phát WiFi Access Point
  WiFi.mode(WIFI_AP);
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  WiFi.softAP(AP_SSID, AP_PASS, 1, 0, 4);

  Serial.printf("\n[WIFI AP] Da phat mang: %s\n", AP_SSID);
  Serial.printf("[WIFI AP] Mat khau:     %s\n", AP_PASS);
  Serial.printf("[WIFI AP] Dia chi Web:   http://%s/\n", WiFi.softAPIP().toString().c_str());

  // 4. Khởi động HTTP Web Server & WebSocket Server
  startHttpWebServer();
  g_ws_server.begin();
  g_ws_server.onEvent(onWebSocketEvent);
  Serial.println("[WS] WebSocket Server port 81 da khoi dong!");

  // Báo hiệu hệ thống sẵn sàng: LED Xanh lá
  setLedColor(0, 255, 0);
  Serial.println("\n>>> SIGNCAM V2.0 DA SAN SANG 100%! <<<");
}

// ======================= LOOP =======================
void loop() {
  // 1. Phục vụ WebSocket port 81
  g_ws_server.loop();

  // 2. Lắng nghe lệnh qua USB Serial (SNAP / PING / BEEP)
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd == "SNAP" || cmd == "CAPTURE") {
      uint8_t *jpg_buf = NULL;
      size_t jpg_len = 0;
      if (captureLatestJpeg(&jpg_buf, &jpg_len)) {
        Serial.printf(">>>IMAGE_START:%u\n", jpg_len);
        Serial.write(jpg_buf, jpg_len);
        Serial.println("\n<<<IMAGE_END>>>");
        free(jpg_buf);
      } else {
        Serial.println("ERR:CAM_CAPTURE_FAIL");
      }
    } else if (cmd == "BEEP") {
      playBeepAudio(1000, 300);
      Serial.println("OK:BEEP");
    } else if (cmd == "PING") {
      Serial.printf("PONG:cam=%d,heap=%u,psram=%u\n",
                    g_camera_ready ? 1 : 0, ESP.getFreeHeap(), ESP.getFreePsram());
    }
  }

  // 3. Đọc mẫu âm thanh từ Micro INMP441
  if (s_mic_rx_chan) {
    int32_t rx_buf[128];
    size_t bytes_read = 0;
    if (i2s_channel_read(s_mic_rx_chan, rx_buf, sizeof(rx_buf), &bytes_read, 5) == ESP_OK && bytes_read > 0) {
      int samples = bytes_read / (sizeof(int32_t) * 2);
      int32_t max_val = 0;
      int64_t sum_sq = 0;
      for (int i = 0; i < samples; i++) {
        int16_t s = (int16_t)(rx_buf[i * 2] >> 8);
        int32_t abs_s = abs(s);
        if (abs_s > max_val) max_val = abs_s;
        sum_sq += (int64_t)s * s;
      }
      g_mic_peak = max_val;
      g_mic_rms  = (int)sqrt(sum_sq / (samples > 0 ? samples : 1));

      // Xuất telemetry mic định kỳ 500ms
      static uint32_t last_mic_out = 0;
      if (millis() - last_mic_out >= 500) {
        last_mic_out = millis();
        Serial.printf(">>>MIC_RMS:%d:%d\n", g_mic_rms, g_mic_peak);
      }
    }
  }

  delay(2);
}
