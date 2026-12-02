/**
 * Vietnamese Polymer Currency Machine Learning Model
 * Mô hình nhận diện 6 mệnh giá tiền Polymer Việt Nam cho người Khiếm thị.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const CURRENCY_CLASSES = ["10000", "20000", "50000", "100000", "200000", "500000"];
export const CURRENCY_METADATA = {
  "10000": {
    "value": 10000,
    "label": "10.000 VNĐ",
    "spokenText": "Mười nghìn đồng",
    "colorName": "Vàng nâu sẫm",
    "realDimensions": "132 x 60 mm"
  },
  "20000": {
    "value": 20000,
    "label": "20.000 VNĐ",
    "spokenText": "Hai mươi nghìn đồng",
    "colorName": "Xanh biển đậm",
    "realDimensions": "136 x 65 mm"
  },
  "50000": {
    "value": 50000,
    "label": "50.000 VNĐ",
    "spokenText": "Năm mươi nghìn đồng",
    "colorName": "Hồng tím",
    "realDimensions": "140 x 65 mm"
  },
  "100000": {
    "value": 100000,
    "label": "100.000 VNĐ",
    "spokenText": "Một trăm nghìn đồng",
    "colorName": "Xanh lá cây đậm",
    "realDimensions": "144 x 65 mm"
  },
  "200000": {
    "value": 200000,
    "label": "200.000 VNĐ",
    "spokenText": "Hai trăm nghìn đồng",
    "colorName": "Đỏ gạch",
    "realDimensions": "148 x 65 mm"
  },
  "500000": {
    "value": 500000,
    "label": "500.000 VNĐ",
    "spokenText": "Năm trăm nghìn đồng",
    "colorName": "Xanh ngọc nhạt",
    "realDimensions": "152 x 65 mm"
  }
};
export const CURRENCY_FEATURE_NAMES = ["aspect_ratio", "hue_norm", "saturation", "value", "hue_sin", "hue_cos", "r_ratio", "g_ratio", "b_ratio", "color_purity"];

export const CURRENCY_DECISION_TREES = [[{"is_leaf": false, "feature": 1, "threshold": 0.06935, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.1942, "left": 3, "right": 4}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.39513, "left": 5, "right": 14}, {"is_leaf": false, "feature": 7, "threshold": 0.27811, "left": 6, "right": 9}, {"is_leaf": false, "feature": 5, "threshold": 0.02054, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.34661, "left": 10, "right": 13}, {"is_leaf": false, "feature": 6, "threshold": 0.24297, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": 0.35427, "left": 1, "right": 6}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 2, "right": 5}, {"is_leaf": false, "feature": 4, "threshold": 0.39568, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.92697, "left": 7, "right": 10}, {"is_leaf": false, "feature": 7, "threshold": 0.30017, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.25562, "left": 11, "right": 14}, {"is_leaf": false, "feature": 1, "threshold": 0.51315, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.98912, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": 0.31797, "left": 1, "right": 8}, {"is_leaf": false, "feature": 1, "threshold": 0.43307, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.55607, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 2, "threshold": 0.42894, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.32216, "left": 9, "right": 12}, {"is_leaf": false, "feature": 1, "threshold": 0.46809, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.43345, "left": 1, "right": 6}, {"is_leaf": false, "feature": 5, "threshold": 0.31825, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.32267, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.23223, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": -0.82798, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 3, "threshold": 0.64442, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 3, "threshold": 0.65095, "left": 13, "right": 14}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.39569, "left": 1, "right": 20}, {"is_leaf": false, "feature": 9, "threshold": 0.15815, "left": 2, "right": 7}, {"is_leaf": false, "feature": 5, "threshold": -0.12501, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.30482, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.412, "left": 8, "right": 19}, {"is_leaf": false, "feature": 5, "threshold": 0.92691, "left": 9, "right": 12}, {"is_leaf": false, "feature": 7, "threshold": 0.29301, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.2548, "left": 13, "right": 16}, {"is_leaf": false, "feature": 4, "threshold": -0.05705, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.04539, "left": 17, "right": 18}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.41405, "left": 1, "right": 10}, {"is_leaf": false, "feature": 1, "threshold": 0.7178, "left": 2, "right": 9}, {"is_leaf": false, "feature": 7, "threshold": 0.32203, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.35514, "left": 5, "right": 8}, {"is_leaf": false, "feature": 7, "threshold": 0.39534, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.39513, "left": 1, "right": 10}, {"is_leaf": false, "feature": 1, "threshold": 0.06957, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 4, "right": 9}, {"is_leaf": false, "feature": 6, "threshold": 0.33787, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.14421, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.39534, "left": 1, "right": 16}, {"is_leaf": false, "feature": 4, "threshold": 0.07784, "left": 2, "right": 11}, {"is_leaf": false, "feature": 1, "threshold": 0.7541, "left": 3, "right": 10}, {"is_leaf": false, "feature": 6, "threshold": 0.23292, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.3213, "left": 6, "right": 9}, {"is_leaf": false, "feature": 9, "threshold": 0.27684, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.32203, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": -0.16166, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 1, "right": 16}, {"is_leaf": false, "feature": 9, "threshold": 0.12586, "left": 2, "right": 5}, {"is_leaf": false, "feature": 8, "threshold": 0.31393, "left": 3, "right": 4}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.7178, "left": 6, "right": 15}, {"is_leaf": false, "feature": 1, "threshold": 0.06913, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.74296, "left": 9, "right": 14}, {"is_leaf": false, "feature": 6, "threshold": 0.32594, "left": 10, "right": 13}, {"is_leaf": false, "feature": 9, "threshold": 0.16012, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.06957, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.19379, "left": 3, "right": 4}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.43307, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.01868, "left": 7, "right": 10}, {"is_leaf": false, "feature": 9, "threshold": 0.18217, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": 0.35339, "left": 1, "right": 8}, {"is_leaf": false, "feature": 5, "threshold": -0.9284, "left": 2, "right": 5}, {"is_leaf": false, "feature": 9, "threshold": 0.18307, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.47141, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.31966, "left": 9, "right": 12}, {"is_leaf": false, "feature": 1, "threshold": 0.46848, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 4, "threshold": 0.42271, "left": 1, "right": 8}, {"is_leaf": false, "feature": 6, "threshold": 0.34372, "left": 2, "right": 5}, {"is_leaf": false, "feature": 2, "threshold": 0.44086, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.46809, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.31825, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": 0.31825, "left": 1, "right": 6}, {"is_leaf": false, "feature": 7, "threshold": 0.39807, "left": 2, "right": 5}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.0696, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.14218, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": 0.35209, "left": 1, "right": 6}, {"is_leaf": false, "feature": 4, "threshold": 0.38566, "left": 2, "right": 5}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.92697, "left": 7, "right": 10}, {"is_leaf": false, "feature": 8, "threshold": 0.28738, "left": 8, "right": 9}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.05705, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.75406, "left": 1, "right": 10}, {"is_leaf": false, "feature": 7, "threshold": 0.39549, "left": 2, "right": 9}, {"is_leaf": false, "feature": 4, "threshold": 0.42255, "left": 3, "right": 8}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 4, "right": 7}, {"is_leaf": false, "feature": 8, "threshold": 0.30859, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.75459, "left": 1, "right": 10}, {"is_leaf": false, "feature": 6, "threshold": 0.35281, "left": 2, "right": 7}, {"is_leaf": false, "feature": 7, "threshold": 0.39534, "left": 3, "right": 6}, {"is_leaf": false, "feature": 9, "threshold": 0.18251, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.06939, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.06961, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.28563, "left": 3, "right": 10}, {"is_leaf": false, "feature": 9, "threshold": 0.15793, "left": 4, "right": 7}, {"is_leaf": false, "feature": 6, "threshold": 0.3453, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.40449, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.39254, "left": 11, "right": 12}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": -0.936, "left": 1, "right": 4}, {"is_leaf": false, "feature": 6, "threshold": 0.18646, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.31862, "left": 5, "right": 10}, {"is_leaf": false, "feature": 4, "threshold": 0.16108, "left": 6, "right": 9}, {"is_leaf": false, "feature": 8, "threshold": 0.41391, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.4237, "left": 11, "right": 20}, {"is_leaf": false, "feature": 5, "threshold": 0.92704, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.44486, "left": 14, "right": 17}, {"is_leaf": false, "feature": 8, "threshold": 0.27806, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.50039, "left": 18, "right": 19}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 4, "threshold": 0.42271, "left": 1, "right": 10}, {"is_leaf": false, "feature": 1, "threshold": 0.2722, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.7541, "left": 4, "right": 9}, {"is_leaf": false, "feature": 1, "threshold": 0.55637, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.24297, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.35339, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 1, "right": 10}, {"is_leaf": false, "feature": 6, "threshold": 0.35339, "left": 2, "right": 5}, {"is_leaf": false, "feature": 1, "threshold": 0.43028, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.42255, "left": 6, "right": 9}, {"is_leaf": false, "feature": 4, "threshold": -0.05705, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.39534, "left": 1, "right": 14}, {"is_leaf": false, "feature": 9, "threshold": 0.15691, "left": 2, "right": 7}, {"is_leaf": false, "feature": 5, "threshold": -0.11797, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.50405, "left": 5, "right": 6}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.4076, "left": 8, "right": 13}, {"is_leaf": false, "feature": 1, "threshold": 0.06957, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.29553, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": 0.31986, "left": 1, "right": 6}, {"is_leaf": false, "feature": 4, "threshold": 0.38804, "left": 2, "right": 5}, {"is_leaf": false, "feature": 2, "threshold": 0.44086, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.92739, "left": 7, "right": 12}, {"is_leaf": false, "feature": 2, "threshold": 0.60437, "left": 8, "right": 11}, {"is_leaf": false, "feature": 1, "threshold": 0.50356, "left": 9, "right": 10}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.05376, "left": 13, "right": 14}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": 0.35209, "left": 1, "right": 6}, {"is_leaf": false, "feature": 8, "threshold": 0.33522, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.41488, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.92704, "left": 7, "right": 10}, {"is_leaf": false, "feature": 8, "threshold": 0.28738, "left": 8, "right": 9}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.2548, "left": 11, "right": 14}, {"is_leaf": false, "feature": 4, "threshold": -0.05705, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.05376, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 1, "threshold": 0.06978, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.35484, "left": 3, "right": 12}, {"is_leaf": false, "feature": 8, "threshold": 0.33351, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.23501, "left": 6, "right": 9}, {"is_leaf": false, "feature": 9, "threshold": 0.18173, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.52964, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.30388, "left": 13, "right": 14}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.39827, "left": 1, "right": 14}, {"is_leaf": false, "feature": 8, "threshold": 0.41383, "left": 2, "right": 13}, {"is_leaf": false, "feature": 2, "threshold": 0.4002, "left": 3, "right": 8}, {"is_leaf": false, "feature": 6, "threshold": 0.33541, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.14002, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.06954, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.29314, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}]];

/**
 * Trích xuất vector 10 chiều từ kích thước và màu sắc vùng tiền
 * @param {{ width: number, height: number }} dimensions - Kích thước pixel tờ tiền
 * @param {{ h: number, s: number, v: number, r?: number, g?: number, b?: number }} color - Màu sắc HSV (hoặc RGB)
 * @param {Float32Array} [outVector] - Vùng đệm 10 phần tử tùy chọn (Zero-GC)
 * @returns {Float32Array} Vector 10 chiều
 */
