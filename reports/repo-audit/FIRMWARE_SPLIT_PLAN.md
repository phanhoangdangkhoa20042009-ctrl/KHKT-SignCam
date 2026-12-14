# FIRMWARE SPLIT PLAN — ESP32-S3 SignCam (`firmware/src/main.cpp`)

> [!CAUTION]
> **MANDATORY HARDWARE GATE — DO NOT EXECUTE THIS SPLIT YET!**
> `firmware/src/main.cpp` (~1,904 lines, `FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"`) has **NOT** yet been verified on physical ESP32-S3 N16R8 hardware.
> - **Do NOT modify `firmware/src/main.cpp`** until physical bench testing confirms all 4 devices (TFT ST7735 + Loa MAX98357A + Mic INMP441 + Camera OV2640) + TFT Robot Streaming (`botmode:on` / `bot:ack:<id>`) + WiFi AP+STA work cleanly on the real board.
> - **Known-Good Rollback Baselines:**
>   - Git tag: `firmware-working-20261119` (`firmware/backups/main_working_20261119_all4devices.cpp`)
>   - Pre-V4 backup: `firmware/backups/main_pre_tftbot_20261214.cpp`

---

## 1. Hardware Invariants (MUST BE PRESERVED 100%)

Cross-referenced against `docs/HARDWARE_SIGNCAM.md` (Sections 2–4, lines 49–166) and `firmware/src/main.cpp` (lines 80–93, 821–838, 943–945, 1086–1088).

> [!WARNING]
> **Documentation Discrepancies Noted (Do NOT copy legacy pins!):**
> - `docs/HARDWARE_SIGNCAM.md` Section 8 (lines 224–226) and `firmware/src/main.cpp:36` contain **legacy pre-migration pinouts** (`TFT MOSI=35/SCLK=36/CS=37`, `Loa BCLK=7/LRC=8/DIN=9` or `DIN=21/BCLK=47/LRC=14`).
> - **NEVER use GPIO 33–37** (locked by Octal OPI PSRAM!) or **GPIO 9–12 for TFT** (shared with OV2640 DVP D0/D1/D3/D4 -> causes white TFT screen!).
> - Always use the **verified independent pinout table below** (matching `docs/HARDWARE_SIGNCAM.md` §2–§4 and active `main.cpp` `#define`s).

### 1.1 Exact Active Pinout (ESP32-S3 N16R8)

| Subsystem | Signal | GPIO | Physical Position / Note |
|---|---|---:|---|
| **TFT ST7735 1.44"** | SCLK (SCL) | `21` | Lower row pin 4 — Independent SPI (SW SPI default `TFT_USE_HW_HSPI=0`) |
| **TFT ST7735 1.44"** | MOSI (SDA) | `47` | Lower row pin 5 |
| **TFT ST7735 1.44"** | CS | `-1` | Tied directly to **GND** (Active LOW) |
| **TFT ST7735 1.44"** | DC (A0) | `38` | Lower row pin 12 |
| **TFT ST7735 1.44"** | RST (RES) | `14` | Upper row pin 2 |
| **Speaker MAX98357A (I2S0)** | DIN (DOUT) | `1` | Lower row pin 18 (Powered by **5V**) |
| **Speaker MAX98357A (I2S0)** | BCLK | `2` | Lower row pin 17 |
| **Speaker MAX98357A (I2S0)** | LRC (WS) | `39` | Lower row pin 13 |
| **Mic INMP441 (I2S1)** | SCK (BCLK) | `40` | Lower row pin 14 (Powered by **3.3V ONLY** — 5V destroys mic!) |
| **Mic INMP441 (I2S1)** | WS (LRCK) | `41` | Lower row pin 15 (`L/R` tied to GND = Left channel) |
| **Mic INMP441 (I2S1)** | SD (DIN) | `42` | Lower row pin 16 |
| **Camera OV2640 (DVP 8-bit)** | XCLK / PCLK | `15` / `13` | 10 MHz XCLK, RAW `PIXFORMAT_RGB565`, `FRAMESIZE_VGA` (640×480), 2 FBs in PSRAM |
| **Camera OV2640 (DVP 8-bit)** | SIOD / SIOC | `4` / `5` | SCCB I2C |
| **Camera OV2640 (DVP 8-bit)** | VSYNC / HREF | `6` / `7` | Sync signals |
| **Camera OV2640 (DVP 8-bit)** | D0..D7 | `11,9,8,10,12,18,17,16` | D0=11, D1=9, D2=8, D3=10, D4=12, D5=18, D6=17, D7=16 (`PWDN=-1`, `RESET=-1`) |
| **Onboard RGB LED** | NeoPixel | `48` | `rgbLedWrite(48, r, g, b)` |

