# Adversarial Red-Team & Cross-Check — Android & Firmware (`rt-fw-and`)

- **Date:** 2026-12-14
- **Agent:** `rt-fw-and` (Read-Only Adversarial Reviewer)
- **Targets Audited:**
  - `reports/repo-audit/_draft_audit_code.md` — Android (`H-02`, `H-03`, `M-11`) & Firmware (`H-08`..`H-11`, `M-12`..`M-14`, `L-05`)
  - `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md` vs `docs/HARDWARE_SIGNCAM.md`, `ANCHOR.md`, `firmware/src/main.cpp`, `firmware/include/config.h`, `firmware/include/vietnamese_font.h`, `firmware/platformio.ini`
- **Mutation Guarantee:** Strictly read-only across `android/`, `firmware/`, `src/`, and `docs/`. Only this report was written.

---

## Executive Summary

| Category | Count | IDs |
|---|---:|---|
| **CONFIRMED** | **9** | `H-03`, `H-09`, `H-10`, `H-11`, `M-11`, `M-12`, `M-13`, `M-14`, `L-05` |
| **PARTIAL / DISPUTED** | **2** | `H-02` (fix breaks SoftAP & STA LAN + missed `capacitor.config.json`), `H-08` (OOB read is false positive on `links2004/WebSockets` v2.4.x; downgrade `HIGH` -> `LOW/MED`) |
| **FALSE_POSITIVE (standalone)** | **0** | *(both disputed findings retain a real secondary issue)* |
| **NEW Findings Uncovered** | **6** | `NEW-FW-01` (H), `NEW-FW-02` (H), `NEW-FW-03` (H), `NEW-FW-04` (M), `NEW-FW-05` (L), `NEW-AND-01` (M) |
| **`FIRMWARE_SPLIT_PLAN.md` Discrepancies** | **6** | Port `COM11` vs `COM8`, line/symbol overlaps, compile-breaking header API mismatches, `vietnamese_font.h` 3 KB flash dupe, Core-0 `updateTftVolume` / `connectWifiSta` TFT coupling, uninitialized `camera_config_t` pre-split blocker |

---

## 1. Line-by-Line Verification of Draft Audit Findings (11 Findings)

### Android Findings

| ID | Verdict | Verified File:Line Evidence | Red-Team Critique & Required Fix Corrections |
|---|---|---|---|
| **H-02** | **PARTIAL** *(Finding real; proposed fix BREAKS ESP32 SoftAP & STA LAN + misses 2 root config files)* | `android/app/src/main/AndroidManifest.xml:10` (`usesCleartextTraffic="true"`), `android/app/src/main/res/xml/network_security_config.xml:3` (`<base-config cleartextTrafficPermitted="true">`), `android/app/src/main/java/vn/signcam/app/MainActivity.java:128` (`MIXED_CONTENT_ALWAYS_ALLOW`). **MISSED BY DRAFT:** `capacitor.config.json:6` & `android/app/src/main/assets/capacitor.config.json:6` (`"android": {"allowMixedContent": true}` -> read by `Bridge.java:594-596`), AND `MainActivity.java:526-529` (`AndroidPlatformBridge.isAndroidMixedContentAllowed()` returning `true`). | **1.** Removing `MainActivity.java:128` without changing `capacitor.config.json:6` + `cap sync` is a **no-op** because Capacitor's `Bridge.initWebView()` already sets `MIXED_CONTENT_ALWAYS_ALLOW`.<br>**2.** Draft's fix (`cleartextTrafficPermitted="false"` + `MIXED_CONTENT_COMPATIBILITY_MODE` / `shouldInterceptRequest`) **BREAKS BOTH SoftAP `ws://192.168.4.1:81` AND STA Hotspot `192.168.x.x`** (full stress-test & safe solution in **Section 2**).<br>**3.** On `minSdkVersion = 24` (`android/variables.gradle:2`), `network_security_config.xml` completely overrides `android:usesCleartextTraffic`. |
| **H-03** | **CONFIRMED** *(Fix gap found at L298 & L318!)* | `MainActivity.java:284-304` (`enqueueWebViewPermissionRequest` never calls `request.getOrigin()`), `MainActivity.java:403-422` (`filterGrantedResources` L417-419 `else { granted.add(res); }`), `MainActivity.java:454-456` (`SignCamWebChromeClient.onPermissionRequest`). | **Critical Fix Gap:** Even after removing the `else` branch in `filterGrantedResources()`, **lines 298 & 318** pass raw `resources` / `head.request.getResources()` directly to `safeGrant()` WITHOUT calling `filterGrantedResources()`! An unknown resource (e.g., `RESOURCE_MIDI_SYSEX`, `RESOURCE_PROTECTED_MEDIA_ID`) produces an empty `requiredPermissions` set -> `missingPermissions.isEmpty() == true` -> granted directly at L298.<br>**Correction:** (a) Allow ONLY `bridge.getLocalUrl()` (`https://localhost`) — do NOT add `https://suachuadanhda-bnh.web.app` since APK loads local `dist`; (b) run `filterGrantedResources()` on **all 3 grant paths** (L298, L318, L364) and `safeDeny()` if filtered array is empty. |
| **M-11** | **CONFIRMED** *(ProGuard trap on `minifyEnabled true`!)* | `MainActivity.java:331-341, 360-372` (`pendingPermissionQueue` desync when head in-flight request is canceled), `AndroidManifest.xml:5` (`allowBackup="true"`), `android/app/build.gradle:21` (`minifyEnabled false`). | **Critical Fix Trap:** `android/app/proguard-rules.pro:11-13` has `-keepclassmembers` for `@JavascriptInterface` **commented out**! Enabling `minifyEnabled true` without adding `-keepattributes *Annotation*` and `-keepclassmembers class vn.signcam.app.MainActivity$* { @android.webkit.JavascriptInterface <methods>; }` will **strip/obfuscate `SignCamAndroidTTS` and `SignCamAndroidBridge`**, silently breaking Native Vietnamese TTS and ESP32 Android bridge in release APKs. Also set `android:dataExtractionRules` alongside `android:allowBackup="false"` for API 31–36 (`targetSdk=36`). |

