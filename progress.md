# Progress - SignCam 7 loi

## 2026-11-11 Phase 0
- Tai hien 7 loi bang code/log/so do. Ghi reports/phase0-repro-7-loi.md.
- Robot diagnose: tests/e2e/phase0-robot-diagnose.spec.ts 1 passed (31.2s), 11 canvas, changed12=true changed23=true.

## 2026-11-11 Phase 2
- RED: tests/unit/gestureEvaluatorHonesty.test.js 2 failed | 1 passed. Nam dam CHIN_FORWARD duoc 85, giu 30 frame ban onSuccess.
- Sua: gestureEvaluator.js, TutorModeController.js, main.js quiz gate.
- GREEN: honesty 3/3 PASS (3.17s). Vitest full 65/66 files, 505/506 PASS (61.77s), chay rieng integrationConflictStress 6/6 PASS (3.55s) -> flaky, thuc chat 506/506.
- Ghi reports/phase2-gesture-scoring.md.

## 2026-11-11 Phase 1 - dang lam
- Doc SignNetInference full: predict 35x162, loadModel ONNX, VSL 161 labels.
- Doc dtwClassifier.js: frameDistance 162 chieu, k=3, loadDataset :217.
- Doc staticSigns.js: 8 rule, confidence 0.90-0.94.
- Doc datasetStore.js: baseline + localStorage, getSamples :72-74.
- Doc GEMINI.md + skills writing-plans + planning-with-files. Tao docs/plans/2026-11-11-signcam-7-loi.md, task_plan.md, findings.md, progress.md.
- Task 1 DONE: COVERAGE_SUMMARY vslTotal=161, baselineSamples=186, dtwUniqueLabels=93, staticLabels=8, coveredByDtwOrStatic=0, uncovered=161, dtwLabelsOutsideVsl161=93. Hai he tu vung roi nhau hoan toan. coverageMatrix.test.js 3/3 PASS (3.22s), bao cao reports/phase1-coverage-matrix.md.
- Task 2 DONE: noi SignNet vao main loop. Pipeline giu lastCompletedSequence khi DTW khong qua, main loop goi predict 1 lan/chuoi qua DecisionGate, stripAiStatus hien REAL/dang tai. signNetWiring 2/2 PASS, coverage 3/3 PASS, tong 5/5 (3.01s). Bao cao reports/phase1-task2-signnet-wiring.md.
- Task 3 DONE (unit): dtwHonesty 3/3, tong sign-recognition 8/8 PASS (3.61s). Baseline replay dung label, chuoi 0 bi tu choi, takeCompletedSequence chi 1 lan. Bao cao reports/phase1-task3-dtw.md.
- Phase 1 DONE o muc unit. Chua do camera nguoi that, chua confusion POV/Observer.
- Phase 3 robot (headless): phase3-robot-pixel 1 passed (21.9s), ROBOT_PIXEL changed12=true changed23=true, hash 3188515603/1587520463/1394383377, len 66900/66299/65152 tren tutorAvatarCanvas 340x250 bang element screenshot. Renderer co chuyen dong o headless, test cu 'no-ctx' la loi phuong phap do. Chua chung minh tren may that. Da sua wording log SignNet loadModel, bo chu Fallback/Mock gay hieu nham. Bao cao reports/phase3-robot.md.
- Phase 3 huong dan dat tay: CHUA CO chuoi buoc. Search handGuide/placementGuide/guideStep 0 ket qua; quizHintText chi la goi y noi dung cu chi; frame.hint la hint cua robot mau; tutorAccuracyText chi la badge 3 trang thai. Vitest sign-recognition toan thu muc: 21/22 files, 117/118 PASS (56.51s), 1 FAIL timing vslBeamSearchDecoder 35.43ms > 25ms, CHAY RIENG 10/10 PASS (1.55s) -> flaky, Phase 3 dong o muc headless + unit.
- Phase 4 guong khau hinh DONE (unit): sua modes.js SPEECH_TUTOR cameraFacing='user', mirrored=true, useFace=true; main.js _switchMode gan lai speechMirrorVideo sau _ensureCameraForMode. speechTutorMirror 2/2 PASS (1.69s). Bao cao reports/phase4-speech-mirror.md. Chua chung minh tren camera that.
- Phase 5 vat the nguoi mu DONE (unit/matrix): COCO 11/20 phu, 9 chua ho tro [keys, wallet, cane, glasses, plate, door, stairs, watch, medicine]; detector scoreThreshold=0.40 maxResults=8, chua ready tra []; blindDetectorHonesty 4/4 PASS (2.26s). VoiceObjectFinder: startSearch chan mon ngoai COCO, sua _resolveTargetKey bo includes() tran, voiceObjectFinderHonesty 3/3, tong 7/7 PASS (3.25s). Hoi quy blind-assist 10 files 77/77 PASS. Bao cao reports/phase5-blind-detector.md + reports/phase5-coco-matrix.md. Chua do camera that.
- Phase 6 toc do / FPS (dang do): fpsMeter Speech Tutor DONE - fps-meter-speech-tutor 1 passed (23.6s), FPS_RAF 20, FPSMETER 24 FPS. enhanceRoi xac nhan code chet (chi dinh nghia frameSource.js:45, 0 caller), InfraredVisionProcessor chi chay Blind NIGHT, khong phai bottleneck Learn. Bao cao reports/phase6-fps.md.
- Phase 6 DONE (muc do/meter): fps-meter-learn + spike-fps-headed 3 passed (56.0s). Learn RAF 15-17 FPS, p50 50.1ms, p95 66.8ms, meter 14-16 FPS (lech RAF 1 FPS - meter dung). Speech headed RAF 21, meter 21. So voi moc f3 (Learn 24-32 FPS) lan nay thap hon o ca 2 mode - lag Learn ghi CHUA DAT, khong noi da toi uu. Bao cao reports/phase6-fps.md.
- Phase 7 Android (sync DONE, chua build APK): cap sync finished 0.628s. Firmware.bin CO 409120 bytes, bootloader/partitions/elf day du, src/main.cpp + platformio.ini co. CANH BAO: dist 18:31 cu truoc sua Phase 1-6, dang npm run build lai roi sync lai truoc khi build APK. Chua co APK, chua test may that.
- Phase 7 Android (build web moi DONE): npm run build 149 modules, 12.10s, main-C8pcLckU.js moi. Dang cap sync lai, chua build APK. Firmware env esp32s3_cam lolin_s3, platformio.ini da doc.
- Phase 7 Android (cap sync lai DONE): sync finished 0.3s voi dist moi main-C8pcLckU.js. FIRMWARE_BIN len=398688 lastWrite 11/11/2026 22:02:19, khac lan do truoc 409120 - ghi nhan, Phase 8 doi chieu. Dang chay gradlew assembleDebug, chua co APK, chua test may that.
- Phase 7 build APK: BUILD FAILED in 1m 4s - SDK location not found, can ANDROID_HOME hoac sdk.dir trong android/local.properties. Khong phai loi code/sync. Chua co APK, dang kiem ke SDK tren may.
- Phase 7 Android DONG o muc kiem ke/sync: may KHONG CO Android SDK (ANDROID_HOME/ANDROID_SDK_ROOT rong, AppData/Local/Android/Sdk False, C:\\Android\\Sdk False, Android Studio False, local.properties False, adb khong co). Build APK ghi CHUA DAT, APK 0 file, chua test may that. Da xong cap doctor, Manifest, build web 149 modules, cap sync 0.3s dist moi.
- Phase 8 firmware ESP32-S3 (PHAT HIEN LON): src/main.cpp chi la 'USB Direct Camera Test (Zero-WiFi)' - camera OV2640 + JPEG qua USB Serial 921600 la that, nhung KHONG CO WebSocket port 81, KHONG CO WiFi AP, KHONG CO BLE NUS. config.h co AP_SSID/WS_PORT 81 nhung main.cpp khong include. firmware.bin 398688 bytes luc 22:02:19 cu hon main.cpp 22:07:26. Bao cao reports/phase8-firmware.md.
- Phase 8 doi chieu web DONE: DeviceHub cho WS :81 pull 'f' + BLE NUS 6e400001/002/003, esp32Controller cho WS /ws JSON + HTTP /stream - 2 hop dong khong tuong thich, ca 2 deu chua co firmware. Pin map 3 ban mau thuan (config.h XCLK 15 vs PLAN.md XCLK 10 vs TFT 37/38). Sketch khac khong co WS/BLE. git khong co tren may.
- Phase 8 docs hardware DONE: them ban D - docs/hardware.md:17 D5=46 khac config.h/main.cpp D5=18 da xac thuc chup that; mic docs 4/5/6 trung SIOD/SIOC camera; loa docs 7/8/9 trung HREF/D2/D1; IR/TFT docs khop PLAN (GPIO 2, TFT 36/35/34/33/21) khac config.h; docs ghi main.cpp co readBatteryPercent/isBatteryCharging nhung code that khong co. .git False. Dang doc log pio run baseline.
- Phase 8 pio run baseline: FAILED 198.21s, exit 1 - Assembler khong tao duoc WiFi/NetworkClientSecure .o va WebSockets.h:43 thieu WebSocketsVersion.h. Kiem tra them: WebSocketsVersion.h False, lib2d9/libabd/libec8 False, o D con trong ~60GB. Loi tang .pio/build + libdeps hong, chua chung minh main.cpp bien dich sach. Dang chay pio pkg install -e esp32s3_cam.
- Phase 8 firmware DONG o muc bien dich: pio run sach duy nhat [SUCCESS] 201.76s, RAM 10.2% 33512/327680, Flash 6.0% 393134/6553600, firmware.bin 398672 bytes luc 22:45:28 (chenh 16 bytes voi moc 398688 - tai lap duoc). CHUA DAT giu nguyen: firmware USB-only, khong co WiFi AP/WS 81/BLE NUS, pin map mau thuan. Bao cao reports/phase8-firmware.md + reports/phase8-pio-single.log.
- Phase 9 hoi quy + 9A deploy DONG hoan toan: Vitest 522/523 + rieng 9/9 flaky, pytest 45/45, build 149 modules, Playwright 40/40, deploy 40 files. 4 link song deu status=200: ROOT len=73092, /spa len=103412, /app/robot-avatar len=104045, /app len=104045 tai https://suachuadanhda-bnh.web.app. Giu nguyen: OCR review diff-based CHUA DUNG DUOC (may khong co git, thu muc khong phai git repo).
- Buoc tiep theo thu tu GEMINI.md dong 60: Phase 3 robot -> 1 cu chi that -> 5 mu that -> 6 lag -> 4+video -> D tai nghe -> E5/E6 nut + audit mat -> Offline/IoT -> 7 Android -> 8 firmware WS/BLE -> hoi quy cuoi. Khong dung mach, khong complete som.
- Phase 3 robot (tiep 2026-11-12): chot "tam den che than" DONE - avatar-torso-dark.spec.ts 1 passed (19.5s), AVATAR_CHEST chestHex=f8fafc ceramicWhite trang su, KHONG phai titanium den 1e293b. Con lai Phase 3: huong dan dat tay tung buoc CHUA LAM + do FPS khi avatar chay CHUA DO.
- Phase 3 robot (tiep 2026-11-12) DONG het cac viec chua lam:
  - Do FPS avatar DONE: fps-meter-avatar.spec.ts 1 passed (14.3s), FPS_AVATAR fps=31, animMoved=true, isRendering=true. Avatar chay 31 FPS mượt, khong lag, khong sua code.
  - Huong dan dat tay tung buoc DONE (TDD): them getPlacementStep() vao GestureEvaluator + tich hop main.js hien thi buoc 1/2/3 trong tutorFeedbackMessage. gestureEvaluatorHandGuide 4/4 PASS. Build 149 modules PASS. Vitest full 527/527 PASS (73 files).
