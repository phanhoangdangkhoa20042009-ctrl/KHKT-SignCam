# Final Restructure & Acceptance Verification Report — `KHKT-SignCam`

- **Branch:** `chore/repo-restructure-2026-12`
- **Baseline Snapshot Commit:** `f92053a` (`chore: snapshot VSL v4 + mobile UX work before restructure`)
- **Final Verified Commit (`HEAD`):** `4a20c7b` (`16` local commits since `f92053a`; **0 pushes, 0 deploys**)
- **Verification Date:** 2026-12-14
- **Verifier:** `@p5-final-verify` (Phase 5 Final Acceptance — Read-Only on source code)
- **Overall Acceptance Verdict:** **PASS (10/10 Mandatory Verification Gates Green)**

---

## Executive Acceptance Scorecard

| # | Verification Gate | Baseline (`f92053a`) | Final (`4a20c7b`) | Status |
|---:|---|---|---|---|
| 1 | TypeScript Strict Check (`npm run typecheck`) | 0 errors | **0 errors** (exit `0`) | **PASS** |
| 2 | Vitest Unit & Integration (`npx vitest run`) | 131 files / 1,104 tests | **137 files / 1,154 tests** (+50 regression tests, 0 failed, `30.36s`) | **PASS** |
| 3 | Pytest Python ML & Bridge (`pytest`) | 186 passed, 3 skipped | **218 passed, 3 skipped** (+32 security/pipeline tests, 0 failed, `72.94s`) | **PASS** |
| 4 | Production Build (`npm run build`) | 219 modules (`6.48s`) | **282 modules (`6.17s`)** + `copy-wasm` + `sync-spa-html --check` PASS | **PASS** |
| 5 | Playwright 5-Spec E2E (`_p5_playwright.log`) | 86/89 (3 Windows file-lock flakes) | **89/89 passed** (`0` failed, `8.5m`; all 9 desktop 1280×800 diffs `<= 0.61%`) | **PASS** |
| 6 | Release Packaging Dry-Run (`package-release.mjs`) | source 1,343 / 212.3 MB | **source 1,442 / 206.0 MB**, dataset `515 / 281.6 MB`, models `22 / 72.6 MB` | **PASS** |
| 7 | Circular-Import Integrity (`src/` JS/TS + Python) | Unchecked | **0 cycles** (`294` JS/TS files: `0` SCC / `0` self; `129` `.py` files: `0` SCC / `0` self) | **PASS** |
| 8 | Broken-Path Static Check (HTML/Configs/CSS `@import`) | Unchecked | **0 broken primary/runtime paths** (`1` pre-existing typo in `index.html:1950` `onerror` fallback `./profiile.png` logged in §6) | **PASS** |
| 9 | Hardcoded Secret Scan (`src/public/dist/scripts/proxy/android`) | 0 keys | **0 hardcoded API keys** across `673` scanned files (`AIza`, `sk-`, `ghp_`, `AKIA`) | **PASS** |
| 10 | Android Debug APK Smoke Build (`cap sync` + `gradlew`) | Unchecked in Phase -1 | **`BUILD SUCCESSFUL in 56s`** (`app-debug.apk`, **`111.35 MB`**) | **PASS** |

---

## 1. Bugs Found & Fixed — By Severity and By Layer

Phase 0 deployed 12 specialized agents (4 primary auditors + 8 adversarial red-team cross-checkers; see [AUDIT_REPORT.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/AUDIT_REPORT.md) and [REDTEAM_SYNTHESIS.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/REDTEAM_SYNTHESIS.md)). Phase 1 landed **5 atomic bugfix commits** (`cf00153`, `b99b80e`, `f18d15d`, `1932218`, `7a35760`) resolving **100% of CRITICAL bugs (4/4)** and all immediately safe HIGH/MEDIUM/LOW issues across CI, Frontend, Python/Bridge/ML, Cloudflare Worker Proxy, and Android, while strictly preserving `firmware/src/main.cpp` read-only per Q3 hardware gate.

### 1.1 Summary Counts by Severity

| Severity | Audited Total (Phase 0 + Red-Team) | Fixed in Phase 1 | Deferred — Firmware Hardware Gate (Q3) | Deferred — Architectural Backlog |
|---|---:|---:|---:|---:|
| **CRITICAL** | **4** (`C-01`..`C-04`) | **4 (100%)** | 0 | 0 |
| **HIGH** | **15** (`H-01`..`H-12` + `RT-FE-01/02`, `NEW-H-01` / pickle) | **10** | **4** (`H-08`..`H-11`) | **1** (`H-02` Android loopback relay) |
| **MEDIUM** | **15** (`M-01`..`M-15`) | **11** | **3** (`M-12`..`M-14`) | **1** (`M-06` full 83-catch audit partially hardened; `M-11` R8 minify deferred pending ProGuard test) |
| **LOW** | **5** (`L-01`..`L-05`) | **4** | **1** (`L-05`) | 0 |
| **TOTAL** | **39** | **29** | **8 (Read-Only)** | **2** |

### 1.2 Detailed Breakdown by Layer

