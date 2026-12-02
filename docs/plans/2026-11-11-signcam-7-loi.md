# SignCam 7 Loi Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Sua 7 loi P0 da tai hien bang so do, khong bao dat khi chua co bang chung.

**Architecture:** Giu pipeline hien tai (DTW + static + SignNet ONNX), sua tung lop: evaluator trung thuc, noi SignNet vao main loop, sua config camera, nang nguong detector, do pixel robot rieng, tach fpsMeter khoi main loop.

**Tech Stack:** JS/Vite, Vitest 2.1.9, Playwright, ONNX Runtime Web, MediaPipe Tasks Vision, Three.js, Capacitor, PlatformIO ESP32-S3.

---

## Scope Lock (GEMINI.md)
- Viec yeu cau: 7 loi + Android/firmware. Ngoai pham vi: ghi backlog, TUYET DOI khong tu xu ly.
- File trong pham vi: src/domains/speech-tutor/gestureEvaluator.js, src/main.js, src/config/modes.js, src/recognition/*, src/data/*, src/domains/blind-assist/*, src/domains/sign-recognition/*, src/avatar/*, src/ui/render/signAvatar.js, src/ui/controllers/*, capacitor.config.json, firmware/*, android/*.
- Lenh duoc phep: npx vitest run, npx playwright test, npm run build, firebase deploy --only hosting (chi Phase 9), npx cap sync (chi Phase 7).
- GATE A: view_file + grep truoc khi sua. GATE B: test plan truoc khi code. GATE C: chay test, paste output that. GATE D: test pass, khong stub, dung scope moi duoc bao xong.
- Dieu kien dung: hard blocker phan cung that / can duyet deploy / regression khong sua duoc sau 3 cach khac nhau.

## Protocol 0 - Thi hanh mot mach
1. Chay Phase 0 -> 2 -> 1 -> 3 -> 4 -> 5 -> 6 -> 7 -> 8 -> 9 lien tuc, xong phase khong dung.
2. Moi phase ket thuc bang bao cao tu review: da sua gi | so do truoc/sau | test pass/fail | danh sach CHUA DAT | screenshot + console log. Bao cao xong tu chuyen phase tiep.
3. Cam complete som: chi complete khi Phase 9 dat: Vitest + Playwright + build khong giam, deploy co link that, user duyet.
4. Audit bang mat bat buoc truoc moi bao cao: khung den la, embed chet, chu tran, nut khong nhan, badge sai trang thai, model load thua, model that hay Fallback/Mock.

## Phase 0 DONE
- Bang chung: reports/phase0-repro-7-loi.md. B1 SPEECH_TUTOR cameraFacing none + useFace false. B5 default 85. B3 SignNet mo coi, 0 call-site predict(). B6 isSimulated true mac dinh, threshold 0.40. B2 robot headless chua tai hien, do lai Phase 3. B7 khong co APK, firmware.bin cu chua chung minh flash that.

## Phase 2 DONE
- RED: honesty 2 failed | 1 passed, nam dam CHIN_FORWARD duoc 85, giu 30 frame ban onSuccess.
- GREEN: honesty 3/3 PASS, Vitest full 506/506 (1 flaky integrationConflictStress chay rieng 6/6 PASS). Bang chung: reports/phase2-gesture-scoring.md.

## Phase 1 - Dich cu chi

### Task 1: Coverage matrix tu vung (B1)
**Files:** Create tests/unit/sign-recognition/coverageMatrix.test.js, scripts/coverage-matrix.mjs. Read src/data/defaultDataset.js:271, src/recognition/staticSigns.js:16, src/domains/sign-recognition/signNetInference.js:8.
**Step 1:** Viet test FAIL: VSL_161_LABELS.length=161, baseline >=120 mau, doi chieu 3 chieu (co trong data train / co template DTW / recognizer tra ra that).
**Step 2:** Run `npx vitest run tests/unit/sign-recognition/coverageMatrix.test.js` - Expected: FAIL, chua co matrix.
**Step 3:** Script dem label, ghi reports/phase1-coverage-matrix.md, tach tinh / dong DTW / fingerspelling A-Z.
**Step 4:** Run lai test - Expected: PASS, matrix du 3 cot cho moi token.
**Step 5:** Commit `feat: coverage matrix VSL 161 vs baseline vs static`.

### Task 2: Noi SignNet vao main loop (B3/B5)
**Files:** Modify src/main.js:146, :187-189, :1740-1750; src/domains/sign-recognition/signNetInference.js:91-183. Test tests/unit/sign-recognition/signNetWiring.test.js.
**Step 1:** Viet test FAIL: predict 35x162 tra label, chua ready thi throw, khong Mock.
**Step 2:** Run test - Expected: FAIL, 0 call-site predict() trong main loop.
**Step 3:** Khi segmenter hoan thanh chuoi 35 frame, neu signNet.isReady() thi await predict(seq), hien trang thai REAL tren UI. Chua ready thi hien 'SignNet: dang tai', cam dich bang Mock. Giu DTW/static lam du phong, ghi ro nguon ket qua.
**Step 4:** Run test - Expected: PASS voi mock ort session tra logits.
**Step 5:** Commit `feat: wire SignNet into main loop, show REAL status`.

### Task 3: DTW + static trung thuc, test 2 goc (B2/B3/B4)
**Files:** Modify src/recognition/pipelines/povPipeline.js, observerPipeline.js, decisionGate.js. Test tests/unit/sign-recognition/dtwHonesty.test.js, tests/e2e/phase1-translate.spec.ts.
**Step 1:** Viet test FAIL: mau baseline replay qua classifier.predict() tra dung label, distance < 2.3. Tay sai tra null hoac distance > 2.3. Static chi khi stationary va confidence >= 0.85.
**Step 2:** Run test - Expected: FAIL neu baseline mong hoac gate 0.65/700ms nuot chuoi nhanh.
**Step 3:** Chinh maxAllowedDistance, DecisionGate, GestureSpamGuard (minConfirmFrames 3, cooldown 3500ms) theo so do confusion. Test rieng POV (mirror, 0.65) va Observer (pose + hands, 0.70, goc 30-45 do), moi token >=5 lan.
**Step 4:** Run test - Expected: PASS. Cong B6: moi token >=4/5 dung o ca 2 goc, duoi nguong vao danh sach CHUA DAT cong khai.
**Step 5:** Commit `fix: DTW gate honest, test POV and Observer separately`.

## Phase 3 - Robot + huong dan dat tay
- Do pixel rieng tutorAvatarCanvas 340x250 qua 3 thoi diem, khong dung screenshot toan trang. Kiem tra _resolvePoseKey runtime cho 24 signKey, Three load fail fallback 2D, dispose main.js:473-476.
- Them huong dan dat tay: vi tri tay trong khung, goc, khoang cach, mui ten chuyen dong, phan hoi tung buoc.
- Cong: robot chuyen pose khong dung hinh, FPS khi avatar chay co so do.

## Phase 4 - Guong khau hinh
- Sua src/config/modes.js SPEECH_TUTOR: cameraFacing user, useFace true, useHands true. Dam bao _ensureCameraForMode khoi dong camera, FaceEngine.detect chay, speechMirrorVideo.srcObject gan lai.
- Cong: guong hien video that, viseme khop am, mic cham diem phan biet dung/sai.

## Phase 5 - Vat the nguoi mu
- EfficientDet Lite0 that, threshold 0.40 -> thu 0.55 + temporal smoothing, maxResults 8. Do that moi mon 5 lan x 0.5/1/2/3m, ghi score + sai lech khoang cach. Chi set isSimulated false khi co detection that.
- Cong: do chinh xac theo khoang cach co bang, khong con bao AN TOAN khi MO PHONG.

## Phase 6 - Toc do
- Tach fpsMeter khoi main loop, profile Learn mode, sua getImageData ROI moi frame, InfraredVisionProcessor tung pixel, Pose/Face thua, ghi DOM moi frame.
- Cong: bang FPS/p50/p95 truoc/sau cho Learn va Speech Tutor.

## Phase 7 - Android
- npx cap sync, quyen camera/mic/bluetooth, build APK, test may that. Chi lam sau khi web duoc duyet o Phase 9 neu user xac nhan.
- Cong: co APK cai duoc, quyen chay that, khong chi co scaffold.

## Phase 8 - Firmware ESP32
- PlatformIO build firmware/.pio/build/esp32s3_cam/firmware.bin, flash that, test WS port 81, BLE NUS, I2S, IR 850nm, powerbank.
- Cong: log stream that tu mu, khong chi co file .ino 4532 bytes.

## Phase 9 - Hoi quy, deploy, bao cao cuoi
- Vitest + Playwright + pytest + npm run build khong giam test cu. Deploy Firebase suachuadanhda-bnh, kiem chung live 200 + rewrite /app/**.
- Bao cao cuoi: da sua gi, so do truoc/sau, test pass/fail, danh sach CHUA DAT cong khai.
