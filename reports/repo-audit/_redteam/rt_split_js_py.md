# Red-Team Audit Report: Q1 Consolidation, Phase 3B/3C JS/UI Splits & Phase 4 Python Splits

- **Target Document:** `reports/repo-audit/RESTRUCTURE_PLAN.md` (Sections 2, 3.0, 3.1, 3.2, 3.5, 4.1, 4.2)
- **Reviewer:** `@rt-split-js-py` (Read-Only Adversarial Red-Team)
- **Date:** 2026-12-14
- **Scope:** Q1 (`src/iot/` → `src/hardware/`, `src/styles/` → `src/ui/styles/`), Phase 3B (JS splits), Phase 3C (UI splits), Phase 4 (Python splits). Zero source/config/test files modified.

---

## Executive Summary

Overall architectural direction (façade-preserving splits, acyclic sibling subfolders, Q1 consolidation direction, Python CLI/worker preservation) is **sound**, **HOWEVER** executing `RESTRUCTURE_PLAN.md` verbatim will trigger **immediate Vitest failures, silent runtime regressions, pytest `ImportError`s, and audit-script breakages** due to **16 concrete traps** uncovered by static + dynamic contract verification:

| Severity | Count | Summary of Traps |
|---|---:|---|
| **CRITICAL** | **8** | 6 JS/UI prototype `_private` methods actively called/spied by tests or runtime `src/` callers (omitted from façades); 2 Python façades omitting 13 actively imported constants/private helpers (`ImportError` on load) |
| **HIGH** | **5** | Mischaracterized negative-invariant `readFileSync` test (false-green blind spot); 2 missed `scripts/` `readFileSync` static audits + 5 missed Python `read_text()` JS checks; `monkeypatch.setattr` binding constraint; Windows `spawn` `ProcessPoolExecutor` + `__init__.py` pickling constraints |
| **MEDIUM** | **4** | `C4`→`C5`/`C10`/`C14` test-file path drift; `vietnameseToSignParser.js` import-time mutation & missing DAG edge; `dtwClassifier.js` reassigned `let` scratch buffers; raw Node ESM `@/` alias incompatibility in bench/E2E scripts |

---

## 1. Independent Verification of Q1 Reference Counts

### 1.1 `src/iot/` → `src/hardware/` — **CONFIRMED SAFE (Counts Verified)**

Independent `git grep` across all HTML, JS/TS, CSS, tests, scripts, configs, `AGENTS.md`, `GEMINI.md`, and docs:

| Category | Plan Claim | Independent Verified Count | Exact Locations |
|---|---:|---:|---|
| Files inside `src/iot/` | 2 | **2** | `src/iot/esp32Controller.js` (217 lines, **0 internal imports**), `src/iot/README.md` |
| Active runtime JS/TS imports | 1 | **1** | `src/ui/mobileControllerUI.js:9` (`import { esp32, ESP32Status, ESP32Controller } from '../iot/esp32Controller.js';`) — actively imported by `src/ui/controllers/SettingsController.js:7, 591` |
| Tests / HTML / CSS / Scripts / Configs | 0 | **0** | None (`firmware/src/main.cpp:19` mentions filename `esp32Controller.js` in a comment with no directory prefix — unaffected) |
| `AGENTS.md` / `GEMINI.md` | 0 | **0** | Neither mentions `src/iot/` |
| Docs / Manifest | 3 | **3** active + 2 historical/clutter | Active: `CHI_MUC_KIEN_TRUC.md:98, 142`, `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:238`, `MANIFEST.json:11544`. Historical/clutter (not noted in plan): `reports/phase8-firmware.md:20`, `file_list.txt:158` (quarantined in Phase 2) |

**Verdict:** `src/iot/` → `src/hardware/` is clean and zero-risk.

### 1.2 `src/styles/` → `src/ui/styles/` — **CONFIRMED DIRECTION + 1 Ordering Trap**

