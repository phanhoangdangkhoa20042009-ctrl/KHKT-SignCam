# Phase 0 — Audit, Feature Schema Parity & Baseline Measurement

> Tổng hợp bằng chứng đo thật từ 4 worker Phase 0 (`p0_parity.md`, `p0_dirb.md`, `p0_dira.md`, `p0_hw_fw_android.md`). Không chỉnh sửa file mã nguồn trong Phase 0.

## 1. Xác minh bằng chứng E1–E15
- **E1–E5 (Chiều A):** Xem chi tiết tại `reports/vsl-v4/p0_parity.md`.
  - `defaultDataset.js`: 93 nhãn (40 chữ cái/số = 43.0%), 465 mẫu tổng hợp POV nạp vào cả `dataset_pov` lẫn `dataset_observer` (`main.js:65-66`, `datasetStore.js:14-53`).
  - `realVslTemplates.js` có 0 import; `real_vsl_templates.json` (17.2 MB, 161 lớp) và `signnet_int8.onnx` bị **lỗi cắt nhầm lát FaceMesh vào vùng tay `[20..161]`** (`download_real_vsl.py:198-209`, **M3 BLOCKER** — KHÔNG được nối vào live nếu chưa xây lại từ tay MediaPipe sạch).
  - `signnet_vsl_int8.onnx` + `signnet_vsl_manifest.json` (36 lớp, `observer_162`, v2.0.0-leakfree) sạch nhưng có **0 caller** (`M4`); runtime đang nạp `signnet_int8.onnx` bị hỏng (`lazySubsystemLoader.js:21`, `signNetInference.js:114-115`).
  - `VslBeamSearchDecoder` + `SentenceBuilder.addBeamStep` (`sentenceBuilder.js:749-760`) có **0 live caller**.
- **E6–E7 (Chiều B):** Xem chi tiết tại `reports/vsl-v4/p0_dirb.md`.
  - `VSLGrammarEngine` và `reorderToVslGloss` không được gọi ở runtime (`modeOrchestrator.js:193,226,242`, `AvatarHeroController.js:456`).
  - Chỉ **78/379 (20.58%)** sign trong `vsl_robot_motion_library.json` có đường gọi (**301/379 bị bỏ phí**); phát hiện thêm **58/379** khóa alias sai (`key !== slug`) và lỗi off-by-one `sentenceStartPositions` + xóa nhầm từ `'nay'`/`'hay'`/`'phải'`.
- **E8–E15 (Độ trễ, Firmware, Android):** Xem chi tiết tại `reports/vsl-v4/p0_hw_fw_android.md`.
  - **E8:** `inferenceLoopController.js:133-140` không khử trùng lặp frame `CANVAS` (ESP32), khiến `MotionSegmenter` đánh rớt **12/12 cử chỉ** ở 10–16 FPS (`emitted=0/12`, `droppedShort=12`; khử trùng lặp phục hồi **12/12**). `wsTransport.js:24-45` + `deviceHub.js:70-97` mở WS thứ 2 kéo `'f'` liên tục.
  - **E9:** `segmenter.js` clamp `frameDt <= 66ms`, `povPipeline.js` yêu cầu tới 16 frame early-trigger (=1.6s ở 10 FPS), `oneEuroFilter.ts` chịu biến động `dt` 9×.
  - **E10–E12:** `firmware/src/main.cpp:1113-1126` & `:1140` cùng gọi `g_ws_server.loop()` trên cả Core 0 và Core 1 không mutex; chưa có `WStype_BIN`; `tts.js:722-741` xóa dấu tiếng Việt và gửi HTTP `/display` không URL-decode.
  - **E13–E15:** `capacitor.config.json` thiếu `android.allowMixedContent: true`; `MainActivity.java` 5 dòng trống; `targetSdk=36` chưa xử lý Edge-to-Edge `WindowInsets`; `AndroidManifest.xml` thiếu `maxSdkVersion="30"` cho `BLUETOOTH`/`BLUETOOTH_ADMIN`; `assets/public/` cũ (12/12, thiếu 5 model mới, 216.07 MB).

## 2. Feature Schema Parity (162-dim)
- JS `extractObserverFrameVector()` vs Python `video_landmark_extractor.build_frame_vectors()`: **BIT-EXACT (`0.000e+0`)** trên `both`, `right_only`, `no_hands`.
- **6 lệch cần sửa (M1–M6):**
  - **M1:** `observerFeatures.js:87-91,101-104` tự gương `left_only → right` ngay cả khi `isLeftHanded=false` (làm tụt ONNX `-2.56%`, đổi `12.82%` argmax).
  - **M2:** `povFeatures.js` xuất cánh tay ảo `[0..19]` không tương thích SignNet Observer (`viewpointTransform.js` có 0 caller; Top-1 sụp `50.72% → 0.00%`).
  - **M3:** `real_vsl_templates.json` & `signnet_int8.onnx` hỏng lát tay `[20..161]` (chứa FaceMesh).
  - **M4:** Runtime nạp `signnet_int8.onnx` thay vì `signnet_vsl_int8.onnx`.
  - **M5:** `observerPipeline.js:22` thiếu `featureLayout: 'observer'` trên DTW (đọc vai cố định làm vận tốc) và `dataset_observer` dùng 465 mẫu POV giả.
  - **M6:** Khác biệt gán L/R giữa `primarySignerTracker.js` và Python `video_landmark_extractor.py`.

## 3. Baseline Đo Thực Tế (Trước Khi Sửa)
| Hạng mục | Chỉ số đo được | Ghi chú |
|---|---|---|
| **Chiều B (50 câu — `vsl_sentences_50.json`)** | `letter_*`: **76.71%** (527/687); Unintended non-PN: **75.42%** (491/651); Câu có đánh vần ngoài ý muốn: **41/50 (82%)**; Motion lib phủ: **50/379 (13.19%)** | Live `parseVietnameseToSignGloss` |
| **Chiều A — Observer (`val+test` N=69, signer/video disjoint)** | Top-1: **0.00%**, Top-5: **1.45%**, Macro-F1: **0.00%**, No-Output: **72.46%** (50/69), 1-Char: **0.00%** | `test-only N=39`: Top-1 0.00%, Top-5 2.56% |
| **Chiều A — POV (`val+test` N=69, simulated 45°)** | Top-1: **0.00%**, Top-5: **0.00%**, Macro-F1: **0.00%**, No-Output: **88.41%** (61/69), 1-Char: **0.00%** | Gate 3 chặn 45.98% frame POV |
| **Phần cứng & Độ trễ (Live ESP32)** | **CHƯA ĐO TRÊN THIẾT BỊ** (0 COM ports, `ws://192.168.4.1:81` timeout 2s) | Toolchain sẵn sàng: `pio 6.2.0`, `Gradle 8.14.3 / JDK 21`, `adb` (0 devices) |
| **Độ trễ mô phỏng (`--sim`, 10–20 FPS + 80–200ms jitter)** | `e2e_frame` p50 `163.63ms` / p95 `218.10ms`, `tft_spi` p50 `191.05ms` / p95 `338.98ms`, `6.64 FPS`; `MotionSegmenter` 60Hz dup bug: **0/12 emitted** | Khử dup canvas → **12/12 emitted** |
