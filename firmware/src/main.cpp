/*
 * SignCam V2.0 — Speaker (MAX98357A) & Mic (INMP441) Live Integrated Tester
 * - Loa: Phát đúng 1 tiếng BÍP khi khởi động (1000Hz, 0.4s) xác nhận Loa OK.
 * - Mic: Đo cường độ âm thanh thời gian thực hiển thị thanh sóng trên Serial.
 * - Chế độ Máy Nhại Tiếng (Echo Repeater): Khi phát hiện tiếng vỗ tay hoặc tiếng nói,
 *   ESP32 tự động ghi lại 1.5s và phát lại ra loa!
 */

#include <Arduino.h>
#include <driver/i2s_std.h>
#include <math.h>

#define LED_PIN 48
#define LED_PIN2 21

// Hàm bật/tắt đèn tín hiệu (hỗ trợ cả NeoPixel RGB GPIO 48 và LED thường GPIO 21)
void setLed(bool on, uint8_t r = 0, uint8_t g = 255, uint8_t b = 0) {
  pinMode(LED_PIN2, OUTPUT);
  if (on) {
    rgbLedWrite(LED_PIN, r, g, b);
    digitalWrite(LED_PIN2, HIGH);
  } else {
    rgbLedWrite(LED_PIN, 0, 0, 0);
    digitalWrite(LED_PIN2, LOW);
  }
}

// Cấu hình chân Loa MAX98357A (PINSET B)
#define I2S_SPK_BCLK 7
#define I2S_SPK_LRC  8
#define I2S_SPK_DOUT 9

// Cấu hình chân Micro INMP441
// Chân SCK: mặc định là GPIO 4 (nếu cắm lỗ 14 thì đổi thành 14)
#define I2S_MIC_SCK  4
#define I2S_MIC_WS   41
#define I2S_MIC_SD   42

#define SAMPLE_RATE  16000
#define RECORD_SECONDS 1.5
#define BUFFER_SAMPLES (int)(SAMPLE_RATE * RECORD_SECONDS)

// Macro in ra ca 2 cong (Native USB CDC va CH343 UART0) de cong nao cung nhan duoc du lieu
#define DBG_PRINT(x)      do { Serial.print(x); Serial0.print(x); } while(0)
#define DBG_PRINTLN(x)    do { Serial.println(x); Serial0.println(x); } while(0)
#define DBG_PRINTF(...)   do { Serial.printf(__VA_ARGS__); Serial0.printf(__VA_ARGS__); } while(0)

static i2s_chan_handle_t s_tx_chan = NULL;
static i2s_chan_handle_t s_rx_chan = NULL;
static int16_t s_record_buf[BUFFER_SAMPLES];

void playBeep(int freq_hz, int duration_ms) {
  if (!s_tx_chan) return;
  const int total = SAMPLE_RATE * duration_ms / 1000;
  const int chunk = 256;
  int16_t buf[512];
  int sent = 0;
  while (sent < total) {
    int n = total - sent;
    if (n > chunk) n = chunk;
    for (int i = 0; i < n; i++) {
      double t = (double)(sent + i) / SAMPLE_RATE;
      double v = sin(2.0 * M_PI * freq_hz * t);
      int16_t s = (int16_t)(v * 30000); // Am luong to cuc dai
      buf[i * 2] = s;     // L
      buf[i * 2 + 1] = s; // R
    }
    size_t written = 0;
    i2s_channel_write(s_tx_chan, buf, n * 4, &written, 1000);
    sent += n;
  }
}

void playAudioBuffer(int samples_count) {
  if (!s_tx_chan || samples_count <= 0) return;
  const int chunk = 256;
  int16_t stereo[512];
  int sent = 0;
  while (sent < samples_count) {
    int n = samples_count - sent;
    if (n > chunk) n = chunk;
    for (int i = 0; i < n; i++) {
      int16_t val = s_record_buf[sent + i];
      stereo[i * 2] = val;
      stereo[i * 2 + 1] = val;
    }
    size_t written = 0;
    i2s_channel_write(s_tx_chan, stereo, n * 4, &written, 1000);
    sent += n;
  }
}

bool initSpeaker() {
  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_0, I2S_ROLE_MASTER);
  esp_err_t err = i2s_new_channel(&chan_cfg, &s_tx_chan, NULL);
  if (err != ESP_OK) return false;

  i2s_std_config_t std_cfg = {
    .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(SAMPLE_RATE),
    .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_16BIT, I2S_SLOT_MODE_STEREO),
    .gpio_cfg = {
      .mclk = I2S_GPIO_UNUSED,
      .bclk = (gpio_num_t)I2S_SPK_BCLK,
      .ws = (gpio_num_t)I2S_SPK_LRC,
      .dout = (gpio_num_t)I2S_SPK_DOUT,
      .din = I2S_GPIO_UNUSED,
      .invert_flags = { .mclk_inv = false, .bclk_inv = false, .ws_inv = false },
    },
  };
  err = i2s_channel_init_std_mode(s_tx_chan, &std_cfg);
  if (err != ESP_OK) return false;
  return (i2s_channel_enable(s_tx_chan) == ESP_OK);
}

