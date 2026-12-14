# Restructure & Large-File Modularization Plan (`KHKT-SignCam`)

- **Branch:** `chore/repo-restructure-2026-12`
- **Phase:** Phase 0 (Read-Only Planning — NO source/config/test files modified)
- **Scope Owner:** `@ra-p0-split-plan`
- **Date:** 2026-12-14
- **Companion Reports:**
  - `reports/repo-audit/DECISIONS.md` (Phase -1 decision log)
  - `reports/repo-audit/CLEANUP_INVENTORY.md` (Phase 2 cleanup & quarantine inventory)
  - `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md` (Q3-deferred `firmware/src/main.cpp` modularization plan)
  - `reports/repo-audit/_draft_audit_code.md` & `_draft_audit_dead.md` (Phase 1 bug/security & dead-code inputs)

---

## 0. Verified Baseline Snapshot

Recorded from Phase -1 logs (`reports/repo-audit/_base_*.log`):

| Verification Gate | Command | Baseline Result |
|---|---|---|
| TypeScript check | `npm run typecheck` | **PASS** (0 errors) |
| Unit & Integration tests | `npm run test` (`vitest run`) | **PASS** — `131` test files, `1,104` tests passed (`24.56s`) |
| Python test suite | `pytest` (`src/khkt_signcam/tests`) | **PASS** — `186` passed, `3` skipped (`54.40s`) |
| Release packaging check | dry-run (`scripts/release-components.json`) | **PASS** — `source` (1,343 files / 212.3 MB), `dataset` (516 / 282.8 MB), `models` (22 / 72.6 MB) |
| HTML parity check | SHA-256 `app.html` vs `spa.html` | **EQUAL** — `143,589` bytes (`8A3BEC8732E39D64DE60A852E8F6BA8EDD7CCB03D365478E32B16823604EF5F2`) |

### Executive Counts (Read-Only Audit)

- **Files > 400 physical lines across `src/` & `scripts/`** (`.js/.mjs/.cjs/.ts/.tsx/.jsx/.css/.py`, excluding `node_modules/`, `.venv/`, `dist/`, `android/build/`, `firmware/.pio/`, `__pycache__/`, and JSON data): **`82` files**
  - **Code (Runtime `src/` JS/TS/UI/CSS/Python):** `62` files (`42` JS/TS, `4` CSS, `16` Python runtime/ML)
  - **Data/Catalog (Exempt per Q6):** `11` files (`8` JS curriculum/pose/dataset catalogs + `3` Python ontology catalogs)
  - **Python Test Suites (Exempt from runtime split):** `2` files
  - **Tooling / Benchmark / Bridge Scripts (`scripts/`):** `7` files (`5` `.mjs` benchmarks + `2` Python ESP32 bridge files)
- **Firmware C++ (`firmware/src/main.cpp`):** **`1,904` lines** — **Q3-DEFERRED** (covered exclusively in `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`; MUST NOT be edited until physical ESP32-S3 hardware verification of `FW 2026-12-14-VSL-V4-TFTBOT`).
- **Q1 Top-Level `src/` Consolidation:** `25` → **`23`** folders (`src/iot/` → `src/hardware/` with 1 runtime import; `src/styles/` → `src/ui/styles/` with 6 active HTML/test refs vs 7 if moving `src/ui/themes/`; zero other top-level folders renamed/merged).
- **Q4 HTML Parity Strategy:** Keep **both** `app.html` and `spa.html` at root; designate `app.html` as canonical editable source; add `scripts/build/sync-spa-html.mjs` (`--write` / `--check`) + `prebuild` hook + Vitest byte-parity test `tests/unit/ui-utils/htmlParity.test.js`.

---

## 1. Large-File Scan (> 400 Physical Lines Across `src/` & `scripts/`)

Line counts measured via exact physical line count (`[System.IO.File]::ReadAllLines(path).Length`, equivalent to `wc -l`).

> **Q3 Deferral Notice:** `firmware/src/main.cpp` (`1,904` lines, C++) is intentionally excluded from Phase 3–4 execution and tracked separately in `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`. Do **not** touch `firmware/src/main.cpp` until `FW 2026-12-14-VSL-V4-TFTBOT` is confirmed on physical ESP32-S3 hardware.

### 1.1 Top 30 Largest Code & Data Files (`src/` + `scripts/`)

| Rank | File | Physical Lines | Ext | Category (Q6) | Split Priority | Target Phase |
|---:|---|---:|:---:|---|---|---|
| 1 | `src/ui/themes/skeuomorphicDoodleTheme.css` | 4,336 | `.css` | Code (CSS Theme) | **P1 (LAST in 3D)** | Phase 3D |
| 2 | `src/styles/index.css` *(→ `src/ui/styles/index.css`)* | 3,425 | `.css` | Code (CSS Base) | **P1** | Phase 3A move → 3D split |
| 3 | `src/ui/themes/responsive.css` | 1,839 | `.css` | Code (CSS Responsive) | **P1** | Phase 3D |
| 4 | `src/recognition/dtwClassifier.js` | 1,682 | `.js` | Code (Core JS) | **P1** | Phase 3B |
| 5 | `src/ui/controllers/SpeechTutorController.js` | 1,647 | `.js` | Code (UI Controller) | **P1** | Phase 3C |
| 6 | `src/speechTutor/mouth3d/mouth3dRenderer.js` | 1,587 | `.js` | Code (UI 3D Renderer) | **P1** | Phase 3C |
| 7 | `src/khkt_signcam/data/build_online_vsl_dataset.py` | 1,527 | `.py` | Code (Python Pipeline) | **P1** | Phase 4 |
| 8 | `src/ui/controllers/TutorModeController.js` | 1,467 | `.js` | Code (UI Controller) | **P1** | Phase 3C |
| 9 | `src/khkt_signcam/data/video_landmark_extractor.py` | 1,439 | `.py` | Code (Python Pipeline) | **P1** | Phase 4 |
| 10 | `scripts/bench/vsl_dir_a_eval.mjs` | 1,413 | `.mjs` | Code (Bench Script) | **P3 (Optional/Defer)** | Backlog |
| 11 | `src/conversation/sentenceBuilder.js` | 1,273 | `.js` | Code + Rules Data | **P1** | Phase 3B |
| 12 | `src/khkt_signcam/data/vsl_motion_library_builder.py` | 1,224 | `.py` | Code (Python Pipeline) | **P1** | Phase 4 |
| 13 | `src/app/ui/globalEventBinder.js` | 1,143 | `.js` | Code (UI Event Binder) | **P1** | Phase 3C |
| 14 | `src/data/curriculum/vslCorpusLessons.js` | 1,126 | `.js` | **Data/Catalog (Q6)** | **Exempt — No Split** | — |
| 15 | `src/ui/render/signAvatar.js` | 1,120 | `.js` | Code (UI 2D Renderer) | **P1** | Phase 3C |
| 16 | `scripts/benchmark-3tier-latency.mjs` | 1,115 | `.mjs` | Code (Bench Script) | **P3 (Optional/Defer)** | Phase 2 move (`scripts/bench/`) |
| 17 | `src/audio/tts.js` | 1,103 | `.js` | Code (Core JS) | **P1** | Phase 3B |
| 18 | `src/conversation/vietnameseToSignParser.js` | 1,102 | `.js` | Code + Dict Data | **P1** | Phase 3B |
| 19 | `src/ui/controllers/BlindModeController.js` | 1,088 | `.js` | Code (UI Controller) | **P1** | Phase 3C |
| 20 | `src/speechTutor/gestureEvaluator.js` | 1,000 | `.js` | Code (Core JS) | **P1** | Phase 3B |
| 21 | `src/app/loop/inferenceLoopController.js` | 985 | `.js` | Code (Core JS) | **P1** | Phase 3B |
| 22 | `src/speechTutor/speechCurriculum.js` | 964 | `.js` | **Data/Catalog (Q6)** | **Exempt — No Split** | — |
| 23 | `scripts/benchmark-100-sentences.mjs` | 927 | `.mjs` | Code (Bench Script) | **P3 (Optional/Defer)** | Phase 2 move (`scripts/bench/`) |
| 24 | `src/app/lifecycle/modeOrchestrator.js` | 896 | `.js` | Code (Core JS) | **P2** | Phase 3B |
| 25 | `src/ui/controllers/SettingsController.js` | 895 | `.js` | Code (UI Controller) | **P2** | Phase 3C |
| 26 | `src/camera/cameraManager.js` | 858 | `.js` | Code (Core JS) | **P2** | Phase 3B |
| 27 | `src/hardware/tftAvatarStreamer.js` | 842 | `.js` | Code (Core JS) | **P2** | Phase 3B |
| 28 | `src/khkt_signcam/ml/finetune_online_vsl.py` | 829 | `.py` | Code (Python ML) | **P2** | Phase 4 |
| 29 | `src/speechTutor/curriculum/extendedLessons.js` | 806 | `.js` | **Data/Catalog (Q6)** | **Exempt — No Split** | — |
| 30 | `src/speechTutor/scoring/lessonGestureProfiles.js` | 732 | `.js` | **Data/Catalog (Q6)** | **Exempt — No Split** | — |

### 1.2 Complete Companion Inventory (Ranks 31–82, All Remaining > 400-Line Files)

