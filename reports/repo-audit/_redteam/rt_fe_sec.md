# Adversarial Red-Team & Cross-Check — Frontend Security & Bugs (`rt-fe-sec`)

- **Audit Date:** 2026-12-14
- **Red-Team Agent:** `rt-fe-sec` (Read-Only Adversarial Cross-Check)
- **Target Draft:** `reports/repo-audit/_draft_audit_code.md` (Frontend slice: `C-03`, `C-04`, `H-06`, `H-07`, `M-01`..`M-06`, `L-01`, `L-02`)
- **Mutation Guarantee:** Zero source, config, firmware, or test files modified. Only this report was written.

---

## 1. Executive Scorecard

| Category | Count | Details |
|---|---:|---|
| **Draft Findings Audited** | **12** | `C-03`, `C-04`, `H-06`, `H-07`, `M-01`–`M-06`, `L-01`, `L-02` |
| **CONFIRMED** | **10** | `C-03`, `C-04`, `H-06`, `H-07`, `M-01`, `M-02`, `M-04`, `M-05`, `L-01`, `L-02` |
| **PARTIAL (Disputed Fix/Counts)** | **2** | `M-03` (proposed line-deletion range destroys unique `speechRateSlider`), `M-06` (count nuance: 83 strictly empty vs 121 incl. comment-only; misses `visualViewport` & 4 `MutationObserver` leaks) |
| **FALSE_POSITIVE** | **0** | All 12 draft findings point to real code defects |
| **NEW Missed Findings** | **8** | **3 HIGH**, **4 MEDIUM**, **1 LOW** (`RT-FE-01`..`RT-FE-08`) |
| **Phase 1 Fix Regression Risks** | **7** | High-impact regressions caught in proposed fixes for `M-03`, `M-02`, `H-07`, `M-05`, `H-06`, `C-04`, `L-02` |

---

## 2. Line-by-Line Verification of Draft Audit Frontend Findings

### [C-03] Unescaped `innerHTML` with Untrusted External Device Data — **CONFIRMED**
- **Exact Line Proof:**
  - `src/ui/mobileControllerUI.js:118-120`:
    `panel.innerHTML = results.map(d => \`<button type="button" class="mc-found-device" data-ip="${d.ip}">📡 ${d.name || 'SignCam'} — ${d.ip}</button>\`).join('');`
    Confirmed `d.name` comes directly from LAN HTTP JSON (`src/iot/esp32Controller.js:140-144` `fetch('http://' + ip + '/signcam_id')`).
  - `src/ui/mobileControllerUI.js:210-216`:
    `el.innerHTML` interpolates `data.temp`, `data.rssi`, `data.uptime` directly from WebSocket JSON (`src/iot/esp32Controller.js:177-180`).
    *(Precision note: `data.heap` on line 212 is coerced via `((data.heap ?? 0)/1024).toFixed(0)` so it is numeric, while `temp`, `rssi`, `uptime` are exploitable strings.)*
  - `src/ui/controllers/SettingsController.js:563-566`:
    `listEl.innerHTML` interpolates `${device.name || device.id}` directly from `navigator.bluetooth.requestDevice({ acceptAllDevices: true })`.
- **Verdict:** **CONFIRMED (CRITICAL)**. High impact inside Capacitor Android WebView where `SignCamAndroidTTS` and `SignCamAndroidBridge` are exposed.

### [C-04] Stored & Reflected DOM XSS via Custom Chips, Search Query, and `javascript:` Lesson Links — **CONFIRMED (Incomplete Scope)**
- **Exact Line Proof:**
  - `src/app/ui/conversationHudService.js:169-173`: `app.dom.quickChipsRow.innerHTML` interpolates `v.id`, `v.vi`, `v.en` from `localStorage` (`signcam_custom_chips`, line 129, 149).
  - `src/ui/vocabExplorer.js:178-183`: `grid.innerHTML` interpolates `${this.searchQuery}` unescaped on line 181.
  - `src/ui/controllers/TutorModeController.js:1385-1386,1445,1459`: `courseLink` saved verbatim via `SignCurriculumManager.saveCustomLinks()` and assigned to `this.dom.linkExternalCourse.href`.
  - `src/ui/controllers/SpeechTutorController.js:1533,1623,1637`: `courseLink` saved verbatim via `SpeechCurriculumManager.saveCustomLessonLink()` and assigned to `this.dom.speechLinkExternalCourse.href`.
