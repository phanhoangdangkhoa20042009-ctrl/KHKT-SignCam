# VSL v4 Phase 5 — ESP32-S3 Firmware Multi-Core Fix & TFT Robot Streaming (`p5_firmware`)

- **Date:** 2026-12-14
- **Worker:** `v4-p5-firmware`
- **Firmware Version:** `FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"`
- **Backup (exact pre-edit copy):** [`firmware/backups/main_pre_tftbot_20261214.cpp`](../../firmware/backups/main_pre_tftbot_20261214.cpp)
  - SHA256 verified identical to baseline before edit: `B61C8F7703A78C81A72FED775E3DD950ADA76857146FEC7190FBC99DDAA61DF8`
- **Modified Files (Strict Scope Lock):**
  - `firmware/backups/main_pre_tftbot_20261214.cpp` (NEW — exact backup)
  - `firmware/src/main.cpp` (UPDATED)
  - `firmware/platformio.ini` (UNCHANGED — default `WEBSOCKETS_MAX_DATA_SIZE = 15,360` bytes accommodates strip packets directly)
  - `reports/vsl-v4/p5_firmware.md` (NEW — this report)

---

## 1. Hardware Safety Invariants (100% Preserved)

| Invariant | Verification |
|---|---|
| **TFT ST7735 Pinout** | `TFT_SCLK=21`, `TFT_MOSI=47`, `TFT_CS=-1` (GND), `TFT_DC=38`, `TFT_RST=14` — untouched |
| **Camera OV2640 DVP Pinout** | `D0..D7=11,9,8,10,12,18,17,16`, `XCLK=15`, `PCLK=13`, `VSYNC=6`, `HREF=7`, `SIOD=4`, `SIOC=5`, `PWDN=-1`, `RESET=-1` — untouched |
| **Camera OV2640 Config** | `PIXFORMAT_RGB565`, `FRAMESIZE_VGA`, `fb_count=2`, `CAMERA_FB_IN_PSRAM`, `CAMERA_GRAB_LATEST`, `xclk_freq_hz=10000000`, `vflip=1`, `hmirror=1` — untouched |
| **Speaker MAX98357A (I2S0)** | `DIN=1`, `BCLK=2`, `LRC=39` — untouched |
| **Mic INMP441 (I2S1)** | `SCK=40`, `WS=41`, `SD=42` — untouched |
| **Brownout Protection** | `extern "C" void esp_brownout_init(void) {}` + `WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0)` first in `setup()` — untouched |
| **Init Order** | `WRITE_PERI_REG` → `initTftDisplay()` → `initSpeakerHardware()` → `initMicHardware()` → `initCameraHardware()` → `initBotFrameBuffers()` (PSRAM only) → `initWifiApSta()` → `startHttpWebServer()` → `g_ws_server.begin()` → Core 0 `wifi_ws_task` |
| **Existing Commands Preserved** | WS: `f`, `ir:`, `play`, `bat`, `mic`, `disp:`, `vol:`, `rot:` · HTTP: `/`, `/stream`, `/snapshot`, `/signcam_id`, `/led`, `/beep`, `/volume`, `/rotate`, `/display`, `/status` · Serial: `SNAP`/`CAPTURE`, `BEEP`, `VOL:`/`SET_VOL:`, `GET_VOL`, `CAM_FLIP:`, `ROT:`, `AUDIO:`, `DISP:`/`TEXT:`, `WIFI:*`, `PING` |

---

## 2. Multi-Core Race Condition Fix (E10 / E11)

### Before (Race Condition)
- `g_ws_server.loop()` ran concurrently on Core 0 (`wifi_ws_task`, stack `4096`) AND Core 1 (`loop()`).
- Core 0 `onWebSocketEvent` and HTTP server handlers directly called `g_tft.*` (`updateTftText`, `initTftDisplay`), blocking `playBeepAudio()` (280 ms stall on WS core), and unsynchronized `captureLatestJpeg()`.

