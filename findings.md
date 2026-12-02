# Findings - SignCam 7 loi

## B1 Guong khau hinh
- src/config/modes.js:155-174 SPEECH_TUTOR cameraFacing='none', useFace=false, useHands=false.
- src/main.js:463-468 dispose clear speechMirrorVideo.srcObject=null; :483-484 _ensureCameraForMode return neu 'none'; :583-588 chi gan lai khi stream da co san.
- src/main.js:1712-1719 FaceEngine.detect chi chay khi LEARN hoac isSpeechPracticing && isListening.

## B5 Cham diem
- src/domains/speech-tutor/gestureEvaluator.js:150-154 default score=85; :160 nguong minScore||80; :12 requiredPassFrames=18.
- 10/24 bai roi default: CHIN_FORWARD x5, FINGER_FLAP x4, LIFT_HELP x1.
- app.html/spa.html:610 overlay hard-code 'XUAT SAC! DAT 100%'.
- src/main.js:1688-1694 quiz tu gan detectedQuizToken = activeLesson.id khi score>=70.
- Da sua Phase 2: default con 35, CHIN_FORWARD/FINGER_FLAP/LIFT_HELP cham bang chuyen dong that, reset dem khi frame truot, overlay hien score that, quiz doi expectedToken.

## B3 Dich cu chi
- SignNetInference: VSL_161_LABELS 161 lop, predict() doi dung 35 frame x 162 chieu, session null thi throw, khong Mock. File signnet_int8.onnx 314686 bytes co that.
- SignNet chi new o src/main.js:146, 0 call-site predict() trong main loop.
- Pipeline live: detectStaticSign >=0.85 + DTW k=3 maxAllowedDistance=2.3 + DecisionGate 0.65/700ms. Static chi 8 rule: chao_ban, tuyet_voi, dong_y, khong_dong_y, yeu_thuong, chien_thang, goi_cho_toi, chu_y.
- DatasetStore: samples = baseline getBaselineDataset() + custom localStorage. Baseline 140+ mau theo defaultDataset.js:271, nhung 2 mode dung cung 93 dinh nghia, chi khac tien to id.
- GestureSpamGuard: minConfirmFrames 3, globalCooldownMs 3500, them cua 1200ms giua 2 cu chi khac nhau khi HOLDING.

## B3 Coverage matrix - PHAT HIEN CHAN DONG
- COVERAGE_SUMMARY: coveredByDtwOrStatic=0/161, uncovered=161/161, dtwLabelsOutsideVsl161=93/93. Baseline 186 mau / 93 label DTW deu nam ngoai VSL_161 cua SignNet; 8 static rule cung khong trung label VSL_161 nao.
- Ket luan: DTW/static chi phu nhom tu doi song cua baseline, SignNet 161 label khong co template do va model lai mo coi (0 call-site predict). Khong duoc noi he thong phu 161 tu.

## B2/B4 Robot
- TutorModeController.js:200-204 loadTutorLesson CO goi playSign(signKey).
- signAvatar.js:25-34 nap Three lui qua requestIdleCallback timeout 2000ms; fail thi ve 2D.
- threeAvatarRenderer.js playSign :462, startRenderLoop :469/:485, resume :494, stop :499.
- 24/24 signKey deu co trong src/data/signLibrary.js. Robot diagnose headless: 11 canvas, tutorAvatarCanvas 340x250, screenshot toan trang changed=true nhung chua co lap canvas tutor.
- Log van co: [SignNetInference] ONNX Runtime chua san sang, Fallback/Mock.

## B6 Vat the
- mobilityAssistant.js:55 isSimulated=true mac dinh; :165-172 startRadar moi init detector; :227-228 detect chi khi isReady; :240 moi set false khi co detection.
- InfraredObjectDetector: EfficientDet Lite0 that 13836895 bytes, scoreThreshold=0.40, maxResults=8.

## B7 Android / Firmware
- capacitor.config.json chi {appId: vn.signcam.app, appName: SignCam AI, webDir: dist}. Khong co .apk trong android/app/build.
- firmware/.pio/build/esp32s3_cam/firmware.bin da tung build. esp32_cam_stream.ino chi 4532 bytes.
