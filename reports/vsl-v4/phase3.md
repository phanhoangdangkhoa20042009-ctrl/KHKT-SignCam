# KHKT-SignCam VSL v4 — Phase 3 Report: YouTube VSL Dataset Harvest, Clean Templates & SignNet v4 (Observer + POV) Retrain

- **Worker:** `v4-p3-dataset-builder`
- **Date:** 2026-12-14
- **Workspace:** `c:\Users\ADMIN\Downloads\KHKT-SignCam`
- **Scope:** Owned data/manifest/Python/ONNX/template files only — ZERO JS edits in `src/` or `tests/e2e/`.

---

## 1. Executive Summary

| Deliverable | Artifact | Key Result |
|---|---|---|
| **Merged YouTube VSL Manifest** | [`data/manifests/vsl_youtube_sources.json`](../../data/manifests/vsl_youtube_sources.json) | **168 unique `VERIFIED_OEMBED`** sources merged from `yt_batch1.json` (65) + `yt_batch2.json` (111), `8` duplicates removed, **30 distinct channels** (`sentence: 71`, `word: 50`, `phrase: 47`) |
| **Bounded Polite YouTube Extraction** | [`src/khkt_signcam/data/youtube_vsl_harvester.py`](../../src/khkt_signcam/data/youtube_vsl_harvester.py), `data/interim/youtube_vsl_v4/` | **11 complete `.mp4`** downloaded within 150.73s budget (`0 BLOCKED_BOT`, `1` partial over 25MB limit removed, `1` budget-tail timeout); **5/5 videos (2,872 frames)** extracted via MediaPipe Hand+Pose+Face & **5/5 PASSED Gate 3** (`81/92` sliding windows = `88.04%`) |
| **M3 Root-Cause & Local Data Audit** | Section 3 below | Confirmed **ZERO raw VOYA_VSL data locally** (`download_real_vsl.py` streams HuggingFace `Kateht/VOYA_VSL` and wrote only corrupted FaceMesh-hand `.npz` + `real_vsl_templates.json`); cataloged all clean local MediaPipe datasets |
| **Clean MediaPipe VSL Templates** | [`public/models/vsl_clean_templates.json`](../../public/models/vsl_clean_templates.json) | **2.252 MB** compact (`train_only`, `signer_disjoint: true`, `video_disjoint: true`), **36 classes** (`44` `observer_162` + `44` `pov_162` 45° templates). Legacy `real_vsl_templates.json` preserved untouched on disk. 1-NN hold-out (`val+test`, N=69): **Observer 43.48% Top-1 / 68.12% Top-5**, **POV45 52.17% Top-1 / 72.46% Top-5** |
| **Motion Library Gate 4 & Alias Audit** | [`public/models/vsl_robot_motion_library.json`](../../public/models/vsl_robot_motion_library.json) | **Gate 4 PASS** across all `379` signs / `3,032` keyframes (`0 NaN`, `0 ROM violations`, `0 quaternion norm violations`, `0 finger clipping`); documented all **58/379 alias corruptions** (`key !== slug`) without breaking existing tests |
| **SignNet v4 Retrain (Observer + POV 30°–70° + 10–20 FPS)** | [`public/models/signnet_vsl_fp32.onnx`](../../public/models/signnet_vsl_fp32.onnx), [`signnet_vsl_int8.onnx`](../../public/models/signnet_vsl_int8.onnx), [`signnet_vsl_manifest.json`](../../public/models/signnet_vsl_manifest.json) | **DEPLOYED** (old models backed up in `data/backups/*.bak`): Test Observer Top-1 **`38.46% → 43.59%`** (+5.13pp), Val+Test Observer **`50.72% → 57.97%`** (+7.25pp); Test POV 45° Top-1 **`0.00% → 41.03%`** (+41.03pp) & Top-5 **`23.08% → 64.10%`** (+41.02pp); Val+Test POV 45° Top-1 **`0.00% → 55.07%`** (+55.07pp) & Top-5 **`20.29% → 72.46%`** (+52.17pp)! FP32↔PyTorch `max_abs_diff = 2.03e-6`, FP32↔INT8 `argmax_match = 100.0%` |
| **Python Test Suite** | [`src/khkt_signcam/tests/test_vsl_v4_phase3.py`](../../src/khkt_signcam/tests/test_vsl_v4_phase3.py) | **`162 passed, 3 skipped` in 90.79s** (`>= 158` requirement met; 28 new Phase 3 tests added) |

