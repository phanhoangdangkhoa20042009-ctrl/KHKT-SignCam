# Phase 0 Cleanup Inventory — KHKT-SignCam

- **Generated:** 2026-12-14 (Phase 0 — READ-ONLY audit; **0 files moved, quarantined, or deleted**)
- **Owner:** `@ra-p0-cleanup-inv`
- **Target Branch:** `chore/repo-restructure-2026-12`
- **Canonical Reference-Check Scope:** `src/ tests/ scripts/ proxy/ firmware/ android/ *.html *.json *.config.* .github/ docs/`
- **Standard 0-Ref Proof Command Template (Windows PowerShell 5.1 / Git Bash):**
  ```powershell
  git grep -n -F "<pattern>" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"
  # Expected: exit code 1 (0 matches).
  # Note: root MANIFEST.json is an auto-generated historical file-hash snapshot (stale since v2.9 pre-overhaul)
  # and is excluded via ':!MANIFEST.json'; it will be regenerated in Phase 5.
  ```

---

## Executive Summary & Bucket Totals

Every item audited across Repo Root, `scripts/`, `reports/`, `tests/`, `data/`, and Cache Directories is classified into strictly **ONE** of three buckets:

| Bucket | Policy | Entries | Files | Total Size (Bytes) | Total Size (MB) |
|---|---|---:|---:|---:|---:|
| **DELETE** | **ONLY** regenerable caches (`__pycache__/`, `.pytest_cache/`, `test-results/`) — nothing else | 22 dirs | 134 | 58,065,339 | **55.38 MB** |
| **QUARANTINE** | Move reversibly to `archive/cleanup-2026-12/<old-path>` with `CLEANUP_MANIFEST.md` + `MOVE_LOG.csv` + `restore.ps1` | 96 entries | 129 | 28,271,253 | **26.96 MB** |
| **PROTECT** | Keep intact (or apply planned structured move with explicit reference updates) — excludes `.git/`, `node_modules/`, `.venv/` (1,366.39 MB), `dist/` (222.07 MB) | All remaining | 5,336 | 2,379,369,157 | **2,269.14 MB** |
| **TOTAL (Audited Workspace)** | Excl. `.git/`, `node_modules/`, `.venv/`, `dist/` | — | **5,599** | **2,465,705,749** | **2,351.48 MB** |

### Quarantine Breakdown by Area

| Area | Entries | Files | Size (Bytes) | Size (MB) |
|---|---:|---:|---:|---:|
| Repo Root — Files | 46 | 46 | 5,131,737 | 4.89 MB |
| Repo Root — Directories | 8 | 19 | 1,739,953 | 1.66 MB |
| `scripts/` (flat one-off scripts & ad-hoc media) | 31 | 31 | 1,054,700 | 1.01 MB |
| `reports/` (synthetic dumps & unreferenced screenshots) | 10 | 32 | 19,184,539 | 18.30 MB |
| `data/` (1 verified orphaned external ONNX sidecar only) | 1 | 1 | 1,160,324 | 1.11 MB |
| **QUARANTINE TOTAL** | **96** | **129** | **28,271,253** | **26.96 MB** |

### Repo Root Before / After Projection

| Metric | Before (Current) | After Phase 2 DELETE + QUARANTINE | After Planned Structured Moves (Phase 2) | Notes |
|---|---:|---:|---:|---|
| **Root Files** | **93** | **47** (-46 quarantined) | **30** (-17 moved to `docs/`) | Drops to **29** if root `profile.png` is deduplicated after `index.html:1950` switches to `/profile.png` |
| **Root Directories** | **40** | **30** (-2 cache dirs, -8 quarantined) | **29** (-1 `'tài liệu camera/'` -> `docs/hardware/camera-reference/`) | Drops to **28** if `logs/` moves to `docs/hardware/logs/` with `HO_SO_KHKT_DOT_1.md:142` update |
| **Total Root Entries** | **133** | **77** | **59** | Clean, navigable KHKT repository root |

### Critical Protection Findings (Verified Before Any Move)

1. **`profile.png` (1.20 MB, root) — MUST PROTECT (DO NOT QUARANTINE YET):**
   - `index.html:1950` uses `<img src="./profile.png" alt="Tác giả KhoaPhan" onerror="this.onerror=null; this.src='./profiile.png';" ... />`.
   - Vite resolves relative `./profile.png` against the **repo root** at build time and bundles it into `dist/assets/profile-CgFUaM26.png` (`1,254,511` bytes).
   - Byte-identical copies already exist at `public/profile.png` (`1,254,511` B), `public/profiile.png` (`1,254,511` B — typo duplicate), and `public/favicon.ico` (`1,254,511` B).
   - **Safe dedup path:** Change `index.html:1950` from `./profile.png` to `/profile.png` (and remove the typo `onerror` fallback + `public/profiile.png`), fix `scripts/resize_pwa_icons.py:4` hardcoded `d:\Dowload\KHKT\public`, verify `npm run build`, and *only then* quarantine root `profile.png`.
2. **`reports/figures/` (9.33 MB, 15 files) — MUST PROTECT IN PLACE:**
   - Asserted directly by `tests/unit/ui-utils/ccdsStructure.test.js:52-60` (requires `schematic`, `bright_theme`, `>= 9` files).
   - Referenced directly by `index.html:1811` & `index.html:2015` (`/reports/figures/signcam_hardware_schematic_1791087338539.jpg`) and `HO_SO_KHKT_DOT_1.md:141,146`.
3. **KHKT Submission Evidence Citations (`HO_SO_KHKT_DOT_1.md:124-147`) — MUST PROTECT:**
   - `logs/boot_20261119_182822.txt` is explicitly cited at `HO_SO_KHKT_DOT_1.md:142`.
   - `tft_live_check.jpg` & `firmware_tft_cam_verify.jpg` are explicitly cited at `HO_SO_KHKT_DOT_1.md:145` (classified **PROTECT** with planned structured move to `docs/hardware/verification-photos/` + doc citation update, rather than QUARANTINE).
4. **`public/models/real_vsl_templates.json` (16.42 MB) & `data/backups/` (2.89 MB) — MUST PROTECT:**
   - `src/khkt_signcam/tests/test_vsl_v4_phase3.py:227-231` (`test_clean_templates_exist_compact_and_legacy_preserved`) explicitly asserts `assert legacy_path.exists(), "Legacy real_vsl_templates.json must NOT be deleted"`.
   - `src/khkt_signcam/tests/test_vsl_v4_phase3.py:291-298` (`test_model_backups_exist`) explicitly asserts all 4 files in `data/backups/`, and `src/khkt_signcam/ml/train_signnet_v4.py:224,521` reads `data/backups/signnet_vsl_int8.onnx.bak`.
5. **`scripts/decode_mp3_to_pcm.cjs` & `scripts/temp_speech.pcm` — MUST PROTECT:**
   - `scripts/esp32_bridge/audio_streamer.py:77-78` invokes `Path("scripts/decode_mp3_to_pcm.cjs")` and reads/writes `Path("scripts/temp_speech.pcm")` at runtime.
6. **`tests/e2e_vsl_pipeline/` (101 Python ML E2E tests) — VERIFIED NOT ACCIDENTALLY RUN:**
   - Neither Vitest (`vite.config.js:84-86`, JS/TS glob only) nor default `pytest` (`pytest.ini:3`, `testpaths = src/khkt_signcam/tests`) executes `tests/e2e_vsl_pipeline/` accidentally. Classified **PROTECT**.

---

## 1. DELETE Bucket — Regenerable Caches ONLY (22 dirs, 134 files, 55.38 MB)

**Policy:** ONLY `__pycache__/`, `.pytest_cache/`, and `test-results/` are permitted in `DELETE`. All 22 directories are `untracked` and covered by `.gitignore` (`__pycache__`, `.pytest_cache`, `test-results` verified present in `.gitignore`).

