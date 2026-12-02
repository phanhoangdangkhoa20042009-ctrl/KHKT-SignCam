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
  pinMode(TFT_RST, OUTPUT);
  digitalWrite(TFT_RST, HIGH);
  delay(50);
  digitalWrite(TFT_RST, LOW);
  delay(120);
  digitalWrite(TFT_RST, HIGH);
  delay(120);
  Serial.println("[TFT] initR(INITR_144GREENTAB)...");
  tft.initR(INITR_144GREENTAB);
  Serial.println("[TFT] fill RED...");
  tft.fillScreen(ST77XX_RED);
  delay(1200);
  Serial.println("[TFT] fill GREEN...");
  tft.fillScreen(ST77XX_GREEN);
  delay(1200);
  Serial.println("[TFT] fill BLUE...");
  tft.fillScreen(ST77XX_BLUE);
  delay(1200);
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
  if (millis() - last > 1000) {
    last = millis();
    dot = !dot;
    tft.fillCircle(114, 114, 4, dot ? ST77XX_YELLOW : ST77XX_BLUE);
    Serial.printf("[HEARTBEAT] Board moi chay binh thuong: %lu giay\n", millis() / 1000);
  }
}
