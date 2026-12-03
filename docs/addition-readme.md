---

## 🏗️ 6. Kiến Trúc Source Code Hệ Thống Nhận Diện & Dịch Ngôn Ngữ Ký Hiệu

### 6.1 Cấu Trúc Thư Mục Source Code
```
src/
├── audio/                    # Xử lý âm thanh: TTS, STT, DSP, Pitch detection
│   ├── tts.js               # Text-to-Speech Engine (Web Speech API)
│   ├── stt.js               # Speech-to-Text Engine (Web Speech API)
│   ├── dsp.js               # Digital Signal Processing (Filter, Compressor)
│   ├── pitch.js             # Pitch Detection (YIN Algorithm)
│   └── tones.js             # Tone Generator
├── vision/                  # Computer Vision Pipeline (MediaPipe)
│   ├── handEngine.js        # Hand Landmarker Engine (21 landmarks)
│   ├── faceEngine.js        # Face Landmarker Engine (52 blendshapes)
│   ├── poseEngine.js        # Pose Landmarker Engine (33 landmarks)
│   ├── frameSource.js       # Frame preprocessing (256x192, CLAHE)
│   ├── handEngine.js        # Hand detection + One-Euro Filter
│   ├── primarySignerTracker.js  # Tracking người ký chính
│   ├── smoothing.js         # One-Euro Filter implementation
│   └── mediapipeLoader.js   # WASM Loader (offline-first)
├── recognition/             # Nhận diện & Dịch ngôn ngữ ký hiệu
│   ├── pipelines/
│   │   ├── povPipeline.js   # Pipeline POV (Ego-centric)
│   │   └── observerPipeline.js # Pipeline Observer (3rd person)
│   ├── features/
│   │   ├── povFeatures.js   # Feature extraction POV (162 dims)
│   │   └── observerFeatures.js # Feature extraction Observer
│   ├── dtwClassifier.js     # Dynamic Time Warping Classifier
│   ├── signNetInference.js  # SignNet2 ONNX Inference (161 classes)
│   ├── dtwClassifier.js     # DTW Classifier với Sakoe-Chiba Band
│   ├── resampler.js         # Resample 35 timesteps
│   └── signNetInference.js  # SignNet ONNX Inference
├── conversation/            # Xử lý hội thoại & NLP
│   ├── vietnameseToSignParser.js  # Parser Tiếng Việt -> Gloss VSL
│   ├── sentenceBuilder.js   # Xây dựng câu từ gloss
│   ├── predictor.js         # Dự đoán từ tiếp theo
│   └── sentenceBuilder.js   # Sentence Builder
├── avatar/                  # Robot Avatar 3D
│   ├── VRMAvatarEngine.js   # VRM Engine (Three.js + Kalidokit)
│   ├── threeAvatarRenderer.js   # 2D Canvas Fallback Renderer
│   ├── humanoidAvatarController.js # Humanoid Controller
│   ├── landmarkAvatarMapper.js    # MediaPipe -> Avatar Mapping
│   └── signAvatar.js        # Sign Avatar Renderer
├── blind/                   # Module khiếm thị
│   ├── mobilityAssistant.js # Radar + Audio Description + Haptic
│   ├── audioDescription.js  # Mô tả môi trường bằng giọng nói
│   └── hapticFeedback.js    # Haptic Feedback Engine
├── recognition/             # Modules nhận diện chuyên biệt
│   ├── signNetInference.js  # SignNet ONNX Inference
│   └── ...
├── config/                  # Cấu hình hệ thống
│   ├── modes.js             # 8 User Modes configuration
│   ├── constants.js         # Constants (paths, resolutions)
├── data/                    # Data Management
│   ├── datasetStore.js      # Dataset Store (IndexedDB)
│   ├── vocabulary.js        # Vocabulary VSL (115+ gloss)
│   └── signLibrary.js       # Sign Library (poses, handshapes)
├── ui/                      # User Interface
│   ├── render/              # Renderers (Canvas, Three.js)
│   ├── controllers/         # Controllers per mode
│   └── effects/             # Visual Effects
└── utils/                   # Utilities
    ├── adaptiveBudgetController.js  # Adaptive Compute Budget
    └── gestureSpamGuard.js    # Anti-spam gesture detection
```

### 6.2 Các Module Cốt Lõi (Core Modules)

