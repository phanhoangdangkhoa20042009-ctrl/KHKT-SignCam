# Phase 0 Unified Audit Report — KHKT-SignCam

- **Branch:** `chore/repo-restructure-2026-12` (snapshot commit `f92053a`)
- **Date:** 2026-12-14 (Phase 0 — READ-ONLY; zero source/config/firmware/test edits)
- **Companion Phase 0 Reports:**
  - `reports/repo-audit/baseline.md` — Full Phase -1 verification outputs
  - `reports/repo-audit/CLEANUP_INVENTORY.md` — Full DELETE / QUARANTINE / PROTECT inventory with grep proofs
  - `reports/repo-audit/RESTRUCTURE_PLAN.md` — >400-line scan, Q1/Q4 strategy, Phase 1–5 modularization blueprints
  - `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md` — Q3-deferred firmware split plan (post-hardware verification)
  - `reports/repo-audit/DECISIONS.md` — Phase -1 / Phase 0 decision log

---

## Executive Overview

| Dimension | Finding Summary |
|---|---|
| **Actionable Code / Security / Reliability Bugs** | **36 total**: **4 CRITICAL**, **12 HIGH**, **15 MEDIUM**, **5 LOW** (34 from full-stack review + 2 caught during Phase 0 execution: `[H-12]` `scripts/install-skills.mjs:1` stray diff header & `[M-15]` `mobileAuditHelper.ts:1208` non-atomic Windows JSON flush) |
| **Hardcoded Secrets / Local-Only Privacy** | **0 hardcoded API keys** in `src/`, `scripts/`, `proxy/`, `android/`, `firmware/`; Gemini Live strictly opt-in default-OFF. **2 boundary violations** flagged for Phase 1: `[C-02]` ESP32 bridge `0.0.0.0:5000` + `CORS: *` and `[M-02]` opt-in `translate.google.com` call in `src/audio/tts.js:809`. |
| **Dead Code & Dependencies** | **2 unused packages** (`@wokwi/elements`, `kalidokit`), **2 misplaced deps** (`@pixiv/three-vrm`, `@capacitor/cli`) — list only; **2 zero-ref `src/` files** (`visemes.js`, `controllers/index.js`); **31 non-prod `src/` files**; **89 unused exports**; **78 unused CSS `.class` selectors** (0 unused `#id`). |
| **Unused Models & ORT WASM Duplication (Q5)** | **27.64 MB** non-runtime models in `public/models/` (NOTE: `real_vsl_templates.json` 16.42 MB is currently asserted by `test_vsl_v4_phase3.py:227-231` → PROTECTED until test updated); **115.14 MB** ORT WASM in `dist/` & APK (**86.94 MB** reclaimable in Backlog after 3-target E2E gate). |

### Additional Findings Added During Phase 0 Cross-Check

#### [H-12] Tooling/Scripts — Stray Git Diff Header Breaks `scripts/install-skills.mjs`
- **Location:** `scripts/install-skills.mjs:1`
- **Evidence:** Line 1 contains `++ b/scripts/install-skills.mjs` immediately above `#!/usr/bin/env node`, causing an immediate JavaScript `SyntaxError` whenever executed.
- **Concrete Fix (Phase 1):** Delete line 1 so `#!/usr/bin/env node` is line 1; add a static diff-marker guard test across `.github/workflows/**` and `scripts/**`.

#### [M-15] Testing/E2E — Non-Atomic `fs.writeFileSync` Causes Windows File-Lock Flakes in `mobileAuditHelper.ts`
- **Location:** `tests/e2e/helpers/mobileAuditHelper.ts:1208`
- **Evidence:** `fs.writeFileSync(REPORT_JSON_PATH, JSON.stringify(payload, null, 2), 'utf8');` failed with `UNKNOWN: unknown error, open '...mobile-audit-latest.json'` during Phase -1 when parallel read-only scanners touched `tests/`.
- **Concrete Fix (Phase 1):** Write to a PID/unique sibling temp file and `fs.renameSync` with brief retry on Windows `EBUSY`/`EPERM`/`UNKNOWN`.

---

# PART I — Full-Stack Code, Security, Reliability & Firmware Review
# Phase 0 Read-Only Code, Security & Firmware Audit — KHKT SignCam

- **Audit Date:** 2026-12-14
- **Auditor:** `ra-p0-code-review` (Read-Only Phase 0)
- **Scope:** Full-stack read-only inspection across Frontend (`src/`), Python/Bridge/Proxy (`src/khkt_signcam/`, `scripts/esp32_bridge/`, `scripts/web_viewer.py`, `scripts/decode_mp3_to_pcm.cjs`, `proxy/cloudflare-worker/`), CI/Config (`.github/workflows/ci.yml`), Android (`android/app/`), and ESP32-S3 Firmware (`firmware/src/main.cpp`, `firmware/include/config.h`, `firmware/platformio.ini`).
- **Mutation Guarantee:** Zero source, config, firmware, or test files modified. `firmware/src/main.cpp` (`FW 2026-12-14-VSL-V4-TFTBOT`) was audited strictly read-only pending physical hardware bench confirmation.

---

## 1. Executive Summary — Finding Counts

| Layer | CRITICAL | HIGH | MEDIUM | LOW | Total |
|---|---:|---:|---:|---:|---:|
| **CI / Config** | 1 | 1 | 0 | 0 | **2** |
| **Frontend (`src/`)** | 2 | 2 | 6 | 2 | **12** |
| **Python / Bridge / ML** | 1 | 2 | 3 | 1 | **7** |
| **Cloudflare Worker Proxy** | 0 | 0 | 1 | 1 | **2** |
| **Android (`android/app/`)** | 0 | 2 | 1 | 0 | **3** |
| **Firmware (`firmware/`)** | 0 | 4 | 3 | 1 | **8** |
| **TOTAL** | **4** | **11** | **14** | **5** | **34** |

### Local-Only Privacy & Secret Hygiene Verification (Baseline Check)
- **Hardcoded API Keys / Secrets:** No Google AI Studio (`AIza...`), OpenAI (`sk-...`), GitHub (`ghp_...`), or AWS (`AKIA...`) secrets found in `src/`, `scripts/`, `proxy/`, `android/`, or `firmware/`.
- **Gemini Live Opt-In Compliance:** Verified `src/blind/gemini-live/liveClient.js`, `src/blind/gemini-live/tokenProvider.js`, `src/blind/gemini-live/index.js`, and `src/app/blind/geminiLiveBridge.js`:
  - Strictly opt-in (zero outbound connections in constructors; default OFF).
  - Rejects Vertex AI Express (`AQ.`) keys up front; validates constrained `wss://generativelanguage.googleapis.com/...BidiGenerateContentConstrained` URLs; prefers Ephemeral Token proxy over BYOK.
- **Privacy Boundary Violations Found:**
  1. `scripts/esp32_bridge/cli.py` + `http_handlers.py` (**C-02**): Exposes live ESP32 camera feed (`/stream`, `/snapshot`) on `0.0.0.0:5000` with `Access-Control-Allow-Origin: *` and no auth.
  2. `src/audio/tts.js:809` (**M-02**): Opt-in fallback hits undocumented external `https://translate.google.com/translate_tts` inside `src/audio/` (conflicts with `AGENTS.md §2` no-external-API boundary for `src/audio/`).

---

## 2. CRITICAL Findings (4)

### [C-01] CI/Config — Stray Git Diff Header Breaks Entire GitHub Actions Workflow
- **Location:** `.github/workflows/ci.yml:1`
- **Evidence:**
  ```yaml
  1: ++ b/.github/workflows/ci.yml
  2: name: CI/CD Pipeline
  ```
- **Root Cause:** A raw unified diff header (`++ b/.github/workflows/ci.yml`) was accidentally committed on line 1, making the entire file invalid YAML. GitHub Actions rejects the workflow at parse time so zero CI checks (typecheck, unit, E2E, security, deploy) can execute.
- **Concrete Fix:** Delete line 1 so `name: CI/CD Pipeline` is line 1, and validate YAML syntax in pre-commit/CI.
- **Regression Test Idea (Phase 1):** Add a CI/unit test that parses all `.github/workflows/*.yml` with a YAML parser (`js-yaml` or Python `yaml.safe_load`) and fails if any workflow file has syntax errors or diff markers (`^(\+\+|@@|<<<<)`).

### [C-02] Python/Bridge — Unauthenticated LAN & Wildcard-CORS Exposure of Live ESP32 Camera, Speaker & TFT
- **Location:** `scripts/esp32_bridge/cli.py:17,22` and `scripts/esp32_bridge/http_handlers.py:87-90,420-459,461-490,492-511`
- **Evidence:**
  ```python
  # scripts/esp32_bridge/cli.py:17,22
  def create_server(host: str = "0.0.0.0", port: int = PORT) -> ThreadingHTTPServer:
  def main(host: str = "0.0.0.0", port: int = PORT, state: BridgeState = bridge_state) -> None:

  # scripts/esp32_bridge/http_handlers.py:87-90
  def send_cors_headers(self) -> None:
      self.send_header("Access-Control-Allow-Origin", "*")
      self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
      self.send_header("Access-Control-Allow-Headers", "*")
  ```
- **Root Cause:** Unlike `/api/gemini-live/token` (which properly enforces loopback + strict Origin allowlist), every other bridge endpoint binds to all network interfaces (`0.0.0.0:5000`) and emits `Access-Control-Allow-Origin: *`. Any device on the same Wi-Fi/LAN—or **any arbitrary website visited in the user's browser** via `fetch('http://127.0.0.1:5000/snapshot')`—can silently exfiltrate live ESP32 camera frames, play arbitrary audio through the MAX98357A speaker (`/speak`, `/play_pcm`), overwrite the TFT screen (`/display`), or abuse `/tts_proxy` as an open Google Translate proxy. This directly violates the KHKT local-only camera security boundary.
- **Concrete Fix:**
  1. Bind default `host="127.0.0.1"` in `cli.py` (allow `0.0.0.0` only via explicit opt-in CLI flag `--lan-bind` with a bearer token).
  2. Replace `Access-Control-Allow-Origin: *` in `send_cors_headers()` with the exact same `get_allowed_origins()` allowlist + `is_loopback_ip()` check already implemented in `gemini_token_proxy.py`.
  3. Restrict `/tts_proxy` to loopback + allowed origins + max text length (`<= 200` chars).
- **Regression Test Idea (Phase 1):** Extend `pytest` tests for `RequestHandler` asserting that `GET /snapshot`, `GET /stream`, `POST /play_pcm`, and `GET /display` return `403` for non-loopback IPs and omit/reject `Access-Control-Allow-Origin` for untrusted `Origin: https://evil.example`.

### [C-03] Frontend/XSS — Unescaped `innerHTML` with Untrusted External Device Data (LAN HTTP/WS & BLE)
- **Location:**
  - `src/ui/mobileControllerUI.js:118-120` (LAN scan `d.ip`, `d.name`)
  - `src/ui/mobileControllerUI.js:210-216` (WebSocket JSON `data.temp`, `data.rssi`, `data.uptime`)
  - `src/ui/controllers/SettingsController.js:563-566` (Web Bluetooth `device.name`, `device.id`)
- **Evidence:**
  ```js
  // src/ui/mobileControllerUI.js:118-120
  panel.innerHTML = results.map(d => `
    <button type="button" class="mc-found-device" data-ip="${d.ip}">📡 ${d.name || 'SignCam'} — ${d.ip}</button>
  `).join('');

  // src/ui/mobileControllerUI.js:210-215
  el.innerHTML = `
    <div>🌡️ Nhiệt độ: <strong class="mc-stat-val">${data.temp ?? '--'}°C</strong></div>
    ...
    <div>📶 WiFi RSSI: <strong class="mc-stat-val">${data.rssi ?? '--'} dBm</strong></div>
    <div>⏱️ Uptime: <strong class="mc-stat-val">${data.uptime ?? '--'}s</strong></div>`;

  // src/ui/controllers/SettingsController.js:563-566
  listEl.innerHTML = `<div ...>
    <span>Đã chọn thiết bị: <strong>${device.name || device.id}</strong></span>
  </div>`;
  ```
- **Root Cause:** Network-supplied fields (`d.name`, `d.ip`, `data.temp`, `data.rssi`, `data.uptime`) and external BLE peripheral advertisement names (`device.name`) are interpolated raw into `innerHTML`. A rogue LAN server responding to `/signcam_id` or a nearby BLE advertiser with name `<img src=x onerror=...>` executes arbitrary JavaScript inside the SignCam origin—and inside the Capacitor Android WebView where `SignCamAndroidTTS` and `SignCamAndroidBridge` `@JavascriptInterface` objects are exposed.
- **Concrete Fix:** Replace `innerHTML` templates with safe DOM APIs (`document.createElement`, `textContent`, `dataset`) or strictly validate/numeric-coerce telemetry (`Number.isFinite`) and HTML-escape every string.
- **Regression Test Idea (Phase 1):** Add Vitest DOM unit tests feeding `name: '"><img src=x onerror=window.__xss=1>'` into `MobileControllerUI` scan results, `_updateDeviceStatus()`, and `SettingsController` BLE scan handler, asserting zero `<img>` elements created and literal text rendered via `textContent`.

