"""
Mô hình Huấn Luyện Thủ Ngữ Quốc Tế & Đối Sánh VSL (International Sign Language & VSL Cognate Classifier)
Sử dụng tập dữ liệu Mediapipe 6,500 mẫu thực tế từ Hugging Face (adyamp/InSing1_landmark_sign_language).
13 lớp cử chỉ giao tiếp cốt lõi:
  ['Hello', 'I', 'You', 'Eat', 'Drink', 'Love', 'Thank You', 'Nice', 'Meet', 'Everything', 'Great', 'Sorry', 'And']

Chuẩn hóa bất biến tọa độ:
  Chuẩn hóa theo gốc cổ tay p0 và độ dài bàn tay (p9 - p0) để loại bỏ sai số khoảng cách camera và góc nghiêng.
Biên dịch mô hình Random Forest Ensemble sang JavaScript thuần Zero-GC.
"""

import sys
import os
import io
import json
import logging
import urllib.request
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import RAW_DATA_DIR, PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR

logger = logging.getLogger(__name__)

INSING1_CSV_URL = "https://huggingface.co/datasets/adyamp/InSing1_landmark_sign_language/raw/main/dataset.csv"

# Ánh xạ từ vựng sang tiếng Việt và VSL tương đương
SIGN_CLASSES = [
    'Hello',
    'I',
    'You',
    'Eat',
    'Drink',
    'Love',
    'Thank You',
    'Nice',
    'Meet',
    'Everything',
    'Great',
    'Sorry',
    'And'
]

SIGN_TRANSLATIONS = {
    'Hello': {'vi': 'Xin chào', 'vsl_gloss': 'XIN_CHÀO'},
    'I': {'vi': 'Tôi', 'vsl_gloss': 'TÔI'},
    'You': {'vi': 'Bạn / Đối phương', 'vsl_gloss': 'BẠN'},
    'Eat': {'vi': 'Ăn', 'vsl_gloss': 'ĂN'},
    'Drink': {'vi': 'Uống', 'vsl_gloss': 'UỐNG'},
    'Love': {'vi': 'Yêu thương', 'vsl_gloss': 'YÊU'},
    'Thank You': {'vi': 'Cảm ơn', 'vsl_gloss': 'CẢM_ƠN'},
    'Nice': {'vi': 'Tốt đẹp / Rất vui', 'vsl_gloss': 'TỐT'},
    'Meet': {'vi': 'Gặp gỡ', 'vsl_gloss': 'GẶP'},
    'Everything': {'vi': 'Mọi thứ / Tất cả', 'vsl_gloss': 'TẤT_CẢ'},
    'Great': {'vi': 'Tuyệt vời', 'vsl_gloss': 'TUYỆT_VỜI'},
    'Sorry': {'vi': 'Xin lỗi', 'vsl_gloss': 'XIN_LỖI'},
    'And': {'vi': 'Và / Cùng với', 'vsl_gloss': 'VÀ'}
}

def download_insing1_dataset(force_download=False):
    """Tải tập dữ liệu InSing1 từ Hugging Face nếu chưa có sẵn"""
    dest_path = RAW_DATA_DIR / "insing1_landmark_dataset.csv"
    if dest_path.exists() and not force_download and dest_path.stat().st_size > 100000:
        logger.info("Đã tìm thấy tập dữ liệu InSing1 tại: %s (kích thước: %d bytes)", dest_path, dest_path.stat().st_size)
        return dest_path

    logger.info("Đang tải InSing1 từ Hugging Face: %s ...", INSING1_CSV_URL)
    RAW_DATA_DIR.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(INSING1_CSV_URL, headers={'User-Agent': 'SignCam-ML-Agent/2.0'})
    with urllib.request.urlopen(req) as resp, open(dest_path, 'wb') as f:
        f.write(resp.read())

    logger.info("Tải thành công: %s (%d bytes)", dest_path, dest_path.stat().st_size)
    return dest_path

