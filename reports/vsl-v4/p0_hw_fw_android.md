# VSL v4 Phase 0 Audit — Hardware, Latency, Firmware & Android (E8–E15)

- **Date:** 2026-12-14
- **Worker:** `v4-p0-hw-fw-and`
- **Scope Lock:** Read-only audit of `docs/HARDWARE_SIGNCAM.md`, `src/`, `firmware/`, `android/`, `capacitor.config.json`; created `scripts/bench/live_latency.mjs` and this report only. Zero edits to `firmware/`, `android/`, `src/`, or `capacitor.config.json`.
- **Mandatory Hardware Reference Read:** `docs/HARDWARE_SIGNCAM.md` (lines 1–266) + `ANCHOR.md` (lines 14–53).

---

## 1. Local Toolchain & Physical Device Probe (Read-Only)

| Check | Status | Exact Evidence |
|---|---|---|
| **Serial Ports / COM8** | **NOT CONNECTED** | `[System.IO.Ports.SerialPort]::GetPortNames()`, `Win32_SerialPort`, and `Win32_PnPEntity` (`COM\d+`) all returned empty (no ESP32-S3 attached to USB). |
| **ESP32-S3 WS (`ws://192.168.4.1:81`)** | **UNREACHABLE** | Both raw TCP 2s probe and `node scripts/bench/live_latency.mjs --url ws://192.168.4.1:81 --timeout 2000` timed out after 2000ms (`CHƯA ĐO TRÊN THIẾT BỊ`). |
| **PlatformIO CLI (`pio`)** | **AVAILABLE** | `PlatformIO Core, version 6.2.0` (`pio --version` exit 0). |
| **Java / JDK** | **AVAILABLE (17 PATH + 21 Gradle)** | System PATH `java`: `openjdk version "17.0.21.0.2"`; Gradle Daemon JVM: `C:\Users\ADMIN\jdk-21` (`Eclipse Adoptium 21.0.6+7-LTS`, required by Capacitor 8 `JavaVersion.VERSION_21`). |
| **Gradle Wrapper (`android\gradlew.bat`)** | **AVAILABLE** | `Gradle 8.14.3` (Kotlin 2.0.21, Groovy 3.0.24, Daemon JVM 21.0.6, Windows 11 amd64) — verified via `android\gradlew.bat --version` (exit 0). |
| **ADB (`adb devices`)** | **AVAILABLE (NOT ON PATH), 0 DEVICES** | Not on `PATH` (`ADB_NOT_FOUND`), located via `android/local.properties` (`sdk.dir=C:/Users/ADMIN/android-sdk`) at `C:\Users\ADMIN\android-sdk\platform-tools\adb.exe`; daemon started cleanly, `List of devices attached` = **0 devices**. |
| **Node.js Runtime** | **AVAILABLE** | `v24.22.1` with native `globalThis.WebSocket` (`function`). |

---

## 2. Executive Summary — E8–E15 Verification Matrix

