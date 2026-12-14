# Adversarial Red-Team & Cross-Check: `_draft_audit_dead.md`

- **Auditor:** `@rt-dead-models` (Board #182)
- **Mode:** READ-ONLY verification against live repo + cross-check with `reports/repo-audit/CLEANUP_INVENTORY.md`
- **Target Reviewed:** `reports/repo-audit/_draft_audit_dead.md`
- **Files Modified:** ONLY this report (`reports/repo-audit/_redteam/rt_dead_models.md`)

---

## Executive Verdict & Counts

| Audit Domain | Confirmed | False Positive / Disputed | Reconciled Contradictions / Amendments | Highest-Risk Catch |
|---|---:|---:|---:|---|
| 1. `package.json` deps (4 flagged) | 4 | 0 | 1 (KHKT doc drift) | `HO_SO_KHKT_DOT_1.md:162` & `DOT_2:95` still cite `@pixiv/three-vrm`, `kalidokit`, `base.vrm` |
| 2A. Zero-ref `src/` files (2) | 2 | 0 | 0 | Both `visemes.js` and `ui/controllers/index.js` confirmed 0 refs (incl. dir imports) |
| 2B. Non-prod `src/` files (all 31 checked) | 30 | **1 FALSE POSITIVE** | 1 (count `230` vs `229`) | **`src/recognition/evaluation/qualityGates.ts` IS ACTIVE IN PROD** (`frameQualityChecker.ts:6` -> `handEngine.js:11`) — deleting breaks `tsc` & `vite build`! |
| 2C. Unused exports (15/20 sampled) | 15 | 0 | 0 | All 15 sampled symbols confirmed 0 external code refs |
| 2D. "78" unused CSS classes (all 4 files) | 55 unique (72 pairs) | **1 FALSE POSITIVE** + **2 DISPUTED** (count bug + line drift) | 1 (exact count reconciliation) | **`.font-xl` (`index.css:2101`) IS LIVE UI** via `SettingsController.js:728-731` (`font-${size}`) & `app.html:1671` (`data-size="xl"`)! Also "78" still includes the 5 excluded `.cue-*` pairs (`78 -> 73 -> 72` pairs = **55 unique classes**). |
| 3. `public/models/` unused models (8 flagged) | 4 immediately safe (`9.87 MB`) | **2 DISPUTED** (`signnet_vsl_fp32.onnx`, `signnet2_fp32.onnx.data`) | **3 RECONCILED** vs `CLEANUP_INVENTORY.md` & tests | **`real_vsl_templates.json` (16.42 MB)** breaks BOTH `test_vsl_v4_phase3.py:229-231` (pytest) AND `realVslTemplates.test.js` (5 Vitest tests). **`signnet_vsl_fp32.onnx` (1.05 MB)** breaks `test_vsl_v4_phase3.py:312-315`. **`signnet2_fp32.onnx.data` (2.61 MB)** is NOT orphaned — hard-referenced via ONNX `external_data` inside `signnet2_fp32.onnx`. |
| 4. HTML duplicates (`app`/`spa`/`landing`/`.bak`) | 4 | 0 | 0 | All sizes, SHA-256 hashes, and 4 coupled `spa.html` refs confirmed |
| 5. Q5 ORT WASM analysis | 4 (sizes, root cause, Vite 5 additive `conditions`, Backlog verdict) | 0 | **3 TECHNICAL AMENDMENTS** | Stage 1 `copy-wasm.mjs` lacks cleanup of stale `public/ort-wasm/*` files; Stage 2 needs `optimizeDeps.exclude` + absolute `wasmPaths` check for Worker; missed Stage 3 (`onnxruntime-web/wasm`) saves +13.99 MB (total `100.93 MB`). |
| **TOTAL** | **114** | **4** (`2` critical FALSE POSITIVES, `2` DISPUTED) | **9** (contradictions/amendments) | **2 critical build/UI breakages + 3 test-breaking model removals prevented** |

---

## 1. Dependencies & Dead `src/` Files Verification

### 1.1 `package.json` Unused/Misplaced Dependencies — **4/4 CONFIRMED** (+1 Doc Reconciliation)
- **`@wokwi/elements` (`devDependencies`)** — **CONFIRMED.** `git grep -i wokwi` excluding `package*.json`/`MANIFEST.json` returns `0` matches.
- **`kalidokit` (`dependencies`)** — **CONFIRMED (code).** Only 2 imports exist (`src/avatar/landmarkAvatarMapper.js:12`, `tests/unit/avatar/humanoidRig.test.js:4`), both importing the local pure-math `./humanoid/kalidokitSolver.js`.
- **`@pixiv/three-vrm` (`dependencies`)** — **CONFIRMED (code).** Only 1 code import: `scripts/create-vrm-model.mjs:10`.
- **`@capacitor/cli` (`dependencies`)** — **CONFIRMED.** Active CLI invoked by `scripts/build-apk.bat:17`, `scripts/build-apk.sh:15`; misplaced in `dependencies`.
- **Reconciliation Note (KHKT Submission Docs):** `HO_SO_KHKT_DOT_1.md:162` and `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md:95` explicitly state the app uses `@pixiv/three-vrm (3.6.0)`, `Kalidokit (1.1.0)`, and `base.vrm`. If these packages/files are removed in a future cleanup, update those KHKT submission documents in the same PR so competition docs match actual code.

### 1.2 Zero-Reference `src/` Files (2/2) — **CONFIRMED**
1. **`src/data/visemes.js`** (76 lines; exports `VIETNAMESE_VISEMES`) — **CONFIRMED.** Full case-insensitive `git grep -i visemes` across repo finds only `src/data/README.md:17` and the file itself; `git grep -w VIETNAMESE_VISEMES` has 0 external matches.
2. **`src/ui/controllers/index.js`** (10 lines; barrel re-exporting 6 controllers) — **CONFIRMED.** Checked both explicit `/index` AND directory-level imports (`git grep -E "controllers(/index)?(\.js)?['\"\`]"`): 0 imports anywhere in `src/`, `tests/`, `scripts/`, `*.html`, `*.config.*`.

### 1.3 Non-Production `src/` Files (All 31 Audited — 30 CONFIRMED, **1 CRITICAL FALSE POSITIVE**)
All 31 files in `_draft_audit_dead.md` Section 2.1B were independently verified (exceeding the 10-file sample requirement):

- **FALSE POSITIVE — `src/recognition/evaluation/qualityGates.ts` (`_draft_audit_dead.md:130`):**
  - **Draft claim:** Listed among 6 offline/test-only evaluation files with `0` prod imports (`"qualityGates.ts is imported only by qualityGate{1..4}.ts and qualityGateRunner.ts"`).
  - **Disproof (Live Production Import Chain):**
    - `app.html` -> `src/main.js` -> `src/vision/handEngine.js:11`:
      `import { FrameQualityChecker } from './filters/frameQualityChecker.ts';`
    - `src/vision/filters/frameQualityChecker.ts:6`:
      `import { MediaPipeQualityFlags } from '../../recognition/evaluation/qualityGates.js';`
    - Because `_draft_audit_dead.md` missed the TS-ESM `.js`-to-`.ts` specifier here (even though it caught the exact same pattern for `frameQualityTypes.ts` on line 5 of the same file!), it misclassified `qualityGates.ts` as dead.
  - **Impact if deleted:** Breaks `npm run typecheck` (`tsc -p tsconfig.typecheck.json`) AND Vite module resolution during `npm run build` (`import { MediaPipeQualityFlags }` is not `import type`).
  - **Corrected status:** **ACTIVE (PROTECT)** — move out of Section 2.1B into Section 2.1C alongside `frameQualityTypes.ts`.
- **CONFIRMED (30/31 remaining files):** `realVslTemplates.js`, `signAvatar.js`, `signLibrary.js`, `essentialVisionInference.js`, `speechSpeaker.js`, `infantCryNeedClassifier.js`, `vietnameseToneClassifier.js`, `humanoidRig.js`, `acousticEcholocation.js`, `tactileVocoder.js`, `vietnameseCurrencyClassifier.js`, `blind/motion/index.js`, `blind/speech/index.js`, `speechTutor/curriculum/index.js`, `environmentMonitor.js`, `multimodalFusionCoordinator.js`, `aslFingerspellingClassifier.js`, `internationalSignClassifier.js`, `wristCentricNormalizer.js`, `rotationInvariant.js`, `scaleInvariant.js`, `qualityGate{1,2,3,4}.ts`, `qualityGateRunner.ts`, `airflowVisualizer.js`, `retinexEnhancer.js`, `smoothing.js`, `renderWorker.js`.
  - *(Note: `signAvatar.js` has 0 prod imports, though `#signAvatarCanvas` still exists in `app.html:424` / `webglPoolManager.js:60` for `threeAvatarRenderer.js`.)*
- **Accounting discrepancy (`_draft_audit_dead.md:79-82`):** `196 + 2 + 31 = 229`, whereas line 79 states `230` tracked web `src/` files (confirmed `230` tracked `.js/.mjs/.ts/.css` files excluding `src/khkt_signcam/`). After reclassifying `qualityGates.ts` as active, the breakdown is `197 active + 2 zero-ref + 30 non-prod` (plus 1 unaccounted file in the draft's partition).

### 1.4 Unused Exported Symbols (15/20 Sampled) — **15/15 CONFIRMED**
Verified 0 external code matches for all 15 sampled symbols: `unlockAudioContext`, `SharedAudioContextManager` (`src/audio/README.md:9` doc-only), `getEsp32WsTextSender`, `sampleMotionClip`, `applyMotionFrameToRig`, `reorderClauseToVslGloss`, `tabLifecycleManager`, `parseMessage`, `onLanguageChange`, `VSL_TRANSLATION_SCHEMA`, `QUIZ_QUESTIONS`, `classifyHandPointsShape`, `isLegacyPath`, `applyCalibrationCurve`, `parseGeminiLiveVoiceTrigger`.

---

## 2. "78 Unused CSS Classes" Adversarial Verification (All 4 Stylesheets)

Parsed all 4 stylesheets (`index.css`, `brightTheme.css`, `skeuomorphicDoodleTheme.css`, `responsive.css`) and cross-checked every candidate against all **46 dynamic `classList` / `className` / template-literal lines** across `src/` and root HTML.

### 2.1 CRITICAL FALSE POSITIVE — `.font-xl` (`src/styles/index.css:2101`)
- **Draft claim (`_draft_audit_dead.md:198,208`):** Listed `.font-xl (L2079/L2101)` as a "Verified Unused Legacy Selector" and included `font-xl` in the bash `git grep -n -F` 0-match proof.
- **Disproof (Active Accessibility Feature via Template Literal):**
  - `app.html:1671` (and `spa.html:1671`):
    ```html
    <button class="hero-ctrl-btn setting-font-btn tactile-button-3d" data-size="xl">
    ```
  - `src/core/state/DomRegistry.js:44` -> `src/app/ui/globalEventBinder.js:120` -> `src/ui/controllers/SettingsController.js:727-731`:
    ```js
    setFontSize(size) {
      const validSizes = ['sm', 'md', 'lg', 'xl'];
      if (!validSizes.includes(size)) size = 'md';
      validSizes.forEach(s => document.documentElement.classList.remove(`font-${s}`));
      document.documentElement.classList.add(`font-${size}`);
    ```
  - Also restored on boot at `SettingsController.js:873`: `document.documentElement.classList.add(\`font-${savedFontSize}\`);`.
- **Impact if deleted:** Breaks the 20px Extra-Large (`xl`) font-size accessibility toggle in Settings!

### 2.2 DISPUTED — Counting Error ("78" Includes Excluded `.cue-*` & Double-Counts Cross-File Classes)
`_draft_audit_dead.md:17,194` reports **"78 unused classes"**, contradicting its own table at lines 198–201:

| Stylesheet | Total Classes (Verified) | Raw Static Unmatched | Minus Dynamic `.cue-*` | Minus Dynamic `.font-xl` | **True Unused (Per-File)** |
|---|---:|---:|---:|---:|---:|
| `src/styles/index.css` | 336 | 28 | -2 (`.cue-tactileCue`, `.cue-commonMistake`) | **-1 (`.font-xl`)** | **25** |
| `src/ui/themes/brightTheme.css` | 65 | 23 | 0 | 0 | **23** |
| `src/ui/themes/skeuomorphicDoodleTheme.css` | 343 | 24 | -3 (`.cue-breathCue`, `.cue-tactileCue`, `.cue-commonMistake`) | 0 | **21** |
| `src/ui/themes/responsive.css` | **215** *(draft: 216)* | 3 | 0 | 0 | **3** |
| **Per-file `(stylesheet, class)` sum** | 959 | **78** *(draft headline)* | 73 | — | **72** |
| **Deduplicated unique `.class` names** | — | 59 | 56 | -1 | **55** |

- **All 55 remaining unique classes CONFIRMED unused:** Checked every prefix/template pattern (`shield-${`, `doodle-${`, `icon-${`, `card-screw-${`, `nav-${`, `btn-${`, `font-${`).
  - `.font-scaler-label` & `.font-btns-group`: NOT matched by `font-${size}` (only `sm|md|lg|xl` are valid).
  - `.transition-locked`, `.transition-shield-backdrop`, `.transition-shield-card`, `.shield-*` (10 classes): `#modeTransitionShield` (`app.html:40`) has 0 JS references in `src/`, confirming these are orphaned legacy transition-shield styles.
  - `.btn-primary` vs `.signcam-media-perm-btn-primary` (`cameraPermissionFlow.js:167`) and `.nav-item` vs `.sidebar-nav-item` (`DomRegistry.js:21`): verified distinct class tokens; `.btn-primary` and `.nav-item` are genuinely unused.
  - `.card-screw-bl` / `.card-screw-br`: `app.html` only renders `card-screw-tl` and `card-screw-tr` (0 `bl`/`br` in HTML or JS).
  - `.doodle-border`, `.doodle-border-subtle`, `.doodle-sticker-badge`, `.icon-emerald`, `.icon-indigo`: 0 HTML/JS/dynamic references.

### 2.3 DISPUTED (Minor) — Stale CSS Line Numbers in `_draft_audit_dead.md:198-201`
Every cited CSS line number in Section 2.3 is shifted earlier by 4–32 lines vs current HEAD (e.g., `index.css`: `.app-header` is **L157** not L151, `.font-xl` is **L2101 only** — L2079 is `.page-subtitle`, `.transition-locked` is **L3017** not L2985; `brightTheme.css`: `.app-header` is **L117** not L113; `skeuomorphicDoodleTheme.css`: `.btn-primary` is **L176** not L170, `.card-screw-bl` is **L709** not L699; `responsive.css`: `.card-screw-bl/br` is **L608** not L594, `.mobile-nav-badge-hot` is **L837** not L823).

---

## 3. `public/models/` Cross-Check & Reconciliation vs `CLEANUP_INVENTORY.md`

Disk totals **CONFIRMED**: `21` files in `public/models/` = **`72.5533 MB`** + `models/model_registry.json` = `0.0080 MB`. `base.glb` and `base.vrm` are byte-identical (`3,773,916` B, SHA-256 `a1e3b04de97b11de564ce6e53b95f02954a297f0008183ac63a4f5974f6b32d8`).

### 3.1 Contradictions & Hidden Test Breakages Reconciled

`_draft_audit_dead.md:18,253,366` proposes relocating all 8 non-browser-runtime models out of `public/models/` for **27.64 MB** savings. Cross-checking against `CLEANUP_INVENTORY.md`, `pytest`, `vitest`, and `onnx` reveals **3 major contradictions/hazards**:

| Model File | Size (MB) | `_draft_audit_dead.md` | `CLEANUP_INVENTORY.md` | Independent Red-Team Evidence | **Reconciled Action** |
|---|---:|---|---|---|---|
| `public/models/real_vsl_templates.json` | **16.42** | P1 relocate/archive | **PROTECT (DO NOT QUARANTINE)** (`L60-61, L417`) | **Breaks BOTH test suites:** (1) `pytest`: `src/khkt_signcam/tests/test_vsl_v4_phase3.py:229-231` (`assert legacy_path.exists(), "Legacy real_vsl_templates.json must NOT be deleted"`); (2) **Vitest (missed by both drafts!)**: `tests/unit/sign-recognition/realVslTemplates.test.js:16,26,50,67` reads `public/models/real_vsl_templates.json` via `src/data/realVslTemplates.js:32` (**5 tests fail** if moved!). | **RECONCILED -> PROTECT in Phase 2 (`CLEANUP_INVENTORY.md` wins).** To save 16.42 MB in `dist/` & APK without breaking tests, either exclude it from Vite `dist/` copy or refactor both tests + `model_registry.json:61` in a dedicated PR. |
| `public/models/signnet_vsl_fp32.onnx` | **1.05** | P1 relocate/archive | Protected under `public/` | **DISPUTED — Breaks default `pytest`!** `src/khkt_signcam/tests/test_vsl_v4_phase3.py:312-315` runs `ort.InferenceSession("public/models/signnet_vsl_fp32.onnx")`. Also referenced in `train_signnet_v4.py:228,455,525,619`, `finetune_online_vsl.py:739`, `vsl_onnx_exporter.py:32`, `signnet_vsl_manifest.json:85`, `model_registry.json:156`. | **RECONCILED -> PROTECT in Phase 2.** Do NOT move without coordinated Python + manifest + pytest refactor (or exclude from Vite `dist/` build only). |
| `public/models/signnet_int8.onnx` | **0.30** | P1 relocate/archive | Protected under `public/` | **PARTIAL:** Default Vitest/pytest mock it, **but** on-demand E2E suite `tests/e2e_vsl_pipeline/conftest.py:26` (`PUBLIC_SIGNNET_INT8_ONNX`) loads it in `test_tier1_features.py:686`, `test_tier2_boundaries.py:546`, `test_tier3_combinations.py:406`, and `scripts/bench/vsl_dir_a_eval.mjs:1032` loads it directly. | **RECONCILED -> PROTECT in Phase 2;** relocate only with `conftest.py` + `vsl_dir_a_eval.mjs` + `model_registry.json:174` updates. |
| `public/models/signnet2_fp32.onnx.data` | **2.61** | "UNUSED (0 REFS)" alongside `base.glb` | Protected under `public/` | **DISPUTED ("0 REFS" is misleading):** Verified via `onnx.load('public/models/signnet2_fp32.onnx', load_external_data=False)` -> `external_data locations = {'signnet2_fp32.onnx.data'}`! It is NOT an orphan; it is the external weight payload of `signnet2_fp32.onnx`. Deleting `.onnx.data` alone corrupts `signnet2_fp32.onnx`. | **RECONCILED -> Treat as ATOMIC PAIR with `signnet2_fp32.onnx` (`2.63 MB`).** Both have 0 test disk reads (`test_onnx_export_and_quantization.py` uses `tmp_path`); safe to relocate together if updating `vsl_onnx_exporter.py:30`. |
| `public/models/signnet2_fp32.onnx` | **0.02** | P1 relocate/archive | Protected under `public/` | Confirmed 0 JS refs and 0 test disk reads (`test_onnx_export_and_quantization.py:22` writes to `tmp_path`); only `vsl_onnx_exporter.py:30` default path. | Move/archive **atomically with `signnet2_fp32.onnx.data`** (`2.63 MB`). |
| `public/models/avatar/vrm/base.glb` | **3.60** | P1 relocate/archive (0 refs + dup) | Protected under `public/` | **CONFIRMED.** 0 code/test/script refs; byte-identical to `base.vrm`. (Prose mention only in `HO_SO_KHKT_DOT_1.md:135`.) | **Immediately safe candidate** (`3.60 MB`). |
| `public/models/avatar/vrm/base.vrm` | **3.60** | P1 relocate/archive | Protected under `public/` | **CONFIRMED (runtime/tests).** 0 `src/`/`tests/` refs; only offline scripts (`create-vrm-model.mjs`, `download-vrm-model.mjs`, `write-vrm-part1.js`), `release-components.json:51` description, and KHKT docs (`DOT_1:135`, `DOT_2:95`). | **Safe candidate** (`3.60 MB`) once KHKT docs & VRM scripts are reconciled. |
| `public/models/visionnet_int8.onnx` | **0.04** | P1 relocate/archive | Protected under `public/` | **CONFIRMED (runtime/tests).** `essentialVisionInference.test.js` mocks `session` (0 disk reads); only dead `essentialVisionInference.js:56` & `model_registry.json:207`. | **Safe candidate** (`0.04 MB`). |

**Reconciled Savings Reality Check:**
- **Immediately safe without breaking ANY Vitest/pytest test:** `base.glb` (3.60) + `base.vrm` (3.60) + `signnet2_fp32.onnx{,.data}` (2.63) + `visionnet_int8.onnx` (0.04) = **`9.87 MB`** (not `27.64 MB`).
- **Blocked by active tests (`17.77 MB`):** `real_vsl_templates.json` (16.42 MB — pytest + 5 Vitest tests), `signnet_vsl_fp32.onnx` (1.05 MB — pytest), `signnet_int8.onnx` (0.30 MB — E2E pytest + benchmark).
- **Recommended Reconciliation Pattern:** Keep test-asserted files intact in Phase 2 (`CLEANUP_INVENTORY.md` policy). In a later build-optimization PR, either (a) move them to `data/legacy_models/` and update test paths, OR (b) strip non-runtime models from `dist/models/` post-build so `dist/` and Android APK reclaim the full `27.64 MB` without touching `public/models/` test assertions.

---

## 4. HTML Duplicates Verification (Section 4.1) — **CONFIRMED**

- `index.html` (`85,365` B), `app.html` (`143,589` B), `spa.html` (`143,589` B, exact same SHA-256 `8a3bec87...`), `landing.html` (`14,024` B), `app.html.bak` (`115,525` B, untracked & listed in `.gitignore:88`) — **all confirmed**.
- All 4 coupled `spa.html` references (`vite.config.js:61`, `tests/curriculumVideoIntegrity.test.js:279`, `scripts/run-devtools-audit.mjs:95,194`, `scripts/release-components.json:20`) and `landing.html`'s sole manifest ref (`scripts/release-components.json:20`) — **confirmed**.

---

## 5. Q5 ORT WASM Verification (`copy-wasm.mjs` + `vite.config.js` + `onnxRuntime.js`)

### 5.1 Confirmed Facts
- **Footprint:** `public/ort-wasm/` = 8 files (`86.99 MB`), `dist/ort-wasm/` = 8 files (`86.99 MB`), `dist/assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm` = `28.15 MB` duplicate -> **`115.14 MB`** out of `222.07 MB` `dist/` (`51.8%`), mirrored identically into `android/app/src/main/assets/public/`.
- **Root Cause:** `scripts/copy-wasm.mjs:32` copies all 8 `ort-wasm-*` files; `node_modules/onnxruntime-web/package.json:79-82` defaults ESM import to `dist/ort.bundle.min.mjs` (which embeds `new URL("ort-wasm-simd-threaded.jsep.wasm", import.meta.url)`), whereas `onnxruntime-web-use-extern-wasm` resolves to `dist/ort.min.mjs` (which has 0 `new URL("*.wasm")` references and only loads `ort-wasm-simd-threaded.jsep.mjs`).
- **Vite 5 `resolve.conditions` Safety Verified:** Checked `node_modules/vite/dist/node/chunks/dep-BK3b2jBa.js:46644-46667`: Vite 5 merges `resolve.conditions` **additively** (`["production", "development", "module", ...options.conditions]`), so adding `resolve: { conditions: ['onnxruntime-web-use-extern-wasm'] }` will NOT break resolution of other packages.
- **Backlog Verdict:** **CONFIRMED** — Q5 belongs in Backlog behind a 3-target E2E verification gate (`vite dev` + `vite build`/Firebase Hosting + Capacitor Android APK).

### 5.2 Three Missing Technical Hazards / Amendments for Q5 Backlog Ticket
1. **Stage 1 Stale-File Bug (`scripts/copy-wasm.mjs:31-33`):** `copy-wasm.mjs` runs `mkdirSync(ortDst, { recursive: true })` and `cpSync(...)` **without deleting old files in `public/ort-wasm/`**. Merely filtering `ortWanted` to `jsep.{mjs,wasm}` will leave the 6 unused files (`58.79 MB`) stranded on existing developer machines and CI caches unless `copy-wasm.mjs` first removes stale `ort-wasm-*` files (e.g., `rmSync(ortDst, { recursive: true, force: true })` before re-creating).
2. **Stage 2 Dev Pre-Bundler & Proxy Worker URL Hazard (`vite.config.js` + `onnxRuntime.js:17-20` + `ort.min.mjs`):**
   - `ort.min.mjs` still spawns `new Worker(e ?? ve, { type: "module", name: "ort-wasm-proxy-worker" })` (`ve = import.meta.url`) when `ort.env.wasm.proxy = true`. In `vite dev`, Vite's esbuild dep optimizer (`optimizeDeps`) can pre-bundle `onnxruntime-web` differently from Rollup — Stage 2 must explicitly verify `optimizeDeps.exclude: ['onnxruntime-web']` in `vite dev`.
   - Inside `ort.min.mjs`, `wasmPaths = '/ort-wasm/'` (root-relative string) fails `new URL('ort-wasm-simd-threaded.jsep.mjs', '/ort-wasm/')` (`TypeError: Invalid base URL`) and falls back to raw string concatenation `'/ort-wasm/ort-wasm-simd-threaded.jsep.mjs'`. Setting an explicit origin-qualified URL (`new URL('/ort-wasm/', window.location.origin).href`) is cleaner and safer inside `https://localhost` Android WebView Workers.
3. **Missed Stage 3 Opportunity (`+13.99 MB` WASM + `310 KB` JS -> `100.93 MB` Total Savings):**
   - All 4 JS ONNX engines (`audioMelInference.js:58`, `essentialVisionInference.js:68`, `signNetInference.js:319`, `mouthShapeInference.js:55`) configure `executionProviders: ['wasm', 'webgl', 'cpu']` — **none use `'webgpu'`**.
   - Switching `src/core/onnxRuntime.js:10` from `import('onnxruntime-web')` to `import('onnxruntime-web/wasm')` resolves to `ort.wasm.min.mjs` (`52.5 KB` vs `363.0 KB`) and uses `ort-wasm-simd-threaded.wasm` (**`14.16 MB`** instead of `jsep.wasm` **`28.15 MB`**), reclaiming an additional **`13.99 MB`** (total **`100.93 MB`** saved across `dist/` & APK) if the deprecated `'webgl'` fallback is not required.