### 1.2 Exact Boot / Initialization Order (MUST NOT CHANGE)

Changing init order risks 3.3V brownout or DMA/SPI/DVP conflicts. Every step in `setup()` (`main.cpp:1614-1700`) must stay strictly in this sequence:

1. **Power & Serial:** `WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0)`, `Serial.setRxBufferSize(8192)`, `Serial.begin(921600)`, `delay(1000)`
2. **Sync Primitives & Boot LED:** `initSyncPrimitives()` (`g_cam_mutex`, `g_cmd_mutex`, `g_bot_mutex`, `g_ws_ack_mutex`), `setLedColor(0, 0, 50)`
3. **TFT ST7735:** `initTftDisplay(3)` (reset pulse, `GPIO_DRIVE_CAP_3`, `INITR_144GREENTAB`, charge-pump registers `0xC0/0xC1/0xC5`, idle screen)
4. **Loa MAX98357A (I2S0):** `initSpeakerHardware()` -> welcome `playBeepAudio()` at 30% volume (`0.30f`)
5. **Mic INMP441 (I2S1):** `initMicHardware()` (24-bit in 32-bit stereo slot @ 16kHz)
6. **Camera OV2640 (DVP):** `initCameraHardware()` (`VGA RGB565`, `xclk=10MHz`, `vflip=1`, `hmirror=1`, `aec2=0`, `lenc=0`)
7. **Bot Framebuffers (PSRAM):** `initBotFrameBuffers()` (`2 x 25,088B` via `ps_malloc`)
8. **WiFi (AP + STA @ 2dBm):** `initWifiApSta()` (`WIFI_POWER_2dBm` to cap peak current `< 90mA`, SoftAP `192.168.4.1` + NVS STA connect `<= 6000ms`)
9. **HTTP Server (Port 80):** `startHttpWebServer()`
10. **WebSocket Server (Port 81) + Core 0 Task:** `g_ws_server.begin()`, `g_ws_server.onEvent(...)`, `xTaskCreatePinnedToCore(..., "wifi_ws_task", 8192, ..., prio=2, core=0)`
11. **Ready LED:** `setLedColor(0, 255, 0)`

### 1.3 Dual-Core Ownership & Synchronization Contract

| Core / Task | Exclusive Hardware / Library Ownership | Shared Synchronization Primitives |
|---|---|---|
| **Core 0 (`wifi_ws_task`)** | ALL `g_ws_server.*` calls (`loop`, `sendTXT`, `sendBIN`) | Takes `g_cam_mutex` (via `captureLatestJpeg`), `g_bot_mutex` (strip writes), `g_cmd_mutex` (enqueue Core 1 cmds), `g_ws_ack_mutex` (dequeue ACK) |
| **Core 0/1 (`esp_http_server` task)** | HTTP request handlers (`/`, `/stream`, `/snapshot`, `/display`, `/rotate`, `/volume`, `/led`, `/beep`, `/status`, `/signcam_id`) | Takes `g_cam_mutex` (JPEG capture), `g_cmd_mutex` (enqueue Core 1 cmds). **NEVER touches `g_tft.*`, I2S, or `g_ws_server.*` directly!** |
| **Core 1 (Arduino `loop()`)** | ALL `g_tft.*` SPI calls, ALL I2S Speaker (`s_spk_tx_chan`) & Mic (`s_mic_rx_chan`) calls, LED `rgbLedWrite`, USB Serial CLI | Takes `g_cmd_mutex` (drain cmds), `g_bot_mutex` (swap & blit), `g_ws_ack_mutex` (enqueue ACK), `g_cam_mutex` (`SNAP` / `CAM_FLIP`) |