---

## 2. Task 1 — Merged YouTube VSL Manifest (`data/manifests/vsl_youtube_sources.json`)

Merged `reports/vsl-v4/yt_batch1.json` (65 entries) and `reports/vsl-v4/yt_batch2.json` (111 entries), deduplicating by `youtube_id` and preserving all 10 required schema fields (`youtube_id`, `url`, `channel`, `title`, `type`, `dialect`, `signer_id`, `camera_view`, `verified_status`, `license_note`):

- **Total verified unique sources:** **168** (`duplicates_removed: 8`)
- **Verified status counts:** `VERIFIED_OEMBED: 168`, `BLOCKED_BOT: 0`, `UNVERIFIED: 0`
- **Breakdown by `type`:** `sentence: 71`, `word: 50`, `phrase: 47`
- **Distinct channels:** **30** (HSL Hà Nội, CDS Đà Nẵng, QIPEDC, CED, PARD Vietnam, SCDeaf, IDEO Vietnam, Trung tâm Nhân Hòa, Sign Language For You, NGUYỄN NGỌC, AnhDai Vu, etc.)
- **Download batch status:** `13` attempted (150.73s wall-clock, <= 180s budget, 30s/video cap), **`11` complete `.mp4`** downloaded into `data/raw/youtube_vsl_v4/`, `1` partial file over 25 MB size cap removed (`9trjbdhheIo`, marked `PARTIAL_OVER_LIMIT`), `1` budget-tail timeout (`sShwhZiIsNU`, `timeout_5s`), **`0 BLOCKED_BOT`**.
- **Git safety:** Created `data/raw/youtube_vsl_v4/.gitignore` (`*\n!.gitignore\n`); verified via `git status -uall --short data/raw/youtube_vsl_v4` that **zero raw `.mp4` videos** are tracked or untracked by git.

---

## 3. Task 2 — M3 Investigation (`download_real_vsl.py`) & Clean Local MediaPipe Inventory

### 3.1 M3 Findings (`VOYA_VSL`)
- `src/khkt_signcam/data/download_real_vsl.py` streams compressed chunks directly from Hugging Face (`https://huggingface.co/datasets/Kateht/VOYA_VSL/resolve/main/Merged`) via HTTP Range Deflate and slices `[1479:1542]` and `[1542:1605]` assuming hands — which empirical inspection (`reports/vsl-v4/p0_parity.md` §5.4) proved are **static FaceMesh landmarks**.
- **Local raw VOYA check:** `data/raw/` contains **zero raw VOYA_VSL landmark/video files** (only label dictionary `data/raw/vsl_labels_huggingface.json`, 154 KB).
- Only the corrupted processed outputs exist locally:
  - `data/processed/real_vsl_train.npz`: `(1932, 35, 162)` — no `signer_id`/`video_id`, corrupted hand slices `[20..161]`
  - `data/processed/real_vsl_test.npz`: `(966, 35, 162)` — no `signer_id`/`video_id`, corrupted hand slices `[20..161]`
  - `public/models/real_vsl_templates.json`: `17.21 MB`, 161 DBA centroids derived from corrupted `real_vsl_train.npz` (**preserved untouched on disk** for backward compatibility; replaced by `public/models/vsl_clean_templates.json`).
- **Important Training Bug Discovered:** Legacy `src/khkt_signcam/ml/finetune_online_vsl.py:411` initialized SignNet from `data/processed/checkpoints/signnet_best.pth`, which had been pretrained on the corrupted FaceMesh `real_vsl_train.npz`! Dropping that corrupted checkpoint and training from clean initialization immediately boosted both Observer and POV generalization.

