# 🦾 SignCam v2.9 - Hệ Sinh Thái Giao Tiếp Đa Phương Thức AI Cho Người Câm & Điếc (Dự án KHKT)

> Bản nâng cấp toàn diện v2.9 theo chuẩn thiết kế **Stitch AI** kết hợp công nghệ thị giác máy tính biên (Edge Vision) MediaPipe WebGL GPU, kiến trúc **8 Chế Độ Người Dùng** chuyên biệt (POV · Nói, POV · Avatar, Quan sát, Học tập, Luyện phát âm, Trợ năng khiếm thị, Trợ thính, Cài đặt), và kế thừa nguyên lý nghiên cứu từ Đại học Bách Khoa (HCMUT/HUST).

---

## 🌟 1. Hệ Thống 8 Chế Độ Chuyên Biệt (Ngăn Ngừa Nhận Sai & Nói Nhầm)

1. **Chế độ 1: POV · Nói (`pov-speak`)**
   - *Đối tượng:* Người câm (vẫn có khả năng nghe) đeo mũ camera hồng ngoại nhìn xuống bàn tay mình (Góc nhìn thứ nhất).
   - *Nguyên lý:* Bộ lọc Ego-Filter chỉ bắt tay vươn từ đáy khung hình lên (loại trừ tay người đối diện). Ký hiệu thủ ngữ dịch thành tiếng nói tiếng Việt phát to qua loa điện thoại hoặc loa I2S trên vành mũ.
2. **Chế độ 2: POV · Avatar (`pov-avatar`)**
   - *Đối tượng:* Người câm & điếc bẩm sinh (không nghe và không nói được).
   - *Nguyên lý:* Ký hiệu của người dùng dịch thành tiếng nói ra loa; Lời nói của người đối diện (thu qua micro liên tục bằng Web Speech STT) được hiển thị thành phụ đề chữ to và **Robot / Avatar ảo trên màn hình** mô phỏng lại bằng ngôn ngữ ký hiệu.
3. **Chế độ 3: Quan Sát Đối Diện (`observer`)**
   - *Đối tượng:* Người bình thường đeo mũ hoặc dùng webcam nhìn người câm đối diện.
   - *Nguyên lý:* Phân tích khung xương toàn thân (Pose) kết hợp 21 khớp ngón tay, tự động lật đối xứng góc nhìn để dịch chính xác cử chỉ của người đối diện.
4. **Chế độ 4: Trợ Thính Lọc Ồn (`hearing`)**
   - *Đối tượng:* Người nghe kém kết nối tai nghe không dây Bluetooth.
   - *Nguyên lý:* Bộ xử lý tín hiệu âm thanh số (Web Audio DSP) lọc bỏ tạp âm tần số thấp (&lt; 120Hz), nén dải động (Compressor) và khuếch đại giọng nói trực diện vào tai nghe, đồng thời hiển thị phụ đề thời gian thực.
5. **Chế độ 5: Học Tập (`learn`)**
   - *Phần 1 - Luyện phát âm:* Người câm điếc luyện nói bằng cách soi gương khẩu hình miệng (AI FaceLandmarker đo độ mở hàm, độ dẹt/tròn môi) và bắt đúng dải tần số F0 (Pitch YIN Detector tính bằng Hz) để học cách tự phát âm chuẩn xác.
   - *Phần 2 - Gia sư thủ ngữ:* Học các ký hiệu VSL qua hình mẫu chuyển động của Avatar.
6. **Chế độ 6: Luyện Phát Âm (`speech-tutor`)**
   - *Đối tượng:* Người khiếm thính luyện nói chuẩn âm bảng chữ cái, ghép từ, ghép câu.
   - *Nguyên lý:* Chấm điểm phát âm theo khẩu hình và tần số giọng nói theo cấu hình `SPEECH_TUTOR` tại `src/config/modes.js`.
7. **Chế độ 7: Trợ Năng Khiếm Thị (`blind`)**
   - *Đối tượng:* Người khiếm thị.
   - *Nguyên lý:* Đọc thủ ngữ qua Audio Description và rung Haptic, học làm ký hiệu bằng âm thanh theo cấu hình `BLIND` tại `src/config/modes.js`.