export function extractCurrencyFeatures(dimensions, color, outVector) {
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

  if (color.h === undefined && color.r !== undefined) {
    const max = Math.max(rf, gf, bf);
    const min = Math.min(rf, gf, bf);
    const delta = max - min;
    val = max;
    sat = max === 0 ? 0 : delta / max;
    if (delta > 0) {
      if (max === rf) hue = 60 * (((gf - bf) / delta) % 6);
      else if (max === gf) hue = 60 * ((bf - rf) / delta + 2);
      else hue = 60 * ((rf - gf) / delta + 4);
    }
    if (hue < 0) hue += 360;
  } else if (color.h !== undefined && color.r === undefined) {
    const c = val * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = val - c;
    let r1 = 0, g1 = 0, b1 = 0;
    if (hue < 60) { r1 = c; g1 = x; }
    else if (hue < 120) { r1 = x; g1 = c; }
    else if (hue < 180) { g1 = c; b1 = x; }
    else if (hue < 240) { g1 = x; b1 = c; }
    else if (hue < 300) { r1 = x; b1 = c; }
    else { r1 = c; b1 = x; }
    rf = r1 + m;
    gf = g1 + m;
    bf = b1 + m;
  }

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
}

/**
 * Dự đoán mệnh giá tiền Polymer từ vector 10 đặc trưng
 * @param {Float32Array|number[]} features - Vector 10 chiều
 * @returns {{ predictedDenomination: string, value: number, label: string, spokenText: string, colorName: string, confidence: number, probabilities: Object }}
 */