| Category | Plan Claim | Independent Verified Count | Exact Locations |
|---|---:|---:|---|
| Files inside `src/styles/` | 2 | **2** | `src/styles/index.css` (3,425 lines), `src/styles/README.md` |
| Relative `url(...)` assets inside `index.css` | *(not checked)* | **0 relative** (`1` root-relative) | `src/styles/index.css:133`: `url('/fonts/material-symbols-outlined.woff2')` — root-relative `/fonts/...`, so moving 1 directory deeper to `src/ui/styles/index.css` will **NOT** break font loading |
| Active HTML `<link>` refs | 4 | **4** | `index.html:22`, `app.html:32`, `spa.html:32`, `landing.html:12` |
| Active Test `readFileSync` refs | 2 | **2** | `tests/realisticMouthRenderer.test.js:290` (+ label `:288`), `tests/speechMouthIntegration.test.js:302` (+ label `:299`) |
| JS/TS / CSS / Scripts / Configs / `AGENTS.md` / `GEMINI.md` | 0 | **0** | None |
| Docs / Manifest / Reports | 2+ | **2** active + 4 historical/clutter | Active: `CHI_MUC_KIEN_TRUC.md:95`, `MANIFEST.json:12024`. Historical/clutter: `reports/f2/e6-toast-fix-verify.md:5`, `reports/f2/e6-visual-audit.md:35,45`, `reports/f3/e6-visual-audit.md:25`, `file_list.txt:359` |
| Counter-check `src/ui/themes/` | 7 HTML, 0 test | **7 HTML, 0 test** | `index.html:23`, `app.html:33-35`, `spa.html:33-35` |

#### **TRAP Q1-1 [MEDIUM] — Cross-Phase File Path Drift (`C4` moves tests BEFORE `C5`, `C10`, `C14` patch them)**
- `RESTRUCTURE_PLAN.md` §4.1 orders `C4-tests-organize` (Phase 2: moves all 23 root `tests/*.test.js` into `tests/unit/` or `tests/integration/`) **before** `C5` (Phase 3A), `C10` (Phase 3C), and `C14` (Phase 3D).
- Yet §2.2 (`L187-188`), §3.0 (`L217-219`), §3C-4 (`L368`), §3D-3 (`L447`), and §4.2 (`L600`) reference the **pre-`C4` root paths** (`tests/realisticMouthRenderer.test.js`, `tests/speechMouthIntegration.test.js`, `tests/blindFocusModeIntegration.test.js`, `tests/learningUxIntegration.test.js`, `tests/uxUpgradesIntegration.test.js`).
- *Good news:* All 5 tests use CWD-relative `readFileSync('src/...', 'utf8')` (not `__dirname`-relative), so `C4` itself will not break their `readFileSync` calls.
- **Required Amendment:** Note explicitly in `C5`, `C10`, and `C14` that patches target the **post-`C4` paths** under `tests/unit/` or `tests/integration/`.

---

## 2. Phase 3B & 3C Adversarial Red-Team (12 Target JS/UI Files)

### 2.1 CRITICAL: Private Prototype Methods Invoked by Tests or Runtime `src/` Callers (Missing from Plan Façades)

Following `RESTRUCTURE_PLAN.md` §3.1/§3.2 naively (moving `_`-prefixed methods into extracted submodules and dropping them from the façade class prototype) will **immediately break Vitest suites and silently disable production features**:

