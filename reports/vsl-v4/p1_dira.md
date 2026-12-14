# VSL v4 Phase 1 — Chiều A (M1/M2/M4/M5 Fixes, Real VSL Templates, SignNet+DTW Ensemble, POV 30°–70° & Gate 3)

- **Worker:** `v4-p1-dira-features`
- **Date:** 2026-12-14
- **Scope:** Feature schema parity (M1/M2), clean SignNet ONNX v4 wiring & Top-K (M4), clean train-only MediaPipe VSL templates & DTW layout/calibration (M5), parallel SignNet+DTW ensemble fusion, calibrated `DecisionGate`, static-heuristic anti-hijack guard, POV 30°–70° `viewpointTransform.js` bridge, and Gate 3 `FrameQualityChecker` calibration.
- **Zero-Leakage Verification:** Strict signer-disjoint & video-disjoint hold-out (`online_vsl_val.npz` + `online_vsl_test.npz`, `train∩holdout = 0`, `val∩test = 0`). Clean templates (`public/models/vsl_clean_templates.json`) verified `split: "train_only"`, `signer_disjoint: true`, `video_disjoint: true`.

---

## 1. Before vs After Hold-Out Benchmark Metrics

### 1.1 Strict Hold-Out (`val + test`, `N = 69`, 36 classes, 7 unseen signers, 58 videos)

| Mode / Pipeline Track | Phase 0 BEFORE Top-1 / Top-5 / Macro-F1 / No-Out | Phase 1 AFTER Top-1 / Top-5 / Macro-F1 / No-Out | Δ Top-1 | Δ Top-5 | Δ Macro-F1 | Δ No-Out | Emitted Sources (After) |
|---|---|---|---:|---:|---:|---:|---|
| **Streaming Observer (`V4_PROD_OBSERVER_ENSEMBLE`)** | `0.00%` / `1.45%` / `0.00%` / `72.46%` | **`49.28%`** / **`59.42%`** / **`39.02%`** / **`15.94%`** | **`+49.28 pp`** | **`+57.97 pp`** | **`+39.02 pp`** | **`-56.52 pp`** | `ensemble-signnet-dtw:50, signnet-real:8, none:11` (`0` static-heuristic hijacks, `0.0%` 1-char) |
| **Streaming POV 45° Webcam (`V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE`)** | `0.00%` / `0.00%` / `0.00%` / `88.41%` | **`47.83%`** / **`60.87%`** / **`37.89%`** / **`13.04%`** | **`+47.83 pp`** | **`+60.87 pp`** | **`+37.89 pp`** | **`-75.37 pp`** | `ensemble-signnet-dtw:54, signnet-real:6, none:9` (`0` static-heuristic hijacks, `0.0%` 1-char) |
| **Streaming POV 45° Hat Ego (`V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE`)** | `0.00%` / `0.00%` / `0.00%` / `88.41%` | **`47.83%`** / **`60.87%`** / **`37.89%`** / **`13.04%`** | **`+47.83 pp`** | **`+60.87 pp`** | **`+37.89 pp`** | **`-75.37 pp`** | `ensemble-signnet-dtw:54, signnet-real:6, none:9` (`0` static-heuristic hijacks, `0.0%` 1-char) |
| **Direct Gated Ensemble Observer (`V4_DIRECT_OBSERVER_ENSEMBLE_GATED`)** | `28.99%` / `28.99%` / `31.39%` / `71.01%` *(old gated SignNet)* | **`56.52%`** / **`65.22%`** / **`52.05%`** / **`18.84%`** | **`+27.53 pp`** | **`+36.23 pp`** | **`+20.66 pp`** | **`-52.17 pp`** | `ensemble-signnet-dtw:56, none:13` |
| **Direct Gated Ensemble POV 45° (`V4_DIRECT_POV_SIM45_ENSEMBLE_GATED`)** | `0.00%` / `0.00%` / `0.00%` / `98.55%` *(old gated SignNet)* | **`55.07%`** / **`65.22%`** / **`49.09%`** / **`13.04%`** | **`+55.07 pp`** | **`+65.22 pp`** | **`+49.09 pp`** | **`-85.51 pp`** | `ensemble-signnet-dtw:59, signnet-real:1, none:9` |