---

## 2. Target Modular Architecture (7 Modules)

```text
firmware/
├── platformio.ini                   # Unchanged build flags (-O3, BOARD_HAS_PSRAM, USB CDC)
├── include/
│   ├── config.h                     # [Module 1] Single Source of Truth: FW_VERSION, ALL pins, constants, BOT_FB_*
│   ├── vietnamese_font.h            # Existing 134-glyph UTF-8 Vietnamese bitmap font (untouched)
│   ├── sync_state.h                 # [Module 1b] Mutex handles, PendingCore1Commands, PendingWsBotAck, queue helpers
│   ├── tft_display.h                # [Module 2] ST7735 driver, idle UI, UTF-8 word ticker, STA IP bar
│   ├── tft_bot_renderer.h           # [Module 3] PSRAM double-buffer, strip ingest (Core 0), blit & subtitle (Core 1)
│   ├── audio_i2s.h                  # [Module 4] MAX98357A speaker (I2S0) + INMP441 mic (I2S1)
│   ├── camera_ov2640.h              # [Module 5] OV2640 DVP init, sensor tuning, mutex-protected JPEG capture
│   └── wifi_ws_http.h               # [Module 6] WiFi AP+STA+NVS, HTTP port 80, WebSocket port 81 + Core 0 task
└── src/
    ├── sync_state.cpp               # [Module 1b] Implementation of mutexes & cross-core command queues
    ├── tft_display.cpp              # [Module 2] ~330 lines
    ├── tft_bot_renderer.cpp         # [Module 3] ~240 lines
    ├── audio_i2s.cpp                # [Module 4] ~210 lines
    ├── camera_ov2640.cpp            # [Module 5] ~140 lines
    ├── wifi_ws_http.cpp             # [Module 6] ~560 lines (or split wifi_manager + http_server + ws_server later)
    └── main.cpp                     # [Module 7] ~240 lines: esp_brownout_init, setup(), loop(), USB Serial CLI
```

### 2.1 Exact Line-to-Module Mapping from Current `firmware/src/main.cpp` (1,904 Lines)