| ID | Severity | Target File (Phase) | Omitted Prototype Member(s) | Exact Breaking Caller(s) | Failure Mode | Required Plan Amendment |
|---|---|---|---|---|---|---|
| **T-JS-01** | **CRITICAL** | `src/app/ui/globalEventBinder.js` (3C-1) | `_bindModalsAndTutorControls`, `_bindIotDiagnostics`, `_bindAndroidBackNavigation`, `_bindAndroidAppLifecycle`, `_bindSoftApNetworkHint` | `tests/unit/ui-utils/v4IntegrationWiring.test.js:457-459, 553, 592`; `tests/unit/ui/avatarPoseDivergence.test.js:686` | `TypeError: binder._bind* is not a function` (2 suites fail immediately) | Keep thin delegator methods for **all** `_bind*` methods on `GlobalEventBinder.prototype`; `bindAll()` calls `this._bind*()` |
| **T-JS-02** | **CRITICAL** | `src/audio/tts.js` (3B-1) | `_streamPcmToEsp32`, `_canUseLocalHardwareBridge`, `_resolveHardwareBridgeHost` | 1. `tests/unit/audio/tts.test.js:167, 180` (`vi.spyOn(tts, '_streamPcmToEsp32')`)<br>2. `scripts/test_web_voice_and_cam.cjs:28`<br>3. **RUNTIME:** `src/app/ui/globalEventBinder.js:361, 363` (`typeof app.tts._canUseLocalHardwareBridge === 'function'`) | 1. `tts.test.js:167` crashes or spy gets `0` calls if `speak()` bypasses `this._streamPcmToEsp32()`<br>2. **`globalEventBinder.js:361` SILENTLY SKIPS** local hardware bridge detection due to `typeof` guard! | Keep `_streamPcmToEsp32`, `_canUseLocalHardwareBridge`, `_resolveHardwareBridgeHost` on `TextToSpeechEngine.prototype`; `speak()` MUST invoke `this._streamPcmToEsp32(...)` (never call the imported helper directly) |
| **T-JS-03** | **CRITICAL** | `src/ui/controllers/TutorModeController.js` (3C-3) | `_playLessonOnAvatar` | **RUNTIME:** `src/app/lifecycle/modeOrchestrator.js:756-757`, `src/app/ui/globalEventBinder.js:487-488, 510-511`; **TEST:** `tests/unit/ui/avatarPoseDivergence.test.js:651, 692` | **`typeof app.tutorCtrl._playLessonOnAvatar === 'function'` evaluates to `false` → SILENTLY BREAKS** tutor replay & mode-switch avatar playback at runtime! | Keep `_playLessonOnAvatar(lesson)` as a prototype delegator on `TutorModeController.prototype`. Also preserve idempotency of `_bindTutorControls()` (`tests/unit/learning/vslCoachCalibration.test.js:508, 510` calls it twice) |
| **T-JS-04** | **CRITICAL** | `src/ui/controllers/SpeechTutorController.js` (3C-2) | `_ensureMouth3d` (+ direct `this.mouth3dRenderer` property) | `tests/speechMouthIntegration.test.js:364` (`ctrl._ensureMouth3d()`); `src/app/render/webglPoolManager.js:114-116` & `tests/speechMouthIntegration.test.js:148,216,254,361-362` (`ctrl.mouth3dRenderer`) | `TypeError: ctrl._ensureMouth3d is not a function` | Keep `_ensureMouth3d()` as a prototype delegator on `SpeechTutorController.prototype` and store `this.mouth3dRenderer` directly on the controller instance |
| **T-JS-05** | **CRITICAL** | `src/ui/render/signAvatar.js` (3C-5) | `_resolvePoseKey` (+ `this._vrmFailed` instance prop) | `tests/integration/curriculumPoses.test.js:18-19, 39, 60`; `tests/integration/signAvatarWrapperResolve.test.js:6, 32-38`; `tests/unit/curriculum/vslCorpusLessons.test.js:86, 98` (all use **`Object.create(SignAvatarRenderer.prototype)`**, skipping `constructor`!); `tests/signAvatarSpeed.test.js:161-358` mutates `renderer._vrmFailed = true` | `TypeError: renderer._resolvePoseKey is not a function` across 3 test suites; instance-bound methods in `constructor` also fail under `Object.create(proto)` | Keep `_resolvePoseKey(key)` on `SignAvatarRenderer.prototype` delegating to `resolvePoseKey(key)`; keep all methods on `prototype` (never arrow fields); keep `import('../../avatar/threeAvatarRenderer.js')` **dynamic** (`L76`) so `vendor-three` stays lazy; rename `avatar2d/poseKeyResolver.js` → `avatar2d/avatar2dPoseResolver.js` to avoid confusion with existing `src/avatar/poses/poseKeyResolver.js` |
| **T-JS-06** | **CRITICAL** | `src/app/loop/inferenceLoopController.js` (3B-5) | `_runTutorFrameEvaluation` (+ `_loop` call-site & `_lastVideoTime` text) | 1. `tests/unit/learning/vslCoachCalibration.test.js:273, 304, 308-310, 336, 342, 349, 356` (8 calls)<br>2. `scripts/benchmark-3tier-latency.mjs:626-632` (regex-parses `async _loop(timestamp)..._runTutorFrameEvaluation(`) | 1. `vslCoachCalibration.test.js` crashes with `TypeError`<br>2. Latency benchmark `loopMatch` returns `null`, falsely reporting **NO video dedup** | Keep `_runTutorFrameEvaluation(...args)` on `InferenceLoopController.prototype`, invoke `this._runTutorFrameEvaluation(...)` inside `async _loop(timestamp)`, and retain `_lastVideoTime` dedup check in `async _loop` |

> **Companion P2/P3 Prototype Traps (Outside P1 12 files, flagged for Phase 3B/3C Wave 2):**
> - `src/hardware/tftAvatarStreamer.js` (P2): `tests/unit/ui-utils/v4IntegrationWiring.test.js:366, 375` calls `tftStreamer._resolveSourceCanvas()`.
> - `src/ui/controllers/AvatarHeroController.js` (P2): `tests/unit/ui/avatarPoseDivergence.test.js:440, 465` accesses `ctrl._chipStripEl` and calls `ctrl._playTokenSequence(...)`.
> - `src/speechTutor/speechPracticeEngine.js` (P3): `tests/speechScorerPerf.test.js:288, 328-404` calls `_analyzeLoop`, `_evaluateLessonProgress`, `_probeEsp32Mic`.
> - `src/avatar/threeAvatarRenderer.js` (P3): `tests/integration/newFeaturesV2.test.js:216-306`, `tests/unit/avatar/threeAvatarMultiKeyframeNmm.test.js`, `tests/unit/ui/avatarPoseDivergence.test.js`, `tests/unit/conversation/vsl100SentencesBenchmark.test.js:32` instantiate via `Object.create(ThreeAvatarRenderer.prototype)` and call 8+ `_`-prefixed prototype methods.

