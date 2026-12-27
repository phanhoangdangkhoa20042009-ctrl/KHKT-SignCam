# Bản Đồ Cây Thư Mục — KHKT SignCam (`chore/repo-restructure-2026-12`)

> **Cập nhật:** 2026-12-14 · **Trạng thái:** Sau hoàn tất Phases 1–4 (Security hardening, Root/Scripts/Tests/Docs/Reports cleanup, Q1/Q4 consolidation, 19 monoliths split `<= 400L`, 0 circular imports).
> **Tổng quan:** Root `93 → 40` tệp · `src/` `25 → 23` thư mục cấp 1 · `archive/cleanup-2026-12/` cách ly `130` tệp (`26.98 MB`, hoàn tác 100% qua `restore.ps1`).

---

## 1. Thư Mục Gốc (Root — 40 tệp)

- **Entrypoints HTML:** `index.html` (Landing nhẹ), `app.html` *(nguồn chuẩn duy nhất)*, `spa.html` *(đồng bộ byte-for-byte với `app.html` qua `scripts/build/sync-spa-html.mjs`)*, `landing.html`.
- **Cấu hình & Build:** `package.json`, `package-lock.json`, `vite.config.js`, `tsconfig.typecheck.json`, `jsconfig.json`, `pytest.ini`, `capacitor.config.json`, `firebase.json`, `.firebaserc`, `.env.example`, `.gitignore`, `playwright.config.ts`, `playwright.prod.config.ts`, `playwright.calibration.config.ts`.
- **Điều hành & Tài liệu gốc:** `README.md`, `GEMINI.md`, `AGENTS.md`, `CLAUDE.md`, `ANCHOR.md`, `CHI_MUC_KIEN_TRUC.md`, `BACKLOG.md`, `MANIFEST.json`, `SETUP-MAY-MOI.md`, `PLAN.md`, `progress.md`, `task_plan.md`, `findings.md`, `BASELINE_STAGE0.md`, `BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md`, `DEVTOOLS_AUTOMATION_PLAN.md`, `PROMPT-CLINE-AUTO.md`.
- **Tài liệu tham chiếu vật lý & ảnh đối chứng:** `dev_kit_ESP32_ver2.pdf`, `[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành - SÁCH SCAN (Trần Thị Thiệp Cb).pdf`, `firmware_tft_cam_verify.jpg`, `tft_live_check.jpg`, `profile.png`.

---

## 2. Cây Thư Mục Toàn Dự Án