| Module | File | Chức năng chính | Dependency |
|--------|------|-----------------|------------|
| HandEngine | src/vision/handEngine.js | Hand Landmarker + One-Euro Filter | MediaPipe Tasks Vision |
| FaceEngine | src/vision/faceEngine.js | Face Mesh 52 blendshapes | MediaPipe Tasks Vision |
| PoseEngine | src/vision/poseEngine.js | 33 landmarks Pose Estimation | MediaPipe Tasks Vision |
| PovPipeline | src/recognition/pipelines/povPipeline.js | Pipeline POV (Ego-centric) | HandEngine + DTW |
| ObserverPipeline | src/recognition/pipelines/observerPipeline.js | Pipeline Observer (3rd person) | Pose + Hand + DTW |
| SignNetInference | src/recognition/signNetInference.js | SignNet2 ONNX Inference (161 classes) | ONNX Runtime Web |
| DTW Classifier | src/recognition/dtwClassifier.js | DTW Classifier với Sakoe-Chiba Band | Custom JS |
| VietnameseToSignParser | src/conversation/vietnameseToSignParser.js | Parse Tiếng Việt -> Gloss VSL | Custom NLP |
| VRMAvatarEngine | src/avatar/VRMAvatarEngine.js | VRM Avatar + Kalidokit | Three.js + Kalidokit |
| SignAvatarRenderer | src/ui/render/signAvatar.js | Render Sign Avatar (2D/3D) | Canvas/Three.js |

### 6.3 Luồng Dữ Liệu (Data Flow)

```
Camera/ESP32 → FrameSource (256x192) → HandEngine → OneEuroFilter
                                    ↓
                            PrimarySignerTracker (lock signer)
                                    ↓
                    ┌─────────────────┴─────────────────┐
                    ▼                                 ▼
              PovPipeline (Ego)                  ObserverPipeline
                    ↓                                 ▼
              DTW Classifier                    ObserverPipeline
                    ↓                                 ▼
              SignNetInference (ONNX)           DTW + SignNet
                    ↓                                 ▼
              VietnameseToSignParser           VietnameseToSignParser
### 7.2 Đặc Tả Kỹ Thuật Dataset

| Dataset | Kích thước | Định dạng | Mô tả | Nguồn |
|---------|-----------|-----------|-------|-------|
| VOYA_VSL (VOYA) | 27.1 MB | JSON + NPZ | 161 lớp VSL, centroids DTW Barycenter | HuggingFace kateht/VOYA_VSL |
| INSING1 Landmarks | 6.6 MB | CSV | 21 landmarks × N frames, raw | INSING1 Dataset |
| ASL Static Landmarks | 3.4 MB | NPY | Static hand landmarks (train/test) | ASL Dataset |
| VSL Real Templates | 27.1 MB | JSON | 161 centroids (DTW Barycenter) | VOYA_VSL Derived |
| Train/Test NPZ | 27.9 / 14.7 MB | NPZ | Feature vectors 162-dims × 35 timesteps | VOYA_VSL Derived |
| INSING1 Landmarks NPY | 3.4 MB | NPY | Train/Test split static landmarks | INSING1 Derived |
| Bigram/Trigram LM | ~50 KB | JSON | N-gram Language Model VSL | VOYA_VSL Derived |
| SignNet ONNX | 1.1 MB | ONNX | SignNet2 Int8 Quantized | Custom Trained |
| MediaPipe Tasks | ~13 MB | .task | Hand/Pose/Face/Gesture Landmarkers | Google MediaPipe |

### 7.3 Đặc Trưng Feature Vector (162 Dimensions)

Feature Vector (162 dims) = [
  Hand_Left:  [x,y,z] × 21 landmarks = 63 dims
  Hand_Right: [x,y,z] × 21 landmarks = 63 dims
  
  Relative_Left:  [dx,dy,dz] × 20 joints = 60 dims
  Relative_Right: [dx,dy,dz] × 20 joints = 60 dims
  
  Pose_Upper: [Shoulder_L, Shoulder_R, Elbow_L, Elbow_R, Wrist_L, Wrist_R]
  
  // Normalized: Wrist-centered, Scale-invariant, Rotation-invariant
]

Total: 162 dimensions per frame
Sequence: 35 timesteps (fixed window)

### 7.4 Vocabulary & Language Model

| Loại | Số lượng | Nguồn |
|------|----------|-------|
| VSL Gloss (Vocabulary) | 115+ gloss | VOYA_VSL + Custom |
| VSL Classes (SignNet) | 161 classes | VOYA_VSL (161 classes) |
| Bigram LM | ~2,500 pairs | VOYA_VSL Derived |
| Trigram LM | ~8,000 triples | VOYA_VSL Derived |
| Baseline VSL | 15 câu cơ bản | Custom Curriculum |
| Sign Language Dictionary | 100+ poses | Sign Library |

### 7.5 Data Pipeline (Training → Inference)

Raw Data (PDF/Video) → Extract Frames → MediaPipe Landmarks
                                    ↓
Feature Extraction (162-dim) → Normalize (Wrist-centered)
                                    ↓
Sequence Resample → 35 Timesteps (Fixed Window)
                                    ↓
Train/Test Split (Signer-Independent, 80/20)
                                    ↓
DTW Barycenter Averaging → 161 Centroids (Templates)
                                    ↓
SignNet2 Training (ONNX) + DTW Templates
                                    ↓
Inference: Frame → Features → DTW + SignNet → Gloss → Sentence

### 7.5 Nguồn Dữ Liệu & License

| Nguồn Dữ Liệu | License | Trích Dẫn Bắt Buộc |
|--------------|---------|-------------------|
| VOYA_VSL (HuggingFace kateht/VOYA_VSL) | Dataset License | Bắt buộc: Data sourced from VOYA_VSL (HuggingFace, Kateht) |
| INSING1 Landmarks | Original License | Theo license gốc |
| ESCV / ASL Static | Original License | Theo license gốc |
| Giáo Trình Scan VSL (PDF 223MB) | Copyright | KHÔNG đóng gói - Chỉ tham khảo nội bộ |
| Code SignCam | MIT (Repo) | Ghi nguồn repo GitHub |

> ⚠️ Lưu ý quan trọng: PDF giáo trình VSL scan (223MB) có bản quyền - KHÔNG được phân phối. Chỉ sử dụng nội bộ. Dataset trong gói chỉ chứa dữ liệu đã xử lý (features, centroids, metadata).

---

## 📦 8. Phát Hành & Triển Khai (Deployment)

### 8.1 Gói Phát Hành (Release Packages v2.9.0)
| Gói | File | Kích thước | Nội dung |
|-----|------|------------|----------|
| Source | signcam-source-v2.9.0.zip | 64.8 MB | Toàn bộ source code |
| Dataset | signcam-dataset-v2.9.0.zip | 82.4 MB | Dataset VSL (161 classes) |
| Models | signcam-models-v2.9.0.zip | 42.9 MB | MediaPipe + ONNX + VRM |
| APK Android | SignCamHat.apk | 101 MB | APK Debug (tag apk-v2.9.0) |

### 8.2 Kiểm Chứng Trước Phát Hành (Quality Gates)
```bash
# 1. Tự động đóng gói
node scripts/package-release.mjs --dry-run   # Rà soát danh sách file
node scripts/package-release.mjs             # Tạo 3 gói zip + MANIFEST + SHA256

