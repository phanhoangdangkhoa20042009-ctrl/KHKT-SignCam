# Red-Team Cross-Check Report: `CLEANUP_INVENTORY.md` Sections 3–6

- **Reviewer:** `@rt-cleanup-sub`
- **Date:** 2026-12-14
- **Mode:** READ-ONLY Adversarial Verification (0 repo source/test/script/data files modified, moved, or deleted)
- **Target Audited:** `reports/repo-audit/CLEANUP_INVENTORY.md` — Section 3 (`scripts/`), Section 4 (`reports/`), Section 5 (`tests/`), Section 6 (`data/`)
- **Cross-Check Scope:** All 2,794 non-vendor text files (`src/`, `tests/`, `scripts/`, `proxy/`, `firmware/`, `android/`, `.github/`, `.agents/`, `docs/`, `reports/`, `ai-setup/`, `scratch/`, root `*.md`, `*.html`, `*.json`, `*.config.*`, `pytest.ini`, `.gitignore`), plus live Python `onnx` + `onnxruntime` verification across all 35 `.onnx` files in workspace.

---

## Executive Verdict

`CLEANUP_INVENTORY.md` Sections 3–6 achieve **100% file-enumeration completeness** (0 missed files in `scripts/` [59 flat + 3 subdirs], `reports/` [10 subdirs + 34 root files], and `tests/` [24 root + 2 flat unit tests]), and **all 31 `scripts/` quarantine items, 10 `reports/` quarantine items, and `data/processed/signnet.onnx.data` are genuinely safe to quarantine**.