| Layer | IDs & Severity | Status | Concrete Fix & Verification Commit |
|---|---|---|---|
| **CI / Config / Repo Hygiene** | `C-01` (CRIT), `H-01` (HIGH), `H-12` (HIGH), `NEW-H-01` (HIGH) | **FIXED** | Removed stray `++ b/` unified diff headers from **all 21 corrupted files** (`.github/workflows/ci.yml`, `scripts/ops/install-skills.mjs`, `.claude/settings.json`, `.cline/settings.json`, `.cline/mcp.json`, `.gemini/settings.json`, 6 hook scripts, 3 workflows, 6 docs). Hardened `.github/workflows/ci.yml` (minimal `permissions:`, headless Playwright E2E, real `npm audit` without `\|\| true`). Added static regression suite `tests/unit/ui-utils/repoHygieneDiffMarkers.test.js`. Commit: `cf00153`. |
| **Frontend — Security / XSS** | `C-03` (CRIT), `C-04` (CRIT), `RT-FE-01` (HIGH), `RT-FE-02` (HIGH), `M-02` (MED) | **FIXED** | Created shared [src/utils/securitySanitizer.js](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/src/utils/securitySanitizer.js) (`sanitizeHttpUrl`, iframe/video URL allowlist, `postMessage` origin enforcement, RFC1918/loopback host validator). Eliminated raw `innerHTML` DOM XSS in `mobileControllerUI.js`, `SettingsController.js`, `conversationHudService.js`, `vocabExplorer.js`, `TutorModeController.js`, `SpeechTutorController.js`, and `speechCurriculum.js`. Fixed `AudioContext` leak in `src/audio/tts.js` (`finally` cleanup) and validated `signcam_hardware_host`. Added `tests/unit/ui-utils/securityXssSanitization.test.js`. Commit: `b99b80e`. |
| **Frontend — Reliability, Perf & E2E** | `H-06` (HIGH), `H-07` (HIGH), `M-01` (MED), `M-03` (MED), `M-04` (MED), `M-05` (MED), `M-15` (MED), `L-01/L-02` (LOW) | **FIXED** | Fixed `ESP32Controller` IP validation, WS port `81`, intentional-disconnect reconnect storm & batched LAN scan (`H-06`). Optimized `SpeechPracticeEngine._autoCorrelate()` lag bounds + reused `Float32Array`, fixed `AudioContext` leak, `Infinity` guard, and ESP32 `pitch: null` weight redistribution in `smoothedScorer.js` (`H-07`). Fixed `HearingDspEngine` `AudioContext` deferral, `MediaRecorder.isTypeSupported`, Blob URL revocation & `stop()` cleanup (`M-01`). Removed 12 duplicate keys in `DomRegistry.js` while keeping unique `speechRateSlider` (`M-03`). Hardened `CameraManager` connect timeout/Blob revoke (`M-04`), `DeviceHub` `0%` battery coercion & WS timeout close, and `TftAvatarStreamer` stale-ACK unlock (`M-05`). Fixed `mobileAuditHelper.ts:1208` with atomic temp-file + retry rename (`M-15`), taking Playwright from 86/89 to **89/89**! Added `tests/unit/ui-utils/phase1ReliabilityFixes.test.js`. Commit: `f18d15d`. |
| **Python / ESP32 Bridge / ML** | `C-02` (CRIT), `H-04` (HIGH), `H-05` (HIGH), `M-07` (MED), `M-08` (MED), `M-09` (MED), `L-03` (LOW), `pickle` hardening | **FIXED** | Bound `scripts/esp32_bridge/cli.py` default to `127.0.0.1` (`--lan-bind` opt-in with bearer token + RFC1918), replaced wildcard `CORS: *` with strict Origin allowlist + `Sec-Fetch-Site: cross-site` CSRF rejection (`C-02`). Blocked UART `\r`/`\n`/control-char injection in `send_display` & `send_cam_flip` (`H-04`). Replaced shared `temp_speech.pcm` with per-request `NamedTemporaryFile`, semaphore concurrency cap & `try...finally` `browser.close()` in `decode_mp3_to_pcm.cjs` (`H-05`). Added POST body size caps (`413`), unknown-POST `404` (`M-07`), `state.lock` on idle serial reads (`M-08`), `DualEngineOrchestrator.set_mode()` validation (`M-09`), honest `/status` (`L-03`), and `allow_pickle=False` / `weights_only=True` in `build_clean_templates.py` & `train_signnet_v4.py`. Added `src/khkt_signcam/tests/test_phase1_security_bridge.py` (+32 tests). Commit: `1932218`. |
| **Cloudflare Worker Proxy & Firebase** | `M-10` (MED), `L-04` (LOW) | **FIXED** | Added `AbortSignal.timeout(10000)` + `504` timeout handling and defensive headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`) in `proxy/cloudflare-worker/worker.js`, plus hardened response headers in `firebase.json`. Added `tests/unit/blind-assist/workerSecurityHeaders.test.js`. Commit: `7a35760`. |
| **Android (`android/app/`)** | `H-03` (HIGH), `M-11` (MED) | **FIXED** | Enforced WebView `onPermissionRequest` origin allowlist (`https://localhost`, `capacitor://localhost`, `https://suachuadanhda-bnh.web.app`) and removed unknown-resource catch-all in `MainActivity.java` (`H-03`). Separated `activePermissionRequest` from `pendingPermissionQueue` to prevent cancel desync and set `android:allowBackup="false"` in `AndroidManifest.xml` (`M-11`). Added `tests/unit/ui-utils/androidAndFirebaseSecurity.test.js`. Commit: `7a35760`. |
| **Android (`android/app/`) — Backlog** | `H-02` (HIGH), `M-11` R8 `minifyEnabled` | **DEFERRED** | Per Red-Team `rt-fw-and`: blindly disabling `cleartextTrafficPermitted` / `MIXED_CONTENT_ALWAYS_ALLOW` breaks ESP32 SoftAP (`ws://192.168.4.1:81`) & STA LAN IPs. Deferred to a dedicated loopback `127.0.0.1` RFC1918 relay PR + ProGuard `@JavascriptInterface` keep-rule verification (see §6). |
| **Firmware (`firmware/src/main.cpp`)** | `H-08`, `H-09`, `H-10`, `H-11` (HIGH), `M-12`, `M-13`, `M-14` (MED), `L-05` (LOW) | **READ-ONLY (Q3)** | Strictly untouched (`FW 2026-12-14-VSL-V4-TFTBOT`). Documented with exact fix recipes, hardware invariants, and 7-module decomposition blueprint in [FIRMWARE_SPLIT_PLAN.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/FIRMWARE_SPLIT_PLAN.md) pending physical ESP32-S3 bench verification. |

---

## 2. File Counts & Disk Footprint — Deleted, Quarantined & Root Hygiene

Full audit trail & reversible manifest: **[CLEANUP_MANIFEST.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/archive/cleanup-2026-12/CLEANUP_MANIFEST.md)** (backed by [MOVE_LOG.csv](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/archive/cleanup-2026-12/MOVE_LOG.csv) and [restore.ps1](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/archive/cleanup-2026-12/restore.ps1)).

### 2.1 Cleanup & Quarantine Totals