### [C-04] Frontend/XSS — Stored & Reflected DOM XSS via Custom Chips, Search Query, and `javascript:` Lesson Links
- **Location:**
  - `src/app/ui/conversationHudService.js:169-173` (stored custom quick chips from `localStorage`)
  - `src/ui/vocabExplorer.js:178-183` (reflected search input `this.searchQuery`)
  - `src/ui/controllers/TutorModeController.js:1385-1386,1445,1459` (unvalidated `courseUrl` -> `.href`)
  - `src/ui/controllers/SpeechTutorController.js:1533,1623,1637` (unvalidated `courseUrl` -> `.href`)
- **Evidence:**
  ```js
  // src/app/ui/conversationHudService.js:169-173
  app.dom.quickChipsRow.innerHTML = allChips.map(v => `
    <button class="phrase-chip-btn" data-id="${v.id}" data-vi="${v.vi}" data-en="${v.en || v.vi}">
      ${isEn ? (v.en || v.vi) : v.vi}
    </button>
  `).join('') + ...;

  // src/ui/vocabExplorer.js:178-183
  grid.innerHTML = `
    <div class="vocab-empty-notice">
      ...
      <div>Không tìm thấy câu phù hợp với từ khóa "${this.searchQuery}". Hãy thử tìm từ khác.</div>
    </div>`;

  // src/ui/controllers/TutorModeController.js:1385-1386 (same pattern in SpeechTutorController.js:1533)
  const courseHref = lesson.courseUrl || videoInfo.directUrl || '#';
  this.dom.linkExternalCourse.href = courseHref;
  ```
- **Root Cause:** User-controlled text saved in `localStorage` (`customChipInput`) or typed into `#vocabSearchInput` is injected directly into `innerHTML` without escaping. Independently, `saveEditLessonLink()` and `saveEditModal()` accept arbitrary URL schemes for `courseLink` (e.g., `javascript:alert(1)`) and assign them directly to `<a href>`.
- **Concrete Fix:**
  1. Build buttons/empty-state nodes with `document.createElement` + `textContent` in `conversationHudService.js` and `vocabExplorer.js`.
  2. Add a shared `sanitizeHttpUrl(raw)` helper allowing only `http:` and `https:` schemes (falling back to `'#'`) before saving to `localStorage` AND before assigning `.href` in both Tutor controllers.
- **Regression Test Idea (Phase 1):** Vitest tests injecting `<img src=x onerror=1>` into `VocabExplorer` search & `ConversationHudService.renderQuickChips()`, and `javascript:alert(1)` into `TutorModeController.saveEditLessonLink()` / `SpeechTutorController.saveEditModal()`, asserting escaped text and `href === '#'` (or rejected save).

---

## 3. HIGH Findings (11)

### [H-01] CI/Config — Broken Headed E2E, Non-Functional Security Job (`|| true`), Unpinned Deploy Action
- **Location:** `.github/workflows/ci.yml:42-45,59-67,79`
- **Evidence:**
  ```yaml
  42:       - run: npm run dev &
  45:       - run: npx playwright test --headed
  ...
  59:   security:
  63:       - uses: actions/checkout@v4
  64:       - run: npm ci
  65:       - run: npx trailofbits/slither src/ || true
  66:       - run: npx skillspector scan .agents/skills --no-llm || true
  ...
  79:       - uses: FirebaseExtended/action-hosting-deploy@v0
  ```
- **Root Cause:**
  1. `e2e-headed` starts `npm run dev &` in a separate step (background process is killed or not yet listening when step 45 runs) and runs `--headed` on headless `ubuntu-latest` without `xvfb-run`.
  2. `security` omits `actions/setup-node@v4`, invokes `npx trailofbits/slither` (Slither is a Python Solidity analyzer, not an npm package), and appends `|| true` to both commands so security failures always exit `0`.
  3. Workflow has no top-level `permissions:` restriction and uses mutable `@v0` tag for Firebase Hosting deploy.
- **Concrete Fix:** Run E2E via Playwright `webServer` config or `xvfb-run -a` with wait-on port 5173; replace `slither` with `npm audit --audit-level=high` + real secret/SAST scan without `|| true`; add minimal `permissions:` and pin third-party actions to full commit SHAs.
- **Regression Test Idea (Phase 1):** Validate workflow via `actionlint` in CI and verify an intentionally failing security check fails the job.

### [H-02] Android — Global Cleartext HTTP & `MIXED_CONTENT_ALWAYS_ALLOW` Enable MITM on External Domains
- **Location:**
  - `android/app/src/main/AndroidManifest.xml:10`
  - `android/app/src/main/res/xml/network_security_config.xml:3`
  - `android/app/src/main/java/vn/signcam/app/MainActivity.java:128`
- **Evidence:**
  ```xml
  <!-- android/app/src/main/res/xml/network_security_config.xml:3 -->
  <base-config cleartextTrafficPermitted="true">
  ```
  ```java
  // android/app/src/main/java/vn/signcam/app/MainActivity.java:128
  settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
  ```
- **Root Cause:** Although `network_security_config.xml:8-12` explicitly lists local ESP32/bridge domains (`127.0.0.1`, `localhost`, `192.168.4.1`), `<base-config cleartextTrafficPermitted="true">` and `android:usesCleartextTraffic="true"` completely negate that scoping and allow unencrypted HTTP to **all internet hosts**. Combined with `MIXED_CONTENT_ALWAYS_ALLOW`, an attacker on public Wi-Fi can downgrade/inject resources into HTTPS contexts inside the WebView.
- **Concrete Fix:** Set `<base-config cleartextTrafficPermitted="false">` (keeping `<domain-config cleartextTrafficPermitted="true">` only for `127.0.0.1`, `localhost`, `192.168.4.1`, and LAN subnets if needed via `shouldInterceptRequest` / `MIXED_CONTENT_COMPATIBILITY_MODE` or explicit local-IP allowlist). Remove `android:usesCleartextTraffic="true"` once `network_security_config.xml` controls cleartext policy.
- **Regression Test Idea (Phase 1):** Add a Gradle/unit test parsing `network_security_config.xml` asserting `base-config/@cleartextTrafficPermitted == "false"` while `192.168.4.1` remains permitted.

### [H-03] Android — WebView `onPermissionRequest` Grants Camera/Mic & Unknown Resources Without Origin Verification
- **Location:** `android/app/src/main/java/vn/signcam/app/MainActivity.java:284-304,403-422,454-456`
- **Evidence:**
  ```java
  // MainActivity.java:284-300
  private void enqueueWebViewPermissionRequest(PermissionRequest request) {
      ...
      if (missingPermissions.isEmpty()) {
          safeGrant(request, resources);
          return;
      }
  // MainActivity.java:417-419
      } else {
          granted.add(res);
      }
  ```
- **Root Cause:** `enqueueWebViewPermissionRequest()` never checks `request.getOrigin()` before granting `RESOURCE_VIDEO_CAPTURE` / `RESOURCE_AUDIO_CAPTURE`. If any embedded third-party iframe (e.g., YouTube or external course link opened inside WebView) requests camera/mic, it is automatically granted once the app holds Android permissions. Furthermore, `filterGrantedResources()` blindly grants any unrecognized permission resource in its `else` branch.
- **Concrete Fix:** Check `Uri origin = request.getOrigin()` against an explicit allowlist (`https://localhost`, `capacitor://localhost`, `https://suachuadanhda-bnh.web.app`); deny all other origins immediately. In `filterGrantedResources()`, only add explicitly recognized resources (`RESOURCE_VIDEO_CAPTURE`, `RESOURCE_AUDIO_CAPTURE`) and drop the catch-all `else`.
- **Regression Test Idea (Phase 1):** Add a JUnit test for origin allowlist helper and resource filter verifying `https://evil.example` is denied and unknown resource strings are excluded.

### [H-04] Python/Bridge — UART Command Injection via Unsanitized `\r`/`\n` in `send_display` and `send_cam_flip`
- **Location:** `scripts/esp32_bridge/serial_transport.py:137-141,158-160` and `scripts/esp32_bridge/http_handlers.py:198-212,358-366,393-403`
- **Evidence:**
  ```python
  # scripts/esp32_bridge/serial_transport.py:141,160
  return send_serial_command(f"DISP:{text}\n".encode("utf-8", errors="ignore"), state)
  return send_serial_command(f"CAM_FLIP:{vflip},{hmirror}\n".encode("ascii"), state)
  ```
- **Root Cause:** ESP32 firmware parses UART commands delimited by `\n` (`Serial.readStringUntil('\n')`). Neither `http_handlers.py` nor `serial_transport.py` strips `\r`/`\n` from `text` or validates `vflip`/`hmirror` as `{0, 1}`. Passing `/display?text=Hi%0AWIFI:evil,pass%0ABEEP` injects arbitrary firmware serial commands (including overwriting NVS WiFi STA credentials via `WIFI:...` or triggering `AUDIO:-1` wraparound). Additionally, non-ASCII input in `send_cam_flip` raises `UnicodeEncodeError`.
- **Concrete Fix:** Strip all ASCII control characters (`[\r\n\x00-\x1f\x7f]`) and enforce max length (`<= 120` chars) in `send_display()`; strictly parse `vflip` and `hmirror` as `int(...) in (0, 1)` in `send_cam_flip()` / `_handle_get_cam_flip()` returning HTTP `400` on invalid input.
- **Regression Test Idea (Phase 1):** Pytest test calling `send_display("A\nBEEP\r\nWIFI:x,y")` and `send_cam_flip("0\nBEEP", "1")` asserting no embedded newlines reach `ser.write()` and invalid flip values raise `ValueError` / return `400`.

### [H-05] Python/Bridge — Temp File Race Condition & Headless Chromium Process Leak / DoS in `/speak`
- **Location:** `scripts/esp32_bridge/audio_streamer.py:68-90` and `scripts/decode_mp3_to_pcm.cjs:17-52`
- **Evidence:**
  ```python
  # scripts/esp32_bridge/audio_streamer.py:77-88
  pcm_file = (temp_pcm_path or Path("scripts/temp_speech.pcm")).resolve()
  ret = subprocess.run(["node", str(script_file), text, str(pcm_file)], ...)
  if ret.returncode == 0 and pcm_file.exists():
      return pcm_file.read_bytes()
  ```
  ```js
  // scripts/decode_mp3_to_pcm.cjs:17-47
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pcmBase64 = await page.evaluate(...);
  await browser.close(); // skipped if page.evaluate throws!
  ```
- **Root Cause:**
  1. `ThreadingHTTPServer` handles concurrent `/speak` requests across threads, all writing to the same hardcoded path `scripts/temp_speech.pcm` without a lock or unique temp file, causing corrupted/swapped audio.
  2. Every `/speak` call launches an entire Playwright headless Chromium instance (`~150–300 MB` RAM) and does not wrap `browser.close()` in `try...finally`, leaking zombie Chromium processes on decode errors and enabling trivial local/LAN memory exhaustion.
- **Concrete Fix:** Use `tempfile.NamedTemporaryFile(delete=False)` per request (removing it in `finally`), cap concurrent `/speak` invocations via a semaphore (`max=1`), wrap `browser.close()` in `try...finally` (or replace Playwright Chromium decode with lightweight `ffmpeg`/`minimp3`/WebAudio on frontend).
- **Regression Test Idea (Phase 1):** Pytest concurrency test verifying two simultaneous `synthesize_text_to_pcm()` calls use distinct temp paths and clean up temp files on both success and failure.

### [H-06] Frontend/IoT — `ESP32Controller` Unvalidated IP, Wrong WS Port, Disconnect Reconnect Storm & 254-Burst Scan
- **Location:** `src/iot/esp32Controller.js:31-82,133-153,197-213`
- **Evidence:**
  ```js
  // src/iot/esp32Controller.js:32-38, 62-67, 76-82
  this.deviceIp = ip;
  this.cameraStreamUrl = `http://${ip}/stream`;
  this.ws = new WebSocket(`ws://${ip}/ws`); // Firmware listens on port 81, not :80/ws!
  ...
  setTimeout(() => { if (this.status === ESP32Status.CONNECTING) { this.ws?.close(); reject(...); } }, 5000);
  ...
  disconnect() {
    clearTimeout(this._reconnectTimer);
    this._stopPing();
    this.ws?.close(); // ws.onclose still fires async and calls _scheduleReconnect() because this.deviceIp is not cleared!
    this.ws = null;
  }
  ```
- **Root Cause:**
  1. `ip` is never validated against private IPv4/hostname rules (unlike `cameraManager.js:normalizeEsp32WsUrl`).
  2. Connects to `ws://${ip}/ws` (port 80) instead of firmware's `ws://${ip}:81`.
  3. `disconnect()` leaves `this.deviceIp` set and `ws.onclose` attached, so closing the socket triggers `_scheduleReconnect()` 3 seconds later!
  4. The 5s connection timeout is never cleared on `onopen`/`onerror`, and `_startPing()` never clears a prior `_pingTimer` before creating a new `setInterval`.
  5. `scanNetwork()` fires 254 simultaneous unthrottled `fetch()` calls.
- **Concrete Fix:** Validate `ip` via shared private-host/IPv4 validator; align WS URL to port `81`; detach `ws.onclose = null` and set `this._intentionalDisconnect = true` in `disconnect()`; clear connect timeout on settlement and call `_stopPing()` inside `_startPing()`; batch `scanNetwork()` with concurrency cap (e.g., 16 in-flight).
- **Regression Test Idea (Phase 1):** Vitest fake-timer test verifying `connect()` -> `disconnect()` emits zero reconnect attempts after 10s, clears ping/connect timers, and rejects invalid/public hostnames.

