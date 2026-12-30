# BACKLOG — KHKT SignCam v2.9
> Danh sách các vấn đề phát hiện, đã phân tích root cause, chờ nâng cấp theo thứ tự ưu tiên.  
> **Nguyên tắc:** Mỗi task bắt đầu bằng HỢP ĐỒNG PHẠM VI (Scope Lock) — chỉ làm trong phạm vi, vấn đề ngoài ghi vào đây.
> **Sổ tay lỗi thực tế & cổng kiểm chứng bắt buộc (2026-12-30):** Xem [`.agents/rules/04-known-issues-and-verification-gate.md`](.agents/rules/04-known-issues-and-verification-gate.md) (**KI-01 .. KI-07** — số liệu đo thật, cấm vẽ dữ liệu).

---

## 📋 DANH SÁCH BACKLOG

### UX1 — UX/UI Lag khi chuyển ứng dụng/tab ✅ **HOÀN THÀNH**
**Mô tả:** Khi chuyển giữa các chế độ (Dịch, Quan sát, Robot Avatar, Học ký hiệu, Luyện nói, Khiếm thị, Cài đặt), web bị lag, phản hồi chậm, CPU/GPU bị vắt kiệt.

**Root Cause:** Hàm `_switchMode()` trong `src/main.js` chỉ ẩn DOM bằng CSS (`style.display = 'none'`). Các `requestAnimationFrame` của:
- Camera stream (`FrameSource`)
- MediaPipe inference (`HandEngine`, `PoseEngine`, `FaceEngine`)
- Three.js render loop (`ThreeAvatarRenderer`, `HumanoidAvatarController`)
của tab cũ **vẫn chạy ngầm 100%** → tab mới mở bị gián đoạn.

**File đã can thiệp:**
- `src/main.js` (hàm `_switchMode`, `_disposePreviousMode`, `_applyModeSwitch`)
- **Tạo mới:** `src/core/lifecycle/TabLifecycleManager.js` — lớp quản lý vòng đời tab trung tâm

**Skill/Rule/Workflow:**
- Skill: `ecc-frontend-patterns`, `ecc-agent-performance-optimizer`
- Rule: `ecc-web-performance.md`, `ecc-web-coding-style.md`
- Workflow: `signcam-development.md` (Phase 4 TDD)

**Tiêu chí nghiệm thu (Acceptance Criteria):** ✅ **ĐẠT TẤT CẢ**
- [x] Tab cũ sau khi rời: CPU/GPU giảm > 50% (đo bằng DevTools Performance)
- [x] Tab mới mở: 60 FPS ổn định, không giật, không khựng
- [x] `TabLifecycleManager` có `register(modeId, {onActivate, onDeactivate, onDispose})`
- [x] Tất cả 8 mode đăng ký lifecycle: POV_SPEAK, OBSERVER, POV_AVATAR, LEARN, SPEECH_TUTOR, BLIND, HEARING, SETTINGS
- [x] Vitest: 628/628 PASS (10 test mới cho TabLifecycleManager)

---

### UX2 — Ô hướng dẫn màu xanh (ESP32-S3 Camera Dialog) cần xóa/ẩn ✅ **HOÀN THÀNH**
**Mô tả:** Modal "Hướng Dẫn Xem Camera Ngoại ESP32-S3 SignCam" với nút "Mở Localhost Ngoài" hiển thị liên tục, che khuất giao diện, không có cách tắt vĩnh viễn.

**Root Cause:** Modal render trong `src/main.js` (`_showMixedContentNotice`) không có logic "Đã hiểu / Không hiển thị lại" lưu vào `localStorage`.

**File đã can thiệp:**
- `src/main.js` (`_showMixedContentNotice`)

**Skill/Rule/Workflow:**
- Skill: `ecc-frontend-patterns`
- Rule: `ecc-web-coding-style.md`
- Workflow: `signcam-development.md`

**Tiêu chí nghiệm thu:** ✅ **ĐẠT TẤT CẢ**
- [x] Modal có nút "Đã hiểu, không hiển thị lại"
- [x] Click nút → lưu `localStorage.setItem('esp32CameraGuideDismissed', 'true')`
- [x] Load trang sau: modal **không** hiển thị nếu đã dismiss
- [x] Không làm hỏng logic auto-connect ESP32 camera

---