### Firmware Findings (`firmware/src/main.cpp` = 1,904 lines, `FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"`)

| ID | Verdict | Verified File:Line Evidence | Red-Team Critique & Required Fix Corrections |
|---|---|---|---|
| **H-08** | **PARTIAL** *(Claimed OOB heap read is **FALSE_POSITIVE** on pinned `links2004/WebSockets` v2.4.x; downgrade `HIGH` -> `LOW/MED`)* | `firmware/src/main.cpp:1491`: `String msg = String((char*)payload).substring(0, length);`. **Checked actual library source:** `firmware/.pio/libdeps/esp32s3_cam/WebSockets/src/WebSockets.cpp:455` (`payload = (uint8_t *)malloc(header->payloadLen + 1);`) and `L472` (`payload[header->payloadLen] = 0x00;`). | The library **always** allocates `payloadLen + 1` and NUL-terminates `payload[payloadLen] = 0x00` for `length > 0`, and passes `payload = NULL, length = 0` for empty frames (`WebSockets.cpp:464`, safe in ESP32 Arduino `String::String(NULL)`). Thus the claimed `strlen` OOB heap read does **not** occur on the pinned library.<br>**Real remaining issue (LOW/MED):** `WEBSOCKETS_MAX_DATA_SIZE` is `15 * 1024` (`WebSockets.h:66`). A 15 KB text frame causes 3x allocation (15 KB library buffer + 15 KB `String` + 15 KB `.substring()`) = **45 KB peak Core 0 heap spike** for commands whose max valid size is 128 B (`disp:`). Still adopt the bounded `char msg_buf[192]` copy + `if (!payload || length == 0) break;` for heap safety and library-independence. |
| **H-09** | **CONFIRMED** | `main.cpp:1159` (`<img src="/stream">`), `L1186` (`fetch('/status')` every 200ms), `L1209-1230` (infinite `while (true)` in `streamHandler`), `L1369-1399` (single `httpd_start(&g_httpd, &config)` on port 80). | 100% real functional deadlock: `esp_http_server` runs a single `httpd_thread` select-loop per handle. Opening `http://192.168.4.1/` immediately opens `/stream`, blocking `/status`, `/beep`, `/led`, `/snapshot`, `/display`, `/rotate` until `/stream` disconnects.<br>**Fix Correction:** Dedicated stream `httpd_handle_t` **MUST use port `82`** (NEVER `81`, which is owned by `WebSocketsServer g_ws_server(81)`!) with distinct `ctrl_port = 32769`, AND must update `INDEX_HTML` (`L1159`) + `src/iot/esp32Controller.js:33` (`http://${ip}:82/stream`) so clients don't break. |
| **H-10** | **CONFIRMED** | `main.cpp:68-69` (`"SignCam-AI"` / `"12345678"`), `L802`, `L806` (prints password to Serial), `L1209-1399` & `L1469-1569` (zero auth on HTTP 80 & WS 81). | Highest practical privacy risk is **STA mode on shared Wi-Fi** (school/venue/hotspot LAN), where any LAN peer can stream the deaf user's live POV camera or overwrite the TFT without auth. Pragmatic KHKT fix: per-device MAC-derived default AP pass (e.g. `SignCam-XXXX`) displayed on hat label / NVS-configurable + optional pairing token on HTTP/WS. |
| **H-11** | **CONFIRMED** | `main.cpp:1798-1800` (`size_t total_samples = cmd.substring(6).toInt();` -> negative `long` wraps to `SIZE_MAX`), `L1027` (10s inactivity timeout loop starving Core 1), `L1072` (`i2s_channel_write(..., portMAX_DELAY)`). | Verified: `AUDIO:-1` wraps to `4,294,967,295` samples, hanging Core 1 for 10s (reachable via UART injection `H-04` if PC bridge is exposed).<br>**Fix Tuning:** Raise suggested upper bound from `160000` (10s @ 16 kHz) to **`320000` (20s @ 16 kHz)** so long 150-char Vietnamese TTS utterances are not clipped; use `pdMS_TO_TICKS(200)` on `i2s_channel_write` and abort on timeout. |
| **M-12** | **CONFIRMED** | `main.cpp:161, 502, 537` (`g_bot_blitting` written, never read), `L1457-1464` (`g_bot_dirty_ymin/ymax` overwritten without union when `g_bot_frame_dirty` already `true`), `L1471-1479` (`WStype_DISCONNECTED` leaves `g_bot_mode` / `g_bot_mode_requested` ON). | Confirmed double-buffer swap (`L499-501`) DOES safely isolate the in-flight `read_idx` buffer during a single Core 1 blit (Core 0 writes only to the opposite `g_bot_write_idx`). Verified in `WebSocketsServer.cpp:597-601` that `client->status = WSC_NOT_CONNECTED` runs **before** `runCbEvent(..., WStype_DISCONNECTED, ...)`, so `if (g_ws_server.connectedClients(false) == 0) queuePendingBotMode(false);` is verified safe! (Also note partial-strip updates on a double buffer would expose N-2 stale pixels unless full-frame strips are always sent or buffers synced.) |
| **M-13** | **CONFIRMED** | `main.cpp:576` (`snprintf(..., "%.14s...", full)`), `L641` (`len = MAX_WORD_BYTES - 1` mid-UTF-8 cut), `L1717` (`Serial.readStringUntil('\n')` default 1000ms blocking timeout), `L58-60, 1615` (BOD override). **Additional ref:** `firmware/platformio.ini:16` (`-DCONFIG_ESP_SYSTEM_BROWNOUT_INTR=0`). | Verified all 3 sub-issues. Note: BOD disable is an **intentional hardware workaround** (`ANCHOR.md:38`) for USB power sag on breadboard wiring — MUST NOT be removed in firmware until a 470–1000µF decoupling capacitor is physically verified on the 3.3V/5V rail. |
| **M-14** | **CONFIRMED** | `main.cpp:36` (header comment wrongly lists Speaker as `DIN=21, BCLK=47, LRC=14` — those are TFT pins!), `L89-93, 821-838, 943-945, 1086-1088` (inline defines without `#include "config.h"`), `firmware/include/config.h:9-65` (mismatched macro names + dangerous legacy `TFT_LOWER_SCLK/MOSI/CS = 36/35/37` OPI PSRAM pins & `BUZZER_PIN 4` conflicting with `CAM_PIN_SIOD 4`), `docs/HARDWARE_SIGNCAM.md:224-226` (legacy pre-migration pins). | **Additional doc contradictions missed by draft:** (1) `docs/HARDWARE_SIGNCAM.md:17-18` still marks Loa & Camera as `🔧 Chờ nối`; (2) `HARDWARE_SIGNCAM.md:249-254` (§9) lists `COM11`, `115200` baud, `qio_qspi` vs `ANCHOR.md:15` (`COM8`, `921600`) & `platformio.ini:8-9` (`921600`) & Octal OPI PSRAM; (3) `ANCHOR.md:44-45` still says `FRAMESIZE_QVGA` + `frame2jpg(80)` contradicting `ANCHOR.md:31` & `main.cpp:865,931` (`FRAMESIZE_VGA` + `frame2jpg(75)`). |
| **L-05** | **CONFIRMED** | `main.cpp:257-259` (empty `updateTftVolume`), `L623` (unused `title`), `L992-997` (ignored `freq_hz`, `duration_ms`), `L1307` (`char buf[192]`), total `1,904` lines. | Measured `statusHandler()` worst-case output: 104 fixed + 71 max variable chars + 1 NUL = **176 bytes < 192 bytes** (safe today with `snprintf`, only 16 B headroom -> bump to 256 B). Warning: `updateTftVolume()` is called from HTTP task (`L1329`) and Core 0 WS (`L1541`) — NEVER implement SPI drawing inside it directly! |

