# Red-Team Audit Report — `CLEANUP_INVENTORY.md` Sections 1 & 2 (DELETE + Repo Root)

- **Auditor:** `@rt-cleanup-root` (READ-ONLY adversarial verification; **0 repo files moved, edited, or deleted**)
- **Target:** `reports/repo-audit/CLEANUP_INVENTORY.md` — Executive Summary, Section 1 (`DELETE`), Section 2 (`2A` Root QUARANTINE Files, `2B` Root QUARANTINE Dirs, `2C` Root PROTECT + Planned Structured Moves)
- **Date:** 2026-12-14
- **Overall Verdict:** **PASS WITH REMEDIATION NOTES** — **0 dangerous items in DELETE** and **0 active/protected files mistakenly placed in QUARANTINE**, but **2 git-status metadata false claims** and **5 missed operational/reference hazards** MUST be addressed before executing Phase 2.

---

## Executive Scorecard

| Category | Count | Summary |
|---|---:|---|
| **Confirmed Safe (DELETE dirs)** | **22 / 22** | 100% verified regenerable caches only (`__pycache__/`, `.pytest_cache/`, `test-results/`); 0 tracked files; 0 missed cache dirs; 0 non-cache files |
| **Confirmed Safe (Root QUARANTINE files)** | **46 / 46** | 100% verified 0 active runtime/build/test/agent refs; exact byte total `5,131,737 B` verified |
| **Confirmed Safe (Root QUARANTINE dirs)** | **8 / 8** | 100% verified (19 files, `1,739,953 B`); 0 active runtime/build/test refs |
| **Confirmed Protected (Root PROTECT + Agent Docs)** | **47 files + 30 dirs** | 100% root accounting (`93` files + `40` dirs = `133` entries); all 10 `AGENTS.md`/`GEMINI.md`/`prompt-upgrader` root docs safely kept at root |
| **Safety False Positives (Active/Protected in DELETE/QUARANTINE)** | **0** | ZERO dangerous misclassifications in DELETE or QUARANTINE |
| **Metadata False Positives (Incorrect Git Status Claims)** | **2** | `kịch-bản-1.docx` and `tài liệu camera/` (6 files, 4.96 MB) are **TRACKED**, not `untracked` (caused by `core.quotePath=true`) |
| **Missed Risks / Reference & Projection Gaps** | **5** | `.gitignore` untracked bloat trap on `archive/cleanup-2026-12/` (~4.93 MB), `HO_SO_KHKT_DOT_1.md:100,145` + `.docx` parity & `docs/hardware/` "20 tệp" count, `MANIFEST.json` 33 affected entries breaking `verify-setup.ps1`, 5 missed non-code/prose refs from narrow grep scope, and +1 root-count arithmetic error |

---

## 1. Independent Verification of Section 1 (`DELETE` Bucket)

### Checks Executed
1. Walked entire workspace (excluding `.git/`, `node_modules/`, `.venv/`, `dist/`) for all `__pycache__/`, `.pytest_cache/`, and `test-results/` directories.
2. Verified `git ls-files` = `0` for all 22 directories.
3. Inspected file extensions/contents inside all 22 directories (`test-results/`, `.pytest_cache/`, `android/app/build/test-results/`, and all 19 `__pycache__/` dirs).
4. Verified `.gitignore` coverage and searched `docs/`, `reports/`, `src/`, `scripts/`, `tests/` for references to `test-results`.