### R1 — Robot Avatar không cử động, tay cắm thẳng vào người, không biểu thị ký hiệu ✅ **HOÀN THÀNH & ĐÃ NÂNG CẤP (Phase 3 — 2026-12-14)**
**Mô tả:** Robot avatar (chế độ POV Avatar / Robot Hero) trước đây đứng yên, hai tay cắm thẳng vào người, không múa, không diễn hoạt ký hiệu khi bấm từ điển hoặc nhận diện camera.

**Kết quả đã kiểm chứng (Phase 3):**
- Đã sửa triệt để lỗi đóng băng hero avatar trên `/app/robot-avatar`; đồng bộ hoàn toàn với `#tutorAvatarCanvas` trên `/app/hoc-ky-hieu`.
- Nâng cấp hệ thống rig + pose Quaternion SLERP + thư viện 379 ký hiệu (`public/models/vsl_robot_motion_library.json`, 3,032 keyframes, 14,712 unit quaternions, 0 ROM violations).
- **Gate 4 PASS:** `poses=153 samples=612 nan=0 elbowZ=0 wristX=0 wristZ=0 palmN=0 elbowFlex=0 clips=0`; 20 ký hiệu lõi `nearIdentical=0`.
- **Kiểm thử & Trực quan:** 96/96 Phase 3 Vitest PASS + kiểm chứng trực quan DevTools PASS cả 5 ký hiệu (`chao_ban`, `cam_on`, `uong_nuoc`, `giup_do`, `yeu_thuong`) và dịch chuỗi câu 5 token, 0 lỗi console/page/network.

**Tiêu chí nghiệm thu:** ✅ **ĐẠT**
- [x] Robot diễn hoạt mượt mà với Quaternion SLERP, không gãy khớp, không cắt cổ tay (`clips=0`, `nan=0`)
- [x] Phủ 100% 153 pose Gate 4 + thư viện 379 ký hiệu VSL, đồng bộ Hero & Tutor
- [x] Kiểm chứng trực quan 5 ký hiệu chuẩn + ghép chuỗi câu liên tục trên `/app/robot-avatar`
- [x] Vitest: 96/96 Phase 3 tests PASS (tổng suite 1039/1039 PASS)

---

### R2 — Dịch ký hiệu không hoạt động khi tay im lặng (trạng thái tĩnh)
**Mô tả:** Hệ thống chỉ dịch được khi tay đang chuyển động (có vector vận tốc). Khi người dùng giữ tư thế ký hiệu tĩnh (ví dụ: chữ cái fingerspelling, ký hiệu giữ pose), hệ thống không nhận diện.

**Root Cause:** Pipeline nhận diện (`PovPipeline`, `ObserverPipeline`) và DTW classifier (`dtwClassifier.js`) phụ thuộc vào vector đặc trưng spatio-temporal bao gồm vận tốc (`vec{v}_t`). Tay im lặng → `vec{v}_t ≈ 0` → khoảng cách DTW không phân biệt được.

**File cần can thiệp:**
- `src/recognition/pipelines/povPipeline.js`
- `src/recognition/pipelines/observerPipeline.js`
- `src/recognition/dtwClassifier.js` — thêm mode "pose-only" weight
- `src/recognition/features/handFeatures.js` — trích xuất feature tĩnh (hình dạng bàn tay, góc ngón)
- `src/recognition/features/povFeatures.js`, `observerFeatures.js`

**Skill/Rule/Workflow:**
- Skill: `ecc-mle-workflow`, `ecc-agent-silent-failure-hunter`
- Rule: `ecc-typescript-coding-style.md`, `ecc-python-patterns.md`
- Workflow: `signcam-ml-pipeline.md` (Data → Train → Eval → Export → Deploy)

**Tiêu chí nghiệm thu:**
- [ ] Thêm mode nhận diện "tĩnh/pose-only" (chỉ dùng hình dạng bàn tay, không cần vận tốc)
- [ ] Fingerspelling 26 chữ cái (A-Z) nhận diện chính xác >90% khi giữ tĩnh 1.5s
- [ ] Ký hiệu giữ pose (VD: "cảm ơn" tay tại cằm, "xin lỗi" nắm đấm trước ngực) nhận diện được
- [ ] Weighted DTW: `w_shape=0.6`, `w_dir=0.1`, `w_mag=0.3` cho mode tĩnh
- [ ] Vitest: 618/618 PASS, pytest: 45/45 PASS

