# CHỈ MỤC KIẾN TRÚC — KHKT SignCam (Cha → Mẹ → Con)

> **Tài liệu tra cứu kiến trúc tổng thể** cho toàn bộ hệ sinh thái **KHKT SignCam** (Frontend Web/PWA/Android Capacitor + Backend Python ML/ONNX + Cầu nối phần cứng ESP32-S3).
> Mọi mô-đun cốt lõi được tổ chức theo cấu trúc 3 tầng **Cha (Miền chức năng) → Mẹ (Phân hệ) → Con (Tệp đơn nhiệm)** với `README.md` Tiếng Việt tại từng thư mục để tra cứu và bảo trì tức thì.
> **Bản đồ cây thư mục đầy đủ (sau tái cấu trúc 2026-12-14):** Xem [`docs/architecture/DIRECTORY_MAP.md`](docs/architecture/DIRECTORY_MAP.md).

---

## 1. Tổng Kết Tái Cấu Trúc Các Tệp Khổng Lồ (God Files — Before vs After)

*(Đo bằng số dòng vật lý `ReadAllLines`; giữ nguyên 100% API công khai tương thích ngược, 0 vòng lặp import và 0 suy giảm hiệu năng)*

### 1.1. Đợt 1 — 6 Tệp Lõi Đầu Tiên
| Tệp gốc (Facade giữ tương thích ngược) | Trước (LOC) | Sau (LOC) | Giảm | Phân hệ Cha → Mẹ → Con mới |
|---|---:|---:|---:|---|
| `src/main.js` | 3,249 *(3,214 ở Phase 0)* | **310** | **-90.5%** | `src/app/` (`lifecycle/`, `media/`, `render/`, `loop/`, `ui/`, `blind/`) |
| `src/avatar/threeAvatarRenderer.js` | 2,627 | **322** | **-87.7%** | `src/avatar/` (`scene/`, `rig/`, `poses/`, `motion/`) |
| `src/khkt_signcam/models/build_textbook_ontology.py` | 1,767 | **29** | **-98.4%** | `src/khkt_signcam/models/ontology/` (`themes_catalog.py`, `signs_basic_catalog.py`, `signs_social_catalog.py`, `signs_extended_catalog.py`, `signs_catalog.py`, `builder.py`) |
| `src/blind/mobilityAssistant.js` | 1,409 | **323** | **-77.1%** | `src/blind/` (`pipeline/`, `voice/`, `hud/`) |
| `src/ui/render/realisticMouthRenderer.js` | 1,222 | **14** | **-98.9%** | `src/speechTutor/mouth2d/` (`mouthProfileResolver.js`, `anatomySvgParts.js`, `pedagogyOverlays.js`, `humanMouthComposer.js`, `cartoonMouthComposer.js`, `index.js`) |
| `scripts/web_viewer.py` | 914 | **71** | **-92.2%** | `scripts/esp32_bridge/` (`serial_transport.py`, `audio_streamer.py`, `http_handlers.py`, `cli.py`, `dashboard.html`) |
| **TỔNG CỘNG ĐỢT 1 (6 tệp)** | **11,188** | **1,069** | **-90.4%** | **100% tệp Con đơn nhiệm, không mã rỗng hay hàm giữ chỗ** |

### 1.2. Đợt 2 (2026-12-14, nhánh `chore/repo-restructure-2026-12`) — 19 Tệp Khổng Lồ Tách `<= 400L`
- **6 tệp JS lõi:** `src/audio/tts.js` (`1,103→309L` + `src/audio/tts/` 5 tệp), `src/conversation/vietnameseToSignParser.js` (`1,102→44L` + `src/conversation/parser/` 6 tệp), `src/conversation/sentenceBuilder.js` (`1,273→353L` + `src/conversation/sentence/` 6 tệp), `src/recognition/dtwClassifier.js` (`1,682→164L` + `src/recognition/classifiers/` 7 tệp), `src/app/loop/inferenceLoopController.js` (`985→360L` + 3 mô-đun cùng thư mục), `src/speechTutor/gestureEvaluator.js` (`1,000→354L` + `src/speechTutor/evaluator/` 6 tệp).
- **6 tệp UI Controller & Renderer:** `src/ui/controllers/SpeechTutorController.js` (`1,647→291L` + `speech-tutor/` 7 tệp), `src/speechTutor/mouth3d/mouth3dRenderer.js` (`1,587→364L` + `parts/` 5 tệp), `src/ui/controllers/TutorModeController.js` (`1,467→308L` + `tutor/` 7 tệp), `src/app/ui/globalEventBinder.js` (`1,143→176L` + `events/` 5 tệp), `src/ui/render/signAvatar.js` (`1,120→321L` + `avatar2d/` 5 tệp), `src/ui/controllers/BlindModeController.js` (`1,088→138L` + `blind/` 5 tệp).
- **4 tệp CSS lớn (`39` partials giữ nguyên thứ tự cascade):** `src/ui/themes/brightTheme.css` (`551→7L` + `bright/` 2 tệp), `src/ui/themes/responsive.css` (`1,839→9L` + `responsive/` 8 tệp), `src/ui/styles/index.css` (`3,425→14L` + `base/` 13 tệp), `src/ui/themes/skeuomorphicDoodleTheme.css` (`4,336→22L` + `doodle/` 16 tệp).
- **3 pipeline Python ML:** `src/khkt_signcam/data/build_online_vsl_dataset.py` (`1,527→374L` + `dataset_builder/` 6 tệp), `src/khkt_signcam/data/video_landmark_extractor.py` (`1,439→234L` + `landmark_extractor/` 7 tệp), `src/khkt_signcam/data/vsl_motion_library_builder.py` (`1,224→151L` + `motion_builder/` 7 tệp).
- **Hợp nhất cấu trúc:** `src/` gọn `25 → 23` thư mục (`src/iot/` → `src/hardware/`, `src/styles/` → `src/ui/styles/`); root gọn `93 → 40` tệp; `archive/cleanup-2026-12/` cách ly an toàn `130` tệp (`26.98 MB`).