| Target Module | Source Lines in `main.cpp` | Owned Symbols / Functions | Public Header API |
|---|---|---|---|
| **1. `config.h` + `sync_state.{h,cpp}`** | L65–71, L79–99, L111–255, L820–839, L942–946, L1085–1089 | `FW_VERSION`, `AP_SSID`, `AP_PASS`, `WIFI_NVS_NAMESPACE`, `WIFI_STA_CONNECT_TIMEOUT_MS`, `LED_PIN`, `TFT_*`, `CAM_*`, `I2S_SPK_*`, `I2S_MIC_*`, `BOT_*`, `g_cam_mutex`, `g_cmd_mutex`, `g_bot_mutex`, `g_ws_ack_mutex`, `PendingCore1Commands`, `PendingWsBotAck`, `setLedColor`, `initSyncPrimitives`, `queuePending*`, `queueWsBotAck` | `initSyncPrimitives()`, `takePendingCore1Commands(PendingCore1Commands&)`, `queuePendingDisplayText/Rotation/BotMode/Beep/Led()`, `queueWsBotAck()`, `popWsBotAck()`, `setLedColor()`, `getCamMutex()` |
| **2. `tft_display.{h,cpp}`** | L101–109, L257–380, L544–717 | `g_tft`, `g_tft_spi` (if HSPI), `g_tft_ready`, `g_tft_rotation`, `TftWordTicker g_tft_ticker`, `truncateUtf8ToWidth`, `initTftDisplay`, `drawIdleTftScreen`, `renderTftTickerFrame`, `updateTftText`, `tickTftSequential`, `drawTftStaIpAt`, `updateTftWifiStatus`, `updateTftVolume` | `initTftDisplay(uint8_t rot = 3)`, `drawIdleTftScreen()`, `updateTftText(const char* text)`, `tickTftSequential()`, `renderTftTickerFrame()`, `updateTftWifiStatus()`, `tftGetDriver()`, `tftIsReady()`, `tftGetRotation()`, `tftGetTickerState()`, `truncateUtf8ToWidth()` |
| **3. `tft_bot_renderer.{h,cpp}`** | L143–194, L382–542, L1404–1467 | `g_bot_fb[2]`, `g_bot_mode`, `g_bot_mode_requested`, `g_bot_write_idx`, `g_bot_frame_dirty`, `g_bot_dirty_ymin/ymax`, `g_bot_rx_errors`, `initBotFrameBuffers`, `renderTftBotSubtitle`, `applyBotModeTransition`, `processBotFrameBlit`, `handleBotBinaryStrip` | `initBotFrameBuffers()`, `handleBotBinaryStrip(uint8_t num, const uint8_t* payload, size_t len)`, `applyBotModeTransition(bool enable)`, `processBotFrameBlit()`, `renderTftBotSubtitle()`, `isBotModeActive()`, `setBotModeRequested(bool)`, `isBotModeRequested()` |
| **4. `audio_i2s.{h,cpp}`** | L255, L941–1124, L1877–1901 | `g_speaker_vol`, `s_spk_tx_chan`, `s_mic_rx_chan`, `g_mic_rms`, `g_mic_peak`, `initSpeakerHardware`, `playToneSegment`, `playBeepAudio`, `playPcmAudio`, `initMicHardware`, mic RMS sampling loop helper | `initSpeakerHardware()`, `initMicHardware()`, `playBeepAudio()`, `playToneSegment(int, int)`, `playPcmAudio(size_t)`, `pollMicSample()`, `audioSetVolume(float)`, `audioGetVolume()`, `audioGetMicRms()`, `audioGetMicPeak()` |
| **5. `camera_ov2640.{h,cpp}`** | L820–939, L1754–1769 | `g_camera_ready`, `initCameraHardware`, `captureLatestJpeg`, `setCameraFlip` | `initCameraHardware()`, `cameraIsReady()`, `captureLatestJpeg(uint8_t** out_buf, size_t* out_len)`, `setCameraFlip(int vflip, int hmirror)` |
| **6. `wifi_ws_http.{h,cpp}`** | L67–75, L719–818, L1126–1402, L1469–1569, L1660–1695 | `g_wifi_initialized`, `g_sta_ssid`, `INDEX_HTML`, `g_httpd`, `g_ws_server`, `loadSavedStaCredentials`, `saveStaCredentials`, `clearStaCredentials`, `printWifiStatusLine`, `connectWifiSta`, `initWifiApSta`, `urlDecodeToBuf`, all `httpd` handlers, `startHttpWebServer`, `onWebSocketEvent`, `startWebSocketServerCore0`, `pollWifiStatusChange` | `initWifiApSta()`, `connectWifiSta()`, `saveStaCredentials()`, `clearStaCredentials()`, `printWifiStatusLine()`, `wifiIsStaConnected()`, `wifiGetStaIp()`, `startHttpWebServer()`, `startWebSocketServerCore0()`, `pollWifiStatusChange()` |
| **7. `main.cpp`** | L57–60, L1571–1659, L1697–1875, L1903–1904 | `esp_brownout_init`, `processPendingCore1Commands`, `handleSerialCommand`, `setup()`, `loop()` | Entry point only; coordinates the exact 11-step boot sequence and Core 1 loop |

---

## 3. Dependency Graph (Acyclic, Strict Layering)