8. **Chế độ 8: Cài Đặt Hệ Thống (`settings`)**
   - *Đối tượng:* Mọi người dùng.
   - *Nguyên lý:* Quản lý cỡ chữ, giao diện, camera, âm thanh và thiết bị IoT theo cấu hình `SETTINGS` tại `src/config/modes.js`.

---

## 🔬 2. Tham Chiếu Nghiên Cứu ĐH Bách Khoa & Tính Pháp Lý Bản Quyền

- Dự án tham chiếu các nghiên cứu tiêu biểu tại Việt Nam: đề tài **"Speak Your Mind"** (ĐH Bách Khoa TP.HCM - HCMUT) và luận văn tốt nghiệp VSL (`thanhsang298/Viet-Nam-Sign-Language-Recognition...`).
- **Kế thừa khoa học:** Áp dụng nguyên lý biểu diễn đặc trưng kép (Relative + Absolute), cửa sổ chuẩn hóa thời gian **35 timesteps** và bổ sung bộ từ vựng y tế (Khẩu trang, Rửa tay, Sốt, Ho, Cách ly...).
- **Độc lập và tuân thủ bản quyền:** Toàn bộ thuật toán được nhóm tự viết mới 100% bằng JavaScript ES Modules hiện đại, chạy hoàn toàn trên client bằng WebGL GPU, không phụ thuộc server hay copy file model mã nguồn đóng.

---

## ⚡ 3. Tối Ưu Tốc Độ Khởi Động & Giảm Độ Trễ (< 15ms, 60 FPS)

- **Local WASM Runtime:** MediaPipe WASM runtime được tích hợp sẵn nội bộ trong thư mục `public/wasm/`, loại bỏ phụ thuộc CDN jsDelivr, cho phép ứng dụng khởi động tức thì (&lt; 2 giây) và hoạt động 100% offline không cần Internet.
- **Offscreen Canvas Downscaling (256x192):** Giảm tải 6 lần băng thông WebGL GPU so với khung hình 640x480 mà vẫn giữ trọn độ chính xác 21 khớp ngón tay.
- **One-Euro Filter:** Bộ lọc thích ứng tự động làm mịn khi bàn tay giữ yên và phản hồi tức thì khi vung tay nhanh.
- **Lật Camera Chuẩn:** Camera trước tự động lật gương (Mirrored) để người dùng soi tự nhiên; Camera sau POV giữ nguyên chiều thực tế; có nút đảo chiều thủ công lưu vào localStorage.

---

## 📡 4. Tích Hợp Phần Cứng Raspberry Pi 4 Model B (4GB) + Camera OV5647 & Đóng Gói App Di Động

- **Mũ SignCam Raspberry Pi 4B + OV5647 (Kiến trúc Split-Wearable):** Thư mục `scripts/rpi4_edge/` cung cấp dịch vụ Edge Daemon Python đầy đủ cho **Raspberry Pi 4 Model B (4GB RAM)** chạy Raspberry Pi OS Bookworm 64-bit:
  - Camera **OV5647 (5MP, 3.6mm, MIPI CSI-2 15-pin, 0 chân GPIO)** khóa mode sensor binning 4:3 `640×480 @ 58.9 FPS` (Full FoV 100%, không bị crop 16:9), truyền WebSocket PULL (`ws://192.168.4.1:81`) và HTTP MJPEG (`http://192.168.4.1/stream` / `signcam.local`).
  - Màn hình phụ đề **TFT ST7735 1.44"** qua Hardware SPI0 (`GPIO 11/10/8/25/27`) hiển thị Tiếng Việt Unicode có dấu.
  - Âm thanh **I2S Full-Duplex** (`GPIO 18/19/20/21`) nối Micro INMP441 (`3.3V`) và Loa MAX98357A (`5V`), hỗ trợ dự phòng Jack 3.5mm / Bluetooth 5.0.
  - Kiến trúc AI Biên Kép: vừa phát Companion Streamer tới điện thoại/APK, vừa hỗ trợ chạy độc lập PWA + `onnxruntime` ARM64 trên 4GB RAM. *(Lưu trữ tham chiếu MCU cũ giữ tại `firmware/` và `archive/esp32s3-baseline-2026-12/`.)*