### 3.2 Clean MediaPipe-Extracted Local Datasets
| Dataset Path | Shape / Count | Signer / Video Metadata | Notes |
|---|---|---|---|
| `data/processed/online_vsl_train.npz` | `(44, 35, 162)` + `(44, 35, 16)` NMM | 36 classes, 3 signers (`local_signer_01`, `local_signer_07`, `qipedc_T`), 33 videos | **Strict Train Only** — zero overlap with `val`/`test` |
| `data/processed/online_vsl_val.npz` | `(30, 35, 162)` + `(30, 35, 16)` NMM | 27 classes, 4 signers (`local_signer_03`, `local_signer_04`, `local_signer_08`, `qipedc_N`), 29 videos | **Strict Hold-Out Val** (checkpoint selection only) |
| `data/processed/online_vsl_test.npz` | `(39, 35, 162)` + `(39, 35, 16)` NMM | 35 classes, 3 signers (`local_signer_05`, `local_signer_10`, `qipedc_B`), 29 videos | **Strict Hold-Out Test** (never seen in train/val) |
| `data/processed/online_vsl_gallery.npz` | `(363, 35, 162)` + `(363, 35, 16)` NMM | 281 gallery-only classes (0 overlap with 36 benchmark classes; 154 samples / 120 classes disjoint from `val+test` signers & videos) | Clean MediaPipe corpus for future vocabulary expansion |
| `data/interim/vid33_3d/` | `33` `.npz` files | Full `pose_3d (T,33,3)`, `left_hand_3d (T,21,3)`, `right_hand_3d (T,21,3)`, `frames (T,162)`, `nmm_frames (T,16)` | Upstream 3D source of `vid33` & `vsl_robot_motion_library.json` |
| `data/interim/qipedc/` | `77` `.npz` files | `frames (T,162)` + `nmm_frames (T,16)` | Upstream source of QIPEDC 25-sign clips (`data/raw/online_vsl/`, 78 videos) |
| `data/interim/youtube_vsl_v4/` (NEW) | `5` `.npz` files (`2,872` frames) | Full dual `frames (T,162)` + `nmm_frames (T,16)` + 3D landmarks | Newly harvested multi-channel phrase/sentence clips (Section 4) |

---

## 4. Task 3 — YouTube VSL Landmark Extraction & Gate 3 / Gate 4 Results

Ran `src/khkt_signcam/data/video_landmark_extractor.py` (`extract_dual_from_video_file` + `check_gate3_window_quality`) on 5 diverse downloaded multi-channel phrase/sentence videos (`data/processed/youtube_vsl_v4_extraction_report.json`):

| YouTube ID | Channel | Type | Signer ID | Extracted Frames (Stride) | Full-Video Gate 3 | Sliding Windows Passed (45f) | Best Window Quality |
|---|---|---|---|---:|---|---:|---:|
| `Gc8rLkVjX6Q` | Trung tâm đào tạo NNKH Hà Nội | `phrase` | `hsl_signer_02` | `378` (stride 4) | **PASS** (`q=0.7325`, hand `64.6%`, pose `69.9%`) | `10 / 12` (`83.33%`) | `0.9181` |
| `0CIhypHnksg` | AnhDai Vu | `phrase` | `anhdaivu_signer_01` | `684` (stride 4) | **PASS** (`q=0.7663`, hand `62.6%`, pose `81.6%`) | `22 / 22` (`100.00%`) | `0.9505` |
| `w7dnttju2IE` | NGUYỄN NGỌC | `sentence` | `ngokimoanh_signer_01` | `452` (stride 4) | **PASS** (`q=0.6507`, hand `35.4%`, pose `83.3%`) | `6 / 14` (`42.86%`) | `0.9310` |
| `39HZLwEB2nA` | PARD Vietnam | `sentence` | `pard_signer_01` | `829` (stride 6) | **PASS** (`q=0.8988`, hand `82.8%`, pose `94.1%`) | `26 / 27` (`96.30%`) | `0.9748` |
| `NP9j2Ztb_nU` | IDEO Vietnam | `sentence` | `ideo_signer_01` | `529` (stride 6) | **PASS** (`q=0.8709`, hand `77.1%`, pose `97.3%`) | `17 / 17` (`100.00%`) | `0.9273` |
| **Total** | **5 distinct channels** | `2 phrase / 3 sentence` | **5 new signers** | **`2,872` frames** | **5 / 5 PASS (100%)** | **`81 / 92` (`88.04%`)** | **`0.9748` max** |

> **Why `vsl_robot_motion_library.json` was NOT blindly expanded with these 5 videos:** These 5 harvested videos are continuous 50s–166s multi-sign lessons/sentences without per-word temporal boundaries. Injecting an unsegmented 90-second sentence video under a single word slug would corrupt the isolated-sign robot motion library. Their clean 3D landmark `.npz` archives are stored in `data/interim/youtube_vsl_v4/` ready for caption/gloss forced-alignment segmentation.