```text
                ┌─────────────────────┐
                │   config.h (pins)   │
                └──────────┬──────────┘
                           │
                ┌──────────▼──────────┐
                │   sync_state.h      │ (FreeRTOS mutexes + cross-core queues)
                └──────────┬──────────┘
       ┌───────────────────┼───────────────────────┬──────────────────────┐
       ▼                   ▼                       ▼                      ▼
┌──────────────┐   ┌───────────────┐      ┌─────────────────┐    ┌────────────────┐
│ audio_i2s.h  │   │ camera_ov2640 │      │  tft_display.h  │    │ (vietnamese_   │
└──────┬───────┘   └───────┬───────┘      └────────┬────────┘    │  font.h)       │
       │                   │                       │             └───────┬────────┘
       │                   │              ┌────────▼────────┐            │
       │                   │              │tft_bot_renderer │◄───────────┘
       │                   │              └────────┬────────┘
       └───────────────────┼───────────────────────┘
                           ▼
                ┌─────────────────────┐
                │   wifi_ws_http.h    │ (Calls camera/audio getters + sync_state queues + handleBotBinaryStrip)
                └──────────┬──────────┘
                           │
                ┌──────────▼──────────┐
                │      main.cpp       │ (setup() init order + Core 1 loop() + Serial CLI)
                └─────────────────────┘
```

**Circular-Dependency Prevention:**
- `tft_display.cpp` needs `wifiIsStaConnected()` / `wifiGetStaIp()` for `drawTftStaIpAt()` -> inject via a tiny read-only callback or `WiFi.status()`/`WiFi.localIP()` directly (since ESP32 `WiFi.h` is global Arduino core), keeping `tft_display` completely independent of `wifi_ws_http`!
- `tft_display.cpp` needs `isBotModeActive()` in `renderTftTickerFrame()` / `tickTftSequential()` -> either pass `bool bot_mode` from `main.cpp` / `tft_bot_renderer` OR keep `tft_display` calling a registered subtitle hook (`void (*onBotSubtitle)()`) so there is ZERO circular `#include`.
- `wifi_ws_http.cpp` NEVER calls `g_tft.*` or `playBeepAudio()` directly — it ONLY posts into `sync_state` (`queuePending*`) and calls `handleBotBinaryStrip()` (which only writes PSRAM under `g_bot_mutex`).

---

## 4. Zero-Regression Incremental Execution Plan (POST-HARDWARE GATE)

> **Prerequisite Gate:** Confirm `FW 2026-12-14-VSL-V4-TFTBOT` passes all 6 checks in Section 5 on physical ESP32-S3 hardware, then tag `firmware-working-v4-tftbot` before Step 1.

Execute as **7 small, independently buildable commits** — NEVER move everything in one giant commit:

| Step | Action | Behavioral Change Allowed? | Gate Check |
|---|---|---|---|
| **Step 1** | Unify `firmware/include/config.h` pin macros (`TFT_*`, `CAM_*`, `I2S_SPK_*`, `I2S_MIC_*`, `LED_PIN`, `BOT_*`, `FW_VERSION`) and `#include "config.h"` in `main.cpp` (removing duplicate inline `#define`s). Update `docs/HARDWARE_SIGNCAM.md` §8 stale text. | **NO** (pure macro unification) | `pio run -d firmware -e esp32s3_cam` compiles with 0 new warnings; binary size delta `< 64 B`. |
| **Step 2** | Extract `sync_state.{h,cpp}` (mutexes, `PendingCore1Commands`, `PendingWsBotAck`, `setLedColor`). | **NO** | `pio run` clean build. |
| **Step 3** | Extract `camera_ov2640.{h,cpp}` (`initCameraHardware`, `captureLatestJpeg`, `setCameraFlip`). | **NO** | `pio run` clean build. |
| **Step 4** | Extract `audio_i2s.{h,cpp}` (`initSpeakerHardware`, `playToneSegment`, `playBeepAudio`, `playPcmAudio`, `initMicHardware`, `pollMicSample`). | **NO** | `pio run` clean build. |
| **Step 5** | Extract `tft_display.{h,cpp}` (`initTftDisplay`, `drawIdleTftScreen`, `updateTftText`, `renderTftTickerFrame`, `tickTftSequential`, `drawTftStaIpAt`, `updateTftWifiStatus`). | **NO** | `pio run` clean build + **Mid-point physical flash test** (verify TFT + Loa + Mic + Cam still green!). |
| **Step 6** | Extract `tft_bot_renderer.{h,cpp}` (`initBotFrameBuffers`, `handleBotBinaryStrip`, `processBotFrameBlit`, `applyBotModeTransition`, `renderTftBotSubtitle`). | **NO** | `pio run` clean build. |
| **Step 7** | Extract `wifi_ws_http.{h,cpp}` (WiFi AP+STA+NVS, HTTP server, WS server + Core 0 task) leaving thin `main.cpp`. | **NO** | `pio run` clean build + **Full 6-point Physical Hardware Smoke Test** (Section 5). |
| **Step 8 (Separate PR)** | Apply security & concurrency fixes from `_draft_audit_code.md` (**H-08** bounded WS string, **H-09** dedicated `/stream` httpd port, **H-10** per-device AP pass, **H-11** `AUDIO:<n>` bounds, **M-12** dirty-rect union & disconnect cleanup, **M-13** UTF-8 footer truncation & non-blocking Serial). | **YES** (isolated per fix) | Re-run full 6-point physical smoke test + tag new known-good release. |