### [H-07] Frontend/Performance & Logic — O(N²) Main-Thread Blocking Autocorrelation, Leaked `AudioContext`, `Infinity` Pitch & Fake ESP32 Pitch
- **Location:** `src/speechTutor/speechPracticeEngine.js:153-175,183-193,382-421`
- **Evidence:**
  ```js
  // src/speechTutor/speechPracticeEngine.js:153-175
  this.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  this.micStream = await navigator.mediaDevices.getUserMedia(...); // if rejected, audioCtx leaks!

  // lines 189-190
  if (this.currentVolume > 10) {
    this.currentPitch = Math.round(140 + (peak % 120)); // amplitude modulo 120, not Hz!
  }

  // lines 400-420
  buf = buf.slice(r1, r2);
  const c = new Array(buf.length).fill(0);
  for (let i = 0; i < buf.length; i++) {
    for (let j = 0; j < buf.length - i; j++) {
      c[i] = c[i] + buf[j] * buf[j + i]; // ~2.1M ops per 50ms tick on main thread!
    }
  }
  ...
  while (c[d] > c[d + 1]) d++; // no bounds check; if T0 === 0 -> sampleRate / 0 === Infinity
  ```
- **Root Cause:** Running naive O(N²) autocorrelation over `fftSize=2048` on the main UI thread every 50ms performs ~42M multiply-adds/sec and allocates JS arrays on every tick, causing frame drops against the 60 FPS target. Meanwhile, `getUserMedia` rejection leaks `this.audioCtx`, `T0 === 0` returns `Infinity`, and the ESP32 mic branch fabricates pitch from `140 + (peak % 120)`.
- **Concrete Fix:** Create `AudioContext` only *after* `getUserMedia` resolves (or close it in `catch`); bound lag range in `_autoCorrelate` strictly to human voice F0 (`minLag = floor(sr/600)` to `maxLag = ceil(sr/65)`) using a reused `Float32Array` (reducing ops by ~6x) and guard `d < len - 1` & `T0 > 0`; add `AbortSignal.timeout(500)` to `_startEsp32MicLoop` and report `pitch: null` (unsupported) rather than fake `peak % 120`.
- **Regression Test Idea (Phase 1):** Vitest tests covering: (a) rejected `getUserMedia` closes `AudioContext`, (b) flat/zero/clipped buffers never return `Infinity`/`NaN`, (c) synthetic 220Hz sine wave returns `220 ± 5 Hz` in `< 2ms`.

### [H-08] Firmware (READ-ONLY) — Unbounded NUL-Terminated Read on WebSocket `WStype_TEXT` Payload
- **Location:** `firmware/src/main.cpp:1491`
- **Evidence:**
  ```cpp
  case WStype_TEXT: {
    String msg = String((char*)payload).substring(0, length);
  ```
- **Root Cause:** `String((char*)payload)` runs `strlen((const char*)payload)` before `.substring(0, length)` executes. If a WebSocket frame payload is not guaranteed NUL-terminated at `payload[length]` (or is malformed), `strlen` reads out-of-bounds heap memory.
- **Concrete Fix (Post-Hardware Verification / Phase 1+):** Construct from explicit bounded length:
  ```cpp
  char msg_buf[192];
  size_t copy_len = (length < sizeof(msg_buf) - 1) ? length : (sizeof(msg_buf) - 1);
  memcpy(msg_buf, payload, copy_len);
  msg_buf[copy_len] = '\0';
  String msg(msg_buf);
  ```
- **Regression Test Idea (Post-HW):** Unit/native C++ test passing a non-NUL-terminated buffer followed by non-zero guard bytes and verifying exact `copy_len` truncation with zero OOB reads (ASan).

### [H-09] Firmware (READ-ONLY) — Single-Task `esp_http_server` Starved Forever by `streamHandler()`
- **Location:** `firmware/src/main.cpp:1159,1186,1209-1230,1369-1399`
- **Evidence:**
  ```cpp
  // main.cpp:1209-1229
  static esp_err_t streamHandler(httpd_req_t *req) {
    ...
    while (true) {
      if (captureLatestJpeg(&jpg_buf, &jpg_len)) { ... }
      if (res != ESP_OK) break;
      delay(10);
    }
    return res;
  }
  ```
- **Root Cause:** `httpd_start(&g_httpd, &config)` uses a single FreeRTOS task to process all registered HTTP routes sequentially. Because `streamHandler` loops infinitely while streaming MJPEG, opening `http://192.168.4.1/` (which renders `<img src="/stream">` on line 1159 AND polls `fetch('/status')` every 200ms on line 1186) immediately blocks `/status`, `/beep`, `/led`, `/display`, `/rotate`, and `/snapshot` until the stream socket closes.
- **Concrete Fix (Post-Hardware Verification):** Serve `/stream` on a second dedicated `httpd_handle_t` instance on port `81` (or port `82` since WS is on `81`) with its own `ctrl_port`, just like Espressif's `CameraWebServer` reference architecture, keeping port 80 non-blocking for control/JSON APIs.
- **Regression Test Idea (Post-HW):** Integration bench test opening `/stream` while concurrently polling `GET /status` and `GET /display?text=TEST` asserting `< 100ms` latency on port 80.

### [H-10] Firmware (READ-ONLY) — Weak Hardcoded SoftAP Password & Unauthenticated LAN Control/Camera
- **Location:** `firmware/src/main.cpp:68-69,802,806,1209-1399,1469-1569`
- **Evidence:**
  ```cpp
  const char* AP_SSID = "SignCam-AI";
  const char* AP_PASS = "12345678";
  ...
  Serial.printf("[WIFI AP] Mat khau:              %s\n", AP_PASS);
  ```
- **Root Cause:** Static guessable WPA2 password `"12345678"` combined with completely unauthenticated HTTP (port 80) and WebSocket (port 81) endpoints allows any nearby device on SoftAP—or any device on the shared STA hotspot LAN—to view the live camera stream, alter TFT messages, or trigger speaker output.
- **Concrete Fix (Post-Hardware Verification):** Derive a per-device default SoftAP password from the ESP32 eFuse MAC (`SignCam-XXXX`) or NVS-stored user password (never print secrets unconditionally after provisioning), and optionally gate mutating HTTP/WS routes with a pairing token.
- **Regression Test Idea (Post-HW):** Verify SoftAP passphrase length `>= 12`, non-static per MAC, and unauthorized `/display` or `/stream` rejected when pairing token is enabled.

### [H-11] Firmware (READ-ONLY) — Signed-to-Unsigned Wraparound & Core 1 Starvation in `AUDIO:<n>` / `playPcmAudio()`
- **Location:** `firmware/src/main.cpp:1000-1083,1798-1800`
- **Evidence:**
  ```cpp
  // main.cpp:1798-1800
  } else if (cmd.startsWith("AUDIO:")) {
    size_t total_samples = cmd.substring(6).toInt();
    playPcmAudio(total_samples);
  }
  // main.cpp:1072
  i2s_channel_write(s_spk_tx_chan, stereo_buf, to_play * sizeof(int16_t) * 2, &written, portMAX_DELAY);
  ```
- **Root Cause:** `String::toInt()` returns a signed `long`. Passing `AUDIO:-1` wraps to `SIZE_MAX` (`~4.29B` samples), locking Core 1 inside `playPcmAudio()` for the full 10s inactivity timeout (or indefinitely if bytes keep arriving). Additionally, `portMAX_DELAY` on `i2s_channel_write()` risks permanent Core 1 hang if I2S TX stalls, and during playback Core 1 cannot service `processPendingCore1Commands()` or `processBotFrameBlit()`.
- **Concrete Fix (Post-Hardware Verification):** Parse into `long raw = cmd.substring(6).toInt();`, reject `raw <= 0 || raw > 160000` (max 10s @ 16kHz), replace `portMAX_DELAY` with `pdMS_TO_TICKS(200)`, and verify `written > 0`.
- **Regression Test Idea (Post-HW):** Send `AUDIO:-1`, `AUDIO:0`, and `AUDIO:99999999` over UART and assert immediate `ERR:AUDIO_LEN` rejection without blocking `PING`.

---

## 4. MEDIUM Findings (14)

### [M-01] Frontend/Audio — `HearingDspEngine` Leaks `AudioContext` & Blob URLs, Records Unfiltered Mic, Hardcodes `'audio/webm'`
- **Location:** `src/audio/dsp.js:79-90,156-182,213-231`
- **Evidence:**
  - Lines 80–90: `this.audioCtx = new AudioContextClass();` created *before* `await getUserMedia(...)` and never closed if `getUserMedia` rejects.
  - Line 160–161: `new MediaRecorder(this.micStream, { mimeType: 'audio/webm' })` neither checks `MediaRecorder.isTypeSupported` (breaks on Safari/iOS) nor records the filtered DSP chain (records raw `this.micStream` instead of a `MediaStreamAudioDestinationNode` connected after `this.gainNode`).
  - Line 171: `URL.createObjectURL(this.cleanAudioBlob)` is never revoked on re-record or in `stop()`.
  - Lines 213–231: `stop()` fails to reset `this.useEsp32Mic = false`, pause `this.audioPlayer`, revoke `this.cleanAudioUrl`, or disconnect nodes.
- **Concrete Fix:** Defer `AudioContext` creation until after `getUserMedia`; connect a `MediaStreamAudioDestinationNode` after `this.gainNode` for recording with `isTypeSupported` fallback; revoke prior `cleanAudioUrl` before overwriting and inside `stop()`; reset `useEsp32Mic = false` and pause `audioPlayer` in `stop()`.
- **Regression Test Idea (Phase 1):** Vitest unit test mocking `getUserMedia` rejection (verifies `audioCtx.close()` called) and double recording + `stop()` (verifies `URL.revokeObjectURL` called twice and `useEsp32Mic === false`).

### [M-02] Frontend/Audio — `tts.js` Leaks `AudioContext` on Decode Error, Violates `src/audio/` No-External-API Rule & Swallows 29 Catches
- **Location:** `src/audio/tts.js:802-810,1014-1025` (plus 29 empty `catch {}` blocks across `src/audio/tts.js`)
- **Evidence:**
  - Line 809: `const url = 'https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}';` (even though opt-in, `AGENTS.md §2` specifies `src/audio/` must make NO external API calls, and `client=tw-ob` is an undocumented endpoint).
  - Lines 1014–1024: `const audioCtx = new AudioCtxClass(); const decoded = await audioCtx.decodeAudioData(arrayBuf); ... audioCtx.close().catch(() => {});` — if `decodeAudioData` or `offlineCtx.startRendering()` throws, `audioCtx.close()` is never reached.
- **Concrete Fix:** Wrap `audioCtx` usage in `_streamPcmToEsp32` in `try { ... } finally { audioCtx.close().catch(() => {}); }`; either remove/gate external Google Translate TTS behind explicit documentation update or replace with offline local Web Speech / ONNX Piper TTS; log debug context in catch blocks that swallow state-critical failures.
- **Regression Test Idea (Phase 1):** Vitest test mocking `decodeAudioData` rejection and asserting `audioCtx.close()` is still invoked in `finally`.

### [M-03] Frontend/State — 12 Duplicate Keys in `DomRegistry.getElements()`
- **Location:** `src/core/state/DomRegistry.js:186-188,328-341,399-407`
- **Evidence:** `selectVoiceSettings` (186 & 328), `speechRateSettingsSlider` (187 & 330), `speechRateSettingsVal` (188 & 331), `speakerVolumeSettingsSlider` (332 & 401), `speakerVolumeSettingsVal` (333 & 402), `btnVolPreset0/30/70/100` (335–338 & 403–406), `btnTestSpeakerVol` (339 & 407), `quickSpeakerVolSlider` (340 & 399), and `quickSpeakerVolBadge` (341 & 400).
- **Root Cause:** Repeated copy-paste additions without deduplication cause 12 redundant `document.getElementById()` lookups per call and violate `no-dupe-keys`.
- **Concrete Fix:** Remove the duplicate declarations at lines 328–331 and 399–407.
- **Regression Test Idea (Phase 1):** Add an ESLint `no-dupe-keys` check or static AST test over `src/core/state/DomRegistry.js`.

### [M-04] Frontend/Camera — Leaked Timeout, Unrevoked Blob URL & Unbounded WS Connect Promise in `CameraManager`
- **Location:** `src/camera/cameraManager.js:529-578,664-755`
- **Evidence:**
  - Line 529–536: `timeoutId` is only cleared inside `try` after `fetch()` succeeds; on abort/error it is not cleared in `finally`.
  - Lines 553–566: `tempImg.onload` revokes `url`, but `tempImg.onerror` is unhandled (leaks Blob URL on corrupt JPEG).
  - Lines 664–755 (`_startEsp32Stream`): No connect timeout and `ws.onclose` does not reject when `!settled` — if ESP32 is unreachable or immediately closes handshake, `await cameraMgr.start(ESP32_IOT)` hangs indefinitely.
- **Concrete Fix:** Clear `timeoutId` in `finally`; add `tempImg.onerror = () => URL.revokeObjectURL(url)`; add a 6000ms connect timeout in `_startEsp32Stream` (cleared on settle) and reject in `onclose` if `!settled`.
- **Regression Test Idea (Phase 1):** Vitest fake-timer test simulating a silent/immediately-closed WebSocket and asserting `_startEsp32Stream()` rejects within timeout.

