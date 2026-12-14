# VSL v4 Phase 0 — Feature Schema Parity & E1–E5 Audit Report

- **Workspace**: `c:\Users\ADMIN\Downloads\KHKT-SignCam`
- **Audit Scope**: Read-only audit of `src/`, `public/models/`, and `data/` (zero edits to code or model assets).
- **Evidence Basis**: Direct static inspection (`file:line`), runtime Node.js (`src/recognition/features/*`, `src/recognition/dtwClassifier.js`, `src/data/defaultDataset.js`), Python MediaPipe extraction on 5 real VSL `.mp4` videos (`data/raw/online_vsl/`), and ONNX Runtime CPU evaluation on `signnet_vsl_int8.onnx`, `signnet_int8.onnx`, `real_vsl_test.npz`, and `online_vsl_test.npz`.

---

## 1. Executive Verdict

### Overall Feature Schema Parity Verdict: **PARTIAL MATCH + 5 CRITICAL MISMATCHES (M1–M5)**

1. **JS `extractObserverFrameVector()` vs Python `video_landmark_extractor.build_frame_vectors()`**:
   - **BIT-EXACT MATCH (`max_abs_diff = 0.000e+0`)** on `both_hands` (58/58 frames), `right_only` (91/91 frames), and `no_hands` (116/116 frames) when `isLeftHanded = false`.
   - **CRITICAL MISMATCH (M1)** on `left_only` frames (`leftHand != null && rightHand == null`, even with `isLeftHanded = false`): JS silently mirrors and relocates Left Arm/Hand into Right Arm/Hand slots (`max_abs_diff = 2.196e+0`), whereas Python preserves native Left Arm/Hand slots. On `online_vsl_test.npz` (28/39 sequences contain `left_only` frames, 7.9% of frames; 17.3% in train), this drops `signnet_vsl_int8.onnx` Top-1 accuracy from **38.46% → 35.90% (-2.56%)** and breaks argmax agreement on **12.82%** of test sequences.
2. **JS `extractPovFrameVector()` vs Observer-162 (`observer_162`)**:
   - **HANDS & INTER-HAND (`[20..161]`) MATCH** for `both`/`right_only`, **BUT ARMS (`[0..19]`) ARE SCHEMA-INCOMPATIBLE (M2)** (`max_abs_diff = 0.663` on real frames, `1.000` on missing-hand frames). Yet `defaultDataset.js` loads POV-162 synthetic templates into `dataset_observer`, and `inferenceLoopController.js` feeds POV-162 sequences directly into Observer-trained SignNet ONNX without calling `viewpointTransform.js`.
3. **CRITICAL DISCOVERY — `public/models/real_vsl_templates.json`, `real_vsl_train/test.npz`, and `signnet_int8.onnx` HAVE CORRUPTED HAND SLICES (`[20..161]`) (M3)**:
   - `src/khkt_signcam/data/download_real_vsl.py:198-209` sliced `[1479:1542]` and `[1542:1605]` out of HuggingFace `VOYA_VSL`'s 1,605-dim vector assuming `[Pose 25×3, Face 468×3, LH 21×3, RH 21×3]`. Empirical inspection proves those tail slices are **static FaceMesh points**, NOT hands (`both_hands = 100.0%` across 33,810 test frames, `inter_hand` p95 distance = `0.0451`, temporal std = `0.00203`, non-anatomical finger joint chains `[0, 0.771, 0.817, 0.264, 1.02]`).
   - Result: `signnet_int8.onnx` gets **98.76%** on corrupted `real_vsl_test.npz` but **0/5 (0%)** on real MediaPipe VSL videos (predicting `mien_dien_nuoc_mi_an_ma_trung` on all 5!). And `real_vsl_templates.json` yields DTW distances `4.29–5.93` (same-class ranks `#7–#102 / 161`) on real QIPEDC videos of the exact same glosses!
4. **Runtime Model Wiring Mismatch (M4)**:
   - `SignNetInference` (`src/domains/sign-recognition/signNetInference.js:114-115`) defaults to legacy `/models/signnet_int8.onnx` (corrupted 161-class model). `public/models/signnet_vsl_int8.onnx` + `signnet_vsl_manifest.json` (36 classes, clean `video_landmark_extractor.py` `observer_162` features) has **0 live JS callers** in `src/`.
5. **DTW Layout & Synthetic Baseline Mismatches (M5)**:
   - `ObserverPipeline` (`src/recognition/pipelines/observerPipeline.js:22`) omits `featureLayout: 'observer'` when constructing `DtwGestureClassifier`, so direction velocity reads stationary shoulder `[1,2]/[11,12]` instead of wristRel `[5,6]/[15,16]`.
   - `DatasetStore('dataset_observer')` loads 465 POV-162 synthetic templates from `defaultDataset.js:98` (`extractPovFrameVector`).

---

## 2. E1–E5 Audit Verification (`file:line` Citations)