# 2. Kiểm chứng tự động (Quality Gates)
node scripts/verify-release-packages.mjs
# → Giải nén → npm run build → vitest (618/618) → load dataset → PASS
```

### 8.3 GitHub Releases
| Release | Tag | Assets | Mô tả |
|---------|-----|--------|-------|
| Source + Dataset + Models | v2.9.0 | 5 assets | Source (64.8MB) + Dataset (82.4MB) + Models (42.9MB) + MANIFEST + SHA256 |
| APK Android | apk-v2.9.0 | 1 asset | SignCamHat.apk (101 MB) |

### 8.4 Verify SHA256
```bash
cd release/
sha256sum -c SHA256SUMS.txt
# OK: 3/3 files match
```

---

## 📜 9. License & Trích Dẫn

| Nguồn | License | Yêu Cầu Khi Công Khai |
|-------|---------|----------------------|
| VOYA_VSL (HuggingFace kateht/VOYA_VSL) | Dataset License | Bắt buộc: Data sourced from VOYA_VSL (HuggingFace, Kateht) |
| INSING1 | Original License | Theo license gốc |
| Code SignCam | MIT (Repo) | Ghi nguồn repo GitHub |
| MediaPipe / ONNX / Three.js / Kalidokit | Apache 2.0 / MIT | Ghi nhận thư viện |

> Lưu ý: PDF giáo trình VSL scan (223MB) KHÔNG đóng gói - có bản quyền. Chỉ sử dụng nội bộ. Dataset trong gói chỉ chứa dữ liệu đã xử lý (features, centroids, metadata).

---

## 🙏 Lời Cảm Ơn & Tài Liệu Tham Khảo

- VOYA_VSL Dataset (HuggingFace, Kateht) — Dữ liệu VSL thật từ người Điếc
- INSING1 — Landmark dataset bàn tay
- MediaPipe / ONNX Runtime / Three.js / Kalidokit — Thư viện open-source tuyệt vời
- Đề tài KHKT 2026 — Hỗ trợ tài chính & hướng dẫn khoa học

---

> Mục tiêu: Xây dựng công nghệ hỗ trợ người khuyết tật tiếp cận công nghệ, hòa nhập xã hội, tự chủ cuộc sống — "Công nghệ vì cộng đồng, không để ai bị bỏ lại phía sau"

Phát triển bởi: Khoa Phan (Lead AI Engineer) & Đội ngũ KHKT Trường THPT
Dự án: KHKT Quốc Gia 2026 — Mũ Thông Minh AI SignCam Hat
                    ↓                                 ▼
              SentenceBuilder → TTS            SentenceBuilder → TTS
                    ↓                                 ▼
              ┌─────────────────────────────────────┐
              │         Robot Avatar 3D             │
              │  (VRM + Kalidokit + Live Mirror)   │
              └─────────────────────────────────────┘
```

---

## 📊 7. Dataset Hệ Thống Dịch Ngôn Ngữ Ký Hiệu VSL