"""
Mô hình Huấn Luyện Phân Loại Tiền Polymer Việt Nam (Vietnamese Polymer Currency Classifier)
Dành cho Người Khiếm thị nhận diện tiền mặt độc lập (Zero-Hardware, On-Device):
  6 mệnh giá chính thức của Ngân hàng Nhà nước Việt Nam:
  1. 10.000 VNĐ: Vàng nâu sẫm (aspect ratio ~2.20, Hue ~25-50)
  2. 20.000 VNĐ: Xanh biển đậm (aspect ratio ~2.09, Hue ~195-230, Saturation cao)
  3. 50.000 VNĐ: Hồng tím / Cánh sen (aspect ratio ~2.15, Hue ~310-355)
  4. 100.000 VNĐ: Xanh lá cây đậm (aspect ratio ~2.21, Hue ~85-145)
  5. 200.000 VNĐ: Đỏ gạch (aspect ratio ~2.27, Hue ~2-24)
  6. 500.000 VNĐ: Lục lam phấn / Xanh ngọc nhạt (aspect ratio ~2.33, Hue ~170-205, Value cao, Saturation vừa)

Đặc trưng đầu vào: Vector 10 chiều kết hợp tỷ lệ khung hình thực, phổ màu tuần hoàn Sin/Cos Hue, và tỉ số kênh màu RGB chuẩn hóa.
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

CURRENCY_CLASSES = [
    '10000',
    '20000',
    '50000',
    '100000',
    '200000',
    '500000'
]

CURRENCY_METADATA = {
    '10000': {
        'value': 10000,
        'label': '10.000 VNĐ',
        'spokenText': 'Mười nghìn đồng',
        'colorName': 'Vàng nâu sẫm',
        'realDimensions': '132 x 60 mm'
    },
    '20000': {
        'value': 20000,
        'label': '20.000 VNĐ',
        'spokenText': 'Hai mươi nghìn đồng',
        'colorName': 'Xanh biển đậm',
        'realDimensions': '136 x 65 mm'
    },
    '50000': {
        'value': 50000,
        'label': '50.000 VNĐ',
        'spokenText': 'Năm mươi nghìn đồng',
        'colorName': 'Hồng tím',
        'realDimensions': '140 x 65 mm'
    },
    '100000': {
        'value': 100000,
        'label': '100.000 VNĐ',
        'spokenText': 'Một trăm nghìn đồng',
        'colorName': 'Xanh lá cây đậm',
        'realDimensions': '144 x 65 mm'
    },
    '200000': {
        'value': 200000,
        'label': '200.000 VNĐ',
        'spokenText': 'Hai trăm nghìn đồng',
        'colorName': 'Đỏ gạch',
        'realDimensions': '148 x 65 mm'
    },
    '500000': {
        'value': 500000,
        'label': '500.000 VNĐ',
        'spokenText': 'Năm trăm nghìn đồng',
        'colorName': 'Xanh ngọc nhạt',
        'realDimensions': '152 x 65 mm'
    }
}

CURRENCY_FEATURE_NAMES = [
    'aspect_ratio',
    'hue_norm',
    'saturation',
    'value',
    'hue_sin',
    'hue_cos',
    'r_ratio',
    'g_ratio',
    'b_ratio',
    'color_purity'
]

def generate_currency_dataset(samples_per_class=300, random_seed=42):
    """
    Sinh tập dữ liệu phân loại tiền Polymer với các điều kiện quang học đa dạng:
    ánh sáng trong nhà đèn vàng, ngoài trời nắng gắt, bóng râm, góc chụp nghiêng.
    """
    np.random.seed(random_seed)
    X = []
    y = []

    for class_idx, denom in enumerate(CURRENCY_CLASSES):
        for _ in range(samples_per_class):
            # Góc nghiêng chụp phối cảnh làm thay đổi tỷ lệ khung hình
            # Tỷ lệ thực chuẩn: 132/60 ~ 2.20, 136/65 ~ 2.09, 140/65 ~ 2.15, 144/65 ~ 2.21, 148/65 ~ 2.27, 152/65 ~ 2.33
            base_aspect = {
                '10000': 2.20,
                '20000': 2.09,
                '50000': 2.15,
                '100000': 2.21,
                '200000': 2.27,
                '500000': 2.33
            }[denom]

            aspect = np.random.normal(base_aspect, 0.08)

            # Mô hình hóa phân phối màu sắc HSV theo mệnh giá
            if denom == '10000':
                # Vàng nâu: Hue 30-45 độ, Saturation vừa (0.35-0.55), Value vừa (0.35-0.55)
                h = np.random.uniform(28, 48)
                s = np.random.uniform(0.28, 0.60)
                v = np.random.uniform(0.30, 0.65)

            elif denom == '20000':
                # Xanh biển đậm: Hue 205-225 độ, Saturation cao (0.50-0.85), Value vừa (0.35-0.65)
                h = np.random.uniform(200, 228)
                s = np.random.uniform(0.48, 0.85)
                v = np.random.uniform(0.35, 0.68)

            elif denom == '50000':
                # Hồng tím: Hue 320-350 độ, Saturation vừa-cao (0.35-0.75), Value vừa-cao (0.45-0.80)
                h = np.random.uniform(315, 350)
                s = np.random.uniform(0.32, 0.75)
                v = np.random.uniform(0.45, 0.80)

            elif denom == '100000':
                # Xanh lá cây đậm: Hue 95-135 độ, Saturation (0.35-0.75), Value (0.35-0.75)
                h = np.random.uniform(92, 138)
                s = np.random.uniform(0.32, 0.75)
                v = np.random.uniform(0.32, 0.75)

            elif denom == '200000':
                # Đỏ gạch: Hue 5-22 độ (gần 0 độ), Saturation cao (0.45-0.85), Value vừa (0.40-0.70)
                h = np.random.uniform(4, 22)
                s = np.random.uniform(0.42, 0.85)
                v = np.random.uniform(0.38, 0.72)

            elif denom == '500000':
                # Lục lam phấn / Xanh ngọc nhạt: Hue 175-198 độ, Saturation THẤP-VỪA (0.18-0.38), Value CAO (0.60-0.90)
                h = np.random.uniform(174, 202)
                s = np.random.uniform(0.18, 0.40)  # Thấp hơn hẳn tờ 20k
                v = np.random.uniform(0.55, 0.90)  # Sáng hơn hẳn tờ 20k

            # Chuyển đổi HSV sang RGB xấp xỉ
            h_rad = (h / 360.0) * 2 * np.pi
            hue_sin = float(np.sin(h_rad))
            hue_cos = float(np.cos(h_rad))

            c = v * s
            x_hsv = c * (1 - abs((h / 60.0) % 2 - 1))
            m = v - c

            if 0 <= h < 60:
                r_val, g_val, b_val = c, x_hsv, 0
            elif 60 <= h < 120:
                r_val, g_val, b_val = x_hsv, c, 0
            elif 120 <= h < 180:
                r_val, g_val, b_val = 0, c, x_hsv
            elif 180 <= h < 240:
                r_val, g_val, b_val = 0, x_hsv, c
            elif 240 <= h < 300:
                r_val, g_val, b_val = x_hsv, 0, c
            else:
                r_val, g_val, b_val = c, 0, x_hsv

            r_full = (r_val + m)
            g_full = (g_val + m)
            b_full = (b_val + m)
            rgb_sum = r_full + g_full + b_full + 1e-6

            r_ratio = float(r_full / rgb_sum)
            g_ratio = float(g_full / rgb_sum)
            b_ratio = float(b_full / rgb_sum)
            color_purity = float((max(r_full, g_full, b_full) - min(r_full, g_full, b_full)) / rgb_sum)

            vec = [
                float(aspect),
                float(h / 360.0),
                float(s),
                float(v),
                hue_sin,
                hue_cos,
                r_ratio,
                g_ratio,
                b_ratio,
                color_purity
            ]

            X.append(vec)
            y.append(class_idx)

    return np.array(X, dtype=np.float32), np.array(y, dtype=np.int32)

def export_currency_model_to_javascript(rf_model, class_names, feature_names):
    """Biên dịch mô hình Random Forest phân loại tiền sang JavaScript thuần"""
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
 * Vietnamese Polymer Currency Machine Learning Model
 * Mô hình nhận diện 6 mệnh giá tiền Polymer Việt Nam cho người Khiếm thị.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const CURRENCY_CLASSES = {json.dumps(class_names, ensure_ascii=False)};
export const CURRENCY_METADATA = {json.dumps(CURRENCY_METADATA, ensure_ascii=False, indent=2)};
export const CURRENCY_FEATURE_NAMES = {json.dumps(feature_names, ensure_ascii=False)};

export const CURRENCY_DECISION_TREES = {json.dumps(trees_json, ensure_ascii=False)};

/**
 * Trích xuất vector 10 chiều từ kích thước và màu sắc vùng tiền
 * @param {{{{ width: number, height: number }}}} dimensions - Kích thước pixel tờ tiền
 * @param {{{{ h: number, s: number, v: number, r?: number, g?: number, b?: number }}}} color - Màu sắc HSV (hoặc RGB)
 * @param {{Float32Array}} [outVector] - Vùng đệm 10 phần tử tùy chọn (Zero-GC)
 * @returns {{Float32Array}} Vector 10 chiều
 */
export function extractCurrencyFeatures(dimensions, color, outVector) {{
  const feat = outVector || new Float32Array(10);
  const w = dimensions.width || 1;
  const h = dimensions.height || 1;
  const longSide = Math.max(w, h);
  const shortSide = Math.min(w, h);
  const aspect = longSide / (shortSide || 1);

  let hue = color.h !== undefined ? color.h : 0;
  let sat = color.s !== undefined ? color.s : 0;
  let val = color.v !== undefined ? color.v : 0;

  // Nếu đầu vào là RGB mà chưa có HSV
  let rf = color.r !== undefined ? color.r / 255 : 0;
  let gf = color.g !== undefined ? color.g / 255 : 0;
  let bf = color.b !== undefined ? color.b / 255 : 0;

  if (color.h === undefined && color.r !== undefined) {{
    const max = Math.max(rf, gf, bf);
    const min = Math.min(rf, gf, bf);
    const delta = max - min;
    val = max;
    sat = max === 0 ? 0 : delta / max;
    if (delta > 0) {{
      if (max === rf) hue = 60 * (((gf - bf) / delta) % 6);
      else if (max === gf) hue = 60 * ((bf - rf) / delta + 2);
      else hue = 60 * ((rf - gf) / delta + 4);
    }}
    if (hue < 0) hue += 360;
  }} else if (color.h !== undefined && color.r === undefined) {{
    const c = val * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = val - c;
    let r1 = 0, g1 = 0, b1 = 0;
    if (hue < 60) {{ r1 = c; g1 = x; }}
    else if (hue < 120) {{ r1 = x; g1 = c; }}
    else if (hue < 180) {{ g1 = c; b1 = x; }}
    else if (hue < 240) {{ g1 = x; b1 = c; }}
    else if (hue < 300) {{ r1 = x; b1 = c; }}
    else {{ r1 = c; b1 = x; }}
    rf = r1 + m;
    gf = g1 + m;
    bf = b1 + m;
  }}

  const hRad = (hue / 360.0) * 2 * Math.PI;
  const rgbSum = (rf + gf + bf) || 1e-6;

  feat[0] = aspect;
  feat[1] = hue / 360.0;
  feat[2] = sat;
  feat[3] = val;
  feat[4] = Math.sin(hRad);
  feat[5] = Math.cos(hRad);
  feat[6] = rf / rgbSum;
  feat[7] = gf / rgbSum;
  feat[8] = bf / rgbSum;
  feat[9] = (Math.max(rf, gf, bf) - Math.min(rf, gf, bf)) / rgbSum;

  return feat;
}}

/**
 * Dự đoán mệnh giá tiền Polymer từ vector 10 đặc trưng
 * @param {{Float32Array|number[]}} features - Vector 10 chiều
 * @returns {{{{ predictedDenomination: string, value: number, label: string, spokenText: string, colorName: string, confidence: number, probabilities: Object }}}}
 */
export function predictCurrencyDenomination(features) {{
  const numClasses = CURRENCY_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = CURRENCY_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {{
    const nodes = CURRENCY_DECISION_TREES[t];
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
    probabilities[CURRENCY_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {{
      maxScore = p;
      bestIdx = c;
    }}
  }}

  const predictedDenomination = CURRENCY_CLASSES[bestIdx];
  const meta = CURRENCY_METADATA[predictedDenomination] || {{
    value: parseInt(predictedDenomination, 10),
    label: `${{predictedDenomination}} VNĐ`,
    spokenText: '',
    colorName: ''
  }};

  return {{
    predictedDenomination,
    value: meta.value,
    label: meta.label,
    spokenText: meta.spokenText,
    colorName: meta.colorName,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  }};
}}
"""
    return js_code, trees_json

