# KẾ HOẠCH ML CHI TIẾT — NGHIÊN CỨU GIÁO TRÌNH VSL & NÂNG CẤP MÔ HÌNH

> **Phiên bản:** 2.0 — Viết lại chi tiết cho Gemini agent tự thực thi  
> **Dự án:** SignCam KHKT — Hệ Thống Trợ Năng Giao Tiếp Thông Minh Hai Chiều  
> **Nguồn tài liệu:** `[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành (Trần Thị Thiệp Cb).pdf` (123.8 MB, 236 trang scan)  
> **Baseline bắt buộc duy trì:** Vitest ≥ 531/531 PASS | Pytest ≥ 49/49 PASS  
> **Ngày tạo:** 2026-11-15

---

## 0. SCOPE LOCK — HỢP ĐỒNG PHẠM VI

### Việc được phép làm (In-Scope):
1. Tạo/sửa các file Python trong `src/khkt_signcam/models/` và `src/khkt_signcam/tests/`
2. Tạo/sửa các file JS trong `src/data/curriculum/`, `src/conversation/`, `src/recognition/`
3. Tạo data artifacts trong `data/processed/` và `data/raw/textbook_scans/`
4. Thêm test trong `tests/unit/` và `src/khkt_signcam/tests/`
5. Cập nhật `models/model_registry.json` khi có ONNX model mới

### Việc ngoài phạm vi (Out-of-Scope — phải xin phép riêng):
- Không sửa firmware ESP32-S3 (`firmware/`)
- Không sửa cấu hình Firebase (`firebase.json`, `.firebaserc`)
- Không tự cài package mới ngoài danh mục `.venv` hiện có
- Không sửa `src/main.js` hay `src/config/modes.js` trừ khi cần tích hợp model mới
- Không tự deploy lên Firebase

### Điều kiện dừng bắt buộc (Hard Stop):
- Nếu Vitest < 531 sau bất kỳ thay đổi nào → rollback ngay
- Nếu Pytest < 49 sau bất kỳ thay đổi nào → rollback ngay

---

## 1. MỤC TIÊU & CHỈ SỐ THÀNH CÔNG (MLE-01)

### Trạng thái hiện tại (Baseline đã có):
| Hệ thống | Model | Classes | Accuracy | Latency |
|---------|-------|---------|----------|---------|
| DTW Classifier (JS) | `real_vsl_dynamic_centroids` | 161 | 100% (train) | 8.4ms |
| InSing1 (JS) | `insing1_international_sign` | 20 | 99.95% | 1.2ms |
| ASL Fingerspelling (JS) | `asl_fingerspelling_classifier` | 26 | 95.37% | 0.8ms |
| VSL N-gram LM (JSON) | `vsl_ngram_language_model` | — | perplexity 7.67 | 2.1ms |
| **SignNet ONNX INT8** | `signnet_int8` | 161 | **90.89%** | <14.5ms |

### Vấn đề cần giải quyết:
1. **SignNet 90.89%** → cần đạt ≥ 92.5% Top-1 Accuracy trên 10 chủ đề chuẩn hoá giáo trình
2. **Chỉ có 161 classes** từ VOYA_VSL, chưa phủ 10 chủ đề đầy đủ của giáo trình Trần Thị Thiệp
3. **Không có pipeline dịch Voice→Sign** (chỉ có Sign→Voice một chiều cơ bản)
4. **N-gram LM nhỏ** (239 bigrams, 223 trigrams) → cần mở rộng từ dữ liệu giáo trình

### Chỉ số thành công:
| Metric | Target | Guardrail |
|--------|--------|-----------|
| Top-1 Accuracy (10 chủ đề) | ≥ 92.5% | — |
| Top-5 Accuracy | ≥ 98.0% | — |
| Macro F1-score | ≥ 0.91 | — |
| WER (Continuous Sign) | ≤ 16.5% | — |
| Inference Latency | ≤ 14.5 ms/frame | ≤ 20ms (hard cap) |
| RAM trình duyệt | ≤ 120 MB | ≤ 150 MB |
| `cuu_toi` nhầm `chao_ban` | 0.0% | 0.0% (absolute) |

---

## 2. PHASE 1 — BÓC TÁCH GIÁO TRÌNH PDF SCAN (Multimodal Ingestion)

> **Trạng thái:** CHƯA LÀM  
> **Điều kiện:** PDF là ảnh scan (162+ JPEG streams, không có text layer) → cần OCR/Vision