- **Đóng gói App Android Native (Capacitor):** Đọc hướng dẫn chi tiết tại `docs/capacitor.md` để đóng gói web app thành file `.apk` cài đặt trực tiếp lên điện thoại Android.

---

## 🚀 5. Hướng Dẫn Chạy & Kiểm Thử

### Cài đặt và chạy:
```bash
npm install
npm run dev
```
Truy cập: `http://localhost:5173` trên máy tính hoặc `http://IP_LAN:5173` trên điện thoại.

### Chạy Unit Tests tự động:
```bash
npm run test
```
*Toàn bộ kiểm thử tự động: Vitest 423/423 tests PASS (59 test files) + pytest 45/45 PASS cho Feature Extraction, 35-step Resampler, DTW Classifier, Decision Gate, Static Heuristics và 8 Chế độ — Baseline 2026-11-05, xem BASELINE_STAGE0.md.*

### Build đóng gói sản phẩm:
```bash
npm run build
```
Bản build sản phẩm được đóng gói sạch vào thư mục `dist/` sẵn sàng deploy lên Firebase Hosting.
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
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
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

## 📊 7. Dataset Hệ Thống Dịch Ngôn Ngữ Ký Hiệu VSL---

## ðŸ—ï¸ 6. Kiáº¿n TrÃºc Source Code Há»‡ Thá»‘ng Nháº­n Diá»‡n & Dá»‹ch NgÃ´n Ngá»¯ KÃ½ Hiá»‡u

