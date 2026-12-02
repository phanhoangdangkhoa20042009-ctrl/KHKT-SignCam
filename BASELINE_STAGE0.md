# BASELINE STAGE 0 — SignCam KHKT (Đóng băng hiện trạng)

- Ngày chốt: 2026-11-05
- Thư mục dự án: d:\Dowload\KHKT
- Mục đích: mốc đối chiếu bắt buộc cho mọi giai đoạn sau (A-mini, B1, B2). Mọi tuyên bố nâng cấp phải so với số liệu trong file này.

## 1. Môi trường

- Node: v24.13.1
- npm: 11.8.0
- Python: 3.11.9
- Vite: 5.4.21
- Vitest: 2.1.9
- Git: KHÔNG có — Test-Path .git = False, Get-Command git không có kết quả, git.exe không tồn tại tại C:\Program Files\Git\bin\git.exe, C:\Program Files\Git\cmd\git.exe, C:\Program Files (x86)\Git\bin\git.exe. Dự án không có lịch sử commit để khôi phục.

## 2. Snapshot sao lưu (cơ chế khôi phục của Giai đoạn 0)

- Thư mục sao lưu: d:\Dowload\KHKT_backup_stage0_2026-11-05
- Lệnh: robocopy d:\Dowload\KHKT -> thư mục sao lưu, loại trừ node_modules, dist, .pytest_cache, __pycache__, .gradle, .firebase và *.pyc
- Kết quả robocopy: Dirs 235, Files 1094 copied / 0 FAILED / 0 Mismatch, Bytes 437.83 MB, robocopy_exit=1 (0-7 là thành công với robocopy)
- Đo lại thư mục đích: backup_files=1094, backup_bytes=459104904
- Manifest SHA256: d:\Dowload\KHKT_backup_stage0_2026-11-05_manifest.csv
- Xác minh manifest so với cây gốc: manifest_rows=1094, missing=0, mismatch=0

## 3. Baseline kiểm thử JS — npm test

- Lệnh: npm test (vitest run)
- Kết quả: Test Files 59 passed (59), Tests 423 passed (423)
- Duration: 26.56s (transform 9.40s, setup 0ms, collect 47.23s, tests 12.02s, environment 24ms, prepare 22.55s)
- Start at: 12:37:22
- File chậm nhất: tests/unit/sign-recognition/realVslTemplates.test.js 8523ms (test 161 biểu mẫu 35 timesteps x 162 chiều: 8516ms); tests/unit/sign-recognition/baselineDataset.test.js 1362ms; tests/integration/adversarialHardening.test.js 888ms

## 4. Baseline kiểm thử Python — pytest

- Lệnh: python -m pytest src/khkt_signcam/ -q
- Kết quả: 45 passed, 14 warnings in 21.64s
- Nhóm warnings: DeprecationWarning legacy TorchScript-based ONNX export tại test_mouthnet.py:58 và test_signnet.py:77 (sẽ bị gỡ ở PyTorch 2.9); DeprecationWarning setup_onnx_logging; TracerWarning convert tensor sang Python boolean trong torch/nn/modules/rnn.py:328 và :361; UserWarning export GRU/LSTM với batch_size khác 1 tại symbolic_opset9.py:4604 và :4496; cảnh báo pytorch_lightning self.log()/LeafSpec/DataLoader num_workers tại test_vsl_lightning.py

## 5. Baseline build — npm run build