| ID | Finding / Component | Verified Status | Exact `file:line` Citations & Hard Numbers |
|---|---|---|---|
| **E1** | Synthetic baseline dataset & dual `DatasetStore` init | **VERIFIED** | - `src/data/defaultDataset.js:14-15`: `TIME_STEPS = 35`, `FEATURE_DIM = 162`.<br>- `src/data/defaultDataset.js:17-65`: `_buildHandLandmarks` builds synthetic planar 21-point hand (`z = 0`, curled `-0.02 * frac`).<br>- `src/data/defaultDataset.js:71-101`: `createSyntheticFrame` unconditionally calls `extractPovFrameVector(leftHand, rightHand, { isWebcamMode: true })` at **line 98** (`armMotionX`/`armMotionY` params at lines 78–79 are unused).<br>- `src/data/defaultDataset.js:106-136`: `FINGERSPELLING_DEFINITIONS` = **29** letter labels (`letter_a`..`letter_y`).<br>- `src/data/defaultDataset.js:141-219`: `VOCABULARY_DEFINITIONS` = **64** labels, including **11** digits (`so_0`..`so_10`, lines 205–215) and **53** vocabulary gestures.<br>- `src/data/defaultDataset.js:224-227`: `ALL_GESTURE_DEFINITIONS` = **93** unique labels (**40** letter+digit labels = **43.0%** of total definitions).<br>- `src/data/defaultDataset.js:380-432`: `getBaselineDataset(targetMode = 'pov')` generates **5 templates/label** (`1 orig + 3 variants + 1 fast`) = **465 templates per store** (`targetMode` only affects `id` string at line 385, NOT feature layout!).<br>- `src/main.js:65-66`: `this.povDatasetStore = new DatasetStore('dataset_pov')` and `this.obsDatasetStore = new DatasetStore('dataset_observer')`.<br>- `src/data/datasetStore.js:14-18, 25-53`: constructor calls `load()` → `getBaselineDataset(this.storageKey)` (line 27), loading **465 POV-162 synthetic templates into BOTH stores (930 total)**.<br>- `src/app/lifecycle/modeOrchestrator.js:173-177`: wires `PovPipeline(app.povDatasetStore)` and `ObserverPipeline(app.obsDatasetStore)`. |
| **E2** | `real_vsl_templates.json` & `realVslTemplates.js` unused + schema audit | **VERIFIED (+ NEW CORRUPTION BLOCKER)** | - **0 live imports across `src/`**: `realVslTemplates.js`, `loadRealVslTemplates`, and `getRealVslDataset` appear ONLY in `src/data/realVslTemplates.js:1-105` (only referenced in a comment at `src/data/vslLabelMap.js:3`).<br>- `public/models/real_vsl_templates.json` (`17,212,846` bytes): top keys `["metadata", "templates"]`; `total_classes = 161`, `sequence_length = 35`, `feature_dim = 162`, `total_train_sequences = 1932`, `algorithm = "Sakoe-Chiba DTW Barycenter Averaging (DBA)"`. Per-class fields: `class_index, class_id, name, label_vi, dialect, centroid (35×162), intra_mean, intra_std, threshold, num_train_samples`.<br>- **CRITICAL BLOCKER**: `[20..161]` hand/inter-hand slices are corrupted (FaceMesh points sliced by `src/khkt_signcam/data/download_real_vsl.py:207-209`). See Section 5.4. |
| **E3** | SignNet fallback-only & manifest/model disconnect | **VERIFIED (+ WRONG MODEL LOADED)** | - `src/recognition/pipelines/observerPipeline.js:194-206` & `src/recognition/pipelines/povPipeline.js:185-197`: completed 35×162 sequence goes to DTW (`this.classifier.predict`) first; ONLY when `gateRes.pass === false` is `this.lastCompletedSequence = completedSequence` stored (`observerPipeline.js:205`, `povPipeline.js:196`).<br>- `src/app/loop/inferenceLoopController.js:308-315`: `else` branch calls `activePipeline.takeCompletedSequence()` (line 312) → `app._trySignNetFallback(pendingSeq, activePipeline, timestamp)` (line 314).<br>- `src/app/loop/inferenceLoopController.js:687-707`: `trySignNetFallback()` gates on `confidence >= 0.65 && (margin === undefined || margin >= 0.10)` (line 697) then `pipeline.gate.evaluate()` (line 698).<br>- `src/main.js:300`: delegates `_trySignNetFallback` to `_loopCtrl.trySignNetFallback`.<br>- `src/app/lifecycle/lazySubsystemLoader.js:20-25`: instantiates `new SignNetInference()` with no options → `src/domains/sign-recognition/signNetInference.js:114-115` loads legacy `/models/signnet_int8.onnx` (161 classes, `VSL_161_LABELS`, `314,686` B) by default (or `/models/signnet2_int8.onnx` if `localStorage.signnet2_enabled === 'true'`, whose derived `/models/signnet2_int8.manifest.json` does NOT exist in `public/models/`, causing `labels = []` at lines 263–267 and `predict()` throw at lines 343–347!).<br>- `public/models/signnet_vsl_manifest.json` (`numClasses: 36`, `seqLen: 35`, `featureDim: 162`, `featureLayout: "observer_162"`, `modelPath: "/models/signnet_vsl_int8.onnx"`, `version: "2.0.0-leakfree"`, `gate1After.top1_accuracy: 38.46`) has **0 JS runtime references** in `src/`. |
| **E4 / E5** | `SentenceBuilder.addBeamStep` & `VslBeamSearchDecoder` dead code | **VERIFIED** | - `src/recognition/vslBeamSearchDecoder.js:423`: `VslBeamSearchDecoder` is imported ONLY at `src/conversation/sentenceBuilder.js:19`, constructed at `line 722`, and invoked ONLY inside `SentenceBuilder.addBeamStep()` (`lines 749-760`).<br>- `addBeamStep` has **0 callers** across the entire `src/` tree.<br>- Live sign emission at `src/app/loop/inferenceLoopController.js:743-747` calls `app.sentenceBuilder.addToken(token, performance.now(), ...)` directly with only the single Top-1 token.<br>- Bonus dead bridge: `src/recognition/features/viewpointTransform.js` (`povToObserverFrameVector162` at line 362, `convertPovHandsSequenceToObserver162` at line 443) also has **0 callers** across `src/`. |

