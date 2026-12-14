# Phase 5 — Hiển Thị Robot 3D Lên Màn Hình TFT ESP32-S3

> Chi tiết kỹ thuật đầy đủ tại `reports/vsl-v4/p5_firmware.md` và `reports/vsl-v4/p5_app_streamer.md`.

## 1. Firmware (`firmware/src/main.cpp`, `FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"`)
- **Sao lưu trước khi sửa:** `firmware/backups/main_pre_tftbot_20261214.cpp` (giữ nguyên 100% pinout `21/47/-1/38/14`, thứ tự init `TFT → Loa → Mic → Camera → WiFi → HTTP → WS`, cấu hình OV2640, chống brownout và mọi lệnh cũ).
- **Sửa lỗi đa lõi E10/E11:** Bỏ gọi `g_ws_server.loop()` trùng lặp ở Core 1 `loop()`; chạy WS độc quyền trên Core 0 `wifi_ws_task` (stack `4096 → 8192`). Core 0 không bao giờ gọi `g_tft.*` hay `playBeepAudio()` trực tiếp; mọi lệnh `disp:`/`rot:`/`botmode:`/`beep`/`led` qua `g_cmd_mutex`, `captureLatestJpeg()` qua `g_cam_mutex`, `bot:ack:` gửi ngược từ Core 0 qua `g_ws_ack_mutex`.
- **Chế độ `botmode:on|off` (WS) & `BOTMODE:ON|OFF` (Serial), mặc định OFF:**
  - `botmode=on`: Vùng trên `Y=0..97` (`128×98`) hiển thị robot từ PSRAM double-buffer (`2 × 25,088 B`); vạch ngăn `Y=98`; vùng đáy `Y=99..127` (`128×29`) vẽ phụ đề tiếng Việt có dấu (`vietnamese_font.h`, không xóa vùng robot). `botmode=off` giữ nguyên giao diện chữ to Size 3 cũ.
- **Giao thức nhị phân `WStype_BIN`:** Header 8 byte (`0x53 'S'`, `0x43 'C'`, `frameId`, `y0`, `height`, `flags` bit0=final, `payloadBytes` u16 LE) + RGB565 Little-Endian `uint16_t`. Kiểm tra biên chống tràn đệm nghiêm ngặt.
- **D4 SPI & HTTP UTF-8:** Giữ Software SPI (`TFT_USE_HW_HSPI=0`) làm mặc định an toàn + hỗ trợ biên dịch sẵn tùy chọn `#if TFT_USE_HW_HSPI` (`SPIClass(HSPI)` trên đúng chân `21/47`, 0 đổi dây); thêm giải mã URL UTF-8 cho HTTP `/display?text=`.
- **Build PlatformIO (`pio run -d firmware -e esp32s3_cam`):**
  - Default (`TFT_USE_HW_HSPI=0`): **SUCCESS** — RAM `20.8%` (68,212 B), Flash `16.9%` (1,107,687 B).
  - Optional HSPI (`-DTFT_USE_HW_HSPI=1`): **SUCCESS** — RAM `20.8%` (68,244 B), Flash `16.9%` (1,107,371 B).
- **Trạng thái nạp thiết bị:** **BLOCKED (CHƯA ĐO TRÊN THIẾT BỊ)** — không có ESP32 cắm trên COM8. Checklist nạp & test 4 thiết bị ghi trong `reports/vsl-v4/p5_firmware.md`.

## 2. Phía App (`src/hardware/tftAvatarStreamer.js`, `src/audio/tts.js`, `src/app/lifecycle/modeOrchestrator.js`, `src/main.js`)
- `TftAvatarStreamer`: Tái dùng chung 1 WebSocket port 81 (`cameraManager.sendWsText/sendWsBinary/addWsTextListener`), crop sát thân trên & 2 bàn tay nền `#000000` → `128×98` RGB565 LE → chia 7 dải `14` dòng (`3,592 B`/dải), backpressure `bot:ack:<frameId>` + drop-stale + tự tạm dừng khi robot đứng yên + tự gửi `botmode:off` khi rời `pov-avatar`/`learn` hoặc ẩn tab/app.
- `tts.js`: Giữ nguyên dấu tiếng Việt UTF-8 (≤48 ký tự) gửi qua WS `disp:` trước, fallback HTTP IP động, bổ sung dự phòng `window.SignCamAndroidTTS` cho Android WebView.
- **Kiểm chứng:** `tftAvatarStreamer.test.js` (11/11 PASS), `ttsAndroidAndEsp32V4.test.js` (10/10 PASS), `v4IntegrationWiring.test.js` (10/10 PASS), `ttsLocalOnly.test.js` (2/2 PASS).