- Lệnh: npm run build (prebuild chạy node scripts/copy-wasm.mjs, copy 4 file vao public/wasm)
- Kết quả: vite v5.4.21 building for production, 149 modules transformed, built in 8.66s
- dist/index.html: 72.98 kB, gzip 17.15 kB
- dist/spa.html: 100.39 kB, gzip 22.63 kB
- dist/app.html: 101.02 kB, gzip 22.81 kB
- dist/assets/main-CseeFwNb.js: 1600580 byte (Vite báo 1,581.07 kB, gzip 391.15 kB)
- dist/assets/profile-CgFUaM26.png: 1254511 byte
- dist/assets/signcam_hardware_schematic_1791087338539-D8Q7JsKm.jpg: 779840 byte
- dist/assets/skeuomorphicDoodleTheme-BcJMfbit.css: 74861 byte
- dist/assets/main-Bnjive8p.css: 27179 byte
- Cảnh báo: Some chunks are larger than 500 kB after minification — Vite gợi ý dynamic import/code-split/manualChunks

## 6. Mâu thuẫn tài liệu cũ (chỉ ghi nhận, chưa sửa ở Giai đoạn 0)

- (Lịch sử tại thời điểm chốt Giai đoạn 0, đã chuẩn hóa ở A-mini) GEMINI.md từng ghi 83/83 tests passing (as of 2026-10-08) tại dòng 75 cũ — sai so với thực tế 423 Vitest + 45 pytest; hiện tại đã sửa tại GEMINI.md:92
- (Lịch sử tại thời điểm chốt Giai đoạn 0, đã chuẩn hóa ở A-mini) ANCHOR.md:6 từng ghi 97/97 tests passing — sai; hiện tại ANCHOR.md:6 đã ghi số baseline thật
- (Lịch sử tại thời điểm chốt Giai đoạn 0, đã chuẩn hóa một phần ở đợt sửa sau A-mini) .agents/PROJECT_MEMORY.md:21 từng ghi 19 test suites, 69 tests và README.md từng ghi 15 tests — hiện tại cả hai đã chuẩn hóa theo baseline tại PROJECT_MEMORY.md:21 và README.md:67; version tại thời điểm chốt Giai đoạn 0 từng chưa thống nhất: PROJECT_MEMORY.md ghi v2.8, README.md ghi v2.4, PLAN.md ghi v3.0, package.json ghi 1.0.0. ĐÃ CHỐT VÀ THỐNG NHẤT (2026-11-05): chủ nhiệm chọn v2.9 theo báo cáo mới nhất; toàn bộ tài liệu/code hiện hành đã sửa về v2.9 / 2.9.0 (16 điểm, 14 file); kiểm chứng lại sau sửa: Vitest 423/423 PASS (59 files, 28.61s), pytest 45 passed / 14 warnings (27.47s), npm run build PASS (149 modules, main-BWl3ka99.js 1,581.07 kB, gzip 391.15 kB)
- ĐÍNH CHÍNH (2026-11-05, đã kiểm chứng ở vòng review trước A-mini): file C:\Users\ADMIN\.gemini\config\rules\00-global-discipline.md TỒN TẠI THẬT (Test-Path = True, đã đọc toàn bộ: GATE A-D, R1-R10). Nhận định cũ tại dòng này chưa chính xác — điều đúng chỉ là global GEMINI.md tại C:\Users\ADMIN\.gemini\GEMINI.md (bản Gemini Operating Protocol rút gọn) không tự nhắc tới file đó
- .agents gồm: rules 25 file, skills 35 thư mục, PROJECT_MEMORY.md, ECC-LICENSE.txt — CẬP NHẬT sau A-mini (2026-11-05): đã bổ sung workflows/ (3 file: review-project.md, fix-bug.md, verify-and-release.md) và templates/ (2 file: step-report.md, final-report.md)

## 7. Kết luận Giai đoạn 0

- Snapshot đã xác minh khôi phục được (mismatch=0). Baseline test/build đã đo bằng output thật trên trạng thái gốc chưa chỉnh sửa.
- Chưa sửa bất kỳ file code/test/config nào trong Giai đoạn 0. File duy nhất được tạo trong cây dự án là file baseline này.
- Điều kiện chuyển giai đoạn: đọc lại và xác minh file này, sau đó chờ chủ nhiệm duyệt mới sang A-mini.