### Findings
- **Exact Set Match:** All **22 / 22** directories listed in Section 1 exist on disk; **0 missed** cache directories and **0 extra/non-cache** directories in `DELETE`.
- **Zero Dangerous Contents:**
  - 19 `__pycache__/` dirs contain strictly Python bytecode (`.pyc`).
  - `.pytest_cache/` contains strictly 5 standard pytest cache files (`.gitignore`, `CACHEDIR.TAG`, `README.md`, `v/cache/lastfailed`, `v/cache/nodeids`).
  - `android/app/build/test-results/` contains strictly 8 Gradle JUnit XML/binary output files under `android/app/build/`.
  - `test-results/` contains strictly Playwright artifacts (`.last-run.json` + failure trace/screenshot subdirs). Note: live disk size/count fluctuates during concurrent Playwright runs (observed 326 files / 30.86 MB and later 32.26 MB vs snapshot 7 files / 53.16 MB), confirming it is purely ephemeral Playwright output.
  - E2E specs (`tests/e2e/e5-buttons-audit.spec.ts:13`, `e5-visible-silent.spec.ts:58`, `e6-visual-audit.spec.ts:10`, `avatar-torso-dark.spec.ts:27`, `phase3-poses-all.spec.ts:27`) all call `fs.mkdirSync('test-results', { recursive: true })` or Playwright's output dir and recreate outputs on run.
- **Gitignore Coverage Confirmed:** `.gitignore:10` (`__pycache__/`), `:13` (`.pytest_cache/`), `:17` (`**/build/`), `:20` (`test-results/`).
- **Verdict for Section 1:** **100% CONFIRMED SAFE.**

---

## 2. Independent Verification of Section 2 (Repo Root)

### 2.1 Complete Root Accounting Check
Enumerated all root filesystem entries directly via Python `Path('.').iterdir()`:
- **Actual Root Files:** `93` = `46` (2A QUARANTINE) + `30` (2C STAY) + `17` (2C PLANNED MOVES). **0 missing, 0 extra, 0 duplicates.**
- **Actual Root Dirs:** `40` = `2` (Sec 1 DELETE: `.pytest_cache`, `test-results`) + `8` (2B QUARANTINE) + `30` (2C PROTECT). **0 missing, 0 extra, 0 duplicates.**
- **Exact Byte Totals Confirmed:**
  - 2A (46 QUARANTINE files): `5,131,737` bytes (`4.89 MB`) — exact match.
  - 2B (8 QUARANTINE dirs, 19 files): `1,739,953` bytes (`1.66 MB`) — exact match.

### 2.2 Broad Full-Repo Cross-Reference Verification
`CLEANUP_INVENTORY.md` used a narrow `git grep` scope (`src/ tests/ scripts/ proxy/ firmware/ android/ .github/ docs/ *.html *.json *.config.*`), which skips **root `*.md` files**, **`.agents/`**, **`.cline/`**, **`.claude/`**, **`.gemini/`**, **`reports/`**, **`.gitignore`**, **`notebooks/`**, **`ai-setup/`**, and **all untracked files**.

We ran a broader full-repo text scan across ALL tracked AND untracked text files (excluding only `.git/`, `node_modules/`, `.venv/`, `dist/`, `archive/`, `reports/repo-audit/`, `MANIFEST.json`, `package-lock.json`, `file_list.txt`) plus dedicated inspections of:
- `index.html`, `app.html`, `spa.html`, `landing.html` (all `src`, `href`, and inline relative/root asset strings)
- `package.json`, `vite.config.js`, `firebase.json`, `capacitor.config.json`
- `scripts/release-components.json`, `scripts/verify-setup.ps1`, `MANIFEST.json` (parsed with `utf-8-sig` due to UTF-8 BOM)
- `tests/unit/ui-utils/ccdsStructure.test.js`, `tests/curriculumVideoIntegrity.test.js`, and all JS/TS/Py test files
- `HO_SO_KHKT_DOT_1.md`, `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md`, `HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.md`

