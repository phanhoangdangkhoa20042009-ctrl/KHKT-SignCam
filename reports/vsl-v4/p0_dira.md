# VSL v4 Phase 0 — Chiều A (Observer & POV) Hold-Out Baseline Report

- **Worker:** `v4-p0-dira`
- **Date:** 2026-12-14
- **Harness:** [`scripts/bench/vsl_dir_a_eval.mjs`](../../scripts/bench/vsl_dir_a_eval.mjs)
- **Command:** `node scripts/bench/vsl_dir_a_eval.mjs` (exit code `0`, duration `17s`, zero edits to `src/`)
- **Scope:** Read-only baseline benchmark of the **REAL current JS/TS recognition pipeline** (`ObserverPipeline`, `PovPipeline`, `DtwGestureClassifier`, `DecisionGate`, `SignNetInference`, `FrameQualityChecker`, `isFrameQualityBlocked`, `DatasetStore`) on a strict signer-disjoint and video-disjoint hold-out set from local `data/processed/online_vsl_*.npz`.

---

## 1. Executive Summary — Exact Baseline Metrics

### Primary Production Baseline (Strict Hold-Out `val + test`, N = 69, 36 classes, 7 signers, 58 videos)

| Mode / Pipeline Track | Camera View | Top-1 (%) | Top-5 (%) | Macro-F1 (%) | % No-Output | % Single Letter/Digit (of all / of emitted) | Emitted Sources |
|---|---|---:|---:|---:|---:|---:|---|
| **`CURRENT_PROD_OBSERVER`** | Real Observer | **0.00%** | **1.45%** | **0.00%** | **72.46%** (50/69) | **0.00%** (0.00%) | `none:50`, `static-heuristic:12`, `signnet-real:7` |
| **`CURRENT_PROD_POV` (`isWebcamMode: true`)** | **SIMULATED 45° POV** | **0.00%** | **0.00%** | **0.00%** | **88.41%** (61/69) | **0.00%** (0.00%) | `none:61`, `signnet-real:8` |
| **`CURRENT_PROD_POV` (`isWebcamMode: false` / Hat Ego-Filter)** | **SIMULATED 45° POV** | **0.00%** | **0.00%** | **0.00%** | **88.41%** (61/69) | **0.00%** (0.00%) | `none:61`, `signnet-real:8` |

### Primary Production Baseline (Strict Test-Only Subset `test`, N = 39, 35 classes, 3 signers, 29 videos)

| Mode / Pipeline Track | Camera View | Top-1 (%) | Top-5 (%) | Macro-F1 (%) | % No-Output | % Single Letter/Digit |
|---|---|---:|---:|---:|---:|---:|
| **`CURRENT_PROD_OBSERVER`** | Real Observer | **0.00%** | **2.56%** | **0.00%** | **74.36%** (29/39) | **0.00%** |
| **`CURRENT_PROD_POV` (both ego options)** | **SIMULATED 45° POV** | **0.00%** | **0.00%** | **0.00%** | **89.74%** (35/39) | **0.00%** |