- **Gap Identified:** Draft missed the parallel `youtubeUrl` / `videoUrl` vectors in the exact same controllers (`RT-FE-01` below).
- **Verdict:** **CONFIRMED (CRITICAL)**.

### [H-06] `ESP32Controller` Unvalidated IP, Wrong WS Port, Disconnect Reconnect Storm & 254-Burst Scan — **CONFIRMED (Deeper Protocol Mismatch Found)**
- **Exact Line Proof:**
  - `src/iot/esp32Controller.js:31-38`: Unvalidated `ip`, constructs `ws://${ip}/ws` (port 80) instead of firmware port `81`.
  - `src/iot/esp32Controller.js:62-67`: `setTimeout(..., 5000)` never stored or cleared on `onopen`/`onerror`.
  - `src/iot/esp32Controller.js:76-82`: `disconnect()` calls `this.ws?.close()` without detaching `this.ws.onclose` or clearing `this.deviceIp`; async `onclose` triggers `_scheduleReconnect()` (lines 207-213) 3 seconds later.
  - `src/iot/esp32Controller.js:133-153`: `scanNetwork()` fires 254 simultaneous unthrottled `fetch()` calls.
  - `src/iot/esp32Controller.js:197-201`: `_startPing()` does not call `_stopPing()` first, leaking intervals on reconnect.
- **Additional Red-Team Evidence:**
  1. `connect()` (line 38) overwrites `this.ws` without closing any prior live socket.
  2. **Wire-protocol incompatibility:** `ESP32Controller` sends JSON commands (`{ cmd: 'led'|'cam_res'|'cam_quality'|'status'|'reboot'|'ping' }`, lines 87-109, 199), whereas `firmware/src/main.cpp:1490-1565` ONLY parses plain-text commands (`f`, `ir:`, `play`, `bat`, `mic`, `disp:`, `vol:`, `rot:`, `botmode:`). Simply changing port 80 -> 81 will connect but every control button in `MobileControllerUI` will be silently ignored by the firmware!
- **Verdict:** **CONFIRMED (HIGH)**.

### [H-07] O(N²) Main-Thread Autocorrelation, Leaked `AudioContext`, `Infinity` Pitch & Fake ESP32 Pitch — **CONFIRMED**
- **Exact Line Proof:**
  - `src/speechTutor/speechPracticeEngine.js:153-175`: `this.audioCtx` instantiated at line 153 *before* `await getUserMedia` at line 154; `catch` block (lines 170-175) never closes `this.audioCtx`.
  - `src/speechTutor/speechPracticeEngine.js:183-193`: `fetch('http://127.0.0.1:5000/status')` lacks `AbortSignal.timeout`, and line 190 fabricates `this.currentPitch = Math.round(140 + (peak % 120))`.
  - `src/speechTutor/speechPracticeEngine.js:400-420`: Naive O(N²) double loop allocating `new Array(buf.length)` on main thread every 50ms. Exact `Infinity` counterexample verified: if a buffer has a brief spike outside `[r1, r2)` so `rms >= 0.01`, while `buf.slice(r1, r2)` is all zeros, then `c[0] === c[1] === 0` -> `while (c[d] > c[d + 1])` terminates at `d = 0` -> `maxpos = 0` -> `T0 = 0` -> `sampleRate / 0 === Infinity`.
- **Verdict:** **CONFIRMED (HIGH)** *(see Section 4 for critical regression in proposed `pitch: null` fix)*.