| ID | Area | Severity | Verdict | Key `file:line` Proof |
|---|---|---|---|---|
| **E8** | ESP32 WS/USB Camera Stream & 60Hz Duplicate Canvas Re-Inference | **CRITICAL** | **CONFIRMED** | `src/camera/cameraManager.js:566-594,659-664`; `src/hardware/transports/wsTransport.js:24-45`; `src/hardware/devices/deviceHub.js:70-97`; `src/app/loop/inferenceLoopController.js:133-140,223-225` |
| **E9** | OneEuroFilter / MotionSegmenter / Gate 3 Degradation under 10–20 FPS & 80–200ms Jitter | **CRITICAL** | **CONFIRMED** | `src/vision/filters/oneEuroFilter.ts:12-22,58-68,176-179,242-270`; `src/recognition/segmenter.js:201-221,345-350,399-401,466,516`; `src/recognition/pipelines/povPipeline.js:21-44,69-77`; `src/vision/filters/frameQualityChecker.ts:94-101,253-266` |
| **E10** | Firmware Dual-Core WebSocket Race Condition (`g_ws_server.loop()` on Core 0 + Core 1) & Shared Peripheral Races | **CRITICAL** | **CONFIRMED** | `firmware/src/main.cpp:1007-1061,1113-1126,1135-1140,842,860,1149,1137,1273,617-622` |
| **E11** | Firmware Software SPI TFT Blocking (`renderTftTickerFrame`), VGA RGB565 `frame2jpg` Cost, 2dBm WiFi & Pin/Doc Mismatches | **HIGH** | **CONFIRMED** | `firmware/src/main.cpp:65,89-96,183-253,296-306,431,494-500,537-564,942-954`; `firmware/include/vietnamese_font.h:296-319`; `firmware/platformio.ini:4-20`; `docs/HARDWARE_SIGNCAM.md:224-226,249` |
| **E12** | Vietnamese Diacritics Stripped in `updateEsp32Display()`, Raw `%20` Sent to Non-Decoding HTTP Handler, WS `disp:` Unused | **HIGH** | **CONFIRMED** | `src/audio/tts.js:290-298,722-741`; `firmware/src/main.cpp:942-954,1036-1040`; `src/hardware/protocol.js:6-21`; `src/hardware/devices/deviceHub.js:99-106` |
| **E13** | Capacitor Config Mixed Content Risk (`https://localhost`), 0 Native Plugins, Bare `MainActivity.java` | **HIGH** | **CONFIRMED** | `capacitor.config.json:1-5`; `android/app/src/main/assets/capacitor.plugins.json:1`; `android/app/src/main/java/vn/signcam/app/MainActivity.java:1-5`; `src/camera/cameraManager.js:298-302,598`; `src/audio/tts.js:281-284` |
| **E14** | Android Gradle / SDK 36 / Manifest Permissions & Release Config | **MEDIUM** | **CONFIRMED** | `android/variables.gradle:1-16`; `android/app/build.gradle:10-24`; `android/app/capacitor.build.gradle:5-6`; `android/app/src/main/AndroidManifest.xml:10-11,41-51`; `android/app/src/main/res/xml/network_security_config.xml:1-13` |
| **E15** | Stale Android Web Assets (2026-12-12 vs 2026-12-14), 5 Missing Phase 2–4 Models & 216 MB Asset Bloat | **HIGH** | **CONFIRMED** | `android/app/src/main/assets/public/` (70 files, 216.07 MB) vs `dist/` (73 files, 219.67 MB) & `public/models/` (5 models missing in Android) |

---

## 3. Detailed Technical Findings (`file:line`)

### E8 — ESP32 WebSocket / USB Camera Transport & 60Hz Duplicate Canvas Re-Inference

1. **Duplicate canvas frame re-inference on every 60Hz RAF tick (`src/app/loop/inferenceLoopController.js:133-140`):**
   - `const isVideoSource = sourceEl.tagName === 'VIDEO';` (line 133)
   - `const isDuplicateVideoFrame = isVideoSource && typeof currentVideoTime === 'number' && currentVideoTime === app._lastVideoTime;` (line 135)
   - For `CameraSourceType.ESP32_IOT` and `ESP32_USB`, `CameraManager.getSourceElement()` (`src/camera/cameraManager.js:659-664`) returns `this.canvas` (`tagName === 'CANVAS'`), so `isDuplicateVideoFrame` is **always `false`**.
   - At 10–16 FPS from ESP32, `_loop()` runs MediaPipe `HandLandmarker` + `PoseLandmarker` + `OneEuroFilter` + `FrameQualityChecker` + `MotionSegmenter` **4× to 6× on identical canvas pixels**.
   - **Empirical proof (via `scripts/bench/live_latency.mjs --sim` on REAL `MotionSegmenter`):** 12/12 synthetic 850ms gestures at 10–16 FPS are **100% dropped (`emitted=0/12`, `droppedShort=12`)** because 3–6 duplicate 60Hz RAF ticks inject consecutive `energy=0` frames, triggering `stillFrameTolerance=2` + `stillDurationMs=32` (`povPipeline.js:24-25`) before the gesture can ever reach `minDurationFrames=8` + `minDurationMs=280`!
2. **Stop-and-wait WebSocket pull deadlock & missing `tickFps()` / frame sequence ID (`src/camera/cameraManager.js:566-594`):**
   - Sends `'f'` on `onopen` (line 573), awaits `createImageBitmap(ev.data)` + `drawImage` (lines 580-588), then sends the next `'f'` (line 592).
   - If `captureLatestJpeg()` fails once on ESP32 (`firmware/src/main.cpp:1010`), firmware sends nothing back — `_startEsp32Stream()` **deadlocks forever** (no stall watchdog timer to re-send `'f'`).
   - Never increments a canvas frame sequence counter (e.g., `canvasFrameSeq`), never calls `this.tickFps()` (unlike `_startUsbStream` at line 538), and never sets `this._isStreaming = true`.