| Rank | File | Lines | Category (Q6) | Split Priority & Target Phase |
|---:|---|---:|---|---|
| 31 | `src/recognition/vslBeamSearchDecoder.js` | 729 | Code + N-gram Data | **P2** — Phase 3B (extract priors table + decoder) |
| 32 | `src/khkt_signcam/ml/train_signnet_v4.py` | 716 | Code (Python ML) | **P2** — Phase 4 |
| 33 | `src/blind/gemini-live/index.js` | 687 | Code (Core JS) | **P2** — Phase 3B |
| 34 | `src/khkt_signcam/ml/backtest_video.py` | 682 | Code (Python ML) | **P2** — Phase 4 |
| 35 | `scripts/bench/live_latency.mjs` | 621 | Code (Bench Script) | P3 — Defer |
| 36 | `src/blind/gemini-live/liveClient.js` | 618 | Code (Core JS) | **P2** — Phase 3B |
| 37 | `src/khkt_signcam/tests/test_video_landmark_extractor.py` | 609 | Test Suite | Exempt (Test) |
| 38 | `src/recognition/segmenter.js` | 604 | Code (Core JS) | **P2** — Phase 3B |
| 39 | `src/learning/progress/unifiedDailyGoal.js` | 598 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 40 | `src/speechTutor/scoring/handKinematics.js` | 582 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 41 | `scripts/esp32_bridge/gemini_token_proxy.py` | 579 | Code (Bridge Python) | P3 — Phase 4 (Optional) |
| 42 | `src/learning/coach/vslGestureCoach.js` | 577 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 43 | `src/data/curriculum/vslCurriculumMaster.js` | 567 | **Data/Catalog (Q6)** | Exempt — No Split |
| 44 | `src/avatar/rig/organicHumanoidBuilder.js` | 565 | Code (3D Rig JS) | P3 — Phase 3B (Wave 2) |
| 45 | `src/recognition/pipelines/observerPipeline.js` | 562 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 46 | `scripts/calibrate-robot-vs-human.mjs` | 562 | Code (Tool Script) | P3 — Defer |
| 47 | `src/khkt_signcam/models/ontology/signs_social_catalog.py` | 560 | **Data/Catalog (Q6)** | Exempt — No Split |
| 48 | `src/data/signCurriculum.js` | 558 | **Data/Catalog (Q6)** | Exempt — No Split |
| 49 | `src/learning/progress/vslProgressTracker.js` | 557 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 50 | `src/ui/themes/brightTheme.css` | 551 | Code (CSS Theme) | **P1 (FIRST in 3D smoke gate)** — Phase 3D |
| 51 | `src/khkt_signcam/models/train_donate_a_cry.py` | 546 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 52 | `src/khkt_signcam/models/ontology/signs_basic_catalog.py` | 542 | **Data/Catalog (Q6)** | Exempt — No Split |
| 53 | `src/speechTutor/mouth3d/vietnameseLipSync.js` | 538 | Code + Viseme Map | P3 — Phase 3B (Wave 2) |
| 54 | `src/khkt_signcam/models/ontology/signs_extended_catalog.py` | 536 | **Data/Catalog (Q6)** | Exempt — No Split |
| 55 | `src/khkt_signcam/ml/deep_continuous_trainer.py` | 536 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 56 | `scripts/esp32_bridge/http_handlers.py` | 534 | Code (Bridge Python) | P3 — Phase 4 (Optional) |
| 57 | `src/ui/controllers/AvatarHeroController.js` | 499 | Code (UI Controller) | **P2** — Phase 3C |
| 58 | `src/ui/render/skeletonRenderer.js` | 495 | Code (UI Renderer) | **P2** — Phase 3C |
| 59 | `src/khkt_signcam/models/train_vietnamese_tone.py` | 493 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 60 | `src/blind/environment/detectorScheduler.js` | 490 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 61 | `src/recognition/features/viewpointTransform.js` | 484 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 62 | `src/domains/sign-recognition/signNetInference.js` | 478 | Code (ONNX JS) | P3 — Phase 3B (Wave 2) |
| 63 | `src/speechTutor/speechPracticeEngine.js` | 472 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 64 | `src/khkt_signcam/models/train_real_audio.py` | 471 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 65 | `src/khkt_signcam/ml/train_signnet.py` | 469 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 66 | `src/speechTutor/gamification/rewardSystem.js` | 469 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 67 | `src/khkt_signcam/models/train_currency_classifier.py` | 462 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 68 | `src/khkt_signcam/tests/test_online_vsl_pipeline.py` | 459 | Test Suite | Exempt (Test) |
| 69 | `src/khkt_signcam/data/pov_projection.py` | 458 | Code (Python Data) | P3 — Phase 4 (Wave 2) |
| 70 | `src/avatar/poses/greetingsPoses.js` | 456 | **Data/Catalog (Q6)** | Exempt — No Split |
| 71 | `src/blind/lightweightSignageReader.js` | 454 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 72 | `src/recognition/pipelines/povPipeline.js` | 450 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 73 | `src/khkt_signcam/ml/two_hour_deep_trainer.py` | 441 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 74 | `src/khkt_signcam/models/train_insing1_sign.py` | 435 | Code (Python ML) | P3 — Phase 4 (Wave 2) |
| 75 | `src/avatar/threeAvatarRenderer.js` | 434 | Code (3D Renderer) | P3 — Phase 3B (Wave 2) |
| 76 | `src/data/defaultDataset.js` | 432 | **Data/Catalog (Q6)** | Exempt — No Split |
| 77 | `src/khkt_signcam/models/vsl_onnx_exporter.py` | 421 | Code (Python Export) | P3 — Phase 4 (Wave 2) |
| 78 | `src/vision/filters/frameQualityChecker.ts` | 420 | Code (Core TS) | P3 — Phase 3B (Wave 2) |
| 79 | `src/core/state/DomRegistry.js` | 414 | Code (Core JS — DOM IDs) | P3 — Phase 3B (Wave 2, note 4 static-read tests) |
| 80 | `src/avatar/motion/springAndSecondaryMotion.js` | 411 | Code (3D Motion JS) | P3 — Phase 3B (Wave 2) |
| 81 | `src/blind/motion/egoMotionGuard.js` | 410 | Code (Core JS) | P3 — Phase 3B (Wave 2) |
| 82 | `src/speechTutor/mouth3d/lipSyncPlayer.js` | 406 | Code (Core JS) | P3 — Phase 3B (Wave 2) |

---

## 2. Q1 Audit: Top-Level `src/` Folder Consolidation

### 2.1 `src/iot/` → `src/hardware/` (CONFIRMED MERGE)

**Evidence (`git grep` across `src/`, `tests/`, `scripts/`, docs, manifests):**

| Folder | Files Inside | Runtime Imports | Test Imports | Docs / Manifest Mentions | Listed in `AGENTS.md §2`? |
|---|---:|---:|---:|---:|:---:|
| `src/iot/` | 2 (`esp32Controller.js`, `README.md`) | **1** (`src/ui/mobileControllerUI.js:9`) | **0** | 3 (`CHI_MUC_KIEN_TRUC.md:98,142`, `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:238`, `MANIFEST.json:11544`) | **No** |
| `src/hardware/` | 8 (`protocol.js`, `iotTester.js`, `mediaPermissionManager.js`, `tftAvatarStreamer.js`, `devices/deviceHub.js`, `transports/wsTransport.js`, `transports/bleTransport.js`, `README.md`) | **5** (`src/main.js:16,20,22`, `src/app/lifecycle/modeOrchestrator.js:18`, `src/app/media/cameraPermissionFlow.js:10`) | **6** across 5 test files (`advancedFeatures.test.js`, `beamSearchLiveV4.test.js` ×2, `mediaPermissionManager.test.js`, `tftAvatarStreamer.test.js`, `v4IntegrationWiring.test.js`) | Multiple (`AGENTS.md`, `PROJECT_MEMORY.md`, `CHI_MUC_KIEN_TRUC.md`, `HO_SO_KHKT_DOT_1.md`) | **Yes** |

**Exact Migration Plan (Phase 3A-1):**
1. `git mv src/iot/esp32Controller.js src/hardware/esp32Controller.js`.
2. Merge relevant notes from `src/iot/README.md` into `src/hardware/README.md`, then remove `src/iot/README.md` and the empty `src/iot/` folder.
3. Update the **single** code import:
   - `src/ui/mobileControllerUI.js:9`: `'../iot/esp32Controller.js'` → `'../hardware/esp32Controller.js'`.
4. Update documentation/manifest references:
   - `CHI_MUC_KIEN_TRUC.md:98,142`
   - `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:238`
   - `MANIFEST.json` (regenerated in Phase 5)
5. Zero test files broken; run `npm run test && npm run build`.

### 2.2 `src/styles/` vs `src/ui/styles/` & `src/ui/themes/` (DECISION: `src/styles/` → `src/ui/styles/`)

**Evidence (`git grep` across entire repo):**

| Path | Current Files | Active HTML `<link>` Refs | Active Test `readFileSync` Refs | Total Active Code/HTML/Test Refs | Listed in `AGENTS.md §2`? |
|---|---:|---:|---:|---:|:---:|
| `src/styles/` | 2 (`index.css`, `README.md`) | **4** (`index.html:22`, `app.html:32`, `spa.html:32`, `landing.html:12`) | **2** (`tests/realisticMouthRenderer.test.js:290`, `tests/speechMouthIntegration.test.js:302`) | **6** | **No** |
| `src/ui/styles/` | 0 *(does not exist yet)* | 0 | 0 | **0** | Covered under `src/ui/` |
| `src/ui/themes/` | 3 (`brightTheme.css`, `skeuomorphicDoodleTheme.css`, `responsive.css`) | **7** (`index.html:23`, `app.html:33-35`, `spa.html:33-35`) | **0** | **7** | **Yes** (`src/ui/`) |

**Decision & Rationale:**
- **Merge `src/styles/` → `src/ui/styles/`** (`src/styles/index.css` → `src/ui/styles/index.css`, removing `src/styles/`).
- **Why this direction wins:**
  1. **Fewer broken references:** `6` active refs to update vs `7` HTML `<link>` refs (+ `PROJECT_MEMORY.md` / `GEMINI-RUN-PLAN-PHASE6.md` docs) if moving `src/ui/themes/`.
  2. **Architectural compliance:** `AGENTS.md §2` defines `src/ui/` as the canonical UI boundary and does **not** list `src/styles/`. Consolidating `src/ui/styles/` (base design system) next to `src/ui/themes/` (theme & responsive layers) puts 100% of CSS cleanly inside `src/ui/`.
  3. **Zero Vite/Firebase impact:** Vite resolves `<link rel="stylesheet" href="/src/ui/styles/index.css" />` identically to `/src/styles/index.css` during both `vite dev` and `vite build`.

**Exact Reference-Update List for Phase 3A-2 (`src/styles/` → `src/ui/styles/`):**

| File | Line(s) | Required Change |
|---|---|---|
| `index.html` | `L22` | `href="/src/styles/index.css"` → `href="/src/ui/styles/index.css"` |
| `app.html` | `L32` | `href="/src/styles/index.css"` → `href="/src/ui/styles/index.css"` |
| `spa.html` | `L32` | `href="/src/styles/index.css"` → `href="/src/ui/styles/index.css"` *(synced identically with `app.html`)* |
| `landing.html` | `L12` | `href="/src/styles/index.css"` → `href="/src/ui/styles/index.css"` |
| `tests/realisticMouthRenderer.test.js` | `L288, L290` | `readFileSync('src/styles/index.css', 'utf8')` → `readFileSync('src/ui/styles/index.css', 'utf8')` |
| `tests/speechMouthIntegration.test.js` | `L299, L302` | `readFileSync('src/styles/index.css', 'utf8')` → `readFileSync('src/ui/styles/index.css', 'utf8')` |
| `src/ui/README.md` | `L14` | Add `styles/` entry (`index.css` base stylesheet) alongside `themes/` |
| `CHI_MUC_KIEN_TRUC.md` | `L94-95` | Remove standalone `src/styles/` bullet; fold under `src/ui/` |
| `AGENTS.md` | `§2` | Clarify `ui/ # Renderers (Three.js, Canvas), controllers, effects, styles, themes` |
| `GEMINI.md` | Directory map | Clarify `src/ui/ - Render layer, UI components, styles, themes` |
| `MANIFEST.json` | Phase 5 regen | Update file entry path (`src/styles/index.css` → `src/ui/styles/index.css`) |

### 2.3 Verification: NO Other Top-Level `src/` Folders Renamed or Merged

Complete audit of all **25** current top-level `src/` directories:

| Status | Folders | Count |
|---|---|---:|
| **Canonical (`AGENTS.md §2`) — UNTOUCHED** | `audio` (13), `blind` (45), `camera` (2), `config` (3), `conversation` (5), `data` (13), `domains` (5), `hardware` (8→9), `recognition` (34), `ui` (24→25+), `vision` (16) | 11 |
| **Established Supporting — UNTOUCHED** | `app` (15), `avatar` (23), `core` (6), `environment` (1), `i18n` (4), `infrastructure` (7), `khkt_signcam` (117), `learning` (7), `router` (3), `speechTutor` (29), `utils` (4), `workers` (2) | 12 |
| **Consolidated in Q1 (Phase 3A)** | `iot` (2) → `hardware/`, `styles` (2) → `ui/styles/` | 2 → 0 |
| **Total Top-Level `src/` Folders** | **25 → 23** (zero unintended renames/merges) | **23** |

---

## 3. Façade-Preserving Modularization Plans (All Modules `<= 400` Lines, `0` Circular Imports)

### 3.0 Universal Modularization Invariants

1. **Façade Contract:** Every split file retains its original path and exports 100% of its previous public symbols (`export { ... }` / `export class ...` / `export default ...`). Zero external callers need import rewrites.
2. **Strict Acyclic DAG:** Extracted helper modules sit in a sibling subfolder (e.g., `src/audio/tts/` or `src/recognition/dtw/`). Dependency flow is strictly one-way:
   `original_facade.js` → `domain_submodules/*.js` → `shared_leaf_utils.js`. Submodules **NEVER** import back from the façade.
