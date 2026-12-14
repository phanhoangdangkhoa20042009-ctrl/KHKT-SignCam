=== [CONTEXT ANCHOR v2.6 — 2026-12-14] Paste this every 5-8 turns in a long session ===

Project: KHKT SignCam (Sign Language + Accessibility v2.9.1 / VSL v4)
Stack: Vite+JS frontend / Python src/khkt_signcam/ / Vitest tests/ / ESP32-S3 N16R8 / Android Capacitor 8.5
Tests: npx vitest run (1104/1104 PASS, 131 files) | Typecheck: npm run typecheck (0 errors) | Python: pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py (186 passed, 3 skipped) | Playwright Mobile+A11y+E2E: 89/89 PASS | PlatformIO: SUCCESS (SW SPI + HSPI) | Android Gradle: lint 0 errors + assembleDebug PASS (111.19 MB)
Deploy: Firebase Hosting https://suachuadanhda-bnh.web.app — verify bằng Playwright prod (5/5 pass, 0 lỗi Mixed Content, 0 page error, FPS avatar 56 headless)
Git: origin/main = 6de701b (9 commit: quality-gates + calibration + APK + core/domain sync + VSL engine + Python ML + docs + firmware + models) — đã push
Repo pack 245 MB (do dataset lon da commit); con 165 file uncommitted (162 artifact data/, 2 android/ may-specific, 1 realVslTemplates.js 17MB bat buoc giu)
APK: Release tag apk-v2.9.0 (SignCamHat.apk 101MB) — Firebase Hosting goi Spark CAM file thuc thi nen .apk khong deploy duoc
Goi phat hanh: Release v2.9.0 (source 64.8MB + dataset 82.4MB + models 42.9MB + MANIFEST + SHA256SUMS) — tao lai bang `node scripts/package-release.mjs`, kiem chung `node scripts/verify-release-packages.mjs` (3/3 PASS)
Quality Gates + MediaPipe QC: src/recognition/evaluation/*.ts + src/vision/filters/*.ts — đã có test, đã fix 12 lỗi logic/syntax
Stability = TÍNH NHẤT QUÁN hướng (net/path), không phải tốc độ: cử chỉ nhanh đều hướng → ~0.6 (cho phép), rung đảo hướng → ~0.13 (chặn, ngưỡng 0.35)

=== FIRMWARE STATE (ĐÃ XÁC THỰC — Ảnh thực tế 2026-11-20) ===
Port: COM8 | Baud: 921600 | Board: lolin_s3 | PIO env: esp32s3_cam
File: firmware/src/main.cpp + firmware/include/vietnamese_font.h — FIRMWARE CHÍNH THỨC

HARDWARE MAP (Khóa cứng, 100% độc lập không xung đột):
  - TFT ST7735 1.44" : SCL=21, SDA=47, DC=38, CS=GND, RES=14  [Độc lập 100%]
  - Cam OV2640 DVP   : D0=11, D1=9, D2=8, D3=10, D4=12, D5=18, D6=17, D7=16
                       XCLK=15, PCLK=13, VSYNC=6, HREF=7, SIOD=4, SIOC=5
  - Loa MAX98357A I2S0: DIN=1, BCLK=2,  LRC=39, VIN=5V  [Hàng Dưới]
  - Mic INMP441  I2S1: SCK=40, WS=41,  SD=42,  VDD=3.3V [Hàng Dưới]
  - PSRAM 8MB OPI    : GPIO 33-37 bị chiếm cứng — KHÔNG cắm ngoại vi vào đây

FIRMWARE WORKING STATE (ĐÃ XÁC THỰC — Upright 100%, Sắc nét VGA, Zero-Lag Wi-Fi & USB):
  - Màn hình ST7735: Font Tiếng Việt 8x12 nhúng (vietnamese_font.h), hiển thị 100% tiếng Việt có dấu: Sắc, Huyền, Hỏi, Ngã, Nặng, Mũ, Râu, Đ/đ.
  - Camera OV2640:
    + Chiều ảnh: vflip=1, hmirror=1 (Đứng thẳng tự nhiên 100%, người ở dưới, trần ở trên, triệt tiêu hoàn toàn lộn ngược 180°).
    + Màu sắc & Độ nét: contrast=1, saturation=2 (da tay hồng hào, chi tiết rực rỡ), sharpness=2 (khử nhòe chuyển động), denoise=1, gainceiling=GAINCEILING_8X (triệt tiêu 100% hạt cát trắng trong phòng tối), aec2=0, lenc=0 (chống cháy lóa đèn trần).
    + Độ phân giải: VGA 640x480 RAW RGB565 -> frame2jpg(75), xclk=10MHz, fb_count=2 trong 8MB PSRAM (triệt tiêu 100% lỗi FB-OVF).
  - Kiến trúc Đa lõi Dual-Core Zero-Lag:
    + Core 0: Ghim riêng nhiệm vụ WebSocket Server port 81 (PULL Model 'f' nhị phân trực tiếp).
    + Core 1: Chuyên trách Camera DMA, Loa, Mic, Màn hình TFT và Serial UART.
  - WebApp CameraManager & web_viewer.py: Zero-Lag Frame Dropping (< 100ms, không lag tích lũy).
  - Snapshot thực tế đã lưu: verified_official_upright.jpg và live_web_snap.jpg (33.6 KB, VGA 640x480).
  - g_speaker_vol = 0.30f (30% mặc định, VOL:MAX để mở full)
  - Brownout fix: extern "C" void esp_brownout_init(){} + WRITE_PERI_REG(RTC_CNTL_BROWN_OUT_REG,0)

THỨ TỰ KHỞI TẠO BẮT BUỘC (không được đảo):
  TFT (init trước) → Loa → Mic → Camera (init sau cùng) → WiFi AP → HTTP → WebSocket (Core 0)

CAMERA CONFIG (KHÔNG ĐỔI — đã fix FB-OVF):
  PIXFORMAT_RGB565 + FRAMESIZE_QVGA + fb_count=2 + CAMERA_FB_IN_PSRAM + xclk=10MHz
  Encode: frame2jpg(fb, 80, out_buf, out_len)

LỆNH SERIAL HỮU ÍCH:
  PING → PONG:cam=1,heap=X,psram=Y
  SNAP → JPEG frame qua USB
  VOL:MAX / VOL:0.3 → Điều chỉnh âm lượng
  DISP:text → Hiển thị text lên TFT
  ROT:3 → Xoay màn hình

=== RULES STILL ACTIVE ===
- view_file() before editing ANY file (show output)
- Run npx vitest run after code changes, paste actual output
- No TODO/stubs/empty functions in delivered code
- Small diffs only — never rewrite entire files
- Test fail = read log, fix root cause, never skip
- Report = file links + test output + what remains
- TUYỆT ĐỐI không yêu cầu user sửa dây/hàn — fix thuần firmware
- Không comment initCameraHardware() để fix màn hình — dùng Software SPI + CS HIGH
- [R8] SNAPSHOT NGAY: Thiết bị xác nhận chạy → ghi vào PROJECT_MEMORY.md + ANCHOR.md ngay lập tức
- [R9] DEEP THINKING: Đốt token thoải mái, suy nghĩ sâu kỹ, trace root cause đầy đủ trước khi fix

=== GATES ===
  A: view_file + grep_search before any edit (REQUIRED)
  B: test plan stated before code; plan + approval if >2 files
  C: paste test output after code
  D: all YES before reporting done

=== SYSTEM WORK STATE (2026-12-14 — 4 CORE UPGRADES VERIFIED PASS) ===
- **Phase 1 — Zero-Leak Gemini Live Proxy:** Ephemeral token proxy (`proxy/cloudflare-worker/` + `scripts/esp32_bridge/`), collapsed session-only BYOK (`sessionStorage`, rejects `AQ.`), `spa.html` ↔ `app.html` byte-for-byte synced (`#workspaceBlind`, `#workspaceAvatarHero`, `#workspaceTutor`). Verified: 24/24 pytest, 105/105 Phase 1/Blind Vitest, **0 leaked keys** across 656 files & `dist/`, 0 tracked `.env*`.
- **Phase 2 — Dual 3D VSL Pipeline + 379-Sign Motion Library + Leak-Free Gate 1–2:** 33/33 local VSL videos extracted (`41,218` frames, `0` NaNs); `public/models/vsl_robot_motion_library.json` (379 signs, 3,032 keyframes, 14,712 unit quaternions, 0 ROM violations); `public/models/lesson_templates.json` (379 templates, `(20,11)`); ONNX FP32/INT8 100% argmax parity (`max_abs_diff=1.91e-6`, `cos=0.999877`). Gate 1 (36 multi-signer classes, strict signer/video disjoint): Test Top-1 `38.46%` / Top-5 `58.97%` / Val Top-1 `66.67%`. Gate 2 honestly reports few-shot overfitting (zero leakage). Gate 3: 395/395 local + 50/50 QIPEDC PASS. `lesson_chao` + 24/24 core curriculum videos synced.
- **Phase 3 — 3D Robot Avatar Quaternion SLERP + 153-Pose Gate 4 + 100% Coverage:** Fixed hero freeze bug on `/app/robot-avatar`, inner palm facing viewer (`+Z`), zero wrist clipping, multi-token sentence chaining smooth. Gate 4: `poses=153 samples=612 nan=0 elbowZ=0 wristX=0 wristZ=0 palmN=0 elbowFlex=0 clips=0` (96/96 Vitest PASS + DevTools visual check PASS on all 5 core signs, 0 console/page errors).
- **Phase 4 — Hybrid Continuous Gesture Evaluator 0–100%:** Exact `98–100%`, noise ±5–8% `99–100%`, left-hand/scale/tilt invariance `98–100%`, single-error `79–82%` with actionable Vietnamese feedback, wrong/static `10–44%` rejected, 222/222 entries (`0` fallthroughs). Verified: 58/58 Vitest PASS.
- `PROJECT_MEMORY.md` (L6) & `BACKLOG.md`: Đã cập nhật R1 ✅, V1 ✅, 4 core upgrades ✅, và ghi nhận 5 backlog ngoài phạm vi mới phát hiện.

=== TEST STATUS (2026-12-14) ===
- Vitest: 1039/1039 PASS (123 files)
- TypeScript typecheck: 0 errors
- Python pytest: 158 passed, 3 skipped
- Production build (`npm run build`): PASS (`dist/index.html`, `dist/spa.html`, `dist/app.html`) | Deep secret scan: 0 hits

=== [END ANCHOR v2.5] ===
