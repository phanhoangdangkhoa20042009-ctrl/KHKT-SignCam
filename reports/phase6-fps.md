# Phase 6 - Toc do / FPS (2026-11-11)

## fpsMeter Luyen Phat Am - DONE
- tests/e2e/fps-meter-speech-tutor.spec.ts 1 passed (23.6s): FPS_RAF frames=102 fps=20 trong 5s, FPSMETER=24 FPS. Khong con dung 0 FPS.
- Co che: main.js:1491-1497 _updateFpsMeter(), :1483-1484 _resumeMainLoop() khoi dong _startFpsMeterLoop() khi main loop khong chay, :1804-1812 cuoi _loop goi _updateFpsMeter() ngoai if (isCamActive).
- app.html:162 / spa.html:162 van ghi san '0 FPS' tinh, bi ghi de bang so that khi chay.
- Gioi han: tickFps chi do toc do vong RAF, khong phai FPS nhan dien/camera.

## enhanceRoi - CODE CHET, khong sua
- Select-String src: chi 1 hit la dinh nghia frameSource.js:45, 0 caller. Khong phai bottleneck.

## InfraredVisionProcessor - khong phai bottleneck cua Learn
- processFrame 320x240, getImageData dong 34, 2 vong lap tung pixel :44/:61, putImageData :89, willReadFrequently=true.
- Chi chay o Blind NIGHT_VISION, co throttle theo environmentProfiles.

## Learn - DA DO LAI (2026-11-11)
- 3 tests passed (56.0s): fps-meter-learn + spike-fps-headed Learn/Speech.
- Learn fps-meter: FPS_RAF frames=75 fps=15, FPSMETER=14 FPS.
- Learn headed: frames=86 fps=17, p50=50.1ms, p95=66.8ms, avgMs=59.02, FPSMETER=16 FPS.
- Speech headed: frames=106 fps=21, p50=50ms, p95=66.8ms, avgMs=47.62, FPSMETER=21 FPS.
- Moc cu f3: Learn RAF 24-32, p50 33.3-49.9ms, p95 ~50ms, meter 25-34; Speech headed RAF 37-47.
- Ket luan: lan do nay THAP HON o ca 2 mode - khong chung minh duoc lag da giam, cung chua chung minh hoi quy rieng do Phase 1-5 vi ca 2 mode cung tut (tai may/headed). fpsMeter DUNG: lech RAF chi 1 FPS (14/15, 16/17, 21/21).

## Do lai 2026-11-12 - sau Phase 1/3/5/9A
- 5 tests passed (1.4m): fps-meter-learn + fps-meter-speech-tutor + fps-meter-avatar + spike-fps-headed Learn/Speech.
- Learn fps-meter: frames=85 fps=17, FPSMETER=17 FPS (truoc: 15 FPS, meter 14).
- Learn headed: frames=77 fps=15, p50=66.6ms, p95=66.8ms, avgMs=64.91, FPSMETER=16 FPS (truoc: 17 FPS, p50=50.1ms, p95=66.8ms, avgMs=59.02, meter 16).
- Speech fps-meter: frames=84 fps=17, FPSMETER=18 FPS (truoc: 20 FPS, meter 24).
- Speech headed: frames=81 fps=16, p50=66.6ms, p95=116.6ms, avgMs=62.29, FPSMETER=16 FPS (truoc: 21 FPS, p50=50ms, p95=66.8ms, avgMs=47.62, meter 21).
- Avatar: frames=69 fps=14, animMoved=true, animFirst=0.073, animLast=5.039, isPlaying=true, isRendering=true (truoc: 31 FPS).
- Ket luan: KHONG cai thien, thap hon o ca 3 mode so voi lan do 2026-11-11. Speech p95 tang 66.8 -> 116.6ms, Avatar tut 31 -> 14 FPS. fpsMeter van dung: lech RAF 0-1 FPS (17/17, 17/18, 15/16, 16/16).

## Do lai 2026-11-13 - sau profile _loop
- Profile _loop src/main.js:1516-1822: frameSource.prepare() 256x192 moi frame, handEngine.detect() (GPU, fallback CPU) o che do sign, smoother, LEARN: gestureEvaluator.evaluate() + ve skeleton 340x190 + ghi DOM score/badge/feedback moi frame (main.js:1691-1709), viseme chi khi speechPracticeEngine.isListening va qua budgetController.shouldRun(PROSODY_AU). AdaptiveBudgetController: OPTIMAL <10ms, THROTTLED 10-13.5ms, CRITICAL >13.5ms, target 16.66ms. frameSource.enhanceRoi 0 caller - khong phai bottleneck.
- fps-meter (3 passed): Avatar FPS_AVATAR frames=76 fps=15 animMoved=true animFirst=0.439 animLast=5.082 isPlaying=true isRendering=true; Learn FPS_RAF frames=62 fps=12 FPSMETER=17 FPS; Speech FPS_RAF frames=53 fps=11 FPSMETER=22 FPS.
- spike-fps-headed chay rieng (2 passed, 45.5s): FPS_HEADED_LEARN frames=94 fps=19 p50=50 p95=66.8 avgMs=54.12 FPSMETER=18 FPS; FPS_HEADED_SPEECH frames=85 fps=17 p50=50.1 p95=99.9 avgMs=59.32 FPSMETER=18 FPS.
- Lan chay chung 4 spec truoc do spike fail ha tang: workspaceTutor hidden timeout 55000ms + ERR_CONNECTION_REFUSED localhost:5173 - dev server chet giua chung, khong phai so FPS. Chay rieng moi PASS.
- So voi 2026-11-12: Learn headed 15 -> 19 FPS, p50 66.6 -> 50ms, avg 64.91 -> 54.12ms; Speech headed 16 -> 17 FPS, p95 116.6 -> 99.9ms; Avatar 14 -> 15 FPS. Co cai thien nhe nhung van xa muc 60 FPS.
- Phase 1 POV dot 2026-11-13: phase1-measure-pov 1 failed (7.1m) do browserContext.close ENOENT trace, DETECT trong log chi la dong nap WASM cam=false, 0 lan dich that moi - giu nguyen 3/18 token, khong tinh fail token.

## Chua dat (cap nhat 2026-11-13)
- Lag Learn CHUA DAT: headed 19 FPS, p50 50ms, p95 66.8ms. Speech CHUA DAT: 17 FPS, p95 99.9ms. Avatar CHUA DAT: 15 FPS.
- Chua sua bottleneck nao - moi o muc profile + do lai, chua co so sau sua de chung minh. Ung vien nang nhat trong LEARN la evaluate + ve skeleton + ghi DOM moi frame, nhung chua tach do rieng tung khoi nen chua ket luan nguyen nhan chinh.
- Buoc tiep theo mach: Phase 4 guong khau hinh + viseme live (chua chung minh tren camera that). Khong complete som.
