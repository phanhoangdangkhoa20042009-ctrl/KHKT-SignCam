=== [CONTEXT ANCHOR v2.1 — 2026-11-19] Paste this every 5-8 turns in a long session ===

Project: KHKT SignCam (Sign Language + Accessibility v2.9)
Stack: Vite+JS frontend / Python src/khkt_signcam/ / Vitest tests/ / ESP32-S3 N16R8
Tests: npx vitest run (541/541 PASS, 74 files) | Python: pytest src/khkt_signcam/ (45/45 PASS)

=== FIRMWARE STATE (ĐÃ XÁC THỰC — Ảnh thực tế 2026-11-19) ===
Port: COM8 | Baud: 921600 | Board: lolin_s3 | PIO env: esp32s3_cam
File: firmware/src/main.cpp (924 dòng) — FIRMWARE CHÍNH THỨC, KHÔNG TỰ REWRITE

HARDWARE MAP (Khóa cứng, đã hàn, không thay đổi):
  - TFT ST7735 1.44" : SCLK=12, MOSI=11, CS=10, DC=9,  RST=14  [Hàng Trên]
  - Cam OV2640 DVP   : D0=11, D1=9, D2=8, D3=10, D4=12, D5=18, D6=17, D7=16
                       XCLK=15, PCLK=13, VSYNC=6, HREF=7, SIOD=4, SIOC=5
  - Loa MAX98357A I2S0: DIN=1, BCLK=2,  LRC=39, VIN=5V  [Hàng Dưới]
  - Mic INMP441  I2S1: SCK=40, WS=41,  SD=42,  VDD=3.3V [Hàng Dưới]
  - PSRAM 8MB OPI    : GPIO 33-37 bị chiếm cứng — KHÔNG cắm ngoại vi vào đây
  ⚠️  GPIO 9,10,11,12 dùng CHUNG cho cả TFT và Camera DVP!

FIRMWARE WORKING STATE (ĐÃ XÁC THỰC — Màn hình hiển thị OK, Mic RMS: 9617-13278):
  - Software SPI 5-pin: Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST)
  - rotation = 3 (Landscape 180° — đúng chiều)
  - g_speaker_vol = 0.30f (30% mặc định, VOL:MAX để mở full)
  - Brownout fix: extern "C" void esp_brownout_init(){} + WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG,0)

THỨ TỰ KHỞI TẠO BẮT BUỘC (không được đảo):
  TFT (init trước) → Loa → Mic → Camera (init sau cùng) → WiFi AP → HTTP → WebSocket

CAMERA CONFIG (KHÔNG ĐỔI — đã fix FB-OVF):
  PIXFORMAT_RGB565 + FRAMESIZE_QVGA + fb_count=2 + CAMERA_FB_IN_PSRAM + xclk=10MHz
  Encode: frame2jpg(fb, 80, out_buf, out_len)

LỆNH SERIAL HỮU ÍCH:
  PING → PONG:cam=1,heap=X,psram=Y
  SNAP → JPEG frame qua USB
  VOL:MAX / VOL:0.3 → Điều chỉnh âm lượng
  DISP:text → Hiển thị text lên TFT
  ROT:3 → Xoay màn hình

=== RULES STILL ACTIVE ===
- view_file() before editing ANY file (show output)
- Run npx vitest run after code changes, paste actual output
- No TODO/stubs/empty functions in delivered code
- Small diffs only — never rewrite entire files
- Test fail = read log, fix root cause, never skip
- Report = file links + test output + what remains
- TUYỆT ĐỐI không yêu cầu user sửa dây/hàn — fix thuần firmware
- Không comment initCameraHardware() để fix màn hình — dùng Software SPI + CS HIGH
- [R8] SNAPSHOT NGAY: Thiết bị xác nhận chạy → ghi vào PROJECT_MEMORY.md + ANCHOR.md ngay lập tức
- [R9] DEEP THINKING: Đốt token thoải mái, suy nghĩ sâu kỹ, trace root cause đầy đủ trước khi fix

=== GATES ===
  A: view_file + grep_search before any edit (REQUIRED)
  B: test plan stated before code; plan + approval if >2 files
  C: paste test output after code
  D: all YES before reporting done

=== [END ANCHOR v2.1] ===