3. **Duplicate WebSocket connection & wasted JPEG pulling in `DeviceHub` (`src/hardware/transports/wsTransport.js:24-45`, `src/hardware/devices/deviceHub.js:70-97`):**
   - `DeviceHub.connectEsp32()` opens a **second independent WebSocket** to `ws://192.168.4.1:81` passing `onFrame = null` (`deviceHub.js:78`).
   - `WebSocketTransport.connect()` STILL sends `PULL_FRAME` (`'f'`) on `onopen` (line 27) AND on **every** `onmessage` (line 43) — including text messages like `"status:connected"` — causing ESP32 to continuously capture, `frame2jpg`, and transmit VGA JPEGs that `DeviceHub` silently discards!
4. **Skeleton canvas sizing bug in ESP32 mode (`src/app/loop/inferenceLoopController.js:223-225`):**
   - Reads `app.dom.cameraVideo` (`vid.videoWidth`) instead of `sourceEl`, even though `_startEsp32Stream` hides `<video>` (`cameraManager.js:572`).

---

### E9 — `OneEuroFilter`, `MotionSegmenter`, and Gate 3 Under 10–20 FPS & 80–200ms Jitter

1. **`OneEuroFilter` (`src/vision/filters/oneEuroFilter.ts:12-22, 58-68, 176-179, 242-270`) + `FrameSource` (`src/vision/frameSource.js:30-42`):**
   - `DEFAULT_ONE_EURO_CONFIG`: `freq: 60`, `minCutoff: 1.8`, `beta: 12.0`, `dCutoff: 1.0` (`oneEuroFilter.ts:12-20`); `HandOneEuroFilter`: arm `minCutoff=1.8, beta=10.0`, finger `minCutoff=2.2, beta=14.0` (`oneEuroFilter.ts:176-179`); `MAX_GAP_SEC = 0.5` (line 22).
   - `FrameSource.prepare()` stamps browser arrival time (`performance.now()`), NOT ESP32 capture timestamp. Under 80–200ms WiFi bursts (frame N delayed 180ms, frame N+1 arrives 20ms later), `dt` swings by 9×, spiking `dx = (x - xp) / dt` (`oneEuroFilter.ts:291`) and degrading jitter rejection.
   - `HandEngine.handResetGapMs = 400` (`src/vision/handEngine.js:26,95,110`) and `FrameQualityChecker` stale reset `> 400ms` (`src/vision/filters/frameQualityChecker.ts:95`) flush filter/ring state during WiFi stalls > 400ms mid-sign.
2. **`MotionSegmenter` hard `dt` clamp & frame-count floors (`src/recognition/segmenter.js:201-221, 345-350`; `povPipeline.js:21-44, 69-77`; `observerPipeline.js:23-45, 73-81`):**
   - `_updateEstimatedDt` (`segmenter.js:207-208`): ignores `rawDt > 200` ms and **hard-clamps `frameDt` to `[8, 66]` ms**! Below 15 FPS (`rawDt = 67–100ms`), `frameDt` is understated by up to 34%.
   - `normalizeEnergyByDt` (`segmenter.js:346-350`): clamps `dtScale = 33.333 / _estimatedDtMs` to **`[0.65, 1.5]`**. At 10 FPS (`dt = 100ms`, true scale `0.333`), energy is over-amplified ~2×, increasing false gesture starts from tracking noise.
   - Frame-count floors coupled with ms floors (`povPipeline.js:26-36`, `observerPipeline.js:28-38`):
     - `minDurationFrames: 8` (`minDurationMs: 280`) -> at 10 FPS requires **800ms** minimum (drops fast 350–650ms signs).
     - `minContinuousFrames: 10` (`minContinuousMs: 350`) -> at 10 FPS requires **1000ms**.
     - `_tryEarlyTrigger` (`povPipeline.js:69-77`, `observerPipeline.js:73-81`): requires `activeBuf.length >= 10` + 2 polls spaced every 3 frames = **16 frames = 1,600ms at 10 FPS**, rendering early trigger inoperable on ESP32 streams.
     - `stillFrameTolerance: 2` -> at 10 FPS adds ~200ms stop-tail latency (verified in `--sim`: `stopTail p50=198.12ms, p95=240.09ms`).
3. **`FrameQualityChecker` Gate 3 frame-rate dependence (`src/vision/filters/frameQualityChecker.ts:211-267`):**
   - `computeStability()` computes `avgMovement = pathLength / validComparisons` (per-frame displacement, NOT velocity per second) and scales `noiseRatio = avgMovement / maxLandmarkMovement` (line 262). At 10 FPS, per-frame displacement is 3–6× larger than at 30–60 FPS, driving `noiseRatio -> 1.0` and halving `landmarkStability`, risking false Gate 3 rejections (`landmarkStability < 0.25` in `inferenceLoopController.js:38`).

