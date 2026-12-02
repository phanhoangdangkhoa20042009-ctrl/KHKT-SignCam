# Phase 3 - Camera bi tu choi + offline (2026-11-11)

## Test
- tests/e2e/phase3-camera-denied-offline.spec.ts, 2 passed (15.3s).
- Camera bi tu choi NotAllowedError (6.3s): P3_CAM_DENIED app=true, mode=learn, hasStream=false, tutorThreeRendering=true. Toast: 'Khong truy cap duoc camera. Vui long cap quyen camera trong cai dat trinh duyet roi tai lai trang, hoac kiem tra lai thiet bi camera.' App khong crash, workspace van hien.
- Offline (7.8s): P3_OFFLINE app=true, online=false, mode=learn, tutorThreeRendering=true, handReady=true, FPSMETER=37 FPS. App van chay bang model local, avatar van rendering.

## Goc da chot
- src/main.js:304-306 catch loi khoi dong camera o init() roi van tiep tuc HandEngine va Router. Toast o :309-311 chi khi mode khoi dau co cameraFacing khac 'none'.
- src/main.js:482-490 _ensureCameraForMode catch rieng, chi console.warn '[Camera] ensure failed', khong toast, khong throw.
- src/camera/cameraManager.js:122-132 start() goi getUserMedia, catch chi dat _isStreaming=false roi throw, khong hien thong bao, khong phan biet loai loi.

## Chua lam / gioi han
- Chua phan biet NotAllowedError (bi tu choi quyen) voi NotFoundError (khong co thiet bi). PlatformBridge.requestPermissions() o src/hardware/platform.js:28-38 chi tra true/false.
- Chua test mic bi tu choi, chua test ngat/noi lai WS ESP32, BLE NUS chi ghi nhan trinh duyet ho tro, can may that. Chua deploy Firebase.

## Buoc tiep
- Chay Vitest + build hoi quy.
- Test mic bi tu choi o Speech Tutor, dua tren dsp.js va SpeechPracticeEngine.