---

### 2.2 HIGH: Static-Analysis (`readFileSync` / Python `read_text`) Traps Missed or Mischaracterized

| ID | Severity | File Reading Source | Target Read | What Plan Said vs. Reality | Required Amendment |
|---|---|---|---|---|---|
| **T-STATIC-01** | **HIGH** | `tests/blindFocusModeIntegration.test.js:507, 520` | `src/ui/controllers/BlindModeController.js` | Plan (`L217, L368`) claims it checks "focus-mode wiring identifiers". **ACTUAL (`L520`):** `expect(ctrlSrc).not.toContain('this.app.tts.speak(')` — a **NEGATIVE safety invariant**! If `initWorkspace()` / Gemini Live handlers move to `blind/*.js` without updating `L507`, the test silently passes even if extracted files violate the invariant (**false-green blind spot**)! | Update `blindFocusModeIntegration.test.js` in `C10` to read `BlindModeController.js` **concatenated with all `src/ui/controllers/blind/*.js`** so the negative invariant covers every extracted submodule |
| **T-STATIC-02** | **HIGH** | `scripts/run-devtools-audit.mjs:172-177` | `src/ui/controllers/BlindModeController.js` | **COMPLETELY MISSED by plan.** Reads `BlindModeController.js` and asserts 3 Vietnamese strings (`'Đã bật Camera nhận diện vật thể trực tiếp'`, `'Đã bật Radar quét một trăm tám mươi độ'`, `'Đã bật chế độ xem kép'`), which reside in `initWorkspace()` (`L93-412`) targeted for extraction to `blind/blindWorkspaceBindings.js` → breaks `TC-UI-010`! *(Also `L186` asserts `src/ui/skeletonRenderer.js` contains `export * from './render/skeletonRenderer.js'` — do NOT remove that façade!)* | Update `scripts/run-devtools-audit.mjs:172` in `C10` to concatenate `src/ui/controllers/blind/*.js`, and add `src/ui/skeletonRenderer.js` to protected façades |
| **T-STATIC-03** | **HIGH** | `scripts/benchmark-3tier-latency.mjs:617-632` | `src/camera/cameraManager.js` (P2) & `src/app/loop/inferenceLoopController.js` (P1) | **COMPLETELY MISSED by plan.** Regex-parses `_startUsbStream()`, `_startEsp32Stream()` in `cameraManager.js` and `async _loop(timestamp)..._runTutorFrameEvaluation(` in `inferenceLoopController.js` | Add to §3.0 Static-Read Guardrail; update `benchmark-3tier-latency.mjs` in `C8` when splitting `cameraManager.js`, and keep `_loop` + `_runTutorFrameEvaluation(` intact in `C7` |
| **T-STATIC-04** | **MEDIUM** | 5 Python pytest files (`read_text()`) | 5 JS classifiers | **COMPLETELY MISSED by plan:** `test_asl_fingerspelling.py:43` (`src/recognition/aslFingerspellingClassifier.js`), `test_currency_classifier.py:43` (`src/blind/vietnameseCurrencyClassifier.js`), `test_insing1_classifier.py:48` (`src/recognition/internationalSignClassifier.js`), `test_non_manual_markers.py:40` (`src/recognition/features/nonManualGrammarModel.js`), `test_vietnamese_tone.py:44` (`src/audio/vietnameseToneClassifier.js`) all assert literal `"export function ..."` / `"export const ..."` strings (not re-exports!). None are >400 lines today, so Phase 3B won't break them, but they MUST be listed in §3.0 Guardrail | Add all 5 cross-language Python→JS static-read tests to §3.0 Guardrail |

---

### 2.3 MEDIUM/HIGH: Circular Imports, ESM Live Bindings, Import-Time Mutation & Raw Node Traps