---

## 2. Cây Kiến Trúc Cha → Mẹ → Con — Frontend (`src/`)

Điểm vào HTML: `index.html` (Landing nhẹ), `spa.html`, `app.html` → nạp vỏ điều phối gọn nhẹ `src/main.js` (`310` dòng).

### 2.1. Điều phối ứng dụng & Hạ tầng lõi
- **`src/main.js`** — Vỏ điều phối `SignCamApp` (`310` dòng), giữ nguyên `window.app`, đăng ký `TabLifecycleManager` 8 chế độ và ủy quyền sang `src/app/`.
- **[`src/app/`](src/app/README.md)** — **[CHA]** Điều phối trung tâm ứng dụng (tách từ `src/main.js`):
  - [`src/app/lifecycle/`](src/app/lifecycle/README.md) — `modeOrchestrator.js` (chuyển đổi 8 chế độ & đồng bộ route), `lazySubsystemLoader.js` (nạp lười các phân hệ nặng).
  - [`src/app/media/`](src/app/media/README.md) — `cameraPermissionFlow.js` (xin quyền & khởi động đa nguồn Camera/Micro).
  - [`src/app/render/`](src/app/render/README.md) — `webglPoolManager.js` (quản lý vòng đời WebGL context tránh quá tải GPU).
  - [`src/app/loop/`](src/app/loop/README.md) — `inferenceLoopController.js` (`360` dòng, vòng lặp nhận diện chính 60Hz) + `frameInputPrep.js`, `tutorFrameEvaluator.js`, `signDetectionDispatcher.js`.
  - [`src/app/ui/`](src/app/ui/README.md) — `globalEventBinder.js` (`176` dòng) + `events/` (`androidLifecycleEvents.js`, `cameraAndHardwareEvents.js`, `mobileAndKeyboardEvents.js`, `navigationAndThemeEvents.js`, `workspaceAndModalEvents.js`), `conversationHudService.js`.
  - [`src/app/blind/`](src/app/blind/README.md) — `geminiLiveBridge.js` (cầu nối Opt-in cho chế độ Tìm Đồ Thông Minh Gemini Live).
- **[`src/core/`](src/core/README.md)** — **[CHA]** Hạ tầng runtime:
  - `onnxRuntime.js` (nạp lười `onnxruntime-web` từ `/ort-wasm`).
  - `lifecycle/` — `ResourceRegistry.js`, `TabLifecycleManager.js`.
  - `state/` — `DomRegistry.js`.
  - `i18n/` — `index.js` (re-export từ `src/i18n/index.js`).
- **[`src/config/`](src/config/README.md)** — **[CHA]** Cấu hình trung tâm: `constants.js`, `modes.js` (8 `UserModes`).
- **[`src/router/`](src/router/README.md)** — **[CHA]** Định tuyến URL: `routes.js`, `appRouter.js`.
- **[`src/utils/`](src/utils/README.md)** — **[CHA]** Hiệu năng 60 FPS Zero-GC: `adaptiveBudgetController.js`, `circularRingBuffer.js`, `gestureSpamGuard.js`.
- **[`src/i18n/`](src/i18n/README.md)** — **[CHA]** Đa ngôn ngữ giao diện: `index.js`, `vi.js`, `en.js`.
- **[`src/workers/`](src/workers/README.md)** — **[CHA]** Kết xuất nền `OffscreenCanvas`: `renderWorker.js`.
- **[`src/infrastructure/`](src/infrastructure/README.md)** — **[CHA]** Hạ tầng Gemini Opt-in (`gemini/`): `geminiConfig.js`, `geminiOrchestrator.js`, `multimodalFusionCoordinator.js`, `semanticCache.js`, `rateLimiter.js`, `persistentQueue.js`.
- **`src/environment/`** — **[CHA]** Giám sát bối cảnh môi trường runtime: `environmentMonitor.js`.