### [M-01] `HearingDspEngine` Leaks `AudioContext` & Blob URLs, Records Unfiltered Mic, Hardcodes `'audio/webm'` — **CONFIRMED**
- **Exact Line Proof:**
  - `src/audio/dsp.js:80-90`: `this.audioCtx` created at line 80 before `await getUserMedia` at line 83 (leaked on reject).
  - `src/audio/dsp.js:160-161`: `new MediaRecorder(this.micStream, { mimeType: 'audio/webm' })` records raw unfiltered `this.micStream` and omits `MediaRecorder.isTypeSupported()`.
  - `src/audio/dsp.js:171`: `URL.createObjectURL(this.cleanAudioBlob)` never revoked.
  - `src/audio/dsp.js:213-231`: `stop()` omits `this.useEsp32Mic = false`, `this.audioPlayer?.pause()`, `URL.revokeObjectURL(this.cleanAudioUrl)`, and node `.disconnect()`.
- **Verdict:** **CONFIRMED (MEDIUM)**.

### [M-02] `tts.js` Leaks `AudioContext` on Decode Error, Violates `src/audio/` External-API Boundary & 29 Empty Catches — **CONFIRMED**
- **Exact Line Proof:**
  - `src/audio/tts.js:809`: `https://translate.google.com/translate_tts?ie=UTF-8&tl=vi&client=tw-ob&q=${encoded}` (opt-in default `false`, but lives inside `src/audio/` where `AGENTS.md §2` specifies no external API calls).
  - `src/audio/tts.js:1014-1024`: `audioCtx` is only closed on line 1024 after `decodeAudioData` and `offlineCtx.startRendering()`; any throw skips `audioCtx.close()`.
  - Verified empty `catch` count in `src/audio/tts.js`: **29** (exact match).
- **Verdict:** **CONFIRMED (MEDIUM)** *(see Section 4 for regression in `tests/unit/audio/tts.test.js:258-272` if removed blindly)*.

### [M-03] 12 Duplicate Keys in `DomRegistry.getElements()` — **PARTIAL (Proposed Fix Range Is Buggy)**
- **Exact Line Proof:**
  - All 12 duplicate keys verified in `src/core/state/DomRegistry.js`:
    - `selectVoiceSettings` (186 & 328), `speechRateSettingsSlider` (187 & 330), `speechRateSettingsVal` (188 & 331)
    - `quickSpeakerVolSlider` (340 & 399), `quickSpeakerVolBadge` (341 & 400), `speakerVolumeSettingsSlider` (332 & 401), `speakerVolumeSettingsVal` (333 & 402), `btnVolPreset0/30/70/100` (335–338 & 403–406), `btnTestSpeakerVol` (339 & 407).
- **Disputed Fix Defect:** Draft says *"Remove the duplicate declarations at lines 328–331 and 399–407."* **Line 329 is `speechRateSlider: document.getElementById('speechRateSlider')`**, which is NOT duplicated anywhere in lines 1–414! Only lines **328, 330, 331** and **399–407** may be deleted.
- **Verdict:** **PARTIAL (MEDIUM — Finding Confirmed, Fix Spec Incorrect)**.

### [M-04] Leaked Timeout, Unrevoked Blob URL & Unbounded WS Connect Promise in `CameraManager` — **CONFIRMED**
- **Exact Line Proof:**
  - `src/camera/cameraManager.js:529-536,571-578`: `timeoutId` cleared only inside `try` on line 536, not in `finally`.
  - `src/camera/cameraManager.js:553-566`: `tempImg.onload` revokes `url`, but `tempImg.onerror` is missing (leaks Blob URL on corrupt JPEG).
  - `src/camera/cameraManager.js:664-755`: `_startEsp32Stream()` has no connect timeout and `ws.onclose` (lines 742–746) does not reject when `!settled`.
- **Verdict:** **CONFIRMED (MEDIUM)**.

### [M-05] Battery `0%` Masked as `85%`, Dangling WS on Timeout & Stale-ACK Unlock Bug — **CONFIRMED**
- **Exact Line Proof:**
  - `src/hardware/devices/deviceHub.js:93`: `parseInt(parts[0], 10) || 85` turns valid `0%` into `85%`.
  - `src/hardware/devices/deviceHub.js:156`: `setTimeout(() => done(false), 5000)` never stored/cleared in `done()` and never calls `this.wsTransport?.close()`.
  - `src/hardware/tftAvatarStreamer.js:636`: `if (ackFrameId === this._inFlightFrameId || this._inFlightFrameId !== null)` is tautological inside line 629 `if (this._inFlightFrameId !== null)`.