### 4.1 Motion Library Gate 4 & Alias Audit (`public/models/vsl_robot_motion_library.json`)
- **Backup created:** `data/backups/vsl_robot_motion_library.json.bak` (`1,619,788` bytes).
- **Gate 4 Biomechanical Audit (`379` signs, `3,032` keyframes):**
  - `nan_count = 0`
  - `rom_violations = 0` (`elbowX ∈ [-2.30, -0.15]`, `forearmY ∈ [-0.40, 3.14]`, `wristX ∈ [-1.15, 1.15]`, `wristZ ∈ [-0.55, 0.55]`)
  - `quat_norm_violations = 0` (`|‖q‖ - 1| < 1e-2`)
  - `finger_clipping = 0` (all finger curls in `[0, 1]`)
- **Alias Corruption Audit (`#138`):** Confirmed **58 / 379** top-level keys have `key !== slug` (inherited from `QIPEDC_SLUG_TO_POSE_KEY` and fallback pose-key remapping in `vsl_motion_library_builder.py`):
  - **High-severity semantic mismatches (19 examples):** `binh_tinh→bay_gio`, `bai_tap→may_tinh`, `bong_hoa→xinh_xan`, `can_nuoc→nuoc_tuong`, `cay_xanh→mua_thu`, `con_ca→con_rua`, `con_cho→dong_vat`, `con_ngua→huou_cao_co`, `dung_lai→dang_sau`, `hen_gap_lai→doi_dien`, `hoc_tap→hoa_hoc`, `lop_hoc→bang_con`, `mat_trang→nam_ngoai`, `me_oi→ma_hong`, `nghi_ngoi→mat_ngu`, `sach_vo→ngu_van`, `ten_gi→ai`, `truong_hoc→ba_lo`, `uong_thuoc→hieu_thuoc`.
  - **Near-synonym / broad-category aliases (39 examples):** `an→bun_mam`, `an_sang→banh_mi`, `anh_chi_em→anh_em`, `ban_be→ban_than_2`, `bo_oi→ba_bo`, `but_viet→but_bi`, `chao_ban→lam_quen`, `cho_mua_ban→ban_hang`, `con_cai→tre_con_con_nit`, `con_lon→con_heo`, `di_benh_vien→benh_vien`, `kham_benh→cham_soc_suc_khoe`, `khoe_khong→khoi_benh`, `khong_dong_y→khong_nen`, `ong_ba→ong_noi`, `rat_vui→vui_mung`, `troi_lanh→mua_dong`, `troi_nang→buoi_trua`, `vui_ve→thich_thu`, `yeu_thuong→thuong_yeu`, etc.
  - Preserved untouched to maintain 100% compatibility with existing Direction B / Vitest / Python tests; flagged in backlog for targeted re-recording / semantic relabeling.

---

## 5. Task 4 — Clean Real VSL Templates (`public/models/vsl_clean_templates.json`)

Built via [`src/khkt_signcam/data/build_clean_templates.py`](../../src/khkt_signcam/data/build_clean_templates.py) strictly from `data/processed/online_vsl_train.npz` ONLY (verified via `verify_train_only_disjoint` against both `val` and `test`):

- **File size:** **`2,360,928` bytes (`2.252 MB`)** — **7.6× smaller** than corrupted `real_vsl_templates.json` (`17.21 MB`, preserved on disk).
- **Zero-leakage metadata:** `split: "train_only"`, `signer_disjoint: true`, `video_disjoint: true`, `trainSigners: ["local_signer_01", "local_signer_07", "qipedc_T"]`, `excludedHoldoutSigners: ["local_signer_03", "local_signer_04", "local_signer_05", "local_signer_08", "local_signer_10", "qipedc_B", "qipedc_N"]`.
- **Contents:**
  - `observer`: **44** real MediaPipe sequences covering all **36** classes (`seqLen=35`, `featureDim=162`, `featureLayout="observer_162"`, rounded to 3 decimals).
  - `pov`: **44** 45° downward-pitch ego-projected sequences covering all **36** classes (`seqLen=35`, `featureDim=162`, `featureLayout="pov_162"` matching JS `extractPovFrameVector`).
- **Sanity benchmark (unweighted 1-NN L2 on strict hold-out `val + test`, N = 69):**
  - **Observer (`observer_162`):** **Top-1 = `43.48%`**, **Top-5 = `68.12%`** (vs `0.00% / 2.90%` for synthetic `defaultDataset`).
  - **Simulated 45° POV (`pov_162`):** **Top-1 = `52.17%`**, **Top-5 = `72.46%`** (vs `0.00% / 0.00%` baseline).