1. **T-ESM-01 [HIGH] — `src/conversation/vietnameseToSignParser.js` (Phase 3B-2): Import-Time Mutation + Missing DAG Edge + Mutable Cache**
   - **Import-time mutation (`L381-383`, `L445`):** Module evaluation mutates `VSL_PHRASE_DICTIONARY` in-place via `.push(...)` for all `MOTION_LIBRARY_STATIC_ENTRIES`, populates `MOTION_LIBRARY_VOCABULARY` and `TOKEN_DISPLAY_LABEL_MAP`, and executes `_rebuildAccentedWords()`.
     - *Trap:* If `vslPhraseDictionary.js` freezes `VSL_PHRASE_DICTIONARY` (`Object.freeze`) OR if `vietnameseToSignParser.js` re-exports `VSL_PHRASE_DICTIONARY` before `motionVocabRegistry.js` executes (or a caller imports `vslPhraseDictionary.js` directly), `.push()` throws or callers get an incomplete dictionary missing 100+ static motion signs.
     - *Fix:* Keep raw base entries in `vslPhraseDictionary.js` as `BASE_VSL_PHRASE_DICTIONARY` (mutable copy created/populated in `motionVocabRegistry.js`) and export the populated `VSL_PHRASE_DICTIONARY` **from `motionVocabRegistry.js`** → re-exported by façade `vietnameseToSignParser.js`.
   - **Missing DAG edge (`L613`):** `vslClauseReorderer.js` computes `FILLER_NORM_SET = new Set([...FILLER_WORDS].map((f) => stripDiacritics(f)))`, requiring `stripDiacritics` (placed in `motionVocabRegistry.js` by plan `L243`). Plan DAG (`L247`) omits `vslClauseReorderer → motionVocabRegistry`.
     - *Fix:* Extract `stripDiacritics` and `hasVietnameseDiacritics` into a zero-dep leaf `src/conversation/parser/vslTextUtils.js` imported by both `motionVocabRegistry.js` and `vslClauseReorderer.js` (0 cycle risk).
   - **Mutable cache (`L330-338`):** Keep `let _cachedSortedEntries` / `_cachedSortedNormEntries` private inside `motionVocabRegistry.js` (accessed via getter function `_getSortedDictionaryEntries()`), NEVER exported as raw `let` bindings.

2. **T-ESM-02 [MEDIUM] — `src/recognition/dtwClassifier.js` (Phase 3B-4): Reassigned `let` Scratch Buffers + Public Methods on Prototype**
   - `_sharedFlatA`, `_sharedFlatB`, `_sharedDirsA`, `_sharedDirsB`, `_sharedPrevRow`, `_sharedCurrRow` (`L592-597`) are dynamically resized via **reassignment** inside `computeDtwDistance()` (`L648-655, 691-694`). In ESM, imported `let` bindings are read-only (`TypeError: Assignment to constant variable`).
   - *Fix:* Define all 6 `let` scratch buffers **inside `src/recognition/dtw/dtwFlatSolver.js`** (same file as `computeDtwDistance`).
   - Also verify `predictStatic` and `predictPartial` (`L1390, L1520`) remain public methods on `DtwGestureClassifier.prototype` (called by `observerPipeline.js:301,550`, `povPipeline.js:143,438`, `hierarchicalDtw.test.js:95`, `staticSignR2.test.js:304`).

3. **T-ESM-03 [MEDIUM] — `src/speechTutor/gestureEvaluator.js` (Phase 3B-6): Missing DAG Edge for `clamp` / `gaussianScore`**
   - Plan (`L287-291`) places `clamp`/`gaussianScore` in `dtwTrajectoryMetrics.js` and claims flat DAG `gestureEvaluator → {dtwTrajectoryMetrics, fingerWristScorer, parametricMotionScorer}`. Both `fingerWristScorer` and `parametricMotionScorer` also call `clamp` & `gaussianScore`.
   - *Fix:* Document one-way edge `{fingerWristScorer, parametricMotionScorer} → dtwTrajectoryMetrics` (or place `clamp`/`gaussianScore` in a tiny leaf `scoringMath.js`) and ensure `dtwTrajectoryMetrics` NEVER imports from `fingerWristScorer`/`parametricMotionScorer`.

4. **T-ESM-04 [LOW — VERIFIED SAFE WITH CONSTRAINT] — `src/ui/controllers/index.js` `export *` Barrel & `youtubeEmbedHelper.js`**
   - Verified `DEAD_YOUTUBE_IDS`, `YOUTUBE_EMBED_ERROR_CODES`, `extractYoutubeVideoId`, `parseYoutubeStartSeconds`, `resolveSafeHttpOrigin`, `buildSafeYoutubeEmbedUrl`, `parseYoutubeErrorCode`, `isNavigatorOffline` are **100% identical** between `SpeechTutorController.js` (`L48-147`) and `TutorModeController.js` (`L43-144`; `L53` only has unexported alias `LEGACY_DEAD_YT_IDS`).
   - `src/ui/controllers/index.js:6,9` does `export * from './SpeechTutorController.js'` AND `export * from './TutorModeController.js'`. Deduplicating via direct re-exports (`export { ... } from './shared/youtubeEmbedHelper.js'`) is safe and resolves the latent ESM `export *` duplicate-binding ambiguity — **provided** both controllers re-export the exact same binding directly (never wrapped copies!).