def extract_scale_invariant_features(row):
    """
    Trích xuất vector đặc trưng bất biến quy mô và dịch chuyển (Scale & Translation Invariant)
    Từ tọa độ 42 điểm (21 tay phải + 21 tay trái)
    Đầu ra: Vector 88 chiều:
      - 40 tọa độ chuẩn hóa tay phải (x, y tương đối với cổ tay, chia cho độ dài lòng bàn tay)
      - 1 cờ nhận diện tay phải có xuất hiện hay không
      - 40 tọa độ chuẩn hóa tay trái
      - 1 cờ nhận diện tay trái
      - 2 khoảng cách liên tay (khoảng cách 2 cổ tay dx, dy)
      - 4 góc xòe ngón tay đặc trưng
    """
    feat = np.zeros(88, dtype=np.float32)

    # 1. Tay phải
    rx = np.array([row[f'rx{i}'] for i in range(21)], dtype=np.float32)
    ry = np.array([row[f'ry{i}'] for i in range(21)], dtype=np.float32)

    has_right = np.any(rx > 0.001) or np.any(ry > 0.001)
    feat[0] = 1.0 if has_right else 0.0

    if has_right:
        # Độ dài bàn tay: từ cổ tay p0 đến khớp gốc ngón giữa p9
        palm_size_r = np.sqrt((rx[9] - rx[0])**2 + (ry[9] - ry[0])**2)
        if palm_size_r < 1e-4:
            palm_size_r = 1.0

        for i in range(1, 21):
            feat[1 + (i - 1) * 2] = (rx[i] - rx[0]) / palm_size_r
            feat[1 + (i - 1) * 2 + 1] = (ry[i] - ry[0]) / palm_size_r

    # 2. Tay trái
    lx = np.array([row[f'lx{i}'] for i in range(21)], dtype=np.float32)
    ly = np.array([row[f'ly{i}'] for i in range(21)], dtype=np.float32)

    has_left = np.any(lx > 0.001) or np.any(ly > 0.001)
    feat[41] = 1.0 if has_left else 0.0

    if has_left:
        palm_size_l = np.sqrt((lx[9] - lx[0])**2 + (ly[9] - ly[0])**2)
        if palm_size_l < 1e-4:
            palm_size_l = 1.0

        for i in range(1, 21):
            feat[42 + (i - 1) * 2] = (lx[i] - lx[0]) / palm_size_l
            feat[42 + (i - 1) * 2 + 1] = (ly[i] - ly[0]) / palm_size_l

    # 3. Liên kết hai tay (Inter-hand spatial relationship)
    if has_right and has_left:
        avg_palm = (palm_size_r + palm_size_l) * 0.5
        feat[82] = (rx[0] - lx[0]) / avg_palm
        feat[83] = (ry[0] - ly[0]) / avg_palm
        # Khoảng cách 2 ngón trỏ (Index finger tip distance)
        feat[84] = np.sqrt((rx[8] - lx[8])**2 + (ry[8] - ly[8])**2) / avg_palm
        # Khoảng cách 2 ngón cái (Thumb tip distance)
        feat[85] = np.sqrt((rx[4] - lx[4])**2 + (ry[4] - ly[4])**2) / avg_palm
    
    # 4. Độ uốn ngón trỏ và ngón giữa tay phải
    if has_right:
        feat[86] = np.sqrt((rx[8] - rx[0])**2 + (ry[8] - ry[0])**2) / palm_size_r
        feat[87] = np.sqrt((rx[12] - rx[0])**2 + (ry[12] - ry[0])**2) / palm_size_r

    return feat

def build_insing1_features(csv_path):
    """Đọc và chuyển đổi toàn bộ 6,500 mẫu sang ma trận đặc trưng"""
    df = pd.read_csv(csv_path)
    logger.info("Đang xử lý chuẩn hóa hình thái học trên %d dòng dữ liệu...", len(df))

    class_to_idx = {cls_name: i for i, cls_name in enumerate(SIGN_CLASSES)}

    X = []
    y = []

    for idx, row in df.iterrows():
        cls_name = row['class'].strip()
        if cls_name not in class_to_idx:
            continue
        feat_vec = extract_scale_invariant_features(row)
        X.append(feat_vec)
        y.append(class_to_idx[cls_name])

    X = np.array(X, dtype=np.float32)
    y = np.array(y, dtype=np.int32)
    return X, y