#### Section 2A (46 Root QUARANTINE Files) — Confirmed Safe
- **46 / 46** confirmed to have **0 active runtime, build, test, HTML, config, or agent-rule references**.
- Spot-check of high-risk files confirmed:
  - `firmware_step5021_main.cpp` (`22,066 B`, no `FW_VERSION`, older mtime) is superseded by `firmware/src/main.cpp` (`72,012 B`, `FW_VERSION="2026-12-14-VSL-V4-TFTBOT"`) and official stable backup `firmware/backups/main_working_20261119_all4devices.cpp` (`33,463 B`, `FW_VERSION="2026-11-19-STABLE-ALL4"`).
  - `ESP32S3_SHT30_Mist_ST7735.ino` (`5,269 B`) is an unrelated SHT31 mist-maker sketch (1 comment-only mention in `firmware/backups/main_working_20261119_all4devices.cpp:77`).
  - `cam_usb_viewer.py` (`3,301 B`, Tkinter COM11 viewer) & `web_usb_streamer.py` (`17,903 B`) are superseded by `scripts/web_viewer.py` + `scripts/esp32_bridge/` (1 historical prose mention of `cam_usb_viewer.py` in `docs/PLAN_TEST_CAMERA_USB.md:24`).
  - `app.html.bak` (`115,529 B`, untracked), `signLibrary_backup.js` (`39,486 B`), `write_signlib.js` (`0 B`), `PLAN_DETAILED.md` (`61 B` placeholder), `implementation_plan.md` (`8,261 B` old plan), 23 legacy `signLibrary.js` Python patch scripts, 3 `.txt` debug dumps, and 11 untracked root `.jpg`/`.png` screenshots all have 0 active references.
  - Note: `add_all_letters_main.py:4-5` calls `exec()` on `add_letters_part1.py` and `add_letters_part2.py`; all 3 move to QUARANTINE together.

#### Section 2B (8 Root QUARANTINE Directories) — Confirmed Safe
All 19 inner files across the 8 directories were inspected and grepped across the full repo:
- `arduino_gpio_test/` (1 file), `arduino_tft_test/` (2 files), `arduino_tft_test_softspi/` (1 file), `build_cam/` (3 `.bin` files), `compile_full_codefix/` (1 duplicate `.ino`), `esp32_cam_stream/` (1 `.ino`), `test_board_moi/` (8 files: 2 PIO subprojects, 2 `.bin`, 2 `.cpp` logs), `scratch/` (2 untracked debug scripts: `capture_crash.py`, `check_cam_playwright.cjs`).
- **0 active runtime/build/test references.** Only historical prose notes exist (`docs/hardware/tft_pinmap_LOCKED.md:8` for `arduino_tft_test`, `docs/hardware/tft_1.54_pinmap_note.md:15` for `test_board_moi`, plus 2 missed historical notes for `esp32_cam_stream.ino` in `findings.md:39` and `reports/phase0-repro-7-loi.md:26` — see MISS-4).

#### Section 2C (`profile.png`, HTMLs, Configs, Agent/Prompt Root Docs) — Confirmed Safe
- **`profile.png` Critical Finding Verified:** `index.html:1950` uses `<img src="./profile.png" ... onerror="this.onerror=null; this.src='./profiile.png';">`. SHA-256 prefix `27126464d4cd786b` (`1,254,511 B`) is identical across `profile.png`, `public/profile.png`, `public/profiile.png`, and `public/favicon.ico`. `scripts/resize_pwa_icons.py:4` indeed hardcodes `r'd:\Dowload\KHKT\public'`. Protecting `profile.png` at root until `index.html:1950` switches to `/profile.png` is **100% validated**.
- **All 4 Root HTML Files Verified (`index.html`, `app.html`, `spa.html`, `landing.html`):** All local `src`/`href`/inline paths reference only `./app.html`, `./index.html`, `./profile.png`, `./profiile.png`, `/manifest.json`, `/favicon.ico`, `/sw.js`, `/src/...`, `/reports/figures/signcam_hardware_schematic_1791087338539.jpg` — **zero dependencies on any QUARANTINE or PLANNED-MOVE item**.
- **`scripts/release-components.json` Verified:** All listed root files (`package.json`, `package-lock.json`, `vite.config.js`, `index.html`, `app.html`, `spa.html`, `landing.html`, `capacitor.config.json`, `playwright*.config.ts`, `tsconfig.typecheck.json`, `AGENTS.md`, `GEMINI.md`, `README.md`) are in **PROTECT — Staying at Root**.
- **Task #3 — `AGENTS.md` / `GEMINI.md` / `prompt-upgrader` / `.agents/` / `.cline/` Verification:**
  - Checked `AGENTS.md`, `GEMINI.md`, `CLAUDE.md`, `PROMPT-CLINE-AUTO.md`, `C:\Users\ADMIN\.gemini\config\skills\prompt-upgrader\SKILL.md`, and every file under `.agents/` and `.cline/`.
  - Required root docs: `GEMINI.md`, `AGENTS.md`, `ANCHOR.md`, `BACKLOG.md`, `BASELINE_STAGE0.md`, `CLAUDE.md`, `PROMPT-CLINE-AUTO.md`, `README.md`, `progress.md`, `task_plan.md` (note `prompt-upgrader/SKILL.md:51` explicitly requires `task_plan.md`, `progress.md`, `ANCHOR.md`; `.cline/settings.json:4` requires `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`; `.agents/workflows/*` require `BASELINE_STAGE0.md`, `ANCHOR.md`, `GEMINI.md`; `.agents/PROJECT_MEMORY.md` references `BACKLOG.md`, `GEMINI.md`).
  - **ALL 10/10 are classified PROTECT — Staying at Root. 0 misclassified.**
  - `SETUP-MAY-MOI.md` is referenced by `PROMPT-CLINE-AUTO.md:13` and `.gitignore:2` — inventory correctly marks it `docs/SETUP-MAY-MOI.md (or keep at root)` with explicit `PROMPT-CLINE-AUTO.md:13` update warning. Recommend **keeping `SETUP-MAY-MOI.md` at root** (or updating both `PROMPT-CLINE-AUTO.md:13` and `.gitignore:2` if moved).