### GATE A — Đọc trước:
```
read_file("c:/Users/ADMIN/Downloads/KHKT-SignCam/data/raw/...")  # kiểm tra đã có scans chưa
read_file("[studocu.com] ... Trần Thị Thiệp.pdf")               # xác nhận cấu trúc PDF
```

### Task 1.1 — Script trích xuất trang JPEG từ PDF scan

**File cần tạo:** `src/khkt_signcam/models/extract_textbook_pages.py`

**Nội dung cần implement:**
```python
"""
Trích xuất 162+ JPEG image streams từ PDF scan giáo trình Trần Thị Thiệp.
Output: data/raw/textbook_scans/page_001.jpg ... page_236.jpg
Dùng: pypdf hoặc pdf2image (cần xác nhận package có trong .venv)
"""
```

**Lệnh kiểm tra package có sẵn:**
```powershell
.\.venv\Scripts\python -c "import pypdf; print(pypdf.__version__)"
.\.venv\Scripts\python -c "import pdf2image; print('ok')"
.\.venv\Scripts\python -c "from PIL import Image; print('PIL ok')"
```

**Nếu không có package:** Báo cáo cho user, không tự `pip install`. User sẽ quyết định.

**Output mong đợi:**
```
data/raw/textbook_scans/
├── page_001.jpg   # Trang bìa
├── page_002.jpg
├── ...
└── page_236.jpg
```

**Test file:** `src/khkt_signcam/tests/test_extract_textbook_pages.py`
```python
# Test cases:
# 1. Output directory tồn tại sau khi chạy
# 2. Có ít nhất 100 file .jpg được tạo
# 3. Mỗi file .jpg có kích thước > 10KB (không rỗng)
# 4. File page_001.jpg mở được bằng PIL.Image
```

**Lệnh test:**
```powershell
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/test_extract_textbook_pages.py -v
```

---

### Task 1.2 — Phân tích ảnh trang bằng Gemini Vision API

> ⚠️ **QUAN TRỌNG:** PDF là scan ảnh → không thể dùng text extraction. Cần Gemini Vision để bóc tách nội dung.

**File cần tạo:** `src/khkt_signcam/models/analyze_textbook_with_vision.py`

**Cấu trúc JSON output cho mỗi trang:**
```json
{
  "page_number": 64,
  "theme_id": "theme_3_family_relatives",
  "signs_detected": [
    {
      "sign_id": "vsl_thiep_ch03_012",
      "gloss_vi": "Mẹ",
      "gloss_en": "Mother",
      "morphology": {
        "handshape": "OPEN_FLAT_5",
        "orientation": "PALM_INWARD_TOWARD_CHEEK",
        "location": "CHEEK_RIGHT",
        "movement": "GENTLE_TAP_2X",
        "non_manual_marker": "GENTLE_SMILE"
      },
      "usage_example_vi": "Mẹ tôi đi chợ mua thức ăn",
      "vsl_grammar_gloss": "MẸ TÔI CHỢ ĐI THỨC_ĂN MUA"
    }
  ]
}
```

**Output cuối:** `data/processed/vsl_textbook_ontology.json`  
Đây là cơ sở tri thức bất biến của toàn bộ hệ thống.

**Test file:** `src/khkt_signcam/tests/test_textbook_ontology.py`
```python
# Test cases:
# 1. File vsl_textbook_ontology.json tồn tại và parse được
# 2. Có đủ 10 theme_id khác nhau
# 3. Mỗi sign entry có đủ fields: sign_id, gloss_vi, morphology
# 4. Không có NaN hoặc empty string trong gloss_vi
# 5. Tổng số signs >= 100 (giáo trình có 650+ ký hiệu)
```

---

### Task 1.3 — Bản đồ trang theo chủ đề (đã biết từ nghiên cứu)

```python
TEXTBOOK_PAGE_MAP = {
    "intro": range(1, 23),
    "theme_1_alphabet_numbers": range(23, 43),
    "theme_2_self_identity": range(43, 61),
    "theme_3_family_relatives": range(61, 81),
    "theme_4_school_education": range(81, 103),
    "theme_5_occupations_society": range(103, 125),
    "theme_6_food_daily_living": range(125, 147),
    "theme_7_nature_weather": range(147, 165),
    "theme_8_animals_plants": range(165, 183),
    "theme_9_transport_places": range(183, 199),
    "theme_10_homeland_social": range(199, 211),
    "grammar_dialogues": range(211, 237),
}
```

**GATE D cho Phase 1:** ✅ khi `vsl_textbook_ontology.json` tồn tại với ≥ 100 entries.

---

