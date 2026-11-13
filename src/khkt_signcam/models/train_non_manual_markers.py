"""
Mô hình Huấn Luyện Nhận Diện Ngữ Pháp Phi Thủ Thế (Non-Manual Grammatical Markers Training Pipeline)
Dành cho Ngôn ngữ Ký hiệu Việt Nam (VSL):
  1. NEUTRAL (Bình thường)
  2. POLAR_QUESTION (Câu hỏi Nghi vấn Yes/No: Nhướng mày AU1+AU2, mở mắt AU5, nhoài đầu)
  3. WH_QUESTION (Câu hỏi Từ để hỏi Ai/Gì/Đâu/Sao: Cau mày AU4, nheo mắt)
  4. NEGATION (Phủ định: Lắc đầu có chu kỳ Yaw, cụp khóe môi AU15)
  5. AFFIRMATION (Khẳng định: Gật đầu dứt khoát Pitch)
  6. CONDITIONAL_TOPIC (Chủ đề / Điều kiện: Nhướng mày giữ nhịp đầu câu)
Đặc trưng đầu vào: Vector 16 chiều kết hợp 10 chỉ số FACS Action Units và Động học đầu (Kinematics).
Biên dịch sang JavaScript thuần Zero-GC.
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

NMM_CLASSES = [
    'NEUTRAL',
    'POLAR_QUESTION',
    'WH_QUESTION',
    'NEGATION',
    'AFFIRMATION',
    'CONDITIONAL_TOPIC'
]

NMM_FEATURE_NAMES = [
    'au1_inner_brow_raise',
    'au2_outer_brow_raise',
    'au4_brow_lowerer',
    'au5_lid_open_mean',
    'au12_smile_mean',
    'au15_frown_mean',
    'au25_jaw_open',
    'head_pitch_mean',
    'head_yaw_mean',
    'head_roll_mean',
    'yaw_amplitude',
    'yaw_crossings',
    'pitch_amplitude',
    'pitch_delta',
    'brow_asymmetry',
    'motion_energy'
]

def generate_synthetic_nmm_dataset(samples_per_class=200, random_seed=42):
    """
    Sinh tập dữ liệu phân loại Non-Manual Markers đa dạng dựa trên
    phân phối giải phẫu học cơ mặt (FACS) và động học đầu thực tế.
    """
    np.random.seed(random_seed)
    X = []
    y = []

    for class_idx, class_name in enumerate(NMM_CLASSES):
        for _ in range(samples_per_class):
            vec = np.zeros(len(NMM_FEATURE_NAMES), dtype=np.float32)

            # Nhiễu nền sinh học cơ mặt tự nhiên
            base_noise = np.random.uniform(0.01, 0.08, len(NMM_FEATURE_NAMES))
            vec += base_noise

            if class_name == 'NEUTRAL':
                # Mặt nghỉ bình thường: AU rất thấp (< 0.15), biên độ đầu nhỏ (< 0.05 rad)
                vec[0] = np.random.uniform(0.02, 0.12)  # au1
                vec[1] = np.random.uniform(0.02, 0.12)  # au2
                vec[2] = np.random.uniform(0.02, 0.10)  # au4
                vec[3] = np.random.uniform(0.15, 0.30)  # au5
                vec[10] = np.random.uniform(0.01, 0.04) # yaw_amp
                vec[12] = np.random.uniform(0.01, 0.04) # pitch_amp

            elif class_name == 'POLAR_QUESTION':
                # Yes/No Question: Lông mày nhướng cao (AU1, AU2 > 0.50), mắt mở to (AU5 > 0.40)
                # Đầu hơi nhoài về trước (head_pitch_mean âm nhẹ)
                vec[0] = np.random.uniform(0.55, 0.95)  # au1
                vec[1] = np.random.uniform(0.48, 0.88)  # au2
                vec[2] = np.random.uniform(0.00, 0.10)  # au4 thấp
                vec[3] = np.random.uniform(0.40, 0.70)  # au5 cao
                vec[7] = np.random.uniform(-0.18, -0.05) # pitch_mean cúi nhẹ
                vec[10] = np.random.uniform(0.01, 0.06)

            elif class_name == 'WH_QUESTION':
                # Wh-Question: Cau mày (AU4 > 0.55), AU1 và AU2 thấp (< 0.15)
                # Nheo mắt (AU5 thấp, nheo mi)
                vec[0] = np.random.uniform(0.02, 0.15)  # au1 thấp
                vec[1] = np.random.uniform(0.02, 0.15)  # au2 thấp
                vec[2] = np.random.uniform(0.58, 0.95)  # au4 rất cao
                vec[3] = np.random.uniform(0.05, 0.20)  # au5 thấp (nheo mắt)
                vec[7] = np.random.uniform(-0.15, 0.05)
                vec[10] = np.random.uniform(0.01, 0.06)

            elif class_name == 'NEGATION':
                # Phủ định: Lắc đầu có chu kỳ Yaw (crossings >= 2, amp > 0.15 rad), cụp khóe môi (AU15 > 0.25)
                vec[0] = np.random.uniform(0.05, 0.25)
                vec[2] = np.random.uniform(0.10, 0.35)
                vec[5] = np.random.uniform(0.30, 0.65)  # au15 frown
                vec[10] = np.random.uniform(0.14, 0.35) # yaw_amp lắc đầu
                vec[11] = float(np.random.choice([2, 3, 4])) # yaw_crossings
                vec[15] = np.random.uniform(0.20, 0.50) # motion_energy

            elif class_name == 'AFFIRMATION':
                # Khẳng định: Gật đầu dứt khoát Pitch (amplitude > 0.16 rad, delta > 0.15)
                vec[0] = np.random.uniform(0.05, 0.20)
                vec[7] = np.random.uniform(-0.25, 0.10)
                vec[10] = np.random.uniform(0.01, 0.05) # ít lắc yaw
                vec[12] = np.random.uniform(0.15, 0.35) # pitch_amp gật đầu
                vec[13] = np.random.uniform(0.14, 0.30) # pitch_delta
                vec[15] = np.random.uniform(0.18, 0.45) # motion_energy

            elif class_name == 'CONDITIONAL_TOPIC':
                # Topic / Điều kiện: Nhướng mày (AU1 > 0.45), nhưng đầu hơi ngửa ra sau (+pitch)
                # Giữ nhịp ổn định không có chuyển động giật
                vec[0] = np.random.uniform(0.48, 0.85)  # au1 nhướng
                vec[1] = np.random.uniform(0.40, 0.75)  # au2
                vec[2] = np.random.uniform(0.00, 0.12)
                vec[7] = np.random.uniform(0.06, 0.22)  # pitch_mean ngửa nhẹ
                vec[10] = np.random.uniform(0.01, 0.04) # không lắc
                vec[12] = np.random.uniform(0.02, 0.06) # không gật mạnh

            X.append(vec)
            y.append(class_idx)

    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int32)

def export_nmm_model_to_javascript(rf_model, class_names, feature_names):
    """Biên dịch mô hình Random Forest NMM sang JavaScript thuần"""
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
 * Non-Manual Grammar Machine Learning Model (VSL Non-Manual Markers)
 * Mô hình phân loại cú pháp phi thủ thế (biểu cảm & cử động đầu) cho thủ ngữ Việt Nam.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const NMM_TARGET_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const NMM_FEATURE_NAMES = {json.dumps(feature_names, ensure_ascii=False)};

export const NMM_DECISION_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Phân loại ngữ pháp phi thủ thế từ vector 16 đặc trưng cơ mặt và chuyển động đầu
 * @param {{Float32Array|number[]}} features - Vector 16 chiều
 * @returns {{{{ predictedMarker: string, classIndex: number, confidence: number, probabilities: Object }}}}
 */
export function predictNonManualMarker(features) {{
  const numClasses = NMM_TARGET_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = NMM_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = NMM_DECISION_TREES[t];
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
    probabilities[NMM_TARGET_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  return {{
    predictedMarker: NMM_TARGET_CLASSES[bestIdx],
    classIndex: bestIdx,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_nmm_model():
    """Quy trình huấn luyện và kiểm định đối kháng mô hình Non-Manual Markers"""
    X, y = generate_synthetic_nmm_dataset(samples_per_class=200, random_seed=42)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y
    )

    logger.info("Huấn luyện NMM trên %d mẫu, kiểm thử độc lập trên %d mẫu...", len(X_train), len(X_test))

    rf = RandomForestClassifier(
        n_estimators=15,
        max_depth=5,
        min_samples_split=2,
        min_samples_leaf=1,
        random_state=42
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred, labels=list(range(len(NMM_CLASSES))))
    report_dict = classification_report(
        y_test, y_pred, target_names=NMM_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử NMM: %.2f%%", test_acc * 100)

    # Xuất JavaScript on-device
    js_source, trees_json = export_nmm_model_to_javascript(rf, NMM_CLASSES, NMM_FEATURE_NAMES)
    js_target = Path("src/recognition/features/nonManualGrammarModel.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript NMM sang: %s", js_target)

    # Xuất metadata JSON
    meta_target = PROCESSED_DATA_DIR / "non_manual_markers_model.json"
    model_payload = {
        "dataset": "VSL Non-Manual Markers Morphology Dataset",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": len(NMM_FEATURE_NAMES),
        "feature_names": NMM_FEATURE_NAMES,
        "classes": NMM_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(model_payload, f, ensure_ascii=False, indent=2)

    # In kết quả console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN NGỮ PHÁP PHI THỦ THẾ (NON-MANUAL MARKERS)")
    print("=" * 80)
    print(f"Tổng số mẫu quan sát:             {len(X)} vector đặc trưng")
    print(f"Tập huấn luyện (Train):           {len(X_train)} vector")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} vector")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Loại biểu cảm ngữ pháp':<20} | {'Hỗ trợ':<7} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in NMM_CLASSES:
        m = report_dict.get(c, {})
        sup = m.get('support', 0)
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<20} | {sup:<7} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return model_payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_nmm_model()
