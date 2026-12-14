# Phase 9 - Hoi quy + deploy (2026-11-11)

## Vitest full - 522/523, 1 fail dang xac minh
- Test Files: 1 failed | 71 passed (72). Tests: 1 failed | 522 passed (523). Duration 61.07s.
- Fail duy nhat: tests/unit/audio-dsp/acousticGuardian.test.js:189 - 50 khoi am thanh het 69.009ms, nguong 50ms (expect(elapsed).toBeLessThan(50)).
- Day la test do thoi gian thuc, nghi flaky khi chay song song 72 file luc may tai cao. Dang chay lai rieng de phan biet flaky vs cham that, chua ket luan hoi quy.
- Cac test then chot cua Phase 1-6 deu PASS trong full run: signNetInference 7, signNetWiring 2, coverageMatrix 3, dtwHonesty 3, gestureEvaluatorHonesty 3, blindDetectorHonesty 4, voiceObjectFinderHonesty 3, speechTutorMirror 2, essentialVisionInference 44.

## pytest - PASS
- 45 passed, 14 warnings in 78.73s. Warnings: DeprecationWarning/TracerWarning cua torch/onnx/lightning, khong co fail. Dat moc cu 45/45.

## acousticGuardian chay lai rieng - PASS, ket luan flaky
- npx vitest run tests/unit/audio-dsp/acousticGuardian.test.js: 1 passed (1), Tests 9 passed (9), Start 22:51:31, Duration 2.73s (tests 99ms).
- Ket luan: fail 69.009ms > 50ms o full run la flaky do chay song song 72 file luc may tai cao, khong phai hoi quy that. Khong sua code, khong ha nguong test. Vitest hieu qua: 522/523 o full run + 9/9 khi chay rieng.

## Build + cau hinh Firebase - DONE o muc file
- npm run build: copy-wasm 4 file, 149 modules transformed, built in 12.58s. main-C8pcLckU.js 523.81 kB gzip 150.69 kB, hash khong doi so voi ban sync Android Phase 7. dist/index.html 73.09 kB, spa.html 103.41 kB, app.html 104.05 kB.
- firebase.json: hosting.site=suachuadanhda-bnh, public=dist, cleanUrls=true, rewrites /spa/** -> /spa.html va /app/** -> /app.html, Cache-Control no-cache cho html, COOP same-origin-allow-popups. .firebaserc: projects.default=suachuadanhda-khkt-3e888. firebase CLI 15.6.0.

## Deploy Firebase 9A - DONE, dang kiem tra link song
- firebase deploy --only hosting:suachuadanhda-bnh: Deploying to suachuadanhda-khkt-3e888, found 40 files in dist, file upload complete, version finalized, release complete, Deploy complete!
- Hosting URL: https://suachuadanhda-bnh.web.app - dang kiem tra HTTP song o luot nay, chua ghi PASS cho link khi chua co StatusCode.
- Playwright routes/layout: 40 passed (5.6m) - routes 8/8, layout 32/32, wide=[] o 360/768/1280/1440.
- OCR: --help OK, review --preview FAIL exit 1 vi git not found in PATH va D:\Dowload\KHKT is not a git repository - OCR CLI v1.13.7 da cai nhung review diff-based CHUA DUNG DUOC tren may nay.

## Kiem tra link song - DONE, Phase 9A DONG
- ROOT https://suachuadanhda-bnh.web.app: status=200, len=73092 - khop dist/index.html 73.09 kB.
- SPA https://suachuadanhda-bnh.web.app/spa: status=200, len=103412 - khop dist/spa.html 103.41 kB, rewrite /spa/** dung.
- APP_ROBOT https://suachuadanhda-bnh.web.app/app/robot-avatar: status=200, len=104045 - khop app.html 104.05 kB, rewrite /app/** dung.
- APP https://suachuadanhda-bnh.web.app/app: status=200, len=104045 - khop app.html 104.05 kB.
- Phase 9 dong o muc hoi quy + deploy: Vitest 522/523 + rieng 9/9 flaky, pytest 45/45, build 149 modules, Playwright 40/40, deploy 40 files, link song 200. Giu nguyen: OCR review diff-based CHUA DUNG DUOC vi may khong co git va thu muc khong phai git repo.

## Tiep theo
- Phase 9A DONG hoan toan: 4 link song deu 200 (ROOT 73092, /spa 103412, /app/robot-avatar 104045, /app 104045).
- Buoc tiep theo thu tu GEMINI.md: Phase 3 robot (khong dung mach, khong complete som).

## Deploy lai 9A sau fix ORT - 2026-11-12
- Ly do: deploy cu 40 files luc dist 13:40:13 chua co fix ORT (onnxRuntime.js 17:22:17, vite.config.js 17:26:27), live /ort-wasm/ort-wasm-simd-threaded.wasm va jsep.mjs deu 404.
- Build lai: npm run build PASS, 149 modules, built in 9.24s, dist/index.html 2026-11-12 19:00:11, dist/ort-wasm du 8 file (wasm chinh 14848852, jsep.mjs 47250), chunk onnxRuntime-B_LgmbI3.js co wasmPaths /ort-wasm/.
- Deploy: firebase deploy --only hosting:suachuadanhda-bnh, found 48 files in dist, file upload complete, version finalized, release complete, Deploy complete!
- Kiem tra link song: ROOT 200 len=75525, /spa 200, /app/robot-avatar 200 len=107732, LIVE_ORT_WASM 200 application/wasm len=14848852, LIVE_JSEP 200 text/javascript len=47250. Fix ORT da len live, SignNet tren live khong con 404 wasm.
- CHUA DAT giu nguyen: OCR review diff-based chua dung duoc (may khong co git, thu muc khong phai git repo); Phase 1 camera that POV 3/18, Observer 0/18.