### 2.2. Thị giác, Nhận diện Thủ ngữ VSL & Hội thoại
- **[`src/vision/`](src/vision/README.md)** — **[CHA]** Thị giác MediaPipe cục bộ:
  - Tệp Con trực tiếp: `mediapipeLoader.js`, `frameSource.js`, `handEngine.js`, `poseEngine.js`, `faceEngine.js`, `primarySignerTracker.js`, `smoothing.js`, `kinematicInfiller.js`, `claheEnhancer.js`, `retinexEnhancer.js`, `lensUndistortionCalibrator.js`.
  - [`src/vision/filters/`](src/vision/filters/README.md) — **[MẸ]** TypeScript lõi: `frameQualityChecker.ts` (Quality Gate 3), `frameQualityTypes.ts`, `oneEuroFilter.ts`.
- **[`src/recognition/`](src/recognition/README.md)** — **[CHA]** Nhận diện thủ ngữ VSL lưỡng góc nhìn:
  - Tệp Con trực tiếp: `segmenter.js`, `resampler.js`, `staticSigns.js` (tay tĩnh tức thì R2), `dtwClassifier.js` (`164` dòng, facade), `decisionGate.js`, `vslBeamSearchDecoder.js`, `vslDialectAdapter.js`, `aslFingerspellingClassifier.js`, `internationalSignClassifier.js`.
  - `classifiers/` — **[MẸ]** Lõi DTW tách từ `dtwClassifier.js`: `dtwDistanceKernel.js`, `dtwFlatSolver.js`, `dtwSequenceMatcher.js`, `lbKeoghEnvelopes.js`, `partialPrefixMatcher.js`, `realAndStaticMatcher.js`, `templatePoolIndexer.js`.
  - [`src/recognition/pipelines/`](src/recognition/pipelines/README.md) — **[MẸ]** `povPipeline.js`, `observerPipeline.js`.
  - [`src/recognition/features/`](src/recognition/features/README.md) — **[MẸ]** `viewpointTransform.js` (phép xoay cứng SO(3) Observer↔POV), `povFeatures.js`, `observerFeatures.js`, `handFeatures.js`, `wristCentricNormalizer.js`, `geometry.js`, `facialActionUnits.js`, `nonManualGrammar.js`, `nonManualGrammarModel.js`, `spatialLocusTracker.js`.
  - [`src/recognition/evaluation/`](src/recognition/evaluation/README.md) — **[MẸ]** `qualityGates.ts`, `qualityGate1.ts`–`qualityGate4.ts`, `qualityGateRunner.ts`.
  - `clusters/handShapeCluster.js` và `normalization/` (`rotationInvariant.js`, `scaleInvariant.js`).
- **[`src/conversation/`](src/conversation/README.md)** — **[CHA]** Hội thoại & Ngữ pháp VSL hai chiều:
  - Facades & lõi: `sentenceBuilder.js` (`353` dòng), `vietnameseToSignParser.js` (`44` dòng), `predictor.js`, `vslGrammarEngine.js`.
  - `parser/` — **[MẸ]** `vslPhraseDictionary.js`, `motionVocabRegistry.js`, `vslClauseReorderer.js`, `clausePlanParser.js`, `signGlossToVietnamese.js`, `vslTextUtils.js`.
  - `sentence/` — **[MẸ]** `tokenVietnameseMap.js`, `grammarRulesCatalog.js`, `grammarRulesCore.js`, `grammarRulesExtended.js`, `clauseAssembler.js`, `beamStepHelper.js`.
- **[`src/domains/`](src/domains/README.md)** — **[CHA]** 4 bộ suy luận ONNX Web cục bộ:
  - `sign-recognition/signNetInference.js`
  - `speech-tutor/mouthShapeInference.js`
  - `audio-dsp/audioMelInference.js`
  - `blind-assist/essentialVisionInference.js`

### 2.3. Robot 3D, Luyện Phát Âm, Học Tập & Hỗ Trợ Khiếm Thị
- **[`src/avatar/`](src/avatar/README.md)** — **[CHA]** Robot Avatar 3D Humanoid (Three.js WebGL):
  - Facade & Mapper: `threeAvatarRenderer.js` (`322` dòng), `landmarkAvatarMapper.js`.
  - [`src/avatar/scene/`](src/avatar/scene/README.md) — `threeSceneSetup.js`.
  - [`src/avatar/rig/`](src/avatar/rig/README.md) — `organicHumanoidBuilder.js`.
  - [`src/avatar/poses/`](src/avatar/poses/README.md) — `poseKeyResolver.js`, `vslPoseCatalog.js`, `greetingsPoses.js`, `dailyNeedsPoses.js`, `medicalSosPoses.js`, `fingerspellingPoses.js`, `corpusPoses.js`.
  - [`src/avatar/motion/`](src/avatar/motion/README.md) — `biomechanicalConstraints.js`, `keyframeTrajectoryEngine.js`, `springAndSecondaryMotion.js`, `liveLandmarkMirror.js`.
  - `humanoid/` — `humanoidRig.js`, `kalidokitSolver.js`.