## 3. PHASE 2 — DATA ENGINEERING (Hợp đồng dữ liệu & Tạo lập mẫu)

> **Trạng thái:** Có skeleton (`vsl_textbook_dataset.py`), chưa có real kinematic data

### Data Contract cố định (KHÔNG THAY ĐỔI):
```
X ∈ ℝ^(B × T × D)
  B = 32           (batch size)
  T = 35           (timesteps — ~1.17 giây ở 30FPS)
  D = 162          (feature dim):
      ├─ 12 upper pose landmarks × 3 (vai, khuỷu, cổ tay, mũi, tai)  = 36
      ├─ 21 left hand landmarks × 3                                    = 63
      └─ 21 right hand landmarks × 3                                   = 63
```

### Task 2.1 — Kinematic Synthesizer (tạo mẫu chuyển động từ ontology)

**File cần tạo:** `src/khkt_signcam/models/vsl_kinematic_synthesizer.py`

**Mô tả:** Từ mỗi entry trong `vsl_textbook_ontology.json`, sinh ra chuỗi landmarks (35, 162) dựa trên:
1. `handshape` → vị trí ngón tay tương đối (lookup table)
2. `location` → vị trí cổ tay trong không gian cơ thể
3. `movement` → trajectory nội suy Hermite Spline qua các keyframe
4. `non_manual_marker` → thay đổi nhỏ trong face landmarks (nếu có)

**Các hằng số cần define:**
```python
HANDSHAPE_FINGER_CONFIGS = {
    "OPEN_FLAT_5": [0.0, 0.0, 0.0, 0.0, 0.0],  # 5 ngón duỗi thẳng
    "FIST": [1.0, 1.0, 1.0, 1.0, 1.0],           # 5 ngón gập
    "INDEX_POINT": [0.0, 1.0, 1.0, 1.0, 1.0],    # Trỏ chỉ
    "ILY": [0.0, 0.0, 1.0, 1.0, 0.0],            # I Love You
    # ... thêm theo giáo trình
}

LOCATION_WRIST_POSITIONS = {
    "CHEEK_RIGHT": np.array([0.6, 0.3, 0.1]),
    "CHIN": np.array([0.5, 0.45, 0.1]),
    "FOREHEAD": np.array([0.5, 0.15, 0.1]),
    "CHEST_CENTER": np.array([0.5, 0.65, 0.05]),
    # ... thêm theo giáo trình
}
```

**Test file:** `src/khkt_signcam/tests/test_vsl_kinematic_synthesizer.py`
```python
# Test cases:
# 1. synthesize_sign("chao_ban") → tensor shape (35, 162), không NaN
# 2. synthesize_sign("me_oi")    → tensor shape (35, 162), không NaN
# 3. Hai ký hiệu khác nhau → cosine similarity < 0.95 (phân biệt được)
# 4. synthesize_batch(10 signs) → shape (10, 35, 162)
# 5. Tất cả values trong [-1.0, 1.0] (normalized range)
```

**Lệnh test:**
```powershell
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/test_vsl_kinematic_synthesizer.py -v
```

---

### Task 2.2 — Data Augmentation Pipeline (nâng cấp `vsl_textbook_dataset.py`)

**File cần sửa:** `src/khkt_signcam/models/vsl_textbook_dataset.py`  
**GATE A:** Đọc file trước, diff nhỏ, không rewrite toàn bộ.

**Augmentation matrix cần implement:**
| Technique | Tham số | Mục đích |
|-----------|---------|---------|
| Temporal Warping | ±12% | Người ký nhanh/chậm |
| Spatial 3D Rotation | ±8° quanh trục Y | Camera góc nghiêng |
| Spatial Scale | ±8% | Người dùng ngồi xa/gần |
| Gaussian Noise | σ=0.012 | Nhiễu cảm biến MediaPipe |
| Left-Right Mirror | X → (1−X) | Người thuận tay trái |
| Shoulder Sway | ±3° quanh torso | Chuyển động thân tự nhiên |

**Nâng cấp từ dataset hiện tại:**
- Hiện tại: synthetic sine wave baseline, augment ±10% temporal, ±5% scale
- Cần thêm: Left-Right Mirror, Shoulder Sway, Rotation 3D, kết nối với Kinematic Synthesizer

**Test file cập nhật:** `src/khkt_signcam/tests/test_vsl_textbook_dataset.py` (đã có 4 tests)  
Thêm:
```python
# Test 5: Left-right mirror → wrist_x ≈ (1 - original_wrist_x)
# Test 6: Mirror không tạo NaN
# Test 7: get_curriculum_dataloader(max_difficulty=2) chỉ trả difficulty ≤ 2
```