---

## 3. Exact 162-Dim Feature Schema Specification (All 5 Extractors / Assets)

**Actual 162-dim partition** (note: NOT `[0..62]/[63..125]/[126..161]`):
`10 (Left Arm) + 10 (Right Arm) + 69 (Left Hand) + 69 (Right Hand) + 4 (Inter-Hand) = 162`.

| Slice | Dims | Python `video_landmark_extractor.py` (`build_frame_vectors`, L231–378) & `signnet_vsl_manifest.json` (`observer_162`) | `real_vsl_templates.json` (`download_real_vsl.py`, L138–233) | JS `observerFeatures.js` (`extractObserverFrameVector`, L18–139) + `handFeatures.js` (L17–55) | JS `povFeatures.js` (`extractPovFrameVector`, L40–166) | JS `viewpointTransform.js` (`povToObserverFrameVector162`, L248–401) |
|---|---|---|---|---|---|---|
| **`[0..9]`** | 10 | **Left Arm** from Pose `[11,13,15]` (`vis[15] >= 0.25`):<br>`[0]=1.0`, `[1]=ls.x`, `[2]=ls.y`, `[3]=(le.x-ls.x)/tot`, `[4]=(le.y-ls.y)/tot`, `[5]=(lw.x-le.x)/tot`, `[6]=(lw.y-le.y)/tot`, `[7]=tot=d3(ls,le)+d3(le,lw)`, `[8]=∠3D(ls,le,lw)/π`, `[9]=∠3D(ls+(0,1,0),ls,le)/π`. All `0` if missing/low vis. | Same formula on `raw_1605[0:75].reshape(25,3)` `[11,13,15]`, **NO vis check & NO zero-pose guard** (`[0]=1.0` even if `[0,0,0]`). | **EXACT MATCH** for `both`/`right_only`/`no_hands`.<br>**MISMATCH on `left_only`**: zeroed `[0..9]=0` and moved mirrored to `[10..19]` (L87–91, 101–104). | **INCOMPATIBLE (virtual POV arm)** from `leftHand[0,9]`:<br>`[0]=1.0`, `[1]=wx`, `[2]=wy`, `[3]=exOff`, `[4]=eyOff`, `[5]=sxOff`, `[6]=syOff`, `[7]=4*palmScale`, `[8]=armAngle/π`, `[9]=elev/π`. Zero if `leftHand==null`. | Calls `extractObserverFrameVector` with 2-bone IK `pose[11,13,15]` from canonical shoulder `(0.59,0.48,0.05)` + SO(3)-inverted `obsLeft[0]`. Zero if `obsLeft==null` (unless `includeRestingArm`). Inherits JS `left_only` auto-mirror! |
| **`[10..19]`** | 10 | **Right Arm** from Pose `[12,14,16]` (`vis[16] >= 0.25`), same 10-dim layout. | Same formula on `pose[12,14,16]`, no vis check. | **EXACT MATCH** for `both`/`right_only`/`no_hands`.<br>**MISMATCH on `left_only`**: overwritten with mirrored Left Arm (`1-ls.x`, `-elbowRelX`, `-wristRelX`, L46, 104). | **INCOMPATIBLE (virtual POV arm)** from `rightHand[0,9]`. Also auto-mirrors `left_only` into `[10..19]` (L136–141). | Same 2-bone IK from canonical right shoulder `(0.41,0.48,0.05)`. |
| **`[20..82]`** | 63 | **Left Hand 21×3**: `(lm[i] - lm[0]) / palmScale`, `palmScale = d3(lm[0], lm[9])` (fallback `0.1` if `<1e-4`). Origin = wrist (`[20..22] = 0,0,0`). Zero if absent. | Same formula, **BUT fed corrupted FaceMesh slice `raw_1605[1479:1542]`** (L208). | **EXACT MATCH** for `both`/`right_only`/`no_hands` (fallback `0.1` if `===0`).<br>**MISMATCH on `left_only`**: zeroed out (L89, 120). | **EXACT MATCH** for `both`/`right_only`/`no_hands`. Zeroed on `left_only`. | **EXACT MATCH** on SO(3) round-trip (`0.000e+0`) for `both`/`right_only`; zeroed on `left_only`. |
| **`[83..87]`** | 5 | **Left Hand 5 tip dists**: `d3(lm[t], lm[0]) / palmScale` for `t ∈ [4, 8, 12, 16, 20]`. | Same formula on corrupted slice (mean `[0.99, 0.72, 0.58, 1.63, 1.35]`). | **EXACT MATCH** (`both`/`right_only`); zeroed on `left_only`. | **EXACT MATCH** (`both`/`right_only`); zeroed on `left_only`. | **EXACT MATCH** (`both`/`right_only`); zeroed on `left_only`. |
| **`[88]`** | 1 | **Left Hand presence**: `1.0` if valid else `0.0`. | `1.0` on **100.0%** of frames (face always present). | **EXACT MATCH** (`both`/`right_only`); `0.0` on `left_only`. | **EXACT MATCH** (`both`/`right_only`); `0.0` on `left_only`. | **EXACT MATCH** (`both`/`right_only`); `0.0` on `left_only`. |
| **`[89..151]`** | 63 | **Right Hand 21×3**: `(lm[i] - lm[0]) / palmScale`. Origin = wrist (`[89..91]=0,0,0`). | Same formula, **BUT fed corrupted FaceMesh slice `raw_1605[1542:1605]`** (L209). | **EXACT MATCH** (`both`/`right_only`).<br>**MISMATCH on `left_only`**: populated with X-negated Left Hand (`-(pt.x-wx)/palmScale`, `handFeatures.js:31,37`). | **EXACT MATCH** (`both`/`right_only`). Populated with X-negated Left Hand on `left_only`. | **EXACT MATCH** (`both`/`right_only`). Populated with X-negated Left Hand on `left_only`. |
| **`[152..156]`** | 5 | **Right Hand 5 tip dists**: `t ∈ [4, 8, 12, 16, 20]` / `palmScale`. | Same formula on corrupted slice (mean `[0.71, 0.97, 1.10, 0.84, 0.65]`). | **EXACT MATCH** (`both`/`right_only`); receives Left tips on `left_only`. | **EXACT MATCH** (`both`/`right_only`); receives Left tips on `left_only`. | **EXACT MATCH** (`both`/`right_only`); receives Left tips on `left_only`. |
| **`[157]`** | 1 | **Right Hand presence**: `1.0` if valid else `0.0`. | `1.0` on **100.0%** of frames. | **EXACT MATCH** (`both`/`right_only`); `1.0` on `left_only`. | **EXACT MATCH** (`both`/`right_only`); `1.0` on `left_only`. | **EXACT MATCH** (`both`/`right_only`); `1.0` on `left_only`. |
| **`[158..161]`** | 4 | **Inter-Hand**: `[rw.x-lw.x, rw.y-lw.y, rw.z-lw.z, d3(lw,rw)]` if both hands present else `[0,0,0,0]`. | Same formula on corrupted slices → mean `[+0.021, -0.025, +0.026, 0.042]`, p95 dist `0.0451`. | **EXACT MATCH** (`isLeftHanded=false`). When `isLeftHanded=true` & both hands present, swaps `lw.x-rw.x` (L126). | **EXACT MATCH** (`isLeftHanded=false`). | **EXACT MATCH** (`maxDiff = 7.1e-15` on SO(3) round-trip). |