---

## 6. Task 5 — SignNet v4 Retrain (Observer + Augmented POV 30°–70° + 10–20 FPS Drops)

Implemented in [`src/khkt_signcam/data/pov_projection.py`](../../src/khkt_signcam/data/pov_projection.py) and [`src/khkt_signcam/ml/train_signnet_v4.py`](../../src/khkt_signcam/ml/train_signnet_v4.py):
- **Backups created BEFORE overwriting:**
  - `data/backups/signnet_vsl_fp32.onnx.bak` (`1,104,556` B)
  - `data/backups/signnet_vsl_int8.onnx.bak` (`298,308` B)
  - `data/backups/signnet_vsl_manifest.json.bak` (`3,193` B)
- **Zero-leakage training setup:**
  - Trained strictly on `online_vsl_train.npz` (N=44, 36 classes, 3 train signers; `_assert_zero_leakage` enforced).
  - Clean initialization (`pretrained_ckpt=None`, removing corrupted FaceMesh `signnet_best.pth` weights).
  - Dual-view augmentation: 16-angle pre-projected `30°–70°` downward-pitch POV pool (`yaw ±12°`, `roll ±8°`, camera anchor & focal jitter) + Observer feature-aware anthropometric jitter (strictly preserving binary presence flags `[0, 10, 88, 157]` and absent-hand zeros) + temporal speed warp (`0.78×–1.25×`, `±3f` shift) + simulated **10–20 FPS camera frame drop & repeat** (`keep_ratio 0.35–0.70`) + `label_smoothing=0.12`, `weight_decay=1e-2`, `100` epochs, cosine annealing.
  - Checkpoint selected strictly on `val_observer + val_pov45` (`online_vsl_val.npz`); `test` (`online_vsl_test.npz`) was NEVER used for training or checkpoint selection.

### 6.1 Quality Gate 1 — Before vs After (Strict Signer- & Video-Disjoint Hold-Out, INT8 ONNX)

| Evaluation Split & View | BEFORE Top-1 | AFTER Top-1 | Δ Top-1 | BEFORE Top-5 | AFTER Top-5 | Δ Top-5 | BEFORE Macro-F1 (present) | AFTER Macro-F1 (present) | BEFORE Loss | AFTER Loss |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Test Observer (`N=39`)** | `38.46%` | **`43.59%`** | **`+5.13 pp`** | `58.97%` | **`61.54%`** | **`+2.57 pp`** | `26.05%` | **`33.20%`** | `2.5732` | **`2.3752`** |
| **Val Observer (`N=30`)** | `66.67%` | **`76.67%`** | **`+10.00 pp`** | `76.67%` | **`80.00%`** | **`+3.33 pp`** | `61.60%` | **`75.31%`** | `1.4529` | **`1.2966`** |
| **Val+Test Observer (`N=69`)** | `50.72%` | **`57.97%`** | **`+7.25 pp`** | `66.67%` | **`69.57%`** | **`+2.90 pp`** | `42.57%` | **`49.06%`** | `2.0861` | **`1.9063`** |
| **Test POV 45° (`N=39`)** | `0.00%` | **`41.03%`** | **`+41.03 pp`** | `23.08%` | **`64.10%`** | **`+41.02 pp`** | `0.00%` | **`29.90%`** | `4.1964` | **`2.4427`** |
| **Val POV 45° (`N=30`)** | `0.00%` | **`73.33%`** | **`+73.33 pp`** | `16.67%` | **`83.33%`** | **`+66.66 pp`** | `0.00%` | **`68.52%`** | `4.4268` | **`1.3236`** |
| **Val+Test POV 45° (`N=69`)** | `0.00%` | **`55.07%`** | **`+55.07 pp`** | `20.29%` | **`72.46%`** | **`+52.17 pp`** | `0.00%` | **`45.78%`** | `4.2966` | **`1.9562`** |
| **Test POV 30° (`N=39`)** | `2.56%` | **`38.46%`** | **`+35.90 pp`** | `23.08%` | **`58.97%`** | **`+35.89 pp`** | `0.63%` | **`28.38%`** | `4.1586` | **`2.3765`** |
| **Test POV 60° (`N=39`)** | `0.00%` | **`41.03%`** | **`+41.03 pp`** | `17.95%` | **`64.10%`** | **`+46.15 pp`** | `0.00%` | **`29.90%`** | `4.2611` | **`2.4938`** |