```text
KHKT-SignCam/
├── src/                                  # Toàn bộ mã nguồn Frontend (JS/TS/CSS) + Backend Python ML (23 thư mục cấp 1 + src/main.js)
│   ├── main.js                           # Vỏ điều phối SignCamApp (310L), ủy quyền sang src/app/
│   ├── app/                              # Điều phối trung tâm ứng dụng (lifecycle, media, render, loop, ui, blind)
│   │   ├── blind/                        # Cầu nối Opt-in Gemini Live cho chế độ Khiếm thị (geminiLiveBridge.js)
│   │   ├── lifecycle/                    # Chuyển đổi 8 chế độ (modeOrchestrator.js) & nạp lười phân hệ (lazySubsystemLoader.js)
│   │   ├── loop/                         # Vòng lặp nhận diện 60Hz (inferenceLoopController.js 360L + frameInputPrep, tutorFrameEvaluator, signDetectionDispatcher)
│   │   ├── media/                        # Luồng xin quyền & khởi động đa nguồn Camera/Micro (cameraPermissionFlow.js)
│   │   ├── render/                       # Quản lý vòng đời WebGL context tránh quá tải GPU (webglPoolManager.js)
│   │   └── ui/                           # Cập nhật HUD hội thoại (conversationHudService.js) & gắn sự kiện toàn cục (globalEventBinder.js 176L)
│   │       └── events/                   # 5 mô-đun sự kiện (androidLifecycle, cameraAndHardware, mobileAndKeyboard, navigationAndTheme, workspaceAndModal)
│   ├── audio/                            # Âm thanh cục bộ: TTS, STT, DSP, phân loại thanh điệu & giám sát âm thanh
│   │   └── tts/                          # 5 mô-đun tách từ tts.js (ttsConfig, ttsVoiceResolver, ttsEsp32Bridge, ttsPlaybackBackends, ttsAudioChime)
│   ├── avatar/                           # Robot Avatar 3D Humanoid (Three.js WebGL + Quaternion SLERP)
│   │   ├── humanoid/                     # Khung xương humanoidRig.js & giải IK thuần toán học kalidokitSolver.js
│   │   ├── motion/                       # Ràng buộc giải phẫu (biomechanicalConstraints), quỹ đạo keyframe, secondary motion, mirror
│   │   ├── poses/                        # Từ điển pose VSL theo chủ đề (greetings, dailyNeeds, medicalSos, fingerspelling, corpus) & resolver
│   │   ├── rig/                          # Bộ dựng hình khối PBR humanoid (organicHumanoidBuilder.js)
│   │   ├── robot3d/                      # Thư mục dự phòng tài nguyên mở rộng robot 3D (hiện trống)
│   │   └── scene/                        # Khởi tạo cảnh Three.js, ánh sáng & camera (threeSceneSetup.js)
│   ├── blind/                            # Hệ thống Dẫn đường & Hỗ trợ Người Khiếm thị (mobilityAssistant.js 323L + 11 phân hệ)
│   │   ├── avoidance/                    # Hệ thống tránh vật cản theo vùng không gian (ObstacleAvoidanceSystem.js)
│   │   ├── detector/                     # Nhận diện vật thể tầm gần / hồng ngoại (InfraredObjectDetector.js)
│   │   ├── environment/                  # Hồ sơ môi trường (profiles.js) & bộ lập lịch detector (detectorScheduler.js)
│   │   ├── gemini-live/                  # Client Opt-in Tìm Đồ Thông Minh Gemini Live (index, liveClient, audioBridge, voiceFlow, promptBuilder, tokenProvider)
│   │   ├── hud/                          # Vẽ Radar 180°, khung bám mục tiêu & DOM adapter (radarHudRenderer, trackingHudRenderer, blindDomAdapter)
│   │   ├── motion/                       # Bảo vệ chống rung chuyển động bản thân (egoMotionGuard.js)
│   │   ├── pipeline/                     # Hợp nhất thị giác & lấy mẫu khung hình (visionFusionPipeline.js, frameSamplingHelpers.js)
│   │   ├── speech/                       # Điều phối ưu tiên thông báo giọng nói (voiceGovernor.js)
│   │   ├── ux/                           # Đồng hành định hướng & bảo vệ khung hình thích ứng (orientationCompanion, adaptiveFrameGuard)
│   │   ├── vision/                       # Tiền xử lý thị giác thiếu sáng / hồng ngoại (InfraredVisionProcessor.js)
│   │   └── voice/                        # Dịch vụ đọc thông báo dẫn đường tiếng Việt (blindAnnouncementService.js)
│   ├── camera/                           # Quản lý nguồn video Webcam / ESP32 USB / WebSocket (cameraManager.js)
│   ├── config/                           # Hằng số hệ thống (constants.js) & cấu hình 8 UserModes (modes.js)
│   ├── conversation/                     # Hội thoại & Ngữ pháp VSL hai chiều (sentenceBuilder 353L, vietnameseToSignParser 44L, predictor, vslGrammarEngine)
│   │   ├── gloss/                        # Thư mục dự phòng bộ phân tích gloss (hiện trống)
│   │   ├── parser/                       # 6 mô-đun tách từ vietnameseToSignParser.js (vslPhraseDictionary, motionVocabRegistry, vslClauseReorderer, clausePlanParser, signGlossToVietnamese, vslTextUtils)
│   │   └── sentence/                     # 6 mô-đun tách từ sentenceBuilder.js (tokenVietnameseMap, grammarRulesCatalog/Core/Extended, clauseAssembler, beamStepHelper)
│   ├── core/                             # Hạ tầng runtime cốt lõi (onnxRuntime.js)
│   │   ├── i18n/                         # Re-export đa ngôn ngữ lõi
│   │   ├── lifecycle/                    # Quản lý vòng đời 8 tab (TabLifecycleManager.js) & giải phóng tài nguyên (ResourceRegistry.js)
│   │   └── state/                        # Sổ đăng ký phần tử DOM trung tâm (DomRegistry.js)
│   ├── data/                             # Kho tri thức từ vựng, bộ mẫu VOYA DBA (realVslTemplates.js), datasetStore & bài học
│   │   └── curriculum/                   # Giáo trình chuẩn VSL (vslCurriculumMaster.js, vslCorpusLessons.js)
│   ├── domains/                          # 4 bộ suy luận ONNX Web cục bộ tách theo miền
│   │   ├── audio-dsp/                    # Suy luận AudioNet Mel-spectrogram (audioMelInference.js)
│   │   ├── blind-assist/                 # Suy luận thị giác tối giản cho khiếm thị (essentialVisionInference.js)
│   │   ├── sign-recognition/             # Suy luận SignNet VSL ONNX (signNetInference.js)
│   │   └── speech-tutor/                 # Suy luận khẩu hình MouthNet ONNX (mouthShapeInference.js)
│   ├── environment/                      # Giám sát bối cảnh môi trường runtime (environmentMonitor.js)
│   ├── hardware/                         # Hợp nhất src/iot/ (Q1): protocol, rpi4Controller (façade RPi 4B + OV5647), esp32Controller (tương thích ngược), tftAvatarStreamer, mediaPermissionManager, iotTester
│   │   ├── devices/                      # Trung tâm quản lý thiết bị kết nối cục bộ (deviceHub.js)
│   │   └── transports/                   # Tầng truyền tải WebSocket (wsTransport.js) & Web Bluetooth (bleTransport.js)
│   ├── i18n/                             # Từ điển đa ngôn ngữ giao diện Tiếng Việt / Tiếng Anh (index.js, vi.js, en.js)
│   ├── infrastructure/                   # Hạ tầng dịch vụ phụ trợ Opt-in
│   │   └── gemini/                       # Cấu hình, rate limiter, semantic cache, persistent queue & orchestrator Gemini
│   ├── khkt_signcam/                     # Backend Python ML, trích xuất dữ liệu, ontology & đánh giá mô hình
│   │   ├── benchmarks/                   # Đo độ trễ suy luận ONNX FP32/INT8 (onnx_latency_benchmark.py)
│   │   ├── data/                         # Pipeline dữ liệu (build_online_vsl_dataset 374L, video_landmark_extractor 234L, vsl_motion_library_builder 151L, pov_projection)
│   │   │   ├── dataset_builder/          # 6 mô-đun (corpus_loaders, local_video_cache, local_video_manifest, qipedc_downloader, split_and_leakage, __init__)
│   │   │   ├── landmark_extractor/       # 7 mô-đun (dual_video_reader, feature_encoders, quality_gate, record_splits, spatial_normalization, window_segmentation, __init__)
│   │   │   └── motion_builder/           # 7 mô-đun (arm_hand_ik_solver, artifact_pipeline, constants, motion_entry_compiler, quaternion_math, video_window_extractor, __init__)
│   │   ├── features/                     # Trích xuất đặc trưng & gom cụm DTW/DBA (build_features.py, dtw_clustering.py)
│   │   ├── ml/                           # Huấn luyện PyTorch/Lightning (train_signnet_v4, finetune_online_vsl, backtest_video, models/, datasets/, lightning/)
│   │   ├── models/                       # Xuất ONNX, Dual-Engine, ngữ pháp FST & danh mục Ontology 10 chủ đề (ontology/, dual_engine/)
│   │   ├── tests/                        # Bộ kiểm thử hồi quy Python pytest (218 passed, 3 skipped)
│   │   ├── utils/                        # Tiện ích hình học & độ tương đồng pose (pose_affinity.py)
│   │   └── video/                        # Luồng đọc camera 1080p tốc độ cao (camera_stream_1080p.py, video_stream_pipeline.py)
│   ├── learning/                         # Học tập VSL tương tác (vslQuizEngine.js)
│   │   ├── coach/                        # Huấn luyện viên phản hồi cử chỉ theo thời gian thực (vslGestureCoach.js)
│   │   └── progress/                     # Theo dõi tiến độ học & mục tiêu hằng ngày (vslProgressTracker.js, unifiedDailyGoal.js)
│   ├── recognition/                      # Nhận diện thủ ngữ VSL lưỡng góc nhìn (dtwClassifier 164L, segmenter, staticSigns, beamSearchDecoder, decisionGate)
│   │   ├── classifiers/                  # 7 mô-đun lõi DTW (dtwDistanceKernel, dtwFlatSolver, dtwSequenceMatcher, lbKeoghEnvelopes, partialPrefixMatcher, realAndStaticMatcher, templatePoolIndexer)
│   │   ├── clusters/                     # Gom cụm hình dạng bàn tay (handShapeCluster.js)
│   │   ├── corrNet/                      # Thư mục dự phòng kiến trúc CorrNet (hiện trống)
│   │   ├── evaluation/                   # Khung Quality Gates 1–4 TypeScript (qualityGates.ts, qualityGate1..4.ts, qualityGateRunner.ts)
│   │   ├── features/                     # Biến đổi góc nhìn SO(3) (viewpointTransform), đặc trưng POV/Observer, NMM & spatial locus
│   │   ├── normalization/                # Chuẩn hóa bất biến xoay/tỷ lệ (rotationInvariant.js, scaleInvariant.js)
│   │   ├── pipelines/                    # 2 nhánh nhận diện độc lập góc nhìn thứ nhất & đối diện (povPipeline.js, observerPipeline.js)
│   │   └── uniSign/                      # Thư mục dự phòng kiến trúc UniSign (hiện trống)
│   ├── router/                           # Định tuyến URL chuẩn hóa 8 chế độ (routes.js, appRouter.js)
│   ├── speechTutor/                      # Luyện phát âm, khẩu hình 2D/3D & chấm điểm cử chỉ liên tục 0–100% (gestureEvaluator 354L)
│   │   ├── curriculum/                   # Bài học phát âm mở rộng (extendedLessons.js)
│   │   ├── evaluator/                    # 6 mô-đun chấm điểm cử chỉ (scoringMath, fingerWristScorer, parametricMotionScorer, trajectoryDtwScorer, temporalStabilityTracker, calibrationAndFeedback)
│   │   ├── gamification/                 # Hệ thống thưởng & chuỗi luyện tập (rewardSystem.js)
│   │   ├── mouth2d/                      # Kết xuất miệng 2D SVG giải phẫu & hoạt hình (6 tệp + index.js)
│   │   ├── mouth3d/                      # Kết xuất miệng 3D WebGL & nhép môi tiếng Việt (mouth3dRenderer 364L, vietnameseLipSync, lipSyncPlayer)
│   │   │   └── parts/                    # 5 mô-đun hình học/fallback 3D (mouthSceneBuilder, lipAndFaceGeometry, tongueAndDentalGeometry, mouthPoseMath, mouthCanvas2dFallback)
│   │   ├── pedagogy/                     # Điều nhịp thở & huấn luyện sư phạm (breathingPacer.js, learnerCoach.js)
│   │   └── scoring/                      # Hồ sơ cử chỉ bài học, động học bàn tay & bộ làm mượt điểm (lessonGestureProfiles, handKinematics, smoothedScorer)
│   ├── ui/                               # Toàn bộ giao diện, điều khiển, kết xuất 2D, CSS nền & theme (hợp nhất src/styles/ theo Q1)
│   │   ├── a11y/                         # Bẫy tiêu điểm bàn phím WCAG 2.2 (focusTrap.js)
│   │   ├── controllers/                  # 6 controller chế độ + 3 thư mục phân rã con (blind/, speech-tutor/, tutor/)
│   │   │   ├── blind/                    # 5 mô-đun tách từ BlindModeController.js (138L)
│   │   │   ├── speech-tutor/             # 7 mô-đun tách từ SpeechTutorController.js (291L)
│   │   │   └── tutor/                    # 7 mô-đun tách từ TutorModeController.js (308L)
│   │   ├── effects/                      # Hiệu ứng chúc mừng hoàn thành bài học (confettiCelebration.js)
│   │   ├── render/                       # Kết xuất 2D: skeleton, biểu đồ pitch/waveform/velocity, facade mouth2d & signAvatar (321L)
│   │   │   └── avatar2d/                 # 5 mô-đun vẽ nhân vật 2D tách từ signAvatar.js (playback, poseResolver, sceneRenderer, bodyCanvas, handCanvas)
│   │   ├── styles/                       # CSS nền tảng (chuyển từ src/styles/ theo Q1): index.css (14L)
│   │   │   └── base/                     # 13 CSS partials <= 400L giữ nguyên thứ tự cascade
│   │   └── themes/                       # 3 lớp giao diện & responsive (brightTheme 7L, responsive 9L, skeuomorphicDoodleTheme 22L)
│   │       ├── bright/                   # 2 CSS partials giao diện sáng độ tương phản cao
│   │       ├── doodle/                   # 16 CSS partials giao diện Skeuomorphic Doodle (sáng/tối + WCAG AAA)
│   │       └── responsive/               # 8 CSS partials bố cục Mobile/Tablet/Desktop
│   ├── utils/                            # Tiện ích hiệu năng 60 FPS Zero-GC (adaptiveBudgetController, circularRingBuffer, gestureSpamGuard)
│   ├── vision/                           # Nạp MediaPipe cục bộ, trích xuất Hand/Pose/Face, tiền xử lý ảnh & theo dõi người ký chính
│   │   └── filters/                      # Bộ lọc TypeScript lõi: Quality Gate 3 (frameQualityChecker.ts, frameQualityTypes.ts) & oneEuroFilter.ts
│   └── workers/                          # Web Worker kết xuất nền OffscreenCanvas (renderWorker.js)
│
├── scripts/                              # Bộ công cụ tự động hóa, benchmark, cầu nối phần cứng & đóng gói phát hành
│   ├── package-release.mjs               # Đóng gói bản phát hành nguồn/dataset/models kèm SHA256SUMS (cùng release-components.json)
│   ├── web_viewer.py                     # CLI facade (71L) của cầu nối USB Serial ESP32-S3, ủy quyền sang scripts/esp32_bridge/
│   ├── decode_mp3_to_pcm.cjs             # Bộ giải mã âm thanh MP3 sang PCM 16kHz phục vụ phát qua loa ESP32
│   ├── build/                            # Script build & kiểm chứng: copy-wasm.mjs, sync-spa-html.mjs (Q4), verify-release-packages.mjs, build-apk.{bat,sh}
│   ├── bench/                            # 8 script đo độ trễ 3 tầng, 100 câu VSL, ma trận phủ & đối chuẩn Dir A/Dir B/COCO
│   ├── esp32_bridge/                     # Gói cầu nối ESP32-S3 (archive) + proxy token Gemini Live cục bộ (loopback, CORS/CSRF, UART sanitize)
│   ├── rpi4_edge/                        # Dịch vụ Edge Daemon Python trên Raspberry Pi 4 Model B (4GB) + Camera OV5647 CSI-2 (HTTP :80, WS :81, SPI0 ST7735, I2S ALSA, systemd)
│   ├── hardware/                         # Công cụ phần cứng: capture_boot_log, generate_vietnamese_font, health_check, play_pcm_to_esp32, test_iot_hardware
│   ├── ops/                              # Vận hành & kiểm toán: install-skills.mjs, run-devtools-audit.mjs, stitch_helper.js, verify-setup.ps1
│   └── data/                             # Tiện ích tạo/tải tài sản VRM & đổi cỡ icon PWA (create-vrm-model, download-vrm-model, resize_pwa_icons)
│
├── tests/                                # Toàn bộ kiểm thử tự động JS/TS (Vitest + Playwright) & Python (pytest)
│   ├── unit/                             # Kiểm thử đơn vị phân nhóm theo 18 miền chức năng (audio, avatar, blind-assist, sign-recognition, speech-tutor, ui-utils, ...)
│   ├── integration/                      # 15 tệp kiểm thử tích hợp đa phân hệ (curriculum, blindFocusMode, speechMouth, uxUpgrades, adversarialHardening, ...)
│   ├── e2e/                              # Kiểm thử E2E & Mobile/A11y Playwright (89/89 PASS), helpers/ & baselines desktop 1280x800
│   ├── e2e_vsl_pipeline/                 # Kiểm thử hồi quy Python 4 tầng cho pipeline VSL (test_tier1..4)
│   ├── fixtures/                         # Dữ liệu mẫu kiểm thử cố định (vsl_sentences_50.json)
│   ├── test_esp32_bridge_token_proxy.py  # Kiểm thử bảo mật loopback/CORS/CSRF cho cầu nối & Gemini token proxy
│   └── test_rpi4_edge_daemon.py          # Kiểm thử đơn vị & tích hợp cho dịch vụ Raspberry Pi 4B + OV5647 Edge Daemon
│
├── docs/                                 # Tài liệu kỹ thuật, hồ sơ KHKT, kế hoạch & hướng dẫn sử dụng
│   ├── architecture/                     # Tài liệu bản đồ kiến trúc chuẩn (DIRECTORY_MAP.md — file này)
│   ├── hardware/                         # Sơ đồ chân GPIO, sơ đồ đấu nối, bảng thông số & tài liệu tham chiếu ống kính (camera-reference/)
│   ├── khkt-submission/                  # Hồ sơ dự thi KHKT Đợt 1–3 (.md & .docx) và kịch bản thuyết trình
│   ├── plans/                            # Lưu trữ các kế hoạch triển khai theo từng giai đoạn phát triển
│   ├── poster/                           # Thiết kế poster KHKT, script xuất PDF/A3, ảnh chụp màn hình & microbench
│   └── *.md                              # Hướng dẫn cấp 1 tại docs/ (HARDWARE_SIGNCAM.md, USER_GUIDE.md, LEARN_GUIDE.md, TROUBLESHOOTING.md, SECURITY.md, WORKFLOW.md, ...)
│
├── reports/                              # Báo cáo kiểm toán, benchmark & lưu trữ kết quả thực nghiệm
│   ├── vsl-v4/                           # Toàn bộ báo cáo & quyết định đợt nâng cấp VSL v4 Phases 0–6 (FINAL.md, DECISIONS.md, phase0..6)
│   ├── repo-audit/                       # Hồ sơ kiểm toán & tái cấu trúc 2026-12 (AUDIT_REPORT, RESTRUCTURE_PLAN, CLEANUP_INVENTORY, FIRMWARE_SPLIT_PLAN, REDTEAM_SYNTHESIS, _redteam/)
│   ├── figures/                          # Hình vẽ sơ đồ mạch, ảnh đối chứng giao diện & JSON đánh giá mô hình
│   ├── report_figures/                   # 8 hình minh họa chuẩn (fig1..fig7) dùng cho báo cáo KHKT
│   └── archive/                          # Lưu trữ báo cáo các giai đoạn lịch sử (f-1..f4, phase0..phase9, phaseS)
│
├── archive/                              # Kho cách ly an toàn & lưu trữ lịch sử trước tái cấu trúc
│   ├── cleanup-2026-12/                  # Cách ly 130 tệp (26.98 MB) từ Phase 2; theo dõi qua CLEANUP_MANIFEST.md, MOVE_LOG.csv & restore.ps1 (chờ duyệt xóa vĩnh viễn)
│   └── legacy_pre_overhaul/              # Lưu trữ log dữ liệu & avatar cũ trước đại tu kiến trúc
│
├── firmware/                             # Dự án PlatformIO ESP32-S3 N16R8 (src/main.cpp FW 2026-12-14-VSL-V4-TFTBOT, include/{config.h,vietnamese_font.h}, backups/, sketch test riêng; tách file Q3 hoãn đến sau test COM8 thật)
├── android/                              # Vỏ ứng dụng Android Native Capacitor 8.5 (app/, capacitor-cordova-android-plugins/, Gradle build; H-03/M-11 đã vá, H-02 chờ loopback relay)
├── proxy/                                # Máy chủ proxy không lộ khóa API cho môi trường production
│   └── cloudflare-worker/                # Cloudflare Worker cấp ephemeral token Gemini Live (worker.js, wrangler.toml, README.md)
├── data/                                 # Dữ liệu huấn luyện & đánh giá cục bộ (raw/ [.mp4 gitignored], interim/, processed/, manifests/, external/, backups/)
├── models/                               # Sổ đăng ký siêu dữ liệu mô hình & checksum (model_registry.json)
└── public/                               # Tài sản tĩnh phục vụ trực tiếp trên Web/PWA/APK (models/ cục bộ, ort-wasm/, wasm/, fonts/, icons/, manifest.json, sw.js)
```

