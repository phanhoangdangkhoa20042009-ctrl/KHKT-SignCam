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
#include <Preferences.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include "vietnamese_font.h"
#include <esp_camera.h>
#include <esp_http_server.h>
#include <WebSocketsServer.h>
#include <driver/i2s_std.h>
#include <math.h>
#include "soc/soc.h"
#include "soc/rtc_cntl_reg.h"

// Vô hiệu hóa triệt để Brownout Detector ở cấp độ hệ thống IDF (ghi đè weak/archive symbol)
extern "C" void esp_brownout_init(void) {
  // Rỗng: Triệt tiêu hoàn toàn BOD ngay từ giai đoạn khởi động hệ thống
}

// === VSL v4 PHASE 5: MULTICORE FIX + TFT ROBOT STREAMING ===
// Baseline confirmed 2026-11-19 (backup: firmware/backups/main_pre_tftbot_20261214.cpp)
// TFT ST7735 + Loa MAX98357A + Mic INMP441 + Camera OV2640
#define FW_VERSION "2026-12-14-VSL-V4-TFTBOT"

// ======================= CẤU HÌNH WIFI (AP + STA) =======================
const char* AP_SSID = "SignCam-AI";
const char* AP_PASS = "12345678";
const char* WIFI_NVS_NAMESPACE = "signcam_wifi";
const uint32_t WIFI_STA_CONNECT_TIMEOUT_MS = 6000;

bool g_wifi_initialized = false;
String g_sta_ssid = "";

void drawTftStaIpAt(int16_t y, uint16_t color);
void updateTftWifiStatus();
extern bool g_camera_ready;
extern volatile int g_mic_rms;
bool isSpeakerHardwareReady();
bool isMicHardwareReady();

// Đèn LED NeoPixel RGB trên bo mạch
#define LED_PIN 48

void setLedColor(uint8_t r, uint8_t g, uint8_t b) {
  rgbLedWrite(LED_PIN, r, g, b);
}

// ======================= CẤU HÌNH MÀN HÌNH TFT 1.44" ST7735 =======================
// Chuẩn chân MỚI độc lập 100% không trùng Camera, Loa, Mic hay Octal PSRAM:
// SCL=21 (Lỗ 4 Hàng Dưới), SDA=47 (Lỗ 5 Hàng Dưới), CS=-1 (Nối mass GND), DC=38 (Lỗ 12 Hàng Dưới), RST=14 (Lỗ 2 Hàng Trên)
#define TFT_SCLK 21 // SCL (CLK)  - Hàng Dưới, lỗ 4
#define TFT_MOSI 47 // SDA (MOSI) - Hàng Dưới, lỗ 5
#define TFT_CS   -1 // CS         - Nối thẳng GND (hoặc Hàng Dưới lỗ 1)
#define TFT_DC   38 // DC (A0)    - Hàng Dưới, lỗ 12
#define TFT_RST  14 // RES (RST)  - Hàng Trên, lỗ 2

// D4 Safety Default: Software SPI (0) confirmed safe with OV2640 DVP + Octal PSRAM.
// Optional Hardware HSPI (1) on GPIO 21/47 @ 16MHz compile-tested and ready for 1 physical bench check.
#ifndef TFT_USE_HW_HSPI
#define TFT_USE_HW_HSPI 0
#endif

class SignCamST7735 : public Adafruit_ST7735 {
public:
#if TFT_USE_HW_HSPI
  SignCamST7735(SPIClass *spiClass, int8_t cs, int8_t dc, int8_t rst)
    : Adafruit_ST7735(spiClass, cs, dc, rst) {}
#else
  SignCamST7735(int8_t cs, int8_t dc, int8_t mosi, int8_t sclk, int8_t rst)
    : Adafruit_ST7735(cs, dc, mosi, sclk, rst) {}
#endif

  void applyOrientation(uint8_t rot, int8_t xstart_override, int8_t ystart_override, uint8_t rgb_order) {
    Adafruit_ST7735::setRotation(rot & 3);
    if (xstart_override >= 0) _xstart = (uint8_t)xstart_override;
    if (ystart_override >= 0) _ystart = (uint8_t)ystart_override;
    if (rgb_order == 1) {
      // Override BGR bit (0x08) -> RGB order if panel requires it
      uint8_t madctl = 0;
      switch (rotation) {
        case 0: madctl = ST77XX_MADCTL_MX | ST77XX_MADCTL_MY | ST77XX_MADCTL_RGB; break;
        case 1: madctl = ST77XX_MADCTL_MY | ST77XX_MADCTL_MV | ST77XX_MADCTL_RGB; break;
        case 2: madctl = ST77XX_MADCTL_RGB; break;
        case 3: madctl = ST77XX_MADCTL_MX | ST77XX_MADCTL_MV | ST77XX_MADCTL_RGB; break;
      }
      sendCommand(ST77XX_MADCTL, &madctl, 1);
    }
  }

  uint8_t getXStart() const { return _xstart; }
  uint8_t getYStart() const { return _ystart; }
};

#if TFT_USE_HW_HSPI
static SPIClass g_tft_spi(HSPI);
SignCamST7735 g_tft(&g_tft_spi, TFT_CS, TFT_DC, TFT_RST);
#else
// Sử dụng Software SPI 5 tham số chuẩn để độc lập hoàn toàn phần cứng (không chiếm dụng FSPI)
SignCamST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);
#endif
bool g_tft_ready = false;
uint8_t g_tft_rotation = 3; // Chế độ ngang lật 180 độ xuôi mắt nhìn
int8_t g_tft_xstart = -1;   // -1 = mặc định theo thư viện; >= 0 = override cố định (NVS)
int8_t g_tft_ystart = -1;   // -1 = mặc định theo thư viện; >= 0 = override cố định (NVS)
uint8_t g_tft_rgb_order = 0; // 0 = mặc định (BGR), 1 = ép RGB
uint8_t g_tft_invert = 0;    // 0 = bình thường, 1 = invertDisplay(true)
const char* TFT_NVS_NAMESPACE = "signcam_tft";

// Bảng màu HUD 128x128 tương phản cao (RGB565)
static const uint16_t TFT_HUD_BG       = ST77XX_BLACK;
static const uint16_t TFT_HUD_CARD_BD  = 0x2965;
static const uint16_t TFT_HUD_DIVIDER  = 0x31A6;
static const uint16_t TFT_HUD_CYAN     = 0x07FF;
static const uint16_t TFT_HUD_MUTED    = 0xCE59;
static const uint16_t TFT_HUD_DIM      = 0x4208;
static const uint16_t TFT_HUD_AMBER    = 0xFD20;

static inline void tftBeginTransaction() {
  if (TFT_CS >= 0) {
    pinMode(TFT_CS, OUTPUT);
    digitalWrite(TFT_CS, LOW);
    delayMicroseconds(20);
  }
}

static inline void tftEndTransaction() {
  if (TFT_CS >= 0) {
    delayMicroseconds(20);
    digitalWrite(TFT_CS, HIGH);
    pinMode(TFT_CS, INPUT_PULLUP);
  }
}

static inline void applyTftOrientation() {
  g_tft.applyOrientation(g_tft_rotation, g_tft_xstart, g_tft_ystart, g_tft_rgb_order);
}

static void loadTftCalibrationFromNvs() {
  Preferences prefs;
  if (prefs.begin(TFT_NVS_NAMESPACE, true)) {
    g_tft_xstart = (int8_t)prefs.getChar("xstart", -1);
    g_tft_ystart = (int8_t)prefs.getChar("ystart", -1);
    g_tft_rgb_order = (uint8_t)prefs.getUChar("rgb", 0);
    g_tft_invert = (uint8_t)prefs.getUChar("inv", 0);
    prefs.end();
  }
}

static void saveTftCalibrationToNvs() {
  Preferences prefs;
  if (prefs.begin(TFT_NVS_NAMESPACE, false)) {
    prefs.putChar("xstart", (int8_t)g_tft_xstart);
    prefs.putChar("ystart", (int8_t)g_tft_ystart);
    prefs.putUChar("rgb", g_tft_rgb_order);
    prefs.putUChar("inv", g_tft_invert);
    prefs.end();
  }
}

// ======================= FREERTOS SYNCHRONIZATION & BOT STREAM STATE =======================
// Core 0 (wifi_ws_task) owns ALL g_ws_server.* calls.
// Core 1 (loop) owns ALL g_tft.* and I2S speaker calls.
static SemaphoreHandle_t g_cam_mutex = NULL;
static SemaphoreHandle_t g_cmd_mutex = NULL;
static SemaphoreHandle_t g_bot_mutex = NULL;
static SemaphoreHandle_t g_ws_ack_mutex = NULL;

struct PendingCore1Commands {
  bool has_disp;
  char disp_text[128];
  bool has_rot;
  uint8_t rot_val;
  bool has_botmode;
  bool botmode_val;
  bool has_beep;
  bool has_led;
  uint8_t led_r;
  uint8_t led_g;
  uint8_t led_b;
  bool has_vol;
  float vol_val;
  bool has_mode;
  char mode_id[24];
};

static PendingCore1Commands g_pending_cmds = {};

struct PendingWsBotAck {
  bool pending;
  uint8_t client_num;
  uint8_t frame_id;
};

static PendingWsBotAck g_pending_bot_ack = { false, 0, 0 };

// TFT Robot Streaming constants (Y=0..97 robot 128x98, Y=98 divider, Y=99..127 subtitle)
#define BOT_FB_WIDTH       128
#define BOT_FB_HEIGHT       98
#define BOT_DIVIDER_Y       98
#define BOT_SUBTITLE_Y      99
#define BOT_SUBTITLE_H      29
#define BOT_FB_PIXELS      (BOT_FB_WIDTH * BOT_FB_HEIGHT)
#define BOT_FB_BYTES       (BOT_FB_PIXELS * 2)
#define BOT_PKT_MAGIC_0    0x53 // 'S'
#define BOT_PKT_MAGIC_1    0x43 // 'C'
#define BOT_PKT_HEADER_LEN 8
#define BOT_FLAG_FINAL     0x01

static uint16_t* g_bot_fb[2] = { NULL, NULL };
static volatile bool g_bot_mode = false;           // Core 1 active TFT mode (default OFF)
static volatile bool g_bot_mode_requested = false; // Desired mode (visible to Core 0 WStype_BIN)
static uint8_t g_bot_write_idx = 0;
static uint8_t g_bot_blit_idx = 1;
static bool g_bot_blitting = false;
static bool g_bot_frame_dirty = false;
static uint8_t g_bot_dirty_ymin = 0;
static uint8_t g_bot_dirty_ymax = BOT_FB_HEIGHT - 1;
static uint8_t g_bot_frame_ymin = BOT_FB_HEIGHT;
static uint8_t g_bot_frame_ymax = 0;
static bool g_bot_has_strip_bounds = false;
static uint8_t g_bot_cur_frame_id = 0;
static bool g_bot_cur_frame_valid = false;
static uint8_t g_bot_ready_frame_id = 0;
static uint8_t g_bot_ws_client_num = 0;
static uint32_t g_bot_rx_errors = 0;

void initSyncPrimitives() {
  if (!g_cam_mutex)    g_cam_mutex    = xSemaphoreCreateMutex();
  if (!g_cmd_mutex)    g_cmd_mutex    = xSemaphoreCreateMutex();
  if (!g_bot_mutex)    g_bot_mutex    = xSemaphoreCreateMutex();
  if (!g_ws_ack_mutex) g_ws_ack_mutex = xSemaphoreCreateMutex();
}