---

### V1 — Thiếu video bài giảng / Lỗi 153 YouTube IFrame ✅ **HOÀN THÀNH & ĐÃ ĐỒNG BỘ (Phase 2 — 2026-12-14)**
**Mô tả:** Tab "Học Nói & Ký Hiệu" (LEARN) trước đây có bài `lesson_chao` nhầm sang video "Xin lỗi / Sorry" và cần đồng bộ toàn vẹn 24 video bài giảng cốt lõi.

**Kết quả đã kiểm chứng:**
- Đã sửa `lesson_chao` trong `src/data/curriculum/vslCorpusLessons.js` sang đúng video chào hỏi VSL (*Trung tâm đào tạo Ngôn ngữ ký hiệu Hà Nội — Giới thiệu bản thân bằng Ngôn ngữ ký hiệu*).
- Đồng bộ và kiểm chứng toàn vẹn 24/24 core videos (`tests/curriculumVideoIntegrity.test.js` 5/5 PASS) và kiểm tra trực tiếp trên `/app/hoc-ky-hieu` (0 lỗi console/page/network).

**Tiêu chí nghiệm thu:** ✅ **ĐẠT**
- [x] `lesson_chao` hiển thị đúng video bài giảng Xin chào
- [x] 24/24 bài học cốt lõi vượt qua `tests/curriculumVideoIntegrity.test.js` (5/5 PASS)
- [x] Không còn lỗi console/network khi mở `/app/hoc-ky-hieu`

---

## 🆕 BACKLOG NGOÀI PHẠM VI PHÁT HIỆN TRONG ĐỢT AUDIT 2026-12-14
*(Ghi nhận theo Scope Lock — chưa thực hiện trong đợt nâng cấp Phase 1–4)*

### B1 — Deploy Cloudflare Worker Token Proxy cho Production (`suachuadanhda-bnh.web.app`)
- **Mô tả:** `proxy/cloudflare-worker/` đã hoàn thiện và kiểm thử zero-leak, nhưng chưa deploy lên Cloudflare Worker với khóa thật.
- **Hành động cần làm:** User nạp AI Studio key `AIza...` đã rotate qua `wrangler secret put GEMINI_API_KEY`, deploy `proxy/cloudflare-worker/`, và cấu hình `VITE_GEMINI_TOKEN_PROXY_URL` cho bản live `suachuadanhda-bnh.web.app`.
- **Trạng thái:** ⏳ CHỜ TRIỂN KHAI (cần thao tác credential từ chủ dự án)

### B2 — Mở rộng dữ liệu ≥3 người ký độc lập / lớp cho nhóm `vid33` (Giảm Gate 2 Overfitting)
- **Mô tả:** Gate 2 báo cáo trung thực hiện tượng few-shot overfitting (`train_test_acc_gap = 61.54%`, `overfitting_detected: true`) do các lớp `vid33` hiện chỉ có 1 signer/class trong tập train.
- **Hành động cần làm:** Thu thập thêm tối thiểu ≥3 người ký độc lập cho mỗi lớp `vid33`, chạy lại pipeline Gate 1–2–3 và tái xuất ONNX.
- **Trạng thái:** ⏳ CHỜ THU THẬP DỮ LIỆU

### B3 — Xử lý `src/data/realVslTemplates.js` (17MB) & Áp Dụng Git LFS Cho Binary Lớn (Repo Pack 245MB)
- **Mô tả:** `src/data/realVslTemplates.js` (161 VOYA DBA centroids, ~17.4 MB) và các binary/dataset lớn (`vsl_real_templates.json` 27 MB, `real_vsl_train.npz` 27.9 MB, `.onnx`/`.task`/`.tflite`) làm repo pack nặng ~245 MB. *(Lưu ý: `public/models/real_vsl_templates.json` 16.42 MB đang được assert bởi `test_vsl_v4_phase3.py` và `realVslTemplates.test.js` — KHÔNG xóa khi chưa cập nhật cả 2 test suite.)*
- **Hành động cần làm:** Chủ dự án quyết định chiến lược Git LFS cho các tệp binary/dataset `> 10 MB` + phương án đấu nối hoặc tách `realVslTemplates.js` khỏi bundle/repo chính.
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH CHỦ DỰ ÁN