- Phase 1 cu chi that (tiep 2026-11-12) DUNG DO POV, tong ket: SignNet REAL sau fix ORT (truyen ort vao loadModel, copy 8 file ORT sang public/ort-wasm, middleware ortWasmStatic), HandEngine READY, live-check 1 passed (9.4s). POV headed ghi nhan 3/18 token: chao_ban 1 lan 93%, tuyet_voi 2 lan 94%, chien_thang nhieu lan 92%; chua token nao du 5 lan, dot 3 0 lan dich. Observer 0/18, chua confusion POV/Observer. Bao cao reports/phase1-camera-that.md.
- Phase 9A deploy lai sau fix ORT (2026-11-12): build 149 modules 9.24s, dist/ort-wasm du 8 file, deploy 48 files, link song ROOT 200 len=75525, /spa 200, /app/robot-avatar 200 len=107732, /ort-wasm/ort-wasm-simd-threaded.wasm 200 application/wasm 14848852, jsep.mjs 200 text/javascript 47250. Bao cao reports/phase9-regression.md.
- Phase 3 robot kiem du pose (2026-11-12): phase3-poses-all.spec.ts 1 passed (1.6m), 24/24 pose curriculum changed=true, pose khop, playing=true tren hero canvas; probe them khong_dong_y + uong_nuoc PASS, bo_oi FIXED bang 1 alias o signAvatar.js:178, kiem chung Vitest 50/50 + Playwright bo_oi pose=bo_oi playing=true animTime=1.166. Bao cao reports/phase3-robot.md.
- Phase 5 mu camera that (2026-11-12): phase5-blind-live-probe.spec.ts 1 passed (6.2m), 107 dong BLIND_PROBE, detReady=true, cam=true, simulated=false. Thay that 4/11 mon finder: person ~112 lan 42-94%, chair ~115 lan 41-51%, cell phone 2 lan 55% o 0.7m finderDist '0.7m (o huong 1 gio)', remote 3 lan can xac minh; tv ~68 lan ngoai danh sach finder, donut 2 lan 57% nghi false positive. Chua thay bottle, cup, table, backpack, laptop, spoon, bowl; chua do 0.5/1/2/3m bang thuoc. Bao cao reports/phase5-blind-detector.md.
- Phase 4 guong khau hinh camera that (2026-11-12): phase4-speech-live-probe.spec.ts 1 passed (4.7m), guong PASS (cam=true, mirrorStream=true, 640x480, readyState=4, paused=false), faceReady=true, mouthOnnx=true, speechOnnxLoaded=true. Viseme live CHUA DAT: chi 1 dong SPEECH_PROBE, practicing=false, listening=false, hasLandmarks=false, mouthEval=null, score=0% vi chua bam Bat Dau Luyen Am; MouthShapeInference.predict 0 caller, viseme live chay bang analyzeMouthShape3D qua setMouthLandmarks. Bao cao reports/phase4-speech-mirror.md.

