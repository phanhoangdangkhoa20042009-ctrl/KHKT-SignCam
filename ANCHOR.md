=== [CONTEXT ANCHOR v2.7 — 2026-12-14] Paste this every 5-8 turns in a long session ===

Project: KHKT SignCam (Sign Language + Accessibility v2.9.1 / VSL v4 / Repo Restructure)
Branch: chore/repo-restructure-2026-12 (base origin/main = 6de701b; local commits through 4a20c7b — NOT pushed)
Stack: Vite+JS frontend / Python src/khkt_signcam/ / Vitest tests/ / ESP32-S3 N16R8 / Android Capacitor 8.5
Tests: npx vitest run (1,154/1,154 PASS, 137 files) | Typecheck: npm run typecheck (0 errors) | Python: pytest src/khkt_signcam/ tests/test_esp32_bridge_token_proxy.py (218 passed, 3 skipped) | Playwright Mobile+A11y+E2E: 89/89 PASS (desktop 1280x800 diffs 0.00–0.61%) | PlatformIO: SUCCESS (SW SPI + HSPI; v4 FW pending physical COM8 test) | Android Gradle: lint 0 errors + assembleDebug PASS (111.19 MB)
Restructure: Root 93→40 files | src/ 25→23 folders (Q1: src/iot/→src/hardware/, src/styles/→src/ui/styles/) | 19 monoliths split <=400L (6 core JS + 6 UI JS + 4 CSS/39 partials + 3 Python ML, 0 circular imports) | Q4 app.html↔spa.html parity enforced in prebuild + Vitest | Quarantine: archive/cleanup-2026-12/ (130 files, 26.98 MB, reversible via restore.ps1) | Map: docs/architecture/DIRECTORY_MAP.md
Deploy: Firebase Hosting https://suachuadanhda-bnh.web.app — verify bằng Playwright prod (5/5 pass, 0 lỗi Mixed Content, 0 page error, FPS avatar 56 headless)
Git: origin/main = 6de701b | Local branch chore/repo-restructure-2026-12 (Phases 1–4 security, cleanup, modularization) — chờ duyệt trước khi push/deploy
Repo pack 245 MB (do dataset lon da commit); con 165 file uncommitted (162 artifact data/, 2 android/ may-specific, 1 realVslTemplates.js 17MB bat buoc giu)
APK: Release tag apk-v2.9.0 (SignCamHat.apk 101MB) — Firebase Hosting goi Spark CAM file thuc thi nen .apk khong deploy duoc
Goi phat hanh: Release v2.9.0 (source 64.8MB + dataset 82.4MB + models 42.9MB + MANIFEST + SHA256SUMS) — tao lai bang `node scripts/package-release.mjs`, kiem chung `node scripts/verify-release-packages.mjs` (3/3 PASS)
Quality Gates + MediaPipe QC: src/recognition/evaluation/*.ts + src/vision/filters/*.ts — đã có test, đã fix 12 lỗi logic/syntax
Stability = TÍNH NHẤT QUÁN hướng (net/path), không phải tốc độ: cử chỉ nhanh đều hướng → ~0.6 (cho phép), rung đảo hướng → ~0.13 (chặn, ngưỡng 0.35)

=== FIRMWARE STATE (Working baseline: 2026-11-20; v4 FW 2026-12-14-VSL-V4-TFTBOT build PASS, CHỜ TEST COM8 THẬT) ===
Port: COM8 | Baud: 921600 | Board: lolin_s3 | PIO env: esp32s3_cam
File: firmware/src/main.cpp (1,904L, FW_VERSION="2026-12-14-VSL-V4-TFTBOT" — Q3 hoãn tách theo reports/repo-audit/FIRMWARE_SPLIT_PLAN.md đến sau test COM8 thật) + firmware/include/vietnamese_font.h
Known-good backups: tag firmware-working-20261119 (firmware/backups/main_working_20261119_all4devices.cpp) & firmware/backups/main_pre_tftbot_20261214.cpp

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

=== SYSTEM WORK STATE (2026-12-14 — 4 CORE UPGRADES + REPO RESTRUCTURE PHASES 1–4 VERIFIED PASS) ===
- **Repo Audit, Hardening & Restructure (`chore/repo-restructure-2026-12`):**
  - **Phase 1 (Security & Reliability):** Removed stray `++ b/` diff headers across 21 files & hardened `.github/workflows/ci.yml` (`C-01/H-01/H-12`); eliminated DOM XSS & sanitized URLs/iframes/hardware host (`C-03/C-04`); bound ESP32 bridge to loopback `127.0.0.1` + strict CORS/CSRF + UART sanitize + disallowed unsafe pickle (`C-02/H-04/H-05`); hardened frontend timers/pitch/DomRegistry/atomic E2E writes (`H-06/H-07/M-03/M-15`); enforced Android WebView `onPermissionRequest` origin allowlist + permission queue fix (`H-03/M-11`; `H-02` loopback relay deferred to Backlog).
  - **Phase 2 (Cleanup & Organization):** Root `93 → 40` files; quarantined 130 legacy files (`26.98 MB`) to `archive/cleanup-2026-12/` (`restore.ps1` reversible); moved KHKT docs → `docs/khkt-submission/`, camera docs → `docs/hardware/camera-reference/`; organized `scripts/{build,bench,esp32_bridge,hardware,ops,data}` & `tests/{unit/<domain>,integration}`; added Q4 `scripts/build/sync-spa-html.mjs` + `htmlParity.test.js`.
  - **Phases 3–4 (Modularization):** Q1 merged `src/iot/`→`src/hardware/` & `src/styles/`→`src/ui/styles/` (`src/` `25→23` folders); split **19** monoliths `<= 400L` (6 core JS, 6 UI JS, 4 CSS into 39 cascade-preserving partials, 3 Python ML data pipelines) with 100% façade preservation & 0 circular imports. `firmware/src/main.cpp` untouched (Q3 deferred per `reports/repo-audit/FIRMWARE_SPLIT_PLAN.md`).
- **Phase 1 — Zero-Leak Gemini Live Proxy:** Ephemeral token proxy (`proxy/cloudflare-worker/` + `scripts/esp32_bridge/`), collapsed session-only BYOK (`sessionStorage`, rejects `AQ.`), `spa.html` ↔ `app.html` byte-for-byte synced (`#workspaceBlind`, `#workspaceAvatarHero`, `#workspaceTutor`). Verified: 24/24 pytest, 105/105 Phase 1/Blind Vitest, **0 leaked keys** across 656 files & `dist/`, 0 tracked `.env*`.
- **Phase 2 — Dual 3D VSL Pipeline + 379-Sign Motion Library + Leak-Free Gate 1–2:** 33/33 local VSL videos extracted (`41,218` frames, `0` NaNs); `public/models/vsl_robot_motion_library.json` (379 signs, 3,032 keyframes, 14,712 unit quaternions, 0 ROM violations); `public/models/lesson_templates.json` (379 templates, `(20,11)`); ONNX FP32/INT8 100% argmax parity (`max_abs_diff=1.91e-6`, `cos=0.999877`). Gate 1 (36 multi-signer classes, strict signer/video disjoint): Test Top-1 `38.46%` / Top-5 `58.97%` / Val Top-1 `66.67%`. Gate 2 honestly reports few-shot overfitting (zero leakage). Gate 3: 395/395 local + 50/50 QIPEDC PASS. `lesson_chao` + 24/24 core curriculum videos synced.
- **Phase 3 — 3D Robot Avatar Quaternion SLERP + 153-Pose Gate 4 + 100% Coverage:** Fixed hero freeze bug on `/app/robot-avatar`, inner palm facing viewer (`+Z`), zero wrist clipping, multi-token sentence chaining smooth. Gate 4: `poses=153 samples=612 nan=0 elbowZ=0 wristX=0 wristZ=0 palmN=0 elbowFlex=0 clips=0` (96/96 Vitest PASS + DevTools visual check PASS on all 5 core signs, 0 console/page errors).
- **Phase 4 — Hybrid Continuous Gesture Evaluator 0–100%:** Exact `98–100%`, noise ±5–8% `99–100%`, left-hand/scale/tilt invariance `98–100%`, single-error `79–82%` with actionable Vietnamese feedback, wrong/static `10–44%` rejected, 222/222 entries (`0` fallthroughs). Verified: 58/58 Vitest PASS.
- `docs/architecture/DIRECTORY_MAP.md`, `CHI_MUC_KIEN_TRUC.md`, `PROJECT_MEMORY.md`, & `BACKLOG.md` synced (2026-12-14).

=== TEST STATUS (2026-12-27 — RPi4B + OV5647 Full-Stack SQLite/IndexedDB + Web Lecture VSL Sync) ===
- Hardware Edge Stack: Raspberry Pi 4 Model B (4GB) + Camera OV5647 (MIPI CSI-2 4:3 640x480@58.9fps) + SQLite WAL (`scripts/rpi4_edge/database.py`, `server.py`) <-> Frontend IndexedDB + 2-way Sync (`src/data/edgeDatabaseClient.js`, `src/data/datasetStore.js`, `src/hardware/rpi4Controller.js`)
- Web Lecture VSL Pipeline: 16 new YouTube VSL videos extracted (`16,679` frames MediaPipe 3D), **24/24 (100%)** core Web lectures compiled in `public/models/lesson_templates.json` (`384` templates) & `data/processed/web_curriculum_db_seed.json`, `public/models/vsl_clean_templates.json` (`61` Observer + `61` OV5647 POV45 = `122` leak-free templates, `3.48 MB <= 4.0 MB`), SignNet ONNX (`43.59%` Test Obs Top-1 / `41.03%` Test POV45 Top-1, fail-closed verified)
- Vitest: 1,166/1,166 PASS (140 files)
- TypeScript typecheck: 0 errors
- Python pytest: 228 passed, 3 skipped (including 10/10 RPi4B Edge Daemon & SQLite tests)
- Production build (`npm run build`): PASS (`prebuild`: `copy-wasm.mjs` + `sync-spa-html.mjs --check`; `dist/{index,spa,app}.html`) | Deep secret scan: 0 hits

=== [END ANCHOR v2.8] ===
