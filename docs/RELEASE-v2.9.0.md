# SignCam AI v2.9.0 — Gói phát hành (Source + Dataset + Models)

**Dự án:** KHKT SignCam — Hệ sinh thái Trợ lý AI Đa Giác Quan (dịch Ngôn ngữ Ký hiệu VSL 2 chiều, hỗ trợ khiếm thị & khiếm vị).
**Repo:** `github.com/phanhoangdangkhoa20042009-ctrl/KHKT-SignCam` · **Tag:** `v2.9.0` · **Commit:** xem `MANIFEST-v2.9.0.json`

---

## 1. Các gói trong release

| Gói | File | Nội dung |
|---|---|---|
| **source** | `signcam-source-v2.9.0.zip` | Toàn bộ mã nguồn: app web (Vite/JS), app Android (Capacitor), firmware ESP32-S3, scripts, tests, docs. Build + chạy được ngay. |
| **dataset** | `signcam-dataset-v2.9.0.zip` | Dataset hệ thống dịch Ngôn ngữ Ký hiệu: template/centroid 161 lớp VSL thật, feature train/test, landmark dataset thô, nhãn, metadata, bigram/trigram, 15 mẫu VSL cơ bản. |
| **models** | `signcam-models-v2.9.0.zip` | Model chạy offline: MediaPipe task (hand/pose/face/gesture), ONNX (SignNet2, MouthNet, AudioNet), avatar VRM, model registry. |
| **manifest** | `MANIFEST-v2.9.0.json` + `SHA256SUMS.txt` | sha256 + dung lượng + danh sách file bị loại của từng gói. |

> APK Android phát hành riêng: tag **`apk-v2.9.0`** (asset `SignCamHat.apk`, 101 MB). Không nằm trong gói này.

## 2. Chạy thử từ gói source

```bash
unzip signcam-source-v2.9.0.zip && cd <thư mục giải nén>
npm ci                 # cài dependency (node 18+)
npm run build          # build production -> dist/
npm run preview        # chạy bản build
npm test               # 618 unit/integration test
npm run typecheck      # kiem tra TypeScript (tsc, 0 loi)
```
Ứng dụng cần **camera** (webcam hoặc ESP32-S3 qua bridge daemon `scripts/web_viewer.py` cổng 5000). Mọi model nạp **cục bộ** — không gọi CDN, không gửi ảnh ra ngoài.

## 3. Nội dung gói dataset

| File | Kích thước | Mô tả |
|---|---|---|
| `data/processed/vsl_real_templates.json` | 27.1 MB | 161 lớp VSL — centroid (DTW barycenter) mỗi lớp, nguồn VOYA_VSL |
| `data/processed/real_vsl_train.npz` / `real_vsl_test.npz` | 27.9 / 14.7 MB | Feature vector 162 chiều × 35 timestep, tập train/test đã chia (signer-independent) |
| `data/raw/insing1_landmark_dataset.csv` | 6.6 MB | Landmark 21 khớp bàn tay thô (INSING1) |
| `data/raw/asl_static_landmarks/*.npy` | 3.4 MB | Landmark tĩnh ASL (train/test) |
| `data/raw/vsl_labels_huggingface.json` | 0.15 MB | Nhãn lớp VSL (HuggingFace VOYA_VSL) |
| `data/processed/real_vsl_metadata.json` | 30 KB | Metadata: nguồn, dialect, độ dài chuỗi, số lớp |
| `data/processed/vsl_trigrams_trained.json`, `vsl_bigrams_trained.json` | 50 KB | Ngữ pháp VSL 2/3 ngữ |
| `src/data/defaultDataset.js` | 30 KB | 15 mẫu VSL cơ bản dùng lúc khởi động |
| `models/model_registry.json` | 10 KB | Registry model (đường dẫn + hash) |

**Cấu trúc feature (162 chiều):** xem `src/recognition/features/` trong gói source.

## 4. Nguồn dữ liệu & license

| Nguồn | Dùng cho | Ghi chú |
|---|---|---|
| **VOYA_VSL** (HuggingFace, Kateht) | 161 lớp VSL thật + centroid + nhãn | Theo license của dataset trên HuggingFace — **bắt buộc trích dẫn khi phát hành công khai** |
| **INSING1** | Landmark bàn tay thô | Theo license của bộ dữ liệu gốc |
| **ESCV / ASL static** | Đánh giá chéo, landmark tĩnh | Theo license gốc |
| **Giáo trình scan VSL** (PDF) | **KHÔNG** đóng gói | Có bản quyền → không phát hành |

> Bộ dữ liệu trong gói là **dữ liệu đã xử lý** (feature/centroid) của hệ thống. Khi công bố ra ngoài KHKT, vui lòng dẫn nguồn theo bảng trên.

## 5. Kiểm chứng gói

```bash
node scripts/verify-release-packages.mjs     # giai nen -> build -> test -> load dataset
```
Gói `source` phải build được và chạy đủ 618 test; gói `dataset` phải parse được toàn bộ JSON/NPZ; sha256 trong `SHA256SUMS.txt` phải khớp.

## 6. Kiến trúc tóm tắt

```
Web (Vite + Three.js + MediaPipe)  ─┬─ Thị giác: HandLandmarker / Pose / Face (GPU, WASM cục bộ)
                                    ├─ Nhận dạng: Hierarchical Clustering + DTW, SignNet2 (ONNX)
                                    ├─ Lọc: One-Euro Filter + FrameQualityChecker (Quality Gate 3)
                                    ├─ Avatar: Robot 3D (VRM + Kalidokit retarget landmark thật)
                                    └─ Ngoài ra: TTS tiếng Việt, Robot Avatar 3D, Luyện phát âm (viseme)
ESP32-S3 (mũ)  ── Camera VGA ── WebSocket ── Zero-lag frame ──> Web
                 ── TFT ST7735 1.44" + Loa MAX98357A + Mic INMP441
```