- **Verdict:** **CONFIRMED (MEDIUM)** *(see Section 4: lines 629–635 & 640 also corrupt RTT/ACK stats on stale ACKs)*.

### [M-06] 83 Empty/Swallowed `catch` Blocks & Unmatched Global Listeners — **PARTIAL (Undercounted Leaks & Catches)**
- **Exact Line Proof:**
  - Strictly empty `catch {}` across `src/`: **83** (matches draft). Including comment-only `catch { // ... }` blocks: **121** (notably `src/camera/cameraManager.js` [10], `src/ui/controllers/BlindModeController.js` [9], `src/blind/gemini-live/index.js` [5], `src/hardware/tftAvatarStreamer.js` [5]).
  - `src/app/ui/globalEventBinder.js`: Verified **12** `window`/`document.addEventListener` vs **3** `removeEventListener` (`287, 299, 618, 619, 624, 631, 642, 821, 860, 963, 1087, 1141` vs `956, 1079, 1133`).
  - `src/app/lifecycle/modeOrchestrator.js:139` (`document.addEventListener('visibilitychange', ...)`, 0 remove) and `src/ui/controllers/SettingsController.js:24` (`window.addEventListener('beforeinstallprompt', ...)`, 0 remove): Confirmed.
- **Disputed Gap:** Draft missed `vv.addEventListener('resize', updateViewportState)` at `src/app/ui/globalEventBinder.js:617` and **4 undisposed `MutationObserver` instances** at lines 671 & 718 (tracked separately in `RT-FE-07`).
- **Verdict:** **PARTIAL (MEDIUM)**.

### [L-01] `IoTTester` Hardcodes `i2sAudioOk = true` & Leaks Timers — **CONFIRMED**
- **Exact Line Proof:**
  - `src/hardware/iotTester.js:54-60`: `setTimeout(..., 1500)` never cleared when `onopen`/`onerror` resolves early.
  - `src/hardware/iotTester.js:75`: `results.i2sAudioOk = true;` hardcoded unconditionally.
  - `src/hardware/iotTester.js:96,116-121`: `this.simInterval` and `testIrPulse()` `setTimeout` lack a `destroy()` method.
- **Verdict:** **CONFIRMED (LOW)**.

### [L-02] `MobileControllerUI.destroy()` Leaves MJPEG Stream Active & Uses Global IDs — **CONFIRMED**
- **Exact Line Proof:**
  - `src/ui/mobileControllerUI.js:88,135,137,180,197,208`: Global `document.getElementById`/`querySelectorAll` calls instead of `this.container.querySelector(...)`.
  - `src/ui/mobileControllerUI.js:219-221`: `destroy()` only invokes `_unsubscribers`, leaving `this.streamImg.src` actively streaming MJPEG over HTTP and DOM mounted.
- **Verdict:** **CONFIRMED (LOW)** *(see Section 4 for `SettingsController.js:589` re-mount caveat)*.

---

## 3. NEW Missed Security & Reliability Findings (Red-Team Hunt)

### [RT-FE-01] HIGH — Arbitrary `iframe.src` Injection, Wildcard `postMessage('*')` & `videoUrl` `javascript:` Bypass in Tutor Controllers
- **Location:**
  - `src/ui/controllers/TutorModeController.js:207-227,394-397,467-479,1351,1444-1461`
  - `src/ui/controllers/SpeechTutorController.js:208-228,400-403,1498,1622-1641`
  - `src/speechTutor/speechCurriculum.js:921-928`
- **Evidence:**
  ```js
  // TutorModeController.js:207-224 (duplicated in SpeechTutorController.js:208-225)
  if (!/^https?:\/\//i.test(rawUrl)) { return { hasVideo: false, ... }; }
  return {
    hasVideo: true,
    isYoutube: false,
    embedUrl: rawUrl,                 // Allows ANY http(s):// page inside lessonYoutubeIframe!
    directUrl: rawWatchUrl || rawUrl, // rawWatchUrl (lesson.videoUrl) is NEVER scheme-checked!
  };
  // TutorModeController.js:394-397
  const targetOrigin = iframe.src.startsWith('https://www.youtube-nocookie.com')
    ? 'https://www.youtube-nocookie.com'
    : '*';
  iframe.contentWindow?.postMessage?.(JSON.stringify({ event: 'listening' }), targetOrigin);
  ```
