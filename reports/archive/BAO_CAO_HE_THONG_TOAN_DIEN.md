# BÁO CÁO HỆ THỐNG TOÀN DIỆN — DỰ ÁN KHKT SIGNCAM

> Thư mục làm việc: `d:\Dowload\KHKT`
> Ngày lập: 2026-11-05
> Chủ nhiệm đề tài & Tác giả: Khoa Phan (`Develop by KhoaPhan`)
> Version chính thức đã chốt: SignCam v2.9 / package 2.9.0
> Bản này đã chỉnh sửa theo kết quả review: sửa số chế độ, sửa 5 đường dẫn module, bổ sung vị trí version còn thiếu, sửa trích dẫn Vite, hạ mức khẳng định chưa đủ bằng chứng và đánh giá lại rủi ro thiếu Git.

---

## HỢP ĐỒNG PHẠM VI (SCOPE LOCK)

- Việc được yêu cầu: lập báo cáo hệ thống toàn diện chỉ dựa trên bằng chứng thật; phần sửa version đã được duyệt gồm app.html, spa.html, android/app/build.gradle và public/sw.js (mở rộng phạm vi đã được Chủ nhiệm duyệt riêng).
- Phạm vi ngoài: không sửa báo cáo lịch sử, không code-splitting bundle, không nâng cấp ONNX export, không hợp nhất hai cây i18n/dsp trùng lặp, không deploy, không cài package.
- Mọi nhận định trong báo cáo này đều kèm file:dòng đã được mở đọc trực tiếp trong phiên làm việc, hoặc output lệnh thật của Giai đoạn 2.

---

## 1. TỔNG QUAN HỆ THỐNG

SignCam là hệ sinh thái trợ lý AI đa giác quan thời gian thực cho người điếc, câm và khiếm thị, thuộc đề tài KHKT 2026, xử lý biên On-device bằng MediaPipe WASM + WebGL GPU và DTW (README.md:1, README.md:3, reports/BAO_CAO_TRACKING_VA_DICH_TRUYEN_HINH.md:5).

### 1.1. Số chế độ người dùng — ĐÃ SỬA THEO TASK 3.1

Báo cáo cũ ghi 5 chế độ là SAI so với code. Theo src/config/modes.js:6-30, `UserModes` định nghĩa 8 chế độ:

1. `POV_SPEAK: 'pov-speak'` — src/config/modes.js:8
2. `POV_AVATAR: 'pov-avatar'` — src/config/modes.js:11
3. `OBSERVER: 'observer'` — src/config/modes.js:14
4. `LEARN: 'learn'` — src/config/modes.js:17
5. `SPEECH_TUTOR: 'speech-tutor'` — src/config/modes.js:20
6. `BLIND: 'blind'` — src/config/modes.js:23
7. `HEARING: 'hearing'` — src/config/modes.js:26
8. `SETTINGS: 'settings'` — src/config/modes.js:29

`MODE_CONFIGS` tại src/config/modes.js:32-195 có cấu hình đầy đủ cho cả 8 chế độ. Lưu ý: comment ở src/config/modes.js:2 vẫn ghi '5 Chế độ', là chú thích cũ lệch với code, chỉ ghi nhận tại đây, không thuộc phạm vi sửa của task này.

---

## 2. KIẾN TRÚC VÀ CÔNG NGHỆ

- Frontend: Vite + Vanilla JavaScript ES Modules, 3 entry HTML index.html, app.html, spa.html theo vite.config.js.
- Version Vite — ĐÃ SỬA THEO TASK 3.4: version khai báo trong package.json:25 là `"vite": "^5.4.0"` thuộc devDependencies; version runtime thực tế khi build là 5.4.21, lấy từ dòng `vite v5.4.21 building for production...` trong output `npm run build` của Giai đoạn 2. Hai thông tin này là khác nhau và không được gán lẫn cho nhau.
- Backend/models Python: cây src/khkt_signcam/, kiểm chứng bằng pytest ở Mục 3.
- Dữ liệu và mô hình: thư mục data/ và models/, registry tại models/model_registry.json:1-56.

---

## 3. TRẠNG THÁI KIỂM CHỨNG (OUTPUT THẬT, GIAI ĐOẠN 2)

| Hạng mục | Baseline (BASELINE_STAGE0.md) | Lần chạy này | Kết luận |
|---|---|---|---|
| npm test (Vitest) | 59 files / 423 tests PASS | Test Files 59 passed (59), Tests 423 passed (423), Duration 24.00s, exit code 0 | PASS, khớp baseline |
| pytest | 45 passed / 14 warnings | 45 passed, 14 warnings in 25.82s, exit code 0 | PASS, khớp baseline |
| npm run build | 149 modules, main 1,581.07 kB, gzip 391.15 kB | 149 modules transformed, dist/assets/main-BWl3ka99.js 1,581.07 kB, gzip 391.15 kB, built in 3.39s | PASS, khớp baseline |
| npx cap sync android | Không thuộc baseline | Copying web assets from dist to android/app/src/main/assets/public, Sync finished in 0.104s | PASS |