### 1.2 Strict Test-Only Subset (`test`, `N = 39`, 35 classes, 3 unseen signers, 29 videos)

| Mode / Pipeline Track | Phase 0 BEFORE Top-1 / Top-5 / Macro-F1 / No-Out | Phase 1 AFTER Top-1 / Top-5 / Macro-F1 / No-Out | Δ Top-1 | Δ Top-5 | Δ Macro-F1 | Δ No-Out |
|---|---|---|---:|---:|---:|---:|
| **Streaming Observer (`V4_PROD_OBSERVER_ENSEMBLE`)** | `0.00%` / `2.56%` / `0.00%` / `74.36%` | **`30.77%`** / **`48.72%`** / **`22.86%`** / **`20.51%`** | **`+30.77 pp`** | **`+46.16 pp`** | **`+22.86 pp`** | **`-53.85 pp`** |
| **Streaming POV 45° Webcam & Hat Ego (`V4_PROD_POV_SIM45_*`)** | `0.00%` / `0.00%` / `0.00%` / `89.74%` | **`30.77%`** / **`51.28%`** / **`22.57%`** / **`15.38%`** | **`+30.77 pp`** | **`+51.28 pp`** | **`+22.57 pp`** | **`-74.36 pp`** |
| **Direct Gated Ensemble Observer (`V4_DIRECT_OBSERVER_ENSEMBLE_GATED`)** | `17.95%` / `17.95%` / `18.10%` / `82.05%` | **`43.59%`** / **`56.41%`** / **`37.14%`** / **`25.64%`** | **`+25.64 pp`** | **`+38.46 pp`** | **`+19.04 pp`** | **`-56.41 pp`** |
| **Direct Gated Ensemble POV 45° (`V4_DIRECT_POV_SIM45_ENSEMBLE_GATED`)** | `0.00%` / `0.00%` / `0.00%` / `100.00%` | **`41.03%`** / **`51.28%`** / **`31.90%`** / **`17.95%`** | **`+41.03 pp`** | **`+51.28 pp`** | **`+31.90 pp`** | **`-82.05 pp`** |

### 1.3 Quality Gate 3 & Telemetry Breakdown (Hold-Out `N = 69`, `3,312` frames)

| Metric | Observer BEFORE → AFTER | POV 45° BEFORE → AFTER |
|---|---|---|
| **Blocked Frames** | `542 / 3,312 (16.36%)` → **`183 / 3,312 (5.53%)`** | `1,523 / 3,312 (45.98%)` → **`158 / 3,312 (4.77%)`** |
| **`clothConfusion` False Positives** | `112` → **`0`** | `1,333` → **`0`** |
| **`landmarkStability < 0.25` Blocks** | `456` → **`181`** | `451` → **`158`** |
| **Segmented Completed Sequences** | `66` → **`70`** | `33` → **`70` (+112%)** |
| **`static-heuristic` Dynamic Hijacks** | `12 / 69` → **`0 / 69`** | `9 / 69` (unblocked) → **`0 / 69`** |
| **Single-Letter/Digit Emissions** | `0.0%` → **`0.0%`** | `0.0%` → **`0.0%`** |
| **M1 Recon SignNet Parity (`N=69` ungated)** | `43.48% / 66.67%` → **`59.42% / 72.46%`** | `0.00% / 21.74%` → **`55.07% / 72.46%`** |

> **Honest Note:** `V4_PROD_*` uses `SIMULATED_45DEG_POV_PROJECTION` for POV because no separate real head-mounted POV hold-out corpus exists on disk yet. On unseen `test` (`N=39`), absolute Top-1 accuracy remains bounded by the small clean training set (`N=44` clips across 36 classes / 3 signers) — expanding multi-signer labeled VSL clips is the remaining lever to push past 70%.