| # | Path | Files | Size (KB) | Size (MB) | Git Status | Regenerable By |
|---:|---|---:|---:|---:|---|---|
| 1 | `.pytest_cache/` | 5 | 30.0 KB | 0.03 MB | untracked | `pytest` |
| 2 | `test-results/` | 7 | 54,433.7 KB | 53.16 MB | untracked | `npx playwright test` |
| 3 | `android/app/build/test-results/` | 8 | 1.1 KB | 0.00 MB | untracked | `gradlew test` (inside Gradle `build/`) |
| 4 | `firmware/__pycache__/` | 2 | 25.0 KB | 0.02 MB | untracked | Python bytecode |
| 5 | `scripts/__pycache__/` | 1 | 1.8 KB | 0.00 MB | untracked | Python bytecode |
| 6 | `scripts/esp32_bridge/__pycache__/` | 6 | 77.7 KB | 0.08 MB | untracked | Python bytecode |
| 7 | `src/khkt_signcam/__pycache__/` | 2 | 1.4 KB | 0.00 MB | untracked | Python bytecode |
| 8 | `src/khkt_signcam/benchmarks/__pycache__/` | 1 | 6.8 KB | 0.01 MB | untracked | Python bytecode |
| 9 | `src/khkt_signcam/data/__pycache__/` | 8 | 293.3 KB | 0.29 MB | untracked | Python bytecode |
| 10 | `src/khkt_signcam/features/__pycache__/` | 2 | 6.3 KB | 0.01 MB | untracked | Python bytecode |
| 11 | `src/khkt_signcam/ml/__pycache__/` | 7 | 160.7 KB | 0.16 MB | untracked | Python bytecode |
| 12 | `src/khkt_signcam/ml/datasets/__pycache__/` | 2 | 4.4 KB | 0.00 MB | untracked | Python bytecode |
| 13 | `src/khkt_signcam/ml/lightning/__pycache__/` | 3 | 7.2 KB | 0.01 MB | untracked | Python bytecode |
| 14 | `src/khkt_signcam/ml/models/__pycache__/` | 3 | 7.5 KB | 0.01 MB | untracked | Python bytecode |
| 15 | `src/khkt_signcam/models/__pycache__/` | 20 | 246.4 KB | 0.24 MB | untracked | Python bytecode |
| 16 | `src/khkt_signcam/models/dual_engine/__pycache__/` | 4 | 37.3 KB | 0.04 MB | untracked | Python bytecode |
| 17 | `src/khkt_signcam/models/ontology/__pycache__/` | 7 | 42.1 KB | 0.04 MB | untracked | Python bytecode |
| 18 | `src/khkt_signcam/tests/__pycache__/` | 33 | 703.3 KB | 0.69 MB | untracked | Python bytecode |
| 19 | `src/khkt_signcam/utils/__pycache__/` | 1 | 0.2 KB | 0.00 MB | untracked | Python bytecode |
| 20 | `src/khkt_signcam/video/__pycache__/` | 2 | 17.6 KB | 0.02 MB | untracked | Python bytecode |
| 21 | `tests/__pycache__/` | 1 | 66.2 KB | 0.06 MB | untracked | Python bytecode |
| 22 | `tests/e2e_vsl_pipeline/__pycache__/` | 9 | 534.3 KB | 0.52 MB | untracked | Python bytecode |
| **Total** | **22 cache directories** | **134** | **56,704.4 KB** | **55.38 MB** | **100% untracked** | All auto-regenerated on test run |

---

## 2. Repo Root Full Inventory (All 93 Files + 40 Directories)

### 2A. Repo Root Files — QUARANTINE (46 files, 4.89 MB)

All 46 files below move to `archive/cleanup-2026-12/<filename>`. **44/46** returned `exit=1` (exact 0 matches) under the canonical `git grep` command; the **2** files with 1 historical prose/comment mention (`ESP32S3_SHT30_Mist_ST7735.ino`, `cam_usb_viewer.py`) have **0 active runtime/build/test references** and are explicitly annotated.

| # | Path | Size | Git Status | Reason | Exact 0-Ref Grep Command (Verified) |
|---:|---|---:|---|---|---|
| 1 | `add_all_letters_main.py` | 1.77 KB (0.00 MB) | tracked | One-off legacy script that edited `src/data/signLibrary.js` (now modularized) | `git grep -n -F "add_all_letters_main.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 2 | `add_letters_part1.py` | 4.15 KB (0.00 MB) | tracked | One-off letter pose injection part 1 for legacy `signLibrary.js` | `git grep -n -F "add_letters_part1.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 3 | `add_letters_part2.py` | 5.20 KB (0.01 MB) | tracked | One-off letter pose injection part 2 for legacy `signLibrary.js` | `git grep -n -F "add_letters_part2.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 4 | `add_letters_v4.py` | 3.81 KB (0.00 MB) | tracked | One-off letter pose injection v4 for legacy `signLibrary.js` | `git grep -n -F "add_letters_v4.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 5 | `check_entries.py` | 0.70 KB (0.00 MB) | tracked | One-off regex inspector with hardcoded `c:/Users/ADMIN/.../signLibrary.js` | `git grep -n -F "check_entries.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 6 | `check_format.py` | 0.29 KB (0.00 MB) | tracked | One-off format inspector with hardcoded `signLibrary.js` path | `git grep -n -F "check_format.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 7 | `check_letter_a.py` | 0.28 KB (0.00 MB) | tracked | One-off debug check for `letter_a` in `signLibrary.js` | `git grep -n -F "check_letter_a.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 8 | `count_poses.py` | 0.39 KB (0.00 MB) | tracked | One-off pose counter for legacy `signLibrary.js` | `git grep -n -F "count_poses.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 9 | `debug_braces.py` | 1.10 KB (0.00 MB) | tracked | One-off brace matcher for legacy `signLibrary.js` | `git grep -n -F "debug_braces.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 10 | `debug_entries.py` | 0.26 KB (0.00 MB) | tracked | One-off entry debugger for legacy `signLibrary.js` | `git grep -n -F "debug_entries.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 11 | `debug_entries2.py` | 0.44 KB (0.00 MB) | tracked | One-off entry debugger v2 for legacy `signLibrary.js` | `git grep -n -F "debug_entries2.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 12 | `find_pos.py` | 0.42 KB (0.00 MB) | tracked | One-off string offset finder for legacy `signLibrary.js` | `git grep -n -F "find_pos.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 13 | `fix_ending.py` | 1.13 KB (0.00 MB) | tracked | One-off trailing-brace patch for legacy `signLibrary.js` | `git grep -n -F "fix_ending.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 14 | `fix_letter_braces.py` | 1.36 KB (0.00 MB) | tracked | One-off letter brace patch for legacy `signLibrary.js` | `git grep -n -F "fix_letter_braces.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 15 | `fix_sign_library.py` | 1.07 KB (0.00 MB) | tracked | One-off syntax patch for legacy `signLibrary.js` | `git grep -n -F "fix_sign_library.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 16 | `fix_syntax.py` | 2.03 KB (0.00 MB) | tracked | One-off JS syntax patch for legacy `signLibrary.js` | `git grep -n -F "fix_syntax.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 17 | `insert_letters_e_z_part1.py` | 2.70 KB (0.00 MB) | tracked | One-off E–K letter inserter for legacy `signLibrary.js` | `git grep -n -F "insert_letters_e_z_part1.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 18 | `insert_letters_e_z_part2.py` | 5.70 KB (0.01 MB) | tracked | One-off L–Z letter inserter for legacy `signLibrary.js` | `git grep -n -F "insert_letters_e_z_part2.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 19 | `list_poses.py` | 0.27 KB (0.00 MB) | tracked | One-off pose key lister for legacy `signLibrary.js` | `git grep -n -F "list_poses.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 20 | `rebuild_sign_library.py` | 2.07 KB (0.00 MB) | tracked | One-off rebuilder for legacy `signLibrary.js` | `git grep -n -F "rebuild_sign_library.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 21 | `restore_missing_letters.py` | 3.42 KB (0.00 MB) | tracked | One-off E–K restorer for legacy `signLibrary.js` | `git grep -n -F "restore_missing_letters.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 22 | `test_find.py` | 0.42 KB (0.00 MB) | tracked | One-off regex test snippet for `signLibrary.js` | `git grep -n -F "test_find.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 23 | `verify_insert.py` | 0.41 KB (0.00 MB) | tracked | One-off insertion verifier for legacy `signLibrary.js` | `git grep -n -F "verify_insert.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 24 | `app.html.bak` | 112.82 KB (0.11 MB) | untracked | Stale pre-Mobile-UX backup of `app.html` (115 KB vs live 143 KB) | `git grep -n -F "app.html.bak" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 25 | `signLibrary_backup.js` | 38.56 KB (0.04 MB) | tracked | Superseded backup of `signLibrary.js` (also exists in `archive/legacy_pre_overhaul/`) | `git grep -n -F "signLibrary_backup.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 26 | `write_signlib.js` | 0.00 KB (0.00 MB) | tracked | Empty 0-byte leftover scratch file | `git grep -n -F "write_signlib.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 27 | `firmware_step5021_main.cpp` | 21.55 KB (0.02 MB) | tracked | Old firmware snapshot at root; official stable backup lives in `firmware/backups/` | `git grep -n -F "firmware_step5021_main.cpp" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 28 | `ESP32S3_SHT30_Mist_ST7735.ino` | 5.15 KB (0.01 MB) | tracked | Unrelated project sketch ("Máy phun sương SHT30", per `docs/hardware/tft_pinmap_LOCKED.md:1`) | `git grep -n -F "ESP32S3_SHT30_Mist_ST7735.ino" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → 0 active refs (1 comment-only mention in `firmware/backups/main_working_20261119_all4devices.cpp:77`) |
| 29 | `cam_usb_viewer.py` | 3.22 KB (0.00 MB) | tracked | Superseded legacy USB camera viewer (replaced by `scripts/web_viewer.py` + `scripts/esp32_bridge/`) | `git grep -n -F "cam_usb_viewer.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → 0 active refs (1 historical doc prose mention in `docs/PLAN_TEST_CAMERA_USB.md:24`) |
| 30 | `web_usb_streamer.py` | 17.48 KB (0.02 MB) | tracked | Superseded legacy USB web streamer (replaced by `scripts/web_viewer.py` + `scripts/esp32_bridge/`) | `git grep -n -F "web_usb_streamer.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 31 | `debug_actual.txt` | 0.71 KB (0.00 MB) | tracked | Ad-hoc JS snippet dump from debugging `_initHeroAvatarWorkspace()` | `git grep -n -F "debug_actual.txt" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 32 | `exact_actual.txt` | 0.81 KB (0.00 MB) | tracked | Ad-hoc JS snippet dump from debugging `_initHeroAvatarWorkspace()` | `git grep -n -F "exact_actual.txt" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 33 | `file_list.txt` | 46.65 KB (0.05 MB) | tracked | Stale PowerShell `FullName` directory dump | `git grep -n -F "file_list.txt" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 34 | `PLAN_DETAILED.md` | 0.06 KB (0.00 MB) | tracked | Empty 61-byte placeholder (`"PLAN_DETAILED.md placeholder - file creation in progress"`) | `git grep -n -F "PLAN_DETAILED.md" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 35 | `implementation_plan.md` | 8.07 KB (0.01 MB) | tracked | Old ad-hoc implementation plan from early MediaPipe Quality Gates session | `git grep -n -F "implementation_plan.md" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 36 | `test_snap.jpg` | 7.98 KB (0.01 MB) | untracked | Ad-hoc OV2640 camera test snapshot | `git grep -n -F "test_snap.jpg" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 37 | `test_snap_live.jpg` | 17.75 KB (0.02 MB) | untracked | Ad-hoc OV2640 live test snapshot | `git grep -n -F "test_snap_live.jpg" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 38 | `tracking_check_2.png` | 137.25 KB (0.13 MB) | untracked | Ad-hoc tracking debug screenshot (also duplicated in `reports/phase4-screenshots/`) | `git grep -n -F "tracking_check_2.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 39 | `tracking_check_3.png` | 678.09 KB (0.66 MB) | untracked | Ad-hoc tracking debug screenshot (also duplicated in `reports/phase4-screenshots/`) | `git grep -n -F "tracking_check_3.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 40 | `r2-06-khiem-thi-contrast.png` | 526.68 KB (0.51 MB) | untracked | Ad-hoc R2 visual check screenshot | `git grep -n -F "r2-06-khiem-thi-contrast.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 41 | `r2-07-settings-mod07-mod08.png` | 429.62 KB (0.42 MB) | untracked | Ad-hoc R2 visual check screenshot | `git grep -n -F "r2-07-settings-mod07-mod08.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 42 | `r2-09b-mobile-dich-pov.png` | 252.82 KB (0.25 MB) | untracked | Ad-hoc R2 visual check screenshot | `git grep -n -F "r2-09b-mobile-dich-pov.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 43 | `r3-02-robot-question.png` | 706.33 KB (0.69 MB) | untracked | Ad-hoc R3 robot visual check screenshot | `git grep -n -F "r3-02-robot-question.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 44 | `r3-03-robot-negation.png` | 705.07 KB (0.69 MB) | untracked | Ad-hoc R3 robot visual check screenshot | `git grep -n -F "r3-03-robot-negation.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 45 | `r3-04-hoc-ky-hieu.png` | 697.22 KB (0.68 MB) | untracked | Ad-hoc R3 learn-mode visual check screenshot | `git grep -n -F "r3-04-hoc-ky-hieu.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 46 | `r3-05-mobile-robot-390x844.png` | 558.19 KB (0.55 MB) | untracked | Ad-hoc R3 mobile visual check screenshot | `git grep -n -F "r3-05-mobile-robot-390x844.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |

### 2B. Repo Root Directories — QUARANTINE (8 dirs, 19 files, 1.66 MB)

All 8 experimental/scratch directories move to `archive/cleanup-2026-12/<dir>/`.

| # | Path | Files | Size | Git Status | Reason | Exact 0-Ref Grep Command (Verified) |
|---:|---|---:|---:|---|---|---|
| 1 | `arduino_gpio_test/` | 1 | 0.79 KB (0.00 MB) | tracked | Experimental Arduino GPIO test sketch | `git grep -n -F "arduino_gpio_test" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 2 | `arduino_tft_test/` | 2 | 5.15 KB (0.01 MB) | tracked | Experimental Arduino TFT sketch for non-SignCam SHT30 mist-maker board | `git grep -n -F "arduino_tft_test" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → 0 active refs (1 historical prose note in `docs/hardware/tft_pinmap_LOCKED.md:8`) |
| 3 | `arduino_tft_test_softspi/` | 1 | 1.32 KB (0.00 MB) | tracked | Experimental Software-SPI TFT probe sketch | `git grep -n -F "arduino_tft_test_softspi" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 4 | `build_cam/` | 3 | 984.94 KB (0.96 MB) | tracked | Compiled `.bin` output of `arduino_tft_test.ino` | `git grep -n -F "build_cam" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 5 | `compile_full_codefix/` | 1 | 5.15 KB (0.01 MB) | tracked | Duplicate copy of non-SignCam `ESP32S3_SHT30_Mist_ST7735.ino` | `git grep -n -F "compile_full_codefix" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 6 | `esp32_cam_stream/` | 1 | 4.43 KB (0.00 MB) | tracked | Experimental standalone Arduino camera stream sketch (superseded by `firmware/src/main.cpp`) | `git grep -n -F "esp32_cam_stream" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 7 | `test_board_moi/` | 8 | 693.79 KB (0.68 MB) | tracked | Experimental board bring-up sketches & `.bin` dumps (marked wrong pinmap in `tft_1.54_pinmap_note.md:15`) | `git grep -n -F "test_board_moi" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → 0 active refs (1 historical prose note in `docs/hardware/tft_1.54_pinmap_note.md:15`) |
| 8 | `scratch/` | 2 | 3.61 KB (0.00 MB) | untracked | Ad-hoc scratch scripts (`capture_crash.py`, `check_cam_playwright.cjs`) | `git grep -n -F "scratch/" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |

### 2C. Repo Root Files & Directories — PROTECT (47 Files + 30 Directories)

#### Root Files Staying at Root (30 files)

| Category | Files | Status / Notes |
|---|---|---|
| **Web Entry Points (4)** | `index.html`, `app.html`, `spa.html`, `landing.html` | `index/app/spa.html` are Vite `rollupOptions.input`; `landing.html` is listed in `scripts/release-components.json:20`. |
| **Build, Test, & Platform Configs (14)** | `.env.example`, `.firebaserc`, `.gitignore`, `capacitor.config.json`, `firebase.json`, `jsconfig.json`, `package.json`, `package-lock.json`, `playwright.calibration.config.ts`, `playwright.config.ts`, `playwright.prod.config.ts`, `pytest.ini`, `tsconfig.typecheck.json`, `vite.config.js` | Active tooling entry configs; MUST stay at root. |
| **Agent & Project Root Docs (10)** | `AGENTS.md`, `ANCHOR.md`, `BACKLOG.md`, `BASELINE_STAGE0.md`, `CLAUDE.md`, `GEMINI.md`, `PROMPT-CLINE-AUTO.md`, `README.md`, `progress.md`, `task_plan.md` | `BASELINE_STAGE0.md` kept at root because 16 references exist across `.agents/workflows/`, `.agents/templates/`, `README.md`, `docs/plans/`. |
| **Manifest & Bundled Image (2)** | `MANIFEST.json`, `profile.png` | `MANIFEST.json` referenced by `scripts/verify-setup.ps1:14` & `PROMPT-CLINE-AUTO.md:13` (regenerate in Phase 5). `profile.png` bundled by `index.html:1950` (`./profile.png`) — DO NOT move until `index.html:1950` switches to `/profile.png`. |