### 6.1 Cáº¥u TrÃºc ThÆ° Má»¥c Source Code
```
src/
â”œâ”€â”€ audio/                    # Xá»­ lÃ½ Ã¢m thanh: TTS, STT, DSP, Pitch detection
â”‚   â”œâ”€â”€ tts.js               # Text-to-Speech Engine (Web Speech API)
â”‚   â”œâ”€â”€ stt.js               # Speech-to-Text Engine (Web Speech API)
â”‚   â”œâ”€â”€ dsp.js               # Digital Signal Processing (Filter, Compressor)
â”‚   â”œâ”€â”€ pitch.js             # Pitch Detection (YIN Algorithm)
â”‚   â””â”€â”€ tones.js             # Tone Generator
â”œâ”€â”€ vision/                  # Computer Vision Pipeline (MediaPipe)
â”‚   â”œâ”€â”€ handEngine.js        # Hand Landmarker Engine (21 landmarks)
â”‚   â”œâ”€â”€ faceEngine.js        # Face Landmarker Engine (52 blendshapes)
â”‚   â”œâ”€â”€ poseEngine.js        # Pose Landmarker Engine (33 landmarks)
â”‚   â”œâ”€â”€ frameSource.js       # Frame preprocessing (256x192, CLAHE)
â”‚   â”œâ”€â”€ handEngine.js        # Hand detection + One-Euro Filter
â”‚   â”œâ”€â”€ primarySignerTracker.js  # Tracking ngÆ°á»i kÃ½ chÃ­nh
â”‚   â”œâ”€â”€ smoothing.js         # One-Euro Filter implementation
â”‚   â””â”€â”€ mediapipeLoader.js   # WASM Loader (offline-first)
â”œâ”€â”€ recognition/             # Nháº­n diá»‡n & Dá»‹ch ngÃ´n ngá»¯ kÃ½ hiá»‡u
â”‚   â”œâ”€â”€ pipelines/
â”‚   â”‚   â”œâ”€â”€ povPipeline.js   # Pipeline POV (Ego-centric)
â”‚   â”‚   â””â”€â”€ observerPipeline.js # Pipeline Observer (3rd person)
â”‚   â”œâ”€â”€ features/
â”‚   â”‚   â”œâ”€â”€ povFeatures.js   # Feature extraction POV (162 dims)
â”‚   â”‚   â””â”€â”€ observerFeatures.js # Feature extraction Observer
â”‚   â”œâ”€â”€ dtwClassifier.js     # Dynamic Time Warping Classifier
â”‚   â”œâ”€â”€ signNetInference.js  # SignNet2 ONNX Inference (161 classes)
â”‚   â”œâ”€â”€ dtwClassifier.js     # DTW Classifier vá»›i Sakoe-Chiba Band
â”‚   â”œâ”€â”€ resampler.js         # Resample 35 timesteps
â”‚   â””â”€â”€ signNetInference.js  # SignNet ONNX Inference
â”œâ”€â”€ conversation/            # Xá»­ lÃ½ há»™i thoáº¡i & NLP
â”‚   â”œâ”€â”€ vietnameseToSignParser.js  # Parser Tiáº¿ng Viá»‡t -> Gloss VSL
â”‚   â”œâ”€â”€ sentenceBuilder.js   # XÃ¢y dá»±ng cÃ¢u tá»« gloss
â”‚   â”œâ”€â”€ predictor.js         # Dá»± Ä‘oÃ¡n tá»« tiáº¿p theo
â”‚   â””â”€â”€ sentenceBuilder.js   # Sentence Builder
â”œâ”€â”€ avatar/                  # Robot Avatar 3D
â”‚   â”œâ”€â”€ VRMAvatarEngine.js   # VRM Engine (Three.js + Kalidokit)
â”‚   â”œâ”€â”€ threeAvatarRenderer.js   # 2D Canvas Fallback Renderer
â”‚   â”œâ”€â”€ humanoidAvatarController.js # Humanoid Controller
â”‚   â”œâ”€â”€ landmarkAvatarMapper.js    # MediaPipe -> Avatar Mapping
â”‚   â””â”€â”€ signAvatar.js        # Sign Avatar Renderer
â”œâ”€â”€ blind/                   # Module khiáº¿m thá»‹
â”‚   â”œâ”€â”€ mobilityAssistant.js # Radar + Audio Description + Haptic
â”‚   â”œâ”€â”€ audioDescription.js  # MÃ´ táº£ mÃ´i trÆ°á»ng báº±ng giá»ng nÃ³i
â”‚   â””â”€â”€ hapticFeedback.js    # Haptic Feedback Engine
â”œâ”€â”€ recognition/             # Modules nháº­n diá»‡n chuyÃªn biá»‡t
â”‚   â”œâ”€â”€ signNetInference.js  # SignNet ONNX Inference
â”‚   â””â”€â”€ ...
â”œâ”€â”€ config/                  # Cáº¥u hÃ¬nh há»‡ thá»‘ng
â”‚   â”œâ”€â”€ modes.js             # 8 User Modes configuration
â”‚   â”œâ”€â”€ constants.js         # Constants (paths, resolutions)
â”œâ”€â”€ data/                    # Data Management
â”‚   â”œâ”€â”€ datasetStore.js      # Dataset Store (IndexedDB)
â”‚   â”œâ”€â”€ vocabulary.js        # Vocabulary VSL (115+ gloss)
â”‚   â””â”€â”€ signLibrary.js       # Sign Library (poses, handshapes)
â”œâ”€â”€ ui/                      # User Interface
â”‚   â”œâ”€â”€ render/              # Renderers (Canvas, Three.js)
â”‚   â”œâ”€â”€ controllers/         # Controllers per mode
â”‚   â””â”€â”€ effects/             # Visual Effects
â””â”€â”€ utils/                   # Utilities
    â”œâ”€â”€ adaptiveBudgetController.js  # Adaptive Compute Budget
    â””â”€â”€ gestureSpamGuard.js    # Anti-spam gesture detection
```

### 6.2 CÃ¡c Module Cá»‘t LÃµi (Core Modules)