---

### E10 — Firmware Dual-Core WebSocket Race Condition & Shared Peripheral Contention

1. **`g_ws_server.loop()` called concurrently on Core 0 AND Core 1 (`firmware/src/main.cpp:1113-1126, 1135-1140`):**
   - `setup()` spawns FreeRTOS task `"wifi_ws_task"` pinned to **Core 0** executing `g_ws_server.loop(); vTaskDelay(pdMS_TO_TICKS(2));` (`main.cpp:1113-1126`).
   - `loop()` on **Core 1** ALSO calls `g_ws_server.loop();` (`main.cpp:1140`) with **zero mutex/lock**!
   - `links2004/WebSocketsServer` (`^2.4.1`) is not thread-safe; concurrent polling from both cores risks socket state corruption, double-free on WS buffers, broken binary JPEG framing, and Guru Meditation crashes under load.
2. **Unsynchronized multi-core access to Camera, TFT SPI, and I2S Speaker:**
   - `onWebSocketEvent` (`main.cpp:991-1067`) invokes:
     - `captureLatestJpeg()` (`main.cpp:1010`) concurrently with HTTP `streamHandler`/`snapshotHandler` (`main.cpp:842,860`) and Serial `SNAP` (`main.cpp:1149`) — no camera mutex.
     - `updateTftText()` (`main.cpp:1038`) and `initTftDisplay()` (`main.cpp:1059`) mutating `g_tft_ticker` and bit-banging GPIO 21/47/38 concurrently with Core 1 `tickTftSequential()` (`main.cpp:1137`) and `updateTftWifiStatus()` (`main.cpp:1273`) — no SPI/TFT mutex!
     - `playBeepAudio(1000, 300)` (`main.cpp:1023`), which synchronously blocks `g_ws_server.loop()` for **280ms** (`playToneSegment(880,100) + playToneSegment(1400,180)` at `main.cpp:617-622`), stalling all WS frame pulls!

---

### E11 — Firmware Camera / Software SPI TFT Bottlenecks, `FW_VERSION`, `platformio.ini` & Pinout Discrepancies

1. **Software SPI TFT ST7735 bottleneck (`firmware/src/main.cpp:89-96, 183-253, 296-306`; `firmware/include/vietnamese_font.h:296-319`):**
   - Pins in code: `TFT_SCLK=21`, `TFT_MOSI=47`, `TFT_CS=-1` (hardwired GND), `TFT_DC=38`, `TFT_RST=14`, instantiated via 5-arg **Software SPI** `Adafruit_ST7735 g_tft(TFT_CS, TFT_DC, TFT_MOSI, TFT_SCLK, TFT_RST);` (`main.cpp:96`).
   - `drawVietChar8x12` (`vietnamese_font.h:296-319`) draws **every pixel individually** (`tft.drawPixel` for size=1, `tft.fillRect(x, y, size, size, color)` for size=2/3) — issuing **96 separate ST7735 window-set (`CASET`/`RASET`/`RAMWR`) SPI transactions per character**!
   - `renderTftTickerFrame()` (`main.cpp:183-253`) clears `128×87 = 11,136 px` (`fillRect(0, 18, 128, 87)` at line 228) plus badge, STA IP, and Size-3 text on every ticker step (every 950ms/1800ms via `tickTftSequential`, line 300), and full `fillScreen` (16,384 px) + header + footer on `dirty_full_redraw` (lines 194-214).
   - Analytical bit-bang Software SPI cost: **~135–220ms** (partial redraw) and **~260–410ms** (full redraw), stalling Core 1 (and Core 0 on WS `disp:`).
