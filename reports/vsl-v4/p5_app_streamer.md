# VSL v4 Phase 5 — App TFT Avatar Streamer & `tts.js` V4 Report (`p5_app_streamer`)

- **Date:** 2026-12-14
- **Worker:** `v4-p5-app-streamer`
- **Owned Files (Strict Scope Lock):**
  - [`src/hardware/tftAvatarStreamer.js`](../../src/hardware/tftAvatarStreamer.js) (NEW)
  - [`src/audio/tts.js`](../../src/audio/tts.js) (UPDATED)
  - [`tests/unit/hardware/tftAvatarStreamer.test.js`](../../tests/unit/hardware/tftAvatarStreamer.test.js) (NEW)
  - [`tests/unit/audio/ttsAndroidAndEsp32V4.test.js`](../../tests/unit/audio/ttsAndroidAndEsp32V4.test.js) (NEW)
  - [`reports/vsl-v4/p5_app_streamer.md`](../../reports/vsl-v4/p5_app_streamer.md) (NEW)
- **Untouched Out-of-Scope Files:** `firmware/`, `src/camera/cameraManager.js`, `src/app/lifecycle/modeOrchestrator.js`, `android/`.

---

## 1. `src/hardware/tftAvatarStreamer.js` — Wire Protocol & Exported API

Matches ESP32-S3 firmware `2026-12-14-VSL-V4-TFTBOT` ([`reports/vsl-v4/p5_firmware.md`](./p5_firmware.md)) byte-for-byte:

- **Frame geometry:** `TFT_BOT_WIDTH = 128`, `TFT_BOT_HEIGHT = 98` (`Y = 0..97`, preserving `Y = 98` divider and `Y = 99..127` Vietnamese subtitle zone).
- **Strip packet format:** 8-byte header `[0x53, 0x43, frameId & 0xFF, y0, stripHeight, flags, payloadBytes & 0xFF, (payloadBytes >> 8) & 0xFF]` + `128 * stripHeight * 2` bytes **RGB565 Little-Endian `uint16_t`**. Default `stripHeight = 14` → **7 strips × 3,592 bytes** (well below 15,360 B WS limit).
- **High-contrast cropped capture (D3):** Offscreen `128×98` canvas filled with `#000000`, draws aspect-preserved centered crop (`cropRect` default `{ x: 0.125, y: 0.0, width: 0.75, height: 0.82 }`), keys near-black/transparent pixels (`bgKeyLuma = 16`) to pure `#000000`, and applies subtle foreground contrast (`contrastGain = 1.12`).
- **Single-WS reuse, backpressure & idle skip (D4):**
  - Reuses existing WS port 81 transport via `{ sendText(str), sendBinary(uint8Array), isConnected() }` (never opens a second WebSocket).
  - Strict drop-stale backpressure: max 1 frame in flight; paces on `bot:ack:<frameId>` via `handleWsText(msg)` with 600ms watchdog recovery.
  - Idle skip via subsampled RGB565 diff (`computeFrameDiffRatio`) preserves WiFi bandwidth for ESP32 camera when robot is static.
  - Clean `start()` (`botmode:on`), `stop()` (`botmode:off`), `pause()`, `resume()`, `onVisibilityChange()`, `onAppLifecycle()`, `attachLifecycleHooks()`, `detachLifecycleHooks()`, `destroy()`.

### Exported Symbols (`src/hardware/tftAvatarStreamer.js`)
- Constants: `TFT_BOT_WIDTH`, `TFT_BOT_HEIGHT`, `TFT_FRAME_BYTES`, `TFT_PACKET_MAGIC_0`, `TFT_PACKET_MAGIC_1`, `TFT_PACKET_HEADER_BYTES`, `TFT_FLAG_FINAL_STRIP`, `TFT_DEFAULT_STRIP_HEIGHT`, `TFT_MAX_STRIP_HEIGHT`, `TFT_DEFAULT_MAX_FPS`, `TFT_DEFAULT_ACK_TIMEOUT_MS`, `TFT_DEFAULT_IDLE_DIFF_THRESHOLD`, `TFT_DEFAULT_DIFF_PIXEL_STEP`, `TFT_DEFAULT_DIFF_CHANNEL_TOLERANCE`, `TFT_DEFAULT_CROP_RECT`
- Pure helpers: `encodeRgbaToRgb565Le(rgba, width, height, options)`, `buildStripPackets(rgb565LeBytes, frameId, options)`, `computeFrameDiffRatio(prevRgb565Le, nextRgb565Le, options)`, `parseBotAckMessage(msg)`
- Class: `TftAvatarStreamer`