3. **Hard Size Ceiling:** Every resulting `.js`, `.ts`, `.css`, and `.py` code module is `<= 400` physical lines (Q6-exempt pure data/catalog files noted explicitly).
4. **Static-Read Test Guardrail (Critical Phase 0 Finding):** Six unit/integration tests perform `fs.readFileSync('src/...')` directly on source files to assert substrings/selectors:
   - `tests/blindFocusModeIntegration.test.js:507` → reads `src/ui/controllers/BlindModeController.js`
   - `tests/realisticMouthRenderer.test.js:290` & `tests/speechMouthIntegration.test.js:302` → read `src/styles/index.css` (moving to `src/ui/styles/index.css`)
   - `tests/blindFocusModeIntegration.test.js:506`, `tests/learningUxIntegration.test.js:475`, `tests/speechMouthIntegration.test.js:301`, `tests/uxUpgradesIntegration.test.js:551` → read `src/core/state/DomRegistry.js`
   - `tests/unit/blind-assist/blindDetectorHonesty.test.js:31` → reads `src/blind/mobilityAssistant.js`
   - `tests/unit/sign-recognition/signNetWiring.test.js:13`, `tests/unit/speech-tutor/speechTutorMirror.test.js:14`, `tests/unit/ui-utils/tabLifecycleManager.test.js:119`, `tests/unit/ui-utils/v4IntegrationWiring.test.js:277` → read `src/main.js`
   - **Rule:** Whenever a split touches a file asserted by `readFileSync`, either keep the asserted wiring identifiers in the façade or update the test in the **same commit** to read the façade + its extracted submodules (via a tiny helper reading all files in the submodule directory) so behavioral & contract assertions remain strict without blocking modularization.

---

### 3.1 Phase 3B — Core JS/TS Logic Modularization

#### 3B-1. `src/audio/tts.js` (`1,103` lines → 5 modules, max ~310 lines)
- **Preserved Public Exports:** `DEFAULT_TTS_VOLUME`, `TTS_VOLUME_STORAGE_KEY`, `TTS_ONLINE_FALLBACK_KEY`, `ESP32_BRIDGE_OPTIN_KEY`, `ESP32_IP_STORAGE_KEY`, `DEFAULT_ESP32_IP`, `ESP32_DISPLAY_MAX_CHARS`, `TTS_MAX_INPUT_CHARS`, `setEsp32WsTextSender`, `getEsp32WsTextSender`, `sanitizeEsp32DisplayText`, `TextToSpeechEngine`.
- **Target Modules (`src/audio/tts/`):**
  1. `src/audio/tts/ttsConfig.js` (~140 lines): constants (`L9-23`), IP/host validation (`_isValidIpv4`, `_isPrivateOrLocalHost`, `_extractLocalHost`), `sanitizeEsp32DisplayText`, `_safeGetItem`/`_safeSetItem`, text normalization (`_normalizeVietnameseText`), and WS sender registry (`setEsp32WsTextSender`/`getEsp32WsTextSender`).
  2. `src/audio/tts/ttsVoiceResolver.js` (~210 lines): Vietnamese voice scoring/locking (`_loadVoices`, `_isVietnameseVoice`, `getVietnameseVoices`, `getVoicesForLang`, `_selectBestVietnameseVoice`, `_resolveLockedVietnameseVoice`, `getVoiceStatus`, `getCurrentVoiceInfo`).
  3. `src/audio/tts/ttsEsp32Bridge.js` (~230 lines): hardware bridge opt-in/HTTPS/Android mixed-content checks, `updateEsp32Display`, `_streamPcmToEsp32`, `_resolveEsp32Ip`, `_resolveHardwareBridgeHost`.
  4. `src/audio/tts/ttsPlaybackBackends.js` (~310 lines): `_dispatchUtterance`, `_speakViaAndroidNative`, `_playOptInOnlineVietnamese`, `_speakWithAudioStream`, `_fallbackOnlyIfRealVietnamese`, `_ensureChimeContext`, `_playFeedbackChime`.
  5. `src/audio/tts.js` (~260 lines, **Façade**): re-exports all constants/functions + thin `TextToSpeechEngine` class coordinating state (`speak`, `_speakLocally`, `unlock`, `stop`, `_stopPlaybackOnly`, `_bindAutoUnlockListeners`, setters) by delegating to the 4 pure/helper modules.
- **DAG:** `tts.js` → `{ttsConfig, ttsVoiceResolver, ttsEsp32Bridge, ttsPlaybackBackends}` → `ttsConfig` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/unit/audio/ tests/unit/audio-dsp/`.

#### 3B-2. `src/conversation/vietnameseToSignParser.js` (`1,102` lines → 4 modules, max ~330 lines)
- **Preserved Public Exports:** `VSLGrammarEngine`, `VSL_PHRASE_DICTIONARY`, `MOTION_LIBRARY_VOCABULARY`, `registerMotionLibraryVocabulary`, `getTokenDisplayLabel`, `splitIntoClauses`, `reorderClauseToVslGloss`, `reorderToVslGloss`, `inferNmmTag`, `parseVietnameseToSignPlan`, `parseVietnameseToSignGloss`, `parseSignGlossToVietnamese`.
- **Target Modules (`src/conversation/parser/`):**
  1. `src/conversation/parser/vslPhraseDictionary.js` (~310 lines, Data/Catalog): `VSL_PHRASE_DICTIONARY` (`L13-153`), `MOTION_LIBRARY_STATIC_ENTRIES` (`L154-267`), `MOTION_LIBRARY_EXTRA_SYNONYMS` (`L268-297`).
  2. `src/conversation/parser/motionVocabRegistry.js` (~220 lines): `MOTION_LIBRARY_VOCABULARY`, `TOKEN_DISPLAY_LABEL_MAP`, `EXACT_ACCENTED_WORDS`, `_cleanLabelToPhrases`, `_registerSingleMotionSign`, `registerMotionLibraryVocabulary`, `getTokenDisplayLabel`, `stripDiacritics`, `hasVietnameseDiacritics`, `_getSortedDictionaryEntries`.
  3. `src/conversation/parser/vslClauseReorderer.js` (~260 lines): `VSL_TIME_TOKENS`, `VSL_NEGATION_TOKENS`, `VSL_QUESTION_TOKENS`, `FILLER_WORDS`, `splitIntoClauses`, `reorderClauseToVslGloss`, `reorderToVslGloss`, `inferNmmTag`.
  4. `src/conversation/parser/clausePlanParser.js` (~320 lines): `_parseSingleClause`, `parseVietnameseToSignPlan`, `parseVietnameseToSignGloss`, `parseSignGlossToVietnamese`.
  5. `src/conversation/vietnameseToSignParser.js` (~60 lines, **Façade**): pure re-export barrel preserving all 12 exports.
- **DAG:** `vietnameseToSignParser.js` → `clausePlanParser` → `{vslClauseReorderer, motionVocabRegistry}` → `vslPhraseDictionary` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/unit/conversation/`.

#### 3B-3. `src/conversation/sentenceBuilder.js` (`1,273` lines → 4 modules, max ~360 lines)
- **Preserved Public Exports:** `TOKEN_VIETNAMESE_MAP`, `GRAMMAR_RULES`, `SentenceBuilder`.
- **Note:** `GRAMMAR_RULES` (`L92-713`, ~620 lines) is a pure declarative rule table (Q6 Data/Catalog — splitting it cleanly out of logic immediately drops `sentenceBuilder.js` logic to ~560 lines, then splitting Gemini synthesis + clause assembly brings every code module `<= 320` lines).
- **Target Modules (`src/conversation/sentence/`):**
  1. `src/conversation/sentence/tokenVietnameseMap.js` (~85 lines, Data): `TOKEN_VIETNAMESE_MAP`.
  2. `src/conversation/sentence/grammarRulesCatalog.js` (~625 lines, **Q6 Data/Catalog** — declarative rules array; or optionally grouped into `grammarRulesCore.js` + `grammarRulesExtended.js` each ~315 lines and merged in `grammarRulesCatalog.js` if strict <=400 desired even for rules).
  3. `src/conversation/sentence/clauseAssembler.js` (~240 lines): `_normalizeGrammaticalMarker`, `_canonicalizeToken`, `_assembleMultiWordClause`, `_inferClauseUrgency`, `_applyNonManualModulation`.
  4. `src/conversation/sentence/geminiSentenceSynthesizer.js` (~190 lines): `synthesizeWithGemini` request builder, timeout/fallback guard, and response sanitizer.
  5. `src/conversation/sentenceBuilder.js` (~260 lines, **Façade**): re-exports `TOKEN_VIETNAMESE_MAP`, `GRAMMAR_RULES`, and `SentenceBuilder` (`constructor`, `commitClause`, `getFullTranscript`, `synthesizeSentence`, `synthesizeWithGemini` delegate, `clear`).
- **DAG:** `sentenceBuilder.js` → `{clauseAssembler, geminiSentenceSynthesizer, tokenVietnameseMap, grammarRulesCatalog}` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/unit/conversation/ tests/integration/`.

#### 3B-4. `src/recognition/dtwClassifier.js` (`1,682` lines → 5 modules, max ~370 lines)
- **Preserved Public Exports:** `frameDistance`, `FEATURE_LAYOUTS`, `extractDirectionVector`, `computeCovarianceWeightedDistance`, `computeDtwDistance`, `DtwGestureClassifier`.
- **Performance Invariant (60 FPS):** Hot inner loops (`computeLbKeogh`, `computeDtwFlat`) MUST stay monomorphic with preallocated `Float32Array` scratch buffers passed by reference — NO extra object allocations per frame!
- **Target Modules (`src/recognition/dtw/`):**
  1. `src/recognition/dtw/dtwDistanceKernel.js` (~290 lines): `FEATURE_LAYOUTS`, `NZ_*` bitmasks, `resolveDirectionIndices`, `frameDistance`, `extractDirectionVector`, `fillFlatSequenceAndDirs`, `computeCovarianceWeightedDistance`.
  2. `src/recognition/dtw/lbKeoghEnvelopes.js` (~220 lines): `buildKeoghEnvelopes`, `computeLbKeoghArm`, `computeLbKeogh`, `_sortOrderByLb`.
  3. `src/recognition/dtw/dtwFlatSolver.js` (~310 lines): `computeDtwFlat`, `computeDtwDistance` (zero-allocation flat typed-array Sakoe-Chiba DTW).
  4. `src/recognition/dtw/templatePoolMatcher.js` (~360 lines): `_computeStaticMetadataFlat`, `_prepareSample`, `_buildClusterIndex`, `_selectCandidatePool`, `_predictRealTemplatePool`, `predictStatic`, `predictPartial`.
  5. `src/recognition/dtwClassifier.js` (~340 lines, **Façade**): re-exports all public functions/constants + `DtwGestureClassifier` (`constructor`, buffer allocation, `loadDataset`, `addSample`, `predict` orchestration delegating to kernels & `templatePoolMatcher`).
- **DAG:** `dtwClassifier.js` → `{templatePoolMatcher, dtwFlatSolver, lbKeoghEnvelopes, dtwDistanceKernel}`; `templatePoolMatcher` → `{dtwFlatSolver, lbKeoghEnvelopes, dtwDistanceKernel}` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/unit/sign-recognition/ tests/unit/conversation/beamSearchLiveV4.test.js`.