### Compiler & PlatformIO Notes
- PlatformIO automatically compiles all `.cpp` files under `firmware/src/` and exposes `firmware/include/` on the include path — **no `platformio.ini` changes required**.
- Keep `extern "C" void esp_brownout_init(void) {}` inside `firmware/src/main.cpp` (top-level translation unit linked directly by PlatformIO so the weak IDF symbol override is guaranteed not to be stripped by the archive linker!).
- Keep `vietnamese_font.h` guarded with `#pragma once` and include it ONLY in `tft_display.cpp` (and `tft_bot_renderer.cpp` if it calls `drawVietString`/`getVietStringWidth`) — verify `vietnamese_font.h` functions are `static inline` or declared `extern` so multiple `.cpp` inclusions do NOT cause ODR multiple-definition linker errors! *(Pre-split check: inspect `firmware/include/vietnamese_font.h` linkage before Step 5; if non-inline functions/tables exist in the header, either move definitions into `src/vietnamese_font.cpp` or keep all `drawViet*` wrappers inside `tft_display.cpp`.)*

---

## 5. Physical Hardware Verification Checklist & Rollback

Run after Step 5 (midpoint) and Step 7 (final split), flashing via:
```powershell
pio run -d firmware -e esp32s3_cam -t upload --upload-port COM11
```

1. **Boot & Serial (`921600` baud):** Boot log prints `TFT OK`, `Loa OK`, `Mic OK`, `Camera OK`, `PSRAM double-buffer allocated: 2 x 25088 bytes`, `STA_IP:...|AP_IP:192.168.4.1`, `HTTP port 80`, `WS port 81`, `RTOS Core 0`; LED turns solid Green.
2. **TFT Display:** Idle screen renders crisp Vietnamese (`[SẴN SÀNG]`, `Đang quan sát`, `Làm ký hiệu`) with zero white screen during camera capture; `DISP:Xin chào bạn` runs Size 3 ticker cleanly.
3. **Speaker & Mic:** Welcome beep plays at 30% volume; `>>>MIC_RMS:<rms>:<peak>` responds live to voice; `BEEP` and `AUDIO:<n>` play cleanly without distortion.
4. **Camera OV2640:** `SNAP` over UART and `ws://192.168.4.1:81` (`'f'`) deliver upright VGA JPEG frames (`~20–30 KB`, zero `FB-OVF`, zero TFT interference).
5. **TFT Robot Streaming (V4):** Web app connects to WS port 81, sends `botmode:on`, streams 128×98 RGB565 strips -> robot renders cleanly in `Y=0..97`, subtitle updates independently in `Y=99..127`, `bot:ack:<frameId>` returns reliably, `botmode:off` restores Size 3 text screen.
6. **Memory Stability:** 10-minute continuous camera + bot streaming soak test shows flat `free_heap` and `free_psram` (zero leak, zero watchdog reset).

### Instant Rollback Procedure
If ANY check fails during Steps 1–7:
```powershell
git checkout -- firmware/
pio run -d firmware -e esp32s3_cam -t upload --upload-port COM11
```
If rolling back to pre-V4 known-good baseline:
```powershell
Copy-Item firmware\backups\main_working_20261119_all4devices.cpp firmware\src\main.cpp -Force
pio run -d firmware -e esp32s3_cam -t upload --upload-port COM11
```
