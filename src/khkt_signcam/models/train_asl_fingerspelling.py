"""
Mô hình Huấn Luyện Nhận Diện 26 Chữ Cái Ngón Tay ASL (ASL Fingerspelling 26-Letter Classifier)
Dành cho Thủ ngữ Đa Quốc gia và Giao tiếp Đánh vần Tên riêng/Thuật ngữ (Fingerspelling):
  Toàn bộ 26 chữ cái A -> Z từ tập dữ liệu Hugging Face (Siruyy/asl-static-landmarks-v1).
  5,080 mẫu đặc trưng hình thái học bàn tay thực tế (4,064 mẫu Train + 1,016 mẫu Held-out Test).
  86 chiều đặc trưng hình học đốt ngón tay chuẩn hóa.

Biên dịch sang JavaScript thuần Zero-GC on-device cho trình duyệt.
"""

import sys
import io
import json
import logging
import urllib.request
from pathlib import Path
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix, accuracy_score

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import RAW_DATA_DIR, PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR

logger = logging.getLogger(__name__)

HF_ASL_BASE_URL = "https://huggingface.co/datasets/Siruyy/asl-static-landmarks-v1/resolve/main"

ASL_LETTERS = [chr(65 + i) for i in range(26)]

ASL_LETTER_METADATA = {
    letter: {
        'letter': letter,
        'index': i,
        'spoken_name': f"Chữ cái {letter}",
        'phonetic_en': f"Letter {letter}"
    }
    for i, letter in enumerate(ASL_LETTERS)
}

def download_asl_landmarks_dataset():
    """Tải và lưu trữ bộ dữ liệu đặc trưng ASL Landmarks từ Hugging Face"""
    asl_dir = RAW_DATA_DIR / "asl_static_landmarks"
    asl_dir.mkdir(parents=True, exist_ok=True)

    files = ['X_train.npy', 'y_train.npy', 'X_test.npy', 'y_test.npy', 'mean.npy', 'std.npy']
    paths = {}

    for fname in files:
        fpath = asl_dir / fname
        if not fpath.exists() or fpath.stat().st_size == 0:
            url = f"{HF_ASL_BASE_URL}/{fname}"
            logger.info("Đang tải %s từ Hugging Face...", fname)
            req = urllib.request.Request(url, headers={'User-Agent': 'SignCam-ML-Agent/2.0'})
            with urllib.request.urlopen(req) as resp, open(fpath, 'wb') as f:
                f.write(resp.read())
            logger.info("Đã tải xong: %s (%d bytes)", fpath, fpath.stat().st_size)
        paths[fname] = fpath

    return paths

def load_asl_dataset(paths):
    """Nạp dữ liệu từ các file .npy"""
    X_train = np.load(paths['X_train.npy'])
    y_train = np.load(paths['y_train.npy'])
    X_test = np.load(paths['X_test.npy'])
    y_test = np.load(paths['y_test.npy'])
    mean = np.load(paths['mean.npy'])
    std = np.load(paths['std.npy'])

    return X_train, y_train, X_test, y_test, mean, std