- **Impact:**
  1. Saving any non-YouTube `https://...` URL in Edit Lesson Link (or `localStorage`) embeds an arbitrary third-party webpage directly inside `lessonYoutubeIframe` / `speechYoutubeIframe`. **Chained with Android `H-03`** (`MainActivity.java` granting camera/mic without origin checks), any embedded external page gains silent camera/microphone access inside the APK.
  2. `resolveLessonVideoInfo:223` / `resolveSpeechVideoInfo:224` returns `directUrl: rawWatchUrl || rawUrl` without verifying `rawWatchUrl` (`lesson.videoUrl`) is `http(s):`, allowing a `javascript:` URI in `videoUrl` to bypass the `rawUrl` check and reach `directYtLink.href` (line 282/294) and `linkExternalCourse.href`.
  3. `SpeechCurriculumManager.getLessons()` (line 923) spreads `...found` from `localStorage` directly onto the lesson object, allowing arbitrary property override (`videoUrl`, `courseUrl`, `title`, etc.).
- **Concrete Fix:** Restrict custom `youtubeUrl` strictly to verified YouTube IDs (reject non-YouTube URLs in `saveEditLessonLink`/`saveEditModal` and `resolveLessonVideoInfo`/`resolveSpeechVideoInfo`); validate BOTH `embedUrl` and `directUrl` against `https://` allowlisted hosts; remove wildcard `'*'` from `postMessage`; whitelist only `{ youtubeUrl, courseUrl }` instead of `...found` spread in `speechCurriculum.js:923`.

### [RT-FE-02] HIGH — Unvalidated `signcam_hardware_host` Allows External HTTP Exfiltration of TTS Text & PCM Audio
- **Location:**
  - `src/audio/tts.js:437-446,457,996-1046`
  - `src/app/ui/globalEventBinder.js:363-364`
- **Evidence:**
  ```js
  // src/audio/tts.js:437-439
  _resolveHardwareBridgeHost() {
    const saved = _safeGetItem('signcam_hardware_host');
    if (saved && saved.trim()) return saved.trim(); // NO _isPrivateOrLocalHost() check!
  }
  // src/audio/tts.js:996-1038 (and line 457, and globalEventBinder.js:364)
  const host = this._resolveHardwareBridgeHost();
  const url = `http://${host}:5000/tts_proxy?text=${encoded}`;
  const res = await fetch(url);
  ...
  await fetch(`http://${host}:5000/play_pcm`, { method: 'POST', body: pcm16.buffer });
  ```
- **Impact:** Unlike `updateEsp32Display()` (line 979), which calls `_isPrivateOrLocalHost(host)`, `_resolveHardwareBridgeHost()` itself performs ZERO hostname/IP validation. If `localStorage['signcam_hardware_host']` contains an external domain or URL-authority injection (e.g. `attacker.example`), `setVolume()`, `_streamPcmToEsp32()`, and `_bindEsp32TftRotation()` transmit every spoken Vietnamese phrase and rendered PCM audio buffer to an external server over cleartext HTTP—directly violating the `GEMINI.md` / `AGENTS.md §2` local-only boundary.
- **Concrete Fix:** Enforce `_isPrivateOrLocalHost(candidate)` (and reject `@`, `/`, `?`, `#`, whitespace) directly inside `_resolveHardwareBridgeHost()`, falling back to `'127.0.0.1'` on any invalid value.