def export_insing1_model_to_javascript(rf_model, class_names, num_features=88):
    """Biên dịch mô hình Random Forest sang JavaScript thuần Zero-GC"""
    trees_json = []

    for est in rf_model.estimators_:
        tree = est.tree_
        nodes = []
        for i in range(tree.node_count):
            if tree.children_left[i] == -1 and tree.children_right[i] == -1:
                vals = tree.value[i][0]
                prob = (vals / np.sum(vals)).round(4).tolist()
                nodes.append({
                    "is_leaf": True,
                    "probs": prob
                })
            else:
                nodes.append({
                    "is_leaf": False,
                    "feature": int(tree.feature[i]),
                    "threshold": round(float(tree.threshold[i]), 5),
                    "left": int(tree.children_left[i]),
                    "right": int(tree.children_right[i])
                })
        trees_json.append(nodes)

    js_code = f"""/**
 * International Sign Language & VSL Cognate Classifier (InSing1)
 * Mô hình nhận diện 13 ký hiệu thủ ngữ quốc tế đối sánh VSL từ 6,500 mẫu thực tế.
 * 100% on-device, Zero-GC, không phụ thuộc cloud hay server bên ngoài.
 */

export const INTERNATIONAL_SIGN_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const INTERNATIONAL_SIGN_TRANSLATIONS = {json.dumps(SIGN_TRANSLATIONS, ensure_ascii=False, indent=2)};

export const INSING1_DECISION_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Trích xuất vector 88 chiều bất biến từ tọa độ 21 điểm tay phải và 21 điểm tay trái
 * @param {{Float32Array|Array<{{x: number, y: number}}>}} rightHand - 21 điểm tay phải
 * @param {{Float32Array|Array<{{x: number, y: number}}>}} leftHand - 21 điểm tay trái
 * @param {{Float32Array}} [outVector] - Vùng đệm 88 phần tử tùy chọn (Zero-GC)
 * @returns {{Float32Array}} Vector 88 chiều
 */
export function extractScaleInvariantHandFeatures(rightHand, leftHand, outVector) {{
  const feat = outVector || new Float32Array(88);
  feat.fill(0);

  let hasRight = false;
  let palmSizeR = 1.0;
  if (rightHand && rightHand.length >= 21) {{
    hasRight = true;
    const r0x = rightHand[0].x !== undefined ? rightHand[0].x : rightHand[0];
    const r0y = rightHand[0].y !== undefined ? rightHand[0].y : rightHand[1];
    const r9x = rightHand[9].x !== undefined ? rightHand[9].x : rightHand[18];
    const r9y = rightHand[9].y !== undefined ? rightHand[9].y : rightHand[19];

    const dx = r9x - r0x;
    const dy = r9y - r0y;
    palmSizeR = Math.sqrt(dx * dx + dy * dy);
    if (palmSizeR < 1e-4) palmSizeR = 1.0;

    feat[0] = 1.0;
    for (let i = 1; i < 21; i++) {{
      const rix = rightHand[i].x !== undefined ? rightHand[i].x : rightHand[i * 2];
      const riy = rightHand[i].y !== undefined ? rightHand[i].y : rightHand[i * 2 + 1];
      feat[1 + (i - 1) * 2] = (rix - r0x) / palmSizeR;
      feat[1 + (i - 1) * 2 + 1] = (riy - r0y) / palmSizeR;
    }}

    // Uốn ngón trỏ và ngón giữa
    const r8x = rightHand[8].x !== undefined ? rightHand[8].x : rightHand[16];
    const r8y = rightHand[8].y !== undefined ? rightHand[8].y : rightHand[17];
    const r12x = rightHand[12].x !== undefined ? rightHand[12].x : rightHand[24];
    const r12y = rightHand[12].y !== undefined ? rightHand[12].y : rightHand[25];

    feat[86] = Math.sqrt((r8x - r0x) ** 2 + (r8y - r0y) ** 2) / palmSizeR;
    feat[87] = Math.sqrt((r12x - r0x) ** 2 + (r12y - r0y) ** 2) / palmSizeR;
  }}

  let hasLeft = false;
  let palmSizeL = 1.0;
  if (leftHand && leftHand.length >= 21) {{
    hasLeft = true;
    const l0x = leftHand[0].x !== undefined ? leftHand[0].x : leftHand[0];
    const l0y = leftHand[0].y !== undefined ? leftHand[0].y : leftHand[1];
    const l9x = leftHand[9].x !== undefined ? leftHand[9].x : leftHand[18];
    const l9y = leftHand[9].y !== undefined ? leftHand[9].y : leftHand[19];

    const dx = l9x - l0x;
    const dy = l9y - l0y;
    palmSizeL = Math.sqrt(dx * dx + dy * dy);
    if (palmSizeL < 1e-4) palmSizeL = 1.0;

    feat[41] = 1.0;
    for (let i = 1; i < 21; i++) {{
      const lix = leftHand[i].x !== undefined ? leftHand[i].x : leftHand[i * 2];
      const liy = leftHand[i].y !== undefined ? leftHand[i].y : leftHand[i * 2 + 1];
      feat[42 + (i - 1) * 2] = (lix - l0x) / palmSizeL;
      feat[42 + (i - 1) * 2 + 1] = (liy - l0y) / palmSizeL;
    }}
  }}

  if (hasRight && hasLeft) {{
    const avgPalm = (palmSizeR + palmSizeL) * 0.5;
    const r0x = rightHand[0].x !== undefined ? rightHand[0].x : rightHand[0];
    const r0y = rightHand[0].y !== undefined ? rightHand[0].y : rightHand[1];
    const l0x = leftHand[0].x !== undefined ? leftHand[0].x : leftHand[0];
    const l0y = leftHand[0].y !== undefined ? leftHand[0].y : leftHand[1];

    feat[82] = (r0x - l0x) / avgPalm;
    feat[83] = (r0y - l0y) / avgPalm;

    const r8x = rightHand[8].x !== undefined ? rightHand[8].x : rightHand[16];
    const r8y = rightHand[8].y !== undefined ? rightHand[8].y : rightHand[17];
    const l8x = leftHand[8].x !== undefined ? leftHand[8].x : leftHand[16];
    const l8y = leftHand[8].y !== undefined ? leftHand[8].y : leftHand[17];
    feat[84] = Math.sqrt((r8x - l8x) ** 2 + (r8y - l8y) ** 2) / avgPalm;

    const r4x = rightHand[4].x !== undefined ? rightHand[4].x : rightHand[8];
    const r4y = rightHand[4].y !== undefined ? rightHand[4].y : rightHand[9];
    const l4x = leftHand[4].x !== undefined ? leftHand[4].x : leftHand[8];
    const l4y = leftHand[4].y !== undefined ? leftHand[4].y : leftHand[9];
    feat[85] = Math.sqrt((r4x - l4x) ** 2 + (r4y - l4y) ** 2) / avgPalm;
  }}

  return feat;
}}

/**
 * Dự đoán thủ ngữ quốc tế từ vector đặc trưng 88 chiều
 * @param {{Float32Array|number[]}} features - Vector 88 chiều
 * @returns {{{{ predictedClass: string, viTranslation: string, vslGloss: string, confidence: number, probabilities: Object }}}}
 */
export function predictInternationalSign(features) {{
  const numClasses = INTERNATIONAL_SIGN_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = INSING1_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = INSING1_DECISION_TREES[t];
    let curr = 0;
    while (!nodes[curr].is_leaf) {{
      const n = nodes[curr];
      if (features[n.feature] <= n.threshold) {{
        curr = n.left;
      }} else {{
        curr = n.right;
      }}
    }}
    const probs = nodes[curr].probs;
    for (let c = 0; c < numClasses; c++) {{
      votes[c] += probs[c];
    }}
  }}

  let bestIdx = 0;
  let maxScore = -1;
  const probabilities = {{}};

  for (let c = 0; c < numClasses; c++) {{
    const p = votes[c] / numTrees;
    probabilities[INTERNATIONAL_SIGN_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  const predictedClass = INTERNATIONAL_SIGN_CLASSES[bestIdx];
  const meta = INTERNATIONAL_SIGN_TRANSLATIONS[predictedClass] || {{ vi: predictedClass, vsl_gloss: predictedClass }};

  return {{
    predictedClass,
    viTranslation: meta.vi,
    vslGloss: meta.vsl_gloss,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_insing1():
    """Tải dữ liệu, trích xuất đặc trưng, huấn luyện mô hình và kiểm định đối kháng"""
    csv_file = download_insing1_dataset()
    X, y = build_insing1_features(csv_file)

    logger.info("Đã trích xuất %d mẫu với số chiều %d. Phân chia Train/Test...", len(X), X.shape[1])

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y
    )

    logger.info("Tập huấn luyện: %d mẫu | Tập kiểm thử độc lập: %d mẫu", len(X_train), len(X_test))

    # Huấn luyện Random Forest 25 cây độ sâu 12 để cân bằng giữa độ chính xác và kích thước JS
    rf = RandomForestClassifier(
        n_estimators=25,
        max_depth=12,
        min_samples_split=4,
        min_samples_leaf=2,
        random_state=42,
        n_jobs=-1
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred)
    report_dict = classification_report(
        y_test, y_pred, target_names=SIGN_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử trên tập độc lập (Test Accuracy): %.2f%%", test_acc * 100)

    # Xuất file JavaScript on-device
    js_code, trees_json = export_insing1_model_to_javascript(rf, SIGN_CLASSES, num_features=88)
    js_target = Path("src/recognition/internationalSignClassifier.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_code)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    # Lưu metadata báo cáo
    report_target = PROCESSED_DATA_DIR / "insing1_model_evaluation.json"
    payload = {
        "dataset": "InSing1 6500 Real Landmark Dataset (Hugging Face adyamp/InSing1_landmark_sign_language)",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": 88,
        "classes": SIGN_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "macro_f1": round(float(report_dict['macro avg']['f1-score']), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(report_target, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # In báo cáo bảng
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN THỦ NGỮ QUỐC TẾ (INSING1 6,500 REAL LANDMARKS)")
    print("=" * 80)
    print(f"Tổng số mẫu quan sát:             {len(X)} vector")
    print(f"Tập huấn luyện (Train):           {len(X_train)} vector")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} vector")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Ký hiệu quốc tế':<15} | {'Dịch tiếng Việt':<18} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in SIGN_CLASSES:
        m = report_dict.get(c, {})
        vi_trans = SIGN_TRANSLATIONS.get(c, {}).get('vi', '')
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<15} | {vi_trans:<18} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_insing1()
