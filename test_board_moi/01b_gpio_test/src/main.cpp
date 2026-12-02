#include <Arduino.h>
#include <Adafruit_NeoPixel.h>
#define RGB_LED_PIN 48
Adafruit_NeoPixel strip(1, RGB_LED_PIN, NEO_GRB + NEO_KHZ800);
const int pins[5] = {12, 11, 10, 9, 14};
const char* names[5] = {"SCL=12", "SDA=11", "CS=10", "DC=9", "RES=14"};
void setup() {
  strip.begin();
  strip.setPixelColor(0, strip.Color(255, 0, 0));
  strip.show();
  Serial.begin(115200);
  delay(500);
  Serial.println("=== GPIO TEST START ===");
  Serial.println("Do tung chan 1.5s HIGH / 1.5s LOW");
  for (int i = 0; i < 5; i++) pinMode(pins[i], OUTPUT);
}
void loop() {
  for (int i = 0; i < 5; i++) {
    digitalWrite(pins[i], HIGH);
    Serial.print("[GPIO] ");
    Serial.print(names[i]);
    Serial.println(" HIGH - do o dau TFT phai ~3.3V");
    delay(1500);
    digitalWrite(pins[i], LOW);
    Serial.print("[GPIO] ");
    Serial.print(names[i]);
    Serial.println(" LOW - do o dau TFT phai ~0V");
    delay(1500);
  }
  Serial.println("[GPIO] Het 1 vong 5 chan, lap lai...");
}