5. **T-ESM-05 [MEDIUM] — Raw Node ESM Compatibility (NO `@/` Aliases in Split Submodules)**
   - `scripts/bench/vsl_dir_a_eval.mjs:73,77`, `scripts/bench/vsl_dir_b_eval.mjs:20`, `scripts/benchmark-100-sentences.mjs:11`, `scripts/benchmark-3tier-latency.mjs:25-33`, and `tests/e2e_vsl_pipeline/conftest.py:384` (`run_node_esm`) execute `dtwClassifier.js`, `vietnameseToSignParser.js`, `inferenceLoopController.js`, `segmenter.js`, `cameraManager.js`, `skeletonRenderer.js`, `threeAvatarRenderer.js` directly in **raw Node ESM**.
   - Verified `vsl_dir_a_eval.mjs:28-42` custom `registerHooks` ONLY resolves `.js → .ts`, **NOT** Vite `@/` aliases!
   - *Fix:* Add a hard invariant to §3.0: **every new submodule created in Phase 3B/3C MUST use relative imports with explicit `.js` extensions (`./...js`, `../...js`), NEVER `@/...` aliases.**

6. **T-ESM-06 [LOW — VERIFIED SAFE] — `src/speechTutor/mouth3d/mouth3dRenderer.js` (Phase 3C-6)**
   - Has both `export class Mouth3DRenderer` (`L884`) and `export default Mouth3DRenderer` (`L1587`), plus barrel re-export in `src/speechTutor/mouth3d/index.js:17-27`. Keeping both named + default exports in the façade and keeping `mouthPoseMath.js` pure JS (zero `three` import) is cycle-free and safe.

7. **Verified Clean (No Extra Traps Found):**
   - `src/conversation/sentenceBuilder.js` (Phase 3B-3): No circular import with `vietnameseToSignParser.js` (`sentenceBuilder` imports `parseSignGlossToVietnamese`; `vietnameseToSignParser` does not import `sentenceBuilder`). No `readFileSync` tests or private `_` method calls on `SentenceBuilder` in `tests/`. Note `src/ui/vocabExplorer.js:7` imports `GRAMMAR_RULES` directly from `sentenceBuilder.js` (preserved by façade).

---

## 3. Phase 4 Adversarial Red-Team (Python Pipeline Splits)

Target files: `build_online_vsl_dataset.py` (4-1), `video_landmark_extractor.py` (4-2), `vsl_motion_library_builder.py` (4-3) (+ P2 check on `finetune_online_vsl.py`).

### 3.1 CRITICAL: Omitted Re-Exports Causing Immediate `ImportError`

| ID | Severity | Module | Symbols Omitted in Plan | Exact Breaking Caller(s) | Required Plan Amendment |
|---|---|---|---|---|---|
| **T-PY-01** | **CRITICAL** | `src/khkt_signcam/data/video_landmark_extractor.py` (§4-2) | `FEATURE_DIM`, `NMM_DIM`, `TIME_STEPS`, **`_build_connected_group_components`**, **`_validate_record_ids`** | `src/khkt_signcam/data/build_online_vsl_dataset.py:31-36` (imports BOTH private helpers `_build_connected_group_components` & `_validate_record_ids`!); `backtest_video.py:29-30`; `test_online_vsl_pipeline.py:14`; `test_video_landmark_extractor.py:8-10`; `tests/e2e_vsl_pipeline/test_tier1..4` | Explicitly re-export all 5 symbols from `video_landmark_extractor.py` façade (and list them in §4-2 Preserved Public API) |
| **T-PY-02** | **CRITICAL** | `src/khkt_signcam/data/vsl_motion_library_builder.py` (§4-3) | **8 ROM constants:** `ELBOW_X_MIN`, `ELBOW_X_MAX`, `FOREARM_TWIST_MIN`, `FOREARM_TWIST_MAX`, `WRIST_X_MIN`, `WRIST_X_MAX`, `WRIST_Z_MIN`, `WRIST_Z_MAX` (+ `MOTION_LIBRARY_VERSION`, `COORD_SYSTEM`, `REST_BONE_AXIS`, `DEFAULT_*`, `QIPEDC_SLUG_TO_POSE_KEY`) | `src/khkt_signcam/tests/test_vsl_motion_library_builder.py:7-14` directly imports all 8 ROM constants! | Re-export all 8 ROM constants and module constants from `vsl_motion_library_builder.py` façade |
| **T-PY-03** | **CRITICAL** | `src/khkt_signcam/ml/finetune_online_vsl.py` (§4-4 P2) | **`_assert_zero_leakage`** (private function) | `src/khkt_signcam/tests/test_online_vsl_pipeline.py:16`; `tests/e2e_vsl_pipeline/test_tier1_features.py:42`, `test_tier2_boundaries.py:34`, `test_tier4_real_world.py:23` | Re-export `_assert_zero_leakage` from `finetune_online_vsl.py` façade when moving it to `ml/finetune/leakage_and_metrics.py` |