---

## 4. PHASE 3 — KIẾN TRÚC MODEL SIGNNET 2.0

> **Trạng thái:** `signnet_int8.onnx` đã có (90.89%), cần train lại với dữ liệu 10 chủ đề

### Task 3.1 — Định nghĩa kiến trúc SignNet 2.0 (PyTorch Lightning)

**File cần tạo:** `src/khkt_signcam/models/vsl_signnet2.py`

**Kiến trúc chi tiết (layer-by-layer):**
```python
class SignNet2(pl.LightningModule):
    """
    Input: (B, T=35, D=162)
    
    Stage 1 — Spatial GCN:
      GCN_Layer_1: D=162 → hidden=128, adjacency matrix 33 khớp
      GCN_Layer_2: hidden=128 → hidden=128
      BatchNorm + ReLU + Dropout(0.2)
    
    Stage 2 — Multi-Scale Temporal Conv (MS-TCN):
      Branch_1: Conv1D(kernel=3, dilation=1)  → 64 channels
      Branch_2: Conv1D(kernel=3, dilation=2)  → 64 channels
      Branch_3: Conv1D(kernel=3, dilation=4)  → 64 channels
      Concat → 192 channels → Linear(192→128)
    
    Stage 3 — Bi-GRU:
      BiGRU(input=128, hidden=128, layers=2, dropout=0.2)
      Output: (B, T, 256)   # 128 forward + 128 backward
    
    Stage 4 — Temporal Self-Attention:
      MultiHeadAttention(d_model=256, num_heads=4)
      Pooling: Mean over T dimension → (B, 256)
    
    Stage 5a — Coarse Classifier (10 chủ đề):
      Linear(256→64) → ReLU → Dropout(0.1) → Linear(64→10)
      Loss: CrossEntropyLoss (weight theo class frequency)
    
    Stage 5b — Fine Classifier (per-theme):
      10 nhánh riêng, mỗi nhánh: Linear(256→32) → Linear(32→N_theme)
      Chỉ kích hoạt nhánh của chủ đề được Coarse Classifier chọn
    """
    
    # Hyperparameters:
    learning_rate = 1e-3
    batch_size = 32
    optimizer = "AdamW"
    weight_decay = 1e-4
    scheduler = "CosineAnnealingLR"
    T_max = 100  # epochs
    eta_min = 1e-6
    
    # Loss blending:
    # loss = 0.6 * CrossEntropyLoss(coarse) + 0.4 * FocalLoss(fine, gamma=2.0)
```

**Test file:** `src/khkt_signcam/tests/test_vsl_signnet2.py`
```python
# Test 1: forward pass → output shape (B=4, 10) không lỗi, không NaN
# Test 2: coarse_output.shape == (4, 10), fine_output per theme shape đúng
# Test 3: Tổng params < 2M (đảm bảo fit in RAM 120MB trên browser)
# Test 4: Gradient flow — loss.backward() không lỗi, grad không None
# Test 5: Model save/load state_dict đúng
```

**Lệnh test:**
```powershell
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/test_vsl_signnet2.py -v
```

---

### Task 3.2 — NMM Engine (Non-Manual Markers)

**File cần tạo:** `src/khkt_signcam/models/vsl_nmm_engine.py`

**Input:** 52 facial blendshapes từ MediaPipe FaceLandmarker  
**Output:** {question_type, negation, topic_marker}

```python
NMM_RULES = {
    # Nhướng mày → câu hỏi Yes/No
    "browOuterUpLeft > 0.4 AND browOuterUpRight > 0.4": "YES_NO_QUESTION",
    # Cau mày + miệng mở → câu hỏi Wh-
    "browDownLeft > 0.5 AND browDownRight > 0.5": "WH_QUESTION",
    # Lắc đầu (head rotation Y > 15°) → phủ định
    "headRotY > 15": "NEGATION",
}
```

**Test file:** `src/khkt_signcam/tests/test_vsl_nmm_engine.py`
```python
# Test 1: Input blendshapes nhướng mày → output "YES_NO_QUESTION"
# Test 2: Input blendshapes cau mày   → output "WH_QUESTION"  
# Test 3: Input neutral               → output "NONE"
# Test 4: Không NaN, không exception với input ngẫu nhiên [0,1]
```

---

## 5. PHASE 4 — CURRICULUM TRAINING SCHEDULE

> **Điều kiện:** Phải có `vsl_textbook_ontology.json` và `vsl_kinematic_synthesizer.py` hoàn thành trước