### After (Strict Core Ownership + FreeRTOS Synchronization)

| Subsystem / Peripheral | Exclusive Owner | Synchronization |
|---|---|---|
| `WebSocketsServer` (`loop`, `sendTXT`, `sendBIN`) | **Core 0** (`wifi_ws_task`, stack **`8192`**, priority 2) | Duplicate `g_ws_server.loop()` removed from Core 1 `loop()`. ACKs queued from Core 1 via `g_ws_ack_mutex` and sent on Core 0. |
| TFT ST7735 (`g_tft.*`, `initTftDisplay`, `updateTftText`, `applyBotModeTransition`, `processBotFrameBlit`) | **Core 1** (`loop()`) | Core 0 WS & HTTP handlers queue requests into `g_pending_cmds` under `g_cmd_mutex` (`disp:`, `rot:`, `botmode:`, `beep`, `led`). Zero `g_tft.*` calls on Core 0 or HTTP task. |
| Speaker I2S0 (`playBeepAudio`, `playPcmAudio`) | **Core 1** (`loop()`) | WS `play` and HTTP `/beep` set `g_pending_cmds.has_beep` under `g_cmd_mutex`; Core 1 plays beep without stalling WS frame pulls. |
| Camera OV2640 (`captureLatestJpeg`, `CAM_FLIP:`) | Shared (Core 0 WS `'f'`, HTTP `/stream`+`/snapshot`, Core 1 Serial `SNAP`) | Serialized with FreeRTOS mutex `g_cam_mutex` (250 ms timeout). |
| PSRAM Robot Double-Buffer (`g_bot_fb[0..1]`) | Core 0 writes `g_bot_fb[g_bot_write_idx]`; Core 1 blits `g_bot_fb[g_bot_blit_idx]` | `g_bot_mutex` guards index swap & dirty metadata (held for microseconds only, **never** across SPI transfer). Core 1 atomically swaps `g_bot_write_idx = 1 - read_idx` before blitting so Core 0 and Core 1 always touch disjoint buffers. |

---

## 3. TFT Robot Streaming Wire Protocol Specification (For JS/Frontend Encoder)

### 3.1 Mode Control Commands (Default: `OFF`)

| Transport | Enable Bot Mode | Disable Bot Mode | Query Status | Firmware Response |
|---|---|---|---|---|
| **WebSocket Text (Port 81)** | `botmode:on` (or `botmode:1`) | `botmode:off` (or `botmode:0`) | `botmode:?` | `status:botmode_on` / `status:botmode_off` / `botmode:on\|off` |
| **USB Serial (921600)** | `BOTMODE:ON` (or `BOTMODE:1`) | `BOTMODE:OFF` (or `BOTMODE:0`) | `BOTMODE:?` | `OK:BOTMODE:ON` / `OK:BOTMODE:OFF` / `BOTMODE:ON\|OFF` |

### 3.2 TFT 128×128 Screen Zones in Bot Mode

| Y Range | Dimensions | Content | Rules |
|---|---|---|---|
| `Y = 0..97` | `128 × 98` | Robot RGB565 bitmap (`drawRGBBitmap`) | Cleared to `ST77XX_BLACK` on `off -> on`; **never** overwritten by `renderTftTickerFrame()` or `updateTftWifiStatus()` while `g_bot_mode == true`. |
| `Y = 98` | `128 × 1` | Thin horizontal divider (`0x31A6`) | Separates robot canvas from subtitle cleanly without being overwritten by 98-row robot blits. |
| `Y = 99..127` | `128 × 29` | Vietnamese accented subtitle (`vietnamese_font.h`) | Short text (`<= 124px` at Size 2) centered at `y=101` (Size 2, yellow); medium text (`<= 124px` at Size 1) centered at `y=108` (Size 1, yellow, static — no 950 ms SPI churn); longer sentences step word-by-word in `Y=99..127` with UTF-8 codepoint-safe clamping. |