### 3.2 HIGH: `monkeypatch.setattr` Target Constraint

- **T-PY-04 [HIGH] — `src/khkt_signcam/tests/test_video_landmark_extractor.py:407-410`:**
  ```python
  monkeypatch.setattr(
      "src.khkt_signcam.data.video_landmark_extractor.extract_from_video_file",
      lambda **kwargs: zero_raw,
  )
  ```
  - Immediately afterwards (`L411-414`), the test calls `extract_active_segments_from_video_file(tmp_path / "x.mp4", ...)` which calls `extract_from_video_file(...)` (`video_landmark_extractor.py:1407`).
  - **Constraint:** `extract_from_video_file` AND `extract_active_segments_from_video_file` MUST BOTH remain defined in `src/khkt_signcam/data/video_landmark_extractor.py` (as currently drafted in §4-2), so `extract_active_segments_from_video_file` resolves `extract_from_video_file` from `video_landmark_extractor.__dict__` at call time. Moving `extract_active_segments_from_video_file` into a submodule with `from ..video_landmark_extractor import extract_from_video_file` would bind the pre-patch reference and **break `test_video_landmark_extractor.py:411`**.
  - *(Verified via repo-wide grep: no other `monkeypatch` or `unittest.mock.patch` calls exist in `src/khkt_signcam/tests/` or `tests/e2e_vsl_pipeline/`.)*

### 3.3 HIGH: `ProcessPoolExecutor` Pickling on Windows (`spawn`) & CLI Entrypoints

- **T-PY-05 [HIGH] — Windows `spawn` Pickling, Mandatory `__init__.py`, & Absolute Imports:**
  - Verified all 4 `ProcessPoolExecutor` worker functions:
    1. `build_online_vsl_dataset.py:122` `_extract_worker` (submitted at `L494`) → returns `List[VideoSampleRecord]`
    2. `build_online_vsl_dataset.py:836` `_extract_local_video_worker` (submitted at `L900`) → returns `Dict[str, Any]`
    3. `build_online_vsl_dataset.py:1064` `_extract_qipedc_local_worker` (submitted at `L1147`) → returns `List[VideoSampleRecord]`
    4. `vsl_motion_library_builder.py:708` `_extract_single_video_worker` (submitted at `L922, L1037`) → returns `Dict[str, Any]`
  - **5 Mandatory Hardening Rules for Phase 4 (`C17`):**
    1. **Create `__init__.py` in every new subpackage** (`dataset_builder/__init__.py`, `landmark_extractor/__init__.py`, `motion_builder/__init__.py`, and P2 `ml/finetune/__init__.py`, `ml/signnet_v4/__init__.py`, `ml/backtest/__init__.py`). Without `__init__.py`, Windows `spawn` child processes and `pickle.loads` can fail to resolve `cls.__module__` / `fn.__module__`.
    2. **Absolute imports everywhere** (`from src.khkt_signcam.data.dataset_builder.qipedc_downloader import ...`), matching existing `build_online_vsl_dataset.py:30` and `vsl_motion_library_builder.py:28` and `tests/e2e_vsl_pipeline/conftest.py:372` (`python -m src.khkt_signcam...`). Never use relative `from .dataset_builder` in CLI entrypoints, because running `python src/khkt_signcam/data/build_online_vsl_dataset.py` directly throws `ImportError: attempted relative import with no known parent package`.
    3. **`VideoSampleRecord` pickling:** Moving `VideoSampleRecord` to `landmark_extractor/record_splits.py` changes `VideoSampleRecord.__module__` to `'src.khkt_signcam.data.landmark_extractor.record_splits'`. This unpickles cleanly across `ProcessPoolExecutor` **only if** `record_splits.py` has zero heavy/circular side effects on import. (Verified: on-disk `.npz` caches store only numpy arrays/scalars, never pickled `VideoSampleRecord` objects.)
    4. **Keep import-time side effects out of submodules:** `build_online_vsl_dataset.py:25-28` (`sys.stdout.reconfigure(encoding="utf-8")`) and `L44` (`logging.basicConfig(...)`) MUST stay ONLY in the façade/CLI file (ideally inside `if __name__ == "__main__":` or façade), NOT duplicated into worker submodules where every Windows `spawn` child process would re-run them.
    5. **Add a Phase 4 pickling + CLI smoke gate in `C17`:**
       - `pickle.loads(pickle.dumps(fn))` for all 4 `_extract_*_worker` functions AND `VideoSampleRecord(...)`
       - `python -m src.khkt_signcam.data.build_online_vsl_dataset --help`
       - `python -m src.khkt_signcam.data.vsl_motion_library_builder --help`
       - `python -m src.khkt_signcam.ml.backtest_video --help` (already tested in `tests/e2e_vsl_pipeline/test_tier1_features.py:781`)