> **Honest Gate 1 Threshold Disclosure:** Although SignNet v4 improved EVERY Observer metric (`+5.13` to `+10.00 pp`) and eliminated the POV collapse (`0.00% → 41.03%` Test / `55.07%` Val+Test), strict Gate 1 production thresholds (`Top-1 >= 70%`, `Top-5 >= 85%`, `F1 >= 65%` on unseen `test`) are **not yet met** on `test` (`43.59%` Obs / `41.03%` POV45) because the clean labeled training split has only **44 base sequences across 36 classes** (`~1.22` clips/class, 3 training signers). Reaching `>= 70%` signer-independent Test Top-1 requires multi-signer isolated-word labeling of the harvested YouTube corpus (at least 10–20 distinct signers/class).

### 6.2 Quality Gate 2 — Honest Overfitting & Generalization Gap Report

| Model & View | Train Top-1 | Val Top-1 | Test Top-1 | Train–Val Gap | Train–Test Gap | Overfitting Detected (`> 15%`) |
|---|---:|---:|---:|---:|---:|---|
| **BEFORE Baseline (Observer)** | `100.00%` | `66.67%` | `38.46%` | `33.33%` | `61.54%` | `true` |
| **AFTER SignNet v4 (Observer)** | `100.00%` | **`76.67%`** | **`43.59%`** | **`23.33%`** (-10.00pp) | **`56.41%`** (-5.13pp) | `true` (reduced, still data-limited) |
| **AFTER SignNet v4 (POV 45°)** | `100.00%` | **`73.33%`** | **`41.03%`** | **`26.67%`** | **`58.97%`** | `true` (data-limited) |

### 6.3 ONNX Parity, Size & Deployment Verification
- **PyTorch ↔ FP32 ONNX (`N=78` = 39 Observer + 39 POV45):** `max_abs_diff = 2.0266e-6` (`tol = 1e-3`), `batch1_max_abs_diff = 1.1921e-6`, `cosine_similarity = 1.0`, `argmax_match_rate = 100.0%` → **PASS**.
- **FP32 ↔ INT8 ONNX (`N=78`):** `cosine_similarity = 0.999968`, `argmax_match_rate = 100.0%`, `max_abs_diff = 0.10875` → **PASS**.
- **Latency & Size (CPU):** FP32 `1,104,556` B (`0.38 ms`), INT8 `298,308` B (`0.71 ms`).
- **Deployment Decision:** `obs_test_ok: true`, `obs_vt_ok: true`, `pov_gain_top1_pp: +41.03`, `pov_gain_top5_pp: +41.02`, `parity_ok: true` → **`deployed_to_public: true`** (`public/models/signnet_vsl_fp32.onnx`, `public/models/signnet_vsl_int8.onnx`, `public/models/signnet_vsl_manifest.json` updated; originals preserved in `data/backups/*.bak`).

---

## 7. Verbatim `pytest` Verification Output

Command: `.\.venv\Scripts\pytest.exe src\khkt_signcam\ -q` (exit code `0`):

```text
..................sss................................................... [ 43%]
........................................................................ [ 87%]
.....................                                                    [100%]
-- Docs: https://docs.pytest.org/en/stable/how-to/capture-warnings.html
162 passed, 3 skipped, 49 warnings in 90.79s (0:01:30)
```

---

## 8. Backlog (Out of Scope for Phase 3)
1. **Isolated-word segmentation of harvested YouTube clips:** Align subtitles/captions on the 11 downloaded YouTube phrase/sentence videos (and remaining 155 verified manifest URLs) to extract labeled isolated-word train clips across 10+ signers to push SignNet Test Top-1 past the 70% Gate 1 bar.
2. **Fix 58/379 alias corruptions in `vsl_robot_motion_library.json`:** Replace the 19 high-severity mismatched aliases (`binh_tinh→bay_gio`, `con_ca→con_rua`, `me_oi→ma_hong`, etc.) once real sign clips are recorded/segmented, coordinating with Direction B tests.
3. **Wire `public/models/vsl_clean_templates.json` and updated `signnet_vsl_int8.onnx` (`version: "3.0.0-v4-observer-pov"`) in JS runtime:** Handled by Phase 1–2 JS workers (strictly outside Phase 3 file ownership).