- **[`src/speechTutor/`](src/speechTutor/README.md)** — **[CHA]** Luyện phát âm & Khẩu hình 2D/3D:
  - Tệp Con trực tiếp: `speechCurriculum.js`, `speechPracticeEngine.js`, `mouthAnalyzer.js`, `pitchScorer.js`, `gestureEvaluator.js` (`354` dòng, facade), `airflowSimulator.js`.
  - `evaluator/` — **[MẸ]** Chấm điểm cử chỉ liên tục 0–100%: `scoringMath.js`, `fingerWristScorer.js`, `parametricMotionScorer.js`, `trajectoryDtwScorer.js`, `temporalStabilityTracker.js`, `calibrationAndFeedback.js`.
  - [`src/speechTutor/mouth2d/`](src/speechTutor/mouth2d/README.md) — **[MẸ]** Vẽ miệng 2D SVG giải phẫu: `mouthProfileResolver.js`, `anatomySvgParts.js`, `pedagogyOverlays.js`, `humanMouthComposer.js`, `cartoonMouthComposer.js`, `index.js`.
  - `mouth3d/` — **[MẸ]** Miệng 3D WebGL & nhép môi: `mouth3dRenderer.js` (`364` dòng), `vietnameseLipSync.js`, `lipSyncPlayer.js`, `index.js` + `parts/` (`mouthSceneBuilder.js`, `lipAndFaceGeometry.js`, `tongueAndDentalGeometry.js`, `mouthPoseMath.js`, `mouthCanvas2dFallback.js`).
  - `curriculum/extendedLessons.js`, `pedagogy/` (`breathingPacer.js`, `learnerCoach.js`), `scoring/` (`smoothedScorer.js`, `handKinematics.js`, `lessonGestureProfiles.js`), `gamification/rewardSystem.js`.
- **[`src/learning/`](src/learning/README.md)** — **[CHA]** Học tập VSL tương tác: `vslQuizEngine.js`, `coach/vslGestureCoach.js`, `progress/vslProgressTracker.js`, `progress/unifiedDailyGoal.js`.
- **[`src/blind/`](src/blind/README.md)** — **[CHA]** Hệ thống Dẫn đường & Hỗ trợ Người Khiếm Thị:
  - Điều phối trung tâm: `mobilityAssistant.js` (`323` dòng).
  - [`src/blind/pipeline/`](src/blind/pipeline/README.md) — `visionFusionPipeline.js`, `frameSamplingHelpers.js`.
  - [`src/blind/voice/`](src/blind/voice/README.md) — `blindAnnouncementService.js`.
  - [`src/blind/hud/`](src/blind/hud/README.md) — `radarHudRenderer.js`, `trackingHudRenderer.js`, `blindDomAdapter.js`.
  - Các phân hệ chuyên sâu: `vision/InfraredVisionProcessor.js`, `detector/InfraredObjectDetector.js`, `avoidance/ObstacleAvoidanceSystem.js`, `environment/` (`profiles.js`, `detectorScheduler.js`), `motion/egoMotionGuard.js`, `speech/voiceGovernor.js`, `ux/` (`adaptiveFrameGuard.js`, `orientationCompanion.js`), `gemini-live/` (`index.js`, `liveClient.js`, `audioBridge.js`, `voiceFlow.js`, `promptBuilder.js`) và các mô-đun cùng cấp (`speechQueue.js`, `hapticFeedback.js`, `distanceEstimator.js`, `environmentProfiles.js`, `voiceObjectFinder.js`, `spatialSonarRadar.js`, `binauralHrtfSonar.js`, `opticalExpansion.js`, `currencyDetector.js`, `vietnameseCurrencyClassifier.js`, `crosswalkNavigator.js`, `lightweightSignageReader.js`, `audioDescription.js`, `acousticEcholocation.js`, `tactileVocoder.js`).

### 2.4. Âm thanh, Dữ liệu, Giao diện & Phần cứng Web
- **[`src/audio/`](src/audio/README.md)** — **[CHA]** Âm thanh cục bộ: `audioContextManager.js`, `tts.js` (`309` dòng, facade) + `tts/` (`ttsConfig.js`, `ttsVoiceResolver.js`, `ttsEsp32Bridge.js`, `ttsPlaybackBackends.js`, `ttsAudioChime.js`), `speechSpeaker.js`, `stt.js`, `tones.js`, `pitch.js`, `vietnameseToneClassifier.js`, `affectiveProsodyEngine.js`, `dsp.js`, `acousticGuardian.js`, `acousticGuardianTrainedModel.js`, `infantCryNeedClassifier.js`.
- **[`src/data/`](src/data/README.md)** — **[CHA]** Kho tri thức VSL cục bộ: `vocabulary.js`, `cedVocabulary.js`, `vslLabelMap.js`, `realVslTemplates.js` *(BẢO VỆ)*, `defaultDataset.js`, `datasetStore.js`, `signCurriculum.js`, `signLibrary.js`, `visemes.js`, và [`src/data/curriculum/`](src/data/curriculum/README.md) (`vslCurriculumMaster.js`, `vslCorpusLessons.js`).
- **[`src/ui/`](src/ui/README.md)** — **[CHA]** Giao diện, Kết xuất 2D, CSS nền & Theme *(đã hợp nhất `src/styles/` → `src/ui/styles/` theo Q1)*:
  - Tệp Con trực tiếp: `vocabExplorer.js`, `mobileControllerUI.js`, `a11y/focusTrap.js`.
  - [`src/ui/controllers/`](src/ui/controllers/README.md) — `AvatarHeroController.js`, `BlindModeController.js` (`138L` + `blind/` 5 tệp), `TutorModeController.js` (`308L` + `tutor/` 7 tệp), `SpeechTutorController.js` (`291L` + `speech-tutor/` 7 tệp), `StudioRecordingController.js`, `SettingsController.js`, `index.js`.
  - [`src/ui/render/`](src/ui/render/README.md) — `skeletonRenderer.js`, `realisticMouthRenderer.js` *(facade 14L)*, `signAvatar.js` (`321L` + `avatar2d/` 5 tệp), `speechWaveformChart.js`, `pitchChart.js`, `velocityChart.js`, `airflowVisualizer.js`.
  - `styles/` — CSS nền tảng: `index.css` (`14L`, facade) + `base/` (`13` CSS partials `<= 400L`).
  - `effects/confettiCelebration.js`, `themes/` — `brightTheme.css` (`7L` + `bright/` 2 tệp), `responsive.css` (`9L` + `responsive/` 8 tệp), `skeuomorphicDoodleTheme.css` (`22L` + `doodle/` 16 tệp).