**Handedness Assignment Subtlety (JS vs Python)**:
- Python `video_landmark_extractor.py:610-698` (`assign_hands_by_pose_proximity`) assigns Left/Right primarily by **2D Euclidean proximity to Pose wrists `pose[15]`/`pose[16]`** (immune to MediaPipe HandLandmarker's unflipped selfie-camera handedness swap).
- JS `src/vision/primarySignerTracker.js:167-183` splits candidates strictly by **MediaPipe `handedness` label** (flipped if `cameraMgr.isFlipped`) BEFORE scoring pose affinity (`lines 112-129`), so if `isFlipped` does not match camera mirror state, JS swaps Left↔Right slots relative to Python!

---

## 4. Exact Mismatch Table (M1–M6)

| ID | Severity | Location (`file:line`) | Exact Mismatch | Measured Impact |
|---|---|---|---|---|
| **M1** | **HIGH** | `src/recognition/features/observerFeatures.js:87-91, 101-104` vs `src/khkt_signcam/data/video_landmark_extractor.py:333-378` | When `leftHand && !rightHand` (even with `isLeftHanded = false`), JS auto-mirrors & moves Left Arm/Hand → Right Arm/Hand slots (`[0..9]` & `[20..88]` zeroed, `[10..19]` & `[89..157]` overwritten with mirrored Left). Python keeps Left Arm/Hand in native `[0..9]` / `[20..88]` and keeps Right Arm `[10..19]` from Pose. | `max_abs_diff = 2.196` on `left_only` frames; affects `28/39` sequences (`7.9%` frames) in `online_vsl_test.npz` & `17.3%` in `online_vsl_train.npz`; **-2.56% Top-1** on `signnet_vsl_int8.onnx` (`38.46% → 35.90%`), `12.82%` argmax flips; flipped `dia_chi` `signnet_int8` argmax (`maxLogitDiff = 3.24`). |
| **M2** | **CRITICAL** | `src/recognition/features/povFeatures.js:80-90` vs `observerFeatures.js:45-55` + `src/app/loop/inferenceLoopController.js:311-314` | POV `[0..19]` encodes `[pres, wrist.x, wrist.y, virtualElbowOff.xy, virtualShoulderOff.xy, 4*palmScale, virtualAngles]` whereas Observer `[0..19]` encodes `[pres, shoulder.x, shoulder.y, elbowRel.xy/tot, wristRel.xy/tot, tot, poseAngles]`. `inferenceLoopController.js` feeds raw POV-162 into Observer-trained SignNet ONNX without calling `viewpointTransform.js`. | `max_abs_diff = 0.663` (`both`/`right_only`) to `1.000` (`no_hands`); `signnet_vsl_int8` argmax disagrees with Python on **4/5 videos** (`maxLogitDiff = 1.26–2.80`). |
| **M3** | **BLOCKER** | `src/khkt_signcam/data/download_real_vsl.py:198-209` → `real_vsl_templates.json`, `real_vsl_train/test.npz`, `signnet_int8.onnx` | Wrong slice indices (`[1479:1542]`, `[1542:1605]`) on VOYA_VSL 1,605-dim Holistic vectors extracted **FaceMesh landmarks** into `[20..161]` instead of hands. | `real_vsl_test.npz` has `both = 100.0%`, `inter_hand` p95 dist = `0.0451`, std = `0.0605` (vs `0.3824` real). `signnet_int8.onnx` scores `98.76%` on corrupted test set but **0/5 (0%)** on real MediaPipe videos! `real_vsl_templates.json` DTW ranks real same-class videos `#7–#102 / 161` (`dist 4.29–5.93`). |
| **M4** | **CRITICAL** | `src/domains/sign-recognition/signNetInference.js:114-115` + `src/app/lifecycle/lazySubsystemLoader.js:21` | Runtime loads corrupted legacy `/models/signnet_int8.onnx` by default; `/models/signnet2_int8.onnx` has no paired manifest file (throws on `predict()`); clean `/models/signnet_vsl_int8.onnx` + `signnet_vsl_manifest.json` (36 classes) is **never loaded** in `src/`. | Live SignNet fallback runs a broken model on every session; `signnet_vsl_int8.onnx` is completely dead on disk. |
| **M5** | **HIGH** | `src/data/defaultDataset.js:98, 380` + `src/recognition/pipelines/observerPipeline.js:22` | `DatasetStore('dataset_observer')` loads 465 **POV-162** synthetic templates (bit-identical to `dataset_pov`). `ObserverPipeline` constructs `DtwGestureClassifier` without `featureLayout: 'observer'`, reading stationary shoulder `[1,2]/[11,12]` for motion direction instead of wristRel `[5,6]/[15,16]`. Also `generateRealisticVariants` (`defaultDataset.js:351-361`) rotates around `(0,0)` and scales `palmScale`-normalized hand coords (breaking unit palmScale) while accidentally skipping index `83`/`152` (thumb tip dist) as "presence flags". | Live Observer-162 frames matched against POV-162 synthetic templates with `armWeight = 3.5` (`12.25×` squared weight on mismatched `[0..19]`!): all 5 real videos had DTW distance `3.93–5.53` (`>> maxAllowedDistance = 2.3`) against `obsDatasetStore`. |
| **M6** | **MEDIUM** | `src/vision/primarySignerTracker.js:167-183` vs `video_landmark_extractor.py:610-698` | JS assigns Left/Right using MediaPipe handedness + `isFlipped` boolean; Python assigns Left/Right using Pose wrist proximity (`pose[15]`/`pose[16]`). | Misconfigured `isFlipped` swaps `[20..88]` ↔ `[89..157]` relative to training data; Pose-proximity matching in Observer mode avoids this completely. |

---

## 5. Empirical Verification Results (Real Extracted 3D Landmarks)

Test set: 5 real VSL videos from `data/raw/online_vsl/` whose classes overlap `real_vsl_templates.json`, `signnet_int8.onnx`, and `signnet_vsl_int8.onnx` (`dia_chi/D0001B.mp4`, `my_tom/D0080B.mp4`, `ghen_ti/D0019B.mp4`, `khong_cho/D0033B.mp4`, `nham/D0060B.mp4` — 271 sampled frames total: `58 both`, `91 right_only`, `6 left_only`, `116 no_hands`). Exact same MediaPipe 3D landmarks fed into Python & JS extractors.

### 5.1 Frame-by-Frame Feature Parity (`max_abs_diff` vs Python `build_frame_vectors`)

| Extractor | Frame Type (count) | `left_arm [0..9]` | `right_arm [10..19]` | `left_hand [20..88]` | `right_hand [89..157]` | `inter [158..161]` | Overall Max Diff |
|---|---|---:|---:|---:|---:|---:|---:|
| **JS `extractObserverFrameVector`** | `both` (58) | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`0.000e+0` (EXACT)** |
| **JS `extractObserverFrameVector`** | `right_only` (91) | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`0.000e+0` (EXACT)** |
| **JS `extractObserverFrameVector`** | `no_hands` (116) | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`0.000e+0` (EXACT)** |
| **JS `extractObserverFrameVector`** | `left_only` (6) | `1.000e+0` | `4.101e-2` | `2.196e+0` | `2.196e+0` | `0.000e+0` | **`2.196e+0` (M1 MISMATCH)** |
| **JS `extractPovFrameVector`** | `both` (58) | `6.079e-1` | `6.434e-1` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`6.434e-1` (M2 ARMS)** |
| **JS `extractPovFrameVector`** | `right_only` (91) | `1.000e+0` | `6.628e-1` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`1.000e+0` (M2 ARMS)** |
| **JS `extractPovFrameVector`** | `left_only` (6) | `1.000e+0` | `5.754e-1` | `2.196e+0` | `2.196e+0` | `0.000e+0` | **`2.196e+0` (M1+M2)** |
| **JS `povToObserverFrameVector162`** (SO(3) round-trip) | `both` (58) | `4.930e-1` | `6.137e-1` | `0.000e+0` | `0.000e+0` | `7.105e-15` | **`6.137e-1` (IK arm approx)** |
| **JS `povToObserverFrameVector162`** (SO(3) round-trip) | `right_only` (91) | `1.000e+0` | `6.026e-1` | `0.000e+0` | `0.000e+0` | `0.000e+0` | **`1.000e+0` (resting L-arm=0)** |

### 5.2 DTW Distance: Same-Class vs Different-Class (`real_vsl_templates.json` & `defaultDataset.js`)

Using JS `computeDtwDistance(seq, template, band=6, { featureLayout })` (`src/recognition/dtwClassifier.js:633`):

| Real Video (`voya161` label) | Extractor (`layout`) | Same-Class DTW | Min Diff-Class DTW | Median Diff-Class DTW | Best Template (Rank of True Class / 161) | Best Synth `dataset_observer` (Dist) |
|---|---|---:|---:|---:|---|---|
| `dia_chi/D0001B.mp4` (`dia_chi_bac`) | Py (`observer`) | `5.4301` | `5.2321` | `5.4521` | `kip_thoi` (rank **#67**) | — |
| `dia_chi/D0001B.mp4` | JS Obs (`observer`) | `5.4778` | `5.2861` | `5.4932` | `kip_thoi` (rank **#72**) | `viet_ra_giay` (`4.9972`) |
| `dia_chi/D0001B.mp4` | JS POV (`observer`) | `5.9539` | `5.7972` | `5.9533` | `buon_tham` (rank **#85**) | — |
| `my_tom/D0080B.mp4` (`my_tom_bac`) | Py / JS Obs (`observer`) | `5.9323` | `5.9137` | `6.0335` | `ngay_cua_me_bac` (rank **#7**) | `kho_tho` (`5.5274`) |
| `my_tom/D0080B.mp4` | JS POV (`observer`) | `6.6205` | `6.4210` | `6.5574` | `bun_cha` (rank **#139**) | — |
| `ghen_ti/D0019B.mp4` (`ghen_ti_bac`) | Py / JS Obs (`observer`) | `4.7156` | `4.3158` | `4.7621` | `hap_dan` (rank **#42**) | `letter_a` (`4.2832`) |
| `khong_cho/D0033B.mp4` (`khong_cho_bac`) | Py / JS Obs (`observer`) | `4.2956` | `3.7782` | `4.2598` | `hap_dan` (rank **#102**) | `khoe_khong` (`3.9251`) |
| `nham/D0060B.mp4` (`nham_bac`) | Py / JS Obs (`observer`) | `4.7044` | `4.4162` | `4.8482` | `hap_dan` (rank **#10**) | `khau_trang` (`4.6031`) |

- Note: `my_tom`, `ghen_ti`, `khong_cho`, `nham` had 0 `left_only` frames in their active windows, so Py and JS-Obs DTW distances are **bit-identical** (`5.9323`, `4.7156`, `4.2956`, `4.7044`). `dia_chi` contained `left_only` frames, shifting JS-Obs DTW by `+0.0477` (`5.4301 → 5.4778`).
- Every single real video fails `maxAllowedDistance = 2.3` against BOTH `real_vsl_templates.json` (`4.29–5.93`, due to M3 hand corruption) AND `defaultDataset.js` (`3.93–5.53`, due to M5 synthetic POV baseline)!

### 5.3 SignNet ONNX Parity (`signnet_vsl_int8.onnx` 36-cls & `signnet_int8.onnx` 161-cls)

| Real Video (`true36` / `true161`) | Model | Py Top-1 (conf) | JS-Obs Top-1 (`maxLogitDiff`, match) | JS-POV Top-1 (`maxLogitDiff`, match) | JS-Bridge Top-1 (`maxLogitDiff`, match) |
|---|---|---|---|---|---|
| `dia_chi/D0001B.mp4` (`dia_chi` / `dia_chi_bac`) | `signnet_vsl_int8` (36) | `vui_mung` (`0.195`) | `vui_mung` (`1.15`, **True**) | `nham` (`1.40`, **False**) | `nham` (`2.63`, **False**) |
| `dia_chi/D0001B.mp4` | `signnet_int8` (161) | `mien_dien...trung` (`0.211`) | `tuan_le...bac` (`3.24`, **False**) | `mach_nam` (`4.83`, **False**) | `tuan_le...bac` (`4.33`, **False**) |
| `my_tom/D0080B.mp4` (`my_tom` / `my_tom_bac`) | `signnet_vsl_int8` (36) | `ban_hang` (`0.377`) | `ban_hang` (**`0.00e+0`**, **True**) | `ki_ten` (`1.52`, **False**) | `ban_hang` (`0.88`, **True**) |
| `my_tom/D0080B.mp4` | `signnet_int8` (161) | `mien_dien...trung` (`0.667`) | `mien_dien...trung` (**`0.00e+0`**, **True**) | `mien_dien...trung` (`2.55`, True) | `mien_dien...trung` (`1.50`, True) |
| `ghen_ti/D0019B.mp4` (`ghen_ti` / `ghen_ti_bac`) | `signnet_vsl_int8` (36) | `hoi` (`0.286`) | `hoi` (**`0.00e+0`**, **True**) | `hoi` (`1.26`, True) | `hoi` (`1.46`, True) |
| `ghen_ti/D0019B.mp4` | `signnet_int8` (161) | `mien_dien...trung` (`0.626`) | `mien_dien...trung` (**`0.00e+0`**, **True**) | `mien_dien...trung` (`3.02`, True) | `mien_dien...trung` (`3.09`, True) |
| `khong_cho/D0033B.mp4` (`khong_cho` / `khong_cho_bac`) | `signnet_vsl_int8` (36) | `nham` (`0.142`) | `nham` (**`0.00e+0`**, **True**) | `dung_khong` (`1.49`, **False**) | `toi_yeu_ban` (`1.67`, **False**) |
| `khong_cho/D0033B.mp4` | `signnet_int8` (161) | `mien_dien...trung` (`0.542`) | `mien_dien...trung` (**`0.00e+0`**, **True**) | `mien_dien...trung` (`3.35`, True) | `mien_dien...trung` (`3.06`, True) |
| `nham/D0060B.mp4` (`nham` / `nham_bac`) | `signnet_vsl_int8` (36) | `nham` (`0.236`, **CORRECT**) | `nham` (**`0.00e+0`**, **True**) | `giup_do` (`2.80`, **False**) | `nham` (`2.69`, **True**) |
| `nham/D0060B.mp4` | `signnet_int8` (161) | `mien_dien...trung` (`0.109`) | `mien_dien...trung` (**`0.00e+0`**, **True**) | `mien_dien...nam` (`3.33`, **False**) | `nham_nam` (`2.30`, **False**) |

- **Py vs JS-Obs ONNX parity**: **`maxLogitDiff = 0.0000e+0`** on all 4 videos without `left_only` frames! Only `dia_chi` diverged (`maxLogitDiff = 1.15` on 36-cls, `3.24` on 161-cls) strictly because of M1 (`left_only` auto-mirror).
- **Held-out NPZ baselines**:
  - `signnet_int8.onnx` on `real_vsl_test.npz` (966 seqs, 161 cls): **98.76%** (corrupted FaceMesh-in-hand distribution — completely fails on real MediaPipe hands!).
  - `signnet_vsl_int8.onnx` on `online_vsl_test.npz` (39 seqs, 36 cls): **38.46%** (matches `signnet_vsl_manifest.json:111`), dropping to **35.90%** under JS `left_only` auto-mirror (`87.18%` argmax agreement).

### 5.4 Forensic Proof of `real_vsl_templates.json` / `real_vsl_test.npz` Hand Corruption (M3)

| Statistic | `real_vsl_test.npz` (`download_real_vsl.py`) | `online_vsl_test.npz` (`video_landmark_extractor.py`) | Diagnosis |
|---|---:|---:|---|
| Frame hand-presence (`both / R-only / L-only / none`) | **`100.0% / 0.0% / 0.0% / 0.0%`** | `39.9% / 30.5% / 7.9% / 21.6%` | FaceMesh is always detected; real hands enter/leave frame. |
| `left_arm[0..9]` mean (`sh.x, sh.y, tot`) | `0.592, 0.471, 0.595` | `0.562, 0.509, 0.651` | Pose arm slice `[0..19]` IS valid pose. |
| `inter_hand[158..161]` mean `[dx, dy, dz, dist]` | `[+0.021, -0.025, +0.026, 0.042]` (`p95 = 0.0451`) | `[-0.156, -0.056, 0.000, 0.213]` (`p95 = 0.4376`) | Rigid ~4% frame-width gap (`temporal std = 0.00203`), wrong sign of `dx`. |
| `lh_tips[83..87]` mean (`thumb..pinky` / `palmScale`) | `[0.993, 0.721, 0.585, 1.631, 1.351]` | `[1.425, 1.778, 1.754, 1.645, 1.495]` | Index & middle tips closer to "wrist" than MCP (`0.585 < 1.0`). |
| `rh_tips[152..156]` mean (`thumb..pinky` / `palmScale`) | `[0.714, 0.969, 1.101, 0.843, 0.649]` | `[1.388, 1.705, 1.471, 1.294, 1.200]` | Thumb, ring, pinky tips `< 0.85`. |
| Index chain `0→5→6→7→8` dist from pt0 (RH, frame 17) | `[0.0, 0.771, 0.817, 0.264, 1.020]` | `[0.0, 0.725, 0.897, 0.801, 0.703]` | Non-anatomical teleport at pt7 (`0.264`). |
| Inter-sample std (mean across 162 dims) | `0.0605` | `0.3824` | Near-constant face geometry across 161 classes. |

---

## 6. Recommended Fixes for Phase 1–2 (Actionable Handoff)

1. **Fix M1 (Observer `left_only` parity)**: Add `autoMirrorSingleLeft: false` (default `false` for `observer_162` model/template parity; keep opt-in only when `isLeftHanded === true`) in `src/recognition/features/observerFeatures.js:87-91, 101-104`, achieving **`0.000e+0` parity across 100% of frame types** (`both`, `right_only`, `left_only`, `no_hands`).
2. **Fix M3 (Do NOT ship corrupted `real_vsl_templates.json` or `signnet_int8.onnx`)**:
   - Inspect raw `VOYA_VSL` 1,605-dim layout to confirm exact `[Pose, LH, RH, Face]` offsets before any VOYA reuse, OR build real DBA templates directly from clean MediaPipe extractions (`data/interim/qipedc`, `data/interim/vid33`, and Phase 3 harvested VSL corpus).
   - Retrain / replace `signnet_int8.onnx` and `signnet_vsl_int8.onnx` on clean `video_landmark_extractor.py` features (never `download_real_vsl.py`'s corrupted slices).
3. **Fix M4 (Runtime SignNet wiring)**: Point `SignNetInference` default model + manifest to the clean `signnet_vsl_manifest.json` / `signnet_vsl_int8.onnx` (and new v4 trained model once exported), and elevate SignNet from fallback-only to primary/ensemble fusion with real DTW templates.
4. **Fix M2 & M5 (POV/Observer separation + DTW layout)**:
   - Pass `featureLayout: 'observer'` in `ObserverPipeline` (`src/recognition/pipelines/observerPipeline.js:22`).
   - Stop loading POV-162 synthetic templates into `obsDatasetStore` (`dataset_observer`).
   - In POV mode, bridge sequences via `povToObserverFrameVector162` (`viewpointTransform.js`) with `includeRestingArm: true` (or train a dedicated POV-162 head / arm-invariant model) before calling Observer-162 SignNet.
5. **Fix M6 (Handedness robustness)**: In Observer mode, match hands to `pose[15]`/`pose[16]` proximity (mirroring Python `assign_hands_by_pose_proximity`) before relying on MediaPipe handedness labels.
6. **Wire E4/E5**: Connect Top-K candidates from DTW + SignNet into `SentenceBuilder.addBeamStep()` / `VslBeamSearchDecoder`.
