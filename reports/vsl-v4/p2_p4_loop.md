# VSL v4 Phase 2 (Continuous Beam Search) & Phase 4 (Latency, E8/E9 Fixes & Android Mixed Content) Report

- **Date:** 2026-12-14
- **Worker:** `v4-p2-p4-loop-latency`
- **Owned Files Modified / Created:**
  - `src/recognition/vslBeamSearchDecoder.js`
  - `src/conversation/sentenceBuilder.js`
  - `src/app/loop/inferenceLoopController.js`
  - `src/camera/cameraManager.js`
  - `src/hardware/transports/wsTransport.js`
  - `src/hardware/devices/deviceHub.js`
  - `src/recognition/segmenter.js`
  - `src/vision/filters/oneEuroFilter.ts`
  - `tests/unit/conversation/beamSearchLiveV4.test.js` (NEW)
  - `reports/vsl-v4/p2_p4_loop.md` (NEW)

---

## 1. Phase 2 — Live Continuous Beam Search & Multi-Word Clause Decoding

### Key Changes
1. **`src/recognition/vslBeamSearchDecoder.js`**:
   - Normalized candidate ingestion to accept both `{ token, confidence, distance }` and `{ label, confidence, prob, distance }` (supporting Phase 1 DTW+SignNet ensemble and SignNet `top3` outputs seamlessly) while skipping `'none'` / `'unknown'`.
   - Added path deduplication inside beam pruning to preserve beam width diversity.
   - Expanded `VSL_BIGRAM_PRIORS` and `VSL_TRIGRAM_PRIORS` with 3–5 word daily/medical/food/direction/family conversational VSL transitions while preserving all existing priors verbatim.
2. **`src/conversation/sentenceBuilder.js`**:
   - Upgraded `addBeamStep()` to accept both legacy `addBeamStep(candidates, timestamp, options)` and Phase 2 `addBeamStep(candidates, { nmm, grammaticalMarker, directionalAgreement, timestamp })`.
   - Synchronized retroactive beam revisions into `recentTokens` (so a higher-scoring multi-word path at step `t` repairs an earlier noisy top-1 token), while keeping `addToken()` 100% backward-compatible.
   - Added seamless multi-sentence clause commit lifecycle: `commitClause()`, `checkSilenceTimeout()`, `getFullTranscript()`, `committedClauses`, and `onClauseCommitted`.
   - Added multi-word Vietnamese clause assembly (`_assembleMultiWordClause`) and `EMPHASIS` NMM modulation (`POLAR_QUESTION`, `WH_QUESTION`, `NEGATION`, `EMPHASIS`) so 3–5 word continuous phrases preserve all earlier words instead of dropping to only the last token.
3. **`src/app/loop/inferenceLoopController.js`**:
   - Wired `handleSignDetected()` directly to `app.sentenceBuilder.addBeamStep(beamCandidates, { nmm, grammaticalMarker, directionalAgreement, timestamp })`, feeding `topCandidates` / `candidates` / `top3` (with automatic single-candidate fallback).
   - Propagated `topCandidates` and `nmmState` through `trySignNetFallback()`.
   - Wired `app.sentenceBuilder.checkSilenceTimeout()` into `_loop()` idle ticks for automatic multi-sentence punctuation & clause commits.

### Phase 2 Continuous Decoding Metrics (10 × 3–5 Sign Vietnamese Sentences with Noisy Top-1 vs Correct Top-2)

| Metric | Before (Greedy Top-1 `addToken`) | After (Live `addBeamStep` + `VslBeamSearchDecoder`) | Delta |
|---|---:|---:|---:|
| **Word Error Rate (WER)** | **73.7%** | **0.0%** | **-73.7 pts** |
| **Exact Sentence Accuracy** | **0.0%** (`0/10`) | **100.0%** (`10/10`) | **+100.0 pts** |
| **NMM + Silence Clause Commit** | Top-1 only, no auto clause commit | `POLAR_QUESTION`, `NEGATION`, `WH_QUESTION`, `EMPHASIS` + auto silence commit | Wired end-to-end |

---

## 2. Phase 4 — Latency, E8/E9 Fixes & Android Mixed Content (E15)