### Task 4.1 — Trainer Script (PyTorch Lightning)

**File cần tạo:** `src/khkt_signcam/models/vsl_textbook_trainer.py`

**Pipeline huấn luyện:**
```python
# Khởi tạo
curriculum = VSLTextbookCurriculum()
model = SignNet2(num_coarse_classes=10, fine_classes_per_theme={...})
trainer = pl.Trainer(max_epochs=110, accelerator="auto")

# 5 giai đoạn curriculum:
CURRICULUM_SCHEDULE = [
    # (epoch_start, epoch_end, max_difficulty, target_accuracy)
    (1,   20,  1, 0.98),   # Giai đoạn 1: Chữ cái + Bản thân
    (21,  45,  2, 0.94),   # Giai đoạn 2: Gia đình + Sinh hoạt
    (46,  75,  3, 0.925),  # Giai đoạn 3: Trường học + Nghề nghiệp
    (76, 100,  4, 0.920),  # Giai đoạn 4: Toàn bộ 10 chủ đề
    (101,110,  4, None),   # Giai đoạn 5: Tối ưu hóa (quantization-aware)
]
```

**Checkpoint strategy:**
```
data/processed/checkpoints/
├── signnet2_stage1_ep20.ckpt
├── signnet2_stage2_ep45.ckpt
├── signnet2_stage3_ep75.ckpt
├── signnet2_stage4_ep100.ckpt   ← Best checkpoint
└── signnet2_final_ep110.ckpt
```

**Lệnh chạy từng giai đoạn:**
```powershell
# Giai đoạn 1 (thử với 5 epochs để verify pipeline)
.\.venv\Scripts\python -m src.khkt_signcam.models.vsl_textbook_trainer --stage 1 --epochs 5 --dry-run
```

**Test file:** `src/khkt_signcam/tests/test_vsl_curriculum_scheduler.py`
```python
# Test 1: Stage 1 chỉ dùng difficulty ≤ 1
# Test 2: Stage chuyển đúng thứ tự 1 → 2 → 3 → 4
# Test 3: Accuracy threshold check - early stop nếu không đạt target
# Test 4: Checkpoint được tạo đúng tên
```

---

### Task 4.2 — ONNX Export & Quantization Pipeline

**File cần tạo:** `src/khkt_signcam/models/vsl_onnx_exporter.py`

**Pipeline 3 bước:**
```
FP32 (PyTorch) → ONNX FP32 → ONNX FP16 → ONNX INT8 (dynamic quant)
```

**Validation contract:**
```python
# Bắt buộc: accuracy drop FP32 → INT8 ≤ 1.5%
assert abs(fp32_accuracy - int8_accuracy) <= 0.015, \
    f"Quantization drop {abs(fp32_accuracy - int8_accuracy):.3f} > 1.5%"

# Bắt buộc: latency INT8 ≤ 14.5ms trên WebAssembly benchmark
assert int8_latency_ms <= 14.5, f"Latency {int8_latency_ms}ms > 14.5ms"

# Bắt buộc: model size INT8 ≤ 2MB
assert int8_size_bytes <= 2_000_000
```

**Output files:**
```
public/models/
├── signnet2_fp32.onnx    # ~6MB, dùng để debug
├── signnet2_fp16.onnx    # ~3MB
└── signnet2_int8.onnx    # ~1.5MB, dùng production (thay signnet_int8.onnx)
```

**Test file:** `src/khkt_signcam/tests/test_onnx_export_and_quantization.py`
```python
# Test 1: ONNX model load được bằng onnxruntime
# Test 2: Input (1, 35, 162) → output (1, 10) không lỗi
# Test 3: FP32 vs INT8 — predictions khớp nhau ≥ 98.5% trên 100 mẫu test
# Test 4: INT8 file size < 2MB
# Test 5: Latency benchmark 100 inferences → mean < 14.5ms
```

**Lệnh test:**
```powershell
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/test_onnx_export_and_quantization.py -v
```

---

## 6. PHASE 5 — BIDIRECTIONAL NLP TRANSLATION

### Task 5.1 — VSL Grammar FST (Finite State Transducer)

**File cần tạo:** `src/khkt_signcam/models/vsl_grammar_fst.py`