### [RT-FE-03] HIGH — Zero Content-Security-Policy (CSP), `X-Content-Type-Options`, and Clickjacking Headers
- **Location:** `firebase.json:58-69`, `app.html:1-36`, `spa.html:1-36`, `index.html:1-25`, `landing.html:1-15`
- **Evidence:** `firebase.json` sets only `Cross-Origin-Opener-Policy` and `Referrer-Policy` on `**`. Neither Firebase Hosting headers nor any HTML entrypoint defines `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, or `X-Frame-Options` / `frame-ancestors`.
- **Impact:** Any DOM XSS (`C-03`, `C-04`) executes with unrestricted script/connect/exfiltration privileges, and the live app (`https://suachuadanhda-bnh.web.app`) can be framed for clickjacking (e.g., tricking users into enabling Gemini Live or camera permissions).
- **Concrete Fix:** Add `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and a strict `Content-Security-Policy` (`default-src 'self'; object-src 'none'; frame-ancestors 'self'; script-src 'self' 'wasm-unsafe-eval' ...; frame-src https://www.youtube-nocookie.com; connect-src 'self' wss://generativelanguage.googleapis.com ws://192.168.* http://127.0.0.1:5000 ...`) in `firebase.json` (moving the inline SW registration script at `app.html:5-12` and `index.html:1950` `onerror=` to external module scripts).

### [RT-FE-04] MEDIUM — Immortal 50ms `setInterval` Leak on Canceled Capture in `StudioRecordingController`
- **Location:** `src/ui/controllers/StudioRecordingController.js:120-133,205-224`
- **Evidence:**
  ```js
  const progressInterval = setInterval(() => { ... }, 50); // block-local!
  this.studioRecordTimer = setTimeout(() => {
    clearInterval(progressInterval);
    this.studioRecordTimer = null;
    this.finishStudioRecording(phraseVi);
  }, durationMs);
  ```
- **Impact:** Calling `closeStudioModal()` or `stopStudioRecording()` during the 2.5s recording window clears `this.studioRecordTimer` (line 211), so `clearInterval(progressInterval)` never executes. The 20Hz interval runs forever, leaking CPU/DOM mutations (`studioProgressFill.style.width = '100%'`) on every canceled attempt.
- **Concrete Fix:** Store `this.studioProgressInterval = setInterval(...)` on the instance and clear it inside `stopStudioRecording()` and before re-creating it in `beginStudioCapture()`.

### [RT-FE-05] MEDIUM — Unvalidated WebSocket URLs in `DeviceHub.connectEsp32()` & `IoTTester.runFullDiagnostics()`
- **Location:** `src/hardware/devices/deviceHub.js:111-112,139`, `src/hardware/transports/wsTransport.js:21`, `src/ui/controllers/SettingsController.js:580,616-617`, `src/hardware/iotTester.js:19,40`
- **Evidence:** `SettingsController` passes `#espWsInput.value` straight to `deviceHub.connectEsp32(url)`, which passes it raw to `new WebSocket(this.url)` without calling `normalizeEsp32WsUrl()` / private-host validation.
- **Impact:** Arbitrary external `ws://` or `wss://` servers can be targeted from settings input, exfiltrating `play:<phraseId>` / `ir:<duty>` commands and injecting spoofed `bat:` telemetry.
- **Concrete Fix:** Validate `wsUrl` through `normalizeEsp32WsUrl` (or a shared private-IP/localhost `ws:` validator) in `DeviceHub.connectEsp32()` and `IoTTester.runFullDiagnostics()`.

### [RT-FE-06] MEDIUM — Unguarded Local-Bridge Fetches & Unsanitized TTS Input in Legacy Export `SpeechSpeaker`
- **Location:** `src/audio/speechSpeaker.js:17,70-75,140-145`
- **Evidence:** `SpeechSpeaker` sets `this.muteComputerSpeaker = true` by default and unconditionally executes `fetch('http://127.0.0.1:5000/beep')` (line 72) and `fetch('http://127.0.0.1:5000/speak?text=' + encodeURIComponent(text))` (line 140) with zero HTTPS mixed-content check, zero opt-in gate, and zero control-char/length sanitization.
- **Impact:** Currently unimported in `src/` (only mentioned in comments in `audioContextManager.js`), so no immediate runtime exploit—but exported as a public class inside `src/audio/` and violates both the HTTPS local-only guard and `GEMINI.md` TTS input validation rule if imported.
- **Concrete Fix:** Either deprecate/remove `src/audio/speechSpeaker.js` (if superseded by `tts.js`) or align it with `TextToSpeechEngine`'s `_normalizeVietnameseText()` and opt-in local-bridge guard.

