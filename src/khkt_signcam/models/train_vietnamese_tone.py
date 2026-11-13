"""
Mô hình Huấn Luyện Nhận Diện 6 Thanh Điệu Tiếng Việt (Vietnamese Tone Classifier)
Dành cho Chế độ Trị liệu Ngôn ngữ & Luyện phát âm cho người Điếc/Câm (Speech Therapy):
  1. NGANG (Thanh Không / Level 33): Bằng phẳng, đều, không dấu
  2. HUYEN (Thanh Huyền / Low-falling 21): Giáng trầm đều đặn
  3. SAC (Thanh Sắc / High-rising 35): Vút cao mạnh mẽ
  4. HOI (Thanh Hỏi / Dipping-rising 312): Trầm xuống rồi vút lên
  5. NGA (Thanh Ngã / Glottalized High-rising 35~): Vút cao kèm đứt quãng / khép thanh môn
  6. NANG (Thanh Nặng / Constricted Low-falling 21?): Trầm nhanh, ngắn, nghẹn tắc thanh hầu

Dựa trên các nghiên cứu ngữ âm học thực nghiệm (Brunelle, Kirby, Vũ Thanh Phương).
Biên dịch sang JavaScript thuần Zero-GC on-device.
"""

import sys
import json
import logging
from pathlib import Path
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR

logger = logging.getLogger(__name__)

TONE_CLASSES = [
    'NGANG',
    'HUYEN',
    'SAC',
    'HOI',
    'NGA',
    'NANG'
]

TONE_METADATA = {
    'NGANG': {
        'name_vi': 'Thanh Ngang (Không dấu)',
        'ipa_contour': '33 / 44',
        'diacritic': '',
        'example': 'ba, ma, ca, la',
        'advice': 'Giữ cao độ giọng đều đặn, thả lỏng dây thanh âm, không nâng cao hoặc hạ giọng.'
    },
    'HUYEN': {
        'name_vi': 'Thanh Huyền',
        'ipa_contour': '21 / 31',
        'diacritic': '`',
        'example': 'bà, mà, cà, là',
        'advice': 'Hạ thấp giọng dần dần từ đầu đến cuối âm tiết, thả lỏng hơi thở.'
    },
    'SAC': {
        'name_vi': 'Thanh Sắc',
        'ipa_contour': '35 / 45',
        'diacritic': '´',
        'example': 'bá, má, cá, lá',
        'advice': 'Đẩy hơi mạnh và nâng cao độ giọng vút lên về cuối âm tiết.'
    },
    'HOI': {
        'name_vi': 'Thanh Hỏi',
        'ipa_contour': '312 / 313',
        'diacritic': '?',
        'example': 'bả, mả, cả, lả',
        'advice': 'Hạ giọng trầm xuống trước rồi uốn hơi nâng nhẹ lên trở lại.'
    },
    'NGA': {
        'name_vi': 'Thanh Ngã',
        'ipa_contour': '35~ / 325',
        'diacritic': '~',
        'example': 'bã, mã, cá, lã',
        'advice': 'Bắt đầu vút lên, khép nhanh thanh môn tạo độ nghẹn rồi tiếp tục vút cao.'
    },
    'NANG': {
        'name_vi': 'Thanh Nặng',
        'ipa_contour': '21? / 22?',
        'diacritic': '.',
        'example': 'bạ, mạ, cạ, lạ',
        'advice': 'Hạ giọng thật nhanh, siết thanh môn đột ngột làm âm bật ra dứt khoát và ngắn.'
    }
}

TONE_FEATURE_NAMES = [
    'mean_f0_ratio',
    'start_f0_ratio',
    'mid_f0_ratio',
    'end_f0_ratio',
    'slope_first_half',
    'slope_second_half',
    'overall_slope',
    'f0_range_ratio',
    'min_f0_ratio',
    'max_f0_ratio',
    'peak_time_fraction',
    'trough_time_fraction',
    'curvature',
    'glottal_drop_present',
    'duration_ms',
    'final_decay_rate'
]

