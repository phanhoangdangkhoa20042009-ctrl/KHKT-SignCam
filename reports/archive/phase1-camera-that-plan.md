# Phase 1 - Plan do camera that (2026-11-12)

## Scope Lock
- Viec yeu cau: lap plan do camera that Phase 1, chua chay do, chua sua code.
- File trong pham vi: docs/HARDWARE_SIGNCAM.md, reports/phase1-*.md, file plan nay, src/recognition/pipelines/povPipeline.js + observerPipeline.js (chi doc).
- Ngoai pham vi: khong sua code, khong doi nguong DecisionGate/DTW, khong doi config camera, khong deploy, khong lam firmware ESP32.
- Lenh duoc phep: npm run dev, npx vitest run (chi kiem chung lai), npx playwright test (chi khi co spec do).
- Dieu kien dung: camera khong nhan, MediaPipe/SignNet chua ready, anh sang khong du -> ghi lai, dung do, cho duyet.

## Hien trang unit
- Coverage: coveredByDtwOrStatic=0/161, DTW 93 label nam ngoai VSL_161, static rules 8.
- SignNet: noi 1 lan/chuoi 35x162 qua DecisionGate, source signnet-real, stripAiStatus REAL/dang tai.
- DTW honesty: 8/8 PASS, baseline replay dung label, distance <0.5, confidence >=0.65, chuoi 0 bi tu choi.
- Chua dat: chua do camera nguoi that, chua confusion POV/Observer, chua chung minh 161 label o toc do binh thuong.

## Camera dung de do
- Webcam laptop ACER HD User Facing, Status OK (kiem tra 2026-11-12).
- KHONG dung camera ESP32 OV2640 dot nay: HARDWARE_SIGNCAM.md ghi OV2640 cho noi; firmware hien tai chi USB Direct Camera Test, khong co WS 81 / WiFi AP / BLE NUS. Camera ESP32 thuoc Phase 8.
- Chay localhost:5173, MediaPipe local, khong gui landmark ra ngoai.

## Tap token dot 1 (18 token)
- Static 8: chao_ban, tuyet_voi, dong_y, khong_dong_y, yeu_thuong, chien_thang, goi_cho_toi, chu_y.
- DTW 10: cam_on, xin_loi, tam_biet, khoe_khong, ten_gi, doi_bung, an_com, uong_nuoc, cap_cuu, kham_benh.
- Ly do: 8 static da co rule + 10 DTW hay dung, moi token co 2 mau baseline. Khong om 161 label trong 1 dot.

## Kich ban 2 goc
- POV (POV_SPEAK): nhin thang camera laptop, mirror, gate 0.65 (povPipeline.js:26), debounce 700ms.
- Observer (OBSERVER): doi dien, goc 30-45 do, pose + 2 tay, gate 0.65 theo code. Plan goc 2026-11-11 ghi 0.70 - ghi nhan lech, KHONG tu doi nguong khi do.
- Moi token: 5 lan/goc, toc do binh thuong, cho gate debounce xong giua cac lan.

## Metrics moi lan
- Token mong doi, goc, lan thu, label tra ve, source (DTW/static/SignNet), type (dynamic/static).
- Confidence/distance DTW; SignNet top1 confidence + margin neu co.
- Thoi gian tu bat dau cu chi den khi gate pass (uoc luong).
- Dung/sai, ghi chu mat tay, anh sang, toc do.

## Chuan dat
- Dat: moi token >=4/5 dung o ca 2 goc.
- Duoi nguong: vao danh sach CHUA DAT cong khai trong reports/phase1-camera-that.md, khong tu ha nguong.
- Sau do: lap confusion matrix 2 goc (hang token mong doi, cot label tra ve).

## Quy trinh do
1. Mo dev server, kiem tra stripAiStatus SignNet REAL hoac dang tai; neu dang tai thi cho load xong, khong dich bang Mock.
2. POV: lam 18 token x 5 lan, ghi bang.
3. Observer: doi mode, lap lai 18 token x 5 lan.
4. Tong hop vao reports/phase1-camera-that.md, cap nhat progress.md + task_plan.md.
5. Gap blocker: ghi ro, dung, cho duyet.

## Cho duyet
- Plan nay chua phai ket qua do. Chi chay do sau khi duyet tap token + kich ban 2 goc o tren.
