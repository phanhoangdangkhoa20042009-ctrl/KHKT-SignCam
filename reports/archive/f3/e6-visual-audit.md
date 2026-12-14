# Phase 3 - E6 audit bang mat 8 mode (2026-11-11)

## Test
- tests/e2e/e6-visual-audit.spec.ts, 1 passed (2.7m), 32/32 PNG trong test-results/e6 (8 route x 360/768/1280/1440).
- Console errors: TOTAL=52, tat ca 'Khong the truy cap camera: NotSupportedError: Not supported'. Phan bo: dich-pov 8, robot-avatar 8, quan-sat-doi-dien 8, hoc-ky-hieu 8, dan-duong-khiem-thi 8, luyen-phat-am 4, tro-thinh 4, cai-dat 4. 0 loi khac trong file console-errors.txt.
- Layout cu 32/32 chi do scrollWidth, khong dung de dong E6.

## Da soi 8/8 anh 1280px
- dich-pov-1280: khung video den tron, khong chu trang thai trong khung. Panel phai 'Dang nap bo tang toc WebGL/SIMD (Local WASM)...' gach chan do, 92% Tin cay cao. Toast camera che hang thong ke duoi. FPS header 33. Robot nho goc phai duoi bi cat, chi thay dau.
- robot-avatar-1280: robot du dau + than trang + 2 tay, KHONG con tam den che than. Nut toc do 1.0x/0.75x/0.5x ro. FPS header 14. Toast camera che hang nut duoi.
- quan-sat-doi-dien-1280: giong het POV - khung den, cung panel 'Dang nap...' va 92%, toast che thong ke. Khong phan biet duoc bang mat voi POV ngoai tieu de, can kiem tra mirror/pose rieng o muc B.
- hoc-ky-hieu-1280: FPS header 4. Robot mau nho trong khung den, ro. Video bai giang trung thuc: 'Chua co video bai giang cho bai nay.' Toast camera che phan Thuc Hanh Camera o duoi. Huong dan 3 buoc ro, khong tran.
- luyen-phat-am-1280: 5 the mau ro, khong tran. Danh sach bai [A] ro. Video den + placeholder mo bi toast 'Da chuyen sang giao dien Skeuomorphic Doodle Studio' de len. FPS header 36.
- dan-duong-khiem-thi-1280: trung thuc nhat: 'MO PHONG - CHUA CO DU LIEU THAT' + 'CANH BAO KHOANG CACH CHUONG NGAI VAT / Mo phong - chua co chuong ngai vat that'. Khung AI Tracking den, FPS header 6. Toast camera che nut duoi khung radar.
- tro-thinh-1280: DSP day du, DSP SAN SANG, Master Gain 2.0x, Noise Gate HOAT DONG, Low-pass <120Hz HOAT DONG, khong tran, khong khung den video. Toast mic 'Khong the kich hoat microphone...' de len dong Meo Ky Thuat Vien. FPS header 35.
- cai-dat-1280: cac module hien du, khong toast loi camera che noi dung, khong tran ngang, khong nut khong nhan thay duoc o 1280px.

## Loi chung chua sua
- Toast loi camera/mic nam de len noi dung duoi cung o moi mode can camera/mic.
- Khung video/camera den tron o POV/Observer/Blind khong co chu trang thai trong khung.
- FPS header dao dong 4-36, Learn 4 FPS va Blind 6 FPS la bang chung lag that, khong phai do meter.
- SignNetInference Fallback/Mock: chi la console.warn luc mo app, khong co trong file console-errors.txt cua E6. Da xu ly o B5: session=null thi throw, khong dich bang Mock.

## Sau sua - GREEN (2026-11-11)
- Sua src/styles/index.css:951-961: @media (min-width: 768px) dua .app-toast len top 4.5rem. Mobile giu bottom tren Bottom Nav o responsive.css:105-118.
- Sua app.html + spa.html: them id cameraStandbyTitle/cameraStandbyDesc cho #cameraStandbyOverlay.
- Sua src/core/state/DomRegistry.js: them cameraStandbyTitle/cameraStandbyDesc.
- Sua src/main.js: them _showCameraErrorOverlay() (:745-752), goi o init catch (:312) va _ensureCameraForMode catch (:492), an overlay khi start() thanh cong (:490).
- Do lai tests/e2e/e6-toast-360.spec.ts + tests/e2e/e6-toast-measure.spec.ts: 4 passed (1.6m). Toast @1280 y=72 bottom=128 (truoc y=704 bottom=760), @360 336x88 bottom=565. Overlay trong khung video hien 'Khong truy cap duoc camera' thay vi den tron. Tro-thinh/cai-dat/luyen-phat-am giu chu tam dung vi cameraFacing=none.
- Chay lai tests/e2e/e6-visual-audit.spec.ts: 1 passed (2.8m), 32/32 PNG, E6_ERRORS=52 tat ca NotSupportedError headless, 0 loi moi.
- Soi lai bang mat sau sua: robot-avatar-1280 toast len top, robot than trang khong tam den; dich-pov-360 toast mobile 336x88 khong thanh khoi, overlay loi hien trong khung video.
- Hoi quy: Vitest 65 files, 503/503 PASS (29.62s), npm run build PASS 149 modules (13.56s).

## Buoc tiep - Phase 4
- Deploy Firebase Hosting site suachuadanhda-bnh, project suachuadanhda-khkt-3e888, lay link that gui ban duyet. Duyet xong moi Capacitor/Android + test may that + ESP32/BLE that.