| Module | File | Chá»©c nÄƒng chÃ­nh | Dependency |
|--------|------|-----------------|------------|
| HandEngine | src/vision/handEngine.js | Hand Landmarker + One-Euro Filter | MediaPipe Tasks Vision |
| FaceEngine | src/vision/faceEngine.js | Face Mesh 52 blendshapes | MediaPipe Tasks Vision |
| PoseEngine | src/vision/poseEngine.js | 33 landmarks Pose Estimation | MediaPipe Tasks Vision |
| PovPipeline | src/recognition/pipelines/povPipeline.js | Pipeline POV (Ego-centric) | HandEngine + DTW |
| ObserverPipeline | src/recognition/pipelines/observerPipeline.js | Pipeline Observer (3rd person) | Pose + Hand + DTW |
| SignNetInference | src/recognition/signNetInference.js | SignNet2 ONNX Inference (161 classes) | ONNX Runtime Web |
| DTW Classifier | src/recognition/dtwClassifier.js | DTW Classifier vá»›i Sakoe-Chiba Band | Custom JS |
| VietnameseToSignParser | src/conversation/vietnameseToSignParser.js | Parse Tiáº¿ng Viá»‡t -> Gloss VSL | Custom NLP |
| VRMAvatarEngine | src/avatar/VRMAvatarEngine.js | VRM Avatar + Kalidokit | Three.js + Kalidokit |
| SignAvatarRenderer | src/ui/render/signAvatar.js | Render Sign Avatar (2D/3D) | Canvas/Three.js |

### 6.3 Luá»“ng Dá»¯ Liá»‡u (Data Flow)