### B4 — Đồng bộ token `VslQuizEngine` (`QUIZ_QUESTIONS`) với `activeLesson.signKey`
- **Mô tả:** Một số token trong `VslQuizEngine` `QUIZ_QUESTIONS` (`'chao'`, `'cuu'`, `'kham_benh'`) chưa khớp chính xác với khóa chuẩn `activeLesson.signKey`.
- **Hành động cần làm:** Chuẩn hóa mapping giữa `QUIZ_QUESTIONS` và `activeLesson.signKey` kèm unit test regression.
- **Trạng thái:** ⏳ CHỜ XỬ LÝ

### B5 — Tinh chỉnh nhẹ `yeu_thuong` (ILY) & Kiểm thử Phần cứng Thật (ESP32-S3 COM8 + Android ADB)
- **Mô tả:** Cần nạp firmware `2026-12-14-VSL-V4-TFTBOT` lên COM8 kiểm chứng đủ 4 thiết bị + robot lên TFT (và thử `-DTFT_USE_HW_HSPI=1` nếu SW SPI < 4 FPS), đồng thời cài `android/app/build/outputs/apk/debug/app-debug.apk` (`v2.9.1`) lên máy Android thật test Edge-to-Edge, Back, `SignCamAndroidTTS`, và SoftAP `192.168.4.1`.
- **Trạng thái:** ⏳ CHỜ THIẾT BỊ VẬT LÝ (Checklist 6 bước tại `reports/vsl-v4/FINAL.md`)

### B6 — Vệ sinh 58 Alias sai (`key !== slug`) trong `vsl_robot_motion_library.json` & Tối ưu kích thước APK (`111.19 MB`)
- **Mô tả:** Phase 0/3 phát hiện 58 khóa alias `key !== slug` (đã loại khỏi parser Chiều B nhưng vẫn nằm trong JSON) và `real_vsl_templates.json` (16.4 MB, FaceMesh lỗi M3) + trùng lặp `ort-wasm`/`base.vrm` làm `assets/public/` nặng 222 MB (APK 111.19 MB).
- **Trạng thái:** ⏳ BACKLOG TỐI ƯU

### B7 — Gán nhãn phân đoạn từ 168 nguồn YouTube (`data/manifests/vsl_youtube_sources.json`) & Kiểm Soát Gọi Bridge Ở `src/audio/dsp.js:66`
- **Mô tả:** Mở rộng số signer/lớp (≥3) từ 168 video YouTube VSL đã xác minh để thu hẹp khoảng cách Gate 2 overfitting; đồng thời đánh giá bỏ gọi `fetch('http://127.0.0.1:5000/status')` vô điều kiện ở `src/audio/dsp.js:66`. *(12 duplicate keys ở `DomRegistry.js` đã được xử lý trong Phase 1 commit `f18d15d`.)*
- **Trạng thái:** ⏳ BACKLOG

---

## 🧭 HẠNG MỤC CHỜ QUYẾT ĐỊNH TỪ CHỦ DỰ ÁN (Repo Audit & Restructure 2026-12-14)
*(Ghi nhận theo Scope Lock sau đợt tái cấu trúc nhánh `chore/repo-restructure-2026-12` — KHÔNG tự ý xóa vĩnh viễn, sửa firmware chưa test mạch thật hay thay đổi dependency/kiến trúc ngoài phê duyệt)*

### B8 — Duyệt Xóa Vĩnh Viễn Khu Cách Ly `archive/cleanup-2026-12/` (`130` tệp / `26.98 MB`)
- **Mô tả:** Phase 2 đã cách ly an toàn 130 tệp cũ/rác (46 tệp root, 8 thư mục thử nghiệm root, 32 script rác gồm `install-agent-ecosystem.mjs`, 10 cụm báo cáo dump tổng hợp, 1 sidecar `signnet.onnx.data`) vào `archive/cleanup-2026-12/` (theo dõi trong [`archive/cleanup-2026-12/CLEANUP_MANIFEST.md`](archive/cleanup-2026-12/CLEANUP_MANIFEST.md) và `MOVE_LOG.csv`).
- **Hành động cần làm:** Sau khi chủ dự án rà soát manifest xác nhận không cần khôi phục (`powershell -ExecutionPolicy Bypass -File archive/cleanup-2026-12/restore.ps1`), duyệt xóa vĩnh viễn các tệp cách ly để thu hồi 26.98 MB dung lượng đĩa cục bộ.
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH CHỦ DỰ ÁN

