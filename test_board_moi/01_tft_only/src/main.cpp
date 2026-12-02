#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <Adafruit_NeoPixel.h>

#define TFT_SCLK 12
#define TFT_MOSI 11
#define TFT_CS 10
#define TFT_DC 9
#define TFT_RST 14
#define RGB_LED_PIN 48
#define NUMPIXELS 1

Adafruit_NeoPixel strip(NUMPIXELS, RGB_LED_PIN, NEO_GRB + NEO_KHZ800);

Adafruit_ST7735 tft = Adafruit_ST7735(TFT_CS, TFT_DC, TFT_RST);

void setup() {
  strip.begin();
  strip.setPixelColor(0, strip.Color(255, 0, 0));
  strip.show();
  Serial.begin(115200);
  delay(500);
  Serial.println("=== TEST_BOARD_MOI TFT 1.44 START ===");
  Serial.println("Pins: SCL=12 SDA=11 CS=10 DC=9 RES=14 VCC=3.3V BLK=3.3V");
  SPI.begin(TFT_SCLK, -1, TFT_MOSI, TFT_CS);
  SPI.setFrequency(1000000);
  // Phase 1: bo reset RES tay, de thu vien Adafruit tu reset
  Serial.println("[TFT] initR(INITR_HALLOWING) - Phase 1b buoc cuoi, chi doi tab/rotation, giu nguyen chan/SPI/chu ky mau...");
  tft.initR(INITR_HALLOWING);
  Serial.printf("[TFT] Size: width=%d height=%d (ky vong 128x128)\n", tft.width(), tft.height());
  Serial.println("[TFT] fill RED - giu 3 giay...");
  tft.fillScreen(ST77XX_RED);
  delay(3000);
  Serial.println("[TFT] fill GREEN - giu 3 giay...");
  tft.fillScreen(ST77XX_GREEN);
  delay(3000);
  Serial.println("[TFT] fill BLUE - giu 3 giay...");
  tft.fillScreen(ST77XX_BLUE);
  delay(3000);
  Serial.println("[TFT] Ve giao dien SIGNCAM...");
  tft.fillScreen(ST77XX_BLUE);
  tft.drawRect(2, 2, 124, 124, ST77XX_YELLOW);
  tft.setTextColor(ST77XX_WHITE);
  tft.setTextSize(2);
  tft.setCursor(20, 20);
  tft.println("SIGNCAM");
  tft.setTextSize(1);
  tft.setCursor(10, 50);
  tft.println("TFT 1.44 OK");
  tft.setCursor(10, 65);
  tft.println("SPI: 12-11-10-9-14");
  tft.setCursor(10, 80);
  tft.println("Board moi - Test 01");
  Serial.println("[TFT] Ve giao dien HOAN TAT!");
  Serial.println("=== TEST_BOARD_MOI READY ===");
}

void loop() {
  static uint32_t last = 0;
  static bool dot = false;
  if (millis() - last > 3000) {
    last = millis();
    dot = !dot;
    static const uint16_t cols[5] = {ST77XX_RED, ST77XX_GREEN, ST77XX_BLUE, ST77XX_WHITE, ST77XX_BLACK};
    static uint8_t cidx = 0;
    tft.fillScreen(cols[cidx]);
    Serial.print("[TFT] Cycle mau idx=");
    Serial.println(cidx);
    cidx = (cidx + 1) % 5;
    Serial.printf("[HEARTBEAT] Board moi chay binh thuong: %lu giay\n", millis() / 1000);
  }
}