- **[`src/camera/`](src/camera/README.md)** — **[CHA]** Quản lý nguồn video: `cameraManager.js`.
- **[`src/hardware/`](src/hardware/README.md)** — **[CHA]** Giao tiếp phần cứng, quyền thiết bị & điều khiển ESP32 *(đã hợp nhất `src/iot/` theo Q1)*: `protocol.js`, `esp32Controller.js`, `tftAvatarStreamer.js`, `mediaPermissionManager.js`, `iotTester.js`, `devices/deviceHub.js`, `transports/wsTransport.js`, `transports/bleTransport.js`.

---

## 3. Cây Kiến Trúc Cha → Mẹ → Con — Backend ML & Cầu Nối ESP32

### 3.1. Backend ML & Data Science ([`src/khkt_signcam/`](src/khkt_signcam/README.md))
- `config.py`, `__init__.py` — Cấu hình đường dẫn chuẩn (`RAW_DATA_DIR`, `PROCESSED_DATA_DIR`, `MODELS_DIR`).
- **[`data/`](src/khkt_signcam/data/README.md)** — Thu thập & trích xuất landmark:
  - Facades & lõi: `build_online_vsl_dataset.py` (`374L`), `video_landmark_extractor.py` (`234L`), `vsl_motion_library_builder.py` (`151L`), `pov_projection.py`, `download_real_vsl.py`, `autonomous_internet_downloader.py`, `make_dataset.py`.
  - `dataset_builder/` (`corpus_loaders.py`, `local_video_cache.py`, `local_video_manifest.py`, `qipedc_downloader.py`, `split_and_leakage.py`), `landmark_extractor/` (`dual_video_reader.py`, `feature_encoders.py`, `quality_gate.py`, `record_splits.py`, `spatial_normalization.py`, `window_segmentation.py`), `motion_builder/` (`arm_hand_ik_solver.py`, `artifact_pipeline.py`, `constants.py`, `motion_entry_compiler.py`, `quaternion_math.py`, `video_window_extractor.py`).
- **[`features/`](src/khkt_signcam/features/README.md)** — Trích xuất đặc trưng & gom cụm DTW/DBA: `build_features.py`, `dtw_clustering.py`.
- **[`ml/`](src/khkt_signcam/ml/README.md)** — Huấn luyện PyTorch/Lightning & Backtest:
  - `models/` — `signnet.py`, `mouthnet.py`, `audionet.py`, `visionnet.py`.
  - `datasets/vsl_dataset.py`, `lightning/` (`train_lightning.py`, `vsl_data_module.py`, `vsl_lightning_module.py`).
  - Huấn luyện & đánh giá: `train_signnet.py`, `eval_signnet.py`, `finetune_online_vsl.py`, `continuous_active_learner.py`, `deep_continuous_trainer.py`, `one_hour_experiment_trainer.py`, `two_hour_deep_trainer.py`, `backtest_video.py`.
- **[`models/`](src/khkt_signcam/models/README.md)** — Ontology giáo trình, Dual-Engine & xuất ONNX:
  - `build_textbook_ontology.py` *(facade 29L)* → **[`ontology/`](src/khkt_signcam/models/ontology/README.md)**: `themes_catalog.py`, `signs_basic_catalog.py`, `signs_social_catalog.py`, `signs_extended_catalog.py`, `signs_catalog.py`, `builder.py`, `__init__.py`.
  - `dual_engine/` — `dual_engine_orchestrator.py`, `dual_engine_pipeline.py`, `vsl_label_dictionary.py`, `vsl_semantic_dictionary.py`.
  - Ngữ pháp, tổng hợp & xuất ONNX: `vsl_grammar_fst.py`, `vsl_kinematic_synthesizer.py`, `vsl_nmm_engine.py`, `vsl_signnet2.py`, `vsl_onnx_exporter.py`, `vsl_textbook_dataset.py`, `vsl_textbook_trainer.py`, `extract_textbook_pages.py`, `continuous_overnight_trainer.py`.
  - Các script huấn luyện/đánh giá chuyên biệt: `train_asl_fingerspelling.py`, `train_currency_classifier.py`, `train_donate_a_cry.py`, `train_insing1_sign.py`, `train_non_manual_markers.py`, `train_real_audio.py`, `train_real_model.py`, `train_vietnamese_tone.py`, `train_vsl_bigrams.py`, `train_vsl_trigrams.py`, `evaluate_real_audio.py`, `evaluate_real_model.py`, `train_model.py`, `predict_model.py`.