When switching `botmode` from `on -> off`, Core 1 resets dirty flags, zeros both PSRAM buffers, and cleanly restores the original Size 3 sequential ticker screen (or startup idle GUI if no ticker text is active).

### 3.3 Binary Strip Packet Format (`WStype_BIN` over WS Port 81)

Every binary WebSocket frame carrying a robot strip MUST follow this exact layout:

| Byte Offset | Type | Field | Constraints / Semantics |
|---|---|---|---|
| `0` | `uint8` | `magic0` | `0x53` (`'S'`) |
| `1` | `uint8` | `magic1` | `0x43` (`'C'`) |
| `2` | `uint8` | `frameId` | Rolling frame sequence ID (`0..255`), echoed in `bot:ack:<frameId>` |
| `3` | `uint8` | `y0` | Starting row (`0..97`) |
| `4` | `uint8` | `height` | Strip height in rows (`1..98`), must satisfy `y0 + height <= 98` |
| `5` | `uint8` | `flags` | Bit 0 (`0x01`): **final strip of frame** (triggers double-buffer swap, TFT blit, and `bot:ack:<frameId>`). Bits 1–7 reserved (`0`). |
| `6..7` | `uint16 LE` | `payloadBytes` | Little-endian byte count; MUST equal `128 * height * 2` |
| `8..(8+payloadBytes-1)` | `uint16 LE[]` | `pixels` | Row-major RGB565 **little-endian `uint16_t`** pixels: `val = ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)`, stored as `[val & 0xFF, (val >> 8) & 0xFF]` |

**Why RGB565 Little-Endian `uint16_t`?**
ESP32-S3 (Xtensa LX7) is little-endian and `Adafruit_ST7735::drawRGBBitmap(x, y, uint16_t* pcolors, w, h)` takes native CPU `uint16_t` pixels (converting to SPI MSB-first wire order inside `writePixels`). Sending LE `uint16_t` lets Core 0 `memcpy` directly into PSRAM with zero per-pixel byte-swapping.

**Packet Size & Strip Sizing (Default `WEBSOCKETS_MAX_DATA_SIZE = 15,360` B):**
- Max valid single strip under default library limit: `height <= 59` rows (`8 + 128 * 59 * 2 = 15,112 <= 15,360` B).
- **Recommended full-frame split:**
  - **2 strips** of `49` rows (`y0=0, h=49, flags=0x00` then `y0=49, h=49, flags=0x01`): `12,552` bytes/strip (`25,104` bytes total), OR
  - **4 strips** of `25, 25, 24, 24` rows (`6,408` / `6,152` bytes/strip) for lower peak WiFi packet latency.
- **Dirty-band optimization:** For partial animation frames, JS may send a single contiguous dirty band (`y0..y0+h-1`, `h <= 59`, `flags=0x01`); firmware tracks `yMin..yMax` across strips of the same `frameId` and blits only `yMin..yMax`.

**Strict Firmware Bounds Checks:**
Packets failing `length >= 8`, magic `'S','C'`, `y0 < 98`, `height >= 1`, `y0 + height <= 98`, `payloadBytes == 128 * height * 2`, or `length == 8 + payloadBytes` are dropped safely (`g_bot_rx_errors++`) without memory access.

**Backpressure Flow Control:**
After Core 1 completes `drawRGBBitmap` for a frame with `flags & 0x01`, Core 1 queues an ACK and Core 0 sends WS text:
```text
bot:ack:<frameId>
```
The JS streamer should wait for `bot:ack:<frameId>` (with a watchdog timeout, e.g., 400–600 ms) before transmitting `frameId + 1`.

**PSRAM Allocation:**
`g_bot_fb[0]` and `g_bot_fb[1]` are allocated via `ps_malloc(25088)` at boot (`50,176` bytes total out of 8 MB Octal PSRAM).