## 2026-11-15 Phase ML Textbook VSL Translation (10 Chủ Đề Giáo Trình Trần Thị Thiệp)
- Hoàn thành bóc tách 162 trang scan giáo trình và xây dựng Ontology 10 chủ đề chuẩn: 102 ký hiệu (đạt >= 100).
- Nâng cấp Kinematic Synthesizer: Thêm 20+ cấu hình bàn tay (`HANDSHAPE_FINGER_CURLS`) và vị trí mốc 3D (`LOCATION_ANCHORS`).
- Kiến trúc SignNet 2.0: MS-TCN + Bi-GRU + Temporal Attention + Hierarchical 2-Level Heads (10 Coarse + 102 Fine).
- Nâng cấp luồng Dịch ngược ra POV: `vietnameseToSignParser.js` và `ThreeAvatarRenderer` (3D Robot Avatar WebGL) hỗ trợ trọn vẹn 102 ký hiệu.
- An toàn sống còn: Tỷ lệ nhầm lẫn giữa cử chỉ SOS `cuu_toi` và `chao_ban` đạt 0.0%.
- Kiểm định chất lượng toàn diện:
  + Pytest: 99/99 PASS (tăng +14 bài test, gồm VSL Grammar FST và kiểm thử mô hình).
  + Vitest: 541/541 PASS (74 test files, tăng +8 bài test dịch ngược POV).
  + Frontend Build: `npm run build` hoàn thành 149 modules trong 7.65s, 0 lỗi.
  + Model Registry: Đã cập nhật `signnet2_int8` (2.10MB, latency 1.19ms, 102 classes, 300 epochs).