---

## 3. False Positives Found (Metadata Errors — 2)

*(Zero safety false positives; 2 git-tracking metadata errors in Section 2C Planned Structured Moves.)*

### FP-1: `kịch-bản-1.docx` mislabeled `untracked` (`CLEANUP_INVENTORY.md:193`)
- **Inventory Claim:** `Git Status = untracked`
- **Verified Reality (`git -c core.quotepath=false ls-files`):** **`tracked`**
- **Root Cause:** Default `git ls-files` on Windows quotes non-ASCII UTF-8 paths (`"k\341\273\213ch-b\341\272\243n-1.docx"`), causing naive string membership checks to falsely report Vietnamese filenames as untracked.
- **Required Fix Before Phase 2:** Use `git mv` (with `-c core.quotepath=false`) when moving to `docs/khkt-submission/kịch-bản-1.docx` so git rename history is preserved cleanly.

### FP-2: `tài liệu camera/` (6 files, 4.96 MB) mislabeled `untracked` (`CLEANUP_INVENTORY.md:194`)
- **Inventory Claim:** `Git Status = untracked`
- **Verified Reality (`git -c core.quotepath=false ls-files`):** **ALL 6 files are `tracked`** (`OV2640-21MM-160.jpg`, `OV2640-75MM-120.jpg`, `OV2640-75MM-160.jpg`, `OV2640-75MM-68.jpg`, `Parameters.jpg`, `ov2640_ds_1.8_.pdf`).
- **Root Cause:** Same `core.quotePath=true` octal-escaping bug as FP-1.
- **Required Fix Before Phase 2:** Use `git mv` to move `tài liệu camera/` → `docs/hardware/camera-reference/` so git tracks the rename instead of recording a 4.96 MB delete + add.

---

## 4. Missed Risks, Reference Gaps & Discrepancies Found (5)

### MISS-1 [HIGH]: `.gitignore` Root-Anchored Rules Will Expose ~4.93 MB of Untracked Files to `git add` in Quarantine
- **Evidence (`.gitignore:85-88`, `:34`):**
  - `/*.jpg` (:85), `/*.png` (:86), and `/app.html.bak` (:88) are **root-anchored** (`/`). They currently ignore **13 untracked files in Section 2A QUARANTINE** (`app.html.bak` + 2 `.jpg` + 10 `.png` = **`4.93 MB`**) and **2 untracked photos in Section 2C** (`tft_live_check.jpg`, `firmware_tft_cam_verify.jpg`).
  - Meanwhile, `scratch/` (:34) is **unanchored**, so it WILL ignore `archive/cleanup-2026-12/scratch/` even inside the archive folder.