**Quy tắc ngữ pháp VSL cần implement:**
```python
FST_RULES = [
    # Rule 1: Thời gian đứng đầu câu
    # Input: "Hôm nay tôi đi học"
    # Output: "HÔM_NAY TÔI ĐI HỌC"  (thời gian giữ nguyên đầu)

    # Rule 2: Phủ định ra sau động từ chính
    # Input: "Tôi không muốn ăn"
    # Output: "TÔI MUỐN ĂN KHÔNG"

    # Rule 3: Từ để hỏi vào cuối câu
    # Input: "Nhà vệ sinh ở đâu"
    # Output: "NHÀ_VỆ_SINH Ở_ĐÂU"  (giữ nguyên — đã ở cuối)

    # Rule 4: Loại bỏ hư từ không có cử chỉ
    # Input: "Tôi đã được ăn cơm rồi"
    # Output: "TÔI ĂN CƠM RỒI"  (bỏ: đã, được)

    # Rule 5: Topic-Comment structure
    # Input: "Quyển sách này của tôi"
    # Output: "SÁCH NÀY TÔI"
]

FUNCTION_WORDS_TO_REMOVE = {
    "thì", "là", "mà", "của", "bị", "được", "đã", "sẽ",
    "đang", "vừa", "mới", "cũng", "vẫn"
}
```

**Test file:** `src/khkt_signcam/tests/test_vsl_grammar_fst.py`
```python
test_cases = [
    ("Tôi không muốn ăn", ["TÔI", "MUỐN", "ĂN", "KHÔNG"]),
    ("Hôm nay trời mưa", ["HÔM_NAY", "TRỜI", "MƯA"]),
    ("Nhà vệ sinh ở đâu", ["NHÀ_VỆ_SINH", "Ở_ĐÂU"]),
    ("Mẹ tôi đi chợ mua thức ăn", ["MẸ", "TÔI", "CHỢ", "ĐI", "THỨC_ĂN", "MUA"]),
]
# Test 1-4: Mỗi test case trên
# Test 5: Input rỗng → output rỗng (không exception)
# Test 6: Input chỉ có hư từ → output rỗng
```

**Lệnh test:**
```powershell
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/test_vsl_grammar_fst.py -v
```

---

### Task 5.2 — Nâng cấp `vietnameseToSignParser.js` (phía Frontend)

**File cần sửa:** `src/conversation/vietnameseToSignParser.js`  
**GATE A:** Đọc toàn bộ file trước, grep tất cả test import file này.

**Việc cần làm:**
1. Tích hợp FST rules từ bảng JavaScript tương đương
2. Mở rộng `SIGN_DICTIONARY` từ 42 lên ≥ 80 cụm từ (từ ontology)
3. Thêm hàm `reorderToVslGloss(sentence)` áp dụng các FST rules

**Test file cập nhật:** `tests/unit/vietnameseToSignParser.test.js` (đã có)  
Thêm test cho `reorderToVslGloss()`.

**Lệnh test:**
```powershell
cmd /c "npx vitest run tests/unit/vietnameseToSignParser.test.js --reporter verbose 2>&1"
```

---

## 7. PHASE 6 — TÍCH HỢP VÀO FRONTEND

> **Điều kiện:** `signnet2_int8.onnx` phải pass quantization validation trước.  
> **Nguyên tắc:** Dùng feature flag để A/B test. Không xóa DTW pipeline cũ.

### Task 6.1 — Feature Flag & Integration

**File cần sửa:** `src/recognition/` (cụ thể file nào → phải grep tìm trước)

```javascript
// Feature flag trong localStorage:
// signnet2_enabled: "true" | "false"
const USE_SIGNNET2 = localStorage.getItem('signnet2_enabled') === 'true';

if (USE_SIGNNET2) {
    // Dùng SignNet 2.0 ONNX
    result = await signNet2Inference.predict(landmarks);
} else {
    // Fallback: DTW pipeline hiện tại (giữ nguyên)
    result = dtwClassifier.classify(landmarks);
}
```

**Rollback plan:**
- Nếu SignNet 2.0 kém hơn DTW → set `signnet2_enabled=false` trong localStorage
- DTW pipeline (`src/data/realVslTemplates.js`) KHÔNG bị sửa trong bất kỳ phase nào

### Task 6.2 — Update `models/model_registry.json`

Thêm entry cho `signnet2_int8`:
```json
{
  "name": "signnet2_int8",
  "format": ".onnx (INT8 Quantized, SignNet 2.0)",
  "path": "public/models/signnet2_int8.onnx",
  "dataset": "VSL Textbook 10 Themes + VOYA_VSL",
  "classes": 161,
  "targetAccuracy": "92.5%",
  "runtime": "ONNX Runtime Web (WASM/WebGL/CPU)",
  "targetFPS": 60
}
```

---

## 8. TEST PLAN TỔNG THỂ & MANDATORY GATES