export function predictCurrencyDenomination(features) {
  const numClasses = CURRENCY_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = CURRENCY_DECISION_TREES.length;

  for (let t = 0; t < numTrees; t++) {
    const nodes = CURRENCY_DECISION_TREES[t];
    let curr = 0;
    while (!nodes[curr].is_leaf) {
      const n = nodes[curr];
      if (features[n.feature] <= n.threshold) {
        curr = n.left;
      } else {
        curr = n.right;
      }
    }
    const probs = nodes[curr].probs;
    for (let c = 0; c < numClasses; c++) {
      votes[c] += probs[c];
    }
  }

  let bestIdx = 0;
  let maxScore = -1;
  const probabilities = {};

  for (let c = 0; c < numClasses; c++) {
    const p = votes[c] / numTrees;
    probabilities[CURRENCY_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {
      maxScore = p;
      bestIdx = c;
    }
  }

  const predictedDenomination = CURRENCY_CLASSES[bestIdx];
  const meta = CURRENCY_METADATA[predictedDenomination] || {
    value: parseInt(predictedDenomination, 10),
    label: `${predictedDenomination} VNĐ`,
    spokenText: '',
    colorName: ''
  };

  return {
    predictedDenomination,
    value: meta.value,
    label: meta.label,
    spokenText: meta.spokenText,
    colorName: meta.colorName,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  };
}
