# E6 - Verify bang mat sau fix toast (2026-11-11)

- Chup lai: tests/e2e/e6-visual-audit.spec.ts, 1 passed (2.9m), 32/32 PNG trong test-results/e6.
- Console: 52 loi, tat ca 'Khong the truy cap camera: NotSupportedError'. Phan bo: dich-pov 8, robot-avatar 8, quan-sat-doi-dien 8, hoc-ky-hieu 8, dan-duong-khiem-thi 8, cai-dat 4, tro-thinh 4, luyen-phat-am 4. 0 hit SignNetInference / Infrared / Fallback / Mock / getAllSamples / TypeError.
- tro-thinh-360: khong con khoi tron den, DSP SAN SANG + Gain hien thi, bottom nav du 5 muc, khong con toast loi camera che Mach Ket Noi Tai Nghe.
- cai-dat-360: khong con toast loi camera, Module 01/02/03 hien thi du.
- dich-pov-360: toast pill chu nhat bo tron 18px, width 336, height 87.78px (truoc fix 183.78px), height/width 0.26, o day tren bottom nav, khong che bang TRANG THAI AI.
- Test toast: tests/e2e/e6-toast-360.spec.ts 3 passed (15.5s). Vitest 503/503 PASS, build 149 modules PASS.
- Ket luan E6: DONG. Chuyen Phase 3: sua bottleneck lag theo so do FPS + test offline/WS/BLE/camera-mic bi tu choi.