### Wiring Snippet for `modeOrchestrator.js` / `cameraManager.js` (Next Wave)
```js
import { TftAvatarStreamer } from '@/hardware/tftAvatarStreamer.js';
import { setEsp32WsTextSender } from '@/audio/tts.js';

// Reuse existing ESP32 WS port 81 socket from cameraManager:
const esp32Transport = {
  isConnected: () => Boolean(cameraManager.isEspConnected && cameraManager.ws?.readyState === 1),
  sendText: (msg) => { cameraManager.ws.send(msg); return true; },
  sendBinary: (u8) => { cameraManager.ws.send(u8); return true; }
};

// Share WS text sender with TTS for accented Vietnamese `disp:<text>`
setEsp32WsTextSender((msg) => (esp32Transport.isConnected() ? esp32Transport.sendText(msg) : false));

const streamer = new TftAvatarStreamer({
  transport: esp32Transport,
  sourceCanvas: () => robot3DViewer?.renderer?.domElement ?? null,
  maxFps: 5
});
streamer.attachLifecycleHooks();
// Forward incoming WS text messages from cameraManager.ws.onmessage -> streamer.handleWsText(text)
// Start on speech-to-sign / learn / robot active modes; stop() on mode exit!
```

---

## 2. `src/audio/tts.js` — Vietnamese WS `disp:` & Android Native TTS Fallback

### E12: Vietnamese TFT Display (`updateEsp32Display`)
- **Exported APIs added:** `ESP32_IP_STORAGE_KEY`, `DEFAULT_ESP32_IP`, `ESP32_DISPLAY_MAX_CHARS`, `TTS_MAX_INPUT_CHARS`, `setEsp32WsTextSender(fn)`, `getEsp32WsTextSender()`, `sanitizeEsp32DisplayText(text, maxChars)`, plus instance method `tts.setEsp32WsTextSender(fn)`.
- **UTF-8 Vietnamese preserved:** Normalizes to NFC (`vietnamese_font.h` 134 UTF-8 glyphs), strips only ASCII control chars/newlines, and clamps codepoint-safely to `<= 48` chars (no longer strips accents to ASCII!).
- **Transport order:**
  1. Active WS port 81 text sender (`options.wsSendText` → `instance._esp32WsTextSender` → module `setEsp32WsTextSender` → `window.__signcamSendEsp32WsText`) sending `disp:${cleanText}`.
  2. Local-only HTTP fallback `http://${esp32Ip}/display?text=${encodeURIComponent(cleanText)}` using configured `signcam_esp32_ip` (fallback `192.168.4.1`), strictly rejecting public/external hosts and honoring HTTPS local-only guard (`ttsLocalOnly.test.js` 100% intact) + Capacitor Android mixed-content bridge (`window.SignCamAndroidBridge?.isAndroidMixedContentAllowed?.()`).

### D5 / Phase 6: Android WebView Native TTS Fallback
- Detects `globalThis.SignCamAndroidTTS?.isAvailable?.()` (matching `MainActivity.java` `@JavascriptInterface` contract in `reports/vsl-v4/p6_android_native.md`).
- Automatically routes `speak()` to `SignCamAndroidTTS.speak(cleanText, rate, pitch)` when:
  1. `window.speechSynthesis` is absent, OR
  2. `window.speechSynthesis.getVoices()` returns 0 voices (or lacks a Vietnamese voice), OR
  3. Web Speech fails to emit `onstart` within `350ms` (watchdog cancels stuck utterance and falls back seamlessly).
- `stop()` invokes `SignCamAndroidTTS.stop()`.
- Input sanitization hardened in `_normalizeVietnameseText()`: strips `<script>`/`<style>` blocks, HTML tags, and control characters, and clamps to `<= 500` chars before any TTS call.

---

## 3. Verbatim Verification Output

Command:
```powershell
npx vitest run tests/unit/hardware/ tests/unit/audio/ tests/unit/audio-dsp/ttsLocalOnly.test.js; $vcode = $LASTEXITCODE; npm run typecheck; $tcode = $LASTEXITCODE; Write-Host "VITEST_EXIT=$vcode TYPECHECK_EXIT=$tcode"
```

Verbatim output:
```text
 RUN  v2.1.9 C:/Users/ADMIN/Downloads/KHKT-SignCam

 ✓ tests/unit/hardware/mediaPermissionManager.test.js (6 tests) 10ms
 ✓ tests/unit/audio/tts.test.js (7 tests) 20ms
 ✓ tests/unit/audio-dsp/ttsLocalOnly.test.js (2 tests) 9ms
 ✓ tests/unit/audio/ttsAndroidAndEsp32V4.test.js (10 tests) 20ms
 ✓ tests/unit/hardware/tftAvatarStreamer.test.js (11 tests) 31ms

 Test Files  5 passed (5)
      Tests  36 passed (36)
   Start at  13:53:33
   Duration  893ms (transform 266ms, setup 0ms, collect 534ms, tests 91ms, environment 1ms, prepare 712ms)


> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json

VITEST_EXIT=0 TYPECHECK_EXIT=0
```