---

## 2. Deep Stress-Test of H-02 (Android Cleartext & Mixed Content vs ESP32 SoftAP & STA LAN)

### 2.1 Why `_draft_audit_code.md`'s H-02 Fix WILL BREAK Android APK -> ESP32

Capacitor 8.5 serves the bundled web app inside Android WebView from **`https://localhost`** (`CapConfig.java:39`: `CAPACITOR_HTTPS_SCHEME = "https"`). The frontend connects directly from that `https://localhost` WebView to ESP32 in **two real deployment modes**:
1. **SoftAP Mode:** `ws://192.168.4.1:81`, `http://192.168.4.1/display`, `http://192.168.4.1/stream`, `http://192.168.4.1/signcam_id` (`cameraManager.js:149,667`, `tts.js:14,971`, `deviceHub.js:111`, `esp32Controller.js:33,140`).
2. **Phone Hotspot / Wi-Fi Router STA Mode (RFC1918 dynamic IP):** e.g. `192.168.43.105`, `192.168.1.x`, `10.x.x.x` (`main.cpp:797-818`, `BlindModeController.js:730`, `mobileControllerUI.js:34`) — essential so the Android phone keeps 4G/5G internet (for Gemini Live) while communicating with ESP32 on the phone's hotspot!

**Exact Breakage Matrix if Draft's H-02 Fix Is Applied:**