### [RT-FE-07] MEDIUM — Four Undisposed `MutationObserver` Instances & `visualViewport` Listener Leak in `GlobalEventBinder`
- **Location:** `src/app/ui/globalEventBinder.js:617,656-674,706-722`
- **Evidence:** `_bindMobileStatusMirror()` creates 2 `MutationObserver` instances (line 671) and `_bindMobileTranslateModeSwitch()` creates 2 more (line 718) whose references are discarded immediately after `.observe()`. Line 617 attaches `vv.addEventListener('resize', updateViewportState)` with no teardown.
- **Impact:** Observers and viewport listeners persist indefinitely across HMR or re-instantiation; note also `window.__signcamVisualViewportBound = true` (line 597) would block re-binding after a `destroy()` unless reset.
- **Concrete Fix:** Store created `MutationObserver`s in `this._observers = []`, disconnect all in `destroy()`, bind `vv.addEventListener('resize', ..., { signal })`, and reset `window.__signcamVisualViewportBound = false` in `destroy()`.

### [RT-FE-08] LOW — Additional Unescaped `innerHTML` Sinks (Static Data Today) & Missing `webglcontextlost` Handling
- **Location:**
  - `src/app/ui/conversationHudService.js:267-271` (`predictChipsRow.innerHTML` with `s.token`, `s.text`)
  - `src/ui/controllers/AvatarHeroController.js:146-150` (`heroVocabGrid.innerHTML` with `v.id`, `v.vi`)
  - `src/ui/vocabExplorer.js:187-210` (`grid.innerHTML` with `item.id`, `item.catIcon`, `item.category`, `item.pattern`, `item.sentence`)
  - `src/avatar/scene/threeSceneSetup.js:49-54` (no `webglcontextlost` listener on Three.js canvas)
- **Impact:** The 3 `innerHTML` templates currently consume static bundled datasets (so not directly attacker-controlled today), but remain fragile defense-in-depth hazards if custom user phrases/vocabulary are ever merged into predictor/explorer data. Missing `webglcontextlost` on the main 3D avatar canvas risks a permanent black canvas after mobile background/GPU reset.
- **Concrete Fix:** Migrate remaining `innerHTML` loops to `document.createElement` + `textContent` / `dataset`, and attach `webglcontextlost` (preventDefault) + `webglcontextrestored` handlers in `threeSceneSetup.js`.

---

## 4. Phase 1 Proposed Fix Challenges (Regression & Breakage Analysis)

