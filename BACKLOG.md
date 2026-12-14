# BACKLOG — KHKT SignCam v2.9
> Danh sách các vấn đề phát hiện, đã phân tích root cause, chờ nâng cấp theo thứ tự ưu tiên.  
> **Nguyên tắc:** Mỗi task bắt đầu bằng HỢP ĐỒNG PHẠM VI (Scope Lock) — chỉ làm trong phạm vi, vấn đề ngoài ghi vào đây.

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

### B3 — Xử lý `src/data/realVslTemplates.js` (17MB) & Dọn Repo Pack (245MB) bằng Git LFS
- **Mô tả:** `src/data/realVslTemplates.js` (161 VOYA DBA centroids, ~17MB) hiện chưa được nối vào `DatasetStore`, đồng thời repo pack đang nặng 245MB do các blob dataset lớn.
- **Hành động cần làm:** Đấu nối `src/data/realVslTemplates.js` vào `DatasetStore` (nếu dùng) hoặc dọn bỏ file không sử dụng + áp dụng Git LFS cleanup cho các file >10MB để thu gọn repo pack 245MB.
- **Trạng thái:** ⏳ CHỜ XỬ LÝ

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

### B7 — Gán nhãn phân đoạn từ 168 nguồn YouTube (`data/manifests/vsl_youtube_sources.json`) & Dọn `DomRegistry.js` / `dsp.js:66`
- **Mô tả:** Mở rộng số signer/lớp (≥3) từ 168 video YouTube VSL đã xác minh để thu hẹp khoảng cách Gate 2 overfitting; đồng thời dọn 12 duplicate keys ở `DomRegistry.js` và bỏ gọi `fetch('http://127.0.0.1:5000/status')` vô điều kiện ở `src/audio/dsp.js:66`.
- **Trạng thái:** ⏳ BACKLOG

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

*Cập nhật lần cuối: 2026-12-14 — Đã hoàn thành 4 nâng cấp cốt lõi (Phase 1–4), R1/V1 ✅, ghi nhận 5 hạng mục backlog ngoài phạm vi (B1–B5).*