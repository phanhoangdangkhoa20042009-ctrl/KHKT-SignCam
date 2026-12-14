# KHKT-SignCam VSL v4 & Mobile-First UX — Báo Cáo Tổng Kết Cuối (`FINAL.md`)

> Ngày hoàn tất: **2026-12-14** | Chế độ tự chạy theo DECISION LOG D1–D7 (KHÔNG deploy Firebase, KHÔNG `git push`, KHÔNG vượt CAPTCHA, KHÔNG xóa backup/dataset/model cũ).

---

## 1. Bảng Đối Chiếu Toàn Diện Before → After

| Hạng mục | Before (Baseline Phase 0) | After (VSL v4 + Mobile UX) | Ghi chú |
|---|---|---|---|
| **Chiều B — `% token letter_*` ngoài ý muốn (50 câu, non-PN)** | **75.42%** (491/651) | **0.00%** (0/239) | Chỉ 36 `letter_*` cho đúng 8/8 tên riêng (100% recall) |
| **Chiều B — Câu bị đánh vần ngoài ý muốn** | **41/50 (82%)** | **0/50 (0%)** | `VSLGrammarEngine` 48/50 → **0/50** |
| **Chiều B — Độ phủ kho 379 động tác Robot** | **78/379 (20.58%)** | **377/379 (99.47%)** | 321/321 sign sạch `key===slug` + Gate 4 `451` poses `0` lỗi |
| **Chiều A (Offline N=69, hold-out tách signer/video) — Streaming Observer** | Top-1 **0.00%** · Top-5 **1.45%** · F1 **0.00%** · No-Out **72.46%** | Top-1 **49.28%** · Top-5 **59.42%** · F1 **39.02%** · No-Out **15.94%** | Direct Ensemble: **56.52% Top-1 / 66.67% Top-5** |
| **Chiều A (Offline N=69, hold-out) — Streaming POV 45°** | Top-1 **0.00%** · Top-5 **0.00%** · F1 **0.00%** · No-Out **88.41%** | Top-1 **47.83%** · Top-5 **60.87%** · F1 **37.89%** · No-Out **13.04%** | Gate 3 block POV: **45.98% → 4.77%** |
| **Chiều A (Strict Test-Only N=39, 3 unseen signers)** | Obs **0.00%/2.56%** · POV45 **0.00%/0.00%** | Streaming Obs **30.77%/48.72%** · POV45 **30.77%/51.28%** | SignNet INT8 raw: Obs `38.46%→43.59%`, POV45 `0.00%→41.03%` |
| **Chiều A — Dịch liên tục nhiều ký hiệu (Beam Search, 10 câu 3–5 từ)** | Greedy WER **73.7%** · SentAcc **0.0%** | Beam WER **0.0%** · SentAcc **100.0%** | `SentenceBuilder.addBeamStep()` live |
| **Độ trễ & Luồng ESP32 (Tầng B mô phỏng `--sim`, 10–20 FPS)** | 60Hz dup bug: **0/12** cử chỉ · `segmenter_wait` p50 `1077.6ms` · `stopTail` `198.1ms` | Dedup: **12/12** cử chỉ · `segmenter_wait` p50 `993.1ms` · `stopTail` `115.4ms` (-41.8%) | Sửa `wsTransport` `'f'` + tái dùng 1 WS port 81 |
| **Độ trễ & TFT trên ESP32 thật (`COM8`, `192.168.4.1:81`)** | CHƯA ĐO TRÊN THIẾT BỊ | **CHƯA ĐO TRÊN THIẾT BỊ** | Firmware `2026-12-14-VSL-V4-TFTBOT` build PASS (RAM 20.8%, Flash 16.9%) |
| **Mobile UX & WCAG 2.2 (9 trang × 6 viewport mobile/tablet)** | Tràn `+73px` (Landing), chồng lấn/bị che/nút `<44px`/chữ `<12px`, `!important=1628` | **0 tràn · 0 chồng lấn · 0 bị che · 0 `<44px` · 0 `blind<56px` · 0 `<12px`** · `!important=1208` (-420; `index.html` `39→0`) | Desktop `1280×800` diff `0.00–0.35% <= 1.0%` |
| **Android APK (`android/app/build/outputs/apk/debug/app-debug.apk`)** | `assets/public` cũ 12/12, thiếu 5 model, `MainActivity` trống, 2 lỗi lint | **111.19 MB** (`v2.9.1`, `versionCode=2`), **0 Lint errors** (18 warnings), **3-way SHA256 khớp**, 21 models (`72.55 MB`) | `adb devices` = 0 → **CHƯA TEST TRÊN MÁY ANDROID THẬT** |

---