### 3.4 MEDIUM: Undocumented Cross-Submodule Edges in `build_online_vsl_dataset.py` (§4-1)

- **T-PY-06 [MEDIUM] — Missing DAG Edges in §4-1 (`L519`):**
  - Plan §4-1 depicts a flat star `build_online_vsl_dataset → {qipedc_downloader, split_and_leakage, local_video_cache, corpus_loaders}`.
  - **Actual cross-calls in code:** `corpus_loaders.py` (`_extract_qipedc_local_worker` `L1068`, `load_vid33_captioned_records` `L1227, L1163, L1260`) depends on `extract_or_load_cached_video_landmarks` + `DEFAULT_INTERIM_CACHE_DIR` (`local_video_cache.py`) and `slugify_vi` (`qipedc_downloader.py`).
  - **Required Amendment:** Explicitly document acyclic edges `corpus_loaders → {local_video_cache, qipedc_downloader}` and forbid reverse imports from `local_video_cache`/`qipedc_downloader` into `corpus_loaders`.

---

## 4. Prioritized Checklist of Plan Amendments Needed Before Phase 3A–4 Execution

1. **§3.0 Universal Invariants (Add 3 Rules):**
   - **Prototype Preservation Rule:** Any `_`-prefixed class method invoked/spied by `tests/`, `scripts/`, or cross-module `src/` callers MUST remain on the façade `Class.prototype` as a delegator (and internal façade methods must call `this._method(...)` when spied by Vitest, e.g., `tts.js` → `this._streamPcmToEsp32(...)`).
   - **Raw Node ESM Rule:** All Phase 3B/3C submodules MUST use relative `.js` imports (never `@/` aliases) so `scripts/bench/*.mjs`, `scripts/benchmark-*.mjs`, and `tests/e2e_vsl_pipeline/` `run_node_esm` keep working.
   - **Expanded Static-Read Guardrail:** Add `scripts/run-devtools-audit.mjs` (`BlindModeController.js`, `src/ui/skeletonRenderer.js`), `scripts/benchmark-3tier-latency.mjs` (`cameraManager.js`, `inferenceLoopController.js`), the 5 Python→JS `read_text()` tests, and correct `tests/blindFocusModeIntegration.test.js:520` as a **negative safety invariant** (`not.toContain('this.app.tts.speak(')`).
2. **§2.2 / §4.1 (`C4`→`C5`/`C10`/`C14`):** Update target paths for the 5 moved root tests (`realisticMouthRenderer`, `speechMouthIntegration`, `blindFocusModeIntegration`, `learningUxIntegration`, `uxUpgradesIntegration`) to their post-`C4` locations.
3. **§3.1 & §3.2 (6 P1 Façade Specs):** Add the exact prototype delegators listed in Table 2.1 (`T-JS-01`..`T-JS-06`), fix `vietnameseToSignParser.js` init order & `vslTextUtils.js` leaf (`T-ESM-01`), pin `dtwClassifier.js` `let` scratch buffers in `dtwFlatSolver.js` (`T-ESM-02`), document `gestureEvaluator.js` math leaf edge (`T-ESM-03`), and rename `avatar2d/poseKeyResolver.js` → `avatar2d/avatar2dPoseResolver.js`.
4. **§3.5 (Phase 4 Python Specs):** Add the 13 omitted re-exports (`T-PY-01`..`T-PY-03`), lock `extract_active_segments_from_video_file` + `extract_from_video_file` together in `video_landmark_extractor.py` (`T-PY-04`), require `__init__.py` + absolute imports + pickle/`--help` smoke checks (`T-PY-05`), and document `corpus_loaders → {local_video_cache, qipedc_downloader}` DAG edges (`T-PY-06`).