| Action | Policy | Entries | Files | Exact Bytes | Size (MB) | Reversibility |
|---|---|---:|---:|---:|---:|---|
| **DELETE** | Regenerable caches **ONLY** (`.pytest_cache/`, `test-results/`, `android/app/build/test-results/`, 19× `__pycache__/`) | `22` dirs | `131` | `17,354,031` | **16.55 MB** | 100% auto-regenerated on `pytest` / Playwright runs *(note: inventory pre-trim peak was 55.38 MB)* |
| **QUARANTINE** | Moved reversibly to `archive/cleanup-2026-12/<old-path>` (`git rm --cached`, `.gitignore`-protected) | `97` entries | `130` | `28,287,605` | **26.98 MB** | **100% reversible** via `restore.ps1` + `MOVE_LOG.csv` |
| **TOTAL CLEANED** | Zero source/model/evidence loss | `119` entries | `261` | `45,641,636` | **43.53 MB** | Safe & auditable |

### 2.2 Quarantine Breakdown by Area

| Area | Entries | Files | Exact Bytes | Size (MB) | Key Notes |
|---|---:|---:|---:|---:|---|
| Repo Root — Legacy Scripts, Logs & Backups (§2A) | `46` | `46` | `5,131,737` | `4.89 MB` | One-off pose scripts, old backups (`app.html.bak`, `signLibrary_backup.js`), stale logs |
| Repo Root — Experimental Dirs (§2B) | `8` | `19` | `1,739,953` | `1.66 MB` | `test_board_moi/`, ad-hoc bring-up sketches & `.bin` dumps |
| `scripts/` Junk + Banned Script (§3A + RT-07) | `32` | `32` | `1,071,052` | `1.02 MB` | Includes banned `install-agent-ecosystem.mjs` & temporary PCM/PNG artifacts |
| `reports/` Synthetic Dumps & Unreferenced Captures (§4C) | `10` | `32` | `19,184,539` | `18.30 MB` | Preserved active `reports/figures/` (asserted by `ccdsStructure.test.js` & `index.html`) |
| `data/` Orphaned ONNX Sidecar (§6A) | `1` | `1` | `1,160,324` | `1.11 MB` | `data/processed/signnet.onnx.data` (0 refs; active `data/backups/` preserved) |
| **TOTAL QUARANTINED** | **`97`** | **`130`** | **`28,287,605`** | **`26.98 MB`** | Full list in [CLEANUP_MANIFEST.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/archive/cleanup-2026-12/CLEANUP_MANIFEST.md) |

### 2.3 Repository Root & Structural Hygiene — Before vs After

| Metric | Before (`f92053a`) | After (`4a20c7b`) | Delta |
|---|---:|---:|---|
| **Root Files on Disk** | **93** | **40** | **-53 (-57.0%)** (`46` quarantined + `7` KHKT submission docs moved to `docs/khkt-submission/`) |
| **Git-Tracked Root Files** | **77** | **37** | **-40 (-51.9%)** |
| **Top-Level `src/` Folders (Q1)** | **25** | **23** | **-2** (`src/iot/` → `src/hardware/`; `src/styles/` → `src/ui/styles/`) |
| **Flat Root `tests/*.test.js` Files** | **23** | **0** | **-23 (-100%)** (organized into `tests/unit/<domain>/` & `tests/integration/`) |
| **Active `scripts/` Organization** | Flat mix (~60 files) | **6 domain folders** | `bench/`, `build/`, `data/`, `esp32_bridge/`, `hardware/`, `ops/` (all depth shifts fixed) |

---

## 3. Largest Code Files — Before vs After Modularization

All line counts measured via exact physical newline count across `src/` (excluding Q6-exempt pure data/curriculum catalogs and test suites).

### 3.1 All 19 Refactored Monoliths (Phases 3B, 3C, 3D, 4 — 100% `<= 400` Lines)

| # | Original File (Before Path) | Phase | Before (Lines) | After Façade (Lines) | Extracted Subfolder & Modules | Max Module (Lines) | Reduction (Façade) |
|---:|---|---|---:|---:|---|---:|---:|
| 1 | `src/ui/themes/skeuomorphicDoodleTheme.css` | 3D | 4,336 | **23** | `src/ui/themes/doodle/` (`16` partials) | **360** | -99.5% |
| 2 | `src/styles/index.css` → `src/ui/styles/index.css` | 3A→3D | 3,425 | **15** | `src/ui/styles/base/` (`13` partials) | **394** | -99.6% |
| 3 | `src/ui/themes/responsive.css` | 3D | 1,839 | **10** | `src/ui/themes/responsive/` (`8` partials) | **364** | -99.5% |
| 4 | `src/recognition/dtwClassifier.js` | 3B | 1,682 | **165** | `src/recognition/classifiers/` (`7` modules) | **306** | -90.2% |
| 5 | `src/ui/controllers/SpeechTutorController.js` | 3C | 1,647 | **292** | `src/ui/controllers/speech-tutor/` (`7` modules) | **298** | -82.3% |
| 6 | `src/speechTutor/mouth3d/mouth3dRenderer.js` | 3C | 1,587 | **365** | `src/speechTutor/mouth3d/parts/` (`5` modules) | **342** | -77.0% |
| 7 | `src/khkt_signcam/data/build_online_vsl_dataset.py` | 4 | 1,527 | **375** | `src/khkt_signcam/data/dataset_builder/` (`5` + `__init__.py`) | **388** | -75.4% |
| 8 | `src/ui/controllers/TutorModeController.js` | 3C | 1,467 | **309** | `src/ui/controllers/tutor/` (`7` modules) | **258** | -78.9% |
| 9 | `src/khkt_signcam/data/video_landmark_extractor.py` | 4 | 1,439 | **235** | `src/khkt_signcam/data/landmark_extractor/` (`6` + `__init__.py`) | **327** | -83.7% |
| 10 | `src/conversation/sentenceBuilder.js` | 3B | 1,273 | **354** | `src/conversation/sentence/` (`6` modules) | **323** | -72.2% |
| 11 | `src/khkt_signcam/data/vsl_motion_library_builder.py` | 4 | 1,224 | **152** | `src/khkt_signcam/data/motion_builder/` (`6` + `__init__.py`) | **389** | -87.6% |
| 12 | `src/app/ui/globalEventBinder.js` | 3C | 1,143 | **177** | `src/app/ui/events/` (`5` modules) | **330** | -84.5% |
| 13 | `src/ui/render/signAvatar.js` | 3C | 1,120 | **322** | `src/ui/render/avatar2d/` (`5` modules) | **297** | -71.3% |
| 14 | `src/audio/tts.js` | 3B | 1,103 | **310** | `src/audio/tts/` (`5` modules) | **349** | -71.9% |
| 15 | `src/conversation/vietnameseToSignParser.js` | 3B | 1,102 | **45** | `src/conversation/parser/` (`6` modules) | **290** | -95.9% |
| 16 | `src/ui/controllers/BlindModeController.js` | 3C | 1,088 | **139** | `src/ui/controllers/blind/` (`5` modules) | **363** | -87.2% |
| 17 | `src/speechTutor/gestureEvaluator.js` | 3B | 1,000 | **355** | `src/speechTutor/evaluator/` (`6` modules) | **218** | -64.5% |
| 18 | `src/app/loop/inferenceLoopController.js` | 3B | 985 | **361** | `src/app/loop/` (`3` modules) | **322** | -63.4% |
| 19 | `src/ui/themes/brightTheme.css` | 3D | 551 | **8** | `src/ui/themes/bright/` (`2` partials) | **305** | -98.5% |
| — | **TOTAL (19 Monoliths → 19 Façades + 125 Submodules)** | **3B–4** | **28,538** | **4,012** | **122 domain modules/partials + 3 `__init__.py`** | **394 (`<= 400`)** | **100% `<= 400L`** |