Cảnh báo chunk > 500 kB khi build vẫn còn như baseline, ghi vào Backlog, không xử lý trong task này.

---

## 4. THỐNG NHẤT VERSION — ĐÃ SỬA THEO TASK 3.3

Bảng này liệt kê đầy đủ các vị trí version hiện hành đã biết, bao gồm 6 vị trí báo cáo cũ đã bỏ sót. Không dùng chữ "tất cả" nếu chưa quét lại theo Task 1.4.

| Vị trí | Giá trị hiện tại | Trạng thái |
|---|---|---|
| README.md:1, 3 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |
| .agents/PROJECT_MEMORY.md:2 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |
| PLAN.md:4 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ (PLAN.md:1 giữ "SOP v3.0" vì đó là version của tài liệu SOP, không phải version sản phẩm) |
| package.json:3 | "2.9.0" | ĐÃ CHUẨN HOÁ |
| package-lock.json:3 | "2.9.0" | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| package-lock.json:9 | "2.9.0" | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| src/core/i18n/vi.js:2 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| src/core/i18n/en.js:2 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| src/i18n/vi.js:2 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ |
| src/i18n/en.js:2 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ |
| src/audio/dsp.js:3 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |
| src/domains/audio-dsp/dsp.js:3 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |
| scripts/build-apk.sh:5 | SIGNCAM v2.9 | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| scripts/build-apk.bat:4 | SIGNCAM v2.9 | ĐÃ CHUẨN HOÁ — bổ sung theo Task 3.3 |
| index.html:1688 | SignCam AI v2.9 | ĐÃ CHUẨN HOÁ |
| app.html:25, 167 | v2.9 Live | ĐÃ CHUẨN HOÁ ở Giai đoạn 1 (trước đó là v2.7 Live) |
| spa.html:25, 167 | v2.9 Live | ĐÃ CHUẨN HOÁ ở Giai đoạn 1 (trước đó là v2.7 Live) |
| android/app/build.gradle:11 | versionName "2.9.0" | ĐÃ CHUẨN HOÁ ở Giai đoạn 1 (trước đó là "1.0"); versionCode tại dòng 10 vẫn là 1, đang chờ Chủ nhiệm chốt |
| public/sw.js:2 | signcam-v2.9-live | ĐÃ CHUẨN HOÁ ở phạm vi mở rộng (trước đó là signcam-v2.6-live) |
| scripts/run-devtools-audit.mjs:3 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |
| reports/BAO_CAO_TRACKING_VA_DICH_TRUYEN_HINH.md:5 | SignCam v2.9 | ĐÃ CHUẨN HOÁ |

Ghi chú bắt buộc: package-lock.json chỉ sửa 2 dòng version gốc của package tại dòng 3 và 9. Các dòng version của dependency không thuộc phạm vi chuẩn hoá và vẫn giữ nguyên: package-lock.json:1340 at-least-node 1.0.0, :1921 json-bigint 1.0.0, :2124 node-domexception 1.0.0, :2655 tinybench 2.9.0.

Giữ nguyên theo tính chất lịch sử, không sửa: reports/BAO_CAO_KHKT_SIGNCAM_V2.md:2, 16 (v2.4), BAO_CAO_GIAI_TRINH_VA_LO_TRINH.md:3, 98 (v2.7) và :176, 187 (v2.8), các ghi chú lịch sử trong BASELINE_STAGE0.md:57, DEVTOOLS_AUTOMATION_PLAN.md:1 (v3.0).

---

## 5. ĐƯỜNG DẪN MODULE — ĐÃ SỬA THEO TASK 3.2

Báo cáo cũ trích sai 5 đường dẫn. Dưới đây là đường dẫn thật, đã mở đọc trực tiếp. Không ghi "Hoàn thiện 100%" ở mục này; mức khẳng định được xử lý riêng ở Mục 6 theo Task 3.5.

### 5.1. Hierarchical DTW

- Đường dẫn cũ sai: src/recognition/hierarchicalDtw.js (không tồn tại).
- Đường dẫn thật: src/recognition/dtwClassifier.js — mô tả phân cấp tại dòng 2-5, computeDtwDistance tại dòng 127, DtwGestureClassifier tại dòng 203, useClustering tại dòng 212, logic lọc theo cụm tại dòng 256 và 352.
- Test tương ứng: tests/unit/sign-recognition/hierarchicalDtw.test.js:2 import DtwGestureClassifier từ '@/recognition/dtwClassifier.js', kiểm chứng tại dòng 42 và 67.

### 5.2. Smoother (One-Euro / MultiPoint)