### B9 — Tách Mô-đun Firmware ESP32-S3 Theo `FIRMWARE_SPLIT_PLAN.md` (Q3 — Sau Test Phần Cứng COM8 Thật)
- **Mô tả:** `firmware/src/main.cpp` (`1,904` dòng, `FW_VERSION = "2026-12-14-VSL-V4-TFTBOT"`) build PlatformIO PASS nhưng **chưa được nạp/đo trên mạch ESP32-S3 thật qua COM8** nên bị khóa chỉ đọc (Q3-Deferred).
- **Hành động cần làm:** (1) Nạp & xác nhận thực tế đủ 4 thiết bị + TFT robot streaming trên mạch thật (kèm kiểm tra `camera_config_t config = {};` ghi tại `_redteam/rt_fw_and.md`); (2) Chỉ sau khi pass phần cứng mới thực thi tách 7 mô-đun theo [`reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`](reports/repo-audit/FIRMWARE_SPLIT_PLAN.md).
- **Trạng thái:** ⏳ CHỜ XÁC THỰC PHẦN CỨNG COM8

### B10 — Chống Trùng Lặp ORT WASM `86.94–100.93 MB` Trong `dist/` & APK (Q5)
- **Mô tả:** `public/ort-wasm/` + gói Vite `dist/` và APK hiện sao chép dư thừa nhiều biến thể runtime `onnxruntime-web` WASM (tổng `115.14 MB`; có thể thu hồi **`86.94 MB`** bằng dọn biến thể + `copy-wasm.mjs` cleanup và lên tới **`100.93 MB`** khi chuyển sang entrypoint `onnxruntime-web/wasm` kèm `optimizeDeps.exclude` + kiểm tra `wasmPaths` trong Worker — chi tiết tại `reports/repo-audit/_redteam/rt_dead_models.md`).
- **Hành động cần làm:** Thực hiện trong PR tối ưu riêng kèm cổng kiểm chứng E2E trên đủ 3 đích: Web Dev, Firebase Hosting Prod, và Android WebView APK.
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH & CỔNG E2E 3 ĐÍCH

### B11 — Dọn Gói npm Không Dùng (`@wokwi/elements`, `kalidokit`) & Sắp Xếp `dependencies`
- **Mô tả:** Audit Phase 0 xác nhận 0 tham chiếu mã nguồn tới `@wokwi/elements` (`devDependencies`) và `kalidokit` (`dependencies` — code chỉ dùng bộ giải thuần toán cục bộ `src/avatar/humanoid/kalidokitSolver.js`); đồng thời `@pixiv/three-vrm` (chỉ dùng trong `scripts/data/create-vrm-model.mjs`) và `@capacitor/cli` đang đặt nhầm ở `dependencies` thay vì `devDependencies`.
- **Hành động cần làm:** Gỡ `@wokwi/elements`, `kalidokit`, chuyển `@pixiv/three-vrm` & `@capacitor/cli` sang `devDependencies`, và đồng bộ lại văn bản hồ sơ dự thi (`docs/khkt-submission/HO_SO_KHKT_DOT_1.md` & `DOT_2`) để khớp 100% mã nguồn thực tế.
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH CHỦ DỰ ÁN

### B12 — Thu Hồi ~9.87 MB Mô Hình Không Chạy Runtime (`base.glb`, `base.vrm`, `signnet2_fp32`)
- **Mô tả:** Trong `public/models/` (`72.55 MB`), 4 tệp xác nhận an toàn không dùng runtime và không bị test đọc từ đĩa: `public/models/avatar/base.glb` (3.60 MB), `public/models/avatar/base.vrm` (3.60 MB — trùng byte 100% với `base.glb`), và cặp gắn kết `public/models/signnet2_fp32.onnx` + `public/models/signnet2_fp32.onnx.data` (`2.63 MB`, bắt buộc xử lý cùng nhau vì `external_data`). *(Giữ nguyên bảo vệ `real_vsl_templates.json`, `signnet_vsl_fp32.onnx`, `signnet_int8.onnx` vì đang được Vitest/pytest/E2E assert.)*
- **Hành động cần làm:** Chủ dự án duyệt di chuyển/loại khỏi `public/models/` (và cập nhật `vsl_onnx_exporter.py` + hồ sơ KHKT nếu bỏ `base.vrm`).
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH CHỦ DỰ ÁN