bool initMic() {
  i2s_chan_config_t chan_cfg = I2S_CHANNEL_DEFAULT_CONFIG(I2S_NUM_1, I2S_ROLE_MASTER);
  esp_err_t err = i2s_new_channel(&chan_cfg, NULL, &s_rx_chan);
  if (err != ESP_OK) return false;

  i2s_std_config_t std_cfg = {
    .clk_cfg = I2S_STD_CLK_DEFAULT_CONFIG(SAMPLE_RATE),
    .slot_cfg = I2S_STD_PHILIPS_SLOT_DEFAULT_CONFIG(I2S_DATA_BIT_WIDTH_32BIT, I2S_SLOT_MODE_STEREO),
    .gpio_cfg = {
      .mclk = I2S_GPIO_UNUSED,
      .bclk = (gpio_num_t)I2S_MIC_SCK,
      .ws = (gpio_num_t)I2S_MIC_WS,
      .dout = I2S_GPIO_UNUSED,
      .din = (gpio_num_t)I2S_MIC_SD,
      .invert_flags = { .mclk_inv = false, .bclk_inv = false, .ws_inv = false },
    },
  };
  err = i2s_channel_init_std_mode(s_rx_chan, &std_cfg);
  if (err != ESP_OK) return false;
  return (i2s_channel_enable(s_rx_chan) == ESP_OK);
}

void setup() {
  Serial.begin(115200);
  Serial0.begin(115200);
  delay(1000);
  setLed(false);

  DBG_PRINTLN("\n==================================================");
  DBG_PRINTLN("=== SIGNCAM: SPEAKER CONTINUOUS BEEP + MIC TEST ===");
  DBG_PRINTLN("==================================================");

  // 1. Khoi tao Loa
  DBG_PRINTLN("[LOA] Dang khoi tao MAX98357A (GPIO 7, 8, 9)...");
  if (initSpeaker()) {
    DBG_PRINTLN("[LOA] KHOI TAO THANH CONG! Loa se BIP lien tuc kem DEN TIN HIEU.");
  } else {
    DBG_PRINTLN("[LOA] LOI KHOI TAO I2S CHO LOA!");
  }

  // 2. Khoi tao Mic
  DBG_PRINTF("[MIC] Dang khoi tao INMP441 (SCK=%d, WS=%d, SD=%d)...\n", I2S_MIC_SCK, I2S_MIC_WS, I2S_MIC_SD);
  if (initMic()) {
    DBG_PRINTLN("[MIC] KHOI TAO THANH CONG! San sang thu am.");
  } else {
    DBG_PRINTLN("[MIC] LOI KHOI TAO I2S CHO MIC!");
  }

  DBG_PRINTLN("\n--------------------------------------------------");
  DBG_PRINTLN(">>> QUY TAC KIEM TRA TRUC QUAN:");
  DBG_PRINTLN("1. [DEN BAO]: Cu moi 1.5 giay, DEN LED se SANG RUC 0.4 giay.");
  DBG_PRINTLN("2. [TIENG BIP]: Cung luc den LED sang, LOA SE PHAT TIENG BIP 1000Hz.");
  DBG_PRINTLN("   -> Neu DEN SANG ma LOA IM LANG -> Kiem tra day nguon 5V/GND hoac DIN/BCLK/LRC!");
  DBG_PRINTLN("   -> Neu DEN SANG kem LOA KEU BIP -> LOA HOAT DONG 100%!");
  DBG_PRINTLN("3. [MIC VU-METER]: Quan sat thanh RMS/PEAK ben duoi (nhay khi noi/vo tay):");
  DBG_PRINTLN("--------------------------------------------------\n");
}

void loop() {
  uint32_t now = millis();
  static uint32_t s_last_beep = 0;
  const uint32_t BEEP_INTERVAL = 1500; // Cu moi 1.5 giay BIP 1 lan

  // 1. PHAT TIENG BIP LIEN TUC + DEN TIN HIEU DONG BO
  if (s_tx_chan && (now - s_last_beep >= BEEP_INTERVAL)) {
    s_last_beep = now;
    DBG_PRINTLN("\n>>> [DEN SANG] >>> DANG PHAT TIENG BIP 1000Hz (0.4s)...");
    setLed(true, 0, 255, 0); // Sang Xanh La cuc sang
    playBeep(1000, 400);     // Loa phat tieng bip to ro trong 400ms
    setLed(false);           // Tat den
    DBG_PRINTLN("--- [DEN TAT] --- Nghi 1.1s...");
  }

  // 2. DOC MICRO VA HIEN THI THANH SONG VU-METER
  if (s_rx_chan) {
    int32_t rx_raw[512];
    size_t bytes_read = 0;
    esp_err_t res = i2s_channel_read(s_rx_chan, rx_raw, sizeof(rx_raw), &bytes_read, 50);

    if (res == ESP_OK && bytes_read > 0) {
      int samples = bytes_read / (sizeof(int32_t) * 2);
      int32_t max_val = 0;
      int64_t sum_sq = 0;

      for (int i = 0; i < samples; i++) {
        // Lay 16-bit MSB cua kenh Left (L/R noi GND)
        int16_t sample16 = (int16_t)(rx_raw[i * 2] >> 14);
        int32_t abs_v = abs(sample16);
        if (abs_v > max_val) max_val = abs_v;
        sum_sq += (int64_t)sample16 * sample16;
      }

      int rms = (int)sqrt(sum_sq / (samples > 0 ? samples : 1));

      // Ve thanh VU-Meter (do dai 25 ky tu)
      int bars = map(constrain(rms, 0, 8000), 0, 8000, 0, 25);
      char meter[30];
      for (int b = 0; b < 25; b++) {
        meter[b] = (b < bars) ? '=' : ' ';
      }
      meter[25] = '\0';

      static uint32_t last_print = 0;
      if (millis() - last_print >= 100) {
        last_print = millis();
        DBG_PRINTF("[MIC VU] [%s] RMS:%5d | PEAK:%5d\n", meter, rms, (int)max_val);
      }
    }
  }
}