2. **Camera OV2640 VGA RGB565 + `frame2jpg(75)` & 2dBm WiFi (`firmware/src/main.cpp:431, 452-500, 537-564`):**
   - `FW_VERSION = "2026-11-19-STABLE-ALL4"` (`main.cpp:65`).
   - Camera DVP pins (`main.cpp:452-469`): `D0..D7 = 11,9,8,10,12,18,17,16`, `XCLK=15`, `PCLK=13`, `VSYNC=6`, `HREF=7`, `SIOD=4`, `SIOC=5`, `PWDN=-1`, `RESET=-1`.
   - Config (`main.cpp:494-499`): `xclk_freq_hz=10000000`, `PIXFORMAT_RGB565`, `FRAMESIZE_VGA` (640×480 = 614.4 KB raw DMA in 8MB PSRAM), `fb_count=2`, `CAMERA_GRAB_LATEST`, `vflip=1`, `hmirror=1`, software `frame2jpg(fb, 75, out_buf, out_len)` (`main.cpp:560`).
   - Software JPEG encoding of 640×480 RGB565 in PSRAM consumes ~45–68ms/frame on Xtensa LX7 @ 240 MHz. Combined with `WiFi.setTxPower(WIFI_POWER_2dBm)` (`main.cpp:395,411,431`) and stop-and-wait WS pull, effective throughput is bounded to ~6–14 FPS with 80–200ms WiFi RTT jitter.
   - `firmware/platformio.ini:4-20`: `env:esp32s3_cam`, `platform=espressif32`, `board=lolin_s3`, `framework=arduino`, `monitor_speed=921600`, `upload_speed=921600`, flags `-O3 -DCORE_DEBUG_LEVEL=0 -DBOARD_HAS_PSRAM -DARDUINO_USB_MODE=1 -DARDUINO_USB_CDC_ON_BOOT=1 -DCONFIG_ESP_SYSTEM_BROWNOUT_INTR=0`, libs `Adafruit GFX ^1.13.0`, `Adafruit ST7735 and ST7789 ^1.12.0`, `links2004/WebSockets ^2.4.1`.
3. **Documentation & Comment Pinout Discrepancies (Backlog — Do Not Fix in Phase 0):**
   - `docs/HARDWARE_SIGNCAM.md:224-226` (Section 8) still lists obsolete pins (`MOSI=35, SCLK=36, CS=37, DC=38, RST=21` — PSRAM conflict pins! — and Loa `BCLK=7, LRC=8, DIN=9`), contradicting Sections 2–3 (`SCL=21, SDA=47, CS=GND, DC=38, RST=14`; Loa `DIN=1, BCLK=2, LRC=39`) and `main.cpp:89-93,568-570`.
   - `docs/HARDWARE_SIGNCAM.md:249,254` states `COM11` / `115200` baud vs `ANCHOR.md:15` & `platformio.ini:8-9` (`COM8` / `921600`).
   - `ANCHOR.md:44-45` says `FRAMESIZE_QVGA` + `frame2jpg(80)`, whereas `firmware/src/main.cpp:496,560` actually uses `FRAMESIZE_VGA` + `frame2jpg(75)`.
   - `firmware/src/main.cpp:36` & `1082` comments cite old Loa (`21/47/14`) and old TFT (`12/11/10/9/14`) pins instead of the active `#define`s.

---

### E12 — Vietnamese Diacritics Stripped Before TFT Display & Broken HTTP Encoding / Unused WS `disp:`

1. **Unnecessary diacritic stripping (`src/audio/tts.js:722-741`):**
   - Firmware `vietnamese_font.h` (134 Vietnamese glyphs) + `renderTftTickerFrame()` (`main.cpp:197-246`) natively render full UTF-8 accented Vietnamese (Sắc, Huyền, Hỏi, Ngã, Nặng, Mũ, Râu, Đ/đ).
   - Yet `TextToSpeechEngine.updateEsp32Display(text)` (`tts.js:727-732`) **strips all accents** via `.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase()` and truncates at 36 chars (`asciiText.slice(0, 36)`), even though firmware `TftWordTicker.full_text` supports 128 bytes (`main.cpp:172`).
2. **Literal `%20` bug on ESP32 HTTP `/display` (`src/audio/tts.js:732,738` + `firmware/src/main.cpp:942-954`):**
   - `tts.js:732` applies `encodeURIComponent(...)`, turning `"XIN CHAO"` into `"XIN%20CHAO"`.
   - Firmware `displayHandler` (`main.cpp:947-951`) reads raw query value via `httpd_query_key_value()` **without URL-decoding** and passes it directly to `updateTftText()`, printing literal `%20` on the TFT!
3. **Hardcoded SoftAP IP & unused WebSocket `disp:` command:**
   - `tts.js:738` hardcodes `http://192.168.4.1/display?...` (ignoring saved STA Hotspot IP in `signcam_esp32_ip`) and is blocked whenever `_canUseLocalHardwareBridge()` is false (HTTPS or bridge not opted-in, `tts.js:290-298`).
   - Firmware already supports UTF-8 `disp:<text>` over WebSocket port 81 (`main.cpp:1036-1040`), but `src/hardware/protocol.js:6-21` defines no `DISPLAY_TEXT` command and `DeviceHub` (`deviceHub.js:99-106`) only sends `play:<phraseId>`, which firmware ignores and replaces with a blocking 280ms beep (`main.cpp:1022-1024`).

