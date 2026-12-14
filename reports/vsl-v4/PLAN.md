# KHKT-SignCam VSL v4 — Kế Hoạch Thực Thi Tự Động (Phases 0 → 6)

> **Chế độ:** Tự chạy không hỏi lại (Chủ nhiệm đã duyệt trước DECISION LOG D1–D6).
> **Nguyên tắc an toàn:** Không deploy Firebase, không `git push`, không vượt CAPTCHA, không xóa dataset/model/backup hiện có, luôn giữ PASS baseline Vitest/Typecheck/Pytest/Build.

## Lộ Trình Song Song (Multi-Wave Swarm)

- **Song song khóa sổ Mobile UX Phase 4:** `mob-p4-verifier` chạy bộ nghiệm thu Playwright Mobile UX (`responsive.spec.ts`, `a11y.spec.ts`, `mode-switching.spec.ts`, `routes.spec.ts`, `e6-toast-360.spec.ts`).
- **Phase 0 — Audit, Feature Parity & Baseline Measurement (Wave 1, đang chạy song song 4 worker):**
  - `v4-p0-parity`: Xác minh E1–E5 + kiểm chứng Feature Schema Parity 162 chiều (Python vs JS Observer/POV vs `real_vsl_templates.json` & SignNet ONNX).
  - `v4-p0-dirb`: Xác minh E6–E7 + tạo `tests/fixtures/vsl_sentences_50.json` + đo baseline Chiều B (`% token letter_*`, `% câu bị đánh vần`, độ phủ 379 sign).
  - `v4-p0-dira`: Đo baseline Chiều A Observer & POV trên hold-out tách signer/video cục bộ (`scripts/bench/vsl_dir_a_eval.mjs`).
  - `v4-p0-hw-fw-and`: Xác minh E8–E15 + probe COM8 / WS 192.168.4.1:81 / ADB / PlatformIO / Gradle + tạo `scripts/bench/live_latency.mjs`.
- **Phase 1 — Khai Thác Toàn Bộ Dữ Liệu Thật (Wave 2 song song):**
  - Chiều B: Nạp toàn bộ 379 sign từ `vsl_robot_motion_library.json` + biến thể đồng nghĩa + chuẩn hóa hư từ + tách câu phức/nhiều câu + giữ SLERP liên hoàn.
  - Chiều A: Sửa lệch 162 chiều (nếu có), nối 161 template thật (`real_vsl_templates.json`, lazy-load), ensemble SignNet + DTW, tách POV 30°–70° + sửa `QualityGate3` biên khung hình & ký hiệu tĩnh R2.
- **Phase 2 — Dịch Liên Tục Thành Câu (Chiều A):**
  - Nối `VslBeamSearchDecoder` qua `SentenceBuilder.addBeamStep()` trong `inferenceLoopController.js`, kết hợp N-gram + `VSLGrammarEngine` + `NonManualGrammar` để dịch nhiều từ/câu liên tục.
- **Phase 3 — Thu Thập ~100 Nguồn YouTube VSL & Huấn Luyện Lại:**
  - `v4-p3-yt-hunter-1` + `v4-p3-yt-hunter-2` đang thu thập & xác minh oEmbed song song (~100 nguồn thật → `data/manifests/vsl_youtube_sources.json`).
  - Trích landmark 3D qua `video_landmark_extractor.py` → Gate 3 → cập nhật `vsl_robot_motion_library.json` (Gate 4) & retrain SignNet (Observer + augmented POV 30°–70° + temporal jitter) → export ONNX FP32/INT8 → Gate 1 & Gate 2 trung thực.
- **Phase 4 — Tối Ưu Độ Trễ & Benchmark 2 Tầng (Offline vs Hardware/Replay):**
  - Latest-frame-only, sửa lỗi `wsTransport.js` gửi `'f'` sau tin nhắn text (E8), giảm tải main thread, rút ngắn `MotionSegmenter` + `OneEuroFilter` + early-trigger; đo tách biệt Tầng A vs Tầng B.
- **Phase 5 — Robot 3D Lên Màn Hình TFT ESP32-S3:**
  - Backup `firmware/src/main.cpp` → `firmware/backups/main_pre_tftbot_20261214.cpp`.
  - Sửa lỗi đa lõi E11 (bỏ `g_ws_server.loop()` ở Core 1, tăng stack Core 0 lên 8192), thêm `botmode:on|off` + `WStype_BIN` copy vào PSRAM double-buffer ở Core 0, Core 1 vẽ `Y=0..97` + phụ đề tiếng Việt có dấu `Y=98..127` + ack `bot:ack:<frameId>`.
  - Tạo `src/hardware/tftAvatarStreamer.js` tái dùng WS port 81, crop thân trên + 2 bàn tay nền `#000000`, RGB565 theo dải, backpressure + `TabLifecycleManager`, nâng cấp `tts.js` gửi tiếng Việt có dấu qua WS `disp:`.
- **Phase 6 — Rà Soát Toàn Diện & Build APK Android (Cuối cùng):**
  - `capacitor.config.json` (`allowMixedContent: true`), sửa popup Mixed Content giả ở `cameraManager.js`, hoàn thiện `MainActivity.java` (WindowInsets Edge-to-Edge targetSdk 36, OnBackPressedCallback, pause/resume lifecycle, runtime permissions, Android native `TextToSpeech` `vi-VN` bridge), `AndroidManifest.xml` (`maxSdkVersion="30"`), tăng `versionCode` 1 → 2 / `versionName` `"2.9.1"`, `npm run build` → `npx cap sync android` → `gradlew lint test assembleDebug` (+ ADB nếu có thiết bị).