### [M-05] Frontend/Hardware — Battery `0%` Masked as `85%`, Dangling WS on Timeout & Stale-ACK Unlock Bug
- **Location:** `src/hardware/devices/deviceHub.js:93,140-157` and `src/hardware/tftAvatarStreamer.js:636`
- **Evidence:**
  ```js
  // src/hardware/devices/deviceHub.js:93
  this.state.batteryPercent = parseInt(parts[0], 10) || 85; // 0% becomes 85%!

  // src/hardware/devices/deviceHub.js:156
  setTimeout(() => done(false), 5000); // never cleared & never calls this.wsTransport.close()

  // src/hardware/tftAvatarStreamer.js:636
  if (ackFrameId === this._inFlightFrameId || this._inFlightFrameId !== null) {
    this._clearInFlight(); // always true inside line 629 guard -> stale ACK clears newer frame lock!
  }
  ```
- **Root Cause:** Falsy `|| 85` coerces valid `0` battery level; `connectEsp32` leaks timer and leaves connecting socket open on timeout; `TftAvatarStreamer.handleWsText()` has a tautological `|| this._inFlightFrameId !== null` condition allowing an older delayed `bot:ack:<oldId>` to prematurely unlock backpressure for a newer in-flight frame.
- **Concrete Fix:** Use `Number.isFinite(parsed) ? parsed : 85`; store and clear timeout in `done()` and call `this.wsTransport?.close()` on timeout; change line 636 to `if (ackFrameId === this._inFlightFrameId)`.
- **Regression Test Idea (Phase 1):** Vitest tests for `bat:0,0` -> `batteryPercent === 0`, `connectEsp32` timeout closing transport, and `handleWsText('bot:ack:1')` NOT clearing `_inFlightFrameId === 2`.

### [M-06] Frontend/Reliability — 83 Empty/Swallowed `catch` Blocks & Unmatched Global Listeners
- **Location:** Across `src/` (83 empty `catch` blocks; top offenders: `src/audio/tts.js` [29], `src/ui/controllers/BlindModeController.js` [6], `src/speechTutor/mouth3d/lipSyncPlayer.js` [5], `src/audio/stt.js` [4], `src/ui/controllers/SpeechTutorController.js` [4]); unmatched `window`/`document.addEventListener` in `src/app/ui/globalEventBinder.js` (12 add vs 3 remove), `src/app/lifecycle/modeOrchestrator.js`, `src/ui/controllers/SettingsController.js`.
- **Root Cause:** Silent `catch {}` hides real runtime errors (storage quota, WebAudio failures, bridge disconnects) and `GlobalEventBinder` has no `unbindAll()` / `AbortController` teardown (risking duplicated listeners on HMR or re-instantiation).
- **Concrete Fix:** Introduce a single `AbortController` in `GlobalEventBinder` (`signal` passed to all global listeners + `destroy()` method) and replace silent catch blocks in non-cleanup paths with gated debug logging (`console.debug`).
- **Regression Test Idea (Phase 1):** Vitest lifecycle test calling `bindAll()` -> `destroy()` verifying `window` resize/keydown listeners are removed cleanly.

### [M-07] Python/Bridge — Unbounded POST Body Read (OOM) & Missing `404` in `do_POST()`
- **Location:** `scripts/esp32_bridge/http_handlers.py:113-120,176-188`
- **Evidence:**
  ```python
  def _read_body_bytes(self) -> bytes:
      content_length = int(self.headers.get("Content-Length", 0))
      return self.rfile.read(content_length)  # No upper bound!

  def do_POST(self) -> None:
      ...
      elif self.path == "/volume":
          self._handle_post_volume()
      # Missing else -> no HTTP response sent!
  ```
- **Root Cause:** Unlike `/api/gemini-live/token` (which uses `_read_capped_body_bytes(4096)`), `/play_pcm`, `/display`, `/rotate`, and `/volume` read arbitrary `Content-Length` into RAM; unknown POST paths drop the connection with no HTTP status.
- **Concrete Fix:** Cap `_read_body_bytes` (e.g., 16 KB for control JSON, 2 MB for `/play_pcm`), return `413 Payload Too Large` when exceeded, and add `else: self._send_empty(404)` in `do_POST()`.
- **Regression Test Idea (Phase 1):** Pytest test posting to `/unknown` -> expects `404` and posting oversized `Content-Length` to `/display` -> expects `413`.

### [M-08] Python/Bridge — Serial Lock Race Condition & Raw JPEG Header Bytes Fed to DualEngine
- **Location:** `scripts/esp32_bridge/serial_transport.py:185-203,264-272`
- **Evidence:**
  ```python
  # serial_transport.py:190-192
  nparr = np.frombuffer(img_data, dtype=np.uint8)
  sample_block = nparr[:256].astype(np.float32) / 255.0
  res = state.dual_engine.process_pov_frame(sample_block)
  # serial_transport.py:266-268
  line = state.ser.readline()  # WITHOUT state.lock!
  ```
- **Root Cause:**
  1. When idle (no camera client for >4s), `serial_worker` calls `state.ser.readline()` without acquiring `state.lock`, racing directly with HTTP handler threads calling `send_serial_command()` and `play_pcm_buffer()`.
  2. `_run_dual_engine_on_frame` slices the first 256 raw compressed JPEG bytes (SOI/APP0/quantization headers, not pixels!) and feeds them to `dual_engine.process_pov_frame()`, masking any errors with `except Exception: pass`.
- **Concrete Fix:** Guard `state.ser.readline()` in the idle branch with `with state.lock:` (using short timeout or `in_waiting` check); either decode JPEG properly (OpenCV/Pillow) into a real RGB/landmark tensor or disable `_run_dual_engine_on_frame()` until the real ONNX/SignNet model is wired in.
- **Regression Test Idea (Phase 1):** Pytest unit test verifying `serial_worker` acquires `state.lock` around every `ser.readline()` call.

### [M-09] Python/ML — Heuristic Stub Inference in `DualEngineOrchestrator` & Untrained Random Weights in `DualEnginePipeline`
- **Location:** `src/khkt_signcam/models/dual_engine/dual_engine_orchestrator.py:51-60,147-179` and `src/khkt_signcam/models/dual_engine/dual_engine_pipeline.py:102`
- **Evidence:**
  ```python
  # dual_engine_orchestrator.py:54-59
  if mode in ("POV", "FRONTAL", "AUTO_HYBRID"):
      ...
  self.active_mode = mode  # Bug: overwrites even when invalid!

  # lines 157-179
  if avg_motion > 0.12: return "urgent_wave", 0.94  # Stub heuristic, not ResNet-10!
  ...
  if seq_len >= 60: return ["HELLO", "THANK", "YOU_HEALTH_HOW"], 0.89  # Ignores skeleton values!
  ```
- **Root Cause:** `set_mode()` has an unconditional assignment outside the validation `if`. Both inference methods in `DualEngineOrchestrator` are hardcoded threshold/length stubs rather than real models, and `DualEnginePipeline` initializes `FastReflexPovEngine()` with random untrained weights (never loads a checkpoint).
- **Concrete Fix:** Move `self.active_mode = mode` inside the validation block (or raise `ValueError` on invalid mode); explicitly mark simulated/heuristic methods as `SIMULATED` (or gate behind `allow_stub=False` default) and add a `checkpoint_path` loader to `DualEnginePipeline` that fails closed when weights are missing.
- **Regression Test Idea (Phase 1):** Pytest verifying `set_mode("INVALID")` raises `ValueError` and preserves prior mode; verify `DualEnginePipeline` requires explicit checkpoint or `allow_untrained=True`.

### [M-10] Cloudflare Worker Proxy — Missing Upstream Fetch Timeout & Shared `'unknown'` Rate-Limit Bucket
- **Location:** `proxy/cloudflare-worker/worker.js:155,320-327`
- **Evidence:**
  ```js
  // worker.js:155
  const clientIp = (request.headers.get('cf-connecting-ip') || 'unknown').trim();
  // worker.js:320
  upstreamResp = await fetch(mintUrl, { method: 'POST', headers: ..., body: ... }); // no AbortSignal.timeout
  ```
- **Root Cause:** If Google's `auth_tokens` endpoint stalls, `fetch(mintUrl)` hangs without an explicit abort timeout. In environments without `cf-connecting-ip` (local `wrangler dev` or misconfigured proxy chain), all clients share a single `'unknown'` bucket (10 req/min globally).
- **Concrete Fix:** Pass `signal: AbortSignal.timeout(10000)` to `fetch(mintUrl, ...)` and handle `TimeoutError`/`AbortError` cleanly with HTTP `504`; log a warning when `cf-connecting-ip` is absent.
- **Regression Test Idea (Phase 1):** Worker unit test with a hanging mock `fetch` asserting HTTP `504`/`502` response within timeout.

### [M-11] Android — Permission Queue Desync on Cancel, `allowBackup="true"` & Release `minifyEnabled false`
- **Location:**
  - `android/app/src/main/java/vn/signcam/app/MainActivity.java:331-341,360-372`
  - `android/app/src/main/AndroidManifest.xml:5`
  - `android/app/build.gradle:21`
- **Evidence:**
  ```java
  // MainActivity.java:336-340 & 362
  // If head request is removed by cancelQueuedPermissionRequest() while in-flight,
  // onRequestPermissionsResult() calls pendingPermissionQueue.pollFirst() -> resolves WRONG request!
  ```
- **Root Cause:** `pendingPermissionQueue` stores both the currently in-flight request (at head) and waiting requests in the same deque. Removing the in-flight request via `onPermissionRequestCanceled` shifts the next item to head, so `onRequestPermissionsResult` later polls and resolves the wrong `PermissionRequest`. Separately, `android:allowBackup="true"` allows ADB extraction of WebView localStorage, and `minifyEnabled false` disables R8 shrinking/obfuscation in release builds.
- **Concrete Fix:** Track `private PendingWebPermission activePermissionRequest` separately from `pendingPermissionQueue`; set `android:allowBackup="false"` (or add `fullBackupContent` exclusions); enable `minifyEnabled true` with Capacitor ProGuard rules for release builds.
- **Regression Test Idea (Phase 1):** JUnit test simulating `enqueue(req1)` -> `enqueue(req2)` -> `cancel(req1)` -> `onRequestPermissionsResult()` asserting `req2` is NOT prematurely granted/denied and triggers its own check.

### [M-12] Firmware (READ-ONLY) — Bot Double-Buffer Dead Guard (`g_bot_blitting`), Dirty-Rect Overwrite & Sticky `g_bot_mode` on Disconnect
- **Location:** `firmware/src/main.cpp:156-172,487-542,1438-1467,1471-1479`
- **Evidence:**
  - `g_bot_blitting` is assigned `true` (line 502) and `false` (line 537) but **never read** in `handleBotBinaryStrip()`.
  - If a second frame completes in `handleBotBinaryStrip()` before Core 1 consumes `g_bot_frame_dirty`, `g_bot_dirty_ymin/ymax` is overwritten with only the newer frame's strip range (causing partial-frame tearing if the newer frame only updated a subset of rows).
  - `WStype_DISCONNECTED` (lines 1471–1479) clears `g_pending_bot_ack` but leaves `g_bot_mode` / `g_bot_mode_requested` ON, freezing the TFT on the last robot frame until another client explicitly sends `botmode:off`.
- **Concrete Fix (Post-Hardware Verification):** Either union `g_bot_dirty_ymin = min(prev, cur)` / `ymax = max(prev, cur)` whenever `g_bot_frame_dirty` is already `true` (and remove dead `g_bot_blitting`), and on `WStype_DISCONNECTED` when connected client count reaches 0, call `queuePendingBotMode(false)`.
- **Regression Test Idea (Post-HW):** Bench test disconnecting WS mid-stream and confirming TFT auto-restores idle/text screen within 500ms.

### [M-13] Firmware (READ-ONLY) — Mid-Codepoint UTF-8 Truncation, 1000ms Serial Stall & Permanent Brownout Disable
- **Location:** `firmware/src/main.cpp:58-60,576,641,1615,1717`
- **Evidence:**
  ```cpp
  // main.cpp:576
  snprintf(summary_buf, sizeof(summary_buf), "%.14s...", full); // cuts multi-byte Vietnamese UTF-8!
  // main.cpp:1717
  String cmd = Serial.readStringUntil('\n'); // default Stream timeout = 1000ms blocking Core 1!
  // main.cpp:58-60, 1615
  extern "C" void esp_brownout_init(void) {}
  WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG, 0);
  ```
- **Root Cause:** `%.14s` truncates by byte count rather than UTF-8 codepoint (garbling accented Vietnamese text even though `truncateUtf8ToWidth()` already exists at line 361). `Serial.readStringUntil('\n')` blocks Core 1 up to 1s on partial serial input. Permanently disabling the hardware brownout detector risks NVS/Flash corruption on voltage sags.
- **Concrete Fix (Post-Hardware Verification):** Reuse `truncateUtf8ToWidth()` at line 576; replace `readStringUntil` with a non-blocking char accumulator buffer in `loop()` (or `Serial.setTimeout(20)`); add a 470µF–1000µF decoupling capacitor on 3.3V/5V rail so BOD can be re-enabled safely (keep current BOD override until hardware power rail is verified).
- **Regression Test Idea (Post-HW):** Send `"Tôi cần bác sĩ khẩn cấp ngay"` to `/display` and verify footer summary contains valid UTF-8 with no replacement/corrupted glyph.

