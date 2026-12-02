# TFT PINMAP LOCKED - May phun suong SHT30 (KHONG phai mu SignCam)

Ngay khoa: 2026-11-09
Nguon chan duy nhat cho bai toan TFT man trang. Cac pinmap khac trong repo (SignCam config.h, PLAN.md, hardware.md cu) KHONG ap dung cho mach nay.

## Board va profile
- Board: ESP32-S3 N16R8 (16MB flash, 8MB OPI PSRAM)
- Arduino profile: FlashSize=16M, PSRAM=opi, CDCOnBoot=cdc, FlashMode=qio (xem arduino_tft_test/sketch.yaml)
- Thu vien: Adafruit ST7735 1.12.0, GFX 1.13.0, NeoPixel 1.15.5, BusIO 1.17.4, SHT31 2.2.2, ESP32 core 3.3.12

## Module TFT
- Model: 1.44 inch 128x128 ST7735/ST7735S, Normally White
- Thu tu chan tren module (trai sang phai): GND VCC SCL SDA RES DC CS BLK
- VCC = 3.3V, BLK = 3.3V, GND = GND chung

## Bo chan SAU KHI SUA CODE (ap dung tu ban codefix 2026-11-09)
- TFT_SCLK (SCL) = GPIO 21
- TFT_MOSI (SDA) = GPIO 47
- TFT_CS         = GPIO 41
- TFT_DC         = GPIO 40
- TFT_RST (RES)  = GPIO 14  (DOI tu 45 - 45 la strapping VDD_SPI, cam dung lam RST)
- Driver: Software SPI Adafruit_ST7735(CS, DC, MOSI, SCLK, RST), khong dung &SPI
  Ly do: HW SPI bi Adafruit khoa 32MHz qua beginTransaction(), SPI.setFrequency() khong ha duoc toc do init.

## Cac chan khac cua may phun suong
- RGB_PIN (LED tren bo) = GPIO 48
- I2C SHT30: SDA = GPIO 18, SCL = GPIO 17, dia chi 0x44
- MIST_PIN = GPIO 16  (DOI tu 35 - 35 nam trong nhom 33-37 bi khoa boi Octal PSRAM)
- BUTTON_PIN = GPIO 39

## VIEC PHAI LAM TRUOC BUOI TEST TRUC TIEP (de sau, chua lam bay gio)
1. Chuyen day RES cua module tu GPIO45 sang GPIO14.
2. Chuyen day MIST tu GPIO35 sang GPIO16.
3. Doi chieu day theo dung thu tu GND VCC SCL SDA RES DC CS BLK.
4. Nap bang profile esp32s3_n16r8, mo Serial Monitor 115200 COM6, nhan RST va lay log.