- **[`video/`](src/khkt_signcam/video/README.md)** — Luồng video tốc độ cao: `camera_stream_1080p.py`, `video_stream_pipeline.py`.
- **[`benchmarks/`](src/khkt_signcam/benchmarks/README.md)** — Đo độ trễ ONNX FP32/INT8: `onnx_latency_benchmark.py`.
- **[`tests/`](src/khkt_signcam/tests/README.md)** — 29 tệp kiểm thử hồi quy `pytest`.
- `utils/` — `pose_affinity.py`.

### 3.2. Bộ Công Cụ `scripts/` & Cầu Nối USB Serial ESP32-S3
- **[`scripts/esp32_bridge/`](scripts/esp32_bridge/README.md)** — Facade `scripts/web_viewer.py` (`71L`) ủy quyền cho `serial_transport.py`, `audio_streamer.py`, `http_handlers.py`, `gemini_token_proxy.py`, `dashboard.html`, `cli.py`, `__init__.py` (mặc định bind `127.0.0.1`, chặn CORS/CSRF & UART injection).
- **`scripts/build/`** — `copy-wasm.mjs`, `sync-spa-html.mjs` (đồng bộ Q4 `app.html` ↔ `spa.html`), `verify-release-packages.mjs`, `build-apk.bat`, `build-apk.sh`.
- **`scripts/bench/`** — `benchmark-3tier-latency.mjs`, `benchmark-100-sentences.mjs`, `vsl_dir_a_eval.mjs`, `vsl_dir_b_eval.mjs`, `blind-coco-matrix.mjs`, `calibrate-robot-vs-human.mjs`, `coverage-matrix.mjs`, `live_latency.mjs`.
- **`scripts/hardware/`** — `capture_boot_log.py`, `generate_vietnamese_font.py`, `health_check.py`, `play_pcm_to_esp32.py`, `test_iot_hardware.py`.
- **`scripts/ops/`** — `install-skills.mjs`, `run-devtools-audit.mjs`, `stitch_helper.js`, `verify-setup.ps1`.
- **`scripts/data/`** — `create-vrm-model.mjs`, `download-vrm-model.mjs`, `resize_pwa_icons.py`.
- **Root `scripts/`:** `package-release.mjs`, `release-components.json`, `decode_mp3_to_pcm.cjs`.

### 3.3. Tài Liệu, Báo Cáo & Kho Cách Ly An Toàn
- **`docs/architecture/DIRECTORY_MAP.md`** — Bản đồ cây thư mục chuẩn hóa đầy đủ cho toàn bộ kho mã nguồn.
- **`docs/khkt-submission/`** — Hồ sơ dự thi KHKT Đợt 1–3 (`HO_SO_KHKT_DOT_1..3.{md,docx}`) và `kịch-bản-1.docx`.
- **`docs/hardware/camera-reference/`** — Tài liệu datasheet & ảnh thông số ống kính OV2640 (di chuyển từ root `tài liệu camera/`).
- **`reports/repo-audit/`** — Hồ sơ kiểm toán & tái cấu trúc 2026-12 (`AUDIT_REPORT.md`, `RESTRUCTURE_PLAN.md`, `CLEANUP_INVENTORY.md`, `FIRMWARE_SPLIT_PLAN.md`, `REDTEAM_SYNTHESIS.md`).
- **`archive/cleanup-2026-12/`** — Khu cách ly 130 tệp cũ/rác (`26.98 MB`), hoàn tác 100% qua `restore.ps1` + `CLEANUP_MANIFEST.md` + `MOVE_LOG.csv` (chờ duyệt xóa vĩnh viễn).

---

## 4. Bản Đồ Tra Cứu Lỗi Nhanh (Khi gặp lỗi X → Mở đúng file Y)

