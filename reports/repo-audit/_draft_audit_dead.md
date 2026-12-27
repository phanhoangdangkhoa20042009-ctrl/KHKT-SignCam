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