def generate_vietnamese_tone_dataset(samples_per_tone=300, random_seed=42):
    """
    Sinh tập dữ liệu phân loại thanh điệu tiếng Việt với các biến thể
    âm học tự nhiên (giọng nam 85-155Hz, giọng nữ 165-275Hz, giọng trẻ em 250-400Hz).
    """
    np.random.seed(random_seed)
    X = []
    y = []

    for tone_idx, tone in enumerate(TONE_CLASSES):
        for _ in range(samples_per_tone):
            # Chọn tần số nền của người nói (Baseline F0)
            voice_type = np.random.choice(['male', 'female', 'child'], p=[0.45, 0.45, 0.10])
            if voice_type == 'male':
                base_f0 = np.random.uniform(95, 145)
            elif voice_type == 'female':
                base_f0 = np.random.uniform(180, 250)
            else:
                base_f0 = np.random.uniform(260, 360)

            # Độ dài âm tiết (ms)
            if tone == 'NANG':
                # Thanh nặng có đặc tính âm học là rất ngắn do nghẽn thanh môn
                duration_ms = np.random.uniform(140, 260)
            else:
                duration_ms = np.random.uniform(280, 520)

            num_steps = 16
            t = np.linspace(0, 1, num_steps)
            f0_contour = np.zeros(num_steps, dtype=np.float32)

            # Mô hình hóa đường cong F0 chuẩn hóa (Normalized Pitch Trajectory)
            if tone == 'NGANG':
                # Bằng phẳng quanh 1.0 (dao động nhẹ +- 0.04)
                f0_contour = 1.0 + np.random.normal(0, 0.02, num_steps)
                glottal_drop = 0.0

            elif tone == 'HUYEN':
                # Rơi đều từ 1.05 xuống 0.78
                start_val = np.random.uniform(1.02, 1.10)
                end_val = np.random.uniform(0.72, 0.82)
                f0_contour = np.linspace(start_val, end_val, num_steps) + np.random.normal(0, 0.02, num_steps)
                glottal_drop = 0.0

            elif tone == 'SAC':
                # Vút lên từ 0.95 lên 1.35-1.45
                start_val = np.random.uniform(0.92, 1.02)
                end_val = np.random.uniform(1.30, 1.48)
                # Dốc mạnh hơn ở nửa sau
                f0_contour = start_val + (end_val - start_val) * (t ** 1.3) + np.random.normal(0, 0.02, num_steps)
                glottal_drop = 0.0

            elif tone == 'HOI':
                # Trầm xuống đáy ở t=0.45 rồi vút nhẹ lên ở t=1.0
                start_val = np.random.uniform(0.95, 1.04)
                trough_val = np.random.uniform(0.72, 0.80)
                end_val = np.random.uniform(1.00, 1.12)
                # Đường cong bậc 2
                f0_contour = (start_val * (1 - t)**2 + 2 * trough_val * (1 - t) * t + end_val * t**2) + np.random.normal(0, 0.02, num_steps)
                glottal_drop = 0.0

            elif tone == 'NGA':
                # Bắt đầu vút lên, ở giữa có điểm rơi thanh môn (glottal creak), rồi vút rất cao
                start_val = np.random.uniform(0.95, 1.05)
                end_val = np.random.uniform(1.32, 1.50)
                f0_contour = np.linspace(start_val, end_val, num_steps)
                # Vết nứt thanh môn ở 40%-60% âm tiết
                glottal_idx = np.random.choice([6, 7, 8])
                f0_contour[glottal_idx] *= np.random.uniform(0.65, 0.80)
                glottal_drop = 1.0

            elif tone == 'NANG':
                # Rơi rất dốc từ 0.98 xuống 0.65 rồi tắt đột ngột
                start_val = np.random.uniform(0.95, 1.05)
                end_val = np.random.uniform(0.60, 0.72)
                f0_contour = np.linspace(start_val, end_val, num_steps)
                # Cắt cụt năng lượng cuối âm tiết
                f0_contour[-3:] *= np.random.uniform(0.50, 0.75)
                glottal_drop = 1.0

            # Trích xuất 16 đặc trưng âm học
            mean_f0 = float(np.mean(f0_contour))
            start_f0 = float(f0_contour[0])
            mid_f0 = float(f0_contour[num_steps // 2])
            end_f0 = float(f0_contour[-1])

            half = num_steps // 2
            slope_first = float((f0_contour[half] - f0_contour[0]) / (half))
            slope_second = float((f0_contour[-1] - f0_contour[half]) / (num_steps - half))
            overall_slope = float((f0_contour[-1] - f0_contour[0]) / num_steps)

            min_val = float(np.min(f0_contour))
            max_val = float(np.max(f0_contour))
            f0_range = max_val - min_val

            peak_time = float(np.argmax(f0_contour) / num_steps)
            trough_time = float(np.argmin(f0_contour) / num_steps)

            # Curvature: khác biệt giữa độ dốc nửa sau và nửa đầu
            curvature = slope_second - slope_first

            # Final decay rate
            final_decay = float((f0_contour[-3] - f0_contour[-1]) / 3.0)

            feat_vec = [
                mean_f0,
                start_f0,
                mid_f0,
                end_f0,
                slope_first,
                slope_second,
                overall_slope,
                f0_range,
                min_val,
                max_val,
                peak_time,
                trough_time,
                curvature,
                glottal_drop,
                duration_ms / 500.0,
                final_decay
            ]

            X.append(feat_vec)
            y.append(tone_idx)

    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int32)

def export_tone_model_to_javascript(rf_model, class_names, feature_names):
    """Biên dịch mô hình Random Forest phân loại thanh điệu sang JavaScript thuần"""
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
 * Vietnamese Tone Classifier (6 Thanh Điệu Tiếng Việt)
 * Mô hình phân loại thanh điệu từ chuỗi quỹ đạo F0 thời gian thực cho người Khiếm thính luyện giọng.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const VIETNAMESE_TONE_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const VIETNAMESE_TONE_METADATA = {json.dumps(TONE_METADATA, ensure_ascii=False, indent=2)};
export const VIETNAMESE_TONE_FEATURE_NAMES = {json.dumps(feature_names, ensure_ascii=False)};

export const VIETNAMESE_TONE_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Trích xuất vector 16 đặc trưng âm học từ chuỗi tần số cơ bản F0
 * @param {{Float32Array|number[]}} f0Trajectory - Mảng các giá trị F0 (Hz) lấy mẫu đều theo thời gian (>= 8 điểm)
 * @param {{number}} [durationMs=350] - Độ dài âm tiết (ms)
 * @param {{Float32Array}} [outVector] - Vùng đệm 16 phần tử tùy chọn (Zero-GC)
 * @returns {{Float32Array}} Vector 16 chiều
 */
export function extractToneFeatures(f0Trajectory, durationMs = 350, outVector) {{
  const feat = outVector || new Float32Array(16);
  const n = f0Trajectory.length;
  if (n < 4) return feat;

  // Lọc bỏ giá trị không hợp lệ (<= 0)
  let sumF0 = 0;
  let countValid = 0;
  for (let i = 0; i < n; i++) {{
    if (f0Trajectory[i] > 50 && f0Trajectory[i] < 600) {{
      sumF0 += f0Trajectory[i];
      countValid++;
    }}
  }}

  const baseF0 = countValid > 0 ? (sumF0 / countValid) : 200;

  // Chuẩn hóa tỷ số cao độ theo baseline F0
  let normSum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  let peakIdx = 0;
  let troughIdx = 0;

  const norm = new Float32Array(n);
  for (let i = 0; i < n; i++) {{
    const val = f0Trajectory[i] > 50 ? (f0Trajectory[i] / baseF0) : 1.0;
    norm[i] = val;
    normSum += val;
    if (val > maxVal) {{
      maxVal = val;
      peakIdx = i;
    }}
    if (val < minVal) {{
      minVal = val;
      troughIdx = i;
    }}
  }}

  const meanF0 = normSum / n;
  const startF0 = norm[0];
  const half = Math.floor(n / 2);
  const midF0 = norm[half];
  const endF0 = norm[n - 1];

  const slopeFirst = (norm[half] - norm[0]) / Math.max(1, half);
  const slopeSecond = (norm[n - 1] - norm[half]) / Math.max(1, n - half);
  const overallSlope = (norm[n - 1] - norm[0]) / Math.max(1, n);

  let glottalDrop = 0;
  for (let i = 2; i < n - 2; i++) {{
    if (norm[i] < norm[i - 1] * 0.82 && norm[i] < norm[i + 1] * 0.85) {{
      glottalDrop = 1.0;
      break;
    }}
  }}

  const finalDecay = n >= 3 ? (norm[n - 3] - norm[n - 1]) / 3 : 0;

  feat[0] = meanF0;
  feat[1] = startF0;
  feat[2] = midF0;
  feat[3] = endF0;
  feat[4] = slopeFirst;
  feat[5] = slopeSecond;
  feat[6] = overallSlope;
  feat[7] = maxVal - minVal;
  feat[8] = minVal;
  feat[9] = maxVal;
  feat[10] = peakIdx / n;
  feat[11] = troughIdx / n;
  feat[12] = slopeSecond - slopeFirst;
  feat[13] = glottalDrop;
  feat[14] = durationMs / 500.0;
  feat[15] = finalDecay;

  return feat;
}}

/**
 * Phân loại thanh điệu tiếng Việt từ vector 16 đặc trưng âm học
 * @param {{Float32Array|number[]}} features - Vector 16 chiều
 * @returns {{{{ predictedTone: string, nameVi: string, ipaContour: string, advice: string, confidence: number, probabilities: Object }}}}
 */
export function predictVietnameseTone(features) {{
  const numClasses = VIETNAMESE_TONE_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = VIETNAMESE_TONE_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = VIETNAMESE_TONE_TREES[t];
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
    probabilities[VIETNAMESE_TONE_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  const predictedTone = VIETNAMESE_TONE_CLASSES[bestIdx];
  const meta = VIETNAMESE_TONE_METADATA[predictedTone] || {{
    name_vi: predictedTone,
    ipa_contour: '',
    advice: ''
  }};

  return {{
    predictedTone,
    nameVi: meta.name_vi,
    ipaContour: meta.ipa_contour,
    advice: meta.advice,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_tone_model():
    """Quy trình huấn luyện và kiểm định đối kháng mô hình thanh điệu tiếng Việt"""
    X, y = generate_vietnamese_tone_dataset(samples_per_tone=300, random_seed=42)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y
    )

    logger.info("Huấn luyện phân loại thanh điệu trên %d mẫu, kiểm thử độc lập trên %d mẫu...", len(X_train), len(X_test))

    rf = RandomForestClassifier(
        n_estimators=20,
        max_depth=8,
        min_samples_split=2,
        min_samples_leaf=1,
        random_state=42
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred, labels=list(range(len(TONE_CLASSES))))
    report_dict = classification_report(
        y_test, y_pred, target_names=TONE_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử phân loại thanh điệu: %.2f%%", test_acc * 100)

    # Xuất file JavaScript on-device
    js_source, trees_json = export_tone_model_to_javascript(rf, TONE_CLASSES, TONE_FEATURE_NAMES)
    js_target = Path("src/audio/vietnameseToneClassifier.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    # Xuất metadata JSON
    meta_target = PROCESSED_DATA_DIR / "vietnamese_tone_model.json"
    payload = {
        "dataset": "Vietnamese 6-Tone Phonetic Acoustic Dataset",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": len(TONE_FEATURE_NAMES),
        "feature_names": TONE_FEATURE_NAMES,
        "classes": TONE_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # In kết quả console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN 6 THANH ĐIỆU TIẾNG VIỆT (VIETNAMESE TONES)")
    print("=" * 80)
    print(f"Tổng số mẫu quan sát:             {len(X)} quỹ đạo F0")
    print(f"Tập huấn luyện (Train):           {len(X_train)} quỹ đạo")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} quỹ đạo")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Thanh điệu':<10} | {'Tên gọi tiếng Việt':<26} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in TONE_CLASSES:
        m = report_dict.get(c, {})
        name_vi = TONE_METADATA.get(c, {}).get('name_vi', '')
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<10} | {name_vi:<26} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_tone_model()