- **Hazard:** When Phase 2 moves those 13 untracked root files from `./` into `archive/cleanup-2026-12/`, `.gitignore` stops matching them. A subsequent `git add archive/cleanup-2026-12/` will **accidentally commit 4.93 MB of untracked debug PNG/JPG/.bak files into Git history**!
- **Remediation:** In Phase 2, either (a) add `.gitignore` rules inside `archive/cleanup-2026-12/.gitignore` (or root `.gitignore`) for untracked quarantined binaries (`*.png`, `*.jpg`, `*.bak`) OR keep untracked quarantined files explicitly untracked / documented in `MOVE_LOG.csv` with a `git_tracked=false` column. For `tft_live_check.jpg` & `firmware_tft_cam_verify.jpg` moving to `docs/hardware/verification-photos/`, explicitly decide whether to commit them into git as KHKT evidence photos (recommended, ~60 KB total).

### MISS-2 [MEDIUM]: `HO_SO_KHKT_DOT_1.md` Internal Citations, Hardcoded `docs/hardware/` File Count ("20 tệp"), & `.docx` Twin Parity
- **Evidence:**
  1. `HO_SO_KHKT_DOT_1.md:100` cites `HO_SO_KHKT_DOT_1.md`, `HO_SO_KHKT_DOT_2_PHU_LUC_IIIa.md`, and `HO_SO_KHKT_DOT_3_TOM_TAT_VA_POSTER.md` (inventory lines 187–192 stated `0 code refs` and did not note this self/cross-doc reference).
  2. `HO_SO_KHKT_DOT_1.md:145` explicitly claims:
     > `thư mục docs/hardware/ gồm 20 tệp (18 ảnh sơ đồ/linh kiện và 2 tệp ghi chú .md)`
     (Verified: `docs/hardware/` currently has **exactly 20 files**.)
     Moving `tài liệu camera/` (6 files), `dev_kit_ESP32_ver2.pdf` (1 file), `tft_live_check.jpg` + `firmware_tft_cam_verify.jpg` (2 files), and/or `logs/` **into `docs/hardware/`** changes `docs/hardware/` from 20 files to 29+ files, making the KHKT submission dossier text inaccurate unless updated.
  3. All 3 `HO_SO_KHKT_DOT_*.docx` files are binary Word counterparts of the `.md` files. Updating `HO_SO_KHKT_DOT_1.md:145` (for `tft_live_check.jpg` / `firmware_tft_cam_verify.jpg` / `logs/` / `docs/hardware/` count) without updating or flagging `HO_SO_KHKT_DOT_1.docx` will cause `.md` vs `.docx` drift in the competition submission package.
- **Remediation:** Update `HO_SO_KHKT_DOT_1.md:100,145` (and `:142` if `logs/` moves) AND flag regenerating/syncing `HO_SO_KHKT_DOT_1.docx` in Phase 2/5, OR place `camera-reference/` / `verification-photos/` in a sibling folder or update the `"20 tệp"` count explicitly.

### MISS-3 [MEDIUM]: `MANIFEST.json` Contains 33 Affected Section-2 Entries — `scripts/verify-setup.ps1` Will Fail Hard Until Phase 5
- **Evidence:** Parsed `MANIFEST.json` (`2,562` entries, UTF-8 BOM) and read `scripts/verify-setup.ps1:19-33` (which iterates every entry in `MANIFEST.json` and throws `MANIFEST FAIL - thieu file` if any path is missing).
- **Gap in Inventory:** `CLEANUP_INVENTORY.md` noted `update MANIFEST.json in Phase 5` ONLY on `kịch-bản-1.docx` (:193) and `tài liệu camera/` (:194), omitting **26 other affected `MANIFEST.json` entries**:
  - **3** Section 2A QUARANTINE files: `ESP32S3_SHT30_Mist_ST7735.ino`, `cam_usb_viewer.py`, `web_usb_streamer.py`
  - **17** Section 2B QUARANTINE dir files: all files in `arduino_gpio_test/`, `arduino_tft_test/`, `arduino_tft_test_softspi/`, `build_cam/`, `compile_full_codefix/`, `esp32_cam_stream/`, `test_board_moi/`
  - **13** Section 2C Planned Move files: `BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md`, `DEVTOOLS_AUTOMATION_PLAN.md`, `dev_kit_ESP32_ver2.pdf`, `findings.md`, `kịch-bản-1.docx`, `PLAN.md`, `SETUP-MAY-MOI.md`, plus all 6 files in `tài liệu camera/`