#### 3B-5. `src/app/loop/inferenceLoopController.js` (`985` lines → 4 modules, max ~320 lines)
- **Preserved Public Exports:** `isFrameQualityBlocked`, `InferenceLoopController`.
- **Target Modules (`src/app/loop/`):**
  1. `src/app/loop/frameInputPrep.js` (~160 lines): `isFrameQualityBlocked`, `_prepareCompactInput`, `_downscaleForMediaPipe`, `_extractBeamCandidates`, `connectAvatarLandmarks`.
  2. `src/app/loop/tutorFrameEvaluator.js` (~310 lines): `TUTOR_HAND_CONNECTIONS`, `_getTutorEffectiveThreshold`, `_extractJointFeedback`, `_trackTutorPracticeAttempt`, `_runTutorFrameEvaluation`.
  3. `src/app/loop/signDetectionDispatcher.js` (~210 lines): `updateSignNetStatus`, `trySignNetFallback`, `handleSignDetected`.
  4. `src/app/loop/inferenceLoopController.js` (~320 lines, **Façade**): re-exports `isFrameQualityBlocked` + `InferenceLoopController` (`constructor`, `needsMainLoop`, `resumeMainLoop`, `updateFpsMeter`, `startFpsMeterLoop`, `stopFpsMeterLoop`, `_loop` frame tick orchestrator delegating to the 3 modules).
