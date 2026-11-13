/*
 * SignCam V2.0 — TFT Screen Simple Test
 * Board: ESP32-S3 WROOM CAM
 * Screen: TFT 1.44" 128x128 SPI ST7735
 * 
 * Pins:
 *   SCL -> GPIO 36 (SPI Clock)
 *   SDA -> GPIO 35 (SPI MOSI Data)
 *   RES -> GPIO 21 (Reset)
 *   DC  -> GPIO 38 (Data / Command)
 *   CS  -> GPIO 37 (Chip Select)
 *   VCC & BLK -> 3.3V
 *   GND -> GND
 */

#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>

#define TFT_CS    37
#define TFT_DC    38
#define TFT_RST   21
#define TFT_MOSI  35
#define TFT_SCLK  36
#define LED_PIN   48

// Khởi tạo SPI riêng cho màn hình
SPIClass spiTFT(FSPI);
Adafruit_ST7735 tft = Adafruit_ST7735(&spiTFT, TFT_CS, TFT_DC, TFT_RST);

void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT);
  digitalWrite(LED_PIN, HIGH); // Bật LED báo bo mạch hoạt động

  delay(1500);
  Serial.println("\n=== KIỂM TRA MÀN HÌNH TFT 1.44 INCH ST7735 ===");

  // Khởi động SPI trên các chân đã nối
  spiTFT.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  Serial.println("[1] Đã bật bus SPI (SCL=36, SDA=35, CS=37, DC=38, RES=21)");

  // Khởi động màn hình 1.44" chuẩn 128x128 Green Tab
  tft.initR(INITR_144GREENTAB);
  tft.setRotation(1); // Xoay màn hình ngang đọc chữ xuôi mắt
  Serial.println("[2] Đã gửi lệnh khởi tạo ST7735");

  // 1. Màn hình chuyển màu: Đỏ -> Xanh lá -> Xanh dương -> Đen
  tft.fillScreen(ST77XX_RED);
  delay(300);
  tft.fillScreen(ST77XX_GREEN);
  delay(300);
  tft.fillScreen(ST77XX_BLUE);
  delay(300);
  tft.fillScreen(ST77XX_BLACK);
  delay(200);

  // 2. Vẽ khung viền đôi màu xanh neon
  tft.drawRect(0, 0, 128, 128, ST77XX_BLUE);
  tft.drawRect(1, 1, 126, 126, ST77XX_CYAN);

  // 3. Tiêu đề lớn
  tft.setTextSize(1);
  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(16, 10);
  tft.println("SIGNCAM V2.0");

  tft.drawLine(10, 22, 118, 22, ST77XX_WHITE);

  // 4. Chữ chào mừng nổi bật
  tft.setTextSize(2);
  tft.setTextColor(ST77XX_YELLOW);
  tft.setCursor(14, 32);
  tft.println("XIN CHAO");

  // 5. Trạng thái phần cứng
  tft.setTextSize(1);
  tft.setTextColor(ST77XX_GREEN);
  tft.setCursor(14, 58);
  tft.println("MAN HINH: OK!");

  tft.setTextColor(ST77XX_CYAN);
  tft.setCursor(14, 72);
  tft.println("ESP32-S3: LIVE");

  // 6. Vẽ 4 ô vuông màu thử nghiệm
  tft.fillRect(14, 90, 20, 20, ST77XX_RED);
  tft.fillRect(40, 90, 20, 20, ST77XX_GREEN);
  tft.fillRect(66, 90, 20, 20, ST77XX_BLUE);
  tft.fillRect(92, 90, 20, 20, ST77XX_MAGENTA);

  Serial.println("[3] Đã vẽ xong giao diện XIN CHAO + Khung màu lên màn hình!");
  Serial.println(">>> Hãy nhìn vào màn hình của bạn để xem kết quả! <<<");
}

uint32_t counter = 0;
bool toggle = false;

void loop() {
  counter++;

  // Nhấp nháy một điểm báo hoạt động (Heartbeat dot) ở góc dưới
  toggle = !toggle;
  tft.fillRect(116, 116, 6, 6, toggle ? ST77XX_GREEN : ST77XX_BLACK);

  // Nhấp nháy LED trên bo mạch
  digitalWrite(LED_PIN, toggle ? HIGH : LOW);

  // In heartbeat ra Serial mỗi 2 giây
  if (counter % 20 == 0) {
    Serial.printf("[TFT LIVE] Đang chạy mượt mà, khung hình #%u | Heap: %u bytes\n",
                  counter, ESP.getFreeHeap());
  }

  delay(100);
}