---

## 3. Tóm Tắt Chuẩn Hóa Kiến Trúc (2026-12-14)

- **Hợp nhất thư mục cấp 1 (`Q1`):** `src/` rút gọn `25 → 23` thư mục (`src/iot/` → `src/hardware/`; `src/styles/` → `src/ui/styles/`).
- **Đồng bộ HTML (`Q4`):** `app.html` là bản nguồn duy nhất; `spa.html` được kiểm tra đồng bộ byte-for-byte trong `prebuild` (`scripts/build/sync-spa-html.mjs --check`) và Vitest (`tests/unit/ui-utils/htmlParity.test.js`).
- **Phân rã 19 tệp khổng lồ (`<= 400L`):** `6` tệp JS lõi + `6` tệp UI controller/renderer + `4` stylesheet CSS (`39` partials giữ nguyên cascade) + `3` pipeline dữ liệu Python ML — tất cả giữ nguyên 100% API mặt tiền (façade) và `0` vòng lặp import.
- **Bảo lưu phần cứng (`Q3`):** `firmware/src/main.cpp` (`1,904L`, `FW_VERSION="2026-12-14-VSL-V4-TFTBOT"`) giữ nguyên chỉ đọc, hoãn tách theo `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md` cho đến khi xác thực vật lý trên mạch ESP32-S3 qua `COM8`.
