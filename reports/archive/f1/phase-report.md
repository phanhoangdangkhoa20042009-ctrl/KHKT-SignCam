# Phase 1 — Bao cao (P0, su that ve AI)

Ngay: 2026-11-11. Duong kiem chung: Automated + Headed visual. Assisted chua lam.

## Ket qua
- Build: 149 modules PASS (9.61s).
- Vitest: 65 files, 503/503 PASS (24.88s). Tang 1 test so baseline 502.
- Pytest: 45/45 PASS (27.31s, 14 warnings).
- Playwright fpsMeter: 1 passed.

## B5 — SignNetInference Fallback/Mock: DONE
- File: src/domains/sign-recognition/signNetInference.js:157.
- Truoc: session=null van tra mock logits[0]=2.0 -> dia_chi_bac, confidence 0.0437.
- Sau: predict() throw Error ONNX chua san sang, khong dich bang Mock.
- Test: tests/unit/sign-recognition/signNetInference.test.js 7/7 PASS.
- Ghi chu: SignNet co 0 caller trong luong dich chinh (DTW/MediaPipe). Trang thai REAL tren UI chua lam — chuyen sang Phase 2.

## Task 1.4 — fpsMeter: DONE
- File: src/main.js (79, 1447-1479, 1755, 1762-1767).
- Truoc: FPS_RAF 43, FPSMETER 0 FPS, 1 failed.
- Sau: FPS_RAF 44, FPSMETER 52 FPS, 1 passed (11.3s).
- Goc: SPEECH_TUTOR cameraFacing='none', _needsMainLoop() false, meter chi cap nhat trong _loop.
- Sua: tach _updateFpsMeter(), vong rAF rieng chi chay khi main loop khong chay, tranh double-tick.

## B1 — Bang phu tu vung: DONE (bang so, chua phai do that tren camera)
- File: reports/f1/coverage-matrix.csv, script scripts/generate-coverage-matrix.mjs.
- Tong 263 token unique. CO_THE_TRA 93 (35.4%), CHUA_DICH_DUOC 170 (64.6%).
- Tinh 8/8, danh_van 40/40, dong_dtw 45/93. 170 chua dich duoc deu la dong_dtw, chu yeu 161 nhan VSL ONNX_CHUA_NOI.
- Curriculum ho 7 token: ban_be, cho_mot_chut, dau_bung, di_dau, giup_toi, hen_gap_lai, me_oi.
- Vocab ho 2 token: cach_ly, moi_nguoi.
- DecisionGate thuc te: minConfidence 0.65 o ca POV va Observer, debounceMs 700. Plan cu ghi Observer 0.70 la sai so voi code.
- Ket luan: CHUA dich duoc het. Khong lam tron thanh dich tot.

## C1 — Detector mapping: DONE (bang anh xa, chua do that)
- File: reports/f1/detector-mapping.csv (641 bytes), script scripts/generate-detector-mapping.mjs.
- Simulated 20 mon. CO_CLASS 11, KHONG_CO_CLASS 9.
- 9 mon KHONG_CO_CLASS: cane, door, glasses, keys, medicine, plate, stairs, wallet, watch.
- OBJECT_LABELS_VN thuc te 46 muc (dong 10-57), khong phai 48. Script dem 40 vi regex bo 6 key co dau nhay.
- InfraredObjectDetector: scoreThreshold 0.40, load local /models/efficientdet_lite0.tflite, delegate GPU, loi thi isReady=false, KHONG fallback CDN, detectObjects tra [] khi chua san sang.
- MobilityAssistant: radarObstacles=[], nearestDistance=null, safetyStatus='UNKNOWN' khi khoi tao va khi mo phong. readEnvironmentSummary() chan khi isSimulated hoac UNKNOWN, khong roi ve An toan.
- HOME_LABELS chua keys, wallet, glasses, medicine_bottle, stairs, door, pole — deu khong phai class COCO, filterAnnouncements se khong bao gio nhan duoc tu detector that.

## CHUA DAT (cong khai, chuyen Phase 2/3)
- Do that tren camera: B2/B3 5 lan/token/goc nhin, C1 5 lan/mon x 0.5/1/2/3m, D tai nghe Bluetooth that.
- Trang thai model REAL/MOCK tren UI.
- Video that cho 24 bai ky hieu + 46 bai phat am (chi dung link oEmbed 200).
- Robot avatar tam den, 81 nut, audit mat 8 mode, deploy Firebase.

## Backlog phat hien
- Log Vitest: [SignAvatarRenderer] fallback 2D Canvas do canvas.removeEventListener is not a function o src/avatar/threeAvatarRenderer.js:73 — de cho E1.
- gH-s59h_1c8 con sot o android/app/src/main/assets/public/app.html:579,589, can purge khi build lai Android.
- setSinkId: 0 hit — chon output device la tinh nang CHUA CO.