- Đường dẫn cũ sai: src/vision/smoother.js (không tồn tại).
- Đường dẫn thật: src/vision/smoothing.js — OneEuroFilter tại dòng 9, MultiPointSmoother tại dòng 93 (sau dòng 59-62).
- Sử dụng: src/main.js:14 import từ './vision/smoothing.js'.
- Test tương ứng: tests/unit/ui-utils/smoother.test.js:2 import MultiPointSmoother, OneEuroFilter từ '@/vision/smoothing.js'.

### 5.3. PrimarySignerTracker

- Đường dẫn cũ sai: src/recognition/primarySignerTracker.js (không tồn tại).
- Đường dẫn thật: src/vision/primarySignerTracker.js:7 — class PrimarySignerTracker.
- Sử dụng: src/vision/handEngine.js:9 import, khởi tạo tại dòng 16, gọi tại dòng 71.
- Test tương ứng: tests/integration/newFeatures.test.js:2.

### 5.4. Pitch / YIN

- Đường dẫn cũ sai: src/audio/pitchYin.js (không tồn tại).
- Đường dẫn thật: src/audio/pitch.js — PitchDetector tại dòng 7, thuật toán YIN mô tả tại dòng 2 và cài đặt từ dòng 53 trong detectPitch() tại dòng 37.
- Test tương ứng: kiểm chứng qua các test speech-tutor trong npm test, không trích test riêng chưa mở đọc.

### 5.5. Binaural HRTF Sonar

- Đường dẫn cũ sai: src/audio/binauralHrtfSonar.js (không tồn tại).
- Đường dẫn thật: src/blind/binauralHrtfSonar.js:25 — class BinauralHrtfSonar; bản mirror tại src/domains/blind-assist/binauralHrtfSonar.js:25.
- Sử dụng: src/domains/blind-assist/mobilityAssistant.js:16 import từ './binauralHrtfSonar.js', khởi tạo tại dòng 38.
- Test tương ứng: tests/unit/audio-dsp/binauralHrtfSonar.test.js:6 và tests/integration/integrationConflictStress.test.js:10 đều import từ '@/blind/binauralHrtfSonar.js'.

---

## 6. MỨC KHẲNG ĐỊNH — ĐÃ SỬA THEO TASK 3.5

Báo cáo cũ dùng cụm "Hoàn thiện 100%" dựa vào chính báo cáo cũ reports/BAO_CAO_TRACKING_VA_DICH_TRUYEN_HINH.md làm bằng chứng — đây là bằng chứng vòng, không phải kiểm chứng độc lập. Từ đây, báo cáo cũ chỉ được dùng làm tài liệu tham chiếu mô tả ý đồ, không dùng làm bằng chứng cho mức hoàn thiện.

Thang khẳng định dùng trong báo cáo này:

- ĐÃ KIỂM CHỨNG: đã mở đọc code (file:dòng) và có test tương ứng PASS trong bộ npm test 423/423 ở Mục 3.
- ĐÃ CÓ TRONG CODE CHƯA KIỂM CHỨNG ĐỘC LẬP: đã mở đọc code, chưa có test riêng được mở đọc và đối chiếu trong phiên này.
- CHƯA KIỂM CHỨNG: không đủ bằng chứng thuộc hai loại trên.

Áp dụng cho 5 module ở Mục 5:

| Module | Mức khẳng định | Bằng chứng |
|---|---|---|
| Hierarchical DTW | ĐÃ KIỂM CHỨNG | src/recognition/dtwClassifier.js:127, 203, 212; tests/unit/sign-recognition/hierarchicalDtw.test.js:2, 42, 67 (4 tests PASS trong npm test) |
| Smoother (One-Euro / MultiPoint) | ĐÃ KIỂM CHỨNG | src/vision/smoothing.js:9, 93; src/main.js:14 import; tests/unit/ui-utils/smoother.test.js:2 (7 tests PASS trong npm test) |
| PrimarySignerTracker | ĐÃ KIỂM CHỨNG | src/vision/primarySignerTracker.js:7; src/vision/handEngine.js:9, 16, 71; tests/integration/newFeatures.test.js:2, 6, 10 (file test nằm trong bộ 423 tests PASS) |
| Pitch / YIN | ĐÃ CÓ TRONG CODE CHƯA KIỂM CHỨNG ĐỘC LẬP | src/audio/pitch.js:7, thuật toán YIN tại dòng 2 và cài đặt từ dòng 53; src/main.js:20 import PitchDetector; chưa mở đọc file test riêng cho module này trong phiên này, nên không xếp ĐÃ KIỂM CHỨNG |
| Binaural HRTF Sonar | ĐÃ KIỂM CHỨNG | src/blind/binauralHrtfSonar.js:25; src/domains/blind-assist/mobilityAssistant.js:16, 38; tests/unit/audio-dsp/binauralHrtfSonar.test.js:6 (13 tests PASS trong npm test) |