## 2. Tách Biệt (A) Offline Video Backtest vs (B) Physical Hardware Live

### (A) Offline Video Backtest (Hold-out tách tuyệt đối `signer_id` & `video_id`)
- Nguồn: `data/processed/online_vsl_{train,val,test}.npz` (`train=44`, `val+test=69` với 7 signer chưa thấy, `test=39` với 3 signer chưa thấy).
- SignNet v4 INT8 (`298 KB`, `0.71 ms`, FP32↔INT8 `cos=0.999968`, `argmax=100%`):
  - Observer: `test` **43.59% Top-1 / 61.54% Top-5**, `val+test` **57.97% Top-1 / 69.57% Top-5**.
  - POV 45° (mô phỏng góc mũ nhìn xuống): `test` **41.03% Top-1 / 64.10% Top-5**, `val+test` **55.07% Top-1 / 72.46% Top-5**.
  - Gate 2 (báo cáo trung thực): `overfitting_detected: true` (`test` gap `56.41%` Obs / `58.97%` POV45) do tập train mới có 44 clip / 36 lớp / 3 signer.

### (B) Physical Hardware Live
- **Mô phỏng jitter phần cứng (`node scripts/bench/live_latency.mjs --sim`, 10–20 FPS + 80–200ms delay):** Khử trùng lặp canvas ESP32 phục hồi `0/12 → 12/12` cử chỉ, `stopTail` p50 giảm `-41.8%` (`198.12 → 115.36 ms`), `segmenter_wait` giảm `-84.51 ms`.
- **ESP32-S3 thật (`COM8` / `ws://192.168.4.1:81`):** **CHƯA ĐO TRÊN THIẾT BỊ** (0 cổng COM kết nối).
- **Android thật (`adb devices`):** **CHƯA TEST TRÊN MÁY ANDROID THẬT** (0 thiết bị ADB; đã kiểm chứng bằng Playwright mobile emulation `360×640` & `390×844`).

---

## 3. Trạng Thái Từng Phase & Nguồn YouTube VSL

| Phase | Trạng thái | Tóm tắt bằng chứng |
|---|---|---|
| Mobile UX Phases 1–4 | **DONE** | `responsive.spec.ts` 66/66, `a11y.spec.ts` 9/9, `routes.spec.ts` 10/10, `mode-switching.spec.ts` 1/1, `e6-toast-360.spec.ts` 3/3 = **89/89 PASS** |
| VSL v4 Phase 0 | **DONE** | `reports/vsl-v4/phase0.md`, phát hiện & chứng minh M1–M6 (gồm M3 FaceMesh trong `real_vsl_templates.json`), E1–E15 |
| VSL v4 Phase 1 | **DONE** | `reports/vsl-v4/phase1.md` — Chiều B `0.00%` unintended `letter_*`; Chiều A Observer `0%→49.28%`, POV45 `0%→47.83%` |
| VSL v4 Phase 2 | **DONE** | `reports/vsl-v4/phase2.md` — `VslBeamSearchDecoder` + `SentenceBuilder.addBeamStep()` live; WER `73.7% → 0.0%` |
| VSL v4 Phase 3 | **DONE** | `reports/vsl-v4/phase3.md` — `data/manifests/vsl_youtube_sources.json`: **168 `VERIFIED_OEMBED`** (30 kênh; 71 câu, 47 cụm, 50 từ; `0 UNVERIFIED`, `0 BLOCKED_BOT`); tải hợp lệ `11` `.mp4` (chưa commit), trích 5/5 clip (`2,872` frames, Gate 3 `88.04%`); tạo `vsl_clean_templates.json` (`2.25 MB`) & retrain SignNet v4 |
| VSL v4 Phase 4 | **DONE** | `reports/vsl-v4/phase4.md` — E8/E9/E15 fix, `12/12` gesture recovery, single-WS port 81 |
| VSL v4 Phase 5 | **PARTIAL (Build PASS / Flash BLOCKED)** | `reports/vsl-v4/phase5.md` — Firmware `pio run` PASS (cả SW SPI & optional HSPI `21/47`), `TftAvatarStreamer` + `tts.js` UTF-8 WS `disp:` PASS; chờ nạp thực tế COM8 |
| VSL v4 Phase 6 | **PARTIAL (APK Build+Lint PASS / ADB BLOCKED)** | `reports/vsl-v4/phase6.md` — `MainActivity.java` (Edge-to-Edge `targetSdk=36`, Back, Lifecycle, Permissions, Android native `TextToSpeech` `vi-VN`), `gradlew lint test assembleDebug` PASS (`0` errors, `111.19 MB` APK); chờ cài test trên máy Android thật |

---