### Tổng hợp tất cả file test cần tạo/sửa:

| File | Loại | Tests mới | Lệnh |
|------|------|-----------|------|
| `test_extract_textbook_pages.py` | Pytest (mới) | 4 | `pytest src/khkt_signcam/tests/test_extract_textbook_pages.py -v` |
| `test_textbook_ontology.py` | Pytest (mới) | 5 | `pytest src/khkt_signcam/tests/test_textbook_ontology.py -v` |
| `test_vsl_kinematic_synthesizer.py` | Pytest (mới) | 5 | `pytest src/khkt_signcam/tests/test_vsl_kinematic_synthesizer.py -v` |
| `test_vsl_textbook_dataset.py` | Pytest (sửa) | +3 | `pytest src/khkt_signcam/tests/test_vsl_textbook_dataset.py -v` |
| `test_vsl_signnet2.py` | Pytest (mới) | 5 | `pytest src/khkt_signcam/tests/test_vsl_signnet2.py -v` |
| `test_vsl_nmm_engine.py` | Pytest (mới) | 4 | `pytest src/khkt_signcam/tests/test_vsl_nmm_engine.py -v` |
| `test_vsl_curriculum_scheduler.py` | Pytest (mới) | 4 | `pytest src/khkt_signcam/tests/test_vsl_curriculum_scheduler.py -v` |
| `test_onnx_export_and_quantization.py` | Pytest (mới) | 5 | `pytest src/khkt_signcam/tests/test_onnx_export_and_quantization.py -v` |
| `test_vsl_grammar_fst.py` | Pytest (mới) | 6 | `pytest src/khkt_signcam/tests/test_vsl_grammar_fst.py -v` |
| `vietnameseToSignParser.test.js` | Vitest (sửa) | +3 | `cmd /c "npx vitest run tests/unit/vietnameseToSignParser.test.js"` |
| `curriculumPoses.test.js` | Vitest (mới) | 5 | `cmd /c "npx vitest run tests/unit/curriculumPoses.test.js"` |

### Mandatory Gates cho từng Phase:

#### PHASE 1 Gate:
```
GATE A: read PDF file + read data/raw/ trước khi tạo script
GATE B: test plan 4 cases cho extract_textbook_pages.py
GATE C: pytest test_extract_textbook_pages.py → 4/4 PASS, paste output
GATE D: vsl_textbook_ontology.json tồn tại, có ≥ 100 entries, Pytest tổng ≥ 49 PASS
```

#### PHASE 2 Gate:
```
GATE A: read vsl_textbook_dataset.py trước khi sửa
GATE B: test plan 5+3 cases
GATE C: pytest test_vsl_kinematic_synthesizer.py + test_vsl_textbook_dataset.py → ALL PASS
GATE D: Pytest tổng ≥ 58 PASS (49 cũ + 9 mới), Vitest ≥ 531 không bị vỡ
```

#### PHASE 3 Gate:
```
GATE A: read train_insing1_sign.py (mẫu kiến trúc hiện tại) trước
GATE B: test plan 5+4 cases cho signnet2 + nmm
GATE C: pytest test_vsl_signnet2.py + test_vsl_nmm_engine.py → ALL PASS
GATE D: Total params < 2M verified, Pytest tổng ≥ 67 PASS
```

#### PHASE 4 Gate:
```
GATE A: read vsl_textbook_trainer.py nếu đã có, read checkpoints/
GATE B: dry-run với --epochs 5 --dry-run trước khi train full
GATE C: 5 epoch dry-run → loss giảm, accuracy tăng (paste log)
GATE D: signnet2_int8.onnx export success, quantization drop ≤ 1.5%
```

#### PHASE 5 Gate:
```
GATE A: read vietnameseToSignParser.js + grep test imports
GATE B: list tất cả FST rules cần implement, test cases
GATE C: pytest test_vsl_grammar_fst.py → 6/6 PASS; Vitest vietnameseToSignParser → ALL PASS
GATE D: Vitest FULL ≥ 531 PASS, Pytest FULL ≥ 76 PASS
```

#### PHASE 6 Gate:
```
GATE A: grep signNetInference, dtwClassifier trong codebase
GATE B: plan A/B feature flag approach
GATE C: Vitest FULL → ≥ 531 PASS, build npm run build → 0 error
GATE D: Firebase preview OK, SignNet 2.0 not degrading any existing feature
```

---

## 9. DANH SÁCH FILE THEO THỨ TỰ THỰC THI