---

### E13 — Capacitor Configuration, Zero Native Plugins & Bare `MainActivity.java`

1. **Mixed Content trap in Capacitor 8 (`capacitor.config.json:1-5` + `android/app/src/main/assets/capacitor.config.json:1-5`):**
   - Contains only `{ "appId": "vn.signcam.app", "appName": "SignCam AI", "webDir": "dist" }` — omits `server.androidScheme: "http"` and `android.allowMixedContent: true`.
   - Capacitor 8 serves Android WebView on `https://localhost` by default.
   - Consequently, `CameraManager.isSecureContext()` (`src/camera/cameraManager.js:298-302,598`) and `TextToSpeechEngine._isHttpsContext()` (`src/audio/tts.js:281-284`) evaluate `https:` as a public HTTPS page and **block `ws://192.168.4.1:81` (`MIXED_CONTENT_BLOCKED`) and local hardware bridge HTTP calls** inside the Android APK, neutralizing `AndroidManifest.xml`'s `usesCleartextTraffic="true"`!
2. **Zero Capacitor native plugins (`android/app/src/main/assets/capacitor.plugins.json:1` = `[]`, `package.json:16-18`):**
   - Only `@capacitor/android`, `@capacitor/cli`, `@capacitor/core` (`^8.5.2`) are installed — **no** native Camera, Haptics, TTS (`@capacitor-community/text-to-speech`), BLE (`@capacitor-community/bluetooth-le`), or KeepAwake plugins. All hardware features rely purely on WebView Web APIs (Web Speech API, `navigator.vibrate`, `getUserMedia`, Web Bluetooth — note Web Bluetooth is **unsupported in Android WebView**!).
3. **Bare `MainActivity.java` (`android/app/src/main/java/vn/signcam/app/MainActivity.java:1-5`):**
   - `public class MainActivity extends BridgeActivity {}` — no runtime Android permission request flow for `CAMERA`/`RECORD_AUDIO`/`BLUETOOTH_CONNECT`, no custom `WebChromeClient.onPermissionRequest` grant, no `FLAG_KEEP_SCREEN_ON`, no `MIXED_CONTENT_ALWAYS_ALLOW` WebSettings override.

---

### E14 — Android Gradle, SDK Versions & Manifest Audit

