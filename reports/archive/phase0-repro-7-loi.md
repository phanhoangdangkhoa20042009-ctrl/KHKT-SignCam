# Phase 0 - Tai hien 7 loi (2026-11-11) - Act mode vong 2

## B1 Guong khau hinh khong hoat dong - GOC THIET KE
- src/config/modes.js:155-174 SPEECH_TUTOR cameraFacing='none', useFace=false, useHands=false.
- src/main.js:463-468 dispose clear speechMirrorVideo.srcObject=null; :483-484 _ensureCameraForMode return neu 'none'; :583-588 chi gan lai mirror khi stream da co san.
- src/main.js:1712-1719 FaceEngine.detect chi chay khi LEARN hoac isSpeechPracticing && isListening.
- Ket luan: stream khong bao gio duoc tao cho SPEECH_TUTOR, guong den la he qua config.

## B5 Cham diem luon XUAT SAC - P0 KEP
- src/domains/speech-tutor/gestureEvaluator.js:150-154 default score=85; :160 nguong minScore||80; :12 requiredPassFrames=18; :168-170 onSuccess.
- 10/24 bai signCurriculum.js roi default: CHIN_FORWARD x5, FINGER_FLAP x4, LIFT_HELP x1.
- app.html/spa.html overlay hard-code 'XUAT SAC! DAT 100%'.
- src/main.js:1688-1694 quiz tu gan detectedQuizToken = activeLesson.id khi score>=70.

## B3 Dich cu chi khong dich - SignNet mo coi
- src/main.js:26-27 import pipeline tu src/recognition/pipelines/ (ban domains/ la ban trung, khong dung).
- Pipeline = detectStaticSign >=0.85 + DTW k=3 maxAllowedDistance=2.3 tren datasetStore.getSamples() + DecisionGate 0.65/700ms.
- SignNetInference new o main.js:146, 0 call-site predict() trong main loop. File signnet_int8.onnx 314686 bytes co that nhung khong tham gia dich.

## B6 Vat the nguoi mu ~50%
- mobilityAssistant.js:55 isSimulated=true mac dinh; :165-172 startRadar moi init detector; :227-228 detect chi khi isReady; :240 isSimulated=false khi co detection; :291/:296 roi lai mo phong.
- InfraredObjectDetector: EfficientDet Lite0 that 13836895 bytes, scoreThreshold=0.40, maxResults=8, chua co bang do khoang cach that.

## B7 Android / Firmware - CHUA XONG
- Android: capacitor.config.json chi {appId: vn.signcam.app, appName: SignCam AI, webDir: dist}; KHONG co .apk trong android/app/build; chua sync ban moi, chua test may that.
- Firmware: firmware/.pio/build/esp32s3_cam/firmware.bin da tung build; esp32_cam_stream.ino chi 4532 bytes; chua chung minh flash + chay tren mu that (WS 81, BLE NUS, I2S, IR 850nm).

## B2/B4 Robot + huong dan dat tay - PHASE 0 DONG, DO LAI O PHASE 3
- TutorModeController.js:200-204 loadTutorLesson CO goi tutorAvatarRenderer.playSign(lesson.signKey), khong phai loi quen goi.
- signAvatar.js:25-34 SignAvatarRenderer nap Three lui qua requestIdleCallback timeout 2000ms; :44-67 neu Three fail thi _threeFailed=true, roi ve ve 2D.
- threeAvatarRenderer.js playSign :462, startRenderLoop :469/:485, resume :494, stop :499 - vong render co ton tai.
- Do that: tests/e2e/phase0-robot-diagnose.spec.ts 1 passed (31.2s). 11 canvas co mat, tutorAvatarCanvas 340x250. ROBOT_SHOT changed12=true changed23=true (336779/314809/313370) - toan trang co chuyen dong o headless NHUNG chua co lap duoc canvas tutor, nen KHONG ket luan robot khoe tren may that. Loi user bao chua tai hien o headless; Phase 3 do pixel rieng tutorAvatarCanvas + WebGL fail.
- Doi chieu file: 24/24 signKey cua signCurriculum.js deu tim thay trong src/data/signLibrary.js - gia thuyet thieu pose bi loai o muc file, con kiem tra _resolvePoseKey runtime o Phase 3.
- File cham diem LIVE da chot: src/speechTutor/gestureEvaluator.js chi 2 dong facade re-export tu '@/domains/speech-tutor/gestureEvaluator.js'. Ban domains (default score=85) CHINH LA ban dang chay, khong co 2 ban canh tranh.

## KET LUAN PHASE 0 - DONG CONG
- 7/7 loi da co goc bang code/log/so do. B2 ghi ro chua tai hien o headless, khong bao dat.
- Chuyen Phase 2: viet test FAIL cho gestureEvaluator truoc khi sua (tests/unit/gestureEvaluatorHonesty.test.js).

## Thu tu sua da duyet
Phase 2 cham diem -> Phase 1 dich cu chi -> Phase 3 robot/huong dan tay -> Phase 4 guong khau hinh -> Phase 5 vat the -> Phase 6 toc do -> Phase 7 Android -> Phase 8 firmware. Moi phase: test FAIL truoc, so do truoc/sau, screenshot + console log, tu review bao cao roi di tiep, khong complete som.