### 3.2 Top 20 Largest Non-Data Code Files in `src/` — Before vs After Comparison

Every single P1 monolith (`>= 985L`, previously Ranks #1–#18 in `src/`) has been decomposed to `<= 400L`. The ceiling of the largest code file in `src/` fell from **4,336 lines → 909 lines (-79.0%)**.

| Rank | BEFORE (`f92053a` — `src/` Code Only) | Lines | AFTER (`4a20c7b` — `src/` Code Only, excl. Q6 Catalogs & Tests) | Lines | Wave-2 Priority |
|---:|---|---:|---|---:|---|
| 1 | `src/ui/themes/skeuomorphicDoodleTheme.css` | 4,336 | `src/ui/controllers/SettingsController.js` | **909** | P2 Backlog |
| 2 | `src/styles/index.css` | 3,425 | `src/camera/cameraManager.js` | **905** | P2 Backlog |
| 3 | `src/ui/themes/responsive.css` | 1,839 | `src/app/lifecycle/modeOrchestrator.js` | **897** | P2 Backlog |
| 4 | `src/recognition/dtwClassifier.js` | 1,682 | `src/hardware/tftAvatarStreamer.js` | **841** | P2 Backlog |
| 5 | `src/ui/controllers/SpeechTutorController.js` | 1,647 | `src/khkt_signcam/ml/finetune_online_vsl.py` | **830** | P2 Backlog |
| 6 | `src/speechTutor/mouth3d/mouth3dRenderer.js` | 1,587 | `src/recognition/vslBeamSearchDecoder.js` | **730** | P2 Backlog |
| 7 | `src/khkt_signcam/data/build_online_vsl_dataset.py` | 1,527 | `src/khkt_signcam/ml/train_signnet_v4.py` | **717** | P2 Backlog |
| 8 | `src/ui/controllers/TutorModeController.js` | 1,467 | `src/blind/gemini-live/index.js` | **688** | P2 Backlog |
| 9 | `src/khkt_signcam/data/video_landmark_extractor.py` | 1,439 | `src/khkt_signcam/ml/backtest_video.py` | **683** | P2 Backlog |
| 10 | `src/conversation/sentenceBuilder.js` | 1,273 | `src/blind/gemini-live/liveClient.js` | **619** | P2 Backlog |
| 11 | `src/khkt_signcam/data/vsl_motion_library_builder.py` | 1,224 | `src/recognition/segmenter.js` | **605** | P2 Backlog |
| 12 | `src/app/ui/globalEventBinder.js` | 1,143 | `src/learning/progress/unifiedDailyGoal.js` | **599** | P3 Backlog |
| 13 | `src/ui/render/signAvatar.js` | 1,120 | `src/speechTutor/scoring/handKinematics.js` | **583** | P3 Backlog |
| 14 | `src/audio/tts.js` | 1,103 | `src/learning/coach/vslGestureCoach.js` | **578** | P3 Backlog |
| 15 | `src/conversation/vietnameseToSignParser.js` | 1,102 | `src/avatar/rig/organicHumanoidBuilder.js` | **566** | P3 Backlog |
| 16 | `src/ui/controllers/BlindModeController.js` | 1,088 | `src/recognition/pipelines/observerPipeline.js` | **563** | P3 Backlog |
| 17 | `src/speechTutor/gestureEvaluator.js` | 1,000 | `src/learning/progress/vslProgressTracker.js` | **558** | P3 Backlog |
| 18 | `src/app/loop/inferenceLoopController.js` | 985 | `src/khkt_signcam/models/train_donate_a_cry.py` | **547** | P3 Backlog |
| 19 | `src/app/lifecycle/modeOrchestrator.js` | 896 | `src/speechTutor/speechPracticeEngine.js` | **543** | P3 Backlog |
| 20 | `src/ui/controllers/SettingsController.js` | 895 | `src/speechTutor/mouth3d/vietnameseLipSync.js` | **539** | P3 Backlog |

*(Note: Pure declarative data/ontology catalogs exempt per Q6—such as `vslCorpusLessons.js`, `speechCurriculum.js`, `extendedLessons.js`, `lessonGestureProfiles.js`, `vslCurriculumMaster.js`, `signs_*_catalog.py`, `signCurriculum.js`, `greetingsPoses.js`, `defaultDataset.js`—were intentionally left intact. `firmware/src/main.cpp` [1,904L] is Q3-deferred pending physical hardware confirmation.)*

---

## 4. Annotated New Directory Tree

```text
KHKT-SignCam/                           # 40 root files (down from 93; -57.0%)
├── index.html                          # Landing page entrypoint (Vite)
├── app.html                            # Canonical Studio SPA entrypoint
├── spa.html                            # Byte-identical mirror of app.html (enforced by sync-spa-html.mjs --check)
├── package.json / vite.config.js       # Build, Vite chunks, Vitest config, prebuild hooks
├── firebase.json / .firebaserc         # Firebase Hosting rewrites & hardened security headers
├── capacitor.config.json               # Capacitor Android wrapper config
├── playwright*.config.ts / pytest.ini  # E2E & Python test configs
├── AGENTS.md / GEMINI.md / ANCHOR.md   # Agent rules & session memory
│
├── src/                                # 23 top-level folders (consolidated from 25 via Q1)
│   ├── app/
│   │   ├── loop/                       # inferenceLoopController.js + 3 extracted loop helpers (<=361L)
│   │   ├── ui/events/                  # globalEventBinder.js + 5 domain event binders (<=330L)
│   │   ├── lifecycle/ / blind/ / media/
│   ├── audio/
│   │   ├── tts.js                      # Façade (310L)
│   │   └── tts/                        # 5 extracted modules: Config, VoiceResolver, Esp32Bridge, Playback, Chime
│   ├── avatar/                         # 3D Three.js avatar renderer, rig, poses, motion
│   ├── blind/                          # Mobility, Gemini Live (opt-in), haptic, detectors, speech governor
│   ├── camera/                         # CameraManager (Webcam, ESP32 USB/WS)
│   ├── config/                         # 8-mode configuration & constants
│   ├── conversation/
│   │   ├── parser/                     # vietnameseToSignParser.js façade (45L) + 6 modules (<=290L)
│   │   └── sentence/                   # sentenceBuilder.js façade (354L) + 6 modules (<=323L)
│   ├── core/                           # DomRegistry (deduped), onnxRuntime, TabLifecycleManager
│   ├── data/                           # Vocab, curriculum catalogs (Q6), DatasetStore
│   ├── domains/                        # ONNX inference engines (sign, audio, vision, speech)
│   ├── hardware/                       # [Q1 MERGED] esp32Controller.js (from src/iot/), DeviceHub, tftAvatarStreamer
│   ├── i18n/ / infrastructure/ / learning/ / router/ / utils/ / vision/ / workers/
│   ├── recognition/
│   │   ├── dtwClassifier.js            # Façade (165L)
│   │   └── classifiers/                # 7 zero-alloc DTW / LB_Keogh / pool-matcher modules (<=306L)
│   ├── speechTutor/
│   │   ├── gestureEvaluator.js         # Façade (355L) + evaluator/ (6 modules <=218L)
│   │   └── mouth3d/parts/              # mouth3dRenderer.js façade (365L) + 5 3D/2D geometry modules (<=342L)
│   ├── ui/
│   │   ├── controllers/
│   │   │   ├── blind/                  # BlindModeController.js façade (139L) + 5 modules (<=363L)
│   │   │   ├── speech-tutor/           # SpeechTutorController.js façade (292L) + 7 modules (<=298L)
│   │   │   └── tutor/                  # TutorModeController.js façade (309L) + 7 modules (<=258L)
│   │   ├── render/avatar2d/            # signAvatar.js façade (322L) + 5 2D canvas modules (<=297L)
│   │   ├── styles/base/                # [Q1 MERGED] index.css façade (15L) + 13 CSS partials (<=394L)
│   │   └── themes/                     # bright/ (2), doodle/ (16), responsive/ (8) cascade-preserving partials
│   └── khkt_signcam/                   # Python ML & VSL pipeline (129 .py files, 0 circular imports)
│       ├── data/
│       │   ├── dataset_builder/        # build_online_vsl_dataset.py façade (375L) + 5 modules
│       │   ├── landmark_extractor/     # video_landmark_extractor.py façade (235L) + 6 modules
│       │   └── motion_builder/         # vsl_motion_library_builder.py façade (152L) + 6 modules
│       ├── features/ / ml/ / models/ / benchmarks/ / video/ / utils/ / tests/
│
├── scripts/                            # Organized into 6 domain folders (all depth shifts fixed)
│   ├── bench/                          # Latency, 100-sentence & VSL Dir-A eval benchmarks
│   ├── build/                          # copy-wasm.mjs, sync-spa-html.mjs (Q4), build-apk.{bat,sh}, resize_pwa_icons.py
│   ├── data/                           # VRM & dataset utilities
│   ├── esp32_bridge/                   # Hardened loopback bridge (127.0.0.1, CORS/CSRF, UART sanitizer, token proxy)
│   ├── hardware/                       # Boot log capture, font gen, PCM player, hardware checks
│   ├── ops/                            # install-skills.mjs (fixed), run-devtools-audit.mjs, verify-setup.ps1
│   ├── decode_mp3_to_pcm.cjs           # Hardened try/finally Chromium decoder (runtime-invoked by bridge)
│   └── package-release.mjs             # Release dry-run & bundler (+ release-components.json)
│
├── tests/                              # 0 flat root JS tests (all 23 migrated to domain folders)
│   ├── unit/<domain>/                  # 17 domain folders (audio, audio-dsp, avatar, blind-assist, camera, ...)
│   ├── integration/                    # Cross-module & UI integration suites
│   ├── e2e/                            # Playwright 5-spec suite (89/89 PASS) + atomic mobileAuditHelper.ts
│   ├── e2e_vsl_pipeline/               # Dedicated Python ML E2E pipeline suite (protected)
│   └── test_esp32_bridge_token_proxy.py# Bridge & token proxy security tests
│
├── android/                            # Capacitor Android wrapper (H-03/M-11 hardened; debug APK verified 111.35 MB)
├── firmware/                           # ESP32-S3 firmware (READ-ONLY per Q3; see FIRMWARE_SPLIT_PLAN.md)
├── proxy/cloudflare-worker/            # Hardened Gemini Live ephemeral token proxy (timeout + security headers)
├── public/                             # Static web assets, local MediaPipe/ORT WASM, local ONNX/TFLite models
├── docs/                               # hardware/, khkt-submission/ (consolidated KHKT docs), plans/, poster/
├── reports/                            # figures/ (protected), vsl-v4/, archive/, repo-audit/ (all Phase 0–5 reports)
└── archive/cleanup-2026-12/            # Reversible quarantine (130 files / 26.98 MB) + MANIFEST + MOVE_LOG + restore.ps1
```

---

## 5. Verbatim Verification Outputs, Local Commits & Rollback Commands

### 5.1 TypeScript Typecheck (`npm run typecheck` — exit `0`)
```text
=== TYPECHECK ===

> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json

TYPECHECK_EXIT=0
```

### 5.2 Vitest Unit & Integration Suite (`npx vitest run` — exit `0`)
```text
 ✓ tests/unit/sign-recognition/realVslTemplates.test.js (5 tests) 12038ms
   ✓ Real VSL Templates (Huấn luyện từ dữ liệu người Điếc VOYA_VSL) > Tất cả 161 biểu mẫu trọng tâm có cấu trúc 35 timesteps x 162 chiều 11805ms

 Test Files  137 passed (137)
      Tests  1154 passed (1154)
   Start at  16:56:27
   Duration  30.36s (transform 12.85s, setup 0ms, collect 43.88s, tests 44.64s, environment 57ms, prepare 63.24s)

VITEST_EXIT=0
```

### 5.3 Pytest Python ML & Bridge Suite (`.\.venv\Scripts\pytest.exe src\khkt_signcam\ tests\test_esp32_bridge_token_proxy.py -q` — exit `0`)
```text
..................sss................................................... [ 32%]
........................................................................ [ 65%]
........................................................................ [ 97%]
.....                                                                    [100%]
-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
218 passed, 3 skipped, 49 warnings in 72.94s (0:01:12)
PYTEST_EXIT=0
```

### 5.4 Production Build & HTML Parity Gate (`npm run build` — exit `0`)
```text
=== BUILD ===

> signcam-studio@2.9.0 prebuild
> node scripts/build/copy-wasm.mjs && node scripts/build/sync-spa-html.mjs --check

[copy-wasm] Đã copy 4 file → public/wasm
[copy-wasm] Đã copy 8 file ORT → public/ort-wasm
[copy-wasm] Bo qua copy APK (Spark plan cam file thuc thi). Dat SIGNCAM_INCLUDE_APK=1 neu da len Blaze.
[sync-spa-html] OK: app.html and spa.html are byte-identical (143592 bytes, sha256=05ef7702f595b51f0c24eb70b3b5f831e82c55fd946a34719733b0374cf96a18).

> signcam-studio@2.9.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 282 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                                                        82.86 kB │ gzip:  18.72 kB
dist/app.html                                                         137.12 kB │ gzip:  32.51 kB
dist/spa.html                                                         137.12 kB │ gzip:  32.51 kB
dist/assets/signcam_hardware_schematic_1791087338539-D8Q7JsKm.jpg     779.84 kB
dist/assets/profile-CgFUaM26.png                                    1,254.51 kB
dist/assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm              29,520.97 kB
dist/assets/main-Bw9O_BL3.css                                          42.24 kB │ gzip:   9.49 kB
dist/assets/skeuomorphicDoodleTheme-Bjz_r9_u.css                      158.55 kB │ gzip:  25.28 kB
dist/assets/onnxRuntime-DyVFQIXg.js                                     0.79 kB │ gzip:   0.49 kB
dist/assets/audioMelInference-5evewr2y.js                               2.22 kB │ gzip:   1.19 kB
dist/assets/mouthShapeInference-BLJA7HJH.js                             2.47 kB │ gzip:   1.32 kB
dist/assets/audioDescription-CKJhHgGC.js                                3.31 kB │ gzip:   1.49 kB
dist/assets/speechQueue-CFyrhcwV.js                                     3.53 kB │ gzip:   1.21 kB
dist/assets/voiceGovernor-CevpeZe9.js                                   3.93 kB │ gzip:   1.38 kB
dist/assets/dsp-Tfx9m9Nt.js                                             6.59 kB │ gzip:   2.16 kB
dist/assets/geminiOrchestrator-Q10VejM7.js                              8.80 kB │ gzip:   3.82 kB
dist/assets/vendor-confetti-B5JVzsfH.js                                10.66 kB │ gzip:   4.28 kB
dist/assets/AvatarHeroController-CtXvoZtU.js                           12.29 kB │ gzip:   4.52 kB
dist/assets/signNetInference-Ci1389ml.js                               12.62 kB │ gzip:   4.20 kB
dist/assets/BlindModeController-S-Q82T8j.js                            26.54 kB │ gzip:   7.96 kB
dist/assets/index-BwI0tb5Z.js                                          38.68 kB │ gzip:  11.93 kB
dist/assets/TutorModeController-C8zGPVM2.js                            61.23 kB │ gzip:  20.21 kB
dist/assets/threeAvatarRenderer-DjOCtpX7.js                            81.61 kB │ gzip:  20.16 kB
dist/assets/mobilityAssistant-BGXPyeNF.js                              98.78 kB │ gzip:  31.82 kB
dist/assets/vendor-mediapipe-NgoSweVK.js                              125.30 kB │ gzip:  38.18 kB
dist/assets/SpeechTutorController-BbL--PCn.js                         162.58 kB │ gzip:  49.07 kB
dist/assets/speechCurriculum-DsTppNgz.js                              196.75 kB │ gzip:  63.66 kB
dist/assets/vendor-onnx-B0peBxyq.js                                   418.29 kB │ gzip: 114.95 kB
dist/assets/vendor-genai-C8MlcuCh.js                                  420.99 kB │ gzip:  74.50 kB
dist/assets/vendor-three-BzAqkZVy.js                                  542.42 kB │ gzip: 135.55 kB
dist/assets/main-BoQCWXfY.js                                          622.01 kB │ gzip: 179.57 kB

✓ built in 6.17s
BUILD_EXIT=0
```

### 5.5 Playwright 5-Spec E2E Suite (from [\_p5\_playwright.log](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/_p5_playwright.log) — **89/89 PASS**)
All 9 WCAG 2.2 AA accessibility tests, 3 E6 360px toast tests, 8-mode switching test, 10 live route tests, 3 smoke shell tests, 54 mobile/tablet responsive matrix cells (360×640, 375×667, 390×844, 412×915, 667×375, 768×1024 — `ovf=0px`, `ovl=0`, `occ=0`, `touch<44=0`, `blind<56=0`, `pErr=0`), and all 9 desktop 1280×800 visual regression cells (`diff <= 0.61%`) passed:
```text
Running 89 tests using 1 worker
...
AUDIT | landing      | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=3 | sub<18=0 | diff=0.00% | pErr=0
  ok 81 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] landing (/) (2.6s)
AUDIT | pov-speak    | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=11 | sub<18=0 | diff=0.01% | pErr=0
  ok 82 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] pov-speak (/app/dich-pov) (4.5s)
[desktop-diff] pov-avatar: raw=0.85% -> layout=0.28% | masked=[#heroAvatarCanvas(298,214,934x496), #appToast(416,68,452x62)]
AUDIT | pov-avatar   | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=5 | sub<18=0 | diff=0.28%(raw=0.85%) | pErr=0
  ok 83 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] pov-avatar (/app/robot-avatar) (7.0s)
AUDIT | observer     | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=11 | sub<18=0 | diff=0.31% | pErr=0
  ok 84 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] observer (/app/quan-sat-doi-dien) (5.9s)
AUDIT | learn        | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=26 | sub<18=0 | diff=0.61% | pErr=0
  ok 85 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] learn (/app/hoc-ky-hieu) (9.2s)
AUDIT | speech-tutor | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=40 | sub<18=0 | diff=0.00% | pErr=0
  ok 86 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] speech-tutor (/app/luyen-phat-am) (9.4s)
AUDIT | blind        | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=32 | sub<18=0 | diff=0.00% | pErr=0
  ok 87 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] blind (/app/dan-duong-khiem-thi) (6.5s)
[desktop-diff] hearing: raw=2.30% -> layout=0.01% | masked=[#appToast(416,68,452x62)]
AUDIT | hearing      | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=13 | sub<18=0 | diff=0.01%(raw=2.30%) | pErr=0
  ok 88 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] hearing (/app/tro-thinh) (4.9s)
[desktop-diff] settings: raw=2.28% -> layout=0.01% | masked=[#appToast(416,68,452x62)]
AUDIT | settings     | 1280x800 | ovf=0px(iw=1280,off=0) | ovl=0(bot=0) | occ=0 | touch<44=0 | font<12=15 | sub<18=0 | diff=0.01%(raw=2.28%) | pErr=0
  ok 89 tests\e2e\responsive.spec.ts:84:7 › Matrix 1280x800 (desktop) › audit [1280x800] settings (/app/cai-dat) (4.7s)

  89 passed (8.5m)
```

### 5.6 Package Release Dry-Run (`node scripts/package-release.mjs --dry-run` — exit `0`)
```text
=== PACKAGE RELEASE DRY-RUN ===

=== source ===
  file: 1442 | tong dung luong: 206.0 MB

=== dataset ===
  file: 515 | tong dung luong: 281.6 MB

=== models ===
  file: 22 | tong dung luong: 72.6 MB

[DRY-RUN] khong tao file. Dung len thu muc release/ neu chay khong co --dry-run.
RELEASE_EXIT=0
```

### 5.7 Static Integrity Checks (Circular Imports, Broken Paths & Secret Scan)
```text
# JS/TS circular imports across src/ (Tarjan SCC + self-loops)
JS_FILES_SCANNED=294
JS_CYCLES_SCC=0
JS_SELF_LOOPS=0

# Python circular imports across src/khkt_signcam/ (AST + Tarjan SCC + self-loops)
PY_FILES_SCANNED=129
PY_CYCLES_SCC=0
PY_SELF_LOOPS=0

# Broken-path scan across index.html, app.html, spa.html, package.json,
# scripts/release-components.json, vite.config.js, firebase.json, .github/workflows/ci.yml,
# and all src/ui/**/*.css @import chains
BROKEN_PATHS_COUNT=1
BROKEN: index.html: ./profiile.png
# Note: index.html:1950 primary src="./profile.png" EXISTS (bundled in dist/assets/profile-CgFUaM26.png);
# only the pre-existing inline onerror fallback string `./profiile.png` has a typo (logged in §6).

# Hardcoded API key scan across src/, public/, dist/, scripts/, proxy/, android/app/src/
# Patterns: AIza[0-9A-Za-z_-]{35}, sk-, ghp_, AKIA
SECRET_FILES_SCANNED=673
SECRET_HITS=0
```

### 5.8 Android Debug APK Smoke Build (`npx cap sync android` + `.\gradlew.bat assembleDebug --console=plain` — exit `0`)
```text
=== CAP SYNC ANDROID ===
√ Copying web assets from dist to android\app\src\main\assets\public in 221.42ms
√ Creating capacitor.config.json in android\app\src\main\assets in 1.28ms
√ copy android in 239.44ms
√ Updating Android plugins in 2.60ms
√ update android in 78.78ms
[info] Sync finished in 0.397s
CAP_SYNC_EXIT=0
=== GRADLE ASSEMBLE DEBUG ===
...
> Task :app:packageDebug
> Task :app:createDebugApkListingFileRedirect UP-TO-DATE
> Task :app:assembleDebug

BUILD SUCCESSFUL in 56s
93 actionable tasks: 29 executed, 64 up-to-date
GRADLE_EXIT=0
APK_PATH=C:\Users\ADMIN\Downloads\KHKT-SignCam\android\app\build\outputs\apk\debug\app-debug.apk
APK_SIZE_BYTES=116754446
APK_SIZE_MB=111.35
```

### 5.9 Full List of Local Commits (`git log --oneline f92053a..HEAD`)
*(16 local commits on `chore/repo-restructure-2026-12` on top of baseline snapshot `f92053a`; none pushed or deployed)*
```text
4a20c7b refactor(css): split 4 large CSS stylesheets into 39 cascade-preserving partials <=400L
baf7d6f refactor(ui): modularize 6 large UI controllers & renderers <=400L with facade preservation
1e92ae8 refactor(structure): update HTML, test, and doc references for Q1 src/hardware & src/ui/styles
261ff09 refactor(python): modularize 3 large ML data pipeline files (dataset, extractor, motion) <=400L
9bf098b refactor(js): modularize 6 large core JS files (tts, parser, sentence, dtw, loop, evaluator) <=400L
fda2d65 refactor(structure): merge src/iot into src/hardware and src/styles into src/ui/styles (Q1)
44c8938 chore(cleanup): commit quarantine manifest, MOVE_LOG.csv and restore.ps1
c2f6456 chore(tests): organize 23 root JS tests into tests/unit/<domain> and tests/integration
cf9ec33 chore(scripts,html): organize scripts into subfolders, fix depth shifts, add Q4 app/spa HTML parity check
449e586 chore(cleanup): quarantine 130 legacy files to archive/cleanup-2026-12, move KHKT docs & archive old reports
7a35760 fix(android,proxy): enforce WebView origin allowlist, fix permission queue, harden headers (H-03/M-10/M-11)
1932218 fix(bridge,ml): bind loopback, enforce CORS/CSRF, block UART injection, disallow pickle (C-02/H-04/H-05)
f18d15d fix(frontend): harden timers, pitch perf, DomRegistry dupes, stale ACK, atomic E2E write (H-06/H-07)
b99b80e fix(security): eliminate DOM XSS, sanitize URLs/iframes, validate hardware host (C-03/C-04)
cf00153 fix(ci): remove stray diff headers in 21 files and harden ci.yml (C-01/H-01/H-12)
feae35c docs(audit): record Phase -1 baseline and Phase 0 12-agent audit + red-team reports
```

### 5.10 Exact Rollback Command for Quarantined Files (`archive/cleanup-2026-12/restore.ps1`)
```powershell
# 1. Dry-run preview (no files moved):
powershell -ExecutionPolicy Bypass -File archive/cleanup-2026-12/restore.ps1 -DryRun

# 2. Restore all 130 quarantined files to their exact original paths:
powershell -ExecutionPolicy Bypass -File archive/cleanup-2026-12/restore.ps1
```

---

## 6. Pending Decisions for User (Backlog — Action Requires Explicit Approval)

| # | Decision Topic | Scope & Impact | Recommended Path & Gate |
|---:|---|---|---|
| **1** | **Permanent Deletion of Quarantined Archive** | `archive/cleanup-2026-12/` holds `130` legacy files (**26.98 MB**), currently gitignored and 100% restorable via `restore.ps1`. | Keep for 1–2 working sessions (or until after KHKT demo), then permanently delete local archived files if nothing needed rollback. |
| **2** | **ESP32-S3 Firmware Modular Split & Security Fixes (Q3)** | `firmware/src/main.cpp` (`1,904` lines) + `8` firmware findings (`H-08`..`H-11`, `M-12`..`M-14`, `L-05`) are intentionally **UNTOUCHED** per Q3 hardware gate. | First flash & bench-verify `FW 2026-12-14-VSL-V4-TFTBOT` on physical ESP32-S3 (TFT + Speaker + Mic + Camera + TFT Robot Bot). Only after confirmation, execute [FIRMWARE_SPLIT_PLAN.md](file:///c:/Users/ADMIN/Downloads/KHKT-SignCam/reports/repo-audit/FIRMWARE_SPLIT_PLAN.md) (7 modules + pinout SSOT + dual-port HTTP/stream fix). |
| **3** | **Q5 ORT WASM Deduplication (`-86.94 MB`)** | `dist/` and Android APK (`111.35 MB`) currently ship `115.14 MB` of ORT WASM (`86.99 MB` in `ort-wasm/` + `28.15 MB` dead duplicate in `dist/assets/`). | Stage 1: narrow `scripts/build/copy-wasm.mjs` to `ort-wasm-simd-threaded.jsep.{mjs,wasm}` (`-58.79 MB`). Stage 2: add `resolve.conditions: ['onnxruntime-web-use-extern-wasm']` in `vite.config.js` (`-28.15 MB`). Verify on all 3 targets (`vite dev`, `vite build`/Hosting, physical Android APK). |
| **4** | **Unused npm Dependencies & Unused Runtime Models** | **Deps:** `@wokwi/elements` (0 refs) and `kalidokit` (0 npm imports; pure local math solver) are unused; `@pixiv/three-vrm` & `@capacitor/cli` belong in `devDependencies`. **Models:** `9.87 MB` immediately unused in `public/models/` (`base.glb`, `base.vrm`, `signnet2_fp32.onnx{,.data}`, `visionnet_int8.onnx`), up to `27.64 MB` if legacy `real_vsl_templates.json` (`16.42 MB`, currently asserted by `test_vsl_v4_phase3.py`) is archived. | Approve a dedicated cleanup PR to prune unused `package.json` entries and archive dead models after updating `test_vsl_v4_phase3.py` if retiring `real_vsl_templates.json`. |
| **5** | **Android `H-02` Loopback Relay & Release R8 Minification** | `network_security_config.xml` currently retains cleartext allowance and `MainActivity.java` retains `MIXED_CONTENT_ALWAYS_ALLOW` so WebView can reach ESP32 SoftAP (`ws://192.168.4.1:81`) and dynamic STA LAN IPs; `minifyEnabled` is `false` until `@JavascriptInterface` keep rules are tested. | Implement an in-app Android `127.0.0.1` loopback proxy relaying strictly to RFC1918 ESP32 IPs, then flip `<base-config cleartextTrafficPermitted="false">` and enable `minifyEnabled true` with verified ProGuard rules in `android/app/proguard-rules.pro`. |
| **6** | **Git LFS, Wave-2 Splits & Minor Polish** | (a) **Git LFS:** Track large immutable binaries (`public/models/*.task`, `*.tflite`, `*.onnx`, `reports/figures/*.png`) via Git LFS before pushing to remote if repository size becomes a concern. (b) **Wave-2 Splits:** Remaining P2 files (`539L–909L`, led by `SettingsController.js` 909L and `cameraManager.js` 905L) can be split in a future pass if desired. (c) **Tiny Typo:** Fix pre-existing `index.html:1950` `onerror="... './profiile.png'"` and deduplicate root `profile.png` (`1.20 MB`) against `public/profile.png`. (d) **Regenerate `MANIFEST.json`** and decide whether to commit/merge `chore/repo-restructure-2026-12` into `main` & deploy. | Confirm preferred priorities before any remote push or Firebase Hosting deploy. |