def export_asl_model_to_javascript(rf_model, class_names, mean_vec, std_vec):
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

    mean_list = [round(float(v), 5) for v in mean_vec]
    std_list = [round(float(v), 5) for v in std_vec]

    js_code = f"""/**
 * ASL Fingerspelling 26-Letter Classifier (On-Device Random Forest)
 * Mô hình nhận diện 26 chữ cái ngón tay A -> Z từ 5,080 mẫu thực tế.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const ASL_LETTERS = {json.dumps(class_names, ensure_ascii=False)};
export const ASL_LETTER_METADATA = {json.dumps(ASL_LETTER_METADATA, ensure_ascii=False, indent=2)};

export const ASL_FEATURE_MEAN = new Float32Array({json.dumps(mean_list)});
export const ASL_FEATURE_STD = new Float32Array({json.dumps(std_list)});

export const ASL_DECISION_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Chuẩn hóa vector 86 chiều theo Mean và Std của tập dữ liệu
 * @param {{Float32Array|number[]}} rawFeatures - Vector 86 chiều thô
 * @param {{Float32Array}} [outVector] - Vùng đệm 86 phần tử tùy chọn (Zero-GC)
 * @returns {{Float32Array}}
 */
export function normalizeAslFeatures(rawFeatures, outVector) {{
  const out = outVector || new Float32Array(86);
  const len = Math.min(86, rawFeatures.length);
  for (let i = 0; i < len; i++) {{
    const s = ASL_FEATURE_STD[i] > 1e-5 ? ASL_FEATURE_STD[i] : 1.0;
    out[i] = (rawFeatures[i] - ASL_FEATURE_MEAN[i]) / s;
  }}
  return out;
}}

/**
 * Phân loại chữ cái ngón tay ASL từ vector 86 đặc trưng hình thái bàn tay
 * @param {{Float32Array|number[]}} features - Vector 86 đặc trưng (đã chuẩn hóa)
 * @returns {{{{ predictedLetter: string, classIndex: number, confidence: number, spokenName: string, probabilities: Object }}}}
 */
export function predictAslLetter(features) {{
  const numClasses = ASL_LETTERS.length;
  const votes = new Float32Array(numClasses);
  const numTrees = ASL_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = ASL_DECISION_TREES[t];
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
    probabilities[ASL_LETTERS[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  const predictedLetter = ASL_LETTERS[bestIdx];
  const meta = ASL_LETTER_METADATA[predictedLetter] || {{
    spoken_name: `Chữ cái ${{predictedLetter}}`
  }};

  return {{
    predictedLetter,
    classIndex: bestIdx,
    confidence: Math.round(maxScore * 1000) / 1000,
    spokenName: meta.spoken_name,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_asl_model():
    """Quy trình huấn luyện và kiểm định đối kháng mô hình ASL Fingerspelling"""
    paths = download_asl_landmarks_dataset()
    X_train, y_train, X_test, y_test, mean_vec, std_vec = load_asl_dataset(paths)

    logger.info("Dữ liệu nạp thành công:")
    logger.info("  Tập huấn luyện (Train): %d mẫu, chiều %d", len(X_train), X_train.shape[1])
    logger.info("  Tập kiểm thử độc lập (Test): %d mẫu", len(X_test))

    # Huấn luyện Random Forest 25 cây độ sâu 12 để cân bằng giữa độ chính xác và kích thước bundle JS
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
    cm = confusion_matrix(y_test, y_pred, labels=list(range(26)))
    report_dict = classification_report(
        y_test, y_pred, target_names=ASL_LETTERS, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử ASL Fingerspelling: %.2f%%", test_acc * 100)

    # Xuất JavaScript on-device
    js_source, trees_json = export_asl_model_to_javascript(rf, ASL_LETTERS, mean_vec, std_vec)
    js_target = Path("src/recognition/aslFingerspellingClassifier.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    # Lưu kết quả metadata JSON
    meta_target = PROCESSED_DATA_DIR / "asl_fingerspelling_model.json"
    payload = {
        "dataset": "ASL Static Landmarks v1 (Hugging Face Siruyy/asl-static-landmarks-v1)",
        "total_samples": len(X_train) + len(X_test),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": X_train.shape[1],
        "classes": ASL_LETTERS,
        "test_accuracy": round(float(test_acc), 4),
        "macro_f1": round(float(report_dict['macro avg']['f1-score']), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # In kết quả console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN 26 CHỮ CÁI NGÓN TAY ASL (FINGERSPELLING)")
    print("=" * 80)
    print(f"Tổng số mẫu quan sát:             {len(X_train) + len(X_test)} vector")
    print(f"Tập huấn luyện (Train):           {len(X_train)} vector")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} vector")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Chữ cái':<10} | {'Hỗ trợ':<7} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in ASL_LETTERS:
        m = report_dict.get(c, {})
        sup = m.get('support', 0)
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<10} | {sup:<7} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_asl_model()