Không còn cụm "Hoàn thiện 100%" nào thiếu bằng chứng đứng ngay cạnh nó trong báo cáo này.

---

## 7. RỦI RO — ĐÃ SỬA THEO TASK 3.6

### 7.1. Thiếu Git — hạ từ CRITICAL xuống HIGH

Báo cáo cũ xếp thiếu Git vào CRITICAL như lỗi hệ thống. Đánh giá lại: đây là hạn chế vận hành của môi trường, không phải lỗi của hệ thống, và đã có biện pháp giảm thiểu đang hoạt động.

- Hiện trạng: BASELINE_STAGE0.md:14 — Git KHÔNG có, Test-Path .git = False, git.exe không tồn tại, dự án không có lịch sử commit để khôi phục.
- Biện pháp giảm thiểu đang dùng: snapshot tại d:\Dowload\KHKT_backup_stage0_2026-11-05, BASELINE_STAGE0.md:18-23 — robocopy 1094 files, 0 FAILED / 0 Mismatch, manifest SHA256 tại d:\Dowload\KHKT_backup_stage0_2026-11-05_manifest.csv, xác minh manifest so với cây gốc: manifest_rows=1094, missing=0, mismatch=0.
- Kết luận: rủi ro vận hành mức HIGH, có biện pháp giảm thiểu đã xác minh, không phải lỗi hệ thống. Cần bổ sung Git ở task riêng khi Chủ nhiệm duyệt.

### 7.2. Các rủi ro khác (ghi nhận, không xử lý trong task này)

- Bundle chính > 500 kB sau minify khi build: cảnh báo còn như baseline, xem Backlog.
- ONNX export dùng TorchScript legacy sắp bị loại bỏ ở PyTorch 2.9: src/khkt_signcam/tests/test_mouthnet.py:58 và test_signnet.py:77, xem Backlog.
- Trùng lặp hai cây i18n và hai bản dsp.js: cả hai đều đang sống và đã nhất quán v2.9, xem Backlog.

---

## 8. BACKLOG (CHỈ GHI LẠI, KHÔNG XỬ LÝ TRONG TASK NÀY)

1. versionCode trong android/app/build.gradle:10 vẫn là 1 — đang chờ Chủ nhiệm chốt có tăng lên 29 hay không.
2. vite.config.js: cấu hình manualChunks tách Three.js và MediaPipe để xử lý cảnh báo bundle > 500 kB.
3. src/khkt_signcam/tests/test_mouthnet.py:58 và test_signnet.py:77: nâng cấp ONNX export sang torch.export trước khi PyTorch 2.9 loại bỏ TorchScript exporter.
4. Hợp nhất hai cây i18n trùng lặp (src/i18n/ với src/core/i18n/) và hai bản dsp.js (src/audio/dsp.js với src/domains/audio-dsp/dsp.js) — là refactor kiến trúc riêng, chỉ làm khi có task được duyệt riêng kèm kiểm thử hồi quy đầy đủ.
5. Tối ưu Tab Lifecycle Sleep Mode theo PLAN.md:95-100.
6. Nâng cấp Robot 3D VRM Humanoid (Trụ cột 2 trong SOP).
7. Sửa comment cũ tại src/config/modes.js:2 vẫn ghi "5 Chế độ" trong khi code định nghĩa 8 chế độ.
8. Giai đoạn B1/B2: CHƯA BẮT ĐẦU vì chưa có đặc tả cụ thể từ Chủ nhiệm, không ghi là dang dở.

---

## 9. KẾT LUẬN

- Version đã thống nhất v2.9 / 2.9.0 trên cả web build và android assets, bao gồm các vị trí v2.7 Live và signcam-v2.6-live phát hiện thêm ở đợt review.
- Kiểm chứng sau sửa: npm test 423/423 PASS (59 files), pytest 45 passed / 14 warnings, npm run build PASS (149 modules, main-BWl3ka99.js 1,581.07 kB, gzip 391.15 kB), npx cap sync android PASS.
- Báo cáo này đã sửa đúng 6 điểm review: số chế độ 5 thành 8, 5 đường dẫn module sai thành đường dẫn thật, bổ sung 6 vị trí version thiếu, tách rõ version Vite khai báo và runtime, hạ mức khẳng định "Hoàn thiện 100%" xuống thang có bằng chứng, hạ rủi ro thiếu Git từ CRITICAL xuống HIGH kèm biện pháp giảm thiểu đã xác minh.
- Trạng thái: PASS CÓ ĐIỀU KIỆN — dùng được làm báo cáo hiện trạng; điều kiện trước nghiệm thu chính thức là Chủ nhiệm chốt versionCode và nơi lưu báo cáo này.