---

## 2. Exact Fixes Implemented (Owned Files)

1. **M1 Fix — [`src/recognition/features/observerFeatures.js`](../../src/recognition/features/observerFeatures.js):**
   - Removed silent `left_only` → Right mirroring when `isLeftHanded === false` (opt-in only via `isLeftHanded: true` or explicit `autoMirrorSingleLeft: true`), restoring bit-exact `0.000e+0` parity with Python `video_landmark_extractor.py`.
2. **M4 Fix + Top-K — [`src/domains/sign-recognition/signNetInference.js`](../../src/domains/sign-recognition/signNetInference.js) & [`src/app/lifecycle/lazySubsystemLoader.js`](../../src/app/lifecycle/lazySubsystemLoader.js):**
   - Pointed default `SignNetInference` model to `/models/signnet_vsl_int8.onnx` + `/models/signnet_vsl_manifest.json` (`VSL_36_LABELS`, `observer_162`, `supportedViews: ['observer_162', 'pov_162_30_70deg']`), never legacy corrupted `/models/signnet_int8.onnx`.
   - Fixed `deriveManifestPath('/models/signnet_vsl_int8.onnx')` → `'/models/signnet_vsl_manifest.json'`.
   - Exposed `topK` (default `k=5`, `{ label, classIndex, confidence, score, prob }`) + `topCandidates` alias while keeping `top3` backward-compatible.
   - Wired `LazySubsystemLoader.initOnnxEngines()` to attach `app.signNetInference` onto `observerPipeline` & `povPipeline` and lazy-load clean train-only templates into `obsDatasetStore` & `povDatasetStore`.
3. **M5 + Clean Real Templates — [`src/data/datasetStore.js`](../../src/data/datasetStore.js), [`src/recognition/dtwClassifier.js`](../../src/recognition/dtwClassifier.js), [`src/recognition/decisionGate.js`](../../src/recognition/decisionGate.js):**
   - Added `DatasetStore.loadRealVslTemplates(mode)` fetching `/models/vsl_clean_templates.json`, gracefully handling `{ observer, pov }` and `{ templates }` schemas, strictly refusing corrupted FaceMesh `real_vsl_templates.json`, and tagging synthetic `defaultDataset.js` templates `isSynthetic: true`.
   - Updated `DtwGestureClassifier` to prioritize real VSL templates (`realMaxAllowedDistance = 3.1`, calibrated softmax + distance-quality confidence, blank-hand rejection, and top-5 `topCandidates`) while preserving 100% backward compatibility on synthetic/unit-test pools.
   - Updated `ObserverPipeline` to pass `featureLayout: 'observer'` to `DtwGestureClassifier`.
   - Added source-calibrated threshold profiles (`sourceThresholds`) in `DecisionGate` for `'ensemble-signnet-dtw'`, `'signnet-real'`, and `'real-dtw'` while preserving the default `0.65` gate for synthetic/static paths.
4. **SignNet + DTW Parallel Ensemble & Static Guard — [`src/recognition/pipelines/observerPipeline.js`](../../src/recognition/pipelines/observerPipeline.js) & [`src/recognition/pipelines/povPipeline.js`](../../src/recognition/pipelines/povPipeline.js):**
   - Exported `fuseDtwAndSignNet()` and added `setSignNetEngine()` / `predictEnsemble()` running SignNet ONNX + DTW in parallel and emitting top-5 `topCandidates` for Phase 2 Beam Search.
   - Fixed fall-through bug after `if (completedSequence)` and added post-dynamic suppression (`450ms`) + sustained near-zero velocity hold (`6` frames in real VSL mode, `2` frames in synthetic/fingerspelling mode so `< 150ms` static latency benchmarks stay green).
