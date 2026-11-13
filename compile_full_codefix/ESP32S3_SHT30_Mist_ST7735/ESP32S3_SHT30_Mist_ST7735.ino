#include <Arduino.h>
#include <Wire.h>
#include <SPI.h>
#include <Adafruit_GFX.h>
#include <Adafruit_ST7735.h>
#include <Adafruit_SHT31.h>
#include <Adafruit_NeoPixel.h>
#include <math.h>

// TFT ST7735S 1.44 inch, 128x128 (SPI)
#define TFT_SCLK 21 //TFT_SCL
#define TFT_MOSI 47  //TFT_SDA
#define TFT_CS   41
#define TFT_DC   40
#define TFT_RST  14

// SHT30 I2C
#define I2C_SDA 18
#define I2C_SCL 17
#define SHT30_ADDR 0x44

#define MIST_PIN 16
#define RGB_PIN 48
#define BUTTON_PIN 39
#define HUMIDITY_LOW 50.0f
#define HUMIDITY_HIGH 55.0f
#define DEBOUNCE_MS 40UL
#define SENSOR_INTERVAL_MS 1000UL

Adafruit_ST7735 tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);
Adafruit_SHT31 sht30 = Adafruit_SHT31();
Adafruit_NeoPixel rgb(1, RGB_PIN, NEO_GRB + NEO_KHZ800);

bool sht30OK = false;
bool sensorValid = false;
bool manualMode = false;
bool mistIsOn = false;
float temperature = NAN;
float humidity = NAN;

bool lastRawButton = HIGH;
bool stableButton = HIGH;
unsigned long lastButtonChange = 0;
unsigned long lastSensorRead = 0;

void mistSet(bool on) {
  mistIsOn = on;
  digitalWrite(MIST_PIN, on ? LOW : HIGH);
}

void ledSet(bool safe) {
  rgb.setPixelColor(0, safe ? rgb.Color(0, 50, 0) : rgb.Color(50, 0, 0));
  rgb.show();
}

const char *humidityStatus() {
  if (!sensorValid) return "ERROR";
  if (humidity < HUMIDITY_LOW) return "LOW";
  if (humidity <= HUMIDITY_HIGH) return "SAFE";
  return "HIGH";
}

void applyControl() {
  // Fail-safe: turn off mist whenever sensor readings are invalid.
  if (!sensorValid) {
    mistSet(false);
    ledSet(false);
    return;
  }
  if (manualMode) mistSet(true);
  else mistSet(humidity < HUMIDITY_LOW);
  ledSet(humidity >= HUMIDITY_LOW && humidity <= HUMIDITY_HIGH);
}

void updateTFT() {
  // Only repaint changing fields to avoid full-screen flashing.
  tft.fillRect(0, 20, 128, 108, ST77XX_BLACK);
  tft.setTextWrap(false);

  tft.setTextSize(1);
  tft.setTextColor(ST77XX_CYAN);
  tft.setCursor(4, 25);
  tft.print("TEMP");
  tft.setCursor(4, 55);
  tft.print("HUM");

  tft.setTextSize(2);
  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(43, 22);
  if (sensorValid) tft.print(temperature, 1);
  else tft.print("--.-");
  tft.setTextSize(1);
  tft.print(" C");

  tft.setTextSize(2);
  tft.setTextColor(ST77XX_YELLOW);
  tft.setCursor(43, 52);
  if (sensorValid) tft.print(humidity, 1);
  else tft.print("--.-");
  tft.setTextSize(1);
  tft.print(" %");

  const uint16_t statusColor = !sensorValid ? ST77XX_RED :
    (humidity >= HUMIDITY_LOW && humidity <= HUMIDITY_HIGH ? ST77XX_GREEN : ST77XX_RED);
  tft.setTextSize(1);
  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(4, 82);
  tft.print("RH:");
  tft.setTextColor(statusColor);
  tft.setCursor(33, 82);
  tft.print(humidityStatus());

  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(4, 100);
  tft.print("MODE:");
  tft.setTextColor(ST77XX_CYAN);
  tft.setCursor(40, 100);
  tft.print(manualMode ? "MANUAL" : "AUTO");

  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(4, 116);
  tft.print("MIST:");
  tft.setTextColor(mistIsOn ? ST77XX_GREEN : ST77XX_RED);
  tft.setCursor(40, 116);
  tft.print(mistIsOn ? "ON" : "OFF");
}

void readSensor() {
  if (!sht30OK) sht30OK = sht30.begin(SHT30_ADDR);
  if (!sht30OK) {
    sensorValid = false;
    Serial.println("SHT30 NOT FOUND");
    return;
  }
  float t = sht30.readTemperature();
  float h = sht30.readHumidity();
  sensorValid = isfinite(t) && isfinite(h) && h >= 0.0f && h <= 100.0f;
  if (sensorValid) {
    temperature = t;
    humidity = h;
    Serial.printf("Temp: %.1f C | RH: %.1f %% | Mode: %s\n", temperature, humidity,
                  manualMode ? "MANUAL" : "AUTO");
  } else {
    Serial.println("SHT30 READ ERROR");
    // Retry sensor initialization after a read failure.
    sht30OK = false;
  }
}

void checkButton() {
  bool raw = digitalRead(BUTTON_PIN);
  unsigned long now = millis();
  if (raw != lastRawButton) {
    lastButtonChange = now;
    lastRawButton = raw;
  }
  if ((now - lastButtonChange >= DEBOUNCE_MS) && raw != stableButton) {
    stableButton = raw;
    if (stableButton == LOW) {
      manualMode = !manualMode;
      Serial.println(manualMode ? "MODE: MANUAL (always ON if sensor OK)" : "MODE: AUTO");
      applyControl();
      updateTFT();
    }
  }
}

void setup() {
  // Set mist output HIGH before enabling output mode (active-low).
  digitalWrite(MIST_PIN, HIGH);
  pinMode(MIST_PIN, OUTPUT);
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  Serial.begin(115200);

  rgb.begin();
  rgb.clear();
  rgb.show();

  Wire.begin(I2C_SDA, I2C_SCL);
  Wire.setClock(100000);

  // Software SPI: khong goi SPI.begin(), chan do constructor Software SPI quan ly
  tft.initR(INITR_144GREENTAB);
  tft.setRotation(0);
  tft.fillScreen(ST77XX_BLACK);
  tft.setTextWrap(false);
  tft.setTextSize(1);
  tft.setTextColor(ST77XX_WHITE);
  tft.setCursor(8, 5);
  tft.print("SHT30 HUMIDIFIER");
  tft.drawFastHLine(0, 18, 128, ST77XX_BLUE);

  sht30OK = sht30.begin(SHT30_ADDR);
  readSensor();
  applyControl();
  updateTFT();
  lastSensorRead = millis();
}

void loop() {
  checkButton();
  unsigned long now = millis();
  if (now - lastSensorRead >= SENSOR_INTERVAL_MS) {
    lastSensorRead = now;
    readSensor();
    applyControl();
    updateTFT();
  }
  delay(5);
}