### [M-14] Firmware/Docs — Pinout Macro Duplication & Stale Documentation Contradictions
- **Location:** `firmware/src/main.cpp:36,89-93,821-838,943-945,1086-1088`, `firmware/include/config.h:9-65`, `docs/HARDWARE_SIGNCAM.md:224-226`
- **Evidence:**
  - `firmware/src/main.cpp` never `#include "config.h"` and redefines all pin macros under different names (`TFT_SCLK` vs `TFT_SCLK_PIN`, `I2S_SPK_DIN` vs `I2S_SPK_DOUT`, `CAM_D0_GPIO` vs `CAM_PIN_D0`).
  - `firmware/src/main.cpp:36` header comment lists wrong speaker pins (`DIN=21, BCLK=47, LRC=14` — those are TFT pins!) while code at lines 943–945 uses `DIN=1, BCLK=2, LRC=39`.
  - `docs/HARDWARE_SIGNCAM.md:224-226` (Section 8) still lists legacy pre-migration pins (`MOSI=35, SCLK=36, CS=37` and `BCLK=7, LRC=8, DIN=9`), contradicting Sections 2–3 (lines 53–63, 99–128) and the working firmware.
- **Concrete Fix (Post-Hardware Verification):** Make `firmware/include/config.h` the single compile-time source of truth (detailed in `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`) and update `docs/HARDWARE_SIGNCAM.md` Section 8 + `main.cpp` header comment.
- **Regression Test Idea (Phase 1):** Static verification script asserting pin numbers in `firmware/include/config.h`, `firmware/src/`, and `docs/HARDWARE_SIGNCAM.md` match identically.

---

## 5. LOW Findings (5)

### [L-01] Frontend/Hardware — `IoTTester` Hardcodes `i2sAudioOk = true` & Leaks Timers
- **Location:** `src/hardware/iotTester.js:54-60,75,116-121`
- **Evidence:** Line 75 sets `results.i2sAudioOk = true` unconditionally without checking audio hardware; line 54 `setTimeout(..., 1500)` is never cleared on early WS open/error; `simInterval` and `testIrPulse()` timeout lack a `destroy()` cleanup method.
- **Concrete Fix:** Clear WS timeout when `done` flips; check actual audio/bridge status or mark `i2sAudioOk: null` (untested) when standalone; add `destroy()`.
- **Regression Test Idea (Phase 1):** Vitest fake-timer test verifying `runFullDiagnostics()` clears its timeout when WS connects immediately.

### [L-02] Frontend/UI — `MobileControllerUI.destroy()` Leaves MJPEG Stream Active & Uses Global IDs
- **Location:** `src/ui/mobileControllerUI.js:88,135,219-221`
- **Evidence:** `destroy()` only runs `_unsubscribers` and does not set `this.streamImg.src = ''` (leaving an open HTTP MJPEG connection draining ESP32 bandwidth) or clear DOM; `_bindEvents()` queries `document.getElementById`/`document.querySelectorAll` globally instead of scoping to `this.container`.
- **Concrete Fix:** Clear `this.streamImg.src = ''` and `this.container.textContent = ''` in `destroy()`, and scope selectors to `this.container.querySelector(...)`.
- **Regression Test Idea (Phase 1):** Vitest test verifying `ui.destroy()` sets `streamImg.src === ''`.

### [L-03] Python/Bridge — `/status` Reports All Hardware `True` When Disconnected, Ambiguous `send_volume(1)`, Stale Dashboard Pinout
- **Location:** `scripts/esp32_bridge/http_handlers.py:517-531`, `scripts/esp32_bridge/serial_transport.py:152`, `scripts/esp32_bridge/dashboard.html:97,105`
- **Evidence:** `_handle_get_status()` hardcodes `camera_ok/speaker_ok/mic_ok/tft_ok: True` even if `self.state.ser is None`; `send_volume(1)` treats `1` (1%) as `1.0` (100%) due to `if raw_volume > 1.0`; `dashboard.html` displays outdated GPIOs (`21,47,14` for speaker; `12,11,10,9,14` for TFT).
- **Concrete Fix:** Compute `serial_connected = bool(self.state.ser and self.state.ser.is_open)` in `/status`; accept explicit `percent` vs `gain` or document `0–100` integer scale; update `dashboard.html` pin labels to match `HARDWARE_SIGNCAM.md`.
- **Regression Test Idea (Phase 1):** Pytest asserting `/status` reports `serial_ok: False` and `camera_ok: False` when `state.ser is None`.

### [L-04] Cloudflare Worker Proxy — Missing Defensive Response Headers & Minor Prompt Surface
- **Location:** `proxy/cloudflare-worker/worker.js:64-70,82-106`
- **Evidence:** `baseSecurityHeaders()` sets `Cache-Control: no-store` and `Pragma: no-cache`, omitting `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY`. `targetObject` (max 80 chars, quotes stripped) is interpolated into the system instruction rather than placed in a delimited user-data block.
- **Concrete Fix:** Add `'X-Content-Type-Options': 'nosniff'` and `'X-Frame-Options': 'DENY'` to `baseSecurityHeaders()`, and wrap `cleanTarget` with explicit untrusted-data framing in the prompt.
- **Regression Test Idea (Phase 1):** Worker test asserting response headers include `X-Content-Type-Options: nosniff`.

### [L-05] Firmware (READ-ONLY) — Dead/Ignored Parameters, Empty Stub & Monolithic 1,904-Line `main.cpp`
- **Location:** `firmware/src/main.cpp:257-259,623,992-997,1307`
- **Evidence:** `updateTftVolume(float vol)` is empty; `playBeepAudio(int freq_hz, int duration_ms)` ignores both parameters; `updateTftText(const char* title, const char* text)` ignores `title`; `statusHandler()` uses a tight 192-byte stack buffer; all 7 subsystems reside in a single 1,904-line `main.cpp`.
- **Concrete Fix (Post-Hardware Verification):** Execute the modular decomposition defined in `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md` after physical hardware bench verification of `FW 2026-12-14-VSL-V4-TFTBOT`.
- **Regression Test Idea (Post-HW):** PlatformIO compile + size comparison + 4-device hardware smoke checklist (detailed in `FIRMWARE_SPLIT_PLAN.md`).

---

## 6. Recommended Phase 1 Prioritization Order

1. **Immediate (Day 1 — CI + Critical Security):** Fix **C-01** (`.github/workflows/ci.yml:1`) & **H-01**; lock down Python bridge (**C-02**, **H-04**, **H-05**, **M-07**, **M-08**); patch all Frontend XSS (**C-03**, **C-04**).
2. **Short-Term (Day 2 — Android & Frontend Reliability/Perf):** Patch Android cleartext/origin checks (**H-02**, **H-03**, **M-11**); fix `ESP32Controller` (**H-06**), `SpeechPracticeEngine` O(N²) perf (**H-07**), `DomRegistry` dupes (**M-03**), `HearingDspEngine` / `tts.js` / `CameraManager` / `DeviceHub` / `TftAvatarStreamer` leaks & bugs (**M-01**, **M-02**, **M-04**, **M-05**, **M-06**).
3. **Post-Hardware Bench Gate (Firmware):** ONLY after physical ESP32-S3 bench confirmation of `FW 2026-12-14-VSL-V4-TFTBOT`, apply firmware fixes (**H-08**..**H-11**, **M-12**..**M-14**, **L-05**) alongside the incremental split in `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`.

---

# PART II — Dead Code, Duplicates, Unused Models & Dependencies Audit

# Phase 0 Audit — Dead Code, Duplicates & Dependencies (READ-ONLY)

