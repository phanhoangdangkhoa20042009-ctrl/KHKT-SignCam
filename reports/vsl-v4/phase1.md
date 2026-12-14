# Phase 1 — Khai Thác Toàn Bộ Dữ Liệu Thật (Chiều B & Chiều A)

> Chi tiết kỹ thuật đầy đủ tại `reports/vsl-v4/p1_dirb.md` và `reports/vsl-v4/p1_dira.md`.

## 1. Chiều B — Tiếng Việt → Robot Avatar 3D (Nguyên Cụm & Nhiều Câu)
- **File chính:** `src/conversation/vietnameseToSignParser.js`, `src/conversation/vslGrammarEngine.js`, `src/avatar/poses/poseKeyResolver.js`, `src/ui/controllers/AvatarHeroController.js`.
- **Thay đổi cốt lõi:**
  - Tự động đăng ký **321/321** ký hiệu hợp lệ (`key === slug`) từ `public/models/vsl_robot_motion_library.json` (loại bỏ 58 khóa alias hỏng `key !== slug`), mở rộng `SUPPORTED_POSE_KEYS` lên **451 pose** (Quality Gate 4: `poses=451, samples=1804, nan=0, ROM=0, clips=0`).
  - Sửa lỗi off-by-one `sentenceStartPositions`, sửa lỗi xóa nhầm `'nay'`/`'hay'`/`'phải'` do `fillerNorm` bỏ dấu, sửa xung đột ngữ nghĩa (`bún bò`, `hiệu thuốc`, `anh tôi`, `ăn cơm`, `không`/`chưa`), bổ sung tách đa mệnh đề/nhiều câu `splitIntoClauses()` kèm `reorderToVslGloss` (Time-First gồm `hom_qua` + Negation-Shift + WH-Question-Final) và giữ SLERP liên hoàn trong `AvatarHeroController.js`.
- **Kết quả Before → After (`node scripts/bench/vsl_dir_b_eval.mjs`, 50 câu thực tế):**
  - Unintended `letter_*` (/non-PN): **75.42% (491/651) → 0.00% (0/239)**
  - Câu bị đánh vần ngoài ý muốn: **41/50 (82%) → 0/50 (0%)** (Proper-noun recall giữ **8/8 = 100%**)
  - Độ phủ từ điển tĩnh với kho 379 động tác: **78/379 (20.58%) → 377/379 (99.47%)**
  - Số động tác kích hoạt trên 50 câu: **50/379 → 91/379** (`80` clip `video_3d` hoạt động, tăng 2.0×)

## 2. Chiều A — Camera → Chữ Tiếng Việt (Observer & POV 30°–70°)
- **File chính:** `src/recognition/features/{observerFeatures,povFeatures,viewpointTransform}.js`, `src/recognition/{dtwClassifier,decisionGate}.js`, `src/recognition/pipelines/{observerPipeline,povPipeline}.js`, `src/domains/sign-recognition/signNetInference.js`, `src/vision/filters/frameQualityChecker.ts`, `src/data/datasetStore.js`, `src/app/lifecycle/lazySubsystemLoader.js`.
- **Thay đổi cốt lõi:**
  - Sửa **M1** (bỏ auto-mirror `left_only` khi `isLeftHanded=false`), **M2** (nối `viewpointTransform.js` 30°–70° cho POV → Observer-162), **M4** (chuyển SignNet mặc định sang `/models/signnet_vsl_int8.onnx` sạch 36 lớp thay vì `signnet_int8.onnx` bị hỏng FaceMesh), **M5** (`featureLayout: 'observer'` trên DTW + lazy-load `/models/vsl_clean_templates.json` train-only, hạ `defaultDataset.js` xuống fallback).
  - Chạy **ensemble song song SignNet ONNX + DTW** trả `topCandidates` (top-5), hiệu chuẩn `DecisionGate` và sửa `FrameQualityChecker` Gate 3 (chuẩn hóa `avgMovement` theo `dt`, nhận biết `mode: 'pov'`).
- **Kết quả Before → After (`node scripts/bench/vsl_dir_a_eval.mjs`, hold-out tách signer/video tuyệt đối):**
  - **Hold-out `val+test` (N=69, 36 lớp, 7 signer chưa thấy):**
    - Streaming Observer: Top-1 **0.00% → 49.28%** (+49.28pp), Top-5 **1.45% → 59.42%** (+57.97pp), Macro-F1 **0.00% → 39.02%**, No-Output **72.46% → 15.94%**
    - Streaming POV 45° (Webcam & Hat Ego): Top-1 **0.00% → 47.83%** (+47.83pp), Top-5 **0.00% → 60.87%** (+60.87pp), Macro-F1 **0.00% → 37.89%**, No-Output **88.41% → 13.04%**, Gate 3 block **45.98% → 4.77%**
    - Direct Gated Ensemble: Observer **56.52% Top-1 / 66.67% Top-5**, POV 45° **55.07% Top-1 / 65.22% Top-5**
  - **Test-only (N=39, 35 lớp, 3 signer chưa thấy):**
    - Streaming Observer: Top-1 **0.00% → 30.77%**, Top-5 **2.56% → 48.72%**
    - Streaming POV 45°: Top-1 **0.00% → 30.77%**, Top-5 **0.00% → 51.28%**