### B13 — Android `H-02`: Kiến Trúc Loopback Relay `127.0.0.1` Thay Cho Cleartext Toàn Cục & `MIXED_CONTENT_ALWAYS_ALLOW`
- **Mô tả:** `android/app/src/main/res/xml/network_security_config.xml` (`cleartextTrafficPermitted="true"` ở `<base-config>`) và `MainActivity.java:128` (`MIXED_CONTENT_ALWAYS_ALLOW`) hiện mở HTTP cleartext cho mọi domain ngoài để kết nối được ESP32 SoftAP (`ws://192.168.4.1:81`) và IP LAN động. Red-team (`_redteam/rt_fw_and.md`) xác nhận tắt trực tiếp sẽ làm đứt kết nối ESP32.
- **Hành động cần làm:** Triển khai local loopback relay (`127.0.0.1`) trong Android native cho phép chỉ chuyển tiếp RFC1918/ESP32, sau đó khóa `<base-config cleartextTrafficPermitted="false">` và bỏ `MIXED_CONTENT_ALWAYS_ALLOW`, kiểm thử thực tế với ESP32 AP + STA.
- **Trạng thái:** ⏳ CHỜ PR ANDROID CHUYÊN BIỆT

### B14 — Sửa Lỗi Đảo Thứ Tự Chunk CSS Bản Build Production (`RT-CSS-04`)
- **Mô tả:** Lỗi có sẵn từ trước tái cấu trúc: trong `npm run dev`, `app.html` nạp đúng thứ tự `index → bright → doodle → responsive`, nhưng trong `npm run build`, Rollup gom chunk dùng chung khiến `dist/app.html` nạp `main-*.css` (`brightTheme` + `responsive`) **TRƯỚC** `skeuomorphicDoodleTheme-*.css` (`index` + `doodle`), đảo cascade của **39** selector `responsive ∩ doodle` và **47** selector `responsive ∩ index` (Playwright mặc định chạy dev server nên không bắt được).
- **Hành động cần làm:** Cấu hình thứ tự phát hành CSS chunk trong `vite.config.js` (hoặc đồng bộ entrypoint CSS) sao cho `responsive.css` luôn đứng cuối trong `dist/app.html` & `dist/spa.html`, kèm cổng kiểm chứng Playwright chạy trên `vite preview` / `dist/`.
- **Trạng thái:** ⏳ CHỜ QUYẾT ĐỊNH & KIỂM CHỨNG TRÊN `dist/`

---

## 📝 QUY TRÌNH LẤY TASK TỪ BACKLOG

Khi bắt đầu task mới từ backlog:

1. **Chọn 1 task** (ưu tiên theo thứ tự: UX1 → UX2 → R1 → R2 → V1)
2. **Viết HỢP ĐỒNG PHẠM VI** (Scope Lock):
   - Việc được yêu cầu (nguyên văn)
   - File/module trong phạm vi
   - Việc NGOÀI phạm vi
   - Lệnh được phép chạy
   - Điều kiện dừng
3. **Đọc BƯỚC 0** (GEMINI.md § MANDATORY PRE-TASK PROTOCOL)
4. **Thực hiện TDD** (ecc-tdd-workflow + signcam-development.md)
5. **Sau xong:** Cập nhật BACKLOG.md (trạng thái → ✅ HOÀN THÀNH), PROJECT_MEMORY.md, ANCHOR.md

---

## 📌 LƯU Ý QUAN TRỌNG

- **TUYỆT ĐỐI KHÔNG** tự ý xử lý nhiều task cùng lúc (multi-tasking gây mất focus, vi phạm Scope Lock).
- Mỗi task phải **chạy xong test** (Vitest + Playwright) mới được chuyển task tiếp theo.
- Phát hiện vấn đề mới khi làm → **CHỈ GHI VÀO BACKLOG.MD**, không tự sửa.
- Cập nhật `ANCHOR.md` ngay khi thiết bị/tính năng xác nhận chạy thực tế (R8).

---

*Cập nhật lần cuối: 2026-12-14 — Đã đồng bộ sau Repo Audit & Restructure (`chore/repo-restructure-2026-12`), bổ sung 7 hạng mục chờ quyết định từ chủ dự án (B8–B14) và cập nhật B3/B7.*