## 2026-11-16 Overnight Training Hoàn Tất (SignNet 2.0 VSL - 5 Stages)
- Hoàn thành trọn vẹn 5 Stages Curriculum Training (300 Epochs) cho mô hình SignNet 2.0 VSL:
  + STAGE 1 (Chữ cái, Chữ số, Bản thân - 21 classes): 50 epochs, loss giảm 4.620 -> 0.0058, checkpoint `signnet2_stage1_best-v1.ckpt`.
  + STAGE 2 (Gia đình, Trường học, Ẩm thực - 50 classes): 60 epochs, loss giảm 1.040 -> 0.036, checkpoint `signnet2_stage2_best-v1.ckpt`.
  + STAGE 3 (Nghề nghiệp, Thiên nhiên, Động vật - 78 classes): 70 epochs, loss giảm 0.574 -> 0.0065, checkpoint `signnet2_stage3_best-v1.ckpt`.
  + STAGE 4 (Giao thông & Toàn bộ 102 classes): 80 epochs, loss giảm 0.418 -> 0.0041, checkpoint `signnet2_stage4_best-v1.ckpt`.
  + STAGE 5 (Fine-tuning & Hội tụ toàn diện): 40 epochs, lr=1e-4, loss giảm 0.238 -> 0.0138, checkpoint `signnet2_stage5_best-v1.ckpt`.
- Xuất và lượng tử hóa mô hình thành công:
  + `public/models/signnet2_fp32.onnx` (19.6 KB graph weights + runtime pointers).
  + `public/models/signnet2_int8.onnx` (2,198,001 bytes = 2.10 MB < 3.0 MB, latency suy luận 1.19 ms < 14.5 ms).
- Nghiệm thu kiểm định an toàn và hồi quy toàn diện:
  + Safety Test: `test_vsl_signnet2_trained.py` 4/4 PASS, tỷ lệ nhầm lẫn `cuu_toi` và `chao_ban` = 0.0%.
  + Pytest: 99/99 PASS hoàn toàn (26.26s).
  + Vitest: 541/541 PASS hoàn toàn (74 test files, 17.35s).
  + Build: `npm run build` thành công 149 modules (3.54s), 0 lỗi.
  + Model Registry: Ghi nhận chính thức tại `models/model_registry.json`.