---

## 4. TFT SPI Speed Evaluation (D4)

- **Default (`#define TFT_USE_HW_HSPI 0`):** Keeps proven 5-arg Software SPI `Adafruit_ST7735(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST)` on `SCLK=21`, `MOSI=47`, `DC=38`, `RST=14`, `CS=-1`. Safe without physical bench test.
- **Optional Hardware HSPI (`#define TFT_USE_HW_HSPI 1`):** Uses `SPIClass g_tft_spi(HSPI)` (`SPI3`) routed via ESP32-S3 GPIO Matrix to `SCLK=21, MISO=-1, MOSI=47, SS=-1` at conservative `16 MHz` (`g_tft.setSPISpeed(16000000)`), constructed with `Adafruit_ST7735(&g_tft_spi, TFT_CS, TFT_DC, TFT_RST)`.
  - **Pin conflict check:** GPIO `21`, `47`, `38`, `14` are 100% disjoint from Camera DVP (`4..18`), Octal PSRAM (`33..37`), Speaker I2S0 (`1,2,39`), Mic I2S1 (`40,41,42`), and USB (`19,20`).
  - **Compile-verified:** Built cleanly with `$env:PLATFORMIO_BUILD_FLAGS = "-DTFT_USE_HW_HSPI=1"; pio run -d firmware -e esp32s3_cam` → **exit 0** (see Section 6).
  - **Expected speedup:** Software SPI bit-bang full `128×98` blit takes ~80–140 ms (~6–10 FPS); Hardware HSPI @ 16 MHz takes ~13–18 ms (>30 FPS theoretical SPI throughput).
  - **Activation after 1 physical bench check:** Flip `#define TFT_USE_HW_HSPI 1` (or add `-DTFT_USE_HW_HSPI=1` to `firmware/platformio.ini`) after verifying OV2640 + ST7735 coexistence on physical hardware.

---

## 5. HTTP `/display?text=` URL Decoding Fix (E12)

- Added `urlDecodeToBuf()` decoding `%XX` (preserving full multi-byte UTF-8 Vietnamese sequences such as `Xin%20ch%C3%A0o%20Vi%E1%BB%87t%20Nam` → `Xin chào Việt Nam`) and `+` → space.
- Expanded query buffer to `384` bytes (`encoded_val[320]`, `text_buf[128]`) so percent-encoded Vietnamese strings are not prematurely truncated.
- Routes decoded text through `queuePendingDisplayText()` to Core 1 (no direct `g_tft.*` call from HTTP server task).

---

## 6. Verbatim Build Outputs (`pio run`)

### 6.1 Default Build (`TFT_USE_HW_HSPI=0`, Safe Software SPI Default — Active Artifacts)
Command: `pio run -d firmware -e esp32s3_cam`
```text
Processing esp32s3_cam (platform: espressif32; board: lolin_s3; framework: arduino)
PLATFORM: Espressif 32 (8.0.0) > WEMOS LOLIN S3
HARDWARE: ESP32S3 240MHz, 320KB RAM, 16MB Flash
Dependency Graph
|-- Adafruit GFX Library @ 1.13.0
|-- Adafruit ST7735 and ST7789 Library @ 1.12.0
|-- WebSockets @ 2.7.3
|-- Preferences @ 3.3.12
|-- SPI @ 3.3.12
|-- WiFi @ 3.3.12
Retrieving maximum program size .pio\build\esp32s3_cam\firmware.elf
Checking size .pio\build\esp32s3_cam\firmware.elf
Advanced Memory Usage is available via "PlatformIO Home > Project Inspect"
RAM:   [==        ]  20.8% (used 68212 bytes from 327680 bytes)
Flash: [==        ]  16.9% (used 1107687 bytes from 6553600 bytes)
Building .pio\build\esp32s3_cam\firmware.bin
esptool v5.4.0
Creating ESP32-S3 image...
Merged 3 ELF sections.
Successfully created ESP32-S3 image.
======================== [SUCCESS] Took 184.83 seconds ========================
DEFAULT_EXIT=0
```

