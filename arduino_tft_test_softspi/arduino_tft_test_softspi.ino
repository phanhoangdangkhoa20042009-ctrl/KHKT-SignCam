#include <Arduino.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <Adafruit_NeoPixel.h>

// Pha B - Software SPI test, tach bien HW SPI / GPIO matrix / 32MHz
// Giu nguyen chan 21/47/41/40/45 va INITR_144GREENTAB, chi doi constructor
#define TFT_SCLK 21
#define TFT_MOSI 47
#define TFT_CS   41
#define TFT_DC   40
#define TFT_RST  45
#define RGB_PIN  48

Adafruit_ST7735 tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);
Adafruit_NeoPixel rgb(1, RGB_PIN, NEO_GRB + NEO_KHZ800);

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println("SOFTSPI TEST START Pins 21-47-41-40-45");
  rgb.begin();
  rgb.setPixelColor(0, rgb.Color(0, 50, 0));
  rgb.show();
  tft.initR(INITR_144GREENTAB);
  Serial.println("[TFT] initR done");
  tft.fillScreen(ST77XX_RED);
  Serial.println("[TFT] RED");
  delay(2000);
  tft.fillScreen(ST77XX_GREEN);
  Serial.println("[TFT] GREEN");
  delay(2000);
  tft.fillScreen(ST77XX_BLUE);
  Serial.println("[TFT] BLUE");
  delay(2000);
}

void loop() {
  static uint32_t last = 0;
  static uint8_t i = 0;
  static const uint16_t cols[3] = {ST77XX_RED, ST77XX_GREEN, ST77XX_BLUE};
  if (millis() - last > 2000) {
    last = millis();
    tft.fillScreen(cols[i]);
    Serial.printf("[TFT] Cycle %d\n", i);
    i = (i + 1) % 3;
  }
}