| Proposed Change in Draft Audit | SoftAP (`192.168.4.1`) | Arbitrary STA LAN (`192.168.43.x` / `192.168.1.x`) | Technical Root Cause |
|---|---|---|---|
| `<base-config cleartextTrafficPermitted="false">` + `<domain-config>` (`127.0.0.1`, `localhost`, `192.168.4.1`) | ✅ OS permits | ❌ **BREAKS 100%** (`net::ERR_CLEARTEXT_NOT_PERMITTED` on BOTH `http://` AND `ws://`) | Android `network_security_config.xml` `<domain>` does **NOT** support IP wildcards (`192.168.*`) or CIDR subnets (`192.168.0.0/16`). Chromium WebView calls `NetworkSecurityPolicy.isCleartextTrafficPermitted(host)` for both HTTP and WebSocket connections. |
| `MIXED_CONTENT_NEVER_ALLOW` OR `MIXED_CONTENT_COMPATIBILITY_MODE` (with `capacitor.config.json` `allowMixedContent: false`) | ❌ **BREAKS 100%** (`ws://192.168.4.1:81` & `fetch('http://192.168.4.1/...')` blocked!) | ❌ **BREAKS 100%** | Under W3C Mixed Content spec enforced by Chromium WebView, `ws://` and `fetch('http://')` from `https://localhost` are **blockable (active) mixed content**. Only `127.0.0.1` / `localhost` are W3C "potentially trustworthy origins" exempt from Mixed Content. `MIXED_CONTENT_COMPATIBILITY_MODE` still blocks `ws://` and `fetch()`. |
| Draft's parenthetical *"via `shouldInterceptRequest`"* | ❌ **IMPOSSIBLE for `ws://`** | ❌ **IMPOSSIBLE for `ws://`** | Android `WebViewClient.shouldInterceptRequest()` ONLY intercepts HTTP(S) subresource fetches — Chromium WebView **never** invokes it for WebSocket (`ws://`) upgrades! |
| Removing `MainActivity.java:128` alone | No-op | No-op | `capacitor.config.json:6` & `android/app/src/main/assets/capacitor.config.json:6` have `"allowMixedContent": true`, so `Bridge.java:594-596` already sets `MIXED_CONTENT_ALWAYS_ALLOW`. |