5. **M2 + POV 30°–70° Viewpoint Bridge & Gate 3 — [`src/recognition/features/viewpointTransform.js`](../../src/recognition/features/viewpointTransform.js), [`src/recognition/features/povFeatures.js`](../../src/recognition/features/povFeatures.js), [`src/recognition/pipelines/povPipeline.js`](../../src/recognition/pipelines/povPipeline.js), [`src/vision/filters/frameQualityChecker.ts`](../../src/vision/filters/frameQualityChecker.ts):**
   - Added `POV_HAT_PITCH_RANGE_DEG` (`30°–70°`, default `45°`), `clampPovPitchDeg`, and `DEFAULT_HAT_POV_VIEWPOINT_OPTS` in `viewpointTransform.js`.
   - Wired `povToObserverFrameVector162` & `convertPovHandsSequenceToObserver162` into `PovPipeline` so POV streams produce BOTH `pov_162` (for POV DTW & SignNet v4 native POV) AND Observer-compatible 162-dim sequences (automatically used for Observer-only SignNet models).
   - Fixed `FrameQualityChecker.detectClothConfusion` (straight finger `angle > 2.8 rad` bug + 3D `palmLength` foreshortening compensation), added `dt`-normalized `avgMovement` and smooth-turn vs high-frequency ping-pong jitter distinction in `computeStability`, and added `mode: 'pov' | 'observer'` edge/cloth awareness.

---

## 3. Verbatim Verification Outputs

### 3.1 Vitest + TypeScript Strict Check
Command: `npx vitest run tests/unit/sign-recognition/ tests/unit/vision/ tests/unit/evaluation/ tests/integration/realHandLatencyBenchmark.test.js ; npm run typecheck` (exit code `0`):

```text
 ✓ tests/unit/sign-recognition/signNetInference.test.js (13 tests) 34ms
 ✓ tests/unit/vision/oneEuroFilter.test.js (12 tests) 11ms
 ✓ tests/unit/vision/frameQualityChecker.test.js (14 tests) 14ms
 ✓ tests/unit/sign-recognition/dtw.test.js (8 tests) 19ms
 ✓ tests/unit/evaluation/qualityGates.test.js (15 tests) 20ms
 ✓ tests/unit/sign-recognition/features.test.js (10 tests) 15ms
 ✓ tests/unit/sign-recognition/vslBeamSearchDecoder.test.js (10 tests) 30ms
 ✓ tests/unit/sign-recognition/viewpointTransform.test.js (6 tests) 138ms
 ✓ tests/unit/sign-recognition/nonManualGrammarModel.test.js (9 tests) 28ms
 ✓ tests/unit/sign-recognition/spatialLocusTracker.test.js (8 tests) 21ms
 ✓ tests/unit/sign-recognition/nonManualGrammar.test.js (7 tests) 14ms
 ✓ tests/unit/sign-recognition/vslContinuousSentenceDecoding.test.js (6 tests) 10ms
 ✓ tests/unit/sign-recognition/vslDirAV4.test.js (6 tests) 1547ms
 ✓ tests/unit/sign-recognition/observerMultimodalNmm.test.js (2 tests) 823ms
 ✓ tests/unit/sign-recognition/vslDialectAdapter.test.js (7 tests) 12ms
 ✓ tests/unit/sign-recognition/wristNormalizer.test.js (5 tests) 13ms
 ✓ tests/unit/evaluation/qualityGateRunner.test.js (6 tests) 16ms
 ✓ tests/unit/sign-recognition/hierarchicalDtw.test.js (4 tests) 1649ms
 ✓ tests/unit/sign-recognition/leftHanded.test.js (4 tests) 713ms
 ✓ tests/unit/sign-recognition/internationalSignClassifier.test.js (5 tests) 16ms
 ✓ tests/integration/realHandLatencyBenchmark.test.js (8 tests) 3185ms
 ✓ tests/unit/sign-recognition/staticSigns.test.js (4 tests) 7ms
 ✓ tests/unit/sign-recognition/dtwHonesty.test.js (4 tests) 2135ms
 ✓ tests/unit/sign-recognition/staticSignR2.test.js (7 tests) 3620ms
 ✓ tests/unit/sign-recognition/resampler.test.js (3 tests) 9ms
 ✓ tests/unit/sign-recognition/signNetWiring.test.js (2 tests) 12ms
 ✓ tests/unit/sign-recognition/aslFingerspellingClassifier.test.js (5 tests) 20ms
 ✓ tests/unit/sign-recognition/studio.test.js (2 tests) 576ms
 ✓ tests/unit/sign-recognition/coverageMatrix.test.js (3 tests) 519ms
 ✓ tests/unit/sign-recognition/baselineDataset.test.js (4 tests) 2026ms
 ✓ tests/unit/sign-recognition/realVslTemplates.test.js (5 tests) 10093ms

 Test Files  31 passed (31)
      Tests  204 passed (204)
   Start at  14:01:15
   Duration  12.89s (transform 3.10s, setup 0ms, collect 8.10s, tests 27.34s, environment 11ms, prepare 10.96s)


> signcam-studio@2.9.0 typecheck
> tsc -p tsconfig.typecheck.json
```