### Key Changes
1. **E8 — ESP32 60Hz Duplicate Canvas Re-Inference, Single-WS Sharing (D4) & Watchdog**:
   - `src/camera/cameraManager.js`:
     - Added monotonic `esp32FrameSeq` (`getFrameSeq()`), incremented ONLY after a decoded JPEG frame draws onto `this.canvas` (in both `_startEsp32Stream` and `_startUsbStream`), plus `tickFps()` on every received ESP32 WS frame.
     - Ignored text responses (`bot:ack:*`, `status:*`, `bat:*`, `PONG`, `OK`) in `ws.onmessage` so they NEVER trigger spurious `'f'` pulls, while dispatching them to registered text listeners.
     - Added 600ms stop-and-wait stall watchdog (`_startEsp32Watchdog` / `_clearEsp32Watchdog`) to re-issue `'f'` if a frame drops.
     - Exposed single-WS sharing helpers for `tftAvatarStreamer.js`, `tts.js`, and `deviceHub.js`: `isEsp32WsConnected()`, `sendWsText(msg)`, `sendWsBinary(uint8Array)`, `addWsTextListener(fn)`.
     - **Android Mixed Content Fix (E15):** Added `CameraManager.isAndroidMixedContentAllowed()` checking `window.SignCamAndroidBridge?.isAndroidMixedContentAllowed?.()` and `window.Capacitor?.getPlatform?.() === 'android'`, allowing `ws://192.168.4.1:81` directly on Capacitor Android (`https://localhost`) without false `MIXED_CONTENT_BLOCKED`, while strictly preserving HTTPS Mixed Content blocking on web browsers.
   - `src/hardware/transports/wsTransport.js`:
     - Only sends `'f'` (`CmdType.PULL_FRAME`) on `onopen` and after binary JPEG `onmessage` when `typeof onFrameCallback === 'function'`; NEVER sends `'f'` on text messages (`bot:ack:*`, `PONG`, `OK`, `status:*`).
   - `src/hardware/devices/deviceHub.js`:
     - Added `attachCameraManager(cameraManager)` to reuse `CameraManager`'s existing WS port 81 without opening a redundant 2nd WebSocket; when `onFrame === null`, never pulls `'f'` JPEG frames.
   - `src/app/loop/inferenceLoopController.js`:
     - Deduplicates `CANVAS` frames via `cameraManager.getFrameSeq()` (and `_frameSeq` / `dataset.frameSeq` fallback) just like `VIDEO` deduplicates `currentTime`, eliminating 4–6× redundant MediaPipe inferences per ESP32 frame.
     - Added latest-frame-only guard (`_isInferring` drop-stale counter), reusable compact `<= 480x360` offscreen canvas downscale guard (`_prepareCompactInput` / `_downscaleForMediaPipe`), and fixed `skeletonCanvas` sizing to read `sourceEl` dimensions in ESP32 canvas mode.
2. **E9 — Low-FPS `MotionSegmenter` & Jitter-Safe `OneEuroFilter`**:
   - `src/recognition/segmenter.js`:
     - Relaxed `_updateEstimatedDt` upper clamp from `66ms` to `250ms` (accepting `rawDt <= 400ms`) for 5–20 FPS hardware.
     - Removed artificial `dtScale >= 0.65` over-amplification (lower bound now `0.15`), preventing 2× noise amplification at 10 FPS.
     - Added adaptive time-based minimum frame floors (`_getAdaptiveMinFrames`, `isReadyForEarlyTrigger`) and low-FPS time-based stillness tolerance so 350–650ms signs @ 10 FPS are not dropped and early-trigger readiness occurs at `<= 550ms` instead of `1600ms`.
   - `src/vision/filters/oneEuroFilter.ts`:
     - Clamped effective `dt` cleanly to `[1/120, 1/5]`s (`[8.33ms, 200ms]`), added EMA-based burst floor to dampen 9× browser-arrival `dt` jitter spikes (`180ms` stall → `20ms` burst), and guarded duplicate/non-positive `dt <= 0` without corrupting derivative state.

### Phase 4 Latency & Hardware-Jitter Simulation (Tier B — `node scripts/bench/live_latency.mjs --sim`)