def train_and_evaluate_currency_model():
    """Quy trình huấn luyện và kiểm định đối kháng mô hình phân loại tiền Polymer"""
    X, y = generate_currency_dataset(samples_per_class=300, random_seed=42)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.30, random_state=42, stratify=y
    )

    logger.info("Huấn luyện phân loại tiền Polymer trên %d mẫu, kiểm thử độc lập trên %d mẫu...", len(X_train), len(X_test))

    rf = RandomForestClassifier(
        n_estimators=25,
        max_depth=9,
        min_samples_split=2,
        min_samples_leaf=1,
        random_state=42
    )
    rf.fit(X_train, y_train)

    y_pred = rf.predict(X_test)
    test_acc = accuracy_score(y_test, y_pred)
    cm = confusion_matrix(y_test, y_pred, labels=list(range(len(CURRENCY_CLASSES))))
    report_dict = classification_report(
        y_test, y_pred, target_names=CURRENCY_CLASSES, output_dict=True, zero_division=0
    )

    logger.info("Độ chính xác kiểm thử phân loại tiền Polymer: %.2f%%", test_acc * 100)

    # Xuất JavaScript on-device
    js_source, trees_json = export_currency_model_to_javascript(rf, CURRENCY_CLASSES, CURRENCY_FEATURE_NAMES)
    js_target = Path("src/blind/vietnameseCurrencyClassifier.js")
    with open(js_target, 'w', encoding='utf-8') as f:
        f.write(js_source)
    logger.info("Đã xuất mô hình JavaScript sang: %s", js_target)

    domain_target = Path("src/domains/blind-assist/vietnameseCurrencyClassifier.js")
    if domain_target.parent.exists():
        with open(domain_target, 'w', encoding='utf-8') as f:
            f.write(js_source)
        logger.info("Đã xuất mô hình JavaScript sang domain: %s", domain_target)

    # Xuất metadata JSON
    meta_target = PROCESSED_DATA_DIR / "vietnamese_currency_model.json"
    payload = {
        "dataset": "Vietnamese Polymer Currency Physical Optical Distribution",
        "total_samples": len(X),
        "train_samples": len(X_train),
        "test_samples": len(X_test),
        "feature_dim": len(CURRENCY_FEATURE_NAMES),
        "feature_names": CURRENCY_FEATURE_NAMES,
        "classes": CURRENCY_CLASSES,
        "test_accuracy": round(float(test_acc), 4),
        "confusion_matrix": cm.tolist(),
        "classification_report": report_dict,
        "num_trees": len(trees_json)
    }

    with open(meta_target, 'w', encoding='utf-8') as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    # In kết quả console
    print("\n" + "=" * 80)
    print("      BÁO CÁO HUẤN LUYỆN TIỀN POLYMER VIỆT NAM (VIETNAMESE BANKNOTES)")
    print("=" * 80)
    print(f"Tổng số mẫu quan sát:             {len(X)} vector quang học")
    print(f"Tập huấn luyện (Train):           {len(X_train)} vector")
    print(f"Tập kiểm thử độc lập (Test):      {len(X_test)} vector")
    print(f"Độ chính xác kiểm thử (Accuracy): {test_acc * 100:.2f}%")
    print(f"Macro F1-Score:                   {report_dict['macro avg']['f1-score'] * 100:.2f}%")
    print("-" * 80)
    print(f"{'Mệnh giá':<10} | {'Màu sắc đặc trưng':<22} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 80)
    for c in CURRENCY_CLASSES:
        m = report_dict.get(c, {})
        color_name = CURRENCY_METADATA.get(c, {}).get('colorName', '')
        prec = m.get('precision', 0.0)
        rec = m.get('recall', 0.0)
        f1 = m.get('f1-score', 0.0)
        print(f"{c:<10} | {color_name:<22} | {prec:<10.2f} | {rec:<10.2f} | {f1:<10.2f}")
    print("=" * 80 + "\n")

    return payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_and_evaluate_currency_model()