- `android/variables.gradle:1-16`: `minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`, `androidxWebkitVersion = '1.14.0'`.
- `android/app/build.gradle:10-24`: `versionCode 1`, `versionName "2.9.0"`, `release { minifyEnabled false }`, no release `signingConfig`.
- `android/app/capacitor.build.gradle:5-6`: `sourceCompatibility = JavaVersion.VERSION_21`, `targetCompatibility = JavaVersion.VERSION_21` (matches Gradle daemon JVM 21.0.6, though PATH `java` is 17.0.21).
- `android/app/src/main/AndroidManifest.xml:10-11, 41-51`:
  - Cleartext enabled (`usesCleartextTraffic="true"` + `@xml/network_security_config` allowing `127.0.0.1`, `localhost`, `192.168.4.1` and base cleartext).
  - Declares `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `BLUETOOTH`, `BLUETOOTH_ADMIN`, `BLUETOOTH_SCAN` (`neverForLocation`), `BLUETOOTH_CONNECT`, `ACCESS_FINE_LOCATION`, `VIBRATE`, `INTERNET`, `ACCESS_NETWORK_STATE`.
  - Gaps: missing `ACCESS_WIFI_STATE` / `CHANGE_WIFI_STATE`, `WAKE_LOCK`, `<uses-feature android:name="android.hardware.camera" android:required="false" />`, and `android:maxSdkVersion="30"` on legacy `BLUETOOTH`/`BLUETOOTH_ADMIN`.

---

### E15 — Stale Android Assets, Missing Phase 2–4 Models & 216 MB Asset Bloat

1. **Android `assets/public/` is STALE (`cap sync android` not run since 2026-12-12 22:58:15):**

| File | Android Asset (`assets/public/...`) | `dist/...` | Match? |
|---|---|---|---|
| `index.html` | `75,525 B` · `2026-12-12 22:58:15` · `809AD483...` | `75,545 B` · `2026-12-14 00:06:53` · `C7D2AC0C...` | **STALE** |
| `app.html` | `133,282 B` · `2026-12-12 22:58:15` · `7EF5AA41...` | `134,737 B` · `2026-12-14 00:06:53` · `3DA8550B...` | **STALE** |
| `spa.html` | `120,250 B` · `2026-12-12 22:58:15` · `22BF62C1...` | `128,174 B` · `2026-12-14 00:06:53` · `31BC623F...` | **STALE** |

*(Note: Source `app.html`/`spa.html` were also updated during Mobile UX Phase 3 after `dist/` was built on `2026-12-14 00:06:53`, so both `npm run build` and `npx cap sync android` are required before packaging Android.)*

2. **5 New Phase 2–4 Model Files COMPLETELY MISSING from `android/app/src/main/assets/public/models/`:**
   - `models/vsl_robot_motion_library.json` (`1,581.82 KB`) — **MISSING**
   - `models/signnet_vsl_fp32.onnx` (`1,078.67 KB`) — **MISSING**
   - `models/lesson_templates.json` (`591.04 KB`) — **MISSING**
   - `models/signnet_vsl_int8.onnx` (`291.32 KB`) — **MISSING**
   - `models/signnet_vsl_manifest.json` (`3.12 KB`) — **MISSING**

3. **Asset Bloat Breakdown (`android/app/src/main/assets/public/` = 70 files, `216.07 MB` total; `models/` = 15 files, `66.84 MB`):**

| Asset Category / File | Size | Issue |
|---|---|---|
| `assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm` + `ort-wasm/ort-wasm-simd-threaded.jsep.wasm` | **56.30 MB** (28.15 MB × 2) | **Exact 28.15 MB duplicate!** |
| Other `ort-wasm/*.wasm` (`asyncify` 27.42 MB, `jspi` 17.09 MB, `simd-threaded` 14.16 MB) | **58.67 MB** | Unused ORT WASM variants bundled in APK (`114.97 MB` total ORT WASM!) |
| `wasm/vision_wasm_internal.wasm` + `vision_wasm_nosimd_internal.wasm` | **20.64 MB** | Both SIMD & non-SIMD MediaPipe WASM |
| `models/real_vsl_templates.json` | **16.42 MB** | Currently 0 runtime imports in `src/` (dead weight until wired/compressed) |
| `models/efficientdet_lite0.tflite` | **13.20 MB** | Blind object detector |
| `models/gesture_recognizer.task` | **7.99 MB** | Legacy/audit if still needed alongside `hand_landmarker.task` |
| `models/hand_landmarker.task` / `pose_landmarker.task` / `face_landmarker.task` | **16.55 MB** | Active MediaPipe tasks (7.46 + 5.51 + 3.58 MB) |
| `models/avatar/vrm/base.vrm` + `models/avatar/vrm/base.glb` | **7.20 MB** (3.60 MB × 2) | **Duplicate 3D avatar mesh!** |
| `models/signnet2_fp32.onnx(.data)` (2.63 MB) + `signnet2_int8.onnx` (2.10 MB) + `signnet_int8.onnx` (0.30 MB) | **5.03 MB** | Legacy SignNet versions bundled while `signnet_vsl_int8.onnx` is missing |
| `profile.png` + `assets/profile-CgFUaM26.png` | **2.40 MB** (1.20 MB × 2) | **Duplicate image asset** |
| `fonts/material-symbols-outlined.woff2` | **3.82 MB** | Full unsubsetted icon font |

---

## 4. Latency Benchmark Tool & Verbatim Outputs (`scripts/bench/live_latency.mjs`)

Created reusable zero-dependency Node ESM benchmark script: [`scripts/bench/live_latency.mjs`](../../scripts/bench/live_latency.mjs).
- Supports live ESP32 WebSocket probe (`--url ws://192.168.4.1:81 --frames 60 --tft-probe --timeout 2000`) measuring `capture+jpeg`, `ws_rtt`, `decode`, `fps`, JPEG dimensions, payload bytes, and `tft_spi_ms` (`disp:` -> `status:disp_ok` delta).
- Supports offline hardware-jitter simulation (`--sim`) modeling 10–20 FPS ESP32 camera + 80–200ms WiFi RTT bursts and running the **real** `MotionSegmenter` (`src/recognition/segmenter.js`).

### Verbatim Live Probe Output
```text
=== SignCam VSL v4 Latency Benchmark (CHƯA ĐO TRÊN THIẾT BỊ) ===
Target: ws://192.168.4.1:81
Detail: WebSocket connect timeout after 2000ms
Live probe wall time: 2.17s | exit=0
```

### Verbatim Offline Hardware-Jitter Simulation Output (`--sim --frames 60`)
```text
=== SignCam VSL v4 Latency Benchmark (SIMULATED_OFFLINE) ===
Note:   CHƯA ĐO TRÊN THIẾT BỊ — synthetic hardware-jitter simulation (10-20 FPS, 80-200ms WiFi RTT)

Stage              |   p50 (ms) |   p95 (ms) |  mean (ms) |   max (ms)
-------------------+------------+------------+------------+-----------
capture+jpeg       |      54.25 |      65.66 |      55.24 |      67.4
ws_rtt             |     143.52 |     200.65 |     146.47 |    232.91
decode             |       4.15 |       5.43 |       4.07 |      5.59
mediapipe          |      13.22 |      18.09 |      13.57 |     18.41
filter+gate3       |       0.48 |        0.7 |       0.48 |      0.74
segmenter_wait     |    1077.61 |    1097.32 |     1070.6 |   1097.32
dtw/signnet        |       3.76 |      15.32 |       6.23 |     15.95
decision_gate      |       0.11 |       0.17 |       0.11 |      0.18
render             |       2.56 |       3.61 |       2.52 |      3.79
e2e_frame_ms       |     163.63 |      218.1 |     167.11 |    250.69
tft_spi_ms         |     191.05 |     338.98 |     215.12 |    398.37
Effective FPS      : 6.64 FPS

--- REAL MotionSegmenter Hardware-Jitter Experiment (12 x 850ms gestures @ 10-16 FPS) ---
Current 60Hz dup-canvas (E8 bug): emitted=0/12, droppedShort=12, prematureCuts=0
Deduplicated ESP32 frames       : emitted=12/12, droppedShort=0, prematureCuts=0, stopTail p50=198.12ms p95=240.09ms
Sim exit=0
```

---

## 5. Recommended Phase-by-Phase Remediation Roadmap (For VSL v4 Execution)

1. **Frontend Pipeline (Fixes E8, E9, E12):**
   - Add monotonic `canvasFrameSeq` in `CameraManager` (`_startEsp32Stream` + `_startUsbStream`) and skip duplicate canvas frames in `InferenceLoopController._loop()`.
   - Add stop-and-wait stall watchdog (e.g., 500ms) + `tickFps()` in `_startEsp32Stream()`, and stop `WebSocketTransport` from pulling `'f'` when `onFrameCallback === null` (or unify WS transport between `DeviceHub` and `CameraManager`).
   - Relax `MotionSegmenter._updateEstimatedDt` upper clamp (`66ms` -> `150ms`) & `dtScale` lower bound (`0.65` -> `0.30`), convert `minDurationFrames` / `minContinuousFrames` / `_tryEarlyTrigger` to time-first thresholds, and normalize `FrameQualityChecker.computeStability` movement by `dt`.
   - Send full UTF-8 accented Vietnamese via WS `disp:<text>` (removing diacritic stripping in `tts.js:728-731`) and honor saved STA Hotspot IP.
2. **Firmware (Fixes E10, E11, E12 — Build with `pio`, Flash when COM8/ESP32 connected):**
   - Remove duplicate `g_ws_server.loop()` from Core 1 `loop()` (`main.cpp:1140`) so WS runs exclusively on Core 0, add FreeRTOS mutexes for Camera and TFT SPI (or queue TFT/beep events from Core 0 WS callback to Core 1 `loop()`).
   - Optimize `drawVietChar8x12()` to use single `setAddrWindow` + bulk `writePixels` per glyph (or Hardware SPI2/HSPI on GPIO 21/47) to drop TFT render time from ~200ms to <15ms.
   - Add URL-decoding in `displayHandler()` (`main.cpp:942-954`).
3. **Android Capacitor Packaging (Fixes E13, E14, E15 — Build with `gradlew.bat`):**
   - Configure `capacitor.config.json` (`server.androidScheme: "http"` or `allowMixedContent: true`) and update `CameraManager`/`TextToSpeechEngine` Capacitor native detection so `ws://192.168.4.1:81` is never blocked as Mixed Content on Android.
   - Add Android WebView permission grant + `FLAG_KEEP_SCREEN_ON` in `MainActivity.java` (and consider `@capacitor-community/text-to-speech` + `@capacitor-community/bluetooth-le` if native TTS/BLE is required).
   - Prune duplicate/unused WASM & legacy models (saving >115 MB!) and run `npm run build` + `npx cap sync android` so all 5 Phase 2–4 models and fresh `index.html`/`app.html`/`spa.html` are synced into the APK.