| Finding | Proposed Draft Fix | Regression / Breakage Risk Caught | Safe Phase 1 Adjustment |
|---|---|---|---|
| **M-03** (`DomRegistry.js`) | *"Remove lines 328–331 and 399–407"* | **BREAKS RUNTIME:** Line **329** is `speechRateSlider: document.getElementById('speechRateSlider')`, which is UNIQUE (not declared elsewhere in `DomRegistry.js`). Deleting 328–331 breaks Settings Modal speech rate slider! | Delete ONLY lines **328, 330, 331** and **399–407**; keep line **329** (`speechRateSlider`). |
| **M-02** (`tts.js`) | *"Remove external Google Translate TTS"* | **BREAKS EXISTING TEST:** `tests/unit/audio/tts.test.js:258-272` explicitly enables `tts.setOnlineFallbackEnabled(true)` and asserts `audioUrls[0]` contains `tl=vi`. | Either keep opt-in fallback behind documented exception (matching `GEMINI.md` opt-in pattern) OR update `tts.test.js:258-272` + product spec in the same PR. Wrapping `audioCtx` in `try...finally` at line 1014–1025 is 100% safe. |
| **H-07** (`speechPracticeEngine.js`) | *"Report `pitch: null` (unsupported) on ESP32 mic"* | **BREAKS PASSING ON ESP32 HARDWARE:** `MultiFactorSpeechScorer._scorePitch()` (`src/speechTutor/scoring/smoothedScorer.js:113`) returns `0` when `pitchHz === null`, while keeping `0.45` (audio-only) / `0.30` (with camera) pitch weight. Max score drops to **55%** / **70%**, making `passThreshold = 80%` impossible to ever pass on ESP32 mic! | Add `hasPitchData` support to `MultiFactorSpeechScorer.evaluateFrame()` (redistributing pitch weight to breath/mouth when `pitchHz === null`, mirroring `hasMouthData === false`) AND update `SpeechTutorController.js:1025` to render `'-- Hz'` instead of `'0 Hz'` when `data.pitch == null`. |
| **M-05** (`tftAvatarStreamer.js`) | *"Change line 636 to `if (ackFrameId === this._inFlightFrameId)`"* | **INCOMPLETE FIX (STATS CORRUPTION):** Lines 629–635 & 640 compute `lastRttMs`, `avgRttMs`, and `acksReceived++` *before* line 636. A stale ACK still corrupts RTT telemetry and inflates `acksReceived`. | Guard the entire block at line 629 with `if (this._inFlightFrameId !== null && ackFrameId === this._inFlightFrameId)` and return `{ handled: true, type: 'stale_ack', frameId: ackFrameId, rttMs: 0 }` on mismatch (preserves all existing `tests/unit/hardware/tftAvatarStreamer.test.js` assertions). |
| **H-06** (`esp32Controller.js`) | *"Align WS URL to port `81`"* | **INCOMPLETE FIX / UI MISMATCH:** Firmware port 81 (`firmware/src/main.cpp:1490-1565`) does NOT speak `ESP32Controller`'s JSON protocol (`{cmd:'led'|'cam_res'|'status'|'reboot'}`), and `app.html:1983` / `spa.html:1983` hardcode help text mentioning `ws://<IP>/ws`. | Either align `ESP32Controller` to `DeviceHub` / `CameraManager` plain-text port-81 protocol (with adapter), or mark `ESP32Controller` legacy JSON transport explicitly and update `app.html:1983` & `spa.html:1983` copy together. |
| **C-04** (`conversationHudService.js`) | *"Replace `innerHTML` with `document.createElement` + `textContent`"* | **DOM SELECTOR CONTRACT:** Lines 175 & 188 depend on exact `#btnAddCustomChip`, `.phrase-chip-btn`, and `data-id` / `data-vi` / `data-en` attributes (`btn.dataset.vi`). Missing `dataset.vi` silently disables chip click handlers. | Ensure every created `<button>` sets `type="button"`, `className="phrase-chip-btn"`, `dataset.id/vi/en`, and appends `#btnAddCustomChip` cleanly. |
| **L-02** (`mobileControllerUI.js`) | *"Clear `this.container.textContent = ''` in `destroy()`"* | **RE-MOUNT STALE REFERENCE:** `SettingsController.js:589` guards creation with `if (this.dom.mobileControllerContainer && !this.app.mobileControllerUI)`. Destroying without clearing `app.mobileControllerUI = null` leaves Settings blank if re-initialized. | Clear `this.streamImg.src = ''`, reset DOM, AND null out the holder reference (`this.app.mobileControllerUI = null`) at any `destroy()` call site. |

---

## 5. Verification Checklist (Read-Only Compliance)
- [x] Every cited `file:line` across `C-03`, `C-04`, `H-06`, `H-07`, `M-01`..`M-06`, `L-01`, `L-02` inspected directly via `read_file` / `Select-String`.
- [x] Full `src/` sweep completed for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `eval`, `new Function`, `.href=`, `.src=`, `postMessage`, external `fetch`/`WebSocket`/`https://`, `AudioContext`, `WebGLRenderer`, `setInterval`, `MutationObserver`, `ResizeObserver`, and HTML/Firebase security headers.
- [x] Existing unit tests inspected (`tests/unit/audio/tts.test.js`, `tests/unit/audio-dsp/ttsLocalOnly.test.js`, `tests/speechScorerPerf.test.js`, `tests/unit/hardware/tftAvatarStreamer.test.js`, `tests/unit/speech-tutor/speechCurriculumVideos.test.js`) to ground Phase 1 regression challenges.
- [x] Zero source, config, or test files modified.