However, adversarial inspection uncovered **2 P0 blockers (silent production build failure + live test deletion risk)**, **5 missed `__dirname`/`parents[]` depth-shift traps** (including one bug in the inventory's own backlog fix recommendation), **1 hazardous script misclassified as PROTECT**, and **multiple arithmetic/reference omissions** that MUST be fixed before Phase 2 execution.

### Severity Summary

| ID | Sev | Section | Target | Defect Summary |
|---|---|---|---|---|
| **RT-01** | **P0** | §3B | `scripts/copy-wasm.mjs:10` | **MISSED DEPTH-SHIFT + SILENT EXIT(0):** `join(dirname(...), '..')` resolves to `scripts/` when moved to `scripts/build/`; L16 exits `0` without copying ANY MediaPipe/ORT WASM or APK (`prebuild`/`postinstall` silently broken!). |
| **RT-02** | **P0** | §5B | `tests/unit/recognition/` | **FALSE "EMPTY DIR" CLAIM (`CLEANUP_INVENTORY.md:390`):** Listed among "4 empty dirs (0 files each)" — actually contains **2 live, git-tracked Vitest tests** (`normalization/rotationInvariant.test.js`, `scaleInvariant.test.js`). Deleting it destroys live tests! |
| **RT-03** | **P1** | §3B | `scripts/benchmark-3tier-latency.mjs:37` | **MISSED DEPTH-SHIFT:** `const REPO_ROOT = path.resolve(__dirname, '..')` breaks 6 file reads (`L54, 617, 626, 627, 1015, 1016`) when moved to `scripts/bench/`. Inventory only mentioned `../src/` imports. |
| **RT-04** | **P1** | §3B | `scripts/run-devtools-audit.mjs:15` | **MISSED DEPTH-SHIFT + MISSED REFS:** `const ROOT_DIR = path.resolve(__dirname, '..')` breaks 15 repo reads + writes to `scripts/reports/`. Inventory falsely states `0 external refs` (actually 7 refs in 3 docs). |
| **RT-05** | **P1** | §3B | `scripts/create-vrm-model.mjs:16,189` & `download-vrm-model.mjs:15` | **MISSED DEPTH-SHIFT (3 lines):** `path.join(__dirname, '..', 'public', ...)` (duplicated at L16 & L189 in `create-vrm-model.mjs`) writes `base.vrm` into `scripts/public/` when moved to `scripts/data/`. |
| **RT-06** | **P1** | §3B / §7 | `scripts/resize_pwa_icons.py:4` | **OFF-BY-ONE IN INVENTORY'S OWN FIX (`CLEANUP_INVENTORY.md:436`):** Suggests `Path(__file__).resolve().parents[1] / "public"`. After moving to `scripts/data/`, `parents[1]` is `scripts/` — MUST be **`parents[2]`**. |
| **RT-07** | **P1** | §3B | `scripts/install-agent-ecosystem.mjs` | **HAZARD MISCLASSIFIED AS PROTECT:** 4 repo docs explicitly forbid running it (`TUYET DOI KHONG chay`) because it destructively overwrites `~/.gemini/GEMINI.md` and lacks source dirs. Reclassify to **QUARANTINE** (same policy as `write-test.cjs`). |
| **RT-08** | **P2** | §5B | `CLEANUP_INVENTORY.md:359` | **ARITHMETIC & DEPTH OMISSION:** Claims `10 files` have `../src/` imports; actual count is **9 files (22 imports)** — ALL shifting **+2 levels** (`../src/` → `../../../src/` or `@/`), plus **14 `@/` JS files** and **1 Python file**. Plus 2 flat `tests/unit/*.test.js` shift **+1 level** (`../../src/` → `../../../src/`). |
| **RT-09** | **P2** | §3B / §4B | External refs & dual-move coupling | Missed external refs across `README.md` (6 duplicate blocks), `.gitignore`, `BASELINE_STAGE0.md`, `SETUP-MAY-MOI.md`, `CHI_MUC_KIEN_TRUC.md`, `GEMINI.md:60`, `progress.md`, `task_plan.md`, `HO_SO_KHKT_DOT_1.md` (13 lines, not just 3), `.agents/PROJECT_MEMORY.md`, `.agents/workflows/signcam-ml-pipeline.md`. |
| **RT-10** | **P2** | CI | `.github/workflows/ci.yml:1` | **BONUS CI DEFECT:** Line 1 has stray diff header `++ b/.github/workflows/ci.yml` (invalid YAML on GitHub Actions, same corruption pattern as `scripts/install-skills.mjs:1`). |

---

## Section 1 — `scripts/` Verification (Section 3A & 3B)

### 1.1 Completeness Check
- **Actual `scripts/`:** 59 flat files + 3 subdirectories (`__pycache__/`, `bench/`, `esp32_bridge/`).
- **Inventory (`31` QUARANTINE + `28` PROTECT):** Exact 1:1 match (`actual - inv = ∅`, `inv - actual = ∅`, `Q ∩ P = ∅`).

### 1.2 All 31 QUARANTINE Files (`scripts/` — Section 3A)

Full-repo text scan (including stem-only matches and untracked `scratch/` + `reports/`):

| # | File | Active Code/Build/Test/CI Refs | Non-Active / Quarantined Cross-Refs Found | Verdict |
|---:|---|---:|---|---|
| 1–3 | `append-readme.js`, `fix-readme.cjs`, `fix_bom_resistors.py` | 0 | None | **SAFE TO QUARANTINE** |
| 4 | `generate-coverage-matrix.mjs` | 0 | 1 historical report note (`reports/f1/phase-report.md:26`) | **SAFE TO QUARANTINE** |
| 5 | `generate-detector-mapping.mjs` | 0 | 1 historical report note (`reports/f1/phase-report.md:35`) | **SAFE TO QUARANTINE** |
| 6–25 | `generate_full_5000_issues.py` .. `web_app_screen.png` (20 files) | 0 | None (`write-test` stem only matches English prose `"write-tests-first"` in agent docs) | **SAFE TO QUARANTINE** |
| 26 | `web_app_voice_verified.png` | 0 | 2 refs in quarantined `scripts/test_web_voice_and_cam.cjs:35-36` (already noted) | **SAFE TO QUARANTINE** |
| 27–29 | `temp_test.pcm`, `test_out.pcm`, `test_out.wav` | 0 | None | **SAFE TO QUARANTINE** |
| 30 | `test_real_voice.pcm` | 0 | **1 missed ref:** `scratch/capture_crash.py:13` (`open('scripts/test_real_voice.pcm', 'rb')`) — omitted by inventory's `git grep` because `scratch/` is untracked. Since `scratch/` is also quarantined in §2B, still safe. | **SAFE TO QUARANTINE** *(annotate cross-ref)* |
| 31 | `test_sine440.pcm` | 0 | None | **SAFE TO QUARANTINE** |

**Result:** **31/31 verified safe to quarantine.** Zero active runtime, `package.json`, `release-components.json`, `.github/workflows/ci.yml`, `tests/`, or `src/` references.

### 1.3 All 28 PROTECT / MOVE Files (`scripts/` — Section 3B) — Exact Depth-Shift & Reference Matrix

Moving any flat script from `scripts/<file>` (depth 1) to `scripts/<subdir>/<file>` (depth 2) increases directory depth by **+1 level**. Every script below was read and audited line-by-line:

| Current Path | Planned Target | Internal Depth-Shift / Path Traps (**EXACT LINE #s**) | External References (**incl. MISSED by Inventory**) | Risk / Action |
|---|---|---|---|---|
| `scripts/copy-wasm.mjs` | `scripts/build/` | **[P0 MISSED!] L10:** `const root = join(dirname(fileURLToPath(import.meta.url)), '..');` → MUST become `'..', '..'`. **L16 silently `process.exit(0)`** if `src` missing — breaks `npm run build` / `npm ci` without failing! | `package.json:8,13`, `scripts/build-apk.bat:9`, `scripts/build-apk.sh:9`, `src/core/onnxRuntime.js:12` (comment), `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:257,314`, `PROMPT-CLINE-AUTO.md:33`, **MISSED:** `.gitignore:23`, `BASELINE_STAGE0.md:41`, `SETUP-MAY-MOI.md:30`, `.agents/workflows/signcam-ml-pipeline.md:37` | **CRITICAL:** Fix L10 + all callers atomically; verify `public/wasm` + `public/ort-wasm` populated after move. |
| `scripts/build-apk.bat` | `scripts/build/` | **L9:** `call node scripts/copy-wasm.mjs` → update to `scripts/build/copy-wasm.mjs`. Uses CWD-relative `android\gradlew.bat`, `cd android`, `npm run build` (fails if double-clicked from Explorer unless `cd /d "%~dp0..\.."` added). | `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md:246,250` (note hardcoded `file:///d:/Dowload/KHKT/...`), `reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:81` | Update L9 + docs. |
| `scripts/build-apk.sh` | `scripts/build/` | **L9:** `node scripts/copy-wasm.mjs` → update to `scripts/build/copy-wasm.mjs`. CWD-relative `cd android`. | `reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:80` (historical) | Update L9. |
| `scripts/package-release.mjs` | `scripts/build/` | **L20:** `join(root, 'scripts/release-components.json')` → update to `'scripts/build/release-components.json'`. `L19` uses `process.cwd()` (no depth shift, CWD-dependent). `L5-6` usage comment. | `README.md` (**6 duplicate blocks**: `L267-268, 511-512, 756-757, 1000-1001, 1244-1245, 1488-1489`), `ANCHOR.md:10`, `docs/addition-readme.md:185-186`, `docs/plans/github-release-packaging.md:23,38,53,63`, **MISSED:** `.gitignore:97`, `.agents/PROJECT_MEMORY.md:22` | Update L20 + all doc refs. |
| `scripts/verify-release-packages.mjs` | `scripts/build/` | **L13:** `join(root, 'scripts/release-components.json')` → update to `'scripts/build/release-components.json'`. `L11` uses `process.cwd()`. `L44,46` run `npm run build` & `npx vitest run` inside extracted zip. | `README.md` (**6 blocks**: `L271, 515, 760, 1004, 1248, 1492`), `ANCHOR.md:10`, `docs/RELEASE-v2.9.0.md:61`, `docs/addition-readme.md:189`, `docs/plans/github-release-packaging.md:24,42,54,65`, **MISSED:** `HO_SO_KHKT_DOT_1.md:184`, `.agents/PROJECT_MEMORY.md:22` | Update L13 + all doc refs. |
| `scripts/release-components.json` | `scripts/build/` | No depth shift (`L10` includes `"scripts"` directory recursively). Note `L27` excludes `"reports/FULL_5000_SYSTEM_ISSUES.json"` (harmless if quarantined; tidy later). | `scripts/package-release.mjs:20`, `scripts/verify-release-packages.mjs:13`, `docs/plans/github-release-packaging.md:27,59` | Update both JS scripts in lockstep. |
| `scripts/benchmark-100-sentences.mjs` | `scripts/bench/` | **L11-12:** `../src/conversation/vietnameseToSignParser.js` & `../src/avatar/threeAvatarRenderer.js` → **`../../src/...`** (+1 depth). `L899` uses `process.cwd()` (safe from root). | **CRITICAL TEST REF:** `tests/unit/conversation/vsl100SentencesBenchmark.test.js:15` (`'../../../scripts/benchmark-100-sentences.mjs'` → `'../../../scripts/bench/benchmark-100-sentences.mjs'`) | Update L11-12 + unit test L15. |
| `scripts/benchmark-3tier-latency.mjs` | `scripts/bench/` | **L22-33 (12 imports):** `../src/...` → **`../../src/...`** (+1 depth). **[P1 MISSED!] L37:** `const REPO_ROOT = path.resolve(__dirname, '..');` → MUST become `'../..'`! Used by `L54, 617, 626, 627, 1015, 1016` (`cameraManager.js`, `inferenceLoopController.js`, `main.js`, `oneEuroFilter.ts`, `frameQualityChecker.ts`). | `src/camera/README.md:13`, `src/vision/README.md:24`, `src/vision/filters/README.md:16`, **MISSED:** `CHI_MUC_KIEN_TRUC.md:138,168` | Update 12 imports + **L37 `REPO_ROOT`** + docs. |
| `scripts/calibrate-robot-vs-human.mjs` | `scripts/bench/` | **L19:** `../src/avatar/threeAvatarRenderer.js` → **`../../src/avatar/threeAvatarRenderer.js`** (+1 depth). `L21` uses `process.cwd()` (safe from root). | 0 external refs | Update L19. |
| `scripts/coverage-matrix.mjs` | `scripts/bench/` | **L2-3:** `../src/data/defaultDataset.js` & `../src/domains/sign-recognition/signNetInference.js` → **`../../src/...`** (+1 depth). **L42:** `writeFileSync('reports/phase1-coverage-matrix.md', ...)` (CWD-relative; coupled to §4B archiving `reports/phase1-coverage-matrix.md` → `reports/archive/`). | `docs/plans/2026-11-11-signcam-7-loi.md:36` | Update L2-3 + align L42 with §4B. |
| `scripts/blind-coco-matrix.mjs` | `scripts/bench/` | `L2-3`: CWD-relative `readFileSync('src/...')` (no `__dirname` shift, fails if run outside repo root). **L32:** `writeFileSync('reports/phase5-coco-matrix.md', ...)` (coupled to §4B archive move). | **MISSED:** `reports/phase5-blind-detector.md:4` (historical) | Align L32 with §4B; optionally anchor to `import.meta.url`. |
| `scripts/web_viewer.py` | **KEEP at `scripts/`** | `L14`: `Path(__file__).resolve().parent.parent` (staying at `scripts/`, so unchanged). | 13 refs across `ANCHOR.md`, `CHI_MUC_KIEN_TRUC.md`, `HO_SO_KHKT_DOT_1.md`, `PROJECT_MEMORY.md`, `RELEASE-v2.9.0.md`, `esp32_bridge/README.md` | **CONFIRMED KEEP IN PLACE.** |
| `scripts/decode_mp3_to_pcm.cjs` | `scripts/esp32_bridge/` | **L57:** `const out = process.argv[3] \|\| 'scripts/temp_speech.pcm';` → update fallback to `os.tmpdir()` so CLI runs don't re-create repo-tracked PCM. | `scripts/esp32_bridge/audio_streamer.py:5,74,78` (`Path("scripts/decode_mp3_to_pcm.cjs")` → `Path(__file__).resolve().parent / "decode_mp3_to_pcm.cjs"`) | Update `audio_streamer.py:78` + `L57`. |
| `scripts/temp_speech.pcm` | `scripts/esp32_bridge/` *(refactor → tmpdir)* | Binary fixture (37.5 KB). | `scripts/esp32_bridge/audio_streamer.py:77`, `scripts/decode_mp3_to_pcm.cjs:57` | Refactor both to `tempfile.gettempdir()` / `os.tmpdir()` before removing/quarantining. |
| `scripts/capture_boot_log.py` | `scripts/hardware/` | **L16:** `LOGS_DIR = "logs"` (CWD-relative; **cross-section trap:** if `logs/` moves to `docs/hardware/logs/` per §2C, update L16 too!). `L5` usage comment. | 0 external refs | Keep CWD note + sync if `logs/` moves. |
| `scripts/generate_vietnamese_font.py` | `scripts/hardware/` | `L54`: `os.path.abspath("firmware/include/vietnamese_font.h")` (CWD-relative; safe from repo root). | 0 external refs | Safe if invoked from repo root (recommend `Path(__file__).resolve().parents[2]`). |
| `scripts/health_check.py` | `scripts/hardware/` | Zero path ops (`L4` usage comment only). | 0 external refs | Safe to move. |
| `scripts/play_pcm_to_esp32.py` | `scripts/hardware/` | **L8:** `PCM_FILE = 'scripts/test_sample.pcm'` → MUST update to `Path(__file__).resolve().parent / 'test_sample.pcm'` (or `'scripts/hardware/test_sample.pcm'`). | 0 external refs | Update L8 when moving with `test_sample.pcm`. |
| `scripts/test_iot_hardware.py` | `scripts/hardware/` | `L24`: `OUTPUT_IMG = "circuit_diagrams/esp32s3_capture_com11.jpg"` (CWD-relative; safe from repo root). | 0 external refs | Safe if invoked from repo root. |
| `scripts/test_sample.pcm` | `scripts/hardware/` | Binary fixture (174.75 KB). | `scripts/play_pcm_to_esp32.py:8` (+ quarantined `scripts/test_tts_generator.cjs:56-57`) | Move with `play_pcm_to_esp32.py`. |
| `scripts/install-agent-ecosystem.mjs` | `scripts/ops/` **[MISCLASSIFIED!]** | `L6, L247`: **Overwrites `~/.gemini/GEMINI.md`!** `L17, L50`: reads nonexistent `mattpocock_extracted/...` & `google_extracted/...`. | `PROMPT-CLINE-AUTO.md:27` ("TUYET DOI KHONG chay"), `SETUP-MAY-MOI.md:21`, `ai-setup/gemini-global/README.md:20`, `docs/plans/GEMINI-RUN-PLAN-PHASE6.md:73`, `reports/phaseS-skills.md:8,49` | **[P1 RECLASSIFY → QUARANTINE]** Hazardous deprecated script; do NOT keep in active `scripts/ops/`. |
| `scripts/install-skills.mjs` | `scripts/ops/` | **L1:** stray `++ b/scripts/install-skills.mjs` syntax error (already in backlog). `L11`: `process.cwd()` (no depth shift). | `AGENTS.md:100`, `docs/SECURITY.md:7`, `docs/SKILLS.md:37` | Fix L1 + update 3 doc refs. |
| `scripts/run-devtools-audit.mjs` | `scripts/ops/` | **[P1 MISSED!] L15:** `const ROOT_DIR = path.resolve(__dirname, '..');` → MUST become `'../..'`! Breaks 15 reads (`L62..194`) + `L212` `reportsDir`. Also `L237-238` writes `reports/DEVTOOLS_AUDIT_REPORT.md` & `reports/audit-results.json` (coupled to §4B archive!). | **INVENTORY FALSELY SAID `0 external refs`!** Actual: `DEVTOOLS_AUTOMATION_PLAN.md:23,35,332,335,338`, `PLAN.md:223`, `reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:87` | **CRITICAL:** Fix L15 + align L237-238 with §4B + update docs. |
| `scripts/stitch_helper.js` | `scripts/ops/` | `L10`: hardcoded `C:\Users\ADMIN\.gemini\config\skills` (no depth shift, machine-specific). | 0 external refs | Safe to move (backlog: use `os.homedir()`). |
| `scripts/verify-setup.ps1` | `scripts/ops/` | **L6:** `$root = Split-Path -Parent $PSScriptRoot` → MUST become `Split-Path -Parent (Split-Path -Parent $PSScriptRoot)` (caught by inventory!). Note `L36,38` run `npx vitest run` & `pytest src/khkt_signcam/` in CWD (not `$root`). | `PROMPT-CLINE-AUTO.md:40`, `docs/plans/GEMINI-FIX-PLAN-PHASE6-V2.md:49`, `docs/plans/GEMINI-RUN-PLAN-PHASE6.md:49`, **MISSED:** `SETUP-MAY-MOI.md:39` | Fix L6 + `Push-Location $root` + update 4 docs. |
| `scripts/create-vrm-model.mjs` | `scripts/data/` | **[P1 MISSED!] L16 AND L189 (DUPLICATE!):** `path.join(__dirname, '..', 'public', 'models', 'avatar', 'vrm')` → MUST change **BOTH** L16 and L189 to `'..', '..'`. | 0 external refs | Fix BOTH L16 and L189! |
| `scripts/download-vrm-model.mjs` | `scripts/data/` | **[P1 MISSED!] L15:** `path.join(__dirname, '..', 'public', 'models', 'avatar', 'vrm')` → MUST change to `'..', '..'`. | 0 external refs | Fix L15! |
| `scripts/resize_pwa_icons.py` | `scripts/data/` | **L4:** hardcoded `r'd:\Dowload\KHKT\public'`. **[P1 TRAP in `CLEANUP_INVENTORY.md:436`]:** Inventory's suggested fix `Path(__file__).resolve().parents[1] / "public"` is **WRONG** once moved to `scripts/data/` — MUST be **`parents[2]`**! | 0 external refs | Fix L4 using **`parents[2]`**. |

**Existing subdirectories verified (`scripts/bench/`, `scripts/esp32_bridge/`):**
- `scripts/bench/vsl_dir_b_eval.mjs:34` already uses `path.resolve(__dirname, '../..')` — safe.
- `scripts/esp32_bridge/gemini_token_proxy.py:55` already uses `Path(__file__).resolve().parents[2]` — safe.
- `scripts/esp32_bridge/audio_streamer.py:77-78` references flat `scripts/temp_speech.pcm` and `scripts/decode_mp3_to_pcm.cjs` — captured above.

---

## Section 2 — `tests/` Verification (Section 5A & 5B)

### 2.1 Runner & Subdirectory Integrity
- `tests/e2e_vsl_pipeline/` (101 Python tests): **CONFIRMED SAFE** — Vitest (`vite.config.js:84-86`) matches only JS/TS files; default `pytest` (`pytest.ini:3`, `testpaths = src/khkt_signcam/tests`) never collects it.
- **[P0 DEFECT — RT-02] `tests/unit/recognition/` is NOT empty!**
  - `CLEANUP_INVENTORY.md:390` states: *"4 empty directories exist under `tests/unit/` (`corrNet/`, `gloss/`, `recognition/`, `robot3d/` — 0 files each; untracked empty dirs)."*
  - Verified live via Python `rglob('*')` and `git ls-files`:
    - `tests/unit/corrNet/` → 0 items (truly empty, untracked)
    - `tests/unit/gloss/` → 0 items (truly empty, untracked)
    - `tests/unit/robot3d/` → 0 items (truly empty, untracked)
    - **`tests/unit/recognition/` → CONTAINS 2 GIT-TRACKED VITEST TESTS:**
      - `tests/unit/recognition/normalization/rotationInvariant.test.js`
      - `tests/unit/recognition/normalization/scaleInvariant.test.js`
  - **Action:** Remove `recognition/` from the empty-dir list immediately; **DO NOT DELETE `tests/unit/recognition/`**.
- All planned target `tests/unit/<domain>/` directories (`avatar`, `audio`, `blind-assist`, `camera`, `curriculum`, `learning`, `sign-recognition`, `speech-tutor`) **already exist** in the repo.

### 2.2 Complete Audit of ALL 24 Root Test Files + 2 Flat `tests/unit/` Files

**Correction to `CLEANUP_INVENTORY.md:359`:** The prose says *"10 files have `../src/` relative imports; 14 files use `@/` alias or `fs.readFileSync`"*. Actual verified split across the **24 root test files**:
- **9 JS files** have relative `../src/` imports (**22 import statements total**) — ALL 9 move from `tests/` (depth 1) to `tests/unit/<domain>/` (depth 3) = **+2 levels shift** (`'../src/...'` → `'../../../src/...'`, or better: convert to `'@/...'` alias defined at `vite.config.js:77`).
- **14 JS files** use `@/` alias exclusively (0 relative imports); 6 of those also call CWD-relative `readFileSync('app.html' | 'src/...' | path.resolve(process.cwd(), ...))` (0 depth shift when Vitest runs from repo root).
- **1 Python file** (`tests/test_esp32_bridge_token_proxy.py`) uses `from scripts.esp32_bridge...` (relies on `pytest.ini:2` `pythonpath = .`), kept in place.
- **0 of 26 files** use `__dirname`, `__filename`, `import.meta.url`, `fileURLToPath`, or `./fixtures/`.

#### Exact Depth-Shift Table (9 Root Tests [+2 levels] + 2 Flat Unit Tests [+1 level])

| # | Current Path | Planned Target | Depth Shift | Exact Line(s) & Relative Imports Requiring Update | External Doc/Report Refs |
|---:|---|---|:---:|---|---|
| 1 | `tests/blindUxPro.test.js` | `tests/unit/blind-assist/` | **+2** (`../` → `../../../` or `@/`) | L8: `../src/blind/ux/index.js` | `CHI_MUC_KIEN_TRUC.md:141` |
| 2 | `tests/breathingPacer.test.js` | `tests/unit/speech-tutor/` | **+2** | L6: `../src/speechTutor/pedagogy/index.js` | None |
| 3 | `tests/cameraManagerHotspot.test.js` | `tests/unit/camera/` | **+2** | L9: `../src/camera/cameraManager.js` | `reports/vsl-v4/p2_p4_loop.md:111,117` (historical log) |
| 4 | `tests/geminiLiveClient.test.js` | `tests/unit/blind-assist/` | **+2** | L8: `../src/blind/gemini-live/liveClient.js`<br>L9: `../src/blind/gemini-live/promptBuilder.js`<br>L15: `../src/blind/gemini-live/audioBridge.js` | None |
| 5 | `tests/geminiLiveVoiceFlow.test.js` | `tests/unit/blind-assist/` | **+2** | L7: `../src/blind/gemini-live/voiceFlow.js`<br>L13: `../src/blind/gemini-live/index.js` | None |
| 6 | `tests/gestureEvaluatorCalibration.test.js` | `tests/unit/sign-recognition/` | **+2** | L20: `../src/speechTutor/gestureEvaluator.js`<br>L25: `../src/speechTutor/scoring/handKinematics.js`<br>L26: `../src/speechTutor/scoring/lessonGestureProfiles.js`<br>L27: `../src/data/signCurriculum.js`<br>L28: `../src/data/curriculum/vslCorpusLessons.js`<br>L29: `../src/data/curriculum/vslCurriculumMaster.js` | `.agents/PROJECT_MEMORY.md:193` |
| 7 | `tests/mouth3dRenderer.test.js` | `tests/unit/speech-tutor/` | **+2** | L15: `../src/speechTutor/mouth3d/mouth3dRenderer.js` | `CHI_MUC_KIEN_TRUC.md:140` |
| 8 | `tests/speechPedagogyRewards.test.js` | `tests/unit/speech-tutor/` | **+2** | L7: `../src/speechTutor/pedagogy/index.js`<br>L13: `../src/speechTutor/gamification/index.js` | None |
| 9 | `tests/vslLearningHub.test.js` | `tests/unit/learning/` | **+2** | L12: `../src/learning/progress/index.js`<br>L17: `../src/learning/coach/index.js`<br>L18: `../src/data/signCurriculum.js`<br>L19: `../src/speechTutor/speechCurriculum.js`<br>L20: `../src/speechTutor/curriculum/extendedLessons.js` | None |
| 10 | `tests/unit/gestureEvaluatorHandGuide.test.js` | `tests/unit/sign-recognition/` | **+1** (`../../` → `../../../` or `@/`) | L2: `../../src/speechTutor/gestureEvaluator.js` | `reports/phase3-robot.md:46` |
| 11 | `tests/unit/gestureEvaluatorHonesty.test.js` | `tests/unit/sign-recognition/` | **+1** | L2: `../../src/speechTutor/gestureEvaluator.js` | `HO_SO_KHKT_DOT_1.md:181`, `progress.md:8`, `reports/phase0-repro-7-loi.md:38`, `reports/phase2-gesture-scoring.md:4` |

#### Remaining 15 Root Test Files (Zero Relative Import Depth Shift — Verified)

| Files | Import / FS Pattern Verified | External Refs to Note |
|---|---|---|
| `blindEnvironmentScheduler.test.js`, `egoMotionGuard.test.js`, `lipSyncPlayer.test.js`, `signAvatarSpeed.test.js`, `speechCurriculumExtended.test.js`, `speechScorerPerf.test.js`, `vietnameseLipSync.test.js`, `voiceGovernor.test.js` (8 files) | `@/` alias only; 0 `readFileSync`; 0 relative paths | `CHI_MUC_KIEN_TRUC.md:141` (`blindEnvironmentScheduler`) |
| `blindFocusModeIntegration.test.js` (`L505-507`), `curriculumVideoIntegrity.test.js` (`L30,32,280,295`), `learningUxIntegration.test.js` (`L474-475` + `vi.mock('@/...')`), `realisticMouthRenderer.test.js` (`L289-290` + `vi.mock('@/...')`), `speechMouthIntegration.test.js` (`L300-302`), `uxUpgradesIntegration.test.js` (`L550-551` + `vi.mock('@/...')`) (6 files) | `@/` alias + CWD-relative `readFileSync('app.html' \| 'src/...')` or `process.cwd()` — **safe at any depth when run from repo root** | `CHI_MUC_KIEN_TRUC.md:137,140,141`, `BACKLOG.md:105,109`, `.agents/PROJECT_MEMORY.md:192` |
| `test_esp32_bridge_token_proxy.py` (1 Python file) | `from scripts.esp32_bridge...` (uses `pytest.ini:2` `pythonpath = .`); stays at `tests/` | `ANCHOR.md:5`, `reports/vsl-v4/FINAL.md:59`, `reports/vsl-v4/p6_playwright_verify.md:14` |

---

## Section 3 — `data/processed/signnet.onnx.data` & `reports/` Protection Verification (Sections 4 & 6)

### 3.1 `data/processed/signnet.onnx.data` — CONFIRMED TRULY ORPHANED

Re-verified via 3 independent checks:
1. **All 35 `.onnx` files in workspace scanned with `onnx.load(..., load_external_data=False)`:**
   - `data/processed/signnet.onnx` (1,169,059 B): `external_locs = set()` (100% self-contained).
   - **ONLY** `signnet2_fp32.onnx` (in `public/models/` & `android/.../models/`) uses external data (`{'signnet2_fp32.onnx.data'}`) — and `signnet2_fp32.onnx.data` is untouched & protected.
   - Zero `.onnx` models anywhere reference `signnet.onnx.data`.
2. **Isolated standalone ONNX Runtime inference check:** Copied `data/processed/signnet.onnx` alone (WITHOUT `signnet.onnx.data`) into a fresh temporary directory; ran `onnx.checker.check_model()` + `onnxruntime.InferenceSession(..., providers=['CPUExecutionProvider'])` → **PASS** (`inputs=[('landmarks', ['batch_size', 35, 162], 'tensor(float)')]`, `outputs=[('logits', ['batch_size', 161])]`).
3. **Full-repo text grep (`2,794` files):** `signnet.onnx.data` → **0 hits**.
- **Verdict:** **SAFE TO QUARANTINE.** Also confirmed `public/models/real_vsl_templates.json` and `data/backups/*` (4 `.bak` files) are properly protected per `src/khkt_signcam/tests/test_vsl_v4_phase3.py:227-231, 291-299`.

### 3.2 `reports/` Protection, Archive, and Quarantine Verification (Section 4)

- **Completeness:** All 10 subdirs and 34 root files accounted for (`0` missing, `0` extra).
- **Protected in place (§4A) — VERIFIED CORRECT:**
  - `reports/figures/` (15 files, 9.33 MB): Hard dependency verified in `tests/unit/ui-utils/ccdsStructure.test.js:52-60` (`schematic`, `bright_theme`, `>= 9` files), `index.html:1811,2015`, `HO_SO_KHKT_DOT_1.md:92,95,141,145,146`, `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md:140`, `docs/hardware_schematic_bom.md:8`. **MUST STAY IN PLACE.**
  - `reports/vsl-v4/` (24 files, 0.34 MB): Active milestone record with **35 references** across `BACKLOG.md:139`, `.agents/PROJECT_MEMORY.md:185`, `STATE.json`, `FINAL.md`, `phase0..6.md`, `p5_app_streamer.md`. **MUST STAY IN PLACE.**
  - `reports/report_figures/` (8 files: `fig1`–`fig7` + `fig2b`): Clean KHKT poster/report figures. **PROTECTED.**
  - `reports/baseline-avatar.png` & `reports/baseline-learn.png`: Verified output paths in `tests/e2e/spike-fps-headed.spec.ts:54` & `:31`. **MUST STAY IN PLACE.**
- **Quarantine (§4C — 10 entries, 32 files, 18.30 MB) — VERIFIED SAFE:**
  - All 10 entries have **0 active runtime/test/build refs**.
  - Minor omission in inventory's 0-ref table: `reports/playwright_simple_cam.png` and `reports/playwright_simple_video.png` are referenced in `scratch/check_cam_playwright.cjs:28,34` (missed because `scratch/` is untracked; safe because `scratch/` is quarantined in §2B).
  - Note: `.gitignore:90` and `scripts/release-components.json:27` still mention `reports/FULL_5000_SYSTEM_ISSUES.json` (harmless ignore/exclude rules; tidy optionally).
- **Archive Moves (§4B — 5 subdirs + 23 files → `reports/archive/`) — MISSED REFERENCES TO UPDATE:**
  - Inventory cited `HO_SO_KHKT_DOT_1.md:127,141-142` and `docs/plans/`, **but missed:**
    1. `HO_SO_KHKT_DOT_1.md` also cites `reports/f2/`, `reports/f3/`, `reports/phase*.md` on lines **`93, 94, 95, 98, 99, 113, 115, 116, 179, 181`**!
    2. **`GEMINI.md:60`** cites `reports/phaseS-skills.md`!
    3. **`progress.md`** cites **13** `reports/phase*.md` paths (`L4, 11, 19, 20, 21, 23, 25, 26, 27, 28, 34, 38, 45, 46, 47, 48, 49`)!
    4. **`task_plan.md:9-10`** cites `reports/phase0-repro-7-loi.md` and `reports/phase2-gesture-scoring.md`!
    5. **`DEVTOOLS_AUTOMATION_PLAN.md:346`** cites `reports/DEVTOOLS_AUDIT_REPORT.md` & `reports/audit-results.json`!
    6. **Active script writers:** `scripts/run-devtools-audit.mjs:212,237-238`, `scripts/coverage-matrix.mjs:42`, and `scripts/blind-coco-matrix.mjs:32` all write directly to `reports/<filename>` — if run after archiving without updating their output paths, they will recreate duplicate root files.

---

## Pre-Execution Checklist for Phase 2 (Required Fixes Before Moving Anything)

1. **[BLOCKER — P0]** Fix `scripts/copy-wasm.mjs:10` (`'..' → '..', '..'`) in the **same commit** as moving it to `scripts/build/copy-wasm.mjs` and updating `package.json:8,13`, `build-apk.bat:9`, `build-apk.sh:9`. Verify `public/wasm` & `public/ort-wasm` files are actually written (do NOT trust exit code 0 alone!).
2. **[BLOCKER — P0]** Remove `tests/unit/recognition/` from the empty-directory cleanup list (`CLEANUP_INVENTORY.md:390`) — only delete `corrNet/`, `gloss/`, `robot3d/`.
3. **[P1]** Apply all 5 missed depth-shift fixes when reorganizing `scripts/`:
   - `scripts/benchmark-3tier-latency.mjs:37` (`'..' → '../..'`) + L22-33 (`../src/ → ../../src/`)
   - `scripts/run-devtools-audit.mjs:15` (`'..' → '../..'`) + update 7 doc refs
   - `scripts/create-vrm-model.mjs:16` **AND `:189`** (`'..' → '..', '..'`)
   - `scripts/download-vrm-model.mjs:15` (`'..' → '..', '..'`)
   - `scripts/resize_pwa_icons.py:4` (`Path(__file__).resolve().parents[2] / "public"`, **NOT `parents[1]`**)
4. **[P1]** Reclassify `scripts/install-agent-ecosystem.mjs` from `PROTECT` (`scripts/ops/`) to `QUARANTINE` (destructive global `GEMINI.md` overwrite; explicitly banned in 4 docs).
5. **[P2]** For the 9 root tests (+2 levels) and 2 flat unit tests (+1 level), prefer converting all 24 relative `../src/` / `../../src/` imports directly to `@/` alias (immune to future directory depth changes), then run `npm run test` (expect `1104/1104` PASS).
6. **[P2]** Fix `.github/workflows/ci.yml:1` stray `++ b/.github/workflows/ci.yml` header (alongside `scripts/install-skills.mjs:1`) so CI YAML parses cleanly.