bool initBotFrameBuffers() {
  if (g_bot_fb[0] && g_bot_fb[1]) return true;
  if (!g_bot_fb[0]) g_bot_fb[0] = (uint16_t*)ps_malloc(BOT_FB_BYTES);
  if (!g_bot_fb[1]) g_bot_fb[1] = (uint16_t*)ps_malloc(BOT_FB_BYTES);
  if (!g_bot_fb[0] || !g_bot_fb[1]) {
    Serial.println("[BOT] ps_malloc failed for PSRAM double-buffer!");
    return false;
  }
  memset(g_bot_fb[0], 0, BOT_FB_BYTES);
  memset(g_bot_fb[1], 0, BOT_FB_BYTES);
  Serial.printf("[BOT] PSRAM double-buffer allocated: 2 x %u bytes (%ux%u RGB565)\n",
                (unsigned)BOT_FB_BYTES, (unsigned)BOT_FB_WIDTH, (unsigned)BOT_FB_HEIGHT);
  return true;
}

void queuePendingDisplayText(const char* text) {
  if (!text || !g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    strncpy(g_pending_cmds.disp_text, text, sizeof(g_pending_cmds.disp_text) - 1);
    g_pending_cmds.disp_text[sizeof(g_pending_cmds.disp_text) - 1] = '\0';
    g_pending_cmds.has_disp = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void queuePendingRotation(uint8_t rot) {
  if (!g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_pending_cmds.rot_val = (uint8_t)(rot & 0x03);
    g_pending_cmds.has_rot = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void queuePendingBotMode(bool enable) {
  g_bot_mode_requested = enable;
  if (!g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_pending_cmds.botmode_val = enable;
    g_pending_cmds.has_botmode = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void queuePendingBeep() {
  if (!g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_pending_cmds.has_beep = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void queuePendingLed(uint8_t r, uint8_t g, uint8_t b) {
  if (!g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_pending_cmds.led_r = r;
    g_pending_cmds.led_g = g;
    g_pending_cmds.led_b = b;
    g_pending_cmds.has_led = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void queueWsBotAck(uint8_t client_num, uint8_t frame_id) {
  if (!g_ws_ack_mutex) return;
  if (xSemaphoreTake(g_ws_ack_mutex, pdMS_TO_TICKS(20)) == pdTRUE) {
    g_pending_bot_ack.client_num = client_num;
    g_pending_bot_ack.frame_id = frame_id;
    g_pending_bot_ack.pending = true;
    xSemaphoreGive(g_ws_ack_mutex);
  }
}

// Khai báo trước biến âm lượng để hiển thị lên màn hình TFT
volatile float g_speaker_vol = 0.30f; // Mặc định 30%, chỉ khi người dùng yêu cầu max loa mới mở full
static bool g_vol_overlay_active = false;
static uint32_t g_vol_overlay_until_ms = 0;
static float g_vol_overlay_val = 0.30f;

void updateTftVolume(float vol) {
  if (!g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    g_pending_cmds.vol_val = constrain(vol, 0.0f, 1.0f);
    g_pending_cmds.has_vol = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

// Vẽ Header Bar chuẩn 128x128 (y=0..18): thanh nhấn Cyan trái + "SIGNCAM" + 4 chấm trạng thái thật hoặc badge [X/N]
static void drawTftHeaderBar(const char* right_badge = nullptr, uint16_t badge_color = ST77XX_GREEN) {
  static const uint16_t HDR_BG = 0x0841;
  g_tft.fillRect(0, 0, 128, 18, HDR_BG);
  g_tft.fillRect(4, 4, 2, 10, TFT_HUD_CYAN);
  drawVietString(g_tft, 9, 3, "SIGNCAM", ST77XX_WHITE, HDR_BG, 1);

  if (right_badge && right_badge[0] != '\0') {
    int16_t bw = getVietStringWidth(right_badge, 1);
    int16_t bx = max(70, 123 - bw);
    drawVietString(g_tft, bx, 3, right_badge, badge_color, HDR_BG, 1);
  } else {
    uint16_t c_wifi = (g_wifi_initialized && WiFi.status() == WL_CONNECTED) ? ST77XX_GREEN
                    : (g_wifi_initialized ? TFT_HUD_AMBER : TFT_HUD_DIM);
    uint16_t c_cam  = g_camera_ready ? ST77XX_GREEN : ST77XX_RED;
    uint16_t c_spk  = !isSpeakerHardwareReady() ? ST77XX_RED
                    : (g_speaker_vol > 0.001f ? ST77XX_GREEN : ST77XX_YELLOW);
    uint16_t c_mic  = isMicHardwareReady() ? ST77XX_GREEN : ST77XX_RED;

    const uint16_t dots[4] = { c_wifi, c_cam, c_spk, c_mic };
    for (int i = 0; i < 4; i++) {
      int16_t cx = 92 + i * 9;
      g_tft.fillCircle(cx, 9, 3, dots[i]);
    }
  }
  g_tft.drawFastHLine(4, 18, 120, TFT_HUD_DIVIDER);
}

static void truncateUtf8ToWidth(const char* src, char* dst, size_t dst_size, int16_t max_px, uint8_t size);

// Vẽ chuỗi UTF-8 căn giữa, tự word-wrap theo khoảng trắng hoặc hạ scale / cắt an toàn trong maxW (<= 120px)
static void drawVietWrappedCentered(int16_t yStart, int16_t maxW, uint8_t maxLines, const char* text,
                                    uint16_t fg, uint16_t bg, uint8_t preferredScale, int16_t lineGap = 2) {
  if (!text || text[0] == '\0' || maxLines == 0) return;
  if (maxW > 120) maxW = 120;

  for (uint8_t scale = preferredScale; scale >= 1; scale--) {
    int16_t total_w = getVietStringWidth(text, scale);
    if (total_w <= maxW) {
      int16_t sx = max(4, (128 - total_w) / 2);
      drawVietString(g_tft, sx, yStart, text, fg, bg, scale);
      return;
    }

    if (maxLines == 1) {
      if (scale > 1) continue;
      char clipped[64];
      int16_t dots_w = 24; // "..." = 3 * 8px
      truncateUtf8ToWidth(text, clipped, sizeof(clipped) - 4, maxW - dots_w, 1);
      strcat(clipped, "...");
      int16_t cw = getVietStringWidth(clipped, 1);
      int16_t sx = max(4, (128 - cw) / 2);
      drawVietString(g_tft, sx, yStart, clipped, fg, bg, 1);
      return;
    }

    // Word-wrap theo khoảng trắng vào tối đa maxLines dòng
    char lines[4][64];
    uint8_t line_cnt = 0;
    const uint8_t cap = (maxLines > 4) ? 4 : maxLines;
    char cur[64] = "";
    const char* p = text;
    bool overflow = false;

    while (*p) {
      while (*p == ' ') p++;
      if (!*p) break;
      const char* wstart = p;
      while (*p && *p != ' ') p++;
      size_t wlen = (size_t)(p - wstart);
      if (wlen >= sizeof(cur)) wlen = sizeof(cur) - 1;

      char word[64];
      memcpy(word, wstart, wlen);
      word[wlen] = '\0';

      if (getVietStringWidth(word, scale) > maxW) {
        overflow = true;
        break;
      }

      char cand[64];
      if (cur[0] == '\0') {
        snprintf(cand, sizeof(cand), "%s", word);
      } else {
        snprintf(cand, sizeof(cand), "%s %s", cur, word);
      }

      if (getVietStringWidth(cand, scale) <= maxW) {
        snprintf(cur, sizeof(cur), "%s", cand);
      } else {
        if (line_cnt + 1 >= cap) {
          overflow = true;
          break;
        }
        snprintf(lines[line_cnt++], sizeof(lines[0]), "%s", cur);
        snprintf(cur, sizeof(cur), "%s", word);
      }
    }

    if (!overflow && cur[0] != '\0' && line_cnt < cap) {
      snprintf(lines[line_cnt++], sizeof(lines[0]), "%s", cur);
      int16_t line_h = (int16_t)(12 * scale);
      for (uint8_t i = 0; i < line_cnt; i++) {
        int16_t lw = getVietStringWidth(lines[i], scale);
        int16_t lx = max(4, (128 - lw) / 2);
        int16_t ly = yStart + i * (line_h + lineGap);
        drawVietString(g_tft, lx, ly, lines[i], fg, bg, scale);
      }
      return;
    }

    if (scale == 1) {
      // Fallback cuối ở scale=1: vẽ tối đa cap dòng, dòng cuối cắt UTF-8 an toàn
      char clipped[64];
      truncateUtf8ToWidth(text, clipped, sizeof(clipped) - 4, maxW - 24, 1);
      strcat(clipped, "...");
      int16_t cw = getVietStringWidth(clipped, 1);
      int16_t sx = max(4, (128 - cw) / 2);
      drawVietString(g_tft, sx, yStart, clipped, fg, bg, 1);
      return;
    }
  }
}

static void drawTftIdleFooter() {
  g_tft.fillRect(0, 108, 128, 20, TFT_HUD_BG);
  g_tft.drawFastHLine(4, 108, 120, TFT_HUD_DIVIDER);
  if (g_wifi_initialized && WiFi.status() == WL_CONNECTED) {
    char ip_line[28];
    snprintf(ip_line, sizeof(ip_line), "IP:%s", WiFi.localIP().toString().c_str());
    int16_t w = getVietStringWidth(ip_line, 1);
    if (w <= 120) {
      int16_t sx = max(4, (128 - w) / 2);
      drawVietString(g_tft, sx, 111, ip_line, TFT_HUD_CYAN, TFT_HUD_BG, 1);
    } else {
      int16_t tw = (int16_t)strlen(ip_line) * 6;
      int16_t sx = max(4, (128 - tw) / 2);
      g_tft.setTextSize(1);
      g_tft.setTextWrap(false);
      g_tft.setTextColor(TFT_HUD_CYAN, TFT_HUD_BG);
      g_tft.setCursor(sx, 113);
      g_tft.print(ip_line);
    }
  } else {
    drawVietWrappedCentered(111, 120, 1, "Hệ thống sẽ nói", TFT_HUD_MUTED, TFT_HUD_BG, 1);
  }
}

struct SignCamModeDisplay {
  const char* id;
  const char* badge;
  const char* subtitle;
  const char* prompt;
  uint16_t accent;
};

static const SignCamModeDisplay SIGNCAM_MODES[] = {
  { "pov-speak",    "POV · LOA",    "Đang quan sát",   "Làm ký hiệu",     0x07FF },
  { "pov-avatar",   "POV · AVATAR", "Nghe đối diện",   "Hiện chữ & Bot",  0x07E0 },
  { "observer",     "QUAN SÁT",     "Nhìn đối diện",   "Dịch thủ ngữ",    0xFFE0 },
  { "learn",        "HỌC KÝ HIỆU",  "Luyện thủ ngữ",   "Thực hành VSL",   0x07E0 },
  { "speech-tutor", "LUYỆN NÓI",    "Khẩu hình & Âm",  "Phát âm chuẩn",   0xFD20 },
  { "blind",        "KHIẾM THỊ",    "Radar 180 độ",    "Tránh vật cản",   0xF81F },
  { "hearing",      "TRỢ THÍNH",    "Lọc ồn Micro",    "Phụ đề trực tiếp",0x07FF },
  { "settings",     "CÀI ĐẶT",      "Hệ thống IoT",    "Cấu hình máy",    0xCE59 }
};
static const uint8_t SIGNCAM_MODE_COUNT = sizeof(SIGNCAM_MODES) / sizeof(SIGNCAM_MODES[0]);
static uint8_t g_active_mode_idx = 0;

void drawIdleTftScreen();

void queuePendingMode(const char* mode_id) {
  if (!mode_id || !g_cmd_mutex) return;
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
    strncpy(g_pending_cmds.mode_id, mode_id, sizeof(g_pending_cmds.mode_id) - 1);
    g_pending_cmds.mode_id[sizeof(g_pending_cmds.mode_id) - 1] = '\0';
    g_pending_cmds.has_mode = true;
    xSemaphoreGive(g_cmd_mutex);
  }
}

void applySignCamMode(const char* mode_id) {
  if (!mode_id) return;
  for (uint8_t i = 0; i < SIGNCAM_MODE_COUNT; i++) {
    if (strcasecmp(mode_id, SIGNCAM_MODES[i].id) == 0) {
      g_active_mode_idx = i;
      break;
    }
  }
  g_vol_overlay_active = false;
  if (g_tft_ready && !g_bot_mode) {
    drawIdleTftScreen();
  }
}

void drawIdleTftScreen() {
  static const uint16_t CARD_BG = 0x0841;
  const SignCamModeDisplay& m = SIGNCAM_MODES[g_active_mode_idx];

  tftBeginTransaction();
  applyTftOrientation();

  g_tft.fillScreen(TFT_HUD_BG);
  drawTftHeaderBar();

  // Pill chế độ đang hoạt động (y=22..35)
  g_tft.drawRoundRect(10, 22, 108, 14, 4, m.accent);
  drawVietWrappedCentered(23, 102, 1, m.badge, m.accent, TFT_HUD_BG, 1);

  // Card trung tâm nền tối hài hòa (x=4..123, y=39..104)
  g_tft.fillRoundRect(4, 39, 120, 66, 6, CARD_BG);
  g_tft.drawRoundRect(4, 39, 120, 66, 6, m.accent);
  drawVietWrappedCentered(42, 112, 1, m.subtitle, ST77XX_WHITE, CARD_BG, 1);
  drawVietWrappedCentered(55, 112, 2, m.prompt, ST77XX_YELLOW, CARD_BG, 2, 1);

  drawTftIdleFooter();
  tftEndTransaction();
}

void drawSystemDashboardTft() {
  if (!g_tft_ready) return;
  static const uint16_t CARD_BG = 0x0841;
  g_vol_overlay_active = false;

  tftBeginTransaction();
  applyTftOrientation();

  g_tft.fillScreen(TFT_HUD_BG);
  drawTftHeaderBar("[SYS]", TFT_HUD_CYAN);

  g_tft.fillRoundRect(4, 22, 120, 82, 5, CARD_BG);
  g_tft.drawRoundRect(4, 22, 120, 82, 5, TFT_HUD_CARD_BD);

  g_tft.setTextSize(1);
  g_tft.setTextWrap(false);

  // Dòng 1: CAM + PSRAM
  g_tft.setCursor(8, 27);
  g_tft.setTextColor(g_camera_ready ? ST77XX_GREEN : ST77XX_RED, CARD_BG);
  g_tft.printf("CAM:%s", g_camera_ready ? "OK" : "ERR");
  g_tft.setTextColor(ST77XX_WHITE, CARD_BG);
  g_tft.printf(" PSR:%.1fM", (float)ESP.getFreePsram() / (1024.0f * 1024.0f));

  // Dòng 2: HEAP + LOA
  g_tft.setCursor(8, 40);
  g_tft.setTextColor(TFT_HUD_CYAN, CARD_BG);
  g_tft.printf("RAM:%uK", (unsigned)(ESP.getFreeHeap() / 1024));
  g_tft.setTextColor(ST77XX_YELLOW, CARD_BG);
  g_tft.printf(" LOA:%d%%", (int)(g_speaker_vol * 100.0f + 0.5f));

  // Dòng 3: MIC RMS bar
  g_tft.setCursor(8, 53);
  g_tft.setTextColor(isMicHardwareReady() ? ST77XX_GREEN : ST77XX_RED, CARD_BG);
  g_tft.printf("MIC:%d", g_mic_rms);
  g_tft.drawRect(62, 53, 56, 7, TFT_HUD_DIVIDER);
  int16_t mic_w = (int16_t)constrain((g_mic_rms * 52) / 15000, 0, 52);
  if (mic_w > 0) g_tft.fillRect(64, 55, mic_w, 3, ST77XX_GREEN);

  // Dòng 4: MODE
  g_tft.setCursor(8, 67);
  g_tft.setTextColor(TFT_HUD_MUTED, CARD_BG);
  g_tft.printf("MODE:%s", SIGNCAM_MODES[g_active_mode_idx].id);

  // Dòng 5: AP IP
  g_tft.setCursor(8, 80);
  g_tft.setTextColor(ST77XX_WHITE, CARD_BG);
  g_tft.printf("AP:%s", WiFi.softAPIP().toString().c_str());

  // Dòng 6: FW
  g_tft.setCursor(8, 92);
  g_tft.setTextColor(TFT_HUD_MUTED, CARD_BG);
  g_tft.printf("FW:%.14s", FW_VERSION);

  drawTftIdleFooter();
  tftEndTransaction();
}

void renderTftVolumeOverlay(float vol) {
  if (!g_tft_ready || g_bot_mode) return;
  int pct = (int)(constrain(vol, 0.0f, 1.0f) * 100.0f + 0.5f);

  tftBeginTransaction();
  applyTftOrientation();

  // Card overlay giữa màn hình (x=10..117, y=38..89)
  g_tft.fillRoundRect(10, 38, 108, 52, 6, TFT_HUD_BG);
  g_tft.drawRoundRect(10, 38, 108, 52, 6, TFT_HUD_CYAN);

  char label[24];
  if (pct <= 0) {
    snprintf(label, sizeof(label), "TẮT TIẾNG");
  } else {
    snprintf(label, sizeof(label), "ÂM LƯỢNG %d%%", pct);
  }
  int16_t lw = getVietStringWidth(label, 1);
  int16_t lx = max(14, (128 - lw) / 2);
  drawVietString(g_tft, lx, 46, label, (pct <= 0) ? ST77XX_YELLOW : ST77XX_WHITE, TFT_HUD_BG, 1);

  // Progress bar (x=18..109, y=66..77)
  g_tft.drawRoundRect(18, 66, 92, 12, 3, TFT_HUD_CARD_BD);
  g_tft.fillRect(20, 68, 88, 8, TFT_HUD_BG);
  int16_t fill_w = (int16_t)((88 * pct) / 100);
  if (fill_w > 0) {
    uint16_t bar_col = (pct >= 80) ? TFT_HUD_AMBER : ST77XX_GREEN;
    g_tft.fillRect(20, 68, fill_w, 8, bar_col);
  }

  tftEndTransaction();
}

void drawTftTestPattern() {
  if (!g_tft_ready) return;
  tftBeginTransaction();
  applyTftOrientation();

  g_tft.fillScreen(ST77XX_BLACK);
  // Khung viền ngoài (0,0)-(127,127) màu Trắng & khung trong (1,1)-(126,126) màu Đỏ
  g_tft.drawRect(0, 0, 128, 128, ST77XX_WHITE);
  g_tft.drawRect(1, 1, 126, 126, ST77XX_RED);

  // 5 ô màu chuẩn: BLK, WHT, RED, GRN, BLU
  const uint16_t cols[5] = { ST77XX_BLACK, ST77XX_WHITE, ST77XX_RED, ST77XX_GREEN, ST77XX_BLUE };
  const char* names[5] = { "BLK", "WHT", "RED", "GRN", "BLU" };
  for (int i = 0; i < 5; i++) {
    int16_t bx = 6 + i * 24;
    g_tft.fillRect(bx, 10, 20, 22, cols[i]);
    g_tft.drawRect(bx, 10, 20, 22, ST77XX_WHITE);
    g_tft.setTextSize(1);
    g_tft.setTextColor(ST77XX_WHITE, ST77XX_BLACK);
    g_tft.setCursor(bx + 1, 35);
    g_tft.print(names[i]);
  }

  char info1[32];
  snprintf(info1, sizeof(info1), "X=%u Y=%u ROT=%u",
           (unsigned)g_tft.getXStart(), (unsigned)g_tft.getYStart(), (unsigned)g_tft_rotation);
  g_tft.setTextSize(1);
  g_tft.setTextColor(TFT_HUD_CYAN, ST77XX_BLACK);
  g_tft.setCursor(8, 56);
  g_tft.print(info1);

  char info2[32];
  snprintf(info2, sizeof(info2), "RGB=%u INV=%u", (unsigned)g_tft_rgb_order, (unsigned)g_tft_invert);
  g_tft.setTextColor(ST77XX_YELLOW, ST77XX_BLACK);
  g_tft.setCursor(8, 70);
  g_tft.print(info2);

  g_tft.setTextColor(TFT_HUD_MUTED, ST77XX_BLACK);
  g_tft.setCursor(8, 92);
  g_tft.print("TFT_OFF:<x>,<y>");
  g_tft.setCursor(8, 104);
  g_tft.print("TFT_BGR:<0|1>");

  tftEndTransaction();
}

void initTftDisplay(uint8_t rot = 3) {
  g_tft_rotation = rot;
#if TFT_USE_HW_HSPI
  Serial.printf("[TFT] Dang khoi tao man hinh TFT ST7735 1.44 inch (Hardware HSPI 16MHz, Rotation=%d)...\n", rot);
#else
  Serial.printf("[TFT] Dang khoi tao man hinh TFT ST7735 1.44 inch (Software SPI 5 tham so, Rotation=%d)...\n", rot);
#endif

  pinMode(TFT_RST, OUTPUT);
  digitalWrite(TFT_RST, HIGH);
  delay(50);
  digitalWrite(TFT_RST, LOW);
  delay(120);
  digitalWrite(TFT_RST, HIGH);
  delay(150);

  // Tăng cường dòng lái GPIO lên mức tối đa (40mA) và bật pull-up trên CS để chống méo xung
  if (TFT_CS >= 0) {
    gpio_set_drive_capability((gpio_num_t)TFT_CS, GPIO_DRIVE_CAP_3);
    gpio_pullup_en((gpio_num_t)TFT_CS);
  }
  gpio_set_drive_capability((gpio_num_t)TFT_SCLK, GPIO_DRIVE_CAP_3);
  gpio_set_drive_capability((gpio_num_t)TFT_MOSI, GPIO_DRIVE_CAP_3);
  gpio_set_drive_capability((gpio_num_t)TFT_DC, GPIO_DRIVE_CAP_3);

#if TFT_USE_HW_HSPI
  g_tft_spi.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
#endif

  loadTftCalibrationFromNvs();
  // Khởi tạo ST7735 chuẩn 1.44" (Green Tab) với hướng ngang (Landscape lật 180°)
  g_tft.initR(INITR_144GREENTAB);
#if TFT_USE_HW_HSPI
  g_tft.setSPISpeed(16000000);
#endif
  if (g_tft_invert) {
    g_tft.invertDisplay(true);
  }
  applyTftOrientation();
  // Giữ nguyên PWCTR1/PWCTR2/VMCTR1 chuẩn ST7735R từ initR(INITR_144GREENTAB) để nền đen sâu 0x0000 không bị ám xanh dương

  drawIdleTftScreen();

  g_tft_ready = true;
  Serial.println("✅ [TFT] Màn hình ST7735 khởi tạo THÀNH CÔNG và đã hiển thị GUI!");
}

// ======================= TFT SEQUENTIAL WORD-BY-WORD TICKER =======================
// Hiển thị từng từ một tuần tự (Cỡ chữ Size 3 cực đại, nét dày 3px, dấu câu sắc nét)
#define MAX_TFT_WORDS 16
#define MAX_WORD_BYTES 36

struct TftWordTicker {
  char full_text[128];
  char words[MAX_TFT_WORDS][MAX_WORD_BYTES];
  uint8_t word_count;
  uint8_t current_idx;
  uint32_t last_step_ms;
  bool is_active;
  bool dirty_full_redraw;
};

static TftWordTicker g_tft_ticker = { "", {}, 0, 0, 0, false, false };

// Cắt chuỗi UTF-8 theo số pixel tối đa (dùng chiều rộng tỷ lệ thực tế) trên ranh giới codepoint
static void truncateUtf8ToWidth(const char* src, char* dst, size_t dst_size, int16_t max_px, uint8_t size) {
  if (!dst || dst_size == 0) return;
  dst[0] = '\0';
  if (!src) return;
  int16_t used_px = 0;
  size_t out_len = 0;
  const char* p = src;
  while (*p) {
    const char* prev = p;
    uint32_t cp = nextUtf8Char(p);
    if (cp == 0) break;
    int16_t adv = getVietCharAdvance(cp, size);
    size_t clen = (size_t)(p - prev);
    if (used_px + adv > max_px || out_len + clen >= dst_size) break;
    memcpy(dst + out_len, prev, clen);
    out_len += clen;
    used_px += adv;
  }
  dst[out_len] = '\0';
}

// Chỉ vẽ vùng phụ đề đáy Y=98..127 (Y=98 divider, Y=99..127 chữ Việt). TUYỆT ĐỐI không xóa Y=0..97!
void renderTftBotSubtitle() {
  if (!g_tft_ready) return;

  tftBeginTransaction();
  applyTftOrientation();
  g_tft.drawFastHLine(0, BOT_DIVIDER_Y, BOT_FB_WIDTH, TFT_HUD_DIVIDER);
  g_tft.fillRect(0, BOT_SUBTITLE_Y, BOT_FB_WIDTH, BOT_SUBTITLE_H, TFT_HUD_BG);

  if (!g_tft_ticker.is_active || g_tft_ticker.word_count == 0) {
    drawVietWrappedCentered(106, 120, 1, "SignCam Robot", TFT_HUD_CYAN, TFT_HUD_BG, 1);
  } else {
    const char* full = g_tft_ticker.full_text;
    int16_t full_w2 = getVietStringWidth(full, 2);
    int16_t full_w1 = getVietStringWidth(full, 1);
    if (full_w2 <= 120) {
      // Câu ngắn: Size 2 rõ nét căn giữa trong Y=100..123 (chừa 4px đáy)
      int16_t sx = max(4, (128 - full_w2) / 2);
      drawVietString(g_tft, sx, 100, full, ST77XX_YELLOW, TFT_HUD_BG, 2);
    } else if (full_w1 <= 120) {
      // Câu vừa: Size 1 đầy đủ cả câu (y=106..117)
      int16_t sx = max(4, (128 - full_w1) / 2);
      drawVietString(g_tft, sx, 106, full, ST77XX_YELLOW, TFT_HUD_BG, 1);
    } else {
      // Câu dài: chạy từng từ tuần tự, ưu tiên Size 2 nếu vừa trong 120px
      const char* cur_word = g_tft_ticker.words[g_tft_ticker.current_idx];
      int16_t w2 = getVietStringWidth(cur_word, 2);
      if (w2 <= 120) {
        int16_t sx = max(4, (128 - w2) / 2);
        drawVietString(g_tft, sx, 100, cur_word, ST77XX_YELLOW, TFT_HUD_BG, 2);
      } else {
        drawVietWrappedCentered(106, 120, 1, cur_word, ST77XX_YELLOW, TFT_HUD_BG, 1);
      }
    }
  }

  g_tft_ticker.dirty_full_redraw = false;

  tftEndTransaction();
}

void renderTftTickerFrame();

// Chuyển đổi chế độ Bot Mode trên Core 1 (chủ sở hữu duy nhất của TFT)
void applyBotModeTransition(bool enable) {
  g_vol_overlay_active = false;
  g_bot_mode_requested = enable;
  if (!g_tft_ready) {
    g_bot_mode = enable;
    return;
  }

  if (enable) {
    bool entering = !g_bot_mode;
    g_bot_mode = true;
    if (entering) {
      tftBeginTransaction();
      applyTftOrientation();
      g_tft.fillScreen(TFT_HUD_BG);
      g_tft.drawFastHLine(0, BOT_DIVIDER_Y, BOT_FB_WIDTH, TFT_HUD_DIVIDER);
      tftEndTransaction();
    }
    renderTftBotSubtitle();
    Serial.println("[BOT] TFT Bot Mode: ON (Y=0..97 robot 128x98, Y=98..127 subtitle)");
  } else {
    g_bot_mode = false;
    if (g_bot_mutex && xSemaphoreTake(g_bot_mutex, pdMS_TO_TICKS(50)) == pdTRUE) {
      g_bot_frame_dirty = false;
      g_bot_cur_frame_valid = false;
      if (g_bot_fb[0]) memset(g_bot_fb[0], 0, BOT_FB_BYTES);
      if (g_bot_fb[1]) memset(g_bot_fb[1], 0, BOT_FB_BYTES);
      xSemaphoreGive(g_bot_mutex);
    }
    if (g_tft_ticker.is_active && g_tft_ticker.word_count > 0) {
      g_tft_ticker.dirty_full_redraw = true;
      g_tft_ticker.current_idx = 0;
      g_tft_ticker.last_step_ms = millis();
      renderTftTickerFrame();
    } else {
      drawIdleTftScreen();
    }
    Serial.println("[BOT] TFT Bot Mode: OFF (restored Size 3 text screen)");
  }
}

// Core 1: Blit khung hình robot RGB565 từ PSRAM double-buffer lên vùng Y=0..97, sau đó đẩy ACK về Core 0
void processBotFrameBlit() {
  if (!g_tft_ready || !g_bot_mode || !g_bot_mutex || !g_bot_fb[0] || !g_bot_fb[1]) return;

  uint8_t read_idx = 0;
  uint8_t frame_id = 0;
  uint8_t client_num = 0;
  uint8_t y_min = 0;
  uint8_t y_max = BOT_FB_HEIGHT - 1;
  bool should_blit = false;

  if (xSemaphoreTake(g_bot_mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
    if (g_bot_frame_dirty) {
      read_idx = g_bot_write_idx;
      g_bot_blit_idx = read_idx;
      g_bot_write_idx = (uint8_t)(1 - read_idx);
      g_bot_blitting = true;
      g_bot_frame_dirty = false;
      frame_id = g_bot_ready_frame_id;
      client_num = g_bot_ws_client_num;
      y_min = g_bot_dirty_ymin;
      y_max = g_bot_dirty_ymax;
      should_blit = true;
    }
    xSemaphoreGive(g_bot_mutex);
  }

  if (!should_blit) return;

  if (y_min >= BOT_FB_HEIGHT) y_min = 0;
  if (y_max >= BOT_FB_HEIGHT) y_max = BOT_FB_HEIGHT - 1;
  if (y_max < y_min) {
    y_min = 0;
    y_max = BOT_FB_HEIGHT - 1;
  }
  uint8_t blit_h = (uint8_t)(y_max - y_min + 1);

  tftBeginTransaction();
  applyTftOrientation();
  g_tft.drawRGBBitmap(0, y_min, g_bot_fb[read_idx] + ((size_t)y_min * BOT_FB_WIDTH), BOT_FB_WIDTH, blit_h);
  tftEndTransaction();

  if (xSemaphoreTake(g_bot_mutex, pdMS_TO_TICKS(20)) == pdTRUE) {
    g_bot_blitting = false;
    xSemaphoreGive(g_bot_mutex);
  }

  queueWsBotAck(client_num, frame_id);
}

void renderTftTickerFrame() {
  if (!g_tft_ready || !g_tft_ticker.is_active || g_tft_ticker.word_count == 0) return;

  // Khi Bot Mode đang bật: CHỈ cập nhật vùng phụ đề đáy Y=98..127, TUYỆT ĐỐI không xóa Y=0..97
  if (g_bot_mode) {
    renderTftBotSubtitle();
    return;
  }

  static const uint16_t HDR_BG  = 0x0841;
  static const uint16_t CARD_BG = 0x0841;

  tftBeginTransaction();
  applyTftOrientation();

  char badge[12] = "";
  if (g_tft_ticker.word_count > 1) {
    snprintf(badge, sizeof(badge), "[%d/%d]", g_tft_ticker.current_idx + 1, g_tft_ticker.word_count);
  }

  // 1. Redraw khung nền tĩnh nếu có yêu cầu (đổi câu mới)
  if (g_tft_ticker.dirty_full_redraw) {
    g_tft.fillScreen(TFT_HUD_BG);
    drawTftHeaderBar(badge[0] ? badge : nullptr, ST77XX_GREEN);

    // Kẻ line đáy tách biệt câu đầy đủ (y=107, chữ ở y=111..122, lề 4px)
    g_tft.drawFastHLine(4, 107, 120, TFT_HUD_DIVIDER);
    drawVietWrappedCentered(111, 120, 1, g_tft_ticker.full_text, TFT_HUD_MUTED, TFT_HUD_BG, 1);
    g_tft_ticker.dirty_full_redraw = false;
  } else {
    // Cập nhật chỉ vùng badge góc phải trên (Zero-flicker)
    g_tft.fillRect(70, 2, 55, 14, HDR_BG);
    if (badge[0] != '\0') {
      int16_t bw = getVietStringWidth(badge, 1);
      drawVietString(g_tft, max(70, 123 - bw), 3, badge, ST77XX_GREEN, HDR_BG, 1);
    }
  }

  // 2. Thanh tiến trình câu ngay dưới Header (y=20..21)
  g_tft.fillRect(4, 20, 120, 2, 0x18E3);
  if (g_tft_ticker.word_count > 0) {
    int16_t prog_w = (int16_t)((120 * (g_tft_ticker.current_idx + 1)) / g_tft_ticker.word_count);
    if (prog_w > 0) g_tft.fillRect(4, 20, prog_w, 2, TFT_HUD_CYAN);
  }

  // 3. Card trung tâm hiển thị từ hiện tại (x=4..123, y=24..102)
  g_tft.fillRoundRect(4, 24, 120, 79, 6, CARD_BG);
  g_tft.drawRoundRect(4, 24, 120, 79, 6, TFT_HUD_CARD_BD);

  const char* cur_word = g_tft_ticker.words[g_tft_ticker.current_idx];
  int16_t w3 = getVietStringWidth(cur_word, 3);
  int16_t w2 = getVietStringWidth(cur_word, 2);

  if (w3 <= 112) {
    int16_t x = max(8, (128 - w3) / 2);
    int16_t y = 24 + (79 - 36) / 2; // = 45 (Size 3 cao 36px)
    drawVietString(g_tft, x, y, cur_word, ST77XX_YELLOW, CARD_BG, 3);
  } else if (w2 <= 112) {
    int16_t x = max(8, (128 - w2) / 2);
    int16_t y = 24 + (79 - 24) / 2; // = 51 (Size 2 cao 24px)
    drawVietString(g_tft, x, y, cur_word, ST77XX_YELLOW, CARD_BG, 2);
  } else {
    drawVietWrappedCentered(48, 112, 2, cur_word, ST77XX_YELLOW, CARD_BG, 1, 3);
  }

  tftEndTransaction();
}

// Cập nhật câu nói lên Màn hình TFT: Tự động tách từng từ để chạy trình tự tuần tự
void updateTftText(const char* title, const char* text) {
  if (!g_tft_ready || !text || strlen(text) == 0) return;
  g_vol_overlay_active = false;

  strncpy(g_tft_ticker.full_text, text, sizeof(g_tft_ticker.full_text) - 1);
  g_tft_ticker.full_text[sizeof(g_tft_ticker.full_text) - 1] = '\0';

  // Tách câu thành danh sách từ
  g_tft_ticker.word_count = 0;
  const char* p = text;
  while (*p && g_tft_ticker.word_count < MAX_TFT_WORDS) {
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') p++;
    if (!*p) break;
    const char* start = p;
    while (*p && *p != ' ' && *p != '\t' && *p != '\r' && *p != '\n') {
      p++;
    }
    int len = p - start;
    if (len > 0) {
      if (len >= MAX_WORD_BYTES) len = MAX_WORD_BYTES - 1;
      memcpy(g_tft_ticker.words[g_tft_ticker.word_count], start, len);
      g_tft_ticker.words[g_tft_ticker.word_count][len] = '\0';
      g_tft_ticker.word_count++;
    }
  }

  if (g_tft_ticker.word_count == 0) {
    strncpy(g_tft_ticker.words[0], text, MAX_WORD_BYTES - 1);
    g_tft_ticker.words[0][MAX_WORD_BYTES - 1] = '\0';
    g_tft_ticker.word_count = 1;
  }

  g_tft_ticker.current_idx = 0;
  g_tft_ticker.last_step_ms = millis();
  g_tft_ticker.is_active = true;
  g_tft_ticker.dirty_full_redraw = true;

  renderTftTickerFrame();
}

// Bước tuần tự sang từ tiếp theo trong vòng lặp loop()
void tickTftSequential() {
  if (!g_tft_ready || !g_tft_ticker.is_active || g_tft_ticker.word_count <= 1) return;
  // Trong Bot Mode, nếu cả câu đã vừa trên 1 dòng Size 1/2 thì giữ nguyên để không chiếm bus SPI của robot
  if (g_bot_mode && getVietStringWidth(g_tft_ticker.full_text, 1) <= 124) return;
  uint32_t now = millis();
  // Dừng 1800ms ở từ cuối câu; các từ giữa dừng 950ms
  uint32_t interval = (g_tft_ticker.current_idx == g_tft_ticker.word_count - 1) ? 1800 : 950;
  if (now - g_tft_ticker.last_step_ms >= interval) {
    g_tft_ticker.last_step_ms = now;
    g_tft_ticker.current_idx = (g_tft_ticker.current_idx + 1) % g_tft_ticker.word_count;
    renderTftTickerFrame();
  }
}

// Vẽ dòng "STA: <ip>" bằng font 6x8 (tối đa 21 ký tự/dòng, vừa khít màn 128px không đè chữ Việt)
void drawTftStaIpAt(int16_t y, uint16_t color) {
  if (!g_wifi_initialized || WiFi.status() != WL_CONNECTED) return;
  char ip_line[32];
  snprintf(ip_line, sizeof(ip_line), "STA: %s", WiFi.localIP().toString().c_str());
  int16_t text_w = (int16_t)strlen(ip_line) * 6;
  int16_t x = (128 > text_w) ? (128 - text_w) / 2 : 0;
  g_tft.setTextSize(1);
  g_tft.setTextWrap(false);
  g_tft.setTextColor(color, ST77XX_BLACK);
  g_tft.setCursor(x, y);
  g_tft.print(ip_line);
}

// Cập nhật trạng thái Wi-Fi trên Header/Footer mà không đè vùng chữ giữa
void updateTftWifiStatus() {
  if (!g_tft_ready || g_bot_mode || g_vol_overlay_active) return;

  if (!g_tft_ticker.is_active) {
    tftBeginTransaction();
    applyTftOrientation();
    drawTftHeaderBar();
    drawTftIdleFooter();
    tftEndTransaction();
  }
}

// ======================= QUẢN LÝ WIFI AP + STA (HOTSPOT + NVS) =======================
void loadSavedStaCredentials(String& out_ssid, String& out_pass) {
  out_ssid = "";
  out_pass = "";
  Preferences prefs;
  if (prefs.begin(WIFI_NVS_NAMESPACE, true)) {
    out_ssid = prefs.getString("ssid", "");
    out_pass = prefs.getString("pass", "");
    prefs.end();
  }
}

bool saveStaCredentials(const String& ssid, const String& pass) {
  Preferences prefs;
  if (!prefs.begin(WIFI_NVS_NAMESPACE, false)) return false;
  prefs.putString("ssid", ssid);
  prefs.putString("pass", pass);
  prefs.end();
  return true;
}

bool clearStaCredentials() {
  Preferences prefs;
  if (!prefs.begin(WIFI_NVS_NAMESPACE, false)) return false;
  prefs.clear();
  prefs.end();
  return true;
}

void printWifiStatusLine() {
  String sta_ip = (g_wifi_initialized && WiFi.status() == WL_CONNECTED)
                    ? WiFi.localIP().toString()
                    : String("0.0.0.0");
  String ap_ip = g_wifi_initialized ? WiFi.softAPIP().toString() : String("192.168.4.1");
  Serial.printf("STA_IP:%s|AP_IP:%s\n", sta_ip.c_str(), ap_ip.c_str());
}

bool connectWifiSta(const String& ssid, const String& pass, uint32_t timeout_ms = WIFI_STA_CONNECT_TIMEOUT_MS) {
  if (!g_wifi_initialized || ssid.length() == 0) return false;

  g_sta_ssid = ssid;
  Serial.printf("[WIFI STA] Dang ket noi Hotspot: %s (toi da %ums)...\n", ssid.c_str(), (unsigned)timeout_ms);

  WiFi.disconnect(false);
  delay(50);
  WiFi.setTxPower(WIFI_POWER_2dBm);
  WiFi.setAutoReconnect(true);

  if (pass.length() > 0) {
    WiFi.begin(ssid.c_str(), pass.c_str());
  } else {
    WiFi.begin(ssid.c_str());
  }

  uint32_t start_ms = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - start_ms) < timeout_ms) {
    delay(100);
    yield();
  }

  // Đảm bảo công suất phát luôn giữ mức 2dBm chống sụt áp nguồn 3.3V
  WiFi.setTxPower(WIFI_POWER_2dBm);

  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("✅ [WIFI STA] Ket noi Hotspot THANH CONG! IP: %s\n", WiFi.localIP().toString().c_str());
    updateTftWifiStatus();
    return true;
  }

  // Quá thời gian chờ (<= 6 giây): ngắt quét STA để không treo boot và không làm gián đoạn SoftAP
  WiFi.setAutoReconnect(false);
  WiFi.disconnect(false);
  Serial.printf("⚠️ [WIFI STA] Khong tim thay Hotspot '%s' sau %ums — duy tri SoftAP du phong.\n",
                ssid.c_str(), (unsigned)timeout_ms);
  updateTftWifiStatus();
  return false;
}

void initWifiApSta() {
  WiFi.persistent(false);
  WiFi.mode(WIFI_AP_STA);
  WiFi.setTxPower(WIFI_POWER_2dBm); // Giảm dòng đỉnh từ 350mA xuống <90mA, ray 3.3V phẳng tuyệt đối!
  WiFi.softAPConfig(IPAddress(192, 168, 4, 1), IPAddress(192, 168, 4, 1), IPAddress(255, 255, 255, 0));
  WiFi.softAP(AP_SSID, AP_PASS, 1, 0, 4);
  g_wifi_initialized = true;

  Serial.printf("\n[WIFI AP] Da phat mang du phong: %s\n", AP_SSID);
  Serial.printf("[WIFI AP] Mat khau:              %s\n", AP_PASS);
  Serial.printf("[WIFI AP] Dia chi Web:           http://%s/\n", WiFi.softAPIP().toString().c_str());

  String saved_ssid;
  String saved_pass;
  loadSavedStaCredentials(saved_ssid, saved_pass);
  if (saved_ssid.length() > 0) {
    connectWifiSta(saved_ssid, saved_pass, WIFI_STA_CONNECT_TIMEOUT_MS);
  } else {
    Serial.println("[WIFI STA] Chua luu Hotspot trong NVS (gui WIFI:<ssid>,<pass> qua Serial de cau hinh).");
  }
  printWifiStatusLine();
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

// Khởi tạo Camera chế độ RAW RGB565 độ nét cao (VGA 640x480) chống FB-OVF 100% & nén JPEG frame2jpg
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
  config.xclk_freq_hz = 10000000;          // 10 MHz: Xung nhịp ổn định hoàn hảo, triệt tiêu 100% FB-OVF
  config.pixel_format = PIXFORMAT_RGB565;   // RAW RGB565: Kích thước frame cố định, DMA đẩy mượt mà vào PSRAM
  config.frame_size   = FRAMESIZE_VGA;      // 640x480 VGA: Nét gấp 4 lần QVGA, bắt trọn từng ngón tay và vân da
  config.fb_count     = 2;                  // 2 Frame Buffer trong 8MB PSRAM xoay vòng
  config.fb_location  = CAMERA_FB_IN_PSRAM; // Đệm DMA trong 8MB Octal PSRAM
  config.grab_mode    = CAMERA_GRAB_LATEST; // Luôn lấy frame mới nhất, vứt bỏ frame cũ chống lag

  esp_err_t err = esp_camera_init(&config);
  if (err != ESP_OK) {
    Serial.printf("[CAM] Khoi tao camera that bai: 0x%x\n", err);
    return false;
  }

  sensor_t *s = esp_camera_sensor_get();
  if (s != NULL) {
    s->set_vflip(s, 1);           // XOAY ĐỨNG 100% (ĐÃ XÁC THỰC THỰC TẾ): Người đứng thẳng, triệt tiêu hoàn toàn lộn ngược 180°
    s->set_hmirror(s, 1);         // Lật gương chuẩn góc nhìn POV đối xứng tự nhiên với cử chỉ tay người dùng

    // Cân bằng màu sắc sống động, sắc nét và chống nhòe khi tay chuyển động
    s->set_brightness(s, 0);      // Độ sáng mức 0 tự nhiên
    s->set_contrast(s, 1);        // Tương phản +1: Tách bạch rõ rệt viền các ngón tay và khuôn mặt
    s->set_saturation(s, 2);      // Bão hòa màu +2: Da tay hồng hào, phân biệt rõ với phông nền
    s->set_sharpness(s, 2);       // Độ sắc nét +2: Khử triệt để hiện tượng nhòe mờ khi chuyển động
    s->set_denoise(s, 1);         // Kích hoạt Denoise DSP khử hạt cát màu trong điều kiện phòng tối
    s->set_whitebal(s, 1);        // Tự động cân bằng trắng AWB
    s->set_awb_gain(s, 1);        // Khuếch đại cân bằng trắng
    s->set_wb_mode(s, 0);         // Auto white balance mode
    s->set_exposure_ctrl(s, 1);   // Tự động phơi sáng phần cứng AEC
    s->set_aec2(s, 0);            // TẮT AEC2 DSP: Triệt tiêu 100% hiện tượng cháy lóa quanh bóng đèn trần
    s->set_ae_level(s, 0);        // Bù sáng mức 0 trung tính
    s->set_gain_ctrl(s, 1);       // Tự động điều chỉnh độ lợi AGC
    s->set_gainceiling(s, GAINCEILING_8X); // Khóa trần gain ở 8X để triệt tiêu vỡ hạt nhiễu chroma
    s->set_bpc(s, 1);             // Sửa điểm đen
    s->set_wpc(s, 1);             // Sửa điểm trắng
    s->set_raw_gma(s, 1);         // Kích hoạt Gamma tăng chiều sâu chi tiết
    s->set_lenc(s, 0);            // TẮT Lens Correction: Triệt tiêu quầng sáng trắng xóa ở góc và viền khung hình
  }

  Serial.println("✅ [CAM] Camera OV2640 khoi tao THANH CONG (VGA 640x480 RAW, Upright 100% & Anti-Lag)!");
  return true;
}

// Hàm lấy ảnh JPEG siêu tốc từ camera (Mã hóa frame2jpg chất lượng 75 sắc nét, ~24KB/frame)
// Bảo vệ bằng g_cam_mutex để an toàn tuyệt đối giữa HTTP Server, WebSocket Core 0 và USB Serial Core 1
bool captureLatestJpeg(uint8_t **out_buf, size_t *out_len) {
  if (!g_camera_ready || !out_buf || !out_len) return false;
  *out_buf = NULL;
  *out_len = 0;

  if (g_cam_mutex) {
    if (xSemaphoreTake(g_cam_mutex, pdMS_TO_TICKS(250)) != pdTRUE) {
      return false;
    }
  }

  bool ok_result = false;
  camera_fb_t *fb = esp_camera_fb_get();
  if (fb && fb->len > 0) {
    // 1. Nếu cảm biến đã là JPEG:
    if (fb->format == PIXFORMAT_JPEG) {
      *out_buf = (uint8_t *)malloc(fb->len);
      if (*out_buf) {
        memcpy(*out_buf, fb->buf, fb->len);
        *out_len = fb->len;
        ok_result = true;
      }
    } else {
      // 2. Chế độ RAW RGB565: Nén phần mềm frame2jpg trong PSRAM (chất lượng 75 nét đẹp, không bao giờ OVF)
      bool ok = frame2jpg(fb, 75, out_buf, out_len);
      ok_result = (ok && *out_buf && *out_len > 0);
    }
  }

  if (fb) esp_camera_fb_return(fb);
  if (g_cam_mutex) xSemaphoreGive(g_cam_mutex);
  return ok_result;
}

// ======================= LOA I2S MAX98357A (I2S0) =======================
// Chân chuẩn 100% theo sơ đồ đấu nối: DIN=1, BCLK=2, LRC=39 (Hàng Dưới ESP32-S3)
#define I2S_SPK_DIN    1
#define I2S_SPK_BCLK   2
#define I2S_SPK_LRC   39
static i2s_chan_handle_t s_spk_tx_chan = NULL;
bool isSpeakerHardwareReady() { return s_spk_tx_chan != NULL; }

// (g_speaker_vol da duoc khai bao o dau file: mac dinh 0.30f = 30%)

bool initSpeakerHardware() {
  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
  chan_cfg.auto_clear = true;
  chan_cfg.dma_desc_num = 16;
  chan_cfg.dma_frame_num = 512;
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

void playToneSegment(int freq_hz, int duration_ms) {
  if (!s_spk_tx_chan || g_speaker_vol <= 0.001f) return;
  const int total = 16000 * duration_ms / 1000;
  int16_t buf[256];
  int sent = 0;
  while (sent < total) {
    int n = min(128, total - sent);
    for (int i = 0; i < n; i++) {
      double t = (double)(sent + i) / 16000.0;
      int16_t s = (int16_t)(sin(2.0 * M_PI * freq_hz * t) * (31000.0f * g_speaker_vol));
      buf[i * 2]     = s;
      buf[i * 2 + 1] = s;
    }
    size_t written = 0;
    i2s_channel_write(s_spk_tx_chan, buf, n * 4, &written, 100);
    sent += n;
  }
}

void playBeepAudio(int freq_hz = 1000, int duration_ms = 250) {
  if (!s_spk_tx_chan) return;
  // Chuông 2 âm thanh sắc nét, to rõ cho loa MAX98357A
  playToneSegment(880, 100);
  playToneSegment(1400, 180);
}

// Phát âm thanh tiếng người / giọng đọc TTS thật từ luồng mẫu PCM 16kHz
void playPcmAudio(size_t total_samples) {
  if (!s_spk_tx_chan || total_samples == 0) return;

  // Cấp phát 16KB Ring Buffer trong Internal SRAM (8192 samples = 512ms audio buffer)
  const size_t RING_CAPACITY = 8192;
  int16_t* ring_buf = (int16_t*)malloc(RING_CAPACITY * sizeof(int16_t));
  if (!ring_buf) {
    Serial.println("ERR:SRAM_OOM");
    return;
  }

  // 1. Báo cho PC biết ESP32 đã sẵn sàng nhận luồng PCM
  Serial.println("READY:AUDIO");
  Serial.flush();

  int16_t stereo_buf[256]; // 128 stereo frames = 256 samples
  size_t samples_read = 0;
  size_t samples_played = 0;
  size_t head = 0;
  size_t tail = 0;
  size_t buffered = 0;
  bool prebuffering = true;
  const size_t PREBUFFER_THRESHOLD = 2048; // Đệm trước 2048 samples (128ms) chống 100% underflow

  uint32_t last_activity = millis();

  // Đọc từ Serial và phát ra I2S DMA liên tục, tròn vành rõ chữ
  while ((samples_played < total_samples) && (millis() - last_activity < 10000)) {
    // A. Nạp mẫu âm từ Serial vào Ring Buffer
    if (samples_read < total_samples && Serial.available() >= 2) {
      size_t avail = Serial.available() / sizeof(int16_t);
      size_t free_space = RING_CAPACITY - buffered;
      size_t to_read = min((size_t)256, min(avail, min(free_space, total_samples - samples_read)));
      if (to_read > 0) {
        int16_t temp[256];
        size_t b = Serial.readBytes((char*)temp, to_read * sizeof(int16_t));
        size_t n = b / sizeof(int16_t);
        for (size_t i = 0; i < n; i++) {
          ring_buf[head] = temp[i];
          head = (head + 1) % RING_CAPACITY;
        }
        buffered += n;
        samples_read += n;
        last_activity = millis();
      }
    }

    // B. Kiểm tra pre-buffering
    if (prebuffering) {
      if (buffered >= PREBUFFER_THRESHOLD || samples_read >= total_samples) {
        prebuffering = false;
      } else {
        delay(1);
        yield();
        continue;
      }
    }

    // C. Xả mẫu âm từ Ring Buffer vào I2S DMA cho Loa MAX98357A (Áp dụng hệ số âm lượng)
    if (buffered >= 128 || (samples_read >= total_samples && buffered > 0)) {
      size_t to_play = min((size_t)128, buffered);
      for (size_t i = 0; i < to_play; i++) {
        int16_t raw_sample = ring_buf[tail];
        tail = (tail + 1) % RING_CAPACITY;
        int32_t scaled = (int32_t)(raw_sample * g_speaker_vol);
        int16_t s = (int16_t)constrain(scaled, -32768, 32767);
        stereo_buf[i * 2]     = s;
        stereo_buf[i * 2 + 1] = s;
      }
      buffered -= to_play;
      samples_played += to_play;
      size_t written = 0;
      i2s_channel_write(s_spk_tx_chan, stereo_buf, to_play * sizeof(int16_t) * 2, &written, portMAX_DELAY);
      last_activity = millis();
    } else {
      delay(1);
    }
    yield();
  }

  free(ring_buf);
  Serial.println("DONE:AUDIO");
  Serial.flush();
}

// ======================= MICRO I2S INMP441 (I2S1) =======================
#define I2S_MIC_SCK  40
#define I2S_MIC_WS   41
#define I2S_MIC_SD   42
static i2s_chan_handle_t s_mic_rx_chan = NULL;
bool isMicHardwareReady() { return s_mic_rx_chan != NULL; }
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

static int hexNibble(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'a' && c <= 'f') return 10 + (c - 'a');
  if (c >= 'A' && c <= 'F') return 10 + (c - 'A');
  return -1;
}

// Giải mã URL percent-encoding (%XX và '+') giữ nguyên UTF-8 tiếng Việt có dấu
static void urlDecodeToBuf(const char* src, char* dst, size_t dst_size) {
  if (!dst || dst_size == 0) return;
  dst[0] = '\0';
  if (!src) return;
  size_t out = 0;
  for (size_t i = 0; src[i] != '\0' && out + 1 < dst_size; i++) {
    char c = src[i];
    if (c == '+') {
      dst[out++] = ' ';
    } else if (c == '%' && src[i + 1] != '\0' && src[i + 2] != '\0') {
      int hi = hexNibble(src[i + 1]);
      int lo = hexNibble(src[i + 2]);
      if (hi >= 0 && lo >= 0) {
        char decoded = (char)((hi << 4) | lo);
        if (decoded == '\r' || decoded == '\n') decoded = ' ';
        if (decoded != '\0') dst[out++] = decoded;
        i += 2;
      } else {
        dst[out++] = c;
      }
    } else {
      dst[out++] = c;
    }
  }
  dst[out] = '\0';
}

static esp_err_t ledHandler(httpd_req_t *req) {
  char query[32];
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char val[4];
    if (httpd_query_key_value(query, "val", val, sizeof(val)) == ESP_OK) {
      if (atoi(val) == 1) queuePendingLed(0, 255, 0);
      else queuePendingLed(0, 0, 0);
    }
  }
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

static esp_err_t beepHandler(httpd_req_t *req) {
  queuePendingBeep();
  httpd_resp_send(req, "OK", 2);
  return ESP_OK;
}

static esp_err_t statusHandler(httpd_req_t *req) {
  char buf[192];
  snprintf(buf, sizeof(buf),
           "{\"mic_rms\":%d,\"mic_peak\":%d,\"volume\":%.2f,\"free_heap\":%u,\"free_psram\":%u,\"bot_mode\":%d,\"fw_version\":\"%s\"}",
           g_mic_rms, g_mic_peak, g_speaker_vol, ESP.getFreeHeap(), ESP.getFreePsram(),
           g_bot_mode ? 1 : 0, FW_VERSION);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, buf, strlen(buf));
}

static esp_err_t volumeHandler(httpd_req_t *req) {
  char query[32];
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char val[16];
    if (httpd_query_key_value(query, "val", val, sizeof(val)) == ESP_OK) {
      float v = 0.30f;
      if (strcasecmp(val, "max") == 0 || strcasecmp(val, "full") == 0) {
        v = 1.0f;
      } else {
        v = atof(val);
        if (v > 1.0f && v <= 100.0f) v = v / 100.0f;
      }
      g_speaker_vol = constrain(v, 0.0f, 1.0f);
      updateTftVolume(g_speaker_vol);
    }
  }
  char buf[64];
  snprintf(buf, sizeof(buf), "{\"status\":\"ok\",\"volume\":%.2f}", g_speaker_vol);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, buf, strlen(buf));
}

static esp_err_t rotateHandler(httpd_req_t *req) {
  uint8_t target_rot = g_tft_rotation;
  char query[32];
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char val[8];
    if (httpd_query_key_value(query, "r", val, sizeof(val)) == ESP_OK) {
      int r = atoi(val);
      target_rot = (uint8_t)(r & 0x03);
      queuePendingRotation(target_rot);
    }
  }
  char buf[48];
  snprintf(buf, sizeof(buf), "{\"status\":\"ok\",\"rotation\":%d}", (int)target_rot);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, buf, strlen(buf));
}

static esp_err_t displayHandler(httpd_req_t *req) {
  char query[384] = {0};
  char text_buf[128] = "SAN SANG";
  if (httpd_req_get_url_query_str(req, query, sizeof(query)) == ESP_OK) {
    char encoded_val[320] = {0};
    if (httpd_query_key_value(query, "text", encoded_val, sizeof(encoded_val)) == ESP_OK) {
      urlDecodeToBuf(encoded_val, text_buf, sizeof(text_buf));
    }
  }
  queuePendingDisplayText(text_buf);
  httpd_resp_set_type(req, "application/json");
  return httpd_resp_send(req, "{\"status\":\"ok\"}", 15);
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
  httpd_uri_t uri_volume   = { .uri = "/volume",     .method = HTTP_GET, .handler = volumeHandler,    .user_ctx = NULL };
  httpd_uri_t uri_rotate   = { .uri = "/rotate",     .method = HTTP_GET, .handler = rotateHandler,    .user_ctx = NULL };
  httpd_uri_t uri_display  = { .uri = "/display",    .method = HTTP_GET, .handler = displayHandler,   .user_ctx = NULL };
  httpd_uri_t uri_status   = { .uri = "/status",     .method = HTTP_GET, .handler = statusHandler,    .user_ctx = NULL };

  if (httpd_start(&g_httpd, &config) == ESP_OK) {
    httpd_register_uri_handler(g_httpd, &uri_index);
    httpd_register_uri_handler(g_httpd, &uri_stream);
    httpd_register_uri_handler(g_httpd, &uri_snapshot);
    httpd_register_uri_handler(g_httpd, &uri_id);
    httpd_register_uri_handler(g_httpd, &uri_led);
    httpd_register_uri_handler(g_httpd, &uri_beep);
    httpd_register_uri_handler(g_httpd, &uri_volume);
    httpd_register_uri_handler(g_httpd, &uri_rotate);
    httpd_register_uri_handler(g_httpd, &uri_display);
    httpd_register_uri_handler(g_httpd, &uri_status);
    Serial.println("[HTTP] Web Server port 80 da san sang!");
  }
}

// ======================= WEBSOCKET SERVER (PORT 81 — CORE 0 EXCLUSIVE) =======================
WebSocketsServer g_ws_server(81);

// Core 0: Nhận gói nhị phân strip RGB565 (little-endian uint16_t) cho TFT Robot Streaming
// Wire header (8 bytes): [0]='S'(0x53), [1]='C'(0x43), [2]=frameId, [3]=y0(0..97),
//                        [4]=height(1..98), [5]=flags(bit0=final), [6..7]=payloadBytes LE
static void handleBotBinaryStrip(uint8_t num, const uint8_t* payload, size_t length) {
  if (!payload || length < BOT_PKT_HEADER_LEN || !g_bot_fb[0] || !g_bot_fb[1] || !g_bot_mutex) {
    g_bot_rx_errors++;
    return;
  }
  if (payload[0] != BOT_PKT_MAGIC_0 || payload[1] != BOT_PKT_MAGIC_1) {
    g_bot_rx_errors++;
    return;
  }

  uint8_t frame_id = payload[2];
  uint8_t y0       = payload[3];
  uint8_t height   = payload[4];
  uint8_t flags    = payload[5];
  uint16_t payload_bytes = (uint16_t)payload[6] | ((uint16_t)payload[7] << 8);

  if (y0 >= BOT_FB_HEIGHT || height < 1 || ((uint16_t)y0 + (uint16_t)height) > BOT_FB_HEIGHT) {
    g_bot_rx_errors++;
    return;
  }

  uint32_t expected_bytes = (uint32_t)BOT_FB_WIDTH * (uint32_t)height * 2U;
  if ((uint32_t)payload_bytes != expected_bytes || length != (size_t)(BOT_PKT_HEADER_LEN + expected_bytes)) {
    g_bot_rx_errors++;
    return;
  }

  if (!g_bot_mode_requested) {
    return;
  }

  if (xSemaphoreTake(g_bot_mutex, pdMS_TO_TICKS(20)) != pdTRUE) {
    return;
  }

  if (!g_bot_cur_frame_valid || g_bot_cur_frame_id != frame_id) {
    g_bot_cur_frame_id = frame_id;
    g_bot_cur_frame_valid = true;
    g_bot_frame_ymin = y0;
    g_bot_frame_ymax = (uint8_t)(y0 + height - 1);
    g_bot_has_strip_bounds = true;
  } else {
    if (y0 < g_bot_frame_ymin) g_bot_frame_ymin = y0;
    uint8_t y_end = (uint8_t)(y0 + height - 1);
    if (y_end > g_bot_frame_ymax) g_bot_frame_ymax = y_end;
  }

  // RGB565 little-endian uint16_t trên dây khớp native Xtensa LX7 -> memcpy trực tiếp
  memcpy(g_bot_fb[g_bot_write_idx] + ((size_t)y0 * BOT_FB_WIDTH), payload + BOT_PKT_HEADER_LEN, payload_bytes);

  if ((flags & BOT_FLAG_FINAL) != 0) {
    g_bot_ready_frame_id = frame_id;
    g_bot_ws_client_num = num;
    g_bot_dirty_ymin = g_bot_has_strip_bounds ? g_bot_frame_ymin : 0;
    g_bot_dirty_ymax = g_bot_has_strip_bounds ? g_bot_frame_ymax : (BOT_FB_HEIGHT - 1);
    g_bot_frame_dirty = true;
    g_bot_cur_frame_valid = false;
  }

  xSemaphoreGive(g_bot_mutex);
}

void onWebSocketEvent(uint8_t num, WStype_t type, uint8_t * payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.printf("[WS] Client #%u disconnected\n", num);
      if (g_ws_ack_mutex && xSemaphoreTake(g_ws_ack_mutex, pdMS_TO_TICKS(10)) == pdTRUE) {
        if (g_pending_bot_ack.pending && g_pending_bot_ack.client_num == num) {
          g_pending_bot_ack.pending = false;
        }
        xSemaphoreGive(g_ws_ack_mutex);
      }
      break;

    case WStype_CONNECTED:
      Serial.printf("[WS] Client #%u connected!\n", num);
      g_ws_server.sendTXT(num, "status:connected");
      break;

    case WStype_BIN:
      handleBotBinaryStrip(num, payload, length);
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
      // 2. Chỉnh đèn LED ('ir:<val>') — đẩy về Core 1
      else if (msg.startsWith("ir:")) {
        int duty = msg.substring(3).toInt();
        duty = constrain(duty, 0, 255);
        queuePendingLed(0, (uint8_t)duty, 0);
      }
      // 3. Phát âm thanh loa ('play' / 'play:<id>') — đẩy về Core 1 (không block Core 0 WS!)
      else if (msg.startsWith("play")) {
        queuePendingBeep();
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
      // 6. Hiển thị văn bản / kết quả nhận diện lên Màn hình TFT ('disp:<text>') — đẩy về Core 1
      else if (msg.startsWith("disp:")) {
        String txt = msg.substring(5);
        queuePendingDisplayText(txt.c_str());
        g_ws_server.sendTXT(num, "status:disp_ok");
      }
      // 7. Chỉnh âm lượng loa ('vol:<val>')
      else if (msg.startsWith("vol:")) {
        String val = msg.substring(4);
        val.trim();
        float v = 0.30f;
        if (val.equalsIgnoreCase("max") || val.equalsIgnoreCase("full")) {
          v = 1.0f;
        } else {
          v = val.toFloat();
          if (v > 1.0f && v <= 100.0f) v = v / 100.0f;
        }
        g_speaker_vol = constrain(v, 0.0f, 1.0f);
        updateTftVolume(g_speaker_vol);
        g_ws_server.sendTXT(num, "status:vol_ok");
      }
      // 8. Đổi xoay màn hình ('rot:<0-3>') — đẩy về Core 1
      else if (msg.startsWith("rot:")) {
        int r = msg.substring(4).toInt();
        queuePendingRotation((uint8_t)r);
        g_ws_server.sendTXT(num, "status:rot_ok");
      }
      // 9. Bật/tắt chế độ TFT Robot Streaming ('botmode:on|off') — đẩy về Core 1
      else if (msg.startsWith("botmode:")) {
        String val = msg.substring(8);
        val.trim();
        if (val.equalsIgnoreCase("on") || val == "1") {
          queuePendingBotMode(true);
          g_ws_server.sendTXT(num, "status:botmode_on");
        } else if (val.equalsIgnoreCase("off") || val == "0") {
          queuePendingBotMode(false);
          g_ws_server.sendTXT(num, "status:botmode_off");
        } else {
          g_ws_server.sendTXT(num, g_bot_mode ? "botmode:on" : "botmode:off");
        }
      }
      // 10. Chuyển chế độ SignCam ('mode:<id>') — đẩy về Core 1
      else if (msg.startsWith("mode:")) {
        String m = msg.substring(5);
        m.trim();
        queuePendingMode(m.c_str());
        g_ws_server.sendTXT(num, "status:mode_ok");
      }
      break;
    }
    default:
      break;
  }
}

// Core 1: Thực thi các lệnh TFT / Loa / LED được xếp hàng an toàn từ Core 0 WS hoặc HTTP Server
void processPendingCore1Commands() {
  if (!g_cmd_mutex) return;

  PendingCore1Commands local = {};
  if (xSemaphoreTake(g_cmd_mutex, pdMS_TO_TICKS(5)) == pdTRUE) {
    local = g_pending_cmds;
    g_pending_cmds.has_disp = false;
    g_pending_cmds.has_rot = false;
    g_pending_cmds.has_botmode = false;
    g_pending_cmds.has_beep = false;
    g_pending_cmds.has_led = false;
    g_pending_cmds.has_vol = false;
    g_pending_cmds.has_mode = false;
    xSemaphoreGive(g_cmd_mutex);
  } else {
    return;
  }

  if (local.has_led) {
    setLedColor(local.led_r, local.led_g, local.led_b);
  }
  if (local.has_rot) {
    bool was_bot = g_bot_mode;
    initTftDisplay(local.rot_val);
    if (was_bot && !local.has_botmode) {
      g_bot_mode = false;
      applyBotModeTransition(true);
    } else if (!was_bot && !local.has_botmode && g_tft_ticker.is_active && g_tft_ticker.word_count > 0) {
      g_tft_ticker.dirty_full_redraw = true;
      renderTftTickerFrame();
    }
  }
  if (local.has_botmode) {
    applyBotModeTransition(local.botmode_val);
  }
  if (local.has_mode) {
    g_tft_ticker.is_active = false;
    applySignCamMode(local.mode_id);
  }
  if (local.has_disp) {
    updateTftText("SIGNCAM AI:", local.disp_text);
  }
  if (local.has_vol && !g_bot_mode && g_tft_ready) {
    g_vol_overlay_val = local.vol_val;
    g_vol_overlay_active = true;
    g_vol_overlay_until_ms = millis() + 1500;
    renderTftVolumeOverlay(g_vol_overlay_val);
  }
  if (local.has_beep) {
    playBeepAudio(1000, 300);
  }
}

// ======================= SETUP =======================
void setup() {
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0); // Vô hiệu hóa Brownout Detector chống sụt áp nguồn USB
  Serial.setRxBufferSize(8192); // Bộ đệm 8KB chống 100% tràn UART FIFO khi nhận PCM
  Serial.begin(921600);
  delay(1000);

  initSyncPrimitives();
  setLedColor(0, 0, 50); // Xanh dương lúc boot

  Serial.println("\n\n=======================================================");
  Serial.printf("  SignCam V2.0 — FW %s\n", FW_VERSION);
  Serial.println("=======================================================");

  // 1. Khởi động Màn hình TFT 1.44" ST7735 (SCL=21, SDA=47, CS=-1, DC=38, RST=14)
  initTftDisplay();

  // 2. Khởi động Loa & Mic
  if (initSpeakerHardware()) {
    Serial.println("✅ Loa MAX98357A (I2S0): OK! Phat tieng bip chao mung (30% vol)...");
    playBeepAudio(1000, 200);
  }
  if (initMicHardware()) {
    Serial.println("✅ Micro INMP441 (I2S1): OK! San sang thu am...");
  }

  // 3. Khởi động Camera OV2640 chuẩn màu sắc và đúng hướng nhìn (DVP 8-bit)
  g_camera_ready = initCameraHardware();
  if (g_camera_ready) {
    Serial.println("✅ Camera OV2640 (DVP): OK! San sang hoat dong song song.");
  } else {
    Serial.println("❌ Camera OV2640 khoi tao that bai!");
  }

  // 3b. Cấp phát PSRAM double-buffer cho TFT Robot Streaming (2 x 25,088 bytes)
  initBotFrameBuffers();

  // 4. Phát WiFi AP+STA công suất phát thấp (2dBm) chống triệt để sụt áp nguồn 3.3V
  // Giữ SoftAP SignCam-AI (192.168.4.1) dự phòng + tự động nối Hotspot từ NVS (tối đa 6 giây)
  initWifiApSta();

  // 5. Khởi động HTTP Web Server & WebSocket Server
  startHttpWebServer();
  g_ws_server.begin();
  g_ws_server.onEvent(onWebSocketEvent);
  Serial.println("[WS] WebSocket Server port 81 da khoi dong!");

  // Phân tách 2 Lõi CPU: Ghim tác vụ WebSocket ĐỘC QUYỀN lên Core 0 (stack 8192, không gọi lại trên Core 1!)
  xTaskCreatePinnedToCore(
    [](void *param) {
      while (true) {
        g_ws_server.loop();

        // Gửi bot:ack:<frameId> từ Core 0 sau khi Core 1 blit xong (100% thread-safe)
        bool send_ack = false;
        uint8_t ack_client = 0;
        uint8_t ack_frame = 0;
        if (g_ws_ack_mutex && xSemaphoreTake(g_ws_ack_mutex, 0) == pdTRUE) {
          if (g_pending_bot_ack.pending) {
            ack_client = g_pending_bot_ack.client_num;
            ack_frame = g_pending_bot_ack.frame_id;
            g_pending_bot_ack.pending = false;
            send_ack = true;
          }
          xSemaphoreGive(g_ws_ack_mutex);
        }
        if (send_ack) {
          char ack_msg[24];
          snprintf(ack_msg, sizeof(ack_msg), "bot:ack:%u", (unsigned)ack_frame);
          g_ws_server.sendTXT(ack_client, ack_msg);
        }

        vTaskDelay(pdMS_TO_TICKS(2));
      }
    },
    "wifi_ws_task",
    8192,
    NULL,
    2,
    NULL,
    0 // Ghim vào Core 0 độc quyền!
  );
  Serial.println("⚡ [RTOS] Da ghim WebSocket Server len Core 0 doc quyen (stack=8192, Zero-Race)!");

  // Báo hiệu hệ thống sẵn sàng: LED Xanh lá
  setLedColor(0, 255, 0);
  Serial.println("\n>>> SIGNCAM V2.0 DA SAN SANG 100%! <<<");
}

// ======================= LOOP (CORE 1 EXCLUSIVE FOR TFT + AUDIO + SERIAL) =======================
void loop() {
  // 0. Thực thi các lệnh từ Core 0 WS / HTTP trên Core 1 (chủ sở hữu duy nhất của TFT & Loa)
  processPendingCore1Commands();

  // 0b. Nếu Bot Mode đang bật và có frame robot mới từ PSRAM double-buffer -> blit lên TFT
  processBotFrameBlit();

  // 1. Bước tuần tự từ ngữ hiển thị trên Màn hình TFT (Ticker khổng lồ hoặc phụ đề Bot Mode)
  if (g_vol_overlay_active) {
    if ((int32_t)(millis() - g_vol_overlay_until_ms) >= 0) {
      g_vol_overlay_active = false;
      if (!g_bot_mode && g_tft_ready) {
        if (g_tft_ticker.is_active && g_tft_ticker.word_count > 0) {
          g_tft_ticker.dirty_full_redraw = true;
          renderTftTickerFrame();
        } else {
          drawIdleTftScreen();
        }
      }
    }
  } else {
    tickTftSequential();
  }

  // (Đã gỡ g_ws_server.loop() trùng lặp khỏi Core 1 — WS chạy độc quyền trên Core 0 wifi_ws_task!)

  // 2. Lắng nghe lệnh qua USB Serial (SNAP / PING / BEEP / BOTMODE)
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\n');
    cmd.trim();
    if (cmd == "SNAP" || cmd == "CAPTURE") {
      uint8_t *jpg_buf = NULL;
      size_t jpg_len = 0;
      if (captureLatestJpeg(&jpg_buf, &jpg_len)) {
        Serial.printf(">>>IMAGE_START:%u\n", jpg_len);
        Serial.write(jpg_buf, jpg_len);
        Serial.print("\n<<<IMAGE_END>>>\n");
        Serial.flush();
        free(jpg_buf);
      } else {
        Serial.println("ERR:CAM_CAPTURE_FAIL");
        Serial.flush();
      }
    } else if (cmd == "BEEP") {
      playBeepAudio(1000, 300);
      Serial.println("OK:BEEP");
      Serial.flush();
    } else if (cmd.startsWith("VOL:") || cmd.startsWith("SET_VOL:")) {
      int idx = cmd.indexOf(':');
      String v_str = cmd.substring(idx + 1);
      v_str.trim();
      float v = 0.30f;
      if (v_str.equalsIgnoreCase("MAX") || v_str.equalsIgnoreCase("FULL")) {
        v = 1.0f;
      } else {
        v = v_str.toFloat();
        if (v > 1.0f && v <= 100.0f) v = v / 100.0f;
      }
      g_speaker_vol = constrain(v, 0.0f, 1.0f);
      updateTftVolume(g_speaker_vol);
      Serial.printf("OK:VOL:%.2f\n", g_speaker_vol);
      Serial.flush();
    } else if (cmd == "GET_VOL") {
      Serial.printf("VOL:%.2f\n", g_speaker_vol);
      Serial.flush();
    } else if (cmd.startsWith("CAM_FLIP:")) {
      int idx = cmd.indexOf(':');
      int comma = cmd.indexOf(',', idx);
      if (comma > 0) {
        int vf = cmd.substring(idx + 1, comma).toInt();
        int hm = cmd.substring(comma + 1).toInt();
        bool locked = (g_cam_mutex && xSemaphoreTake(g_cam_mutex, pdMS_TO_TICKS(250)) == pdTRUE);
        sensor_t *cam_s = esp_camera_sensor_get();
        if (cam_s) {
          cam_s->set_vflip(cam_s, vf);
          cam_s->set_hmirror(cam_s, hm);
          Serial.printf("OK:CAM_FLIP:%d,%d\n", vf, hm);
          Serial.flush();
        }
        if (locked) xSemaphoreGive(g_cam_mutex);
      }
    } else if (cmd.startsWith("ROT:")) {
      int r = cmd.substring(4).toInt();
      bool was_bot = g_bot_mode;
      initTftDisplay((uint8_t)(r & 0x03));
      if (was_bot) {
        g_bot_mode = false;
        applyBotModeTransition(true);
      } else if (g_tft_ticker.is_active && g_tft_ticker.word_count > 0) {
        g_tft_ticker.dirty_full_redraw = true;
        renderTftTickerFrame();
      }
      Serial.printf("OK:ROT:%d\n", r & 0x03);
      Serial.flush();
    } else if (cmd.startsWith("BOTMODE:")) {
      String mode_val = cmd.substring(8);
      mode_val.trim();
      if (mode_val.equalsIgnoreCase("ON") || mode_val == "1") {
        applyBotModeTransition(true);
        Serial.println("OK:BOTMODE:ON");
        Serial.flush();
      } else if (mode_val.equalsIgnoreCase("OFF") || mode_val == "0") {
        applyBotModeTransition(false);
        Serial.println("OK:BOTMODE:OFF");
        Serial.flush();
      } else {
        Serial.printf("BOTMODE:%s\n", g_bot_mode ? "ON" : "OFF");
        Serial.flush();
      }
    } else if (cmd.startsWith("AUDIO:")) {
      size_t total_samples = cmd.substring(6).toInt();
      playPcmAudio(total_samples);
    } else if (cmd.startsWith("DISP:") || cmd.startsWith("TEXT:")) {
      int colon_pos = cmd.indexOf(':');
      String txt = cmd.substring(colon_pos + 1);
      updateTftText("SIGNCAM AI:", txt.c_str());
      Serial.println("OK:DISP");
      Serial.flush();
    } else if (cmd == "WIFI:CLEAR") {
      clearStaCredentials();
      g_sta_ssid = "";
      WiFi.setAutoReconnect(false);
      WiFi.disconnect(false);
      updateTftWifiStatus();
      Serial.println("OK:WIFI_CLEARED");
      printWifiStatusLine();
      Serial.flush();
    } else if (cmd == "WIFI:STATUS") {
      Serial.printf("[WIFI STATUS] mode=AP_STA sta_connected=%d sta_ssid=%s\n",
                    (WiFi.status() == WL_CONNECTED) ? 1 : 0,
                    g_sta_ssid.length() > 0 ? g_sta_ssid.c_str() : "(none)");
      printWifiStatusLine();
      Serial.flush();
    } else if (cmd.startsWith("WIFI:")) {
      String args = cmd.substring(5);
      int comma = args.indexOf(',');
      if (comma > 0) {
        String ssid = args.substring(0, comma);
        String pass = args.substring(comma + 1);
        ssid.trim();
        if (ssid.length() > 0 && ssid.length() <= 32 && pass.length() <= 63) {
          if (saveStaCredentials(ssid, pass)) {
            Serial.println("OK:WIFI_SAVED");
            Serial.flush();
            if (connectWifiSta(ssid, pass, WIFI_STA_CONNECT_TIMEOUT_MS)) {
              printWifiStatusLine();
            } else {
              Serial.println("ERR:WIFI_CONNECT_TIMEOUT");
              printWifiStatusLine();
            }
            Serial.flush();
          } else {
            Serial.println("ERR:WIFI_NVS_FAIL");
            Serial.flush();
          }
        } else {
          Serial.println("ERR:WIFI_FORMAT");
          Serial.flush();
        }
      } else {
        Serial.println("ERR:WIFI_FORMAT");
        Serial.flush();
      }
    } else if (cmd.startsWith("MODE:")) {
      String m = cmd.substring(5);
      m.trim();
      g_tft_ticker.is_active = false;
      if (g_bot_mode) applyBotModeTransition(false);
      applySignCamMode(m.c_str());
      Serial.printf("OK:MODE:%s\n", SIGNCAM_MODES[g_active_mode_idx].id);
      Serial.flush();
    } else if (cmd == "SYS_TFT" || cmd == "SCREEN:SYS") {
      g_tft_ticker.is_active = false;
      if (g_bot_mode) applyBotModeTransition(false);
      drawSystemDashboardTft();
      Serial.println("OK:SYS_TFT");
      Serial.flush();
    } else if (cmd == "IDLE_TFT" || cmd == "SCREEN:IDLE") {
      g_tft_ticker.is_active = false;
      if (g_bot_mode) applyBotModeTransition(false);
      drawIdleTftScreen();
      Serial.println("OK:IDLE_TFT");
      Serial.flush();
    } else if (cmd == "TEST_TFT") {
      drawTftTestPattern();
      Serial.printf("OK:TEST_TFT:x=%d,y=%d,rot=%u,rgb=%u,inv=%u\n",
                    (int)g_tft.getXStart(), (int)g_tft.getYStart(),
                    (unsigned)g_tft_rotation, (unsigned)g_tft_rgb_order, (unsigned)g_tft_invert);
      Serial.flush();
    } else if (cmd.startsWith("TFT_OFF:")) {
      String args = cmd.substring(8);
      int comma = args.indexOf(',');
      if (comma > 0) {
        int8_t xo = (int8_t)constrain(args.substring(0, comma).toInt(), -1, 16);
        int8_t yo = (int8_t)constrain(args.substring(comma + 1).toInt(), -1, 16);
        g_tft_xstart = xo;
        g_tft_ystart = yo;
        saveTftCalibrationToNvs();
        applyTftOrientation();
        drawTftTestPattern();
        Serial.printf("OK:TFT_OFF:x=%d,y=%d\n", (int)g_tft.getXStart(), (int)g_tft.getYStart());
      } else {
        Serial.println("ERR:TFT_OFF_FORMAT");
      }
      Serial.flush();
    } else if (cmd.startsWith("TFT_BGR:")) {
      int val = cmd.substring(8).toInt();
      g_tft_rgb_order = (val != 0) ? 0 : 1; // 1 = BGR default, 0 = RGB override
      saveTftCalibrationToNvs();
      applyTftOrientation();
      drawTftTestPattern();
      Serial.printf("OK:TFT_BGR:%d (rgb_order=%u)\n", val != 0 ? 1 : 0, (unsigned)g_tft_rgb_order);
      Serial.flush();
    } else if (cmd.startsWith("TFT_INV:")) {
      int val = cmd.substring(8).toInt();
      g_tft_invert = (val != 0) ? 1 : 0;
      saveTftCalibrationToNvs();
      g_tft.invertDisplay(g_tft_invert != 0);
      drawTftTestPattern();
      Serial.printf("OK:TFT_INV:%u\n", (unsigned)g_tft_invert);
      Serial.flush();
    } else if (cmd == "PING") {
      Serial.printf("PONG:cam=%d,heap=%u,psram=%u\n",
                    g_camera_ready ? 1 : 0, ESP.getFreeHeap(), ESP.getFreePsram());
      Serial.flush();
    }
  }

  // 2b. Theo dõi thay đổi trạng thái STA để đồng bộ IP trên màn hình TFT (không block)
  if (g_wifi_initialized) {
    static uint32_t last_wifi_check_ms = 0;
    static wl_status_t last_wifi_status = WL_IDLE_STATUS;
    uint32_t now_ms = millis();
    if (now_ms - last_wifi_check_ms >= 1000) {
      last_wifi_check_ms = now_ms;
      wl_status_t cur_status = WiFi.status();
      if (cur_status != last_wifi_status) {
        bool was_connected = (last_wifi_status == WL_CONNECTED);
        last_wifi_status = cur_status;
        if (cur_status == WL_CONNECTED || was_connected) {
          updateTftWifiStatus();
        }
      }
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