### 6.2 Optional Hardware HSPI Compile Verification (`-DTFT_USE_HW_HSPI=1`)
Command: `$env:PLATFORMIO_BUILD_FLAGS = "-DTFT_USE_HW_HSPI=1"; pio run -d firmware -e esp32s3_cam`
```text
RAM:   [==        ]  20.8% (used 68244 bytes from 327680 bytes)
Flash: [==        ]  16.9% (used 1107371 bytes from 6553600 bytes)
Building .pio\build\esp32s3_cam\firmware.bin
esptool v5.4.0
Creating ESP32-S3 image...
Merged 3 ELF sections.
Successfully created ESP32-S3 image.
======================== [SUCCESS] Took 221.72 seconds ========================
HSPI_EXIT=0
```

---

## 7. Physical Hardware Flash Status & 5-Step Bench Checklist

- **COM Port Probe:** `[System.IO.Ports.SerialPort]::GetPortNames()` returned empty (`COM_PORTS=`).
- **Flash Status:** **BLOCKED — no ESP32 on COM8** (or any COM port).

### 5-Step Flash & 4-Device Verification Checklist (When ESP32-S3 Is Plugged In)
1. **Flash default safe build:**
   ```powershell
   pio run -d firmware -e esp32s3_cam -t upload --upload-port COM8
   ```
   Confirm serial boot log @ 921600 baud prints `FW 2026-12-14-VSL-V4-TFTBOT`, `[BOT] PSRAM double-buffer allocated: 2 x 25088 bytes`, and `stack=8192, Zero-Race`.
2. **Verify all 4 baseline devices (no regression):**
   - **TFT ST7735:** Startup screen renders cleanly; send `DISP:Xin chào Việt Nam` over Serial and `GET http://192.168.4.1/display?text=Xin%20ch%C3%A0o%20b%E1%BA%A1n` → verify accented Vietnamese with zero `%20` and zero white-screen glitch.
   - **Camera OV2640:** Send `SNAP` (Serial) + WS `'f'` + HTTP `/stream` simultaneously → verify upright VGA JPEGs with zero `FB-OVF` and zero Guru Meditation crash.
   - **Speaker MAX98357A:** Send WS `play` and Serial `BEEP` while streaming WS `'f'` → verify clean 2-tone chime with no WS stream stall.
   - **Mic INMP441:** Verify `>>>MIC_RMS:<rms>:<peak>` telemetry & `/status` JSON (`bot_mode:0`, `fw_version`).
3. **Verify Bot Mode toggle & subtitle isolation:**
   - Send WS `botmode:on` → confirm `status:botmode_on`, pure black `Y=0..97`, divider at `Y=98`, cyan `SignCam Robot` in `Y=99..127`.
   - Send WS `disp:Xin chào` → confirm subtitle updates ONLY `Y=99..127` without clearing `Y=0..97`.
4. **Verify Binary Strip Streaming + ACK flow:**
   - Send 2 strips (`y0=0,h=49,flags=0` and `y0=49,h=49,flags=1`) of RGB565 LE test pattern (`magic='SC'`) → verify crisp 128×98 image in `Y=0..97` and receipt of `bot:ack:<frameId>`.
   - Send WS `botmode:off` → confirm `status:botmode_off` and clean restoration of Size 3 Vietnamese text screen.
5. **Optional HSPI speedup test (D4):**
   - Flash with `$env:PLATFORMIO_BUILD_FLAGS = "-DTFT_USE_HW_HSPI=1"; pio run -d firmware -e esp32s3_cam -t upload --upload-port COM8`; confirm TFT renders smoothly alongside OV2640 `/stream` without white-screen or camera DMA corruption before promoting `TFT_USE_HW_HSPI` to `1`.