```
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
                                    â†“
                            PrimarySignerTracker (lock signer)
                                    â†“
                    â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”´â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
                    â–¼                                 â–¼
              PovPipeline (Ego)                  ObserverPipeline
                    â†“                                 â–¼
              DTW Classifier                    ObserverPipeline
                    â†“                                 â–¼
              SignNetInference (ONNX)           DTW + SignNet
                    â†“                                 â–¼
              VietnameseToSignParser           VietnameseToSignParser
### 7.2 Äáº·c Táº£ Ká»¹ Thuáº­t Dataset

| Dataset | KÃ­ch thÆ°á»›c | Äá»‹nh dáº¡ng | MÃ´ táº£ | Nguá»“n |
|---------|-----------|-----------|-------|-------|
| VOYA_VSL (VOYA) | 27.1 MB | JSON + NPZ | 161 lá»›p VSL, centroids DTW Barycenter | HuggingFace kateht/VOYA_VSL |
| INSING1 Landmarks | 6.6 MB | CSV | 21 landmarks Ã— N frames, raw | INSING1 Dataset |
| ASL Static Landmarks | 3.4 MB | NPY | Static hand landmarks (train/test) | ASL Dataset |
| VSL Real Templates | 27.1 MB | JSON | 161 centroids (DTW Barycenter) | VOYA_VSL Derived |
| Train/Test NPZ | 27.9 / 14.7 MB | NPZ | Feature vectors 162-dims Ã— 35 timesteps | VOYA_VSL Derived |
| INSING1 Landmarks NPY | 3.4 MB | NPY | Train/Test split static landmarks | INSING1 Derived |
| Bigram/Trigram LM | ~50 KB | JSON | N-gram Language Model VSL | VOYA_VSL Derived |
| SignNet ONNX | 1.1 MB | ONNX | SignNet2 Int8 Quantized | Custom Trained |
| MediaPipe Tasks | ~13 MB | .task | Hand/Pose/Face/Gesture Landmarkers | Google MediaPipe |

### 7.3 Äáº·c TrÆ°ng Feature Vector (162 Dimensions)

Feature Vector (162 dims) = [
  Hand_Left:  [x,y,z] Ã— 21 landmarks = 63 dims
  Hand_Right: [x,y,z] Ã— 21 landmarks = 63 dims
  
  Relative_Left:  [dx,dy,dz] Ã— 20 joints = 60 dims
  Relative_Right: [dx,dy,dz] Ã— 20 joints = 60 dims
  
  Pose_Upper: [Shoulder_L, Shoulder_R, Elbow_L, Elbow_R, Wrist_L, Wrist_R]
  
  // Normalized: Wrist-centered, Scale-invariant, Rotation-invariant
]

Total: 162 dimensions per frame
Sequence: 35 timesteps (fixed window)

### 7.4 Vocabulary & Language Model

| Loáº¡i | Sá»‘ lÆ°á»£ng | Nguá»“n |
|------|----------|-------|
| VSL Gloss (Vocabulary) | 115+ gloss | VOYA_VSL + Custom |
| VSL Classes (SignNet) | 161 classes | VOYA_VSL (161 classes) |
| Bigram LM | ~2,500 pairs | VOYA_VSL Derived |
| Trigram LM | ~8,000 triples | VOYA_VSL Derived |
| Baseline VSL | 15 cÃ¢u cÆ¡ báº£n | Custom Curriculum |
| Sign Language Dictionary | 100+ poses | Sign Library |

### 7.5 Data Pipeline (Training â†’ Inference)

Raw Data (PDF/Video) â†’ Extract Frames â†’ MediaPipe Landmarks
                                    â†“
Feature Extraction (162-dim) â†’ Normalize (Wrist-centered)
                                    â†“
Sequence Resample â†’ 35 Timesteps (Fixed Window)
                                    â†“
Train/Test Split (Signer-Independent, 80/20)
                                    â†“
DTW Barycenter Averaging â†’ 161 Centroids (Templates)
                                    â†“
SignNet2 Training (ONNX) + DTW Templates
                                    â†“
Inference: Frame â†’ Features â†’ DTW + SignNet â†’ Gloss â†’ Sentence

### 7.5 Nguá»“n Dá»¯ Liá»‡u & License

| Nguá»“n Dá»¯ Liá»‡u | License | TrÃ­ch Dáº«n Báº¯t Buá»™c |
|--------------|---------|-------------------|
| VOYA_VSL (HuggingFace kateht/VOYA_VSL) | Dataset License | Báº¯t buá»™c: Data sourced from VOYA_VSL (HuggingFace, Kateht) |
| INSING1 Landmarks | Original License | Theo license gá»‘c |
| ESCV / ASL Static | Original License | Theo license gá»‘c |
| GiÃ¡o TrÃ¬nh Scan VSL (PDF 223MB) | Copyright | KHÃ”NG Ä‘Ã³ng gÃ³i - Chá»‰ tham kháº£o ná»™i bá»™ |
| Code SignCam | MIT (Repo) | Ghi nguá»“n repo GitHub |

> âš ï¸ LÆ°u Ã½ quan trá»ng: PDF giÃ¡o trÃ¬nh VSL scan (223MB) cÃ³ báº£n quyá»n - KHÃ”NG Ä‘Æ°á»£c phÃ¢n phá»‘i. Chá»‰ sá»­ dá»¥ng ná»™i bá»™. Dataset trong gÃ³i chá»‰ chá»©a dá»¯ liá»‡u Ä‘Ã£ xá»­ lÃ½ (features, centroids, metadata).

---

## ðŸ“¦ 8. PhÃ¡t HÃ nh & Triá»ƒn Khai (Deployment)

### 8.1 GÃ³i PhÃ¡t HÃ nh (Release Packages v2.9.0)
| GÃ³i | File | KÃ­ch thÆ°á»›c | Ná»™i dung |
|-----|------|------------|----------|
| Source | signcam-source-v2.9.0.zip | 64.8 MB | ToÃ n bá»™ source code |
| Dataset | signcam-dataset-v2.9.0.zip | 82.4 MB | Dataset VSL (161 classes) |
| Models | signcam-models-v2.9.0.zip | 42.9 MB | MediaPipe + ONNX + VRM |
| APK Android | SignCamHat.apk | 101 MB | APK Debug (tag apk-v2.9.0) |

### 8.2 Kiá»ƒm Chá»©ng TrÆ°á»›c PhÃ¡t HÃ nh (Quality Gates)
```bash
# 1. Tá»± Ä‘á»™ng Ä‘Ã³ng gÃ³i
node scripts/package-release.mjs --dry-run   # RÃ  soÃ¡t danh sÃ¡ch file
node scripts/package-release.mjs             # Táº¡o 3 gÃ³i zip + MANIFEST + SHA256