| Nhóm sự cố / Triệu chứng (Lỗi X) | Mở đúng tệp xử lý (File Y) | Lệnh kiểm chứng nhanh |
|---|---|---|
| **1. Observer↔POV bị lệch nhãn, ngược tay trái/phải hoặc tay tĩnh R2 nhận sai / không nhảy** | • `src/recognition/features/viewpointTransform.js` *(phép xoay cứng SO(3) `det=+1`)*<br>• `src/recognition/staticSigns.js` *(luật hình học tay tĩnh)*<br>• `src/recognition/pipelines/observerPipeline.js` & `src/recognition/pipelines/povPipeline.js`<br>• `src/recognition/features/povFeatures.js` & `src/recognition/features/observerFeatures.js`<br>• `src/camera/cameraManager.js` *(cờ lật gương Mirrored/Un-mirrored)* | `npx vitest run tests/unit/sign-recognition/viewpointTransform.test.js tests/unit/sign-recognition/staticSignR2.test.js` |
| **2. Bài học VSL & Video YouTube bị lỗi Error 153 / video chết / không hiện fallback** | • `src/ui/controllers/TutorModeController.js` & `src/ui/controllers/tutor/` (`tutorVideoEmbed.js`, `tutorYoutubeUtils.js`)<br>• `src/data/signCurriculum.js` & `src/data/curriculum/vslCorpusLessons.js`<br>• `src/data/curriculum/vslCurriculumMaster.js`<br>• `src/learning/vslQuizEngine.js` & `src/learning/progress/vslProgressTracker.js` | `npx vitest run tests/integration/curriculumVideoIntegrity.test.js tests/unit/curriculum/curatedLessonVideos.test.js` |
| **3. Độ trễ 3 tầng tăng, giật lag <60 FPS, vòng lặp gọi trùng khung hình hoặc Quality Gate 3 lọt nhiễu** | • `src/app/loop/inferenceLoopController.js` & `src/app/loop/` (`frameInputPrep.js`, `tutorFrameEvaluator.js`, `signDetectionDispatcher.js`)<br>• `src/vision/filters/frameQualityChecker.ts` *(ngưỡng `clothConfusion`, `edgeProximity > 0.95`, `landmarkStability < 0.25`)*<br>• `src/vision/filters/oneEuroFilter.ts` & `src/vision/handEngine.js`<br>• `src/utils/adaptiveBudgetController.js` & `src/utils/circularRingBuffer.js`<br>• `src/recognition/dtwClassifier.js` & `src/recognition/classifiers/` (`dtwFlatSolver.js`, `lbKeoghEnvelopes.js`) | `node scripts/bench/benchmark-3tier-latency.mjs` |
| **4. Robot 3D bị lệch khớp, gập ngược khuỷu tay, mất WebGL hoặc thiếu từ điển động tác** | • `src/avatar/threeAvatarRenderer.js` *(facade)*<br>• `src/avatar/rig/organicHumanoidBuilder.js` *(khung xương PBR)*<br>• `src/avatar/motion/biomechanicalConstraints.js` *(khóa an toàn giải phẫu)* & `src/avatar/motion/keyframeTrajectoryEngine.js`<br>• `src/avatar/poses/poseKeyResolver.js` & `src/avatar/poses/vslPoseCatalog.js` (`greetingsPoses.js`, `dailyNeedsPoses.js`, `medicalSosPoses.js`, `fingerspellingPoses.js`, `corpusPoses.js`)<br>• `src/app/render/webglPoolManager.js` & `src/avatar/scene/threeSceneSetup.js` | `npx vitest run tests/unit/avatar/threeAvatarMultiKeyframeNmm.test.js tests/unit/avatar/landmarkAvatarMapper.test.js` |
| **5. Khẩu hình miệng 2D SVG / 3D WebGL sai âm vị, lệch thanh điệu hoặc mất đồng bộ nhép môi** | • **Miệng 2D SVG**: `src/speechTutor/mouth2d/mouthProfileResolver.js`, `anatomySvgParts.js`, `pedagogyOverlays.js`, `humanMouthComposer.js`, `cartoonMouthComposer.js`, `index.js` *(facade: `src/ui/render/realisticMouthRenderer.js`)*<br>• **Miệng 3D WebGL**: `src/speechTutor/mouth3d/mouth3dRenderer.js` & `parts/`, `vietnameseLipSync.js`, `lipSyncPlayer.js`<br>• **Chấm điểm & UI**: `src/speechTutor/mouthAnalyzer.js`, `src/speechTutor/pitchScorer.js`, `src/ui/controllers/SpeechTutorController.js` & `speech-tutor/` | `npx vitest run tests/unit/speech-tutor/realisticMouthRenderer.test.js tests/unit/speech-tutor/mouth3dRenderer.test.js` |
| **6. Hỗ trợ Khiếm thị (Radar 180°, tránh va chạm, đọc lặp giọng nói, nhận tiền Polymer, Gemini Live)** | • `src/blind/mobilityAssistant.js` *(điều phối chính)* & `src/ui/controllers/BlindModeController.js` (`blind/` 5 tệp)<br>• `src/blind/pipeline/visionFusionPipeline.js` & `frameSamplingHelpers.js`<br>• `src/blind/voice/blindAnnouncementService.js` & `src/blind/speech/voiceGovernor.js` & `src/blind/speechQueue.js`<br>• `src/blind/hud/radarHudRenderer.js`, `trackingHudRenderer.js`, `blindDomAdapter.js`<br>• `src/blind/avoidance/ObstacleAvoidanceSystem.js`, `src/blind/currencyDetector.js`, `src/app/blind/geminiLiveBridge.js` | `npx vitest run tests/integration/blindFocusModeIntegration.test.js tests/unit/blind-assist/blindEnvironmentScheduler.test.js tests/unit/blind-assist/blindUxPro.test.js` |
| **7. Lỗi Camera, quyền Micro, kết nối ESP32-S3 USB Bridge / WebSocket / BLE / phần cứng mạch** | • **Đọc trước bắt buộc**: `docs/HARDWARE_SIGNCAM.md` & `docs/hardware/camera-reference/`<br>• **Camera & Quyền**: `src/camera/cameraManager.js`, `src/hardware/mediaPermissionManager.js`, `src/app/media/cameraPermissionFlow.js`<br>• **Cầu nối USB PC**: `scripts/esp32_bridge/serial_transport.py`, `audio_streamer.py`, `http_handlers.py`, `gemini_token_proxy.py` *(facade: `scripts/web_viewer.py`)*<br>• **WebSocket/BLE**: `src/hardware/transports/wsTransport.js`, `bleTransport.js`, `src/hardware/esp32Controller.js`, `src/hardware/tftAvatarStreamer.js` | `pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py` & kiểm tra cổng COM theo `docs/HARDWARE_SIGNCAM.md` |
| **8. Python ML, Ontology 10 chủ đề, xuất ONNX, đánh giá mô hình hoặc suy luận ONNX Web** | • **Ontology**: `src/khkt_signcam/models/ontology/` (`themes_catalog.py`, `signs_basic_catalog.py`, `signs_social_catalog.py`, `signs_extended_catalog.py`, `signs_catalog.py`, `builder.py`; facade `src/khkt_signcam/models/build_textbook_ontology.py`)<br>• **Huấn luyện & Xuất ONNX**: `src/khkt_signcam/ml/models/`, `src/khkt_signcam/models/vsl_onnx_exporter.py`, `src/khkt_signcam/benchmarks/onnx_latency_benchmark.py`<br>• **Runtime Web**: `src/core/onnxRuntime.js` & `src/domains/` (`signNetInference.js`, `mouthShapeInference.js`, `audioMelInference.js`, `essentialVisionInference.js`) | `pytest src/khkt_signcam/` |