> **Important POV Disclosure:** Local `data/` does not contain a separate labeled head-mounted POV hold-out corpus. POV metrics above use **`SIMULATED_45DEG_POV_PROJECTION`** (reconstructing 3D hand landmarks from each Observer hold-out clip, applying ego-view mirror + 45° downward pitch around the wearer's forehead anchor + perspective foreshortening, then feeding into the real `FrameQualityChecker` + `PovPipeline` + `SignNetInference`).

### Diagnostic Reference Baselines (Same N = 69 / N = 39 Strict Hold-Out — Isolating Root Causes)

| Diagnostic Track | Split N=69 Top-1 / Top-5 / Macro-F1 / No-Out | Split N=39 Top-1 / Top-5 / Macro-F1 / No-Out | What It Isolates |
|---|---|---|---|
| `DIAG_DTW_DIRECT_OBS_VS_PROD_SYNTHETIC` | 0.00% / 2.90% / 0.00% / **100.00%** | — | Real Observer clips have DTW dist `min=3.549, med=4.602 >> 2.3` vs synthetic `defaultDataset` |
| `DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM` | 1.45% / 10.14% / 1.85% / **79.71%** | — | Even WITH real `online_vsl_train` templates, streaming `ObserverPipeline` + Quality Gate + `DecisionGate` (`conf>=0.65`) kills DTW to 1/69 hits |
| `DIAG_DTW_DIRECT_OBS_CURRENT_MAX23` | 43.48% / 71.01% / 40.19% / 33.33% | — | Clean 35f DTW on real `train` (N=44), with current `featureLayout='pov'` bug + `maxAllowedDistance=2.3` |
| `DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED` | **49.28%** / **71.01%** / **40.34%** / 0.00% | 35.90% / 64.10% / 23.21% / 0.00% | Fixing `featureLayout: 'observer'` + removing 2.3 cap & cluster filter (+5.80pp Top-1!) |
| `DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_UNGATED` | **50.72%** / **66.67%** / **42.57%** / 0.00% | **38.46%** / **58.97%** / **26.05%** / 0.00% | Unwired `public/models/signnet_vsl_int8.onnx` (exact match to `signnet_vsl_manifest.json`!) |
| `DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_GATED` | 28.99% / 28.99% / 31.39% / **71.01%** | 17.95% / 17.95% / 18.10% / **82.05%** | Current `inferenceLoopController.js:697` gate (`conf>=0.65 && margin>=0.10`) rejects 71–82% of real predictions |
| `DIAG_OBSERVER_SIGNNET_VSL36_RECON_UNGATED` | 43.48% / 66.67% / 35.85% / 0.00% | — | -7.24pp drop when passed through JS `extractObserverFrameVector` (confirms left-only auto-mirror M1) |
| `DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED` | **0.00%** / 21.74% / **0.00%** / 0.00% | 0.00% / 25.64% / 0.00% / 0.00% | Complete collapse when `extractPovFrameVector` 162-dim vectors are fed into Observer-trained SignNet |
| `DIAG_POV_SIM45_SIGNNET_VSL36_GATED` | **0.00%** / 0.00% / **0.00%** / **98.55%** | 0.00% / 0.00% / 0.00% / **100.00%** | Gated POV SignNet emits virtually nothing |
| `DIAG_PROD_POV_SIM45_NO_QUALITY_GATE` | 0.00% / 1.45% / 0.00% / 72.46% | — | Disabling Quality Gate 3 recovers `completedSeqs: 33 -> 72` (+118%) on 45° POV clips |

---

## 2. Dataset Split Proof (Zero Signer & Zero Video Leakage)

Inspected all local datasets under `data/` and `public/models/`:
- `data/processed/online_vsl_{train,val,test}.npz` + `data/processed/online_vsl_split_audit.json` (QIPEDC MOET + local 33 videos, verified leak-free) — **SELECTED as primary hold-out benchmark**.
- `data/processed/real_vsl_{train,test}.npz` (1,932 train / 966 test, 161 VOYA classes) & `public/models/real_vsl_templates.json` (17.2 MB, 161 DBA centroids) — **NOT selected for ground-truth hold-out** because: (a) no `signer_id`/`video_id` arrays exist in `real_vsl_*.npz`, and (b) hand feature slices `[20..161]` in `real_vsl_*.npz` are corrupted (confirmed independently by our `CURRENT_PROD` false `mien_dien_nuoc_mi_an_ma_trung` emissions and `v4-p0-parity` M3).
- `data/interim/vid33_3d/*.npz` (33 files with full `pose_3d`/`left_hand_3d`/`right_hand_3d`) and `data/interim/qipedc/*.npz` (77 files) — upstream sources of `online_vsl_*.npz`.

Programmatically verified by `scripts/bench/vsl_dir_a_eval.mjs` at runtime:

| Split | Samples (N) | Classes | Unique Videos | Signers |
|---|---:|---:|---:|---|
| `online_vsl_train.npz` | 44 | 36 | 33 | `local_signer_01`, `local_signer_07`, `qipedc_T` |
| `online_vsl_val.npz` | 30 | 27 | 29 | `local_signer_03`, `local_signer_04`, `local_signer_08`, `qipedc_N` |
| `online_vsl_test.npz` | 39 | 35 | 29 | `local_signer_05`, `local_signer_10`, `qipedc_B` |
| **Combined Hold-Out (`val + test`)** | **69** | **36** | **58** | `local_signer_03`, `local_signer_04`, `local_signer_05`, `local_signer_08`, `local_signer_10`, `qipedc_B`, `qipedc_N` |

- **`signer_disjoint`:** `true` (`train ∩ holdout = 0`, `val ∩ test = 0`)
- **`video_disjoint`:** `true` (`train ∩ holdout = 0`, `val ∩ test = 0`)
- **Ground-truth single-letter/digit classes:** `0 / 36` (all 36 hold-out classes are real multi-morpheme VSL vocabulary signs).
- **Landmark reconstruction parity (162-dim → 3D Pose+Hands → `extractObserverFrameVector`):** `hand[20..157] meanAbsErr = 0.026672`, `arm[0..19] meanAbsErr = 0.108260`.

---

## 3. Code Audit & Root-Cause Findings (`file:line`)

### Finding A1 (CRITICAL): Production `DatasetStore` Loads ONLY Synthetic POV Templates & 100% Single-Char Static Pool
- `src/main.js:65-66` initializes `DatasetStore('dataset_pov')` and `DatasetStore('dataset_observer')`.
- `src/data/datasetStore.js:27` populates both stores exclusively from `getBaselineDataset()` in `src/data/defaultDataset.js:380-432` (**465 synthetic samples across 93 classes**). `getRealVslDataset()` (`src/data/realVslTemplates.js:81`) has **zero runtime callers** in `src/`.
- `defaultDataset.js:98` generates every frame via `extractPovFrameVector(...)` — even for `dataset_observer`! Moreover, `generateRealisticVariants()` (`defaultDataset.js:295-297`) uses unseeded `Math.random()`, making DTW behavior non-deterministic across runs.
- **Measured impact:** Real Observer hold-out sequences have DTW distances of **`min = 3.549, median = 4.602, max = 7.641`** against `dataset_observer` — **100% (69/69) exceed `maxAllowedDistance = 2.3`** (`observerPipeline.js:22`, `dtwClassifier.js:1129`). Production DTW emits **0/69** dynamic predictions!
- **Single-letter/digit trap:** **40 / 93 classes (43.0%)** in `defaultDataset.js` are `letter_*` (29) + `so_0..so_10` (11), and **`160 / 160 (100.0%)` of `DtwGestureClassifier.staticSamples`** (templates with `maxRange < staticMotionThreshold = 0.015`, `dtwClassifier.js:842`) are `letter_*/so_*`! Whenever Step 4B `predictStatic()` (`observerPipeline.js:264`, `povPipeline.js:255`) fires during a user hold, **100% of its candidate pool consists of single letters/digits**.

### Finding A2 (CRITICAL): Wrong SignNet ONNX Model Wired in Production + Over-Aggressive Gate
- `src/app/lifecycle/lazySubsystemLoader.js:21` constructs `new SignNetInference()` with no options, which defaults in `src/domains/sign-recognition/signNetInference.js:114-115` to `/models/signnet_int8.onnx` (161 VOYA classes with corrupted hand slices — zero exact overlap with the 36 `online_vsl` classes).
- Clean leak-free `public/models/signnet_vsl_int8.onnx` + `public/models/signnet_vsl_manifest.json` (36 classes) has **0 references in `src/`**.
- **Measured impact:**
  - Wired `signnet_int8.onnx` produces only **7/69** gated emissions in Observer and **8/69** in POV — **100% wrong VOYA hallucinations** (`cuoi_nhech_mep`, `mien_dien_nuoc_mi_an_ma_trung`, `mach_nam`, `kha_nang`).
  - Unwired `signnet_vsl_int8.onnx` immediately scores **50.72% Top-1 / 66.67% Top-5 / 42.57% Macro-F1** on `val+test (N=69)` and **38.46% / 58.97% / 26.05%** on `test (N=39)` (matching `signnet_vsl_manifest.json` verbatim).
  - However, `src/app/loop/inferenceLoopController.js:697` gates SignNet with `confidence >= 0.65 && margin >= 0.10`, which rejects **71.01% (49/69)** of `val+test` predictions (`82.05%` on `test`), cutting gated Top-1 down to **28.99%** (`17.95%` on `test`).

### Finding A3 (CRITICAL): `FrameQualityChecker` Destroys 45° POV (`45.98%` Frames Blocked) & Damages Observer (`16.36%` Blocked)
- `src/vision/filters/frameQualityChecker.ts:167-209` (`detectClothConfusion`) flags a hand as "cloth confusion" when `palmLength < 0.035` (with `closeCount >= 3` tips within `0.05` of wrist) OR `palmLength < 0.06` with `unnaturalAngles >= 3` (`angle > 2.8 rad`).
- `src/vision/filters/frameQualityChecker.ts:211-267` (`computeStability`) computes `consistency = netDisplacement / pathLength` over a 5-frame window; `isFrameQualityBlocked` (`inferenceLoopController.js:38`) blocks any frame with `landmarkStability < 0.25`.
- **Measured impact on N = 69 hold-out clips (`3,312` frames):**
  - **Observer:** **542 / 3,312 frames blocked (`16.36%`), affecting 68 / 69 clips** — `landmarkStability < 0.25`: **456 frames** (legitimate oscillatory/reversing VSL motions like waving/nodding have `netDisplacement << pathLength`!), `clothConfusion`: **112 frames**, `edgeProximity > 0.95`: **2 frames**.
  - **45° Simulated POV:** **1,523 / 3,312 frames blocked (`45.98%`), affecting 69 / 69 (100%) clips** — **`clothConfusion`: 1,333 frames** (45° perspective foreshortening shrinks 2D projected `palmLength` & tip-to-wrist distances!), `landmarkStability < 0.25`: **451 frames**. This cuts segmented sequences in half (`completedSeqs: 33` vs `72` with Quality Gate off).

### Finding A4 (HIGH): `ObserverPipeline` DTW Bug (`featureLayout='pov'`), Distance/Confidence Mismatch, and `static-heuristic` Hijack
- `src/recognition/pipelines/observerPipeline.js:22` instantiates `new DtwGestureClassifier({ k: 3, maxAllowedDistance: 2.3, useClustering: true })` **without `featureLayout: 'observer'`**, so `dtwClassifier.js:745-747` defaults to `FEATURE_LAYOUTS.POV` (computing direction velocity from stationary shoulder `[1,2]/[11,12]` instead of `wristRel [5,6]/[15,16]`).
- Fixing `featureLayout: 'observer'` + removing the hard `2.3` cutoff & cluster pre-filter boosts direct real-template DTW from **43.48% → 49.28% Top-1 (+5.80pp)** on N=69.
- Yet streaming `DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM` still collapses to **1.45% Top-1 (1/69 dynamic-dtw emission)** because:
  1. `dtwClassifier.js:1164` computes `confidence = rawRatio * 0.4 + Math.max(0, 1 - bestDist / 2.3) * 0.6`, while `observerPipeline.js:46` sets `DecisionGate({ minConfidence: 0.65 })`. That mathematically forces `bestDist < 1.34` even with unanimous kNN votes — rejecting >60% of real cross-signer matches whose median DTW distance is **`1.631`**!
  2. `staticSigns.js` (`detectStaticSign`) fires false positives (`tuyet_voi`×8–9, `chao_ban`×2, `chien_thang`×1, `khong_dong_y`×1) on **12–13 / 69 clips** during natural brief holds before or after motion, overriding dynamic recognition.

### Finding A5 (CRITICAL): Complete POV-to-Observer Feature Collapse on SignNet (`50.72% → 0.00%`)
- `src/app/loop/inferenceLoopController.js:305,311-314` passes `povPipeline.takeCompletedSequence()` (extracted via `extractPovFrameVector`, where `[0..19]` encodes wrist + extrapolated virtual arm) straight into Observer-trained SignNet ONNX (`[0..19]` = real Pose shoulder + elbowRel + wristRel).
- **Measured impact:** `DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED` drops from **50.72% → 0.00% Top-1** (`Top-5: 21.74%`, gated No-output: **98.55%** on N=69 and **100.00%** on test N=39).

---

## 4. Full Verbatim Benchmark Output

Executed via `node scripts/bench/vsl_dir_a_eval.mjs` (exit code `0`):

```text
================================================================================
VSL v4 PHASE 0 — CHIEU A (OBSERVER & POV) HOLD-OUT BASELINE BENCHMARK
================================================================================

[1] DATASET SPLIT PROOF (data/processed/online_vsl_{train,val,test}.npz)
  signer_disjoint : true (train∩holdout=0, val∩test=0)
  video_disjoint  : true (train∩holdout=0, val∩test=0)
  train           : N=44, classes=36, videos=33, signers=[local_signer_01, local_signer_07, qipedc_T]
  val             : N=30, classes=27, videos=29, signers=[local_signer_03, local_signer_04, local_signer_08, qipedc_N]
  test            : N=39, classes=35, videos=29, signers=[local_signer_05, local_signer_10, qipedc_B]
  HOLD-OUT (v+t)  : N=69, classes=36, videos=58, signers=[local_signer_03, local_signer_04, local_signer_05, local_signer_08, local_signer_10, qipedc_B, qipedc_N]
  GT single-char  : 0 / 36 classes (all 36 GT classes are multi-morpheme VSL words)
  POV data note   : SIMULATED_45DEG_POV_PROJECTION (real head-mounted POV clips not separated in data/)

[2] LANDMARK RECONSTRUCTION PARITY (162-dim -> 3D Pose+Hands -> extractObserverFrameVector)
  hand[20..157] meanAbsErr=0.026672, maxAbsErr=2.386744
  arm[0..19]    meanAbsErr=0.10826, maxAbsErr=0.788951

[3] PRODUCTION PIPELINE WIRING AUDIT (src/ runtime defaults)
  DatasetStore baseline : 465 synthetic samples, 93 classes (40 are letter_*/so_*)
  DTW staticSamples pool: 160/160 (100%) are single letter_*/so_* templates!
  real_vsl_templates    : loaded=false (161 VOYA centroids unused in DatasetStore)
  ObserverPipeline DTW  : featureLayout='pov' (BUG: defaults to 'pov' instead of 'observer')
  SignNetInference      : default='/models/signnet_int8.onnx' (161 VOYA classes); unwired='/models/signnet_vsl_int8.onnx' (36 classes)

[4] PRIMARY & DIAGNOSTIC RESULTS — STRICT HOLD-OUT (val + test, N=69, 36 classes)
  Track                                       | Top-1% | Top-5% | MacroF1% | NoOut% | 1-Char% (ofEmit%) | Sources
  --------------------------------------------+--------+--------+----------+--------+-------------------+----------------------
  CURRENT_PROD_OBSERVER                       |   0.00 |   1.45 |     0.00 |  72.46 |       0.0% (0.0%) | none:50,signnet-real:7,static-heuristic:12
  CURRENT_PROD_POV_SIM45_WEBCAM_OPT           |   0.00 |   0.00 |     0.00 |  88.41 |       0.0% (0.0%) | none:61,signnet-real:8
  CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER       |   0.00 |   0.00 |     0.00 |  88.41 |       0.0% (0.0%) | none:61,signnet-real:8
  DIAG_PROD_POV_SIM45_NO_QUALITY_GATE         |   0.00 |   1.45 |     0.00 |  72.46 |       0.0% (0.0%) | none:50,static-heuristic:9,signnet-real:10
  DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME      |   0.00 |   0.00 |     0.00 | 100.00 |       0.0% (0.0%) | none:69
  DIAG_STATIC_DTW_BIAS_POV_MIDFRAME           |   0.00 |   0.00 |     0.00 | 100.00 |       0.0% (0.0%) | none:69
  DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM         |   1.45 |  10.14 |     1.85 |  79.71 |       0.0% (0.0%) | none:55,static-heuristic:13,dynamic-dtw:1
  DIAG_POV_SIM45_REAL_TRAIN_DTW_STREAM        |   0.00 |   0.00 |     0.00 | 100.00 |       0.0% (0.0%) | none:69
  DIAG_DTW_DIRECT_OBS_CURRENT_MAX23           |  43.48 |  71.01 |    40.19 |  33.33 |       0.0% (0.0%) | dtw-direct:46,none:23
  DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED   |  49.28 |  71.01 |    40.34 |   0.00 |       0.0% (0.0%) | dtw-direct:69
  DIAG_DTW_DIRECT_OBS_VS_PROD_SYNTHETIC       |   0.00 |   2.90 |     0.00 | 100.00 |       0.0% (0.0%) | none:69
  DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_UNGATED  |  50.72 |  66.67 |    42.57 |   0.00 |       0.0% (0.0%) | signnet-vsl-36:69
  DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_GATED    |  28.99 |  28.99 |    31.39 |  71.01 |       0.0% (0.0%) | signnet-vsl-36:20,none:49
  DIAG_OBSERVER_SIGNNET_VSL36_RECON_UNGATED   |  43.48 |  66.67 |    35.85 |   0.00 |       0.0% (0.0%) | signnet-vsl-36:69
  DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED        |   0.00 |  21.74 |     0.00 |   0.00 |       0.0% (0.0%) | signnet-vsl-36:69
  DIAG_POV_SIM45_SIGNNET_VSL36_GATED          |   0.00 |   0.00 |     0.00 |  98.55 |       0.0% (0.0%) | none:68,signnet-vsl-36:1

[5] STRICT TEST-ONLY SUBSET (test, N=39, 35 classes)
  Track                                       | Top-1% | Top-5% | MacroF1% | NoOut% | 1-Char% (ofEmit%) | Sources
  --------------------------------------------+--------+--------+----------+--------+-------------------+----------------------
  CURRENT_PROD_OBSERVER                       |   0.00 |   2.56 |     0.00 |  74.36 |       0.0% (0.0%) | none:29,signnet-real:2,static-heuristic:8
  CURRENT_PROD_POV_SIM45_WEBCAM_OPT           |   0.00 |   0.00 |     0.00 |  89.74 |       0.0% (0.0%) | none:35,signnet-real:4
  CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER       |   0.00 |   0.00 |     0.00 |  89.74 |       0.0% (0.0%) | none:35,signnet-real:4
  DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED   |  35.90 |  64.10 |    23.21 |   0.00 |       0.0% (0.0%) | dtw-direct:39
  DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_UNGATED  |  38.46 |  58.97 |    26.05 |   0.00 |       0.0% (0.0%) | signnet-vsl-36:39
  DIAG_OBSERVER_SIGNNET_VSL36_NATIVE_GATED    |  17.95 |  17.95 |    18.10 |  82.05 |       0.0% (0.0%) | none:32,signnet-vsl-36:7
  DIAG_POV_SIM45_SIGNNET_VSL36_UNGATED        |   0.00 |  25.64 |     0.00 |   0.00 |       0.0% (0.0%) | signnet-vsl-36:39
  DIAG_POV_SIM45_SIGNNET_VSL36_GATED          |   0.00 |   0.00 |     0.00 | 100.00 |       0.0% (0.0%) | none:39

[6] TELEMETRY, QUALITY GATE 3 & DTW DISTANCE BREAKDOWN (Hold-out N=69)
  CURRENT_PROD_OBSERVER:
    emitted=19/69, noOutput=50/69, singleChar=0/69 (0% of emitted)
    sources={"none":50,"signnet-real":7,"static-heuristic":12}, rejects={"signnet_low_conf":40,"not_segmented_or_no_dtw_pass":10}
    topEmitted=[tuyet_voi(8), cuoi_nhech_mep(3), mien_dien_nuoc_mi_an_ma_trung(3), chao_ban(2), vo_duyen_bac(1), chien_thang(1), khong_dong_y(1)]
    qualityGateBlockedFrames=542/3312 (16.36%), reasons={"clothConfusion":112,"edgeProximityGt095":2,"landmarkStabilityLt025":456}, clipsWithQualityBlock=68/69, completedSeqs=66, egoFilteredFrames=0
  CURRENT_PROD_POV_SIM45_WEBCAM_OPT:
    emitted=8/69, noOutput=61/69, singleChar=0/69 (0% of emitted)
    sources={"none":61,"signnet-real":8}, rejects={"signnet_low_conf":19,"quality_gate_blocked":27,"not_segmented_or_no_dtw_pass":15}
    topEmitted=[mach_nam(3), kha_nang(2), mien_dien_nuoc_mi_an_ma_trung(2), buon_tham(1)]
    qualityGateBlockedFrames=1523/3312 (45.98%), reasons={"clothConfusion":1333,"edgeProximityGt095":0,"landmarkStabilityLt025":451}, clipsWithQualityBlock=69/69, completedSeqs=33, egoFilteredFrames=0
  CURRENT_PROD_POV_SIM45_HAT_EGO_FILTER:
    emitted=8/69, noOutput=61/69, singleChar=0/69 (0% of emitted)
    sources={"none":61,"signnet-real":8}, rejects={"signnet_low_conf":19,"quality_gate_blocked":27,"not_segmented_or_no_dtw_pass":15}
    topEmitted=[mach_nam(3), kha_nang(2), mien_dien_nuoc_mi_an_ma_trung(2), buon_tham(1)]
    qualityGateBlockedFrames=1523/3312 (45.98%), reasons={"clothConfusion":1333,"edgeProximityGt095":0,"landmarkStabilityLt025":451}, clipsWithQualityBlock=69/69, completedSeqs=33, egoFilteredFrames=0
  DIAG_PROD_POV_SIM45_NO_QUALITY_GATE:
    emitted=19/69, noOutput=50/69, singleChar=0/69 (0% of emitted)
    sources={"none":50,"static-heuristic":9,"signnet-real":10}, rejects={"signnet_low_conf":44,"not_segmented_or_no_dtw_pass":6}
    topEmitted=[tuyet_voi(7), kha_nang(6), mien_dien_nuoc_mi_an_ma_trung(2), buon_tham(1), hap_dan(1), chao_ban(1), chien_thang(1)]
    qualityGateBlockedFrames=0/3312 (0%), reasons={"clothConfusion":0,"edgeProximityGt095":0,"landmarkStabilityLt025":0}, clipsWithQualityBlock=0/69, completedSeqs=72, egoFilteredFrames=0
  DIAG_STATIC_DTW_BIAS_OBSERVER_MIDFRAME:
    emitted=0/69, noOutput=69/69, singleChar=0/69 (0% of emitted)
    sources={"none":69}, rejects={"static_dtw_rejected":69}
    topEmitted=[]
  DIAG_STATIC_DTW_BIAS_POV_MIDFRAME:
    emitted=0/69, noOutput=69/69, singleChar=0/69 (0% of emitted)
    sources={"none":69}, rejects={"static_dtw_rejected":69}
    topEmitted=[]
  DIAG_OBSERVER_REAL_TRAIN_DTW_STREAM:
    emitted=14/69, noOutput=55/69, singleChar=0/69 (0% of emitted)
    sources={"none":55,"static-heuristic":13,"dynamic-dtw":1}, rejects={"dtw_and_gate_rejected":45,"not_segmented_or_no_dtw_pass":10}
    topEmitted=[tuyet_voi(9), chao_ban(2), phai_khong(1), chien_thang(1), khong_dong_y(1)]
    qualityGateBlockedFrames=542/3312 (16.36%), reasons={"clothConfusion":112,"edgeProximityGt095":2,"landmarkStabilityLt025":456}, clipsWithQualityBlock=68/69, completedSeqs=65, egoFilteredFrames=0
  DIAG_POV_SIM45_REAL_TRAIN_DTW_STREAM:
    emitted=0/69, noOutput=69/69, singleChar=0/69 (0% of emitted)
    sources={"none":69}, rejects={"dtw_and_gate_rejected":27,"quality_gate_blocked":27,"not_segmented_or_no_dtw_pass":15}
    topEmitted=[]
    qualityGateBlockedFrames=1523/3312 (45.98%), reasons={"clothConfusion":1333,"edgeProximityGt095":0,"landmarkStabilityLt025":451}, clipsWithQualityBlock=69/69, completedSeqs=33, egoFilteredFrames=0

[7] DTW DISTANCE DISTRIBUTION (maxAllowedDistance = 2.3 in ObserverPipeline & PovPipeline)
  DIAG_DTW_DIRECT_OBS_VS_PROD_SYNTHETIC: distStats={"count":69,"min":3.549,"median":4.602,"max":7.641}, Top-1=0%, Top-5=2.9%, NoOut=100%
  DIAG_DTW_DIRECT_OBS_CURRENT_MAX23: distStats={"count":69,"min":0.048,"median":1.631,"max":4.243}, Top-1=43.48%, Top-5=71.01%, NoOut=33.33%
  DIAG_DTW_DIRECT_OBS_LAYOUT_FIXED_UNCAPPED: distStats={"count":69,"min":0.048,"median":1.597,"max":3.764}, Top-1=49.28%, Top-5=71.01%, NoOut=0%
```

---

## 5. Actionable Phase 1–4 Fix Priorities (Measured Against This Baseline)

1. **Wire clean SignNet ONNX (`signnet_vsl_int8.onnx` + `signnet_vsl_manifest.json`) as primary/parallel scorer** instead of corrupted `signnet_int8.onnx`, and fuse with real-data DTW (`Top-5` already **71.01%** DTW + **66.67%** SignNet on N=69!) via calibrated score fusion + `VslBeamSearchDecoder` (`addBeamStep`).
2. **Fix `ObserverPipeline` DTW (`featureLayout: 'observer'`)** and replace synthetic `defaultDataset.js` in `obsDatasetStore` with clean real Observer templates; gate `static-dtw` (`100% letter_*/so_*` pool) and `detectStaticSign` behind an explicit Fingerspelling/Static mode or higher hold requirement so they stop hijacking dynamic VSL signs.
3. **Fix `FrameQualityChecker` for 45° POV & oscillatory signs:** calibrate `detectClothConfusion` using 3D/scale-aware checks (currently blocks **1,333 / 3,312** 45° POV frames!) and relax/smooth `landmarkStability` on intentional oscillatory VSL signs (currently blocks **456** Observer & **451** POV frames).
4. **Build POV-canonical feature alignment / POV-augmented training** (re-enabling `viewpointTransform.js` or training a viewpoint-invariant / POV-augmented SignNet) so 45° POV stops collapsing from `50.72% → 0.00%`, and collect genuine head-mounted POV hold-out clips to replace `SIMULATED_45DEG_POV_PROJECTION` in later phases.