# 2. Kiá»ƒm chá»©ng tá»± Ä‘á»™ng (Quality Gates)
node scripts/verify-release-packages.mjs
# â†’ Giáº£i nÃ©n â†’ npm run build â†’ vitest (618/618) â†’ load dataset â†’ PASS
```

### 8.3 GitHub Releases
| Release | Tag | Assets | MÃ´ táº£ |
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

## ðŸ“œ 9. License & TrÃ­ch Dáº«n

| Nguá»“n | License | YÃªu Cáº§u Khi CÃ´ng Khai |
|-------|---------|----------------------|
| VOYA_VSL (HuggingFace kateht/VOYA_VSL) | Dataset License | Báº¯t buá»™c: Data sourced from VOYA_VSL (HuggingFace, Kateht) |
| INSING1 | Original License | Theo license gá»‘c |
| Code SignCam | MIT (Repo) | Ghi nguá»“n repo GitHub |
| MediaPipe / ONNX / Three.js / Kalidokit | Apache 2.0 / MIT | Ghi nháº­n thÆ° viá»‡n |

> LÆ°u Ã½: PDF giÃ¡o trÃ¬nh VSL scan (223MB) KHÃ”NG Ä‘Ã³ng gÃ³i - cÃ³ báº£n quyá»n. Chá»‰ sá»­ dá»¥ng ná»™i bá»™. Dataset trong gÃ³i chá»‰ chá»©a dá»¯ liá»‡u Ä‘Ã£ xá»­ lÃ½ (features, centroids, metadata).

---

## ðŸ™ Lá»i Cáº£m Æ n & TÃ i Liá»‡u Tham Kháº£o

- VOYA_VSL Dataset (HuggingFace, Kateht) â€” Dá»¯ liá»‡u VSL tháº­t tá»« ngÆ°á»i Äiáº¿c
- INSING1 â€” Landmark dataset bÃ n tay
- MediaPipe / ONNX Runtime / Three.js / Kalidokit â€” ThÆ° viá»‡n open-source tuyá»‡t vá»i
- Äá» tÃ i KHKT 2026 â€” Há»— trá»£ tÃ i chÃ­nh & hÆ°á»›ng dáº«n khoa há»c

---

> Má»¥c tiÃªu: XÃ¢y dá»±ng cÃ´ng nghá»‡ há»— trá»£ ngÆ°á»i khuyáº¿t táº­t tiáº¿p cáº­n cÃ´ng nghá»‡, hÃ²a nháº­p xÃ£ há»™i, tá»± chá»§ cuá»™c sá»‘ng â€” "CÃ´ng nghá»‡ vÃ¬ cá»™ng Ä‘á»“ng, khÃ´ng Ä‘á»ƒ ai bá»‹ bá» láº¡i phÃ­a sau"

PhÃ¡t triá»ƒn bá»Ÿi: Khoa Phan (Lead AI Engineer) & Äá»™i ngÅ© KHKT TrÆ°á»ng THPT
Dá»± Ã¡n: KHKT Quá»‘c Gia 2026 â€” MÅ© ThÃ´ng Minh AI SignCam Hat
                    â†“                                 â–¼
              SentenceBuilder â†’ TTS            SentenceBuilder â†’ TTS
                    â†“                                 â–¼
              â”Œâ”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”
              â”‚         Robot Avatar 3D             â”‚
              â”‚  (VRM + Kalidokit + Live Mirror)   â”‚
              â””â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”˜
```

---

## ðŸ“Š 7. Dataset Há»‡ Thá»‘ng Dá»‹ch NgÃ´n Ngá»¯ KÃ½ Hiá»‡u VSL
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
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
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

## 📊 7. Dataset Hệ Thống Dịch Ngôn Ngữ Ký Hiệu VSL---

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
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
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

## 📊 7. Dataset Hệ Thống Dịch Ngôn Ngữ Ký Hiệu VSL---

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
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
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

## 📊 7. Dataset Hệ Thống Dịch Ngôn Ngữ Ký Hiệu VSL---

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
Camera/RPi4-OV5647 → FrameSource (256x192) → HandEngine → OneEuroFilter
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