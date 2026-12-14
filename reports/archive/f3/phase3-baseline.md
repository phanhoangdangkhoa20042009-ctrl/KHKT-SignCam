# Phase 3 - Baseline truoc sua lag (2026-11-11)

## fpsMeter
- Speech-Tutor: tests/e2e/fps-meter-speech-tutor.spec.ts 1 passed (20.3s), FPS_RAF 26, FPSMETER 29 FPS. Task 1.4 tach meter khoi main loop da xong o mode nay.
- Hoc Ky Hieu: tests/e2e/spike-fps-headed.spec.ts 2 passed (28.2s). Learn RAF 25 FPS, p50 33.4ms, p95 50.1ms, avg 40.13ms, FPSMETER=0 FPS. Speech RAF 51 FPS, p50 16.7ms, p95 33.3ms, FPSMETER=48 FPS.
- Sau sua fpsMeter (2026-11-11): tests/e2e/fps-meter-learn.spec.ts + fps-meter-speech-tutor.spec.ts 2 passed (23.0s). Learn FPS_RAF 23, FPSMETER 26 FPS (truoc: 0 FPS). Speech FPS_RAF 45, FPSMETER 56 FPS. Sua: dua _updateFpsMeter() ra ngoai if (isCamActive) o src/main.js:1768-1769.
- Sau sua, do lai headed tests/e2e/spike-fps-headed.spec.ts 2 passed (23.0s): Learn RAF 24 FPS, p50 49.9ms, p95 50.1ms, avg 42.16ms, FPSMETER=25 FPS; Speech RAF 47 FPS, p50 16.7ms, p95 33.4ms, avg 21.3ms, FPSMETER=53 FPS.
- Ket luan cu (truoc fix avatar thua): meter da dung (meter ~ RAF), nhung lag that CHUA giam - Learn van ~24 FPS, p50 tang 33.4 -> 49.9ms.
- Sau fix ro RAF avatar POV o Learn (2026-11-11): them && !isTutorMode o src/main.js:657, avatarRenderer khong resume lai khi vao LEARN. tests/e2e/phase3-profile-learn.spec.ts + spike-fps-headed.spec.ts + spike-avatar-motion.spec.ts 5 passed (51.1s). Profile Learn RAF 26 FPS, p50 33.4ms, p95 50.1ms, FPSMETER 28 FPS, avatarThreeIsRendering=false, tutorThreeIsRendering=true. Headed Learn RAF 32 FPS (truoc 24), p50 33.3ms, p95 50.0ms, avg 31.15ms, FPSMETER 34 FPS. Speech headed RAF 37 FPS, p50 33.3ms, p95 33.4ms, avg 26.94ms, FPSMETER 34 FPS (bien dong theo tai may, can do lai). Avatar tutor van chuyen dong that: bytes 72647/73551/72490, changed12=true, changed23=true.
- Goc Learn: _updateFpsMeter o src/main.js:1762 nam trong if (isCamActive...), headless khong camera nen khong bao gio chay; _startFpsMeterLoop bi chan khi _loopRafId da co. app.html:162 ghi san '0 FPS'.
- Gioi han meter: tickFps o src/camera/cameraManager.js:190-199 chi dem so lan goi qua RAF, do toc do vong RAF, khong phai toc do frame camera hay inference. Khong quang cao thanh FPS nhan dien.

## enhanceRoi
- src/vision/frameSource.js:45-50 getImageData toan frame + putImageData toan frame la that, nhung search trong src chi thay dinh nghia, khong co caller. Code chet, khong phai bottleneck, khong sua.

## Infrared
- src/main.js:137 luon new BlindMobilityAssistant; constructor src/domains/blind-assist/mobilityAssistant.js:36-37,48 luon new InfraredVisionProcessor + InfraredObjectDetector va init() tai EfficientDet Lite0 GPU ngay tu khoi dong, du chua vao mode Blind.
- _processLiveVision:205-222 chi chay khi radar active, chi processFrame khi NIGHT, co throttle 100-150ms theo environmentProfiles.
- Huong sua: lazy-init detector o startRadar(), khong init o constructor.
