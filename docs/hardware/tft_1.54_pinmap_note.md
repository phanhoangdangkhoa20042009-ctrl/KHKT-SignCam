# TFT ST7735 1.54 inch - Pin map dung theo mach chinh
Ngay luu: 11/9/2026
Board: ESP32-S3-WROOM-1-N16R8
Nguon anh:
- tft_1.54_pin_define_seller.jpg - define chan TFT cua nguoi ban / mach that
- tft_1.54_mainboard_schematic_hd3.jpg - so do nguyen ly mach chinh, HD2 + HD3 TFT1.54
Chan TFT DUNG (khop 5/5 giua define va so do):
- TFT_SCL / TFT_SCLK = GPIO 21
- TFT_SDA / TFT_MOSI = GPIO 47
- TFT_CS = GPIO 41
- TFT_DC = GPIO 40
- TFT_RST = GPIO 45
- VCC = 3V3, BLK = 3V3, GND = GND
Chan TFT CU SAI (khong duoc dung lai):
- SCL=12, SDA=11, CS=10, DC=9, RES=14 trong firmware/include/config.h:55-59 va test_board_moi/01_tft_only/src/main.cpp:7-11
- Bo chan cu khong noi toi HD3/TFT, nen man trang xoa voi moi tab GREENTAB / 144GREENTAB / BLACKTAB / HALLOWING la he qua tat yeu, chua phai bang chung module TFT hong.
Can doi chieu tiep truoc khi sua code:
- GPIO 40/41 trong config.h cu dang la I2S_MIC_SCK / I2S_MIC_WS - can kiem tra lai mic/loa tren mach chinh HD1.
- GPIO 45 la chan strapping ESP32-S3, GPIO 47 ke GPIO 48 RGB LED.
Buoc tiep theo: cap nhat config.h va code test TFT sang 21/47/41/40/45, giu nguyen thu vien Adafruit ST7735 + GFX, test lai INITR_144GREENTAB.