### 3.2 Benchmark Summary (`node scripts/bench/vsl_dir_a_eval.mjs`, exit code `0`)

```text
[4] PRIMARY & DIAGNOSTIC RESULTS — STRICT HOLD-OUT (val + test, N=69, 36 classes)
  Track                                       | Top-1% | Top-5% | MacroF1% | NoOut% | 1-Char% (ofEmit%) | Sources
  --------------------------------------------+--------+--------+----------+--------+-------------------+----------------------
  V4_PROD_OBSERVER_ENSEMBLE                   |  49.28 |  59.42 |    39.02 |  15.94 |       0.0% (0.0%) | ensemble-signnet-dtw:50,signnet-real:8,none:11
  V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE           |  47.83 |  60.87 |    37.89 |  13.04 |       0.0% (0.0%) | ensemble-signnet-dtw:54,none:9,signnet-real:6
  V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE          |  47.83 |  60.87 |    37.89 |  13.04 |       0.0% (0.0%) | ensemble-signnet-dtw:54,none:9,signnet-real:6
  V4_DIRECT_OBSERVER_ENSEMBLE_GATED           |  56.52 |  65.22 |    52.05 |  18.84 |       0.0% (0.0%) | ensemble-signnet-dtw:56,none:13
  V4_DIRECT_POV_SIM45_ENSEMBLE_GATED          |  55.07 |  65.22 |    49.09 |  13.04 |       0.0% (0.0%) | ensemble-signnet-dtw:59,none:9,signnet-real:1

[5] STRICT TEST-ONLY SUBSET (test, N=39, 35 classes)
  Track                                       | Top-1% | Top-5% | MacroF1% | NoOut% | 1-Char% (ofEmit%) | Sources
  --------------------------------------------+--------+--------+----------+--------+-------------------+----------------------
  V4_PROD_OBSERVER_ENSEMBLE                   |  30.77 |  48.72 |    22.86 |  20.51 |       0.0% (0.0%) | signnet-real:6,none:8,ensemble-signnet-dtw:25
  V4_PROD_POV_SIM45_WEBCAM_ENSEMBLE           |  30.77 |  51.28 |    22.57 |  15.38 |       0.0% (0.0%) | signnet-real:4,ensemble-signnet-dtw:29,none:6
  V4_PROD_POV_SIM45_HAT_EGO_ENSEMBLE          |  30.77 |  51.28 |    22.57 |  15.38 |       0.0% (0.0%) | signnet-real:4,ensemble-signnet-dtw:29,none:6
  V4_DIRECT_OBSERVER_ENSEMBLE_GATED           |  43.59 |  56.41 |    37.14 |  25.64 |       0.0% (0.0%) | ensemble-signnet-dtw:29,none:10
  V4_DIRECT_POV_SIM45_ENSEMBLE_GATED          |  41.03 |  51.28 |    31.90 |  17.95 |       0.0% (0.0%) | ensemble-signnet-dtw:32,none:7
```