- **Remediation:** Explicitly document that `scripts/verify-setup.ps1` is expected to fail on `MANIFEST.json` between Phase 2 and Phase 5 until `MANIFEST.json` is regenerated in Phase 5 (and must be regenerated before closing the restructure branch).

### MISS-4 [LOW]: Incomplete Reference Annotations Due to Narrow Canonical Grep Scope
- `esp32_cam_stream.ino` (in `esp32_cam_stream/`, §2B #6 claimed `exit 1 (0)`): actually has 2 historical prose mentions in `findings.md:39` and `reports/phase0-repro-7-loi.md:26` (non-blocking, safe to quarantine).
- `PLAN.md` (§2C:202): missed 7 additional historical prose mentions in `BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md:171`, `BASELINE_STAGE0.md:57`, `reports/BAO_CAO_HE_THONG_TOAN_DIEN.md:70,92,183`, `reports/phase8-firmware.md:26,38,44` (non-blocking, historical).
- `dev_kit_ESP32_ver2.pdf` (§2C:195): missed `.gitignore:83` (`!/dev_kit_ESP32_ver2.pdf` becomes a stale root negation rule if moved).
- `SETUP-MAY-MOI.md` (§2C:204): missed `.gitignore:2` header comment mention.
- `add_letters_part1.py` & `add_letters_part2.py` (§2A #2–3): missed cross-ref from `add_all_letters_main.py:4-5` (self-contained quarantined cluster).

### MISS-5 [LOW]: Root File Projection Arithmetic Discrepancy (`CLEANUP_INVENTORY.md:43` vs `:198,:204`)
- Line 43 projects: `After Planned Structured Moves (Phase 2): 30 (-17 moved to docs/)`.
- However, line 198 explicitly directs `[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành - SÁCH SCAN (Trần Thị Thiệp Cb).pdf` to **`Keep at root`** *(with moving to `docs/references/` only as an optional parenthetical)*, and line 204 marks `SETUP-MAY-MOI.md` as `*(or keep at root)*`.
- Therefore, executing the bolded plan moves **16** files (leaving **31** root files), or **15** files if `SETUP-MAY-MOI.md` stays at root (leaving **32** root files) — not `30 (-17)`.

---

## 5. Final Sign-Off for Phase 2 Gate

- **DELETE (22 dirs):** **APPROVED** — 0 dangerous items.
- **Root QUARANTINE (46 files + 8 dirs):** **APPROVED WITH `.gitignore` GUARD (MISS-1)** — 0 active/protected files misclassified, provided Phase 2 does NOT `git add` the 13 untracked `.png`/`.jpg`/`.bak` files into git history when relocating them into `archive/cleanup-2026-12/`.
- **Root Planned Structured Moves (17 files + 1 dir):** **APPROVED WITH PRE-CONDITIONS (FP-1, FP-2, MISS-2, MISS-3)** — use `git -c core.quotepath=false mv` for `kịch-bản-1.docx` and `tài liệu camera/`, keep `[studocu.com]...pdf` at root (or add to `.gitignore` + update `extract_textbook_pages.py:15`), reconcile `HO_SO_KHKT_DOT_1.md/.docx` citations & `docs/hardware/` count, and regenerate `MANIFEST.json` in Phase 5.