---

## 5. Vùng Tài Nguyên Được Bảo Vệ (Protected Paths) & Quy Tắc Bảo Trì An Toàn

### 5.1. Danh sách đường dẫn BẢO VỆ — KHÔNG tự ý chỉnh sửa/xóa
| Đường dẫn được bảo vệ | Lý do bảo vệ |
|---|---|
| `firmware/` | Firmware ổn định đã xác nhận chạy thực tế cả 4 thiết bị (TFT ST7735 + Loa MAX98357A + Mic INMP441 + Camera, tag `firmware-working-20261119`). Chỉ sửa khi có yêu cầu phần cứng rõ ràng và đã đọc `docs/HARDWARE_SIGNCAM.md`. |
| `public/models/` | Trọng số mô hình cục bộ (MediaPipe / ONNX / EfficientDet). Phải nạp 100% cục bộ, tuyệt đối không thay bằng link CDN. |
| `src/data/realVslTemplates.js` | Bộ nạp trọng tâm VOYA_VSL thực tế (Sakoe-Chiba DBA). Sửa sai làm hỏng trực tiếp độ chính xác nhận diện. |
| `vite.config.js`, `tsconfig.typecheck.json`, `playwright.config.ts`, `playwright.prod.config.ts`, `playwright.calibration.config.ts`, `pytest.ini`, `package.json`, `firebase.json` | Tệp cấu hình build, kiểm kiểu, E2E, Python test và đóng gói phát hành. Mọi thay đổi cần phạm vi phê duyệt riêng. |
| `docs/HARDWARE_SIGNCAM.md` | Nguồn sự thật phần cứng (sơ đồ chân GPIO, nguồn 3.3V/5V, SPI/I2S). Phải đọc trước mọi tác vụ mạch/ESP32. |
| `archive/cleanup-2026-12/` | Khu cách ly 130 tệp cũ/rác (`26.98 MB`), có thể hoàn tác 100% qua `restore.ps1`. **Không tự ý xóa vĩnh viễn** khi chưa có quyết định trực tiếp từ chủ dự án. |
| Các tệp script cũ / tạm ở thư mục gốc và `scripts/` | **Không tự động xóa** khi chưa có xác nhận trực tiếp từ người dùng. |

### 5.2. Quy tắc bảo trì & Cổng kiểm chứng bắt buộc sau khi sửa code
1. **Tuân thủ đơn nhiệm (Cha → Mẹ → Con)**: Thêm tính năng mới hãy đặt vào đúng thư mục Mẹ/Con tương ứng và cập nhật `README.md` của thư mục đó, không dồn ngược vào `src/main.js` hay các lớp facade.
2. **Bảo vệ dữ liệu người dùng (KHKT Security)**: Camera, micro và tọa độ mốc chỉ xử lý cục bộ trên thiết bị; chế độ Gemini Live mặc định tắt (Opt-in); luôn kiểm duyệt văn bản trước khi phát TTS.
3. **Chạy đủ 5 lệnh kiểm chứng trước khi bàn giao**:
```bash
npm run typecheck
npx vitest run
pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py
npm run build
node scripts/bench/benchmark-3tier-latency.mjs
```