```
Phase 1 (Bóc tách giáo trình):
  TẠO: src/khkt_signcam/models/extract_textbook_pages.py
  TẠO: src/khkt_signcam/models/analyze_textbook_with_vision.py
  TẠO: src/khkt_signcam/tests/test_extract_textbook_pages.py
  TẠO: src/khkt_signcam/tests/test_textbook_ontology.py
  OUTPUT: data/raw/textbook_scans/*.jpg (236 files)
  OUTPUT: data/processed/vsl_textbook_ontology.json

Phase 2 (Dataset Engineering):
  TẠO: src/khkt_signcam/models/vsl_kinematic_synthesizer.py
  SỬA: src/khkt_signcam/models/vsl_textbook_dataset.py (+augmentation)
  TẠO: src/khkt_signcam/tests/test_vsl_kinematic_synthesizer.py
  SỬA: src/khkt_signcam/tests/test_vsl_textbook_dataset.py (+3 tests)

Phase 3 (Model Architecture):
  TẠO: src/khkt_signcam/models/vsl_signnet2.py
  TẠO: src/khkt_signcam/models/vsl_nmm_engine.py
  TẠO: src/khkt_signcam/tests/test_vsl_signnet2.py
  TẠO: src/khkt_signcam/tests/test_vsl_nmm_engine.py

Phase 4 (Training & Export):
  TẠO: src/khkt_signcam/models/vsl_textbook_trainer.py
  TẠO: src/khkt_signcam/models/vsl_onnx_exporter.py
  TẠO: src/khkt_signcam/tests/test_vsl_curriculum_scheduler.py
  TẠO: src/khkt_signcam/tests/test_onnx_export_and_quantization.py
  OUTPUT: public/models/signnet2_int8.onnx

Phase 5 (NLP Translation):
  TẠO: src/khkt_signcam/models/vsl_grammar_fst.py
  TẠO: src/khkt_signcam/tests/test_vsl_grammar_fst.py
  SỬA: src/conversation/vietnameseToSignParser.js (+FST + 80+ từ)
  SỬA: tests/unit/vietnameseToSignParser.test.js (+3 tests)
  TẠO: tests/unit/curriculumPoses.test.js (5 tests)

Phase 6 (Integration):
  SỬA: src/recognition/ (feature flag)
  SỬA: models/model_registry.json (+signnet2 entry)
```

---

## 10. ĐIỀU KIỆN HOÀN THÀNH (Definition of Done)

### Trước khi tuyên bố DONE toàn bộ plan:
- [ ] `vsl_textbook_ontology.json` tồn tại với ≥ 100 sign entries đầy đủ
- [ ] `signnet2_int8.onnx` pass validation: accuracy ≥ 92.5%, latency ≤ 14.5ms, size ≤ 2MB
- [ ] `signnet2_int8.onnx` không nhầm `cuu_toi` → `chao_ban` (0.0%)
- [ ] Vitest FULL ≥ 531/531 PASS
- [ ] Pytest FULL ≥ 76/76 PASS (49 cũ + 27 mới)
- [ ] `npm run build` → 0 error, 0 warning mới
- [ ] A/B feature flag hoạt động: `signnet2_enabled=true` dùng SignNet 2.0, `false` dùng DTW
- [ ] Không có TODO/stub trong bất kỳ file nào đã deliver

### Rollback trigger:
- Nếu `signnet2_int8.onnx` accuracy < 90.89% (thấp hơn baseline) → không replace, giữ nguyên `signnet_int8.onnx`
- Nếu Vitest < 531 bất kỳ lúc nào → revert commit liên quan ngay

---

## PHỤ LỤC — THÔNG TIN KỸ THUẬT THAM KHẢO

### Package có sẵn trong `.venv`:
```
torch, pytorch-lightning, onnx, onnxruntime
numpy, pandas, scikit-learn, scipy
(KHÔNG có: pypdf, pdf2image, PIL → cần kiểm tra)
```

### Model Registry hiện tại (reference):
- `signnet_int8.onnx`: 161 classes, 90.89% accuracy, ~315KB
- `mouthnet_int8.onnx`: 18 classes, 92.5% accuracy, ~327KB
- `real_vsl_dynamic_centroids`: 161 classes, DTW-based

### Lệnh test baseline (verify không phá vỡ gì):
```powershell
# Vitest full
cmd /c "npx vitest run --reporter verbose 2>&1" | Select-String -Pattern "Tests|PASS|FAIL|Error" | Select-Object -Last 10

# Pytest full
.\.venv\Scripts\python -m pytest src/khkt_signcam/tests/ -v --tb=short
```
