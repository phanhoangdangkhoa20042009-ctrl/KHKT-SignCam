# Phase 1 - Do camera that - log

## 2026-11-12 live-check POV headless
- PHASE1_LIVE mode=pov-speak, isTranslating=true, signNetReady=true, stripAiStatus=SignNet: REAL, cameraStreaming=false, videoWidth=0, handReady=false, handLoading=true
- Ket qua: 1 passed (9.4s)
- Fix SignNet: onnxRuntime.js truyen ort vao loadModel; copy-wasm.mjs copy 8 file ORT sang public/ort-wasm; vite.config.js them middleware ortWasmStatic de tra jsep.mjs voi text/javascript
- Camera headless: streaming=false la dung, can headed + webcam ACER HD de do tay that
- POV headed probe 2026-11-12: chao_ban -> Xin chao, conf 93%, gateLatched=true, seg GESTURING; tuyet_voi -> Tuyet voi / OK, conf 94%, gateLatched=true. Moi token moi ghi nhan 1 lan, chua du 5 lan. Browser dong o 45.7s, probe dung giua chung.
- POV headed probe dot 2 2026-11-12: chien_thang -> Chien thang (Chu V), conf 92%, gateLatched=true, seg GESTURING, ghi nhan nhieu lan trong dot; tuyet_voi -> Tuyet voi / OK, conf 94% (them 1 lan, tong 2 lan ghi nhan rieng biet). Probe cham timeout 240000ms sau 6.0m nen test bao failed du du lieu da ghi, khong phai loi pipeline. Chua token nao du 5 lan.
- POV headed probe dot 3 2026-11-12: test passed (5.5m) nhung PROBE_COUNT=1, chi co trang thai khoi tao IDLE (locked=false, gateLastLabel=null), 0 lan dich moi, LABELS rong. Khong tinh dot nay la that bai cua token nao - khong co tay/cu chi nao duoc ghi nhan trong cua so do, can do lai khi nguoi do dung truoc camera.
- Con lai chua do du: dong_y, khong_dong_y, yeu_thuong, goi_cho_toi, chu_y, cam_on, xin_loi, tam_biet, khoe_khong, ten_gi, doi_bung, an_com, uong_nuoc, cap_cuu, kham_benh

## Bang do POV - 18 token x 5 lan
- chao_ban, tuyet_voi, dong_y, khong_dong_y, yeu_thuong, chien_thang, goi_cho_toi, chu_y, cam_on, xin_loi, tam_biet, khoe_khong, ten_gi, doi_bung, an_com, uong_nuoc, cap_cuu, kham_benh
- Moi token: lan, label tra ve, source, confidence, dung/sai

## Tong ket POV 2026-11-12 (dung do theo yeu cau)
- Da ghi nhan: chao_ban 1 lan 93%, tuyet_voi 2 lan 94%, chien_thang nhieu lan 92%. Tong 3/18 token co bang chung dich dung, chua token nao du 5 lan.
- Chua dat chuan >=4/5: ca 3 token tren + 15 token chua ghi nhan (dong_y, khong_dong_y, yeu_thuong, goi_cho_toi, chu_y, cam_on, xin_loi, tam_biet, khoe_khong, ten_gi, doi_bung, an_com, uong_nuoc, cap_cuu, kham_benh).
- Chua lam: Observer 30-45 do (0/18), confusion matrix POV/Observer.
- Moi truong do da san sang: SignNet REAL, HandEngine READY, camera headed cam:true, nguong that 0.65/700ms ca 2 goc.
- Dot 3: 0 lan dich, khong tinh la that bai token.
- Ket luan: Phase 1 camera that CHUA DAT, can do lai khi nguoi do dung truoc camera.