#### Protected Root Items with Planned Structured Moves (17 Files + 1 Directory — Phase 2)

| Current Path | Size | Git Status | Planned Destination | Reference Updates Required (Before/With Move) |
|---|---:|---|---|---|
| `HO_SO_KHKT_DOT_1.docx` | 30.06 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_1.docx` | 0 code refs |
| `HO_SO_KHKT_DOT_1.md` | 54.80 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_1.md` | 0 code refs (keep internal repo-relative paths updated if referenced docs move) |
| `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.docx` | 22.77 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.docx` | 0 code refs |
| `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md` | 38.10 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md` | 0 code refs |
| `HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.docx` | 8.89 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.docx` | 0 code refs |
| `HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.md` | 14.99 KB | tracked | `docs/khkt-submission/HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.md` | 0 code refs |
| `kịch-bản-1.docx` | 20.61 KB | untracked | `docs/khkt-submission/kịch-bản-1.docx` | 0 code refs (update `MANIFEST.json` in Phase 5) |
| `tài liệu camera/` (6 files) | 4.96 MB | untracked | `docs/hardware/camera-reference/` | 0 code refs (update `MANIFEST.json` in Phase 5; preserves OV2640 datasheet & lens specs without spaces/accents in path) |
| `dev_kit_ESP32_ver2.pdf` | 908.44 KB | tracked | `docs/hardware/dev_kit_ESP32_ver2.pdf` | Update `docs/PLAN_TEST_CAMERA_REAL_COLOR.md:41` |
| `tft_live_check.jpg` | 31.12 KB | untracked | `docs/hardware/verification-photos/tft_live_check.jpg` | Update `HO_SO_KHKT_DOT_1.md:145` |
| `firmware_tft_cam_verify.jpg` | 28.56 KB | untracked | `docs/hardware/verification-photos/firmware_tft_cam_verify.jpg` | Update `HO_SO_KHKT_DOT_1.md:145` |
| `[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành - SÁCH SCAN (Trần Thị Thiệp Cb).pdf` | 223.09 MB | untracked | **Keep at root** *(or move to `docs/references/` + add to `.gitignore`)* | If moved: update `src/khkt_signcam/models/extract_textbook_pages.py:15`, `docs/ML_TEXTBOOK_CURRICULUM_LEARNING_PLAN.md:3`, `docs/plans/PLAN_ML_TEXTBOOK_VSL_TRANSLATION.md:5,71` |
| `CHI_MUC_KIEN_TRUC.md` | 23.69 KB | tracked | `docs/architecture/CHI_MUC_KIEN_TRUC.md` | 0 refs |
| `BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md` | 30.48 KB | tracked | `docs/archive/BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md` | Historical note only (`reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:92`) |
| `DEVTOOLS_AUTOMATION_PLAN.md` | 27.43 KB | tracked | `docs/archive/DEVTOOLS_AUTOMATION_PLAN.md` | Historical note only (`reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:92`) |
| `PLAN.md` | 23.11 KB | tracked | `docs/archive/PLAN.md` | Update mentions in `docs/hardware/tft_pinmap_LOCKED.md:4`, `progress.md:35`, comments in `TabLifecycleManager.js:4` & `tabLifecycleManager.test.js:5` |
| `findings.md` | 3.18 KB | tracked | `docs/archive/findings.md` | Update `progress.md:18` |
| `SETUP-MAY-MOI.md` | 2.84 KB | tracked | `docs/SETUP-MAY-MOI.md` *(or keep at root)* | If moved: update `PROMPT-CLINE-AUTO.md:13` |

#### Root Directories — PROTECT (30 directories)

- **Agent & IDE Infrastructure (8):** `.agents/`, `.claude/`, `.cline/`, `.firebase/`, `.gemini/`, `.git/`, `.github/`, `.vscode/`
- **Core Source, Tests & Tooling (10):** `src/`, `tests/`, `scripts/`, `proxy/`, `firmware/` (incl. `firmware/backups/`), `android/`, `docs/`, `notebooks/`, `public/` (incl. `public/models/`, `public/wasm/`, `public/ort-wasm/`), `models/` (incl. `models/model_registry.json`)
- **Protected Data, Releases, Hardware & Archives (9):** `data/`, `apk/`, `release/`, `circuit_diagrams/`, `reports/`, `archive/` (existing `legacy_pre_overhaul/` + future `cleanup-2026-12/`), `ai-setup/` (referenced by `PROMPT-CLINE-AUTO.md:13,24-26` & `SETUP-MAY-MOI.md:18-19`), `logs/` (cited by `HO_SO_KHKT_DOT_1.md:142` — keep or move to `docs/hardware/logs/` with doc update), `tài liệu camera/` (planned move -> `docs/hardware/camera-reference/`)
- **Generated/Env Dirs (3, gitignored):** `.venv/`, `node_modules/`, `dist/`

---

## 3. `scripts/` Full Inventory (59 Flat Files + 3 Subdirectories)

*(Note: `scripts/__pycache__/` and `scripts/esp32_bridge/__pycache__/` are in Section 1 **DELETE**.)*

### 3A. `scripts/` — QUARANTINE (31 files, 1.01 MB)

All 31 files move to `archive/cleanup-2026-12/scripts/<filename>`. **30/31** returned `exit=1` (0 matches); the 1 remaining file (`scripts/web_app_voice_verified.png`) is referenced **only** by `scripts/test_web_voice_and_cam.cjs`, which is itself quarantined below.

| # | Path | Size | Git Status | Reason | Exact 0-Ref Grep Command (Verified) |
|---:|---|---:|---|---|---|
| 1 | `scripts/append-readme.js` | 0.43 KB | tracked | One-off README appender with hardcoded `C:/Users/ADMIN/...` | `git grep -n -F "append-readme.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/append-readme.js"` → `exit 1 (0)` |
| 2 | `scripts/fix-readme.cjs` | 0.43 KB | tracked | Byte-identical duplicate of `scripts/append-readme.js` | `git grep -n -F "fix-readme.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/fix-readme.cjs"` → `exit 1 (0)` |
| 3 | `scripts/fix_bom_resistors.py` | 0.58 KB | tracked | One-off BOM patch with hardcoded `d:\Dowload\KHKT\...` | `git grep -n -F "fix_bom_resistors.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/fix_bom_resistors.py"` → `exit 1 (0)` |
| 4 | `scripts/generate-coverage-matrix.mjs` | 2.23 KB | tracked | Superseded by `scripts/coverage-matrix.mjs`; hardcoded `d:/Dowload/KHKT` | `git grep -n -F "generate-coverage-matrix.mjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/generate-coverage-matrix.mjs"` → `exit 1 (0)` |
| 5 | `scripts/generate-detector-mapping.mjs` | 2.50 KB | tracked | One-off F1 generator with hardcoded `d:/Dowload/KHKT` | `git grep -n -F "generate-detector-mapping.mjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/generate-detector-mapping.mjs"` → `exit 1 (0)` |
| 6 | `scripts/generate_full_5000_issues.py` | 12.27 KB | tracked | One-off synthetic 5,000-issue generator | `git grep -n -F "generate_full_5000_issues.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/generate_full_5000_issues.py"` → `exit 1 (0)` |
| 7 | `scripts/do_login.mjs` | 0.65 KB | tracked | One-off interactive Firebase login helper | `git grep -n -F "do_login.mjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/do_login.mjs"` → `exit 1 (0)` |
| 8 | `scripts/open_firebase_auth.mjs` | 3.72 KB | tracked | One-off interactive Firebase auth browser opener | `git grep -n -F "open_firebase_auth.mjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/open_firebase_auth.mjs"` → `exit 1 (0)` |
| 9 | `scripts/inspect_live_app.cjs` | 1.80 KB | tracked | One-off Playwright live app inspection script | `git grep -n -F "inspect_live_app.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/inspect_live_app.cjs"` → `exit 1 (0)` |
| 10 | `scripts/test_laptop_cam.cjs` | 1.98 KB | tracked | One-off Playwright laptop camera probe | `git grep -n -F "test_laptop_cam.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_laptop_cam.cjs"` → `exit 1 (0)` |
| 11 | `scripts/test_tts_generator.cjs` | 2.44 KB | tracked | One-off Playwright TTS generator test (superseded by `decode_mp3_to_pcm.cjs`) | `git grep -n -F "test_tts_generator.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_tts_generator.cjs"` → `exit 1 (0)` |
| 12 | `scripts/test_web_view.cjs` | 1.51 KB | tracked | One-off Playwright ESP32 web viewer screenshot script | `git grep -n -F "test_web_view.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_web_view.cjs"` → `exit 1 (0)` |
| 13 | `scripts/test_web_voice_and_cam.cjs` | 1.56 KB | tracked | One-off Playwright voice+camera screenshot script | `git grep -n -F "test_web_voice_and_cam.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_web_voice_and_cam.cjs"` → `exit 1 (0)` |
| 14 | `scripts/recover_bom_encoding.py` | 0.70 KB | tracked | One-off UTF-8 recovery v1 with hardcoded `d:\Dowload\KHKT\...` | `git grep -n -F "recover_bom_encoding.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/recover_bom_encoding.py"` → `exit 1 (0)` |
| 15 | `scripts/recover_bom_encoding_v2.py` | 1.36 KB | tracked | One-off UTF-8 recovery v2 with hardcoded `d:\Dowload\KHKT\...` | `git grep -n -F "recover_bom_encoding_v2.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/recover_bom_encoding_v2.py"` → `exit 1 (0)` |
| 16 | `scripts/recover_bom_encoding_write.py` | 0.90 KB | tracked | One-off UTF-8 recovery writer with hardcoded `d:\Dowload\KHKT\...` | `git grep -n -F "recover_bom_encoding_write.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/recover_bom_encoding_write.py"` → `exit 1 (0)` |
| 17 | `scripts/read_boot.py` | 0.41 KB | tracked | One-off serial reader superseded by `scripts/capture_boot_log.py` | `git grep -n -F "read_boot.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/read_boot.py"` → `exit 1 (0)` |
| 18 | `scripts/read_boot_log.py` | 0.42 KB | tracked | Duplicate serial reader superseded by `scripts/capture_boot_log.py` | `git grep -n -F "read_boot_log.py" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/read_boot_log.py"` → `exit 1 (0)` |
| 19 | `scripts/write-test.cjs` | 0.12 KB | tracked | **Hazard:** scratch file that overwrites `src/avatar/VRMAvatarEngine.js` with `'// test'` | `git grep -n -F "write-test.cjs" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/write-test.cjs"` → `exit 1 (0)` |
| 20 | `scripts/write-test.js` | 0.12 KB | tracked | **Hazard:** duplicate of `write-test.cjs` | `git grep -n -F "write-test.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/write-test.js"` → `exit 1 (0)` |
| 21 | `scripts/write-vrm-part1.js` | 5.00 KB | tracked | One-off VRM source generator scratch script | `git grep -n -F "write-vrm-part1.js" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/write-vrm-part1.js"` → `exit 1 (0)` |
| 22 | `scripts/live_snap.jpg` | 12.80 KB | untracked | Ad-hoc camera snapshot inside `scripts/` | `git grep -n -F "live_snap.jpg" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 23 | `scripts/live_test.jpg` | 13.08 KB | untracked | Ad-hoc camera snapshot inside `scripts/` | `git grep -n -F "live_test.jpg" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 24 | `scripts/test_snap_now.jpg` | 17.49 KB | untracked | Ad-hoc camera snapshot inside `scripts/` | `git grep -n -F "test_snap_now.jpg" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 25 | `scripts/web_app_screen.png` | 234.54 KB | tracked | Ad-hoc Playwright debug screenshot | `git grep -n -F "web_app_screen.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 26 | `scripts/web_app_voice_verified.png` | 432.41 KB | tracked | Output screenshot of quarantined `scripts/test_web_voice_and_cam.cjs` | `git grep -n -F "web_app_voice_verified.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_web_voice_and_cam.cjs"` → `exit 1 (0)` (0 refs outside quarantined script) |
| 27 | `scripts/temp_test.pcm` | 35.25 KB | tracked | Ad-hoc temporary raw PCM test dump | `git grep -n -F "temp_test.pcm" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 28 | `scripts/test_out.pcm` | 35.25 KB | tracked | Ad-hoc raw PCM output dump | `git grep -n -F "test_out.pcm" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 29 | `scripts/test_out.wav` | 35.29 KB | tracked | Ad-hoc WAV output dump | `git grep -n -F "test_out.wav" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 30 | `scripts/test_real_voice.pcm` | 110.25 KB | tracked | Ad-hoc raw PCM voice sample | `git grep -n -F "test_real_voice.pcm" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 31 | `scripts/test_sine440.pcm` | 62.50 KB | tracked | Ad-hoc 440Hz sine test PCM dump | `git grep -n -F "test_sine440.pcm" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |

### 3B. `scripts/` — PROTECT & Target Subfolder Mapping (28 Flat Files + 2 Active Subdirs)

| Target Subfolder | Current Path | Size | Git Status | Reference Updates Required If Moved |
|---|---|---:|---|---|
| `scripts/build/` | `scripts/copy-wasm.mjs` | 3.01 KB | tracked | `package.json:8,13`, `scripts/build-apk.bat`, `scripts/build-apk.sh`, `src/core/onnxRuntime.js` (comment), `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md`, `PROMPT-CLINE-AUTO.md` |
| `scripts/build/` | `scripts/build-apk.bat` | 1.61 KB | tracked | `docs/MASTER_SYSTEM_INTEGRATION_PLAYBOOK.md` |
| `scripts/build/` | `scripts/build-apk.sh` | 0.65 KB | tracked | 0 external refs (update internal `scripts/copy-wasm.mjs` path) |
| `scripts/build/` | `scripts/package-release.mjs` | 5.69 KB | tracked | `README.md`, `ANCHOR.md`, `docs/addition-readme.md`, `docs/plans/github-release-packaging.md` |
| `scripts/build/` | `scripts/verify-release-packages.mjs` | 4.71 KB | tracked | `README.md`, `ANCHOR.md`, `docs/RELEASE-v2.9.0.md`, `docs/addition-readme.md`, `docs/plans/github-release-packaging.md` |
| `scripts/build/` | `scripts/release-components.json` | 2.74 KB | tracked | `scripts/package-release.mjs`, `scripts/verify-release-packages.mjs`, `docs/plans/github-release-packaging.md` |
| `scripts/bench/` *(existing)* | `scripts/bench/live_latency.mjs`, `vsl_dir_a_eval.mjs`, `vsl_dir_b_eval.mjs` | 94.18 KB | tracked | Already in `scripts/bench/` — keep in place |
| `scripts/bench/` | `scripts/benchmark-100-sentences.mjs` | 28.13 KB | tracked | **Must update** `tests/unit/conversation/vsl100SentencesBenchmark.test.js` + internal relative imports (`../src/` -> `../../src/`) |
| `scripts/bench/` | `scripts/benchmark-3tier-latency.mjs` | 48.67 KB | tracked | `src/camera/README.md`, `src/vision/README.md`, `src/vision/filters/README.md` + internal relative imports |
| `scripts/bench/` | `scripts/calibrate-robot-vs-human.mjs` | 21.00 KB | tracked | Internal relative imports (`../src/` -> `../../src/`) |
| `scripts/bench/` | `scripts/coverage-matrix.mjs` | 2.67 KB | tracked | `docs/plans/2026-11-11-signcam-7-loi.md` + internal relative imports |
| `scripts/bench/` | `scripts/blind-coco-matrix.mjs` | 2.77 KB | tracked | Verify CWD-relative `src/` paths |
| `scripts/esp32_bridge/` *(existing)* | `scripts/esp32_bridge/{__init__,audio_streamer,cli,gemini_token_proxy,http_handlers,serial_transport}.py`, `dashboard.html`, `README.md` | 73.38 KB | tracked | Active Python package — keep in place (`__pycache__/` in DELETE) |
| `scripts/` *(shim — KEEP)* | `scripts/web_viewer.py` | 1.79 KB | tracked | **Keep at `scripts/web_viewer.py`** as documented backward-compatible CLI shim (`ANCHOR.md`, `HO_SO_KHKT_DOT_1.md:132`, `docs/RELEASE-v2.9.0.md`, `scripts/esp32_bridge/README.md`) |
| `scripts/esp32_bridge/` | `scripts/decode_mp3_to_pcm.cjs` | 2.42 KB | tracked | **Must update** `scripts/esp32_bridge/audio_streamer.py:78` (`Path("scripts/decode_mp3_to_pcm.cjs")`) |
| `scripts/esp32_bridge/` | `scripts/temp_speech.pcm` | 37.50 KB | tracked | **Runtime path** in `scripts/esp32_bridge/audio_streamer.py:77` & `decode_mp3_to_pcm.cjs` — refactor to `tempfile.gettempdir()` in Phase 2, then untrack/quarantine |
| `scripts/hardware/` | `scripts/capture_boot_log.py` | 1.99 KB | tracked | 0 external refs |
| `scripts/hardware/` | `scripts/generate_vietnamese_font.py` | 6.44 KB | tracked | Verify CWD-relative `firmware/include/vietnamese_font.h` path |
| `scripts/hardware/` | `scripts/health_check.py` | 4.92 KB | tracked | 0 external refs |
| `scripts/hardware/` | `scripts/play_pcm_to_esp32.py` | 1.88 KB | tracked | Update default `scripts/test_sample.pcm` path if moved |
| `scripts/hardware/` | `scripts/test_iot_hardware.py` | 6.89 KB | tracked | 0 external refs |
| `scripts/hardware/` | `scripts/test_sample.pcm` | 174.75 KB | tracked | Fixture referenced by `scripts/play_pcm_to_esp32.py` — keep with `play_pcm_to_esp32.py` |
| `scripts/ops/` | `scripts/install-agent-ecosystem.mjs` | 15.97 KB | tracked | `PROMPT-CLINE-AUTO.md`, `docs/plans/GEMINI-RUN-PLAN-PHASE6.md` |
| `scripts/ops/` | `scripts/install-skills.mjs` | 12.31 KB | tracked | `AGENTS.md`, `docs/SECURITY.md`, `docs/SKILLS.md` *(Backlog bug: line 1 has stray `++ b/scripts/install-skills.mjs`)* |
| `scripts/ops/` | `scripts/run-devtools-audit.mjs` | 12.96 KB | tracked | 0 external refs |
| `scripts/ops/` | `scripts/stitch_helper.js` | 6.48 KB | tracked | 0 external refs |
| `scripts/ops/` | `scripts/verify-setup.ps1` | 1.61 KB | tracked | `PROMPT-CLINE-AUTO.md`, `docs/plans/GEMINI-*.md`; update `$root = Split-Path -Parent $PSScriptRoot` (adds 1 level!) |
| `scripts/data/` | `scripts/create-vrm-model.mjs` | 5.92 KB | tracked | 0 external refs |
| `scripts/data/` | `scripts/download-vrm-model.mjs` | 3.66 KB | tracked | 0 external refs |
| `scripts/data/` | `scripts/resize_pwa_icons.py` | 0.70 KB | tracked | 0 external refs *(Backlog bug: line 4 hardcodes `d:\Dowload\KHKT\public`)* |

---

## 4. `reports/` Full Inventory (10 Subdirs + 34 Root Files)

### 4A. `reports/` — PROTECT (Keep in Place — Active / Referenced)

| Path | Files | Size | Git Status | Why Protected in Place |
|---|---:|---:|---|---|
| `reports/vsl-v4/` | 24 | 352.85 KB (0.34 MB) | tracked | Active VSL v4 milestone reports (Phases 0–6 + `FINAL.md`) |
| `reports/repo-audit/` | 11+ | ~290 KB (0.28 MB) | mixed | Active Phase 0 audit workspace (`DECISIONS.md`, `CLEANUP_INVENTORY.md`, `RESTRUCTURE_PLAN.md`, `FIRMWARE_SPLIT_PLAN.md`, baseline logs) |
| `reports/figures/` | 15 | 9,551.71 KB (9.33 MB) | tracked | **Hard runtime & test dependency:** `tests/unit/ui-utils/ccdsStructure.test.js:52-60`, `index.html:1811,2015`, `HO_SO_KHKT_DOT_1.md:141,146` |
| `reports/report_figures/` | 8 | 5,846.79 KB (5.71 MB) | tracked | Clean KHKT report/poster figures (`fig1_system_architecture.png`–`fig7_quantitative_results.png`) |
| `reports/baseline-avatar.png` | 1 | 321.16 KB (0.31 MB) | tracked | Output path in `tests/e2e/spike-fps-headed.spec.ts:54` |
| `reports/baseline-learn.png` | 1 | 254.96 KB (0.25 MB) | tracked | Output path in `tests/e2e/spike-fps-headed.spec.ts:31` |

### 4B. `reports/` — PROTECT (Planned Structured Organization -> `reports/archive/`)

These historical milestone reports & phase artifacts are valuable KHKT evidence (cited in `HO_SO_KHKT_DOT_1.md:127,141-142` and `docs/plans/`). Keep inside `reports/archive/` (NOT `QUARANTINE`), updating referenced script/doc paths in sync:

- **Phase Audit Subdirs (5 dirs, 27 files, 73.09 KB, all tracked):**
  - `reports/f-1/` (1 file, 5.88 KB) -> `reports/archive/f-1/`
  - `reports/f1/` (3 files, 19.53 KB) -> `reports/archive/f1/` *(referenced by `docs/plans/2026-11-11-khkt-f1-f4-v2-audit-hoan-thien.md`, `HO_SO_KHKT_DOT_1.md:141`)*
  - `reports/f2/` (16 files, 30.96 KB) -> `reports/archive/f2/` *(cited in `HO_SO_KHKT_DOT_1.md:127,141`)*
  - `reports/f3/` (6 files, 14.19 KB) -> `reports/archive/f3/` *(cited in `HO_SO_KHKT_DOT_1.md:141`)*
  - `reports/f4/` (1 file, 2.53 KB) -> `reports/archive/f4/` *(cited in `HO_SO_KHKT_DOT_1.md:141`)*
- **Historical Report Files (23 files, 114.66 KB, all tracked):**
  - `reports/BAO_CAO_HE_THONG_TOAN_DIEN.md`, `reports/BAO_CAO_KHKT_SIGNCAM_V2.md`, `reports/BAO_CAO_TRACKING_VA_DICH_TRUYEN_HINH.md`, `reports/wifi_streaming_stability_architecture.md`
  - `reports/DEVTOOLS_AUDIT_REPORT.md`, `reports/audit-results.json` *(update `scripts/run-devtools-audit.mjs` if moved)*
  - `reports/phase0-repro-7-loi.md`, `reports/phase1-camera-that.md`, `reports/phase1-camera-that-plan.md`, `reports/phase1-coverage-matrix.md` *(update `scripts/coverage-matrix.mjs`)*, `reports/phase1-task2-signnet-wiring.md`, `reports/phase1-task3-dtw.md`, `reports/phase2-gesture-scoring.md`, `reports/phase3-robot.md`, `reports/phase4-speech-mirror.md`, `reports/phase5-blind-detector.md`, `reports/phase5-coco-matrix.md` *(update `scripts/blind-coco-matrix.mjs`)*, `reports/phase6-fps.md`, `reports/phase7-android.md`, `reports/phase8-firmware.md`, `reports/phase8-hardware-audio.md`, `reports/phase9-regression.md`, `reports/phaseS-skills.md` *(all cited in `HO_SO_KHKT_DOT_1.md:141-142`)*

### 4C. `reports/` — QUARANTINE (10 entries, 32 files, 18.30 MB)

All 10 entries move to `archive/cleanup-2026-12/reports/<name>`.

| # | Path | Files | Size | Git Status | Reason | Exact 0-Ref Grep Command (Verified) |
|---:|---|---:|---:|---|---|---|
| 1 | `reports/FULL_5000_SYSTEM_ISSUES.json` | 1 | 7,253.38 KB (7.08 MB) | untracked | Synthetic 5,000-issue JSON dump (explicitly excluded in `release-components.json:27`) | `git grep -n -F "FULL_5000_SYSTEM_ISSUES.json" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/generate_full_5000_issues.py" ":!scripts/release-components.json"` → `exit 1 (0)` (only refs are quarantined generator + release exclude rule) |
| 2 | `reports/FULL_5000_SYSTEM_ISSUES.md` | 1 | 67.56 KB (0.07 MB) | tracked | Synthetic 5,000-issue Markdown dump from quarantined generator | `git grep -n -F "FULL_5000_SYSTEM_ISSUES.md" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/generate_full_5000_issues.py"` → `exit 1 (0)` (0 refs outside quarantined generator) |
| 3 | `reports/adversarial_teamwork_deep_audit_5000_issues.md` | 1 | 17.81 KB (0.02 MB) | tracked | Superseded synthetic 5,000-issue audit narrative | `git grep -n -F "adversarial_teamwork_deep_audit_5000_issues.md" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 4 | `reports/system_audit_300_issues.md` | 1 | 51.90 KB (0.05 MB) | tracked | Superseded legacy 300-issue audit report | `git grep -n -F "system_audit_300_issues.md" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 5 | `reports/playwright_cam_full.png` | 1 | 177.22 KB (0.17 MB) | tracked | Ad-hoc Playwright camera capture | `git grep -n -F "playwright_cam_full.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 6 | `reports/playwright_cam_viewport.png` | 1 | 66.54 KB (0.06 MB) | tracked | Ad-hoc Playwright camera viewport capture | `git grep -n -F "playwright_cam_viewport.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 7 | `reports/playwright_simple_cam.png` | 1 | 45.04 KB (0.04 MB) | tracked | Ad-hoc Playwright camera capture | `git grep -n -F "playwright_simple_cam.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 8 | `reports/playwright_simple_video.png` | 1 | 12.69 KB (0.01 MB) | tracked | Ad-hoc Playwright video capture | `git grep -n -F "playwright_simple_video.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |
| 9 | `reports/esp32_camera_live_web.png` | 1 | 441.39 KB (0.43 MB) | tracked | Output of quarantined `scripts/test_web_view.cjs` | `git grep -n -F "esp32_camera_live_web.png" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json" ":!scripts/test_web_view.cjs"` → `exit 1 (0)` (0 refs outside quarantined script) |
| 10 | `reports/phase4-screenshots/` | 23 | 10,601.37 KB (10.35 MB) | tracked | Historical Phase 4 debug screenshots (unreferenced anywhere, incl. `HO_SO_KHKT_*.md`) | `git grep -n -F "phase4-screenshots" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |

---

## 5. `tests/` Full Inventory & Runner Discovery Verification

### 5A. `tests/e2e_vsl_pipeline/` Execution Verification (`vite.config.js` & `pytest.ini`)

- **Contents:** 6 Python source files (`__init__.py`, `conftest.py`, `test_tier1_features.py`, `test_tier2_boundaries.py`, `test_tier3_combinations.py`, `test_tier4_real_world.py`; 109.2 KB) + `__pycache__/` (534.3 KB — in **DELETE**).
- **Vitest Check (`vite.config.js:84-86`):**
  - `test.exclude` excludes `tests/e2e/**`, and Vitest's default `include` matches only `**/*.{test,spec}.?(c|m)[jt]s?(x)`.
  - Because `tests/e2e_vsl_pipeline/` contains exclusively `.py` files, **Vitest NEVER executes `tests/e2e_vsl_pipeline/`** (verified in `reports/repo-audit/_base_vitest.log` — 0 matches).
  - *Optional hardening:* Add `'tests/e2e_vsl_pipeline/**'` to `vite.config.js` `test.exclude` for explicit reader clarity.
- **Pytest Check (`pytest.ini:1-4`):**
  - `pytest.ini` sets `testpaths = src/khkt_signcam/tests` and `python_files = test_*.py`.
  - Verified live via `.\.venv\Scripts\pytest.exe --collect-only -q`: collects **165 tests** exclusively from `src/khkt_signcam/tests/` (**0** from `tests/e2e_vsl_pipeline/`).
  - Verified live via `.\.venv\Scripts\pytest.exe tests\e2e_vsl_pipeline --collect-only -q`: collects **101 tests** on demand.
  - `reports/repo-audit/_base_pytest.log` ran `pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py` (`186 passed, 3 skipped`, **0** from `tests/e2e_vsl_pipeline/`).
- **Classification:** **PROTECT** — keep in `tests/e2e_vsl_pipeline/` (on-demand 101-test Python ML pipeline E2E suite).

### 5B. All 24 Root-Level Test Files — Planned Move Mapping (`PROTECT`)

Moving root `tests/*.test.js` into `tests/unit/<domain>/` or `tests/integration/` requires adjusting relative `import ... from '../src/...'` depth (10 files have `../src/` relative imports; 14 files use `@/` alias or `fs.readFileSync(path.resolve(process.cwd(), ...))`).

| # | Current File | Size | Rel `../` Imports | Reads HTML/FS | Target Destination | Bucket |
|---:|---|---:|---:|:---:|---|---|
| 1 | `tests/blindEnvironmentScheduler.test.js` | 15.51 KB | 0 | No | `tests/unit/blind-assist/blindEnvironmentScheduler.test.js` | PROTECT |
| 2 | `tests/blindFocusModeIntegration.test.js` | 21.67 KB | 0 | Yes | `tests/integration/blindFocusModeIntegration.test.js` | PROTECT |
| 3 | `tests/blindUxPro.test.js` | 15.17 KB | 1 | No | `tests/unit/blind-assist/blindUxPro.test.js` | PROTECT |
| 4 | `tests/breathingPacer.test.js` | 8.56 KB | 1 | No | `tests/unit/speech-tutor/breathingPacer.test.js` | PROTECT |
| 5 | `tests/cameraManagerHotspot.test.js` | 10.12 KB | 1 | No | `tests/unit/camera/cameraManagerHotspot.test.js` | PROTECT |
| 6 | `tests/curriculumVideoIntegrity.test.js` | 14.77 KB | 0 | Yes | `tests/integration/curriculumVideoIntegrity.test.js` | PROTECT |
| 7 | `tests/egoMotionGuard.test.js` | 17.88 KB | 0 | No | `tests/unit/blind-assist/egoMotionGuard.test.js` | PROTECT |
| 8 | `tests/geminiLiveClient.test.js` | 16.66 KB | 3 | No | `tests/unit/blind-assist/geminiLiveClient.test.js` | PROTECT |
| 9 | `tests/geminiLiveVoiceFlow.test.js` | 17.09 KB | 2 | No | `tests/unit/blind-assist/geminiLiveVoiceFlow.test.js` | PROTECT |
| 10 | `tests/gestureEvaluatorCalibration.test.js` | 32.93 KB | 6 | No | `tests/unit/sign-recognition/gestureEvaluatorCalibration.test.js` | PROTECT |
| 11 | `tests/learningUxIntegration.test.js` | 20.81 KB | 0 | Yes | `tests/integration/learningUxIntegration.test.js` | PROTECT |
| 12 | `tests/lipSyncPlayer.test.js` | 12.23 KB | 0 | No | `tests/unit/speech-tutor/lipSyncPlayer.test.js` | PROTECT |
| 13 | `tests/mouth3dRenderer.test.js` | 19.58 KB | 1 | No | `tests/unit/speech-tutor/mouth3dRenderer.test.js` | PROTECT |
| 14 | `tests/realisticMouthRenderer.test.js` | 12.63 KB | 0 | Yes | `tests/unit/speech-tutor/realisticMouthRenderer.test.js` | PROTECT |
| 15 | `tests/signAvatarSpeed.test.js` | 12.63 KB | 0 | No | `tests/unit/avatar/signAvatarSpeed.test.js` | PROTECT |
| 16 | `tests/speechCurriculumExtended.test.js` | 14.15 KB | 0 | No | `tests/unit/curriculum/speechCurriculumExtended.test.js` | PROTECT |
| 17 | `tests/speechMouthIntegration.test.js` | 13.55 KB | 0 | Yes | `tests/integration/speechMouthIntegration.test.js` | PROTECT |
| 18 | `tests/speechPedagogyRewards.test.js` | 19.52 KB | 2 | No | `tests/unit/speech-tutor/speechPedagogyRewards.test.js` | PROTECT |
| 19 | `tests/speechScorerPerf.test.js` | 12.84 KB | 0 | No | `tests/unit/speech-tutor/speechScorerPerf.test.js` | PROTECT |
| 20 | `tests/test_esp32_bridge_token_proxy.py` | 17.20 KB | 0 | No | **Keep at `tests/`** *(or move to `src/khkt_signcam/tests/` so default `pytest` auto-discovers it; update CI/docs if moved)* | PROTECT |
| 21 | `tests/uxUpgradesIntegration.test.js` | 22.19 KB | 0 | Yes | `tests/integration/uxUpgradesIntegration.test.js` | PROTECT |
| 22 | `tests/vietnameseLipSync.test.js` | 10.71 KB | 0 | No | `tests/unit/speech-tutor/vietnameseLipSync.test.js` | PROTECT |
| 23 | `tests/voiceGovernor.test.js` | 22.24 KB | 0 | No | `tests/unit/audio/voiceGovernor.test.js` | PROTECT |
| 24 | `tests/vslLearningHub.test.js` | 20.76 KB | 5 | No | `tests/unit/learning/vslLearningHub.test.js` | PROTECT |

- **Additional `tests/` observations (PROTECT / tidy in Phase 2):**
  - `tests/unit/gestureEvaluatorHandGuide.test.js` & `tests/unit/gestureEvaluatorHonesty.test.js` sit flat in `tests/unit/` -> move to `tests/unit/sign-recognition/` (update relative imports).
  - 4 empty directories exist under `tests/unit/` (`corrNet/`, `gloss/`, `recognition/`, `robot3d/` — 0 files each; untracked empty dirs).
  - `tests/e2e/` (229 files, 9.34 MB), `tests/fixtures/` (1 file, 11.5 KB), `tests/integration/` (10 files), `tests/unit/` (98 files) -> **PROTECT**.

---

## 6. `data/` Audit (Protect Datasets; Intermediate / Duplicate Analysis Only)

**Policy:** Protect all `data/raw/` (incl. 89 `.mp4` videos = 108.84 MB, gitignored per D-01), `data/processed/`, `data/manifests/`, `data/interim/`, `data/external/`, `data/backups/`, and `data/quality_calibration_samples.json`.

### 6A. `data/` — QUARANTINE (1 Verified Orphaned Intermediate File Only, 1.11 MB)

| # | Path | Size | Git Status | Reason | Exact 0-Ref Grep Command (Verified) |
|---:|---|---:|---|---|---|
| 1 | `data/processed/signnet.onnx.data` | 1,133.13 KB (1.11 MB) | tracked | Orphaned external-data sidecar. Verified via `onnx.load('data/processed/signnet.onnx', load_external_data=False)` → `external_data locations = set()` (`signnet.onnx` is 100% self-contained at 1,169,059 B). | `git grep -n -F "signnet.onnx.data" -- src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ "*.html" "*.json" "*.config.*" ":!MANIFEST.json"` → `exit 1 (0)` |

### 6B. `data/` — Byte-Identical & Intermediate Candidates Audited & KEPT in PROTECT

| Item(s) | Size | SHA256 (16-char) | Finding | Verdict |
|---|---:|---|---|---|
| `data/processed/local_33_videos_manifest.json` vs `data/processed/local_33_videos_summary.json` | 31.08 KB each | `6fbb2ce7627bafc0` | Byte-identical, but both are actively written by `src/khkt_signcam/data/build_online_vsl_dataset.py:928-931` | **PROTECT** |
| `data/processed/online_vsl_evaluation_report.json` vs `data/processed/signnet_online_vsl_eval.json` | 7.30 KB each | `0eafa2dfc7e514cb` | Byte-identical, but referenced by `src/khkt_signcam/ml/finetune_online_vsl.py:779-780` and `tests/e2e_vsl_pipeline/conftest.py:617` | **PROTECT** |
| `data/backups/*` (4 `.bak` files: `signnet_vsl_fp32.onnx.bak`, `signnet_vsl_int8.onnx.bak`, `signnet_vsl_manifest.json.bak`, `vsl_robot_motion_library.json.bak`) | 2.89 MB | `b66d7f6d...` / `5bd44a43...` | Explicitly asserted by `src/khkt_signcam/tests/test_vsl_v4_phase3.py:291-298` (`test_model_backups_exist`) & `train_signnet_v4.py:224,521` | **PROTECT** |
| `data/processed/checkpoints/signnet2_stage{1..5}_best{-v1,}.ckpt` (10 files) + `signnet_best.pth` + `signnet_online_vsl_best.pth` | 82.23 MB | All 12 hashes **distinct** | Distinct training runs (NOT duplicates); cited in `HO_SO_KHKT_DOT_1.md:137` | **PROTECT** |
| `data/processed/lightning_checkpoints/` (2 `.ckpt`, 6.74 MB) & `data/processed/lightning_logs/` (4 files, 6.0 KB) | 6.74 MB | — | Referenced by `train_lightning.py`, `one_hour_experiment_trainer.py`, `two_hour_deep_trainer.py`, `release-components.json:42-43` | **PROTECT** |
| `data/interim/` (`qipedc/`, `vid33/`, `vid33_3d/`, `youtube_vsl_v4/`, `normalized_gestures.json`) | 56.61 MB | — | `normalized_gestures.json` asserted by `ccdsStructure.test.js:10,15`; `vid33/` referenced in `local_33_videos_manifest.json` (90 hits); `youtube_vsl_v4/` active VSL v4 extraction cache | **PROTECT** |
| `data/raw/` (262 files incl. 89 `.mp4` = 108.84 MB, `textbook_scans/` 162 JPGs, `asl_static_landmarks/`, CSV/JSON) | 142.61 MB | — | Raw datasets & textbook scans; `sample_sign_raw_landmarks.json` asserted by `ccdsStructure.test.js:9,14` | **PROTECT** |
| `data/manifests/vsl_youtube_sources.json` & `data/external/mediapipe_landmarks_spec.json` & `data/quality_calibration_samples.json` | 109.3 KB | — | Asserted by `test_vsl_v4_phase3.py:45,56` & `ccdsStructure.test.js:12,17` & `HO_SO_KHKT_DOT_1.md:127` | **PROTECT** |
| *(Cross-check)* `public/models/real_vsl_templates.json` | 16.42 MB | — | Explicitly protected by `test_vsl_v4_phase3.py:227-231` (`"Legacy real_vsl_templates.json must NOT be deleted"`) — **DO NOT QUARANTINE** | **PROTECT** |

---

## 7. Phase 2 Quarantine Execution Contract & Backlog Observations

### Quarantine Artifact Spec (To Be Created in Phase 2 Execution — NOT Yet Executed)
When Phase 2 runs:
1. Move every item in the **QUARANTINE** bucket (96 entries / 129 files / 26.96 MB) preserving relative paths under:
   `archive/cleanup-2026-12/<old-path>`
2. Generate three rollback artifacts inside `archive/cleanup-2026-12/`:
   - `archive/cleanup-2026-12/CLEANUP_MANIFEST.md` — human-readable summary + date + commit SHA.
   - `archive/cleanup-2026-12/MOVE_LOG.csv` — columns: `old_path,new_path,size_bytes,sha256,git_tracked,reason`.
   - `archive/cleanup-2026-12/restore.ps1` — idempotent PowerShell 5.1 script reading `MOVE_LOG.csv` to restore every file to its exact original path.
3. Delete **ONLY** the 22 regenerable cache directories listed in Section 1 (`DELETE`, 55.38 MB).
4. Post-cleanup verification gate: `npm run test` (Vitest 1104/1104), `npm run typecheck` (0 errors), `npm run build`, `pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py` (186 passed), and `node scripts/verify-release-packages.mjs` (or updated path).

### Backlog Findings Discovered (Read-Only — Out of Scope for Phase 0)
- `scripts/install-skills.mjs:1` contains a stray diff header `++ b/scripts/install-skills.mjs` (syntax error if executed directly) — fix in Phase 1.
- `scripts/resize_pwa_icons.py:4` hardcodes `base = r'd:\Dowload\KHKT\public'` — fix to repo-relative `Path(__file__).resolve().parents[1] / "public"` in Phase 2.
- `public/profiile.png` (1.20 MB) is a byte-identical typo duplicate of `public/profile.png` (referenced only in `index.html:1950` `onerror` fallback) — clean up alongside `index.html:1950` `./profile.png` -> `/profile.png` in Phase 2/3.
- `MANIFEST.json` (710.4 KB, root) has stale hashes from an earlier repo state (fails `scripts/verify-setup.ps1` today) — regenerate in Phase 5 after all moves settle.