- **DAG:** `inferenceLoopController.js` → `{frameInputPrep, tutorFrameEvaluator, signDetectionDispatcher}` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/unit/ui-utils/ tests/unit/vision/ tests/unit/sign-recognition/`.

#### 3B-6. `src/speechTutor/gestureEvaluator.js` (`1,000` lines → 4 modules, max ~330 lines)
- **Preserved Public Exports:** `setLessonTemplates`, `clearLessonTemplates`, `getLessonTemplate`, `loadLessonTemplates`, `applyCalibrationCurve`, `GestureEvaluator`.
- **Target Modules (`src/speechTutor/scoring/` — reuses existing `scoring/` folder!):**
  1. `src/speechTutor/scoring/dtwTrajectoryMetrics.js` (~180 lines): `clamp`, `gaussianScore`, `frameVectorDistance`, `bandedDtwDistance`, `trajectoryCosineSimilarity`, `scoreTemplateTrajectory`.
  2. `src/speechTutor/scoring/fingerWristScorer.js` (~240 lines): `WEIGHT_*`, `WRIST_*`, `scoreFingerShape`, `scoreWristOrientation`.
  3. `src/speechTutor/scoring/parametricMotionScorer.js` (~220 lines): `scoreParametricMotion`, `applyCalibrationCurve`.
  4. `src/speechTutor/gestureEvaluator.js` (~340 lines, **Façade**): re-exports template store helpers & `applyCalibrationCurve` + `GestureEvaluator` (`constructor`, `setPassThreshold`, `setEffectiveThreshold`, `resetLesson`, `getPlacementStep`, `_advanceTimestamp`, `evaluate`).
- **DAG:** `gestureEvaluator.js` → `{dtwTrajectoryMetrics, fingerWristScorer, parametricMotionScorer}` (0 cycles).
- **Targeted Tests:** `npx vitest run tests/gestureEvaluatorCalibration.test.js tests/unit/gestureEvaluatorHandGuide.test.js tests/unit/gestureEvaluatorHonesty.test.js tests/unit/learning/`.

#### 3B-7. Remaining > 400-Line Non-Data JS/TS Files (P2 Core + P3 Wave 2)

All follow the identical Façade + Acyclic Sibling Subfolder pattern (`<= 400` lines/module):

| Priority | File | Lines | Target Subfolder & Module Split (Each `<= 400` lines) |
|---|---|---:|---|
| **P2** | `src/app/lifecycle/modeOrchestrator.js` | 896 | `src/app/lifecycle/mode/` → `modeTransitionShield.js` (~220), `modeResourceLifecycle.js` (~320), `modeTftSync.js` (~160), façade `modeOrchestrator.js` (~260) |
| **P2** | `src/camera/cameraManager.js` | 858 | `src/camera/sources/` → `webcamSource.js` (~250), `esp32StreamSource.js` (~280), `cameraDiagnostics.js` (~160), façade `cameraManager.js` (~240) |
| **P2** | `src/hardware/tftAvatarStreamer.js` | 842 | `src/hardware/tft/` → `rgb565Encoder.js` (~240), `tftFrameScheduler.js` (~260), `tftWsLifecycle.js` (~200), façade `tftAvatarStreamer.js` (~220) |
| **P2** | `src/recognition/vslBeamSearchDecoder.js` | 729 | `src/recognition/beam/` → `vslLanguagePriors.js` (~340, Q6 N-gram + spatial region data), `biomechanicalCost.js` (~110), façade `vslBeamSearchDecoder.js` (~290) |
| **P2** | `src/blind/gemini-live/index.js` | 687 | `src/blind/gemini-live/` → `geminiKeyStorage.js` (~140), `geminiOfflineFallback.js` (~160), `geminiFrameLoop.js` (~180), façade `index.js` (~260) |
| **P2** | `src/blind/gemini-live/liveClient.js` | 618 | `src/blind/gemini-live/` → `liveUrlBuilder.js` (~150), `liveMessageCodec.js` (~190), façade `liveClient.js` (~310) |
| **P2** | `src/recognition/segmenter.js` | 604 | `src/recognition/segmenter/` → `motionEnergyMetric.js` (~140), `stationaryHoldDetector.js` (~180), façade `segmenter.js` (~310) |
| **P3** | `src/learning/progress/unifiedDailyGoal.js` | 598 | `src/learning/progress/` → `dailyGoalStorage.js` (~220) + façade `unifiedDailyGoal.js` (~370) |
| **P3** | `src/speechTutor/scoring/handKinematics.js` | 582 | `src/speechTutor/scoring/` → `handGeometryMath.js` (~240) + façade `handKinematics.js` (~340) |
| **P3** | `src/learning/coach/vslGestureCoach.js` | 577 | `src/learning/coach/` → `coachFeedbackTemplates.js` (~230) + façade `vslGestureCoach.js` (~350) |
| **P3** | `src/avatar/rig/organicHumanoidBuilder.js` | 565 | `src/avatar/rig/` → `humanoidMaterials.js` (~210) + `humanoidLimbMeshes.js` (~230) + façade (~180) |
| **P3** | `src/recognition/pipelines/observerPipeline.js` | 562 | `src/recognition/pipelines/` → `observerFeaturePacker.js` (~230) + façade `observerPipeline.js` (~340) |
| **P3** | `src/learning/progress/vslProgressTracker.js` | 557 | `src/learning/progress/` → `spacedRepetitionScheduler.js` (~210) + façade `vslProgressTracker.js` (~350) |
| **P3** | `src/speechTutor/mouth3d/vietnameseLipSync.js` | 538 | `src/speechTutor/mouth3d/` → `vietnameseVisemeTable.js` (~240) + façade `vietnameseLipSync.js` (~300) |
| **P3** | `src/blind/environment/detectorScheduler.js` | 490 | `src/blind/environment/` → `schedulerThrottlePolicy.js` (~180) + façade `detectorScheduler.js` (~310) |
| **P3** | `src/recognition/features/viewpointTransform.js` | 484 | `src/recognition/features/` → `rotationMatrix3d.js` (~170) + façade `viewpointTransform.js` (~320) |
| **P3** | `src/domains/sign-recognition/signNetInference.js` | 478 | `src/domains/sign-recognition/` → `signNetTensorPrep.js` (~180) + façade `signNetInference.js` (~300) |
| **P3** | `src/speechTutor/speechPracticeEngine.js` | 472 | `src/speechTutor/` → `speechAttemptScorer.js` (~180) + façade `speechPracticeEngine.js` (~300) |
| **P3** | `src/speechTutor/gamification/rewardSystem.js` | 469 | `src/speechTutor/gamification/` → `rewardBadgesCatalog.js` (~180) + façade `rewardSystem.js` (~290) |
| **P3** | `src/blind/lightweightSignageReader.js` | 454 | `src/blind/` → `signagePatternMatcher.js` (~170) + façade `lightweightSignageReader.js` (~290) |
| **P3** | `src/recognition/pipelines/povPipeline.js` | 450 | `src/recognition/pipelines/` → `povFeaturePacker.js` (~160) + façade `povPipeline.js` (~290) |
| **P3** | `src/avatar/threeAvatarRenderer.js` | 434 | `src/avatar/` → `threeSceneLights.js` (~140) + façade `threeAvatarRenderer.js` (~300) |
| **P3** | `src/vision/filters/frameQualityChecker.ts` | 420 | `src/vision/filters/` → `frameQualityMetrics.ts` (~160) + façade `frameQualityChecker.ts` (~260) |
| **P3** | `src/core/state/DomRegistry.js` | 414 | `src/core/state/dom/` → `domSelectorGroups.js` (~220) + façade `DomRegistry.js` (~200) *(update 4 `readFileSync` tests if IDs move)* |
| **P3** | `src/avatar/motion/springAndSecondaryMotion.js` | 411 | `src/avatar/motion/` → `springMathSolver.js` (~150) + façade `springAndSecondaryMotion.js` (~260) |
| **P3** | `src/blind/motion/egoMotionGuard.js` | 410 | `src/blind/motion/` → `egoMotionOpticalFlow.js` (~160) + façade `egoMotionGuard.js` (~250) |
| **P3** | `src/speechTutor/mouth3d/lipSyncPlayer.js` | 406 | `src/speechTutor/mouth3d/` → `lipSyncTimeline.js` (~150) + façade `lipSyncPlayer.js` (~260) |

---

### 3.2 Phase 3C — UI Controllers & Renderers Modularization

> **Shared Deduplication Bonus (Zero Behavior Change):** Both `SpeechTutorController.js` (`L48-148`) and `TutorModeController.js` (`L43-145`) contain an **identical copy** of `DEAD_YOUTUBE_IDS`, `YOUTUBE_EMBED_ERROR_CODES`, `extractYoutubeVideoId`, `parseYoutubeStartSeconds`, `resolveSafeHttpOrigin`, `buildSafeYoutubeEmbedUrl`, `parseYoutubeErrorCode`, and `isNavigatorOffline`. Extracting a shared **`src/ui/controllers/shared/youtubeEmbedHelper.js`** (~180 lines) and re-exporting from both controller façades eliminates ~200 lines of duplication while keeping `tests/curriculumVideoIntegrity.test.js` 100% green!

#### 3C-1. `src/app/ui/globalEventBinder.js` (`1,143` lines → 5 modules, max ~310 lines)
- **Preserved Public Exports:** `GlobalEventBinder`.
- **Target Modules (`src/app/ui/bindings/`):**
  1. `src/app/ui/bindings/navigationAndThemeBindings.js` (~210 lines): `_bindMobileAndNavigation`, `_bindDisplayAndTheme`, `_bindAvatarHeroControls`, `_bindSpeechTutorControls`.
  2. `src/app/ui/bindings/cameraHardwareBindings.js` (~290 lines): `_bindCameraAndAudioControls`, `_bindEsp32TftRotation`, `_bindIotDiagnostics`, `checkSoftApNetworkHint`, `_bindSoftApNetworkHint`.
  3. `src/app/ui/bindings/workspaceAndModalBindings.js` (~200 lines): `_bindTranslationAndDialogueControls`, `_bindModalsAndTutorControls`.
  4. `src/app/ui/bindings/mobileAndKeyboardBindings.js` (~280 lines): `_isShortcutBlockedElement`, `_isEditableElement`, `_isInteractiveElement`, `_bindVirtualKeyboardHandling`, `_bindMobileStatusMirror`, `_bindMobileTranslateModeSwitch`, `_bindMobileDualPaneTabs`, `_bindMobileCollapseGroups`, `_bindKeyboardShortcuts`.
  5. `src/app/ui/bindings/androidLifecycleBindings.js` (~220 lines): `_isModalOpen`, `handleAndroidBack`, `_bindAndroidBackNavigation`, `handleAndroidAppLifecycle`, `_bindAndroidAppLifecycle`.
  6. `src/app/ui/globalEventBinder.js` (~120 lines, **Façade**): `GlobalEventBinder` class wiring `bindAll()` + delegating public methods (`handleAndroidBack`, `handleAndroidAppLifecycle`, `checkSoftApNetworkHint`).
- **DAG:** `globalEventBinder.js` → `bindings/*` (0 cycles).

#### 3C-2. `src/ui/controllers/SpeechTutorController.js` (`1,647` lines → 6 modules, max ~340 lines)
- **Preserved Public Exports:** `DEAD_YOUTUBE_IDS`, `YOUTUBE_EMBED_ERROR_CODES`, `extractYoutubeVideoId`, `parseYoutubeStartSeconds`, `buildSafeYoutubeEmbedUrl`, `resolveSpeechVideoInfo`, `SpeechTutorController`.
- **Target Modules (`src/ui/controllers/speechTutor/` + shared):**
  1. `src/ui/controllers/shared/youtubeEmbedHelper.js` (~180 lines, shared with `TutorModeController`): YouTube ID/start parsing, origin/referrer-safe embed URL builder, error-code parser, offline check.
  2. `src/ui/controllers/speechTutor/speechVideoEmbed.js` (~260 lines): `resolveSpeechVideoInfo`, `_getYoutubePlaceholderEl`, `_syncDirectYoutubeLink`, `_showVideoFallback`, `_handleYoutubeMessage`, `_bindYoutubeErrorHandlers`, `_detachIframeHandlers`.
  3. `src/ui/controllers/speechTutor/speechMouthAudioBridge.js` (~310 lines): `_bindMouthControls`, `_ensureMouth3d`, `_resolveLessonSpeechText`, `_updateMouthLiveBadge`, lip-sync callbacks, `playSampleAudio`, `playSilentSlowMouth`, `playSlowSampleAudio`, `setMouthViewMode`, `resizeMouth3d`, `getMouthDebugState`.
  4. `src/ui/controllers/speechTutor/speechBreathingPacerUi.js` (~160 lines): `_syncPacerToggleUi`, `_handlePacerTick`, `_handlePacerPhaseChange`, `start/stop/toggle/setBreathingPacerPreset`.
  5. `src/ui/controllers/speechTutor/speechPracticeFeedbackUi.js` (~340 lines): `_handlePracticeProgress`, `recordPracticeAttempt`, `_handlePracticeSuccess`, `_updateBreakdownUI`, `_updateCoachMessage`, `renderGamificationBar`, `jumpToRecommendedLesson`, `selectMicroStep`, `renderMicroSteps`, `renderPedagogyCues`.
  6. `src/ui/controllers/SpeechTutorController.js` (~340 lines, **Façade**): re-exports all YouTube helpers + `SpeechTutorController` (`constructor`, `initWorkspace`, `onActivate`, `onDeactivate`, `dispose`, `renderLessons`, `loadLesson`, `loadLessonById`, `jumpToMatchingSignLesson`, `togglePractice`, `updateSpeechMicUi`, `openEditModal`, `saveEditModal`).
- **DAG:** `SpeechTutorController.js` → `speechTutor/*` → `shared/youtubeEmbedHelper.js` (0 cycles).

#### 3C-3. `src/ui/controllers/TutorModeController.js` (`1,467` lines → 5 modules, max ~340 lines)
- **Preserved Public Exports:** `DEAD_YOUTUBE_IDS`, `YOUTUBE_EMBED_ERROR_CODES`, `extractYoutubeVideoId`, `parseYoutubeStartSeconds`, `buildSafeYoutubeEmbedUrl`, `resolveLessonVideoInfo`, `TutorModeController`.
- **Target Modules (`src/ui/controllers/tutor/` + shared):**
  1. `src/ui/controllers/tutor/tutorVideoEmbed.js` (~250 lines): `resolveLessonVideoInfo`, YouTube fallback UI & iframe error listeners (imports `shared/youtubeEmbedHelper.js`).
  2. `src/ui/controllers/tutor/tutorCurriculumFilter.js` (~260 lines): `_readCustomLinks`, `getAllLessons`, `getTopicTabs`, `getFilteredLessons`, `getLessonById`, `setTopicFilter`, `setSearchQuery`, `_ensureFilterToolbar`, `renderCurriculumChips`.
  3. `src/ui/controllers/tutor/tutorAvatarPlayback.js` (~250 lines): `_attachAvatarPlaybackGuard`, `_handleAvatarSequenceComplete`, `toggleAvatarPlayPause`, `_playLessonOnAvatar`, `_syncAvatarSpeedButtons`, `_syncAvatarMirrorButton`, `setAvatarPlaybackSpeed`, `toggleAvatarMirrorMode`.
  4. `src/ui/controllers/tutor/tutorCoachAndQuiz.js` (~330 lines): `renderProgressBar`, `jumpToDueReviewLesson`, `jumpToNextRecommendedLesson`, `jumpToMatchingSpeechLesson`, `_updateCoachFeedbackUi`, `selectMicroStep`, `renderCoachCard`, `getEffectivePassThreshold`, `recordPracticeAttempt`, `_recordLessonCompletion`, `initQuizControls`, `updateQuizUi`.
  5. `src/ui/controllers/TutorModeController.js` (~320 lines, **Façade**): re-exports YouTube helpers + `TutorModeController` (`constructor`, `initWorkspace`, `_bindTutorControls`, `loadTutorLesson`, `loadLessonById`, `openEditLinkModal`, `saveEditLessonLink`, `dispose`).
- **DAG:** `TutorModeController.js` → `tutor/*` → `shared/youtubeEmbedHelper.js` (0 cycles).

#### 3C-4. `src/ui/controllers/BlindModeController.js` (`1,088` lines → 4 modules, max ~340 lines)
- **Preserved Public Exports:** `parseGeminiLiveVoiceTrigger`, `BlindModeController`.
- **Static-Read Test Note:** `tests/blindFocusModeIntegration.test.js:507` executes `readFileSync('src/ui/controllers/BlindModeController.js', 'utf8')` and checks focus-mode wiring identifiers. Either keep focus-mode wiring directly in the `BlindModeController.js` façade OR update line 507 to read `BlindModeController.js` + `blind/*.js`.
- **Target Modules (`src/ui/controllers/blind/`):**
  1. `src/ui/controllers/blind/blindVoiceTrigger.js` (~100 lines): `normalizeViVoiceText`, `parseGeminiLiveVoiceTrigger`, `_formatOfflineFallbackMessage`.
  2. `src/ui/controllers/blind/blindGeminiLivePanel.js` (~340 lines): `_readSessionGeminiApiKey`, `_writeSessionGeminiApiKey`, `_getEffectiveGeminiApiKey`, `_bindGeminiLiveFallback`, `_startGeminiLiveSession`, `_initGeminiLivePanel`, `startGeminiLiveFromVoice`, `handleGeminiLiveFallbackOffline`, `handleGeminiLiveStateChange`, `handleGeminiLiveStatusText`, `handleGeminiLiveTranscript`, `handleGeminiLiveError`.
  3. `src/ui/controllers/blind/blindWorkspaceBindings.js` (~330 lines): workspace button/toggle wiring extracted from `initWorkspace()` (`L93-412`), `updateActiveModulesBar`, `syncEsp32IpInput`.
  4. `src/ui/controllers/BlindModeController.js` (~260 lines, **Façade**): re-exports `parseGeminiLiveVoiceTrigger` + `BlindModeController` (`constructor`, `initWorkspace` coordinator keeping focus-mode hooks visible, `_speakBlind`, public handler delegates).
- **DAG:** `BlindModeController.js` → `blind/*` → `blindVoiceTrigger.js` (0 cycles).

#### 3C-5. `src/ui/render/signAvatar.js` (`1,120` lines → 4 modules, max ~340 lines)
- **Preserved Public Exports:** `ALLOWED_PLAYBACK_SPEEDS`, `SignAvatarRenderer`.
- **Target Modules (`src/ui/render/avatar2d/`):**
  1. `src/ui/render/avatar2d/poseKeyResolver.js` (~160 lines): `ALLOWED_PLAYBACK_SPEEDS`, `sanitizePlaybackSpeed`, `_resolvePoseKey`.
  2. `src/ui/render/avatar2d/avatarBodyCanvas.js` (~280 lines): `_drawBackgroundGrid`, `_drawBody`, `_drawMotionArrow`, `_drawHintBanner`.
  3. `src/ui/render/avatar2d/avatarHandCanvas.js` (~330 lines): `_drawArm`, `_drawDetailedHand`, `_drawFleshyFinger`, `_drawCurledFleshyFinger`.
  4. `src/ui/render/signAvatar.js` (~340 lines, **Façade**): re-exports `ALLOWED_PLAYBACK_SPEEDS` + `SignAvatarRenderer` (`constructor`, VRM lazy-load, playback timer/controls, `playSign`, `playSequence`, `stepForward`/`Backward`, `pause`/`resume`/`stop`/`destroy`, `renderRest`, `render`).
- **DAG:** `signAvatar.js` → `{poseKeyResolver, avatarBodyCanvas, avatarHandCanvas}` (0 cycles).

#### 3C-6. `src/speechTutor/mouth3d/mouth3dRenderer.js` (`1,587` lines → 5 modules, max ~360 lines)
- **Preserved Public Exports:** `POSE_KEYS`, `DEFAULT_NEUTRAL_POSE`, `VIEW_MODES`, `clamp01`, `normalizePoseLocal`, `computeLipApertureMetrics`, `createLipGeometry`, `updateLipGeometry`, `createFaceShellGeometry`, `updateFaceShellGeometry`, `createTongueGeometry`, `updateTongueGeometry`, `Mouth3DRenderer`, `default`.
- **Target Modules (`src/speechTutor/mouth3d/geometry/`):**
  1. `src/speechTutor/mouth3d/geometry/mouthPoseMath.js` (~210 lines): `POSE_KEYS`, `DEFAULT_NEUTRAL_POSE`, `VIEW_MODES`, constants (`L46-57`), `clamp01`, `normalizePoseLocal`, `computeLipApertureMetrics`, `sampleLipCurvePoint`.
  2. `src/speechTutor/mouth3d/geometry/lipAndFaceGeometry.js` (~340 lines): `createLipGeometry`, `updateLipGeometry`, `createFaceShellGeometry`, `updateFaceShellGeometry`.
  3. `src/speechTutor/mouth3d/geometry/tongueAndDentalGeometry.js` (~320 lines): `createTongueGeometry`, `updateTongueGeometry`, `buildDentalArchGroup`, `buildOralCavityMesh`, `buildStudioBackground`.
  4. `src/speechTutor/mouth3d/geometry/mouthCanvas2dFallback.js` (~230 lines): `_syncCanvas2dSize`, `_renderCanvas2D` (`L1171-1376`).
  5. `src/speechTutor/mouth3d/mouth3dRenderer.js` (~360 lines, **Façade**): re-exports all 12 named symbols + `default` + `Mouth3DRenderer` (`constructor`, `_initRenderer`, `_buildThreeScene`, `_applyPoseToScene`, `_updateCameraOrbit`, resize/loop lifecycle, `setPose`, `setViewMode`, `renderOnce`, `dispose`).
- **DAG:** `mouth3dRenderer.js` → `{lipAndFaceGeometry, tongueAndDentalGeometry, mouthCanvas2dFallback, mouthPoseMath}`; geometry modules → `mouthPoseMath` (0 cycles).

#### 3C-7. Remaining > 400-Line UI Files (P2)

| File | Lines | Target Subfolder & Module Split (Each `<= 400` lines) |
|---|---:|---|
| `src/ui/controllers/SettingsController.js` | 895 | `src/ui/controllers/settings/` → `highContrastMediaCss.js` (~270, `L31-291`), `settingsWorkspaceBindings.js` (~350, `L351-700`), `voiceAndLangPreferences.js` (~240), façade `SettingsController.js` (~140) |
| `src/ui/controllers/AvatarHeroController.js` | 499 | `src/ui/controllers/avatarHero/` → `avatarHeroVocabCatalog.js` (~110, `TOKEN_DISPLAY_LABELS` + `AVATAR_VOCAB_LIST`), `avatarHeroPlayback.js` (~180), façade `AvatarHeroController.js` (~240) |
| `src/ui/render/skeletonRenderer.js` | 495 | `src/ui/render/skeleton/` → `skeletonHandDrawing.js` (~250, `_drawHandWithArm`, `_drawVirtualForearm`, `_drawHandHud`), façade `skeletonRenderer.js` (~260) |

---

### 3.3 Phase 3D — CSS Modularization (STRICTLY LAST — Cascade-Preserving `@import` Order)

> **Why CSS MUST Run Last (after 3A/3B/3C):** Zero JS/HTML churn during CSS slicing; every CSS split is isolated in its own commit and gated immediately by Playwright + `1280x800` `<= 1%` pixel diff against `tests/e2e/baselines/desktop-1280x800/*.png`.
> **Cascade Rule:** Every original stylesheet becomes a pure `@import` manifest listing partials in **exact original source line order** (top-to-bottom). Vite (`postcss-import` / native CSS bundler) inlines `@import` statements sequentially at build time, yielding **100% identical CSS cascade & specificity order**. Do **NOT** reorder rules, deduplicate selectors, or remove `!important` during structural splitting!

#### Execution Order (Smallest → Highest Risk)

##### Step 3D-1: `src/ui/themes/brightTheme.css` (`551` lines → 2 partials, Smoke-Test for Visual Gate)
```css
/* src/ui/themes/brightTheme.css (Facade @import manifest — exact line order) */
@import './bright/surfacesAndControls.css';   /* L1–L247: tokens, background blobs (animation: none preserved!), header, cards, buttons, tabs, chips (~247 lines) */
@import './bright/workspacesAndContrast.css'; /* L248–L551: modal, tutor, blind, speech tutor high-contrast overrides (~304 lines) */
```
- **Regression Guard:** Preserve `animation: none` on `.blob-1/.blob-2/.blob-3` (`L87-88`, Phase 6 FPS fix!).

##### Step 3D-2: `src/ui/themes/responsive.css` (`1,839` lines → 6 partials, Exact Breakpoint Order)
```css
/* src/ui/themes/responsive.css (Facade @import manifest — exact line order) */
@import './responsive/tokensAndDesktopHelpers.css';   /* L1–L179: :root z-index tokens, touch safeguards, desktop-exact semantic helpers (~179 lines) */
@import './responsive/tabletMax1024.css';             /* L180–L531: @media (max-width: 1024px) (~352 lines) */
@import './responsive/tabletOnly769to1024.css';       /* L532–L559: @media (max-width: 1024px) and (min-width: 769px) (~28 lines) */
@import './responsive/mobileMax768Shell.css';         /* L560–L959: @media (max-width: 768px) shell, topbar, nav, translate (~400 lines) */
@import './responsive/mobileMax768Workspaces.css';    /* L960–L1359: @media (max-width: 768px) tutor, speech tutor, avatar (~400 lines) */
@import './responsive/mobileMax768BlindAndSmall.css'; /* L1360–L1839 split into: mobileMax768BlindModals.css (L1360–L1679, ~320 lines) + mobileSmallAndLandscape.css (L1680–L1839: 480px, 420px, 380px, landscape, ~160 lines) */
```
*(Exact count: 7 partials, every partial `<= 400` lines; `@media (max-width: 768px)` split cleanly into 3 consecutive `@media (max-width: 768px) { ... }` blocks preserving exact declaration order.)*

##### Step 3D-3: `src/ui/styles/index.css` (`3,425` lines → 10 partials, Exact Line Order)
```css
/* src/ui/styles/index.css (Facade @import manifest — exact line order) */
@import './base/tokensAndA11y.css';          /* L1–L153: design tokens, focus rings, high-contrast AAA, skip-link, Material Symbols (~153 lines) */
@import './base/headerAndTopbar.css';        /* L154–L317: header, segmented mode switcher, telemetry group (~164 lines) */
@import './base/translateStage.css';         /* L318–L502: workspaces layout, split stage, camera stage, control dock (~185 lines) */
@import './base/translationCards.css';       /* L503–L762: translation output, waveform card, dialogue card (~260 lines) */
@import './base/signTutorLayout.css';        /* L763–L1162: Sign Tutor 3-step studio part 1 (~400 lines) */
@import './base/signTutorControls.css';      /* L1163–L1626: Sign Tutor part 2 + curriculum chips + 1080px media (~464 -> split cleanly into L1163–L1420 ~258 lines + signTutorChipsAndBlind.css L1421–L1763 ~343 lines including Blind Mobility + Modal/Toast) */
@import './base/appShellAndSidebar.css';     /* L1764–L2166: app shell, sidebar nav, viewport/topbar, font scaler, candy cards (~403 -> split L1764–L2029 sidebar ~266 lines + viewportAndCards.css L2030–L2278 viewport + avatar hero ~249 lines) */
@import './base/speechTutorStudioA.css';     /* L2279–L2639: Speech Tutor ergonomic studio part 1 (~361 lines) */
@import './base/speechTutorStudioB.css';     /* L2640–L2984: Speech Tutor part 2 + responsive media (~345 lines) */
@import './base/settingsShieldAndVocab.css'; /* L2985–L3425 -> split: settingsAndShield.css (L2985–L3140, ~156 lines) + vocabAndMinimalTranslate.css (L3141–L3425, ~285 lines) */
```
*(Exact count: 12 partials, every partial `<= 370` lines.)*
- **Mandatory Same-Commit Test Update:** Update `tests/realisticMouthRenderer.test.js:290` and `tests/speechMouthIntegration.test.js:302` to load the concatenated CSS bundle (reading `src/ui/styles/index.css` and resolving its `@import './base/*.css'` lines in a 5-line helper) so the 3D mouth viewBox/height CSS contract test still validates the real CSS rules!

##### Step 3D-4: `src/ui/themes/skeuomorphicDoodleTheme.css` (`4,336` lines → 13 partials, STRICTLY LAST)
```css
/* src/ui/themes/skeuomorphicDoodleTheme.css (Facade @import manifest — exact line order) */
@import './doodle/01-tokensAndCanvas.css';          /* L1–L273: Sections 1–3 (tokens, drafting canvas, tactile controls) (~273 lines) */
@import './doodle/02-sidebarTopbarStage.css';       /* L274–L547: Sections 4–6 (sidebar, topbar, camera viewfinder) (~274 lines) */
@import './doodle/03-decksModalsMobileBase.css';    /* L548–L948: Sections 7–13 (intelligence deck, practice, blind, modals, toast, landing base) (~401 -> split L548–L730 ~183 lines + 03b-landingHero.css L731–L1027 ~297 lines) */
@import './doodle/04-landingAndShowcase.css';       /* L1028–L1351: landing responsive & feature cards (~324 lines) */
@import './doodle/05-dialogueAndBubbles.css';       /* L1352–L1665: dialogue bubbles light/dark (~314 lines) */
@import './doodle/06-darkModeAndMobileNav.css';     /* L1666–L1912: dark mode & mobile bottom nav/drawer (~247 lines) */
@import './doodle/07-wcagAaaContrast.css';          /* L1913–L2119: WCAG 2.2 AAA overrides (tutor tip, blind, chalkboard) (~207 lines) */
@import './doodle/08-tutorStudioDoodle.css';        /* L2120–L2478: Light doodle studio cards, gamification, playback dock, speech tutor (~359 lines) */
@import './doodle/09-workspacePolishes.css';        /* L2479–L2795: extended workspace tactile polish (~317 lines) */
@import './doodle/10-harmonyTopbarTranslate.css';   /* L2796–L3036: Sections 23A–23C (topbar/sidebar, translate, avatar hero, inputs) (~241 lines) */
@import './doodle/11-harmonySpeechBlindModals.css'; /* L3037–L3313: Sections 23D–23G (speech cards, blind, hearing, settings, modals) (~277 lines) */
@import './doodle/12-darkChalkboardHarmony.css';    /* L3314–L3564: Section 23H dark/chalkboard harmony overrides (~251 lines) */
@import './doodle/13-finalPolishPartA.css';         /* L3565–L3899: late studio refinements (~335 lines) */
@import './doodle/14-finalPolishAndMediaTail.css';  /* L3900–L4336: late refinements + @media 1024/768/480/380/360/reduced-motion (~437 -> split L3900–L4025 ~126 lines + 15-responsiveMediaTail.css L4026–L4336 ~311 lines) */
```
*(Exact count: 16 partials, every partial `<= 360` lines, exact top-to-bottom cascade preserved.)*

#### Mandatory Visual Regression Gate After **EACH** CSS File Split (3D-1, 3D-2, 3D-3, 3D-4)

Run after splitting **each individual CSS file** (never batch two CSS files before verifying):
1. `npm run build` — verify Vite bundles CSS cleanly with 0 unresolved `@import` errors.
2. `npm run test` — verify `realisticMouthRenderer.test.js`, `speechMouthIntegration.test.js`, and all 131 Vitest files PASS.
3. `npx playwright test tests/e2e/responsive.spec.ts` — executes the existing `mobileAuditHelper.ts` desktop visual diff against `tests/e2e/baselines/desktop-1280x800/*.png` across all 9 pages at `1280×800` (`DESKTOP_DIFF_THRESHOLD` enforced **`<= 1.0%` (`diffPixelRatio <= 0.01`)** per page; target `<= 0.35%` matching Phase MOB baseline) AND verifies 0 horizontal overflow, 0 overlap, 0 clipped buttons on mobile viewports.
4. **Stop/Rollback Trigger:** If ANY page shows `diffPixelRatio > 0.01` at `1280×800`, immediately inspect the `@import` order or unclosed `@media` brace in that single CSS file and fix before touching the next CSS file.

---

### 3.4 Phase 3E — HTML Single-Source Sync Strategy (Q4: `app.html` & `spa.html`)

**Verified Facts:**
- `app.html` and `spa.html` are currently **byte-for-byte identical** (`143,589` bytes, SHA-256 `8A3BEC8732E39D64DE60A852E8F6BA8EDD7CCB03D365478E32B16823604EF5F2`).
- **Both files MUST remain at repository root** because:
  - `vite.config.js:58-62` builds `{ main: 'index.html', app: 'app.html', spa: 'spa.html' }`.
  - `scripts/release-components.json:20` packages `"index.html", "app.html", "spa.html", "landing.html"`.
  - `tests/curriculumVideoIntegrity.test.js:279` explicitly reads `['index.html', 'app.html', 'spa.html']`.
  - `scripts/run-devtools-audit.mjs:95,102,194` reads `spa.html`, `app.html`, and `dist/spa.html`.
  - Direct production URL `/spa.html` serves `dist/spa.html` (while `/spa` & `/app` rewrite to `/app.html` in `firebase.json`).

**Concrete Q4 Implementation Plan (Phase 3E):**
1. **Single Canonical Source:** Designate **`app.html`** as the sole human/agent-edited HTML source. Add an HTML comment banner at line 2 of `app.html` noting `<!-- Canonical SPA source: edit app.html only; run npm run sync:html to mirror spa.html -->`.
2. **Sync & Parity Script (`scripts/build/sync-spa-html.mjs`, ~55 lines):**
   - `--write`: copies `app.html` → `spa.html` preserving exact UTF-8 bytes (`fs.copyFileSync`) and prints SHA-256 confirmation.
   - `--check` (default): compares `Buffer.compare(readFileSync('app.html'), readFileSync('spa.html')) === 0`; exits `1` with actionable diff message if drifted.
3. **`package.json` Integration:**
   - Add `"sync:html": "node scripts/build/sync-spa-html.mjs --write"`
   - Add `"check:html": "node scripts/build/sync-spa-html.mjs --check"`
   - Update `"prebuild": "node scripts/build/sync-spa-html.mjs --check && node scripts/copy-wasm.mjs"` (or `--write` in local dev / `--check` in CI so accidental drift fails fast!).
4. **Vitest Byte-Parity Guard (`tests/unit/ui-utils/htmlParity.test.js`, ~25 lines):**
   - Reads `app.html` and `spa.html` as raw `Buffer`s and asserts `expect(Buffer.compare(appBuf, spaBuf)).toBe(0)` + SHA-256 match. Runs automatically in `npm run test` and GitHub Actions CI.

---

### 3.5 Phase 4 — Python Pipeline Modularization (`src/khkt_signcam/`)

> **Python Invariants:**
> 1. Keep **100% of public function names, dataclass signatures, constants, and `if __name__ == "__main__":` CLI entrypoints** intact in the original files (acting as façades + CLI wrappers).
> 2. Keep `multiprocessing` worker functions (`_extract_worker`, `_extract_local_video_worker`, `_extract_qipedc_local_worker`, `_extract_single_video_worker`) importable at module top level so Windows `spawn` pickling never breaks!
> 3. Protect all CCDS contract paths verified by `tests/unit/ui-utils/ccdsStructure.test.js`: `src/khkt_signcam/{__init__.py, config.py, data/make_dataset.py, features/dtw_clustering.py, models/predict_model.py, utils/pose_affinity.py}`.

#### 4-1. `src/khkt_signcam/data/build_online_vsl_dataset.py` (`1,527` lines → 5 modules, max ~360 lines)
- **Preserved Public API & CLI:** `slugify_vi`, `fetch_qipedc_catalog`, `download_qipedc_video`, `assign_stratified_video_splits`, `partition_multi_signer_benchmark_and_gallery`, `check_split_nearest_neighbor_leakage`, `save_gallery_npz_and_metadata`, `save_benchmark_npz_and_metadata`, `build_online_vsl_dataset`, `infer_video_topic`, `discover_local_videos`, `build_local_video_manifest`, `extract_or_load_cached_video_landmarks`, `extract_all_local_videos`, `classify_stokoe_sign_form`, `load_deduplicated_voya_vsl_records`, `load_local_qipedc_records`, `load_vid33_captioned_records`, `build_leak_free_vsl_dataset`, `build_local_vsl_dataset`, plus `__main__` CLI.
- **Target Modules (`src/khkt_signcam/data/dataset_builder/`):**
  1. `qipedc_downloader.py` (~140 lines): `slugify_vi`, `fetch_qipedc_catalog`, `download_qipedc_video`, `_extract_worker`.
  2. `split_and_leakage.py` (~340 lines): `assign_stratified_video_splits`, `partition_multi_signer_benchmark_and_gallery`, `check_split_nearest_neighbor_leakage`, `save_gallery_npz_and_metadata`, `save_benchmark_npz_and_metadata`.
  3. `local_video_cache.py` (~360 lines): `infer_video_topic`, `discover_local_videos`, `build_local_video_manifest`, `extract_or_load_cached_video_landmarks`, `_extract_local_video_worker`, `extract_all_local_videos`.
  4. `corpus_loaders.py` (~340 lines): `classify_stokoe_sign_form`, `_strip_vietnamese_dialect_suffix`, `load_deduplicated_voya_vsl_records`, `_load_local_caption_windows`, `_load_local_caption_map`, `_extract_qipedc_local_worker`, `load_local_qipedc_records`, `load_vid33_captioned_records`.
  5. `build_online_vsl_dataset.py` (~330 lines, **Façade + CLI**): re-exports all public symbols + top-level orchestrators (`build_online_vsl_dataset`, `build_leak_free_vsl_dataset`, `build_local_vsl_dataset`) + `if __name__ == "__main__":`.
- **DAG:** `build_online_vsl_dataset.py` → `{qipedc_downloader, split_and_leakage, local_video_cache, corpus_loaders}` (0 cycles).

#### 4-2. `src/khkt_signcam/data/video_landmark_extractor.py` (`1,439` lines → 5 modules, max ~350 lines)
- **Preserved Public API:** `VideoSampleRecord`, `assert_split_disjointness`, `assign_video_splits`, `extract_observer_arm_features`, `extract_hand_69`, `extract_nmm_16`, `build_frame_vectors`, `resample_sequence`, `detect_active_sign_windows`, `segment_active_sign_windows`, `save_extracted_npz`, `assign_hands_by_pose_proximity`, `normalize_3d_landmarks_chest_frame`, `smooth_3d_sequence`, `check_gate3_window_quality`, `save_dual_npz`, `extract_dual_from_video_file`, `extract_from_video_file`, `extract_active_segments_from_video_file`.
- **Target Modules (`src/khkt_signcam/data/landmark_extractor/`):**
  1. `record_splits.py` (~190 lines): `VideoSampleRecord`, `_validate_record_ids`, `_build_connected_group_components`, `assert_split_disjointness`, `assign_video_splits`.
  2. `feature_encoders.py` (~220 lines): geometry helpers (`_is_finite_point`, `_is_all_zero_points`, `_dist3d`, `_angle3d`, `_dist2d`), `extract_observer_arm_features`, `extract_hand_69`, `extract_nmm_16`, `build_frame_vectors`, `resample_sequence`.
  3. `window_segmentation.py` (~210 lines): `detect_active_sign_windows`, `segment_active_sign_windows`, `save_extracted_npz`, `save_dual_npz`.
  4. `spatial_normalization.py` (~350 lines): `assign_hands_by_pose_proximity`, `normalize_3d_landmarks_chest_frame`, `_one_euro_smooth_segment`, `smooth_3d_sequence`, `check_gate3_window_quality`.
  5. `video_landmark_extractor.py` (~340 lines, **Façade**): re-exports all public symbols + MediaPipe video reader entrypoints (`extract_dual_from_video_file`, `extract_from_video_file`, `extract_active_segments_from_video_file`).
- **DAG:** `video_landmark_extractor.py` → `{record_splits, feature_encoders, window_segmentation, spatial_normalization}` (0 cycles).

#### 4-3. `src/khkt_signcam/data/vsl_motion_library_builder.py` (`1,224` lines → 4 modules, max ~360 lines)
- **Preserved Public API & CLI:** `quat_normalize`, `quat_mul`, `quat_conj`, `quat_rotate_vec`, `quat_from_axis_angle`, `quat_from_two_vectors`, `compute_finger_curls_and_spread`, `compute_palm_normal`, `solve_arm_pose_3d`, `extract_head_and_nmm`, `compile_sign_motion_entry`, `compile_lesson_template_entry`, `parse_corpus_lessons_mapping`, `build_phase2_3d_artifacts`, `main`, plus `__main__` CLI.
- **Target Modules (`src/khkt_signcam/data/motion_builder/`):**
  1. `quaternion_math.py` (~180 lines): `_safe_unit`, `quat_normalize`, `quat_mul`, `quat_conj`, `quat_rotate_vec`, `quat_from_axis_angle`, `quat_from_two_vectors`, `_round_quat_unit`, `_r3`, `_joint_bend_rad`.
  2. `arm_hand_ik_solver.py` (~240 lines): `compute_finger_curls_and_spread`, `compute_palm_normal`, `solve_arm_pose_3d`, `extract_head_and_nmm`.
  3. `motion_entry_compiler.py` (~320 lines): `_resample_indices`, `_interp_array_time`, `compile_sign_motion_entry`, `compile_lesson_template_entry`, `parse_corpus_lessons_mapping`, `_extract_single_video_worker`, `_slice_window_by_time`, `_trim_active_subwindow`.
  4. `vsl_motion_library_builder.py` (~370 lines, **Façade + CLI**): re-exports all public functions + `build_phase2_3d_artifacts` + `main()` + `if __name__ == "__main__":`.
- **DAG:** `vsl_motion_library_builder.py` → `motion_entry_compiler` → `arm_hand_ik_solver` → `quaternion_math` (0 cycles).

#### 4-4. Remaining > 400-Line Python ML & Bridge Files (P2 & P3 Wave 2)

| Priority | File | Lines | Modularization Plan (Façade + CLI Preserved) |
|---|---|---:|---|
| **P2** | `src/khkt_signcam/ml/finetune_online_vsl.py` | 829 | Split into `ml/finetune/leakage_and_metrics.py` (~230), `ml/finetune/gate_reports_and_export.py` (~210), façade + `finetune_online_vsl` CLI (~370) |
| **P2** | `src/khkt_signcam/ml/train_signnet_v4.py` | 716 | Split into `ml/signnet_v4/dual_view_dataset.py` (~170), `ml/signnet_v4/dual_view_evaluator.py` (~210), façade + `train_signnet_v4` CLI (~340) |
| **P2** | `src/khkt_signcam/ml/backtest_video.py` | 682 | Split into `ml/backtest/caption_cache_index.py` (~240), `ml/backtest/video_evaluator.py` (~260), façade + CLI (~200) |
| **P3** | 10 legacy/auxiliary ML trainers & exporters (`421–546` lines: `train_donate_a_cry.py`, `deep_continuous_trainer.py`, `train_vietnamese_tone.py`, `train_real_audio.py`, `train_signnet.py`, `train_currency_classifier.py`, `pov_projection.py`, `two_hour_deep_trainer.py`, `train_insing1_sign.py`, `vsl_onnx_exporter.py`) | 421–546 | Wave 2 (optional): extract shared dataset/eval/CLI boilerplate into `ml/common/` so each script drops `<= 350` lines while preserving direct `python -m` execution |
| **P3** | `scripts/esp32_bridge/gemini_token_proxy.py` (579), `http_handlers.py` (534) | 534–579 | Wave 2 (optional): split HTTP route handlers & token signing helpers; gated by `pytest tests/test_esp32_bridge_token_proxy.py` |

- **Targeted Python Gate:** `pytest` (all 186+ tests in `src/khkt_signcam/tests`) + `pytest tests/test_esp32_bridge_token_proxy.py`.

---

## 4. Phase 1 → Phase 5 Commit Clusters, Test Gates & Reference-Update Matrix

### 4.1 Ordered Commit Cluster Roadmap

| Phase | Cluster ID | Scope / Files Touched | Mandatory Gate Before Next Cluster |
|---|---|---|---|
| **Phase 1** | `C1-ci-security-bugs` | Fix verified CRITICAL/HIGH issues from `_draft_audit_code.md` (including `.github/workflows/ci.yml` line 1 stray `++ b/.github/workflows/ci.yml`, swallowed catches, listener leaks, security hygiene). **NO firmware edits (Q3).** | `npm run typecheck` + `npm run test` + `pytest` + targeted regression tests for each fix |
| **Phase 2** | `C2-cache-delete` | Delete ONLY regenerable caches (`__pycache__/`, `.pytest_cache/`, `test-results/`) per `CLEANUP_INVENTORY.md`. | `git status` clean of unintended deletions + `npm run test` + `pytest` |
| **Phase 2** | `C3-quarantine-root-scripts` | Move 0-ref clutter from root & flat `scripts/` into `archive/cleanup-2026-12/<old-path>` with `CLEANUP_MANIFEST.md`, `MOVE_LOG.csv`, `restore.ps1`; organize active `scripts/` into `build/`, `bench/`, `esp32_bridge/`, `hardware/`, `ops/`, `data/`. Move structured KHKT docs per `CLEANUP_INVENTORY.md`. | `npm run build` + `npm run test` + `pytest` + release dry-run (`source`/`dataset`/`models`) |
| **Phase 2** | `C4-tests-organize` | Move the **23** root `tests/*.test.js` into `tests/unit/` or `tests/integration/` (updating `../src/` imports in the **9** relative-import root test files to `@/` alias!) + verify `tests/e2e_vsl_pipeline/` stays excluded from Vitest (`vite.config.js`) and pytest (`pytest.ini`). | `npm run test` (same 131 files / 1,104+ tests PASS) + `pytest` |
| **Phase 3A** | `C5-q1-src-consolidation` | Q1 consolidation: `src/iot/` → `src/hardware/` (1 import) AND `src/styles/` → `src/ui/styles/` (4 HTML links + 2 test `readFileSync` paths + docs). | `npm run typecheck` + `npm run test` + `npm run build` + Playwright smoke (`responsive.spec.ts` 1280×800) |
| **Phase 3B** | `C6-js-audio-conv` | Façade splits: `tts.js`, `vietnameseToSignParser.js`, `sentenceBuilder.js`. | `npm run typecheck` + `npm run test` (100% PASS, 0 circular imports via `madge`/Vite build) |
| **Phase 3B** | `C7-js-recog-loop-eval` | Façade splits: `dtwClassifier.js`, `inferenceLoopController.js`, `gestureEvaluator.js`. | `npm run typecheck` + `npm run test` + `npm run build` |
| **Phase 3B** | `C8-js-p2-core` | Façade splits (P2): `modeOrchestrator.js`, `cameraManager.js`, `tftAvatarStreamer.js`, `vslBeamSearchDecoder.js`, `gemini-live/index.js`, `gemini-live/liveClient.js`, `segmenter.js`. | `npm run typecheck` + `npm run test` + `npm run build` |
| **Phase 3B** | `C9-js-p3-wave2` *(optional)* | Wave 2 façade splits for remaining 17 non-data JS/TS files (`406–598` lines). | `npm run typecheck` + `npm run test` + `npm run build` |
| **Phase 3C** | `C10-ui-events-blind-render` | Façade splits: `globalEventBinder.js`, `BlindModeController.js`, `signAvatar.js`, `mouth3dRenderer.js`. | `npm run typecheck` + `npm run test` + `npm run build` |
| **Phase 3C** | `C11-ui-tutors-settings` | Shared `youtubeEmbedHelper.js` + façade splits: `SpeechTutorController.js`, `TutorModeController.js`, `SettingsController.js`, `AvatarHeroController.js`, `skeletonRenderer.js`. | `npm run typecheck` + `npm run test` + `npm run build` + `npx playwright test tests/e2e/responsive.spec.ts` |
| **Phase 3D** | `C12-css-bright` | Split `src/ui/themes/brightTheme.css` (2 partials). | `npm run build` + `npm run test` + **Playwright `1280×800` `<= 1%` pixel diff** |
| **Phase 3D** | `C13-css-responsive` | Split `src/ui/themes/responsive.css` (7 partials). | `npm run build` + `npm run test` + **Playwright `1280×800` `<= 1%` pixel diff** |
| **Phase 3D** | `C14-css-index` | Split `src/ui/styles/index.css` (12 partials) + update 2 CSS `readFileSync` tests. | `npm run build` + `npm run test` + **Playwright `1280×800` `<= 1%` pixel diff** |
| **Phase 3D** | `C15-css-doodle` | Split `src/ui/themes/skeuomorphicDoodleTheme.css` (16 partials, LAST). | `npm run build` + `npm run test` + **Playwright `1280×800` `<= 1%` pixel diff** |
| **Phase 3E** | `C16-html-parity-q4` | Add `scripts/build/sync-spa-html.mjs`, `package.json` `sync:html`/`check:html`/`prebuild` hook, and `tests/unit/ui-utils/htmlParity.test.js`. | `npm run check:html` + `npm run test` + `npm run build` + `curriculumVideoIntegrity.test.js` |
| **Phase 4** | `C17-py-data-pipelines` | Façade splits: `build_online_vsl_dataset.py`, `video_landmark_extractor.py`, `vsl_motion_library_builder.py`. | `pytest` (186+ PASS) + `npx vitest run tests/unit/ui-utils/ccdsStructure.test.js` |
| **Phase 4** | `C18-py-ml-p2` | Façade splits (P2): `finetune_online_vsl.py`, `train_signnet_v4.py`, `backtest_video.py`. | `pytest` (186+ PASS) |
| **Phase 5** | `C19-docs-manifest-verify` | Update `AGENTS.md`, `GEMINI.md`, `CHI_MUC_KIEN_TRUC.md`, `docs/`, `scripts/release-components.json`, regenerate `MANIFEST.json`, full end-to-end verification report. | Full suite: `typecheck` + `test` + `pytest` + `build` + `playwright` + release dry-run |

---

### 4.2 Complete Reference-Update Matrix

| Config / Doc / Test Artifact | Current State (Verified) | Phases Requiring Update | Exact Action Required |
|---|---|---|---|
| `package.json` | `prebuild` & `postinstall` call `node scripts/copy-wasm.mjs`; `test`: `vitest run`; `typecheck`: `tsc -p tsconfig.typecheck.json` | Phase 2, Phase 3E | If `scripts/copy-wasm.mjs` moves to `scripts/build/copy-wasm.mjs`, update both hooks (or keep façade at `scripts/copy-wasm.mjs`); add `sync:html`, `check:html`, and `prebuild` parity check |
| `scripts/release-components.json` | Explicitly includes `"src"`, `"scripts"`, `"tests"`, `"index.html"`, `"app.html"`, `"spa.html"`, `"landing.html"`, `"src/data/defaultDataset.js"`, `"models/model_registry.json"` | Phase 2, Phase 5 | Verify `excludes` adds `"archive/**"` if ever included; confirm `app.html`/`spa.html` & all moved `scripts/` stay matched; re-run dry-run |
| `MANIFEST.json` | Static SHA-256 inventory (`12,818` lines) referencing `src/iot/esp32Controller.js`, `src/styles/index.css`, root scripts, old `app.html`/`spa.html` hashes | Phase 5 | Regenerate `MANIFEST.json` cleanly once at end of Phase 5 (do not hand-edit per commit) |
| `.github/workflows/ci.yml` | **BROKEN YAML**: Line 1 has stray `++ b/.github/workflows/ci.yml`! Also runs `npm run typecheck`, `npm run test`, `playwright`, `npm run build` | Phase 1, Phase 3E | Phase 1: remove stray line 1; verify YAML parses cleanly. Phase 3E: add `npm run check:html` step |
| `vite.config.js` | `rollupOptions.input`: `index.html`, `app.html`, `spa.html`; alias `@` → `src`; `test.exclude` excludes `tests/e2e/**` | Phase 2 (verify) | Verify `tests/e2e_vsl_pipeline/**` has only `.py` files (not picked up by Vitest), or add `'tests/e2e_vsl_pipeline/**'` to `test.exclude` explicitly; keep `app.html`/`spa.html` inputs intact |
| `playwright.config.ts` | `testDir: './tests/e2e'`, `webServer.url: 'http://localhost:5173/app.html'` | None (Verify) | Keep unchanged; verify `responsive.spec.ts` runs cleanly in Phase 3D |
| `playwright.prod.config.ts` | `testDir: './tests/e2e'`, `baseURL: 'https://suachuadanhda-bnh.web.app'` | None (Verify) | Keep unchanged; used for post-deploy verification only |
| `playwright.calibration.config.ts` | `testDir: './tests/e2e'`, headful Chrome camera calibration | None (Verify) | Keep unchanged |
| `pytest.ini` | `testpaths = src/khkt_signcam/tests`, `python_files = test_*.py` | None (Verify) | Confirms `tests/e2e_vsl_pipeline/` is NOT accidentally executed by default `pytest`; keep intact |
| `tsconfig.typecheck.json` & `jsconfig.json` | `tsconfig`: `include: ["src/**/*.ts"]`; `jsconfig`: `@/*` → `src/*`, includes `src/**/*`, `tests/**/*` | Phase 3B (Verify) | Verify any new `.ts` helpers (e.g., `frameQualityMetrics.ts`) compile cleanly under `npm run typecheck` |
| `firebase.json` & `capacitor.config.json` | `firebase.json` rewrites `/spa` & `/app` → `/app.html` + `Referrer-Policy` header; `capacitor`: `webDir: "dist"` | None (Protected) | DO NOT modify routing/headers (`curriculumVideoIntegrity.test.js` enforces `Referrer-Policy`) |
| `AGENTS.md` | `§2` lists 11 top-level `src/` dirs (`ui/`, `hardware/`, etc.); `§11` status baseline | Phase 3A, Phase 5 | Update `§2` (`ui/` includes styles & themes), update `§11` baseline counts (131 files / 1,104+ Vitest, 186+ pytest) |
| `GEMINI.md` | Directory map + status baseline | Phase 3A, Phase 5 | Sync directory map & updated test/file baseline |
| `CHI_MUC_KIEN_TRUC.md` & `docs/` | Lists `src/iot/`, `src/styles/`, `src/hardware/`, `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:238`, `src/ui/README.md`, `src/hardware/README.md` | Phase 3A, Phase 5 | Update `src/iot/` → `src/hardware/` and `src/styles/` → `src/ui/styles/`; remove obsolete `src/iot/README.md` & `src/styles/README.md` |
| **Path-Coupled Test Files (Reconciled Inventory)** | Exact scan across `tests/` (`182` total test files): **`28` files** with relative `./`/`../` module imports + **`28` files** with `readFileSync`/`existsSync`/`path.resolve`/`path.join` = **`52` unique path-coupled files in `tests/`** (+ `7` Python test files in `src/khkt_signcam/tests/` = **`59` total path-sensitive test files across repo**) | Phase 2 (`C4`), Phase 3A (`C5`), Phase 3C (`C10`), Phase 3D (`C14`) | **1) Phase 2 (`C4`):** Convert `../src/` → `@/` in all **9** root tests moving into `tests/unit/` or `tests/integration/`: `blindUxPro.test.js`, `breathingPacer.test.js`, `cameraManagerHotspot.test.js`, `geminiLiveClient.test.js`, `geminiLiveVoiceFlow.test.js`, `gestureEvaluatorCalibration.test.js`, `mouth3dRenderer.test.js`, `speechPedagogyRewards.test.js`, `vslLearningHub.test.js`.<br>**2) Phase 2 (`C3`):** Protect report JSONs asserted by `existsSync()` in `threeAvatarMultiKeyframeNmm.test.js:179` & `vsl100SentencesBenchmark.test.js:117`!<br>**3) Phase 3A (`C5`) & 3D (`C14`):** Update `realisticMouthRenderer.test.js:290` & `speechMouthIntegration.test.js:302` (`src/styles/index.css` → `src/ui/styles/index.css` + `@import` resolver).<br>**4) Phase 3C (`C10`):** Verify `blindFocusModeIntegration.test.js:507` against `BlindModeController.js` façade. |

---

## 5. Verification Checklist Before Starting Phase 1

- [x] Read-only scan completed: zero source, config, firmware, or test files modified.
- [x] Exact physical line counts verified for all `82` files > 400 lines (`src/` + `scripts/`) + `firmware/src/main.cpp` (`1,904` lines, Q3-deferred).
- [x] Q1 consolidation direction backed by exact `git grep` counts (`src/iot/` → `src/hardware/`; `src/styles/` → `src/ui/styles/`).
- [x] Q4 HTML parity verified byte-identical (`143,589` bytes) with automated sync + parity test design.
- [x] Q6 pure Data/Catalog files (`11` files > 400 lines) explicitly classified and exempted from artificial splitting.
- [x] Static-read `readFileSync` & `existsSync` test traps identified proactively to prevent mid-refactor Vitest breakages.