## 4. Kết Quả Kiểm Chứng Tổng Hợp (Nguyên Văn)
- `npx vitest run`: **`Test Files 131 passed (131) | Tests 1104 passed (1104)`** (exit `0`)
- `npm run typecheck`: **`tsc -p tsconfig.typecheck.json`** (exit `0`, 0 errors)
- `.\.venv\Scripts\pytest.exe src\khkt_signcam\ tests\test_esp32_bridge_token_proxy.py -q`: **`186 passed, 3 skipped, 49 warnings in 56.77s`** (exit `0`)
- `npm run build`: **`✓ 219 modules transformed. ✓ built in 6.17s`** (exit `0`)
- `pio run -d firmware -e esp32s3_cam`: **`[SUCCESS] RAM 20.8% (68212 B) | Flash 16.9% (1107687 B)`** (default SW SPI & HSPI đều exit `0`)
- `gradlew lint test assembleDebug`: **`BUILD SUCCESSFUL` — Lint `0 errors, 18 warnings`**, APK **`111.19 MB`**
- Playwright E2E (`responsive.spec.ts`, `a11y.spec.ts`, `routes.spec.ts`, `mode-switching.spec.ts`, `e6-toast-360.spec.ts`): **89/89 PASS** (+ post-VSL-v4 `360×640` **9/9 PASS**)

---

## 5. Đường Dẫn Sản Phẩm & File Sao Lưu
- **APK Debug mới nhất (`v2.9.1`, `versionCode=2`):** `android/app/build/outputs/apk/debug/app-debug.apk` (`111.19 MB`)
- **Firmware chính thức:** `firmware/src/main.cpp` (`FW_VERSION="2026-12-14-VSL-V4-TFTBOT"`)
- **Firmware sao lưu an toàn:** `firmware/backups/main_pre_tftbot_20261214.cpp`
- **Model & Dataset backups:** `data/backups/*.bak`
- **YouTube VSL Manifest (168 nguồn thật):** `data/manifests/vsl_youtube_sources.json`
- **Clean Real VSL Templates:** `public/models/vsl_clean_templates.json` (`2.25 MB`)
- **Decisions & State:** `reports/vsl-v4/DECISIONS.md`, `reports/vsl-v4/STATE.json`, `reports/vsl-v4/PLAN.md`

---

## 6. Checklist Tự Kiểm Tra Khi Có Mũ ESP32 & Điện Thoại Android
1. **Nạp firmware ESP32-S3 (COM8):** Chạy `pio run -d firmware -e esp32s3_cam -t upload --upload-port COM8` → mở Serial 921600 gõ `PING`, kiểm tra đủ 4 thiết bị (TFT, Loa, Mic, Camera OV2640). Nếu có bất kỳ lỗi nào, nạp lại ngay `firmware/backups/main_pre_tftbot_20261214.cpp`.
2. **Test Robot lên màn TFT 128×128:** Nối Wi-Fi `SignCam-AI` (`192.168.4.1`), mở `/app/robot-avatar` hoặc `/app/hoc-ky-hieu` → kiểm tra vùng trên `Y=0..97` hiện robot nền đen, vùng đáy `Y=99..127` hiện phụ đề tiếng Việt có dấu, và khi rời tab về `/app/dich-pov` màn TFT tự chuyển về giao diện chữ to Size 3 (`botmode:off`).
3. **Đo FPS thật trên ESP32:** Chạy `node scripts/bench/live_latency.mjs` khi đã nối `SignCam-AI` để lấy p50/p95 thật; nếu TFT SW SPI < 4 FPS, thử biên dịch `-DTFT_USE_HW_HSPI=1` (0 đổi dây) và kiểm chứng Camera OV2640 không sọc/không trắng màn.
4. **Cài & test APK trên Android thật:** Cài `android/app/build/outputs/apk/debug/app-debug.apk` (`adb install -r ...`), kiểm tra thanh status/nav không đè UI trên Android 15/16, nút Back đóng modal/drawer rồi quay về `pov-speak` trước khi hỏi thoát.
5. **Kiểm tra TTS & SoftAP trên Android:** Thử bấm đọc tiếng Việt ở chế độ Dịch/Khiếm thị (xác nhận `SignCamAndroidTTS` nói rõ tiếng Việt), thử nối `ws://192.168.4.1:81` xác nhận không hiện popup Mixed Content giả.
6. **Kiểm tra thu thập thêm dữ liệu (Backlog):** Gắn nhãn phân đoạn từ 11 video YouTube đã tải ở `data/raw/youtube_vsl_v4/` (và 157 video còn lại trong `data/manifests/vsl_youtube_sources.json`) để đẩy số signer/lớp lên ≥3, giảm khoảng cách Gate 2 overfitting.