*(Note on `server.androidScheme: "http"` alternative: Changing WebView origin from `https://localhost` to `http://localhost` removes WebView Mixed Content blocking while remaining a Secure Context for `getUserMedia`, **BUT** it (a) wipes existing users' `localStorage`/`IndexedDB` origin data on upgrade, and (b) **still does NOT solve** `<base-config cleartextTrafficPermitted="false">` blocking arbitrary `192.168.x.x` LAN IPs!)*

### 2.2 Exact Safe Android Solution (Zero External Cleartext, Zero Mixed Content, Full SoftAP + Arbitrary LAN Support)

#### Recommended Production Architecture: **Authenticated In-App Loopback Proxy (or Capacitor Native Socket Plugin) + Strict Android Security Policy**

1. **Lock down `network_security_config.xml` & `AndroidManifest.xml` (blocks ALL cleartext to public internet):**
   ```xml
   <!-- android/app/src/main/res/xml/network_security_config.xml -->
   <?xml version="1.0" encoding="utf-8"?>
   <network-security-config>
     <base-config cleartextTrafficPermitted="false">
       <trust-anchors>
         <certificates src="system" />
       </trust-anchors>
     </base-config>
     <domain-config cleartextTrafficPermitted="true">
       <domain includeSubdomains="false">127.0.0.1</domain>
       <domain includeSubdomains="false">localhost</domain>
     </domain-config>
   </network-security-config>
   ```
   Remove `android:usesCleartextTraffic="true"` from `AndroidManifest.xml:10`.

2. **Disable Mixed Content completely (`capacitor.config.json` + `MainActivity.java`):**
   - Set `"allowMixedContent": false` in `capacitor.config.json` (and sync to `android/app/src/main/assets/capacitor.config.json`).
   - Set `settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);` in `MainActivity.java:128`.
   - Keep Capacitor origin at `https://localhost` (preserves all existing `localStorage` & `IndexedDB`!).

3. **Route ESP32 `ws://` and `http://` through a Native Android Loopback Relay on `127.0.0.1:<ephemeralPort>` (started inside `MainActivity` / Capacitor Plugin):**
   - **Why `127.0.0.1` works with ZERO Mixed Content & ZERO global cleartext:**
     - `127.0.0.1` is a W3C **potentially trustworthy origin**, so `ws://127.0.0.1:<port>/...` and `http://127.0.0.1:<port>/...` from `https://localhost` are **100% permitted even under `MIXED_CONTENT_NEVER_ALLOW`**!
     - `127.0.0.1` is explicitly permitted in `<domain-config cleartextTrafficPermitted="true">`.
   - **Why raw Java `Socket` / `Network.getSocketFactory()` safely supports BOTH `192.168.4.1` AND arbitrary `192.168.x.x` / `10.x.x.x` / `172.16-31.x.x`:**
     - `network_security_config.xml` restricts WebView / `HttpURLConnection` / OkHttp, NOT raw `java.net.Socket` / `SocketChannel`.
     - Before opening any upstream TCP socket, the Java relay parses the literal IPv4 address (rejecting hostnames/DNS rebinding!) and strictly enforces:
       ```java
       InetAddress addr = InetAddress.getByAddress(ipv4Bytes); // literal IPv4 only, no DNS!
       if (!addr.isSiteLocalAddress() && !addr.isLoopbackAddress()) {
           throw new SecurityException("Blocked non-RFC1918 target: " + host);
       }
       // Port allowlist: only 80, 81, 82, 5000
       ```
     - **Security hardening on loopback listener:** Bind strictly to `InetAddress.getByAddress(new byte[]{127, 0, 0, 1})` on port `0` (ephemeral), require a per-process 128-bit `SecureRandom` token (`?token=<secret>`) exposed only to `https://localhost` via `WebViewCompat.addWebMessageListener`, so no other app on the phone can abuse the relay!
     - **Bonus Win:** Opening the upstream socket via `wifiNetwork.getSocketFactory().createSocket(...)` (from `ConnectivityManager` active `TRANSPORT_WIFI` network) **also permanently fixes Android's 4G-vs-SoftAP routing bug** (`globalEventBinder.js:1105`)!

4. **Short-Term Guardrail (ONLY if Phase 1 cannot ship the native loopback relay immediately):**
   - Do **NOT** flip `<base-config cleartextTrafficPermitted="false">` or `MIXED_CONTENT_NEVER_ALLOW` before the relay exists if STA Hotspot mode (`192.168.x.x`) is required — doing so will silently break ESP32 connectivity!
   - If temporarily deferring the relay: (a) override `BridgeWebViewClient.shouldInterceptRequest()` to reject (`403`) any `http://` subresource whose host is NOT a literal RFC1918/loopback IPv4, (b) override `shouldOverrideUrlLoading()` to block cleartext `http://` navigation, and (c) add a `<meta http-equiv="Content-Security-Policy">` blocking non-HTTPS external scripts/styles/frames. Then migrate to the loopback relay in Phase 2 to eliminate `MIXED_CONTENT_ALWAYS_ALLOW` and global cleartext completely.

---

## 3. NEW Findings Missed by `_draft_audit_code.md` (6 New Issues)

### [NEW-FW-01] HIGH — Firmware `CAM_FLIP:` Mutates Camera SCCB Registers WITHOUT Mutex on Timeout
- **Location:** `firmware/src/main.cpp:1760-1768`
- **Evidence:**
  ```cpp
  bool locked = (g_cam_mutex && xSemaphoreTake(g_cam_mutex, pdMS_TO_TICKS(250)) == pdTRUE);
  sensor_t *cam_s = esp_camera_sensor_get();
  if (cam_s) {
    cam_s->set_vflip(cam_s, vf);
    cam_s->set_hmirror(cam_s, hm);
  ```
- **Root Cause:** When `xSemaphoreTake(g_cam_mutex, 250ms)` fails (`locked == false`, e.g., while Core 0 WS or HTTP `/stream` holds `g_cam_mutex`), Core 1 **still proceeds** to write OV2640 SCCB I2C registers (`set_vflip`/`set_hmirror`) without holding the lock! Additionally, `vf` and `hm` are not clamped to `{0, 1}`.
- **Fix (Post-HW Gate):** Return `ERR:CAM_BUSY` immediately when `!locked`, and validate `(vf == 0 || vf == 1) && (hm == 0 || hm == 1)`.

### [NEW-FW-02] HIGH — Missing CORS Headers on All ESP32 HTTP Endpoints Break WebView/Browser `fetch()`
- **Location:** `firmware/src/main.cpp:1204-1367` (`signcamIdHandler`, `displayHandler`, `statusHandler`, `snapshotHandler`, `volumeHandler`, `rotateHandler`, `ledHandler`, `beepHandler`)
- **Evidence:** Zero `httpd_resp_set_hdr(req, "Access-Control-Allow-Origin", ...)` calls exist anywhere in `firmware/src/main.cpp`.
- **Impact:** `ESP32Controller.scanNetwork()` (`src/iot/esp32Controller.js:140`: `fetch('http://' + ip + '/signcam_id')`) and `tts.js:971` (`fetch('http://' + esp32Ip + '/display?text=...')`) run from `https://localhost` (Capacitor APK) or `http://localhost:5173` (Vite). Without CORS headers (scoped to allowed origins like `https://localhost`, `http://localhost:5173`, `https://suachuadanhda-bnh.web.app`), `res.json()` on `/signcam_id` always fails with a browser CORS error!
- **Fix (Post-HW Gate):** Add a small `setSafeCorsHeader(req)` helper reflecting only explicitly allowed `Origin` headers (never `*`, consistent with `C-02`!).

### [NEW-FW-03] HIGH (Pre-Split Blocker!) — Uninitialized `camera_config_t config;` Stack Garbage
- **Location:** `firmware/src/main.cpp:844` (verified against `esp_camera.h:118-160`)
- **Evidence:**
  ```cpp
  camera_config_t config; // NOT zero-initialized!
  ```
  Lines 845–868 never assign `config.jpeg_quality`, `config.sccb_i2c_port`, `config.jpeg_buffer_size`, or `config.conv_mode` (`esp_camera.h:150-159`).
- **Impact:** Those 4 struct fields contain arbitrary stack garbage. During `FIRMWARE_SPLIT_PLAN` Step 3 (moving `initCameraHardware()` into `camera_ov2640.cpp`), altered stack layout can flip `sccb_i2c_port`, `conv_mode`, or `jpeg_buffer_size` to non-zero garbage and break `esp_camera_init(&config)` with a mystifying "zero-behavior-change" regression!
- **Fix (Post-HW Gate / Before Step 3):** Initialize `camera_config_t config = {};` (and explicitly set `config.jpeg_quality = 12; config.sccb_i2c_port = 0; config.jpeg_buffer_size = 0;`).

### [NEW-FW-04] MEDIUM — `displayHandler()` Allocates 832 B on Default 4096 B `esp_http_server` Stack
- **Location:** `firmware/src/main.cpp:1355-1363, 1370`
- **Evidence:** `HTTPD_DEFAULT_CONFIG()` sets `.stack_size = 4096`. `displayHandler()` allocates `query[384] + text_buf[128] + encoded_val[320] = 832` bytes on stack inside `httpd_thread`.
- **Fix (Post-HW Gate):** Raise `config.stack_size = 6144;` (or `8192`) in `startHttpWebServer()`.

### [NEW-FW-05] LOW/MEDIUM — Stale `bot:ack` Slot Reuse After Disconnect & `onEvent()` After `begin()`
- **Location:** `firmware/src/main.cpp:541, 1471-1479, 1656-1657`
- **Evidence:** (1) If client `#0` disconnects while Core 1 is mid-blit (`L529`), `WStype_DISCONNECTED` clears `g_pending_bot_ack.pending`, then Core 1 finishes and calls `queueWsBotAck(0, frame_id)` (`L541`) — if a new client connects on slot `#0`, it receives the previous client's stale ACK. (2) `g_ws_server.begin()` (`L1656`) is called before `g_ws_server.onEvent(onWebSocketEvent)` (`L1657`).
- **Fix (Post-HW Gate):** Track a monotonic `g_ws_client_gen[WEBSOCKETS_SERVER_CLIENT_MAX]` counter (or drop ACK if `!g_bot_mode`) and register `onEvent()` before `begin()`.

### [NEW-AND-01] MEDIUM — Android `@JavascriptInterface` Exposed to Embedded Cross-Origin Iframes + Back-Callback Lifecycle Gap
- **Location:** `android/app/src/main/java/vn/signcam/app/MainActivity.java:130-131, 146-152`
- **Evidence:**
  1. `webView.addJavascriptInterface(...)` injects `SignCamAndroidTTS` and `SignCamAndroidBridge` into **all frames** in the WebView, including any third-party `<iframe>` (e.g., YouTube or external lesson embed), allowing untrusted frames to trigger device TTS speech or probe network state. `androidx.webkit:webkit:1.14.0` is already declared in `android/variables.gradle:11`, enabling `WebViewCompat.addWebMessageListener(..., Set.of("https://localhost"), ...)` for strict origin scoping.
  2. In `registerBackNavigationHandler()` (`L146-152`), the async `evaluateJavascript` callback calls `handleUnhandledBack(webView)` (`Toast.makeText(this, ...)` / `moveTaskToBack(true)`) without checking `if (isFinishing() || isDestroyed()) return;`.

---

## 4. Cross-Check of `FIRMWARE_SPLIT_PLAN.md` vs `docs/HARDWARE_SIGNCAM.md` & Actual Code

### 4.1 Invariants Verified 100% Consistent ✅
- **Active GPIO Pinout (§1.1):** Matches `docs/HARDWARE_SIGNCAM.md` §2–§4 (`L53-63, 99-128, 158-165`), `ANCHOR.md:19-24`, `firmware/include/config.h:9-65`, and `firmware/src/main.cpp:80,89-93,821-838,943-945,1086-1088`:
  - TFT ST7735: `SCLK=21, MOSI=47, CS=-1 (GND), DC=38, RST=14` (SW SPI default `TFT_USE_HW_HSPI=0`)
  - Loa MAX98357A (I2S0, 5V): `DIN=1, BCLK=2, LRC=39`
  - Mic INMP441 (I2S1, 3.3V, L/R=GND): `SCK=40, WS=41, SD=42`
  - Cam OV2640 (DVP 8-bit): `XCLK=15, PCLK=13, SIOD=4, SIOC=5, VSYNC=6, HREF=7, D0..D7=11,9,8,10,12,18,17,16, PWDN=-1, RESET=-1`
  - LED: `GPIO 48` | Octal OPI PSRAM reserved: `GPIO 33–37` (untouched!)
- **Exact Boot / Init Order (§1.2):** All 11 steps match `main.cpp:1614-1700` and `ANCHOR.md:41` (`Power/Serial -> Sync/LED -> TFT -> Loa -> Mic -> Camera -> Bot PSRAM FBs -> WiFi AP+STA @ 2dBm -> HTTP 80 -> WS 81 Core 0 -> Green LED`).
- **Dual-Core Ownership & Mutexes (§1.3):** All 4 mutexes (`g_cam_mutex`, `g_cmd_mutex`, `g_bot_mutex`, `g_ws_ack_mutex`) and Core 0 (`wifi_ws_task`, stack 8192, prio 2) vs Core 1 (`loop()`) ownership accurately match `main.cpp:114-179, 1661-1694`.
- **PSRAM Double-Buffer:** `2 x (128 * 98 * 2) = 2 x 25,088 B = 50,176 B` via `ps_malloc` matches `main.cpp:144-150, 181-194` and `src/hardware/tftAvatarStreamer.js:22-24`.
- **Rollback Baselines:** Confirmed `git tag firmware-working-20261119`, `firmware/backups/main_working_20261119_all4devices.cpp`, and `firmware/backups/main_pre_tftbot_20261214.cpp` all exist.

### 4.2 Discrepancies Flagged in `FIRMWARE_SPLIT_PLAN.md` (6 Items — Fix Before Executing Split)

1. **Serial Upload Port Mismatch (`COM11` vs `COM8`) & Incomplete `HARDWARE_SIGNCAM.md` Sync:**
   - `FIRMWARE_SPLIT_PLAN.md:173,187,192` specifies `--upload-port COM11` (from stale `HARDWARE_SIGNCAM.md:249,254`), while `ANCHOR.md:15` confirms active port is **`COM8`** (`921600` baud).
   - Step 1 (`L153`) only mentions updating `HARDWARE_SIGNCAM.md §8`, missing stale `§1` (status table still marks Loa/Cam `🔧 Chờ nối`), missing `§5–§6` (Loa/Camera pinout sections), and stale `§9` (`115200` baud, `qio_qspi` instead of `921600` & OPI PSRAM).
2. **Line-to-Module Overlap & Misplaced Private Driver Handles (§2.1, `L98-101`):**
   - `L143–194` (`g_bot_fb`, `initBotFrameBuffers`) is claimed by **both** Row 1 (`sync_state`) and Row 3 (`tft_bot_renderer`).
   - `L255` (`g_speaker_vol`) is claimed by **both** Row 1 and Row 4 (`audio_i2s`).
   - Row 1 (`config.h`) includes `L946` (`static i2s_chan_handle_t s_spk_tx_chan`) and `L1089` (`static i2s_chan_handle_t s_mic_rx_chan`) — private I2S driver handles belong strictly in `audio_i2s.cpp`, NOT `config.h`.
3. **Compile-Breaking Public Header API Mismatches (§2.1, `L98-101`):**
   - `tft_display.h` lists `updateTftText(const char* text)` (1 arg), while `main.cpp:623,1606,1804` calls `updateTftText("SIGNCAM AI:", ...)` (2 args).
   - `audio_i2s.h` lists `playBeepAudio()` (0 args), while `main.cpp:992,1609,1633,1733` calls `playBeepAudio(1000, 200/300)` (2 args with defaults). Changing signatures without updating callers breaks Step 4/5 builds!
   - `sync_state.h` omits `getBotMutex()` (needed by `tft_bot_renderer.cpp`), and `tft_bot_renderer.h` omits a rotation-restore helper / `setBotModeActive(false)` needed by `main.cpp:1591-1600` & `L1770-1780`. Also `tftGetTickerState()` must return a mutable reference (`TftWordTicker&`) or helper methods because `tft_bot_renderer.cpp` mutates `dirty_full_redraw`, `current_idx`, and `last_step_ms` (`main.cpp:426,475-477`).
4. **`vietnamese_font.h` ODR Check Resolved + 3 KB Flash Duplication Note (§4, `L165`):**
   - Direct inspection of `firmware/include/vietnamese_font.h:1-367` confirms `#pragma once`, `static const` tables (`L16, L115`), and `inline` on all 6 functions (`L253-367`).
   - Result: Including it in both `tft_display.cpp` and `tft_bot_renderer.cpp` will **NOT** cause ODR linker errors, **but** will duplicate ~3,016 bytes of `PROGMEM` font tables across two `.o` files. Recommend either extracting tables into `src/vietnamese_font.cpp` (`extern const`) or keeping all `drawViet*` calls inside `tft_display.cpp`.
5. **Hidden TFT Coupling in `wifi_ws_http.cpp` Contradicting §3 (`L141`):**
   - §3 (`L141`) claims *"`wifi_ws_http.cpp` NEVER calls `g_tft.*` directly"*, yet `connectWifiSta()` (`main.cpp:784,793`) directly calls `updateTftWifiStatus()` (which drives `g_tft.*`), and `volumeHandler()` (`L1329`) + `onWebSocketEvent()` (`L1541`) call `updateTftVolume()` from HTTP / Core 0 tasks!
   - **Action:** Document `connectWifiSta()` as Core-1-only (or pass an optional callback), and **delete `updateTftVolume()` calls** from HTTP/WS handlers so future work cannot accidentally introduce a Core 0 SPI race.
6. **Missing Pre-Split Blocker (`NEW-FW-03`) & Step 8 `H-09` Client Sync:**
   - Add `camera_config_t config = {};` (`main.cpp:844`) as a mandatory fix in Step 3 to prevent stack-garbage regression on `esp_camera_init()`.
   - In Step 8 (`H-09`), explicitly include updating `INDEX_HTML` (`L1159`) AND `src/iot/esp32Controller.js:33` when moving `/stream` to port `82`.