> **Scope:** Read-only audit by `@ra-p0-dead-deps` (Board #172). No source, config, test, or package files were modified.
> **Standard Audit Grep Scope (Hard Rule #5):**
> `SCOPE = src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/`
> *(Note: `android/app/src/main/assets/public/` is gitignored — 0 tracked files — so `git grep` searches real source/config/doc trees cleanly without stale build noise. Root lockfile `package-lock.json` and snapshot `MANIFEST.json` are excluded only where explicitly noted in the command.)*

---

## Executive Summary (Concise Counts)

| Category | Audited Total | Unused / Dead / Duplicate Findings | Reclaimable Footprint (Backlog) |
|---|---:|---:|---:|
| `package.json` dependencies + devDependencies | 16 (10 + 6) | **2 unused** (`@wokwi/elements`, `kalidokit`), **1 script-only in `dependencies`** (`@pixiv/three-vrm`), **1 CLI in `dependencies`** (`@capacitor/cli`) | — (list only) |
| Web `src/` files (`.js/.mjs/.ts/.css`, excl. Python `src/khkt_signcam/`) | 230 | **2 completely unreferenced** (`src/data/visemes.js`, `src/ui/controllers/index.js`); **31 unreachable from prod entrypoints** (test/script-only or transitive dead); `src/iot/esp32Controller.js` & `src/vision/filters/frameQualityTypes.ts` **verified ACTIVE** | 33 files (2 zero-ref + 31 non-prod) |
| Key exported symbols in `src/` | all web exports | **89 exported symbols** with 0 external references (top 20 verified below) | — |
| Unused CSS `.class` selectors (4 stylesheets) | 960 unique classes | **78 unused classes** (`index.css`: 28, `brightTheme.css`: 23, `skeuomorphicDoodleTheme.css`: 24, `responsive.css`: 3); **0 unused `#id`** | 4 stylesheets |
| `public/models/` + `models/` | 22 files (72.56 MB) | **2 files with 0 repo refs** (`base.glb`, `signnet2_fp32.onnx.data`); **6 additional files unused by browser runtime** (`real_vsl_templates.json`, `base.vrm`, `signnet2_fp32.onnx`, `signnet_vsl_fp32.onnx`, `signnet_int8.onnx`, `visionnet_int8.onnx`) | **27.64 MB** per build (`public/`, `dist/`, AND Android APK) |
| Duplicate HTML entrypoints | 5 root HTML files | **`app.html` == `spa.html`** (byte-identical `143,589` bytes), **`landing.html`** (unbuilt legacy `14,024` bytes), **`app.html.bak`** (untracked `115,525` bytes) | 3 redundant HTML files |
| ORT WASM duplication (Q5) | `dist/` = 222.07 MB | **115.14 MB** ORT WASM in `dist/` & APK (`86.99 MB` in `ort-wasm/` + `28.15 MB` duplicate in `assets/`) | **86.94 MB** reclaimable (`28.15 MB` dup + `58.79 MB` unused variants) — **Backlog** |

---

## 1. `package.json` Dependencies & devDependencies Audit (LIST ONLY)

### 1.1 `dependencies` (10 packages)

| Package | Version | Status | Evidence / Exact Usage |
|---|---|---|---|
| `@wokwi/elements` *(in `devDependencies` — see 1.2)* | — | — | — |
| `kalidokit` | `^1.1.0` | **UNUSED (npm package)** | `src/avatar/humanoid/kalidokitSolver.js` is a standalone pure-math implementation (`KalidokitSolver`) with **0 imports** of the `kalidokit` npm package. Mentions in `docs/` and `src/avatar/` refer only to the custom local class/docs. |
| `@pixiv/three-vrm` | `^3.6.0` | **UNUSED IN RUNTIME (script-only, misplaced in `dependencies`)** | 0 imports in `src/` or `tests/`. Only imported in 1 offline generator script: `scripts/create-vrm-model.mjs:10` (`import { VRM } from '@pixiv/three-vrm'`). |
| `@capacitor/cli` | `^8.5.2` | **ACTIVE (CLI tool, misplaced in `dependencies`)** | Invoked via `npx cap sync android` in `scripts/build-apk.bat:17`, `scripts/build-apk.sh:15`, `docs/capacitor.md:44`. Should typically be in `devDependencies` (list only). |
| `@capacitor/android` | `^8.5.2` | **ACTIVE (Android native wrapper)** | Referenced by Gradle in `android/capacitor.settings.gradle:3` (`project(':capacitor-android').projectDir = new File('../node_modules/@capacitor/android/capacitor')`). |
| `@capacitor/core` | `^8.5.2` | **ACTIVE (Required peer dependency of `@capacitor/android`)** | No direct JS import in `src/`, but declared peer/runtime dependency of `@capacitor/android` (`^8.5.0`) and bundled by Capacitor bridge (`MainActivity.java:28-30`). **Do NOT remove.** |
| `@google/genai` | `^2.31.0` | **ACTIVE** | `src/infrastructure/gemini/geminiOrchestrator.js:10`, `vite.config.js:68`. |
| `@mediapipe/tasks-vision` | `^0.10.14` | **ACTIVE** | 7 references across `src/vision/*`, `scripts/copy-wasm.mjs:11`, `vite.config.js:67,81`. |
| `canvas-confetti` | `^1.9.4` | **ACTIVE** | `src/ui/effects/confettiCelebration.js:6`, `vite.config.js:69`. |
| `onnxruntime-web` | `^1.31.1` | **ACTIVE** | 9 references across `src/core/onnxRuntime.js:10`, `scripts/copy-wasm.mjs:28`, `vite.config.js:66`, tests/benchmarks. |
| `three` | `^0.186.1` | **ACTIVE** | 116 references across `src/avatar/**`, `src/speechTutor/mouth3d/**`, `vite.config.js:65`. |

### 1.2 `devDependencies` (6 packages)

| Package | Version | Status | Evidence / Exact Usage |
|---|---|---|---|
| `@wokwi/elements` | `^1.9.2` | **UNUSED (0 matches anywhere)** | Zero references to `@wokwi/elements` or `wokwi` anywhere outside `package.json` and `package-lock.json`. |
| `@axe-core/playwright` | `^4.14.1` | **ACTIVE** | `tests/e2e/a11y.spec.ts:2`. |
| `@playwright/test` | `^1.64.1` | **ACTIVE** | 53 references across `tests/e2e/**`, `playwright*.config.ts`. |
| `typescript` | `^5.6.3` | **ACTIVE (CLI binary `tsc`)** | Used by `package.json:12` (`"typecheck": "tsc -p tsconfig.typecheck.json"`) and `tsconfig.typecheck.json`. |
| `vite` | `^5.4.0` | **ACTIVE** | `package.json:7,9,10`, `vite.config.js:3` (168 matches). |
| `vitest` | `^2.1.9` | **ACTIVE** | `package.json:11`, `tests/**` (151 matches). |

### 1.3 Exact 0-Match Grep Proofs (Unused Dependencies)

```bash
# 1. @wokwi/elements — 0 matches across full audit scope (excluding package.json & package-lock.json)
git grep -n -F "@wokwi/elements" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!package.json" ":!package-lock.json" ":!MANIFEST.json"
# Result: exit=1, matches=0

# Case-insensitive check for any <wokwi-*> custom elements or references:
git grep -n -i -F "wokwi" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!package.json" ":!package-lock.json" ":!MANIFEST.json"
# Result: exit=1, matches=0

# 2. kalidokit — 0 actual package imports/requires across full audit scope
git grep -n -E "from ['\"]kalidokit|import\(['\"]kalidokit|require\(['\"]kalidokit" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!package.json" ":!package-lock.json" ":!MANIFEST.json"
# Result: exit=1, matches=0

# 3. @pixiv/three-vrm — 0 matches in src/, tests/, *.html, *.config.* (only 1 match in scripts/create-vrm-model.mjs:10)
git grep -n -F "@pixiv/three-vrm" -- src/ tests/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!package.json" ":!package-lock.json" ":!MANIFEST.json"
# Result: exit=1, matches=0
```

---

## 2. Dead Code Audit in `src/`

### 2.1 Files in `src/` Never Imported in Production

Full ESM/HTML/CSS reachability graph traced from `index.html`, `app.html`, and `spa.html` across all **230 web files** in `src/` (`.js`, `.mjs`, `.ts`, `.css`, excluding Python `src/khkt_signcam/`):
- **196** files are reachable from production entrypoints (including `src/iot/esp32Controller.js` and `src/vision/filters/frameQualityTypes.ts` — verified active below).
- **2** files have **0 imports anywhere** (neither prod, nor tests, nor scripts).
- **31** files have **0 production imports** (imported only by unit/integration tests, offline scripts, or other dead files).

#### A. Completely Unreferenced Files (0 Prod, 0 Test, 0 Script Imports — 2 Files)

1. **`src/data/visemes.js`** (76 lines; exports `VIETNAMESE_VISEMES`)
   - Only mentioned in `src/data/README.md:17`. Never imported by any JS/TS/HTML/test/script.
   - Exact 0-match proof:
     ```bash
     git grep -n -F "visemes.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json" ":!src/data/README.md"
     # Result: exit=1, matches=0

     git grep -n -w "VIETNAMESE_VISEMES" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!src/data/visemes.js" ":!MANIFEST.json"
     # Result: exit=1, matches=0
     ```

2. **`src/ui/controllers/index.js`** (10 lines; barrel re-exporting 6 controllers)
   - Never imported anywhere in the entire repository (all callers import individual controllers directly).
   - Exact 0-match proof:
     ```bash
     git grep -n -F "controllers/index" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json"
     # Result: exit=1, matches=0
     ```

#### B. Unreachable from Production Entrypoints (0 Prod Imports — Test/Script-Only or Transitive Dead — 31 Files)

| File | Incoming Prod Imports | Only Referenced By | Notes |
|---|---:|---|---|
| `src/data/realVslTemplates.js` | **0** | `tests/unit/sign-recognition/realVslTemplates.test.js`, `scripts/generate-coverage-matrix.mjs` (raw text read) | Legacy loader for corrupted 16.42 MB `real_vsl_templates.json`; superseded by `DatasetStore.loadRealVslTemplates()` loading `vsl_clean_templates.json`. Comment-only mention in `src/data/vslLabelMap.js:3`. |
| `src/ui/render/signAvatar.js` | **0** | 6 test files (`curriculumPoses`, `newFeaturesV2`, `signAvatarWrapperResolve`, `learningUxIntegration`, `signAvatarSpeed`, `vslCorpusLessons`) | Legacy 2D/wrapper avatar renderer superseded by `src/avatar/threeAvatarRenderer.js`. |
| `src/data/signLibrary.js` | **0** *(only imported by unreachable `signAvatar.js`)* | `src/ui/render/signAvatar.js:12`, `tests/integration/curriculumPoses.test.js:4`, `tests/unit/curriculum/vslCorpusLessons.test.js:12` | Transitive dead in production bundle; pose data for `threeAvatarRenderer` lives in `src/avatar/poses/` + `vsl_robot_motion_library.json`. |
| `src/domains/blind-assist/essentialVisionInference.js` | **0** | `tests/unit/blind-assist/essentialVisionInference.test.js` | Sole JS consumer of `public/models/visionnet_int8.onnx`. Never wired into `BlindModeController` or `lazySubsystemLoader.js`. |
| `src/audio/speechSpeaker.js` | **0** | `tests/integration/integrationConflictStress.test.js`, `tests/unit/audio-dsp/speechSpamGuard.test.js` | Superseded by `src/audio/tts.js`. |
| `src/audio/infantCryNeedClassifier.js` | **0** | `tests/unit/audio-dsp/infantCryNeedClassifier.test.js`, `src/khkt_signcam/models/train_donate_a_cry.py` | Generated JS classifier never wired into `AcousticGuardian` / UI runtime. |
| `src/audio/vietnameseToneClassifier.js` | **0** | `tests/unit/audio-dsp/vietnameseToneClassifier.test.js`, `src/khkt_signcam/models/train_vietnamese_tone.py` | Generated JS classifier never wired into `SpeechTutorController` runtime. |
| `src/avatar/humanoid/humanoidRig.js` | **0** | `tests/unit/avatar/humanoidRig.test.js` | Unused in production Three.js rig (`src/avatar/rig/`). |
| `src/blind/acousticEcholocation.js` | **0** | `tests/unit/blind-assist/acousticEcholocation.test.js` | Never wired into `MobilityAssistant` / `BlindModeController`. |
| `src/blind/tactileVocoder.js` | **0** | `tests/unit/audio-dsp/tactileVocoder.test.js` | Never wired into runtime. |
| `src/blind/vietnameseCurrencyClassifier.js` | **0** | `tests/unit/blind-assist/vietnameseCurrencyClassifier.test.js`, `train_currency_classifier.py` | Never wired into `currencyDetector.js` / `BlindModeController`. |
| `src/blind/motion/index.js` | **0** | `tests/blindFocusModeIntegration.test.js`, `tests/egoMotionGuard.test.js` | Test-only barrel; prod imports subfiles directly. |
| `src/blind/speech/index.js` | **0** | `tests/voiceGovernor.test.js` | Test-only barrel; prod imports subfiles directly. |
| `src/speechTutor/curriculum/index.js` | **0** | `tests/speechCurriculumExtended.test.js` | Test-only barrel; prod imports subfiles directly. |
| `src/environment/environmentMonitor.js` | **0** | `tests/unit/environment/environmentMonitor.test.js` | Never wired into `src/main.js` or controllers. |
| `src/infrastructure/gemini/multimodalFusionCoordinator.js` | **0** | `tests/unit/infrastructure/multimodalFusionCoordinator.test.js` | Never wired into `geminiOrchestrator.js` or controllers. |
| `src/recognition/aslFingerspellingClassifier.js` | **0** | `tests/unit/sign-recognition/aslFingerspellingClassifier.test.js`, `train_asl_fingerspelling.py` | Generated Random Forest JS classifier never wired into recognition pipeline. |
| `src/recognition/internationalSignClassifier.js` | **0** | `tests/unit/sign-recognition/internationalSignClassifier.test.js`, `train_insing1_sign.py` | Generated JS classifier never wired into recognition pipeline. |
| `src/recognition/features/wristCentricNormalizer.js` | **0** | `tests/unit/sign-recognition/wristNormalizer.test.js` | Unused by runtime feature extractors (`povFeatures.js`, `observerFeatures.js`). |
| `src/recognition/normalization/rotationInvariant.js` | **0** | `tests/unit/recognition/normalization/rotationInvariant.test.js` | Unused by runtime pipeline. |
| `src/recognition/normalization/scaleInvariant.js` | **0** | `tests/unit/recognition/normalization/scaleInvariant.test.js` | Unused by runtime pipeline. |
| `src/recognition/evaluation/qualityGate{1,2,3,4}.ts`, `qualityGateRunner.ts`, `qualityGates.ts` (**6 files**) | **0** | `tests/unit/evaluation/qualityGates.test.js`, `qualityGateRunner.test.js`, `avatarPoseDivergence.test.js` | Offline/test-only evaluation harness (`qualityGates.ts` is imported only by `qualityGate{1..4}.ts` and `qualityGateRunner.ts`). |
| `src/ui/render/airflowVisualizer.js` | **0** | `tests/unit/speech-tutor/airflowSimulator.test.js` | Never wired into `SpeechTutorController`. |
| `src/vision/retinexEnhancer.js` | **0** | `tests/integration/adversarialHardening.test.js`, `nextGenAlgorithms.test.js` | Never wired into `cameraManager` / vision pipeline. |
| `src/vision/smoothing.js` | **0** | `tests/unit/ui-utils/smoother.test.js` | Superseded by `src/vision/filters/oneEuroFilter.ts`. |
| `src/workers/renderWorker.js` | **0** | `tests/integration/adversarialHardening.test.js`, `nextGenAlgorithms.test.js` | Never instantiated via `new Worker(...)` in prod (`src/workers/README.md:12` confirms). |

Exact 0-prod-import proof for key spotlight files (`realVslTemplates.js`, `signAvatar.js`, `signLibrary.js`):
```bash
git grep -n -E "(import|export).*realVslTemplates" -- src/ "*.html" "*.config.*" proxy/ firmware/ android/ .github/
# Result: exit=1, matches=0

git grep -n -E "(import|export).*signAvatar\.js" -- src/ "*.html" "*.config.*" proxy/ firmware/ android/ .github/
# Result: exit=1, matches=0

git grep -n -E "(import|export).*signLibrary\.js" -- src/ "*.html" "*.config.*" proxy/ firmware/ android/ .github/ ":!src/ui/render/signAvatar.js"
# Result: exit=1, matches=0
```

#### C. Explicitly Checked & Verified ACTIVE (Not Dead)

- **`src/iot/esp32Controller.js`** — **ACTIVE.** Reachable via `app.html` → `src/main.js` → `src/ui/controllers/SettingsController.js:7` (`import { MobileControllerUI } from '../mobileControllerUI.js'`) → `src/ui/mobileControllerUI.js:9` (`import { esp32, ESP32Status, ESP32Controller } from '../iot/esp32Controller.js'`).
- **`src/vision/filters/frameQualityTypes.ts`** — **ACTIVE.** Imported by `src/vision/filters/frameQualityChecker.ts:5` using TS-ESM `.js` specifier (`import { FrameQualityConfig, DEFAULT_FRAME_QUALITY_CONFIG } from './frameQualityTypes.js'`).

---

### 2.2 Key Exported Symbols Never Imported or Called Anywhere

Static symbol scan across all web `src/` modules found **89 exported symbols** with 0 external references across `src/`, `tests/`, `scripts/`, and `*.html`. Below are the **top 20 verified unused exported symbols** (functions, singletons, schemas, and data tables in active or legacy modules), each verified with 0 external matches via `git grep -n -w <symbol> -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!<declaring_file>" ":!MANIFEST.json"`:

| Declaring File | Unused Exported Symbol | Proof (`git grep -w` outside declaring file) |
|---|---|---|
| `src/audio/audioContextManager.js` | `unlockAudioContext` | `0` external matches |
| `src/audio/audioContextManager.js` | `SharedAudioContextManager` | `0` code matches (`src/audio/README.md` only) |
| `src/audio/tts.js` | `getEsp32WsTextSender` | `0` external matches |
| `src/avatar/motion/vslMotionLibrary.js` | `sampleMotionClip`, `applyMotionFrameToRig` | `0` external matches each |
| `src/avatar/rig/organicHumanoidBuilder.js` | `createOrganicHumanoidMaterials` | `0` external matches |
| `src/blind/audioDescription.js` | `BLIND_LESSONS` | `0` external matches |
| `src/conversation/vietnameseToSignParser.js` | `reorderClauseToVslGloss` | `0` external matches |
| `src/core/lifecycle/TabLifecycleManager.js` | `tabLifecycleManager` | `0` external matches |
| `src/data/defaultDataset.js` | `generateRealisticVariants` *(+ `createSyntheticFrame`, `FINGERSPELLING_DEFINITIONS`, `ALL_GESTURE_DEFINITIONS`, `generateGestureSequence`)* | `0` external matches |
| `src/data/realVslTemplates.js` | `clearRealVslTemplatesCache` | `0` external matches |
| `src/data/visemes.js` | `VIETNAMESE_VISEMES` | `0` external matches |
| `src/hardware/protocol.js` | `parseMessage` | `0` external matches |
| `src/i18n/index.js` | `onLanguageChange` | `0` external matches |
| `src/infrastructure/gemini/geminiOrchestrator.js` | `VSL_TRANSLATION_SCHEMA` | `0` external matches |
| `src/learning/vslQuizEngine.js` | `QUIZ_QUESTIONS` | `0` external matches |
| `src/recognition/clusters/handShapeCluster.js` | `classifyHandPointsShape` | `0` external matches |
| `src/router/routes.js` | `isLegacyPath` *(+ `LANDING_PATH`, `MODE_ROUTES`, `PATH_TO_MODE`)* | `0` external matches |
| `src/speechTutor/gestureEvaluator.js` | `applyCalibrationCurve` | `0` external matches |
| `src/ui/controllers/BlindModeController.js` | `parseGeminiLiveVoiceTrigger` | `0` external matches |

Exact reproducible proof pattern (verified exit=1 / 0 external matches for every symbol above):
```bash
git grep -n -w "unlockAudioContext" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!src/audio/audioContextManager.js" ":!MANIFEST.json"
# Result: exit=1, matches=0
# (Same pattern verified for all 20 symbols in table above; only SharedAudioContextManager has a doc-only hit in src/audio/README.md.)
```

---

### 2.3 Unused CSS Selectors (4 Stylesheets)

All 4 CSS files in `src/` were parsed for unique `#id` and `.class` selectors and cross-checked against all HTML (`index.html`, `app.html`, `spa.html`, `landing.html`), JS/TS (`src/**`, `tests/**`), and dynamic template strings.
- **Dynamic-class false-positive guard:** `.cue-breathCue`, `.cue-tactileCue`, and `.cue-commonMistake` WERE excluded from the unused list because `src/ui/controllers/SpeechTutorController.js:1364` builds them dynamically via ``card.className = `speech-cue-card cue-${cue.key}`;``.
- **Result summary:** **0 unused `#id` selectors** across all 4 stylesheets; **78 unused `.class` occurrences** (many legacy pre-redesign classes shared across `index.css`, `brightTheme.css`, and `skeuomorphicDoodleTheme.css`).

| Stylesheet | Size | Unique `#id` (Unused) | Unique `.class` (Unused) | Verified Unused Legacy Selectors (Sample) |
|---|---:|---:|---:|---|
| `src/styles/index.css` | 71.2 KB | 22 (0) | 336 (**26** real; 28 raw minus 2 dynamic `.cue-*`) | `.app-header` (L151), `.brand-section` (L167), `.brand-text` (L185), `.badge-khkt` (L205), `.mode-segmented-bar` (L211), `.telemetry-group` (L253), `.nav-pill-badge` (L1873), `.sidebar-font-scaler` (L1922), `.font-scaler-label` (L1931), `.font-btns-group` (L1936), `.profile-coins` (L2007), `.font-xl` (L2079/L2101), `.speech-tutor-grid` (L2489), `.transition-locked` (L2985), `.transition-shield-backdrop` (L3007), `.transition-shield-card` (L3016), `.shield-pulse-ring` (L3037), `.shield-icon` (L3055), `.shield-title` (L3060), `.shield-subtitle` (L3067), `.shield-countdown-wrap` (L3074), `.shield-progress-track` (L3084), `.shield-progress-bar` (L3093), `.shield-tip` (L3100), `.icon-emerald` (L1849), `.icon-indigo` (L1850) |
| `src/ui/themes/brightTheme.css` | 16.5 KB | 21 (0) | 65 (**23**) | `.app-header` (L113), `.logo-pill` (L119), `.glass-panel`, `.workspace-card`, `.bento-card`, `.radar-card`, `.voiceover-box`, `.obstacle-threat-card` (L135), `.btn-primary` (L153), `.btn-glass` (L173), `.nav-segmented` (L191), `.nav-item` (L198), `.tutor-gauge-circle` (L212), `.metric-pill`, `.guide-step-card` (L219), `.mode-segmented-bar` (L245), `.mode-label` (L271), `.brand-text`, `.lesson-title-display` (L285), `.hud-title`, `.instruction-text`, `.card-header-title` (L294), `.sidebar-font-scaler` (L438) |
| `src/ui/themes/skeuomorphicDoodleTheme.css` | 128.9 KB | 32 (0) | 343 (**21** real; 24 raw minus 3 dynamic `.cue-*`) | `.btn-primary` (L170), `.doodle-border` (L238), `.doodle-border-subtle` (L242), `.doodle-sticker-badge` (L248), `.nav-pill-badge` (L341), `.workspace-card`, `.glass-panel`, `.bento-card`, `.radar-card`, `.voiceover-box` (L545), `.quick-speech-chip`, `.quick-reply-btn` (L597), `.tutor-gauge-circle` (L622), `.guide-step-card` (L626), `.obstacle-threat-card` (L648), `.modal-dialog` (L657), `.modal-header` (L664), `.toast-notification` (L669), `.card-screw-bl` (L699), `.card-screw-br` (L700), `.profile-coins` (L1547) |
| `src/ui/themes/responsive.css` | 43.9 KB | 129 (0) | 216 (**3**) | `.card-screw-bl` (L594), `.card-screw-br` (L594), `.mobile-nav-badge-hot` (L823 — only in old E2E JSON snapshots `tests/e2e/artifacts/phase0-cells/*.json`, 0 hits in HTML/JS) |

Exact 0-match grep proof (all 40 sampled unused selectors verified 0 hits outside `*.css` and stale E2E artifact JSONs):
```bash
# Example verified across full audit scope (excluding *.css, MANIFEST.json, and tests/e2e/artifacts/**):
for cls in app-header brand-section brand-text badge-khkt mode-segmented-bar telemetry-group \
           nav-pill-badge sidebar-font-scaler font-scaler-label font-btns-group profile-coins \
           font-xl speech-tutor-grid transition-locked transition-shield-backdrop \
           transition-shield-card shield-pulse-ring doodle-border doodle-sticker-badge \
           workspace-card glass-panel bento-card radar-card voiceover-box obstacle-threat-card \
           tutor-gauge-circle guide-step-card modal-dialog toast-notification card-screw-bl \
           card-screw-br logo-pill btn-glass nav-segmented quick-speech-chip quick-reply-btn \
           lesson-title-display hud-title card-header-title mobile-nav-badge-hot; do
  git grep -n -F "$cls" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!*.css" ":!MANIFEST.json" ":!tests/e2e/artifacts/**"
done
# Result: exit=1, matches=0 for ALL 40 selectors above.
```
*(Note: `app.html:40` uses `.mode-transition-shield` — active — while `.transition-shield-backdrop`, `.transition-shield-card`, `.shield-*`, and `.transition-locked` in `src/styles/index.css:2985-3105` are orphaned CSS for an old modal shield that is never rendered by JS.)*

---

## 3. `public/models/` & `models/` Complete Audit

Total on disk: **21 files in `public/models/` = 72.55 MB** (copied verbatim to `dist/models/` = 72.55 MB AND `android/app/src/main/assets/public/models/` = 72.55 MB) + **1 file in `models/` = 0.0080 MB**.

### 3.1 Full Inventory & Reference Matrix

| File | Size (MB) | Runtime Web Status | Exact References (excl. `MANIFEST.json` & gitignored `android/app/src/main/assets/public/`) |
|---|---:|---|---|
| `public/models/real_vsl_templates.json` | **16.4154** | **UNUSED (EXPLICITLY REFUSED)** | `src/data/datasetStore.js:169,174` (*refuses to load corrupted FaceMesh data*), unreachable `src/data/realVslTemplates.js:20,32`, `public/models/vsl_clean_templates.json:1` (`replaces` metadata), `models/model_registry.json:61`, `src/khkt_signcam/data/build_clean_templates.py`, tests (`test_vsl_v4_phase3.py`, `vslDirAV4.test.js`). |
| `public/models/efficientdet_lite0.tflite` | 13.1959 | **ACTIVE** | `src/blind/detector/InfraredObjectDetector.js`, `docs/plans/2026-11-10-*.md`. |
| `public/models/gesture_recognizer.task` | 7.9855 | **ACTIVE** | `src/config/constants.js`, `scripts/verify-release-packages.mjs`, `docs/plans/2026-11-10-*.md`. |
| `public/models/hand_landmarker.task` | 7.4569 | **ACTIVE** | `src/config/constants.js`, `src/vision/handEngine.js`, `src/khkt_signcam/data/*`, `scripts/run-devtools-audit.mjs`, `scripts/verify-release-packages.mjs`. |
| `public/models/pose_landmarker.task` | 5.5101 | **ACTIVE** | `src/config/constants.js`, `src/vision/poseEngine.js`, `src/khkt_signcam/data/*`, `scripts/verify-release-packages.mjs`. |
| `public/models/avatar/vrm/base.glb` | **3.5991** | **UNUSED (0 REFS + DUPLICATE)** | **0 references anywhere in repo.** Byte-identical to `base.vrm` (`3,773,916` bytes, `SHA-256: a1e3b04de97b11de564ce6e53b95f02954a297f0008183ac63a4f5974f6b32d8`). |
| `public/models/avatar/vrm/base.vrm` | **3.5991** | **UNUSED IN RUNTIME** | **0 references in `src/`, `tests/`, `*.html`.** Only in 3 offline scripts (`scripts/create-vrm-model.mjs:17,190`, `scripts/download-vrm-model.mjs:16`, `scripts/write-vrm-part1.js:75`). `VRMAvatarEngine.js` does not exist in `src/`. |
| `public/models/face_landmarker.task` | 3.5845 | **ACTIVE** | `src/config/constants.js`, `src/khkt_signcam/data/*`, `scripts/verify-release-packages.mjs`. |
| `public/models/signnet2_fp32.onnx.data` | **2.6142** | **UNUSED (0 REFS)** | **0 string references anywhere in repo** (external tensor payload for unused `signnet2_fp32.onnx`). |
| `public/models/vsl_clean_templates.json` | 2.2516 | **ACTIVE** | `src/data/datasetStore.js`, `src/recognition/dtwClassifier.js`, `src/khkt_signcam/data/build_clean_templates.py`, tests & bench. |
| `public/models/signnet2_int8.onnx` | 2.0962 | **ACTIVE (opt-in flag)** | `src/domains/sign-recognition/signNetInference.js:142` (behind `localStorage.getItem('signnet2_enabled') === 'true'`), `vsl_onnx_exporter.py`, tests. |
| `public/models/vsl_robot_motion_library.json` | 1.5448 | **ACTIVE** | `src/avatar/motion/vslMotionLibrary.js`, `src/avatar/poses/poseKeyResolver.js`, `src/conversation/vietnameseToSignParser.js`, tests & bench. |
| `public/models/signnet_vsl_fp32.onnx` | **1.0534** | **UNUSED IN RUNTIME** | **0 JS loads in `src/`.** Only referenced in Python trainers/exporters (`finetune_online_vsl.py`, `train_signnet_v4.py`, `vsl_onnx_exporter.py`), `signnet_vsl_manifest.json:85`, `models/model_registry.json:156`, and tests (`vslDirAV4.test.js`, `test_vsl_v4_phase3.py`). |
| `public/models/lesson_templates.json` | 0.5772 | **ACTIVE** | `src/speechTutor/scoring/lessonGestureProfiles.js`, `src/khkt_signcam/data/vsl_motion_library_builder.py`, `tests/gestureEvaluatorCalibration.test.js`. |
| `public/models/mouthnet_int8.onnx` | 0.3116 | **ACTIVE** | `src/domains/speech-tutor/mouthShapeInference.js`, Python trainers/bench. |
| `public/models/signnet_int8.onnx` | **0.3001** | **UNUSED IN RUNTIME (DEPRECATED)** | Explicitly rejected as default in `src/domains/sign-recognition/signNetInference.js:139-140` (*"NEVER the corrupted FaceMesh legacy `/models/signnet_int8.onnx`"*). Referenced only in legacy checks, tests, and benchmarks. |
| `public/models/signnet_vsl_int8.onnx` | 0.2845 | **ACTIVE (DEFAULT)** | `src/domains/sign-recognition/signNetInference.js:8` (`DEFAULT_CLEAN_MODEL_PATH`), trainers, tests, bench. |
| `public/models/audionet_int8.onnx` | 0.1094 | **ACTIVE** | `src/domains/audio-dsp/audioMelInference.js`, Python trainers/bench. |
| `public/models/visionnet_int8.onnx` | **0.0417** | **UNUSED IN RUNTIME (DEAD CALLER)** | Only JS ref is unreachable `src/domains/blind-assist/essentialVisionInference.js` (0 prod imports); plus Python trainers/bench. |
| `public/models/signnet2_fp32.onnx` | **0.0187** | **UNUSED IN RUNTIME** | **0 JS refs in `src/`.** Only `vsl_onnx_exporter.py:30`, `test_onnx_export_and_quantization.py:22`, `docs/plans/PLAN_ML_TEXTBOOK_VSL_TRANSLATION.md:455`. |
| `public/models/signnet_vsl_manifest.json` | 0.0036 | **ACTIVE (DEFAULT)** | `src/domains/sign-recognition/signNetInference.js:9` (`DEFAULT_CLEAN_MANIFEST_PATH`), trainers, tests, bench. |
| `models/model_registry.json` | 0.0080 | **ACTIVE (Metadata / Release)** | `tests/unit/ui-utils/ccdsStructure.test.js`, `scripts/release-components.json`, `scripts/verify-release-packages.mjs`, docs. |

**Total non-runtime / unused model payload shipped in `public/models/` (and duplicated into `dist/models/` & Android APK):**
`16.4154 + 3.5991 + 3.5991 + 2.6142 + 1.0534 + 0.3001 + 0.0417 + 0.0187` = **27.6417 MB** (38.1% of `public/models/`).

### 3.2 Exact 0-Match Grep Proofs (Unused Models)

```bash
# 1. base.glb — 0 matches across entire audit scope
git grep -n -F "base.glb" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json"
# Result: exit=1, matches=0

# 2. base.vrm — 0 matches in src/, tests/, proxy/, firmware/, android/, *.html, *.json, *.config.*, .github/, docs/
# (Only 4 matches in offline scripts: scripts/create-vrm-model.mjs, scripts/download-vrm-model.mjs, scripts/write-vrm-part1.js)
git grep -n -F "base.vrm" -- src/ tests/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json"
# Result: exit=1, matches=0

# 3. signnet2_fp32.onnx.data — 0 matches across entire audit scope
git grep -n -F "signnet2_fp32.onnx.data" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json"
# Result: exit=1, matches=0

# 4. signnet2_fp32.onnx — 0 matches in web src/ (excluding Python src/khkt_signcam/)
git grep -n -F "signnet2_fp32.onnx" -- src/ "*.html" "*.config.*" ":!src/khkt_signcam/**"
# Result: exit=1, matches=0

# 5. signnet_vsl_fp32.onnx — 0 matches in web src/ (excluding Python src/khkt_signcam/)
git grep -n -F "signnet_vsl_fp32.onnx" -- src/ "*.html" "*.config.*" ":!src/khkt_signcam/**"
# Result: exit=1, matches=0
```

---

## 4. Duplicates Audit

### 4.1 HTML Entrypoints: `app.html` vs `spa.html` vs `landing.html` vs `app.html.bak`

| File | Bytes | SHA-256 | Git Tracked | Status |
|---|---:|---|---|---|
| `index.html` | `85,365` | `48bc271b7b98177a06a301bafc5a4d4737be893250582e20af4374f84f4f363d` | Yes | **ACTIVE** — Production landing page (`vite.config.js:59`), links to `./app.html`. |
| `app.html` | `143,589` | `8a3bec8732e39d64de60a852e8f6ba8edd7ccb03d365478e32b16823604ef5f2` | Yes | **ACTIVE** — Canonical Studio SPA (`vite.config.js:33-34,60`, `firebase.json:14,18,22,26`). |
| `spa.html` | `143,589` | `8a3bec8732e39d64de60a852e8f6ba8edd7ccb03d365478e32b16823604ef5f2` | Yes | **BYTE-FOR-BYTE DUPLICATE OF `app.html`.** |
| `landing.html` | `14,024` | `ca44977b506ce7c24870abcb41d2330d8b3ba8ef06d18890925a78af834cc120` | Yes | **LEGACY UNBUILT LANDING PAGE** — Not in `vite.config.js` inputs, not in `firebase.json`. |
| `app.html.bak` | `115,525` | `e8b2c4a075aaf3b4929e647011f22077bd59be58ddaead223aa85168d464c2ac` | **No** (untracked) | **STALE BACKUP** — 0 references anywhere in repo. |

#### Exact References Breaking-Risk Check Before Deduplicating HTML:
- **`spa.html`:** Both `vite.config.js:34` (`else if (url === '/spa' || url.startsWith('/spa/')) req.url = '/app.html'`) and `firebase.json:13-19` (`/spa` & `/spa/**` → `/app.html`) **already route `/spa` to `/app.html`!** However, **`spa.html` CANNOT be deleted blindly** without updating these 4 coupled files:
  1. `vite.config.js:61` (`rollupOptions.input.spa = resolve(__dirname, 'spa.html')`)
  2. `tests/curriculumVideoIntegrity.test.js:279` (`for (const htmlName of ['index.html', 'app.html', 'spa.html'])`)
  3. `scripts/run-devtools-audit.mjs:95,194` (reads `spa.html` and checks `dist/spa.html`)
  4. `scripts/release-components.json:20` & `MANIFEST.json:149` (packaging manifest includes `spa.html`)
- **`landing.html`:** Not built by Vite (`vite.config.js:58-62` only has `main: index.html`, `app: app.html`, `spa: spa.html`). Referenced **ONLY** in:
  - `scripts/release-components.json:20` (`"index.html", "app.html", "spa.html", "landing.html", ...`)
  - `MANIFEST.json:94`
  - Exact 0-match proof outside those 2 manifest files:
    ```bash
    git grep -n -F "landing.html" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!scripts/release-components.json" ":!MANIFEST.json"
    # Result: exit=1, matches=0
    ```
- **`app.html.bak`:** Untracked stale backup, 0 references across entire audit scope:
  ```bash
  git grep -n -F "app.html.bak" -- src/ tests/ scripts/ proxy/ firmware/ android/ "*.html" "*.json" "*.config.*" .github/ docs/ ":!MANIFEST.json"
  # Result: exit=1, matches=0
  ```

---

### 4.2 ORT WASM Duplication (Q5) — Full Root Cause & Deduplication Assessment

#### Measured Footprint on Disk

| Location | Files | Size (MB) | Notes |
|---|---:|---:|---|
| `public/ort-wasm/` | 8 (`asyncify`, `jsep`, `jspi`, plain `simd-threaded` — `.wasm` + `.mjs`) | **86.99 MB** | Copied by `scripts/copy-wasm.mjs:28-34` (`f.startsWith('ort-wasm-')`). |
| `dist/ort-wasm/` | 8 (copied verbatim from `public/ort-wasm/`) | **86.99 MB** | Served at `/ort-wasm/` by `src/core/onnxRuntime.js:17`. |
| `dist/assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm` | 1 | **28.15 MB** | **Byte-identical duplicate** (`29,520,971` bytes) of `dist/ort-wasm/ort-wasm-simd-threaded.jsep.wasm`! Emitted by Rollup/Vite from `ort.bundle.min.mjs`. |
| `android/app/src/main/assets/public/ort-wasm/` | 8 | **86.99 MB** | Synced from `dist/` by `npx cap sync android`. |
| `android/app/src/main/assets/public/assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm` | 1 | **28.15 MB** | Synced duplicate from `dist/assets/` into APK! |
| **Total ORT WASM in `dist/` (and in Android APK assets)** | **9** | **115.14 MB** | Out of **222.07 MB** total `dist/` (= **51.8%** of entire build & APK!). |

*(For reference, MediaPipe WASM in `public/wasm/` / `dist/wasm/` is 4 files = 21.25 MB, with no duplicate in `dist/assets/`.)*

#### Exact Technical Root Cause
1. **Why 4 variants (86.99 MB) are in `public/ort-wasm/`:**
   `scripts/copy-wasm.mjs:32` uses `readdirSync(ortSrc).filter((f) => f.startsWith('ort-wasm-'))`, copying all 8 files. However, inspecting `node_modules/onnxruntime-web/dist/ort.bundle.min.mjs` and `ort.min.mjs` proves that importing `'onnxruntime-web'` (the `"."` export) **only ever references `ort-wasm-simd-threaded.jsep.mjs` and `ort-wasm-simd-threaded.jsep.wasm` (28.20 MB)**. The other 3 WASM builds (`asyncify` 27.42 MB, `jspi` 17.09 MB, plain `simd-threaded` 14.16 MB + their `.mjs` = **58.79 MB**) are unused by the default export.
2. **Why `dist/assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm` (28.15 MB) ALSO exists:**
   In `node_modules/onnxruntime-web/package.json:79-82`:
   ```json
   "import": {
     "onnxruntime-web-use-extern-wasm": "./dist/ort.min.mjs",
     "default": "./dist/ort.bundle.min.mjs"
   }
   ```
   Because `vite.config.js` does not set `resolve.conditions: ['onnxruntime-web-use-extern-wasm']`, Vite bundles `ort.bundle.min.mjs` into `dist/assets/vendor-onnx-*.js`. That file contains `new URL("ort-wasm-simd-threaded.jsep.wasm", import.meta.url)`, so Rollup emits the 28.15 MB `.wasm` asset into `dist/assets/` — **even though `src/core/onnxRuntime.js:17` overrides `ort.env.wasm.wasmPaths = '/ort-wasm/'` at runtime**, making the `dist/assets/` copy completely dead!

#### Q5 Verdict: Can `wasmPaths` Safely Deduplicate Across Dev, Build, AND Android APK?

**Verdict: BELONGS IN BACKLOG (as a dedicated, 3-target-verified optimization ticket — DO NOT hot-patch in Phase 0/1).**

Rationale & Staged Strategy for Backlog:
- **Stage 1 (Low-risk, saves 58.79 MB across `public/`, `dist/`, Firebase Hosting, AND Android APK):**
  Narrow `scripts/copy-wasm.mjs:32` to copy ONLY `ort-wasm-simd-threaded.jsep.mjs` and `ort-wasm-simd-threaded.jsep.wasm` (verified as the sole files referenced by both `ort.bundle.min.mjs` and `ort.min.mjs`). Keep `ort.env.wasm.wasmPaths = '/ort-wasm/'` and `vite.config.js`'s `ortWasmStatic()` middleware unchanged.
- **Stage 2 (Medium-risk, saves the remaining 28.15 MB duplicate in `dist/assets/` AND Android APK — total 86.94 MB saved):**
  Add `resolve: { conditions: ['onnxruntime-web-use-extern-wasm'] }` in `vite.config.js` (so Vite resolves `onnxruntime-web` to `dist/ort.min.mjs`, which has no `new URL("*.wasm", import.meta.url)` asset reference).
- **Why Backlog (Mandatory 3-Target Verification Gate):**
  `src/core/onnxRuntime.js:19-20` enables `ort.env.wasm.proxy = true` (spawning `ort-wasm-proxy-worker`). Switching from `ort.bundle.min.mjs` to `ort.min.mjs` changes how the worker + JSEP `.mjs` glue are loaded across:
  1. **`vite dev`** (relies on `ortWasmStatic()` middleware in `vite.config.js:8-27` serving `/ort-wasm/*.mjs` with `text/javascript` and avoiding Vite's `/public` import block),
  2. **`vite build` + Firebase Hosting** (with `Cross-Origin-Opener-Policy: same-origin-allow-popups` in `firebase.json:61`), and
  3. **Capacitor Android APK** (Android WebView `CapacitorAssetLoader` serving `/ort-wasm/*.mjs` + `.wasm` inside a Web Worker under `https://localhost`).
  Therefore, deduplicating ORT WASM **can** safely work across all 3 targets via `wasmPaths = '/ort-wasm/'` + `onnxruntime-web-use-extern-wasm` + narrowed `copy-wasm.mjs`, **only once verified end-to-end on dev, prod preview/Hosting, and physical Android APK**.

---

## 5. Summary Backlog Candidates (Actionable Priority Order, Not Executed)

1. **[P1 — 86.94 MB savings in `dist/` & APK]** ORT WASM deduplication (Q5): Stage 1 narrow `scripts/copy-wasm.mjs` to `jsep.{mjs,wasm}` (-58.79 MB); Stage 2 `onnxruntime-web-use-extern-wasm` condition in `vite.config.js` (-28.15 MB) with 3-target E2E verification (dev + prod + Android APK).
2. **[P1 — 27.64 MB savings in `public/`, `dist/` & APK]** Relocate/archive unused runtime models out of `public/models/`: `real_vsl_templates.json` (16.42 MB), `base.glb` (3.60 MB), `base.vrm` (3.60 MB), `signnet2_fp32.onnx{,.data}` (2.63 MB), `signnet_vsl_fp32.onnx` (1.05 MB), `signnet_int8.onnx` (0.30 MB), `visionnet_int8.onnx` (0.04 MB) — updating affected Python/Vitest paths where needed.
3. **[P2 — Deps cleanup]** Remove unused `@wokwi/elements` and `kalidokit` from `package.json`; move `@pixiv/three-vrm` and `@capacitor/cli` to `devDependencies` (or archive `scripts/create-vrm-model.mjs`).
4. **[P2 — HTML deduplication]** Remove untracked `app.html.bak`; decide on removing `landing.html` (update `scripts/release-components.json` + `MANIFEST.json`) and collapsing `spa.html` → `app.html` (updating `vite.config.js:61`, `tests/curriculumVideoIntegrity.test.js:279`, `scripts/run-devtools-audit.mjs:95,194`, `scripts/release-components.json:20`).
5. **[P3 — Dead code & CSS cleanup]** Remove 2 completely unreferenced `src/` files (`src/data/visemes.js`, `src/ui/controllers/index.js`); triage 31 test/script-only `src/` modules (`signAvatar.js`, `signLibrary.js`, `realVslTemplates.js`, etc.) and 78 unused legacy CSS selectors across the 4 stylesheets.