> **Note:** Physical ESP32-S3 hardware is not attached in this environment (`CHƯA ĐO TRÊN THIẾT BỊ`). Measurements below are deterministic offline hardware-jitter simulations (`--sim`, seed `20261214`, 10–20 FPS, 80–200ms WiFi RTT) running the **real** `MotionSegmenter` and `InferenceLoopController`.

| Metric (12 × 850ms Gestures @ 10–16 FPS) | Before | After | Improvement |
|---|---:|---:|---:|
| **60Hz ESP32 Canvas Emission (E8)** | `0/12` emitted (`12` droppedShort, `4–6×` dup MediaPipe) | **`12/12` emitted** (`0` droppedShort, `1×` MediaPipe/frame via `getFrameSeq()` dedup) | **0/12 → 12/12 (+100%)** |
| **`segmenter_wait` p50 / p95 / mean** | `1077.61` / `1097.32` / `1070.60 ms` | **`993.10` / `1012.81` / `986.09 ms`** | **-84.51 ms (-7.8%)** |
| **Dedup `stopTail` p50 / p95** | `198.12` / `240.09 ms` | **`115.36` / `156.08 ms`** | **-82.76 ms (-41.8% p50) / -84.01 ms (-35.0% p95)** |
| **Fast 400ms Gesture @ 10 FPS (E9)** | Dropped (`minDurationFrames=8` = 800ms) | **Emitted (`35×162`), early-trigger ready `<= 550ms`** | **Unblocked** |

---

## 3. Verbatim Verification Outputs

### 3.1 `node scripts/bench/live_latency.mjs --sim`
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
segmenter_wait     |      993.1 |    1012.81 |     986.09 |   1012.81
dtw/signnet        |       3.76 |      15.32 |       6.23 |     15.95
decision_gate      |       0.11 |       0.17 |       0.11 |      0.18
render             |       2.56 |       3.61 |       2.52 |      3.79
e2e_frame_ms       |     163.63 |      218.1 |     167.11 |    250.69
tft_spi_ms         |     191.05 |     338.98 |     215.12 |    398.37
Effective FPS      : 6.64 FPS

--- REAL MotionSegmenter Hardware-Jitter Experiment (12 x 850ms gestures @ 10-16 FPS) ---
Current 60Hz dup-canvas (E8 bug): emitted=0/12, droppedShort=12, prematureCuts=0
Deduplicated ESP32 frames       : emitted=12/12, droppedShort=0, prematureCuts=0, stopTail p50=115.36ms p95=156.08ms
```

### 3.2 `npx vitest run tests/unit/conversation/ tests/unit/vision/ tests/cameraManagerHotspot.test.js tests/unit/hardware/`
```text
 RUN  v2.1.9 C:/Users/ADMIN/Downloads/KHKT-SignCam

 ✓ tests/unit/hardware/mediaPermissionManager.test.js (6 tests) 12ms
 ✓ tests/unit/hardware/tftAvatarStreamer.test.js (11 tests) 44ms
 ✓ tests/cameraManagerHotspot.test.js (12 tests) 19ms
 ✓ tests/unit/conversation/vslGrammarEngine.test.js (6 tests) 12ms
 ✓ tests/unit/vision/oneEuroFilter.test.js (12 tests) 12ms
 ✓ tests/unit/vision/frameQualityChecker.test.js (14 tests) 13ms
 ✓ tests/unit/conversation/vietnameseToSignParser.test.js (25 tests) 119ms
 ✓ tests/unit/conversation/conversation.test.js (16 tests) 470ms
stdout | tests/unit/conversation/beamSearchLiveV4.test.js > VSL v4 Phase 2 — Live Continuous Beam Search & Clause Decoding > (a) Continuous 3-5 sign sentences: Beam Search cuts WER dramatically & boosts Sentence Accuracy vs greedy Top-1
[PHASE2_BENCH] Greedy Top-1: WER=73.7%, SentAcc=0.0% (0/10) | Beam Search v4: WER=0.0%, SentAcc=100.0% (10/10)

 ✓ tests/unit/conversation/beamSearchLiveV4.test.js (8 tests) 113ms
 ✓ tests/unit/conversation/vsl100SentencesBenchmark.test.js (7 tests) 390ms

 Test Files  10 passed (10)
      Tests  117 passed (117)
```

### 3.3 `npm run typecheck`
```text
> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json
(exit code 0)
```
