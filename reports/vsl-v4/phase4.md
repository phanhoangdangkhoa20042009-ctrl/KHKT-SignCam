# Phase 4 — Tối Ưu Độ Trễ & Benchmark Tách Biệt 2 Tầng

> Chi tiết kỹ thuật đầy đủ tại `reports/vsl-v4/p2_p4_loop.md` và `scripts/bench/live_latency.mjs`.

## 1. Các Nút Thắt Đã Khắc Phục (E8, E9, E15)
- **E8 — Khử trùng lặp frame ESP32 Canvas (`cameraManager.js`, `inferenceLoopController.js`):** Bổ sung `esp32FrameSeq` đơn điệu, `tickFps()`, watchdog 600ms chống treo stop-and-wait, bỏ qua lặp MediaPipe 4–6× trên cùng 1 frame ESP32, bổ sung bảo vệ latest-frame-only (`_isInferring`) và downscale đầu vào MediaPipe `<= 480x360`.
- **E8 — Sửa tranh chấp WebSocket (`wsTransport.js`, `deviceHub.js`, `cameraManager.js`):** Chỉ gửi `'f'` sau gói nhị phân JPEG khi `onFrame` đang bật (tuyệt đối không gửi `'f'` sau tin nhắn text `bot:ack:*`/`disp:`/`PONG`); `deviceHub.attachCameraManager()` tái dùng chung 1 WS port 81 không mở WS thứ 2.
- **E9 — `segmenter.js` & `oneEuroFilter.ts`:** Mở rộng `frameDt` clamp lên `<= 250ms` (hỗ trợ 5–20 FPS phần cứng), bỏ nhân đôi nhiễu `dtScale`, rút ngắn `isReadyForEarlyTrigger()` xuống `<= 550ms`, kẹp `dt` vào `[1/120, 1/5]`s chống vọt 9× jitter.
- **E15 — Android Mixed Content (`cameraManager.js`):** Nhận diện `SignCamAndroidBridge.isAndroidMixedContentAllowed()` / Capacitor Android để không bật popup chặn `ws://192.168.4.1:81` giả.

## 2. Benchmark 2 Tầng Tách Biệt
### Tầng A — Offline Video Backtest (Hold-Out Tách Signer & Video, `vsl_dir_a_eval.mjs`)
- **Val+Test (N=69, 36 lớp, 7 signer):**
  - Streaming Observer: Top-1 **49.28%**, Top-5 **59.42%**, Macro-F1 **39.02%**, No-Output **15.94%** (trước: `0.00% / 1.45% / 0.00% / 72.46%`)
  - Streaming POV 45°: Top-1 **47.83%**, Top-5 **60.87%**, Macro-F1 **37.89%**, No-Output **13.04%** (trước: `0.00% / 0.00% / 0.00% / 88.41%`)
  - Continuous Beam Search WER (10 câu 3–5 ký hiệu): **73.7% → 0.0%**
- **Test-Only (N=39, 35 lớp, 3 signer):** Streaming Observer **30.77% Top-1 / 48.72% Top-5**; Streaming POV 45° **30.77% Top-1 / 51.28% Top-5**; Direct Gated Ensemble Observer **43.59% / 56.41%**, POV 45° **41.03% / 51.28%**.

### Tầng B — Physical Hardware / Live Replay
- **(i) Mô phỏng phần cứng (`node scripts/bench/live_latency.mjs --sim`, 10–20 FPS jitter + 80–200ms transport delay):**
  - E8 60Hz dup-canvas bug (`MotionSegmenter`, 12 cử chỉ): **0/12 emitted → 12/12 emitted** (`droppedShort: 12 → 0`)
  - `segmenter_wait` p50 / p95: **1077.61 / 1097.32 ms → 993.10 / 1012.81 ms** (`-84.51 ms`)
  - `stopTail` p50 / p95: **198.12 / 240.09 ms → 115.36 / 156.08 ms** (`-41.8% p50`, `-35.0% p95`)
- **(ii) Đo trực tiếp trên ESP32-S3 (`ws://192.168.4.1:81`, COM8):** **CHƯA ĐO TRÊN THIẾT BỊ** (0 cổng COM, AP `192.168.4.1` không kết nối trong phiên tự chạy).
