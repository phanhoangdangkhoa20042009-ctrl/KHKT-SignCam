/**
 * Vietnamese Tone Classifier (6 Thanh Điệu Tiếng Việt)
 * Mô hình phân loại thanh điệu từ chuỗi quỹ đạo F0 thời gian thực cho người Khiếm thính luyện giọng.
 * 100% on-device, Zero-GC, không có cuộc gọi mạng ngoài.
 */

export const VIETNAMESE_TONE_CLASSES = ["NGANG", "HUYEN", "SAC", "HOI", "NGA", "NANG"];
export const VIETNAMESE_TONE_METADATA = {
  "NGANG": {
    "name_vi": "Thanh Ngang (Không dấu)",
    "ipa_contour": "33 / 44",
    "diacritic": "",
    "example": "ba, ma, ca, la",
    "advice": "Giữ cao độ giọng đều đặn, thả lỏng dây thanh âm, không nâng cao hoặc hạ giọng."
  },
  "HUYEN": {
    "name_vi": "Thanh Huyền",
    "ipa_contour": "21 / 31",
    "diacritic": "`",
    "example": "bà, mà, cà, là",
    "advice": "Hạ thấp giọng dần dần từ đầu đến cuối âm tiết, thả lỏng hơi thở."
  },
  "SAC": {
    "name_vi": "Thanh Sắc",
    "ipa_contour": "35 / 45",
    "diacritic": "´",
    "example": "bá, má, cá, lá",
    "advice": "Đẩy hơi mạnh và nâng cao độ giọng vút lên về cuối âm tiết."
  },
  "HOI": {
    "name_vi": "Thanh Hỏi",
    "ipa_contour": "312 / 313",
    "diacritic": "?",
    "example": "bả, mả, cả, lả",
    "advice": "Hạ giọng trầm xuống trước rồi uốn hơi nâng nhẹ lên trở lại."
  },
  "NGA": {
    "name_vi": "Thanh Ngã",
    "ipa_contour": "35~ / 325",
    "diacritic": "~",
    "example": "bã, mã, cá, lã",
    "advice": "Bắt đầu vút lên, khép nhanh thanh môn tạo độ nghẹn rồi tiếp tục vút cao."
  },
  "NANG": {
    "name_vi": "Thanh Nặng",
    "ipa_contour": "21? / 22?",
    "diacritic": ".",
    "example": "bạ, mạ, cạ, lạ",
    "advice": "Hạ giọng thật nhanh, siết thanh môn đột ngột làm âm bật ra dứt khoát và ngắn."
  }
};
export const VIETNAMESE_TONE_FEATURE_NAMES = ["mean_f0_ratio", "start_f0_ratio", "mid_f0_ratio", "end_f0_ratio", "slope_first_half", "slope_second_half", "overall_slope", "f0_range_ratio", "min_f0_ratio", "max_f0_ratio", "peak_time_fraction", "trough_time_fraction", "curvature", "glottal_drop_present", "duration_ms", "final_decay_rate"];

export const VIETNAMESE_TONE_TREES = [[{"is_leaf": false, "feature": 5, "threshold": 0.00968, "left": 1, "right": 8}, {"is_leaf": false, "feature": 4, "threshold": -0.00946, "left": 2, "right": 7}, {"is_leaf": false, "feature": 5, "threshold": -0.0324, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.86299, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.01344, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 15, "threshold": -0.02381, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.28125, "left": 13, "right": 16}, {"is_leaf": false, "feature": 4, "threshold": 0.00807, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.61381, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 0, "threshold": 0.98267, "left": 3, "right": 6}, {"is_leaf": false, "feature": 6, "threshold": -0.00788, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 0, "threshold": 1.05474, "left": 7, "right": 10}, {"is_leaf": false, "feature": 5, "threshold": 0.01189, "left": 8, "right": 9}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.28125, "left": 11, "right": 14}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 12, "threshold": -0.01502, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 3, "threshold": 1.2094, "left": 3, "right": 10}, {"is_leaf": false, "feature": 5, "threshold": 0.00765, "left": 4, "right": 7}, {"is_leaf": false, "feature": 0, "threshold": 0.97135, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 0, "threshold": 0.98785, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.51715, "left": 11, "right": 16}, {"is_leaf": false, "feature": 4, "threshold": 0.00448, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 17, "right": 18}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 14, "threshold": 0.54216, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 6, "threshold": -0.00817, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 9, "threshold": 1.22543, "left": 5, "right": 8}, {"is_leaf": false, "feature": 7, "threshold": 0.11393, "left": 6, "right": 7}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.48518, "left": 9, "right": 18}, {"is_leaf": false, "feature": 5, "threshold": 0.04356, "left": 10, "right": 17}, {"is_leaf": false, "feature": 14, "threshold": 0.57087, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 2, "threshold": 1.22798, "left": 13, "right": 16}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 19, "right": 20}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 3, "threshold": 1.21769, "left": 1, "right": 8}, {"is_leaf": false, "feature": 14, "threshold": 0.54118, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 6, "threshold": -0.00838, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.92216, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 12, "threshold": -0.0019, "left": 9, "right": 12}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.00549, "left": 13, "right": 14}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.61381, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.11393, "left": 3, "right": 4}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 3, "threshold": 0.91524, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 0, "threshold": 1.0453, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 12, "threshold": -0.00208, "left": 9, "right": 14}, {"is_leaf": false, "feature": 7, "threshold": 0.42358, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.94527, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 0, "threshold": 0.85669, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 3, "right": 20}, {"is_leaf": false, "feature": 3, "threshold": 0.88871, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 2, "threshold": 0.96597, "left": 6, "right": 13}, {"is_leaf": false, "feature": 12, "threshold": 0.01056, "left": 7, "right": 8}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 12, "threshold": 0.01764, "left": 9, "right": 12}, {"is_leaf": false, "feature": 15, "threshold": 0.00149, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.01456, "left": 14, "right": 19}, {"is_leaf": false, "feature": 4, "threshold": -0.00501, "left": 15, "right": 18}, {"is_leaf": false, "feature": 15, "threshold": -0.00796, "left": 16, "right": 17}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 0, "threshold": 1.05474, "left": 1, "right": 8}, {"is_leaf": false, "feature": 3, "threshold": 0.88871, "left": 2, "right": 5}, {"is_leaf": false, "feature": 6, "threshold": -0.02663, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.92145, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 0, "threshold": 1.19004, "left": 9, "right": 12}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.25, "left": 13, "right": 16}, {"is_leaf": false, "feature": 6, "threshold": 0.03214, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 12, "threshold": -0.01594, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 0, "threshold": 0.98267, "left": 3, "right": 6}, {"is_leaf": false, "feature": 3, "threshold": 0.90946, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 9, "threshold": 1.07889, "left": 7, "right": 8}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.48357, "left": 9, "right": 14}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 10, "right": 13}, {"is_leaf": false, "feature": 12, "threshold": 0.02561, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 1, "threshold": 0.94601, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 17, "right": 18}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": -0.02663, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 9, "threshold": 1.21713, "left": 3, "right": 12}, {"is_leaf": false, "feature": 5, "threshold": 0.00936, "left": 4, "right": 11}, {"is_leaf": false, "feature": 5, "threshold": -0.00689, "left": 5, "right": 8}, {"is_leaf": false, "feature": 7, "threshold": 0.15141, "left": 6, "right": 7}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.13409, "left": 9, "right": 10}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 15, "threshold": -0.02297, "left": 13, "right": 16}, {"is_leaf": false, "feature": 11, "threshold": 0.28125, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 17, "right": 18}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.1112, "left": 1, "right": 4}, {"is_leaf": false, "feature": 12, "threshold": 0.01927, "left": 2, "right": 3}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.61259, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 7, "right": 12}, {"is_leaf": false, "feature": 5, "threshold": 5e-05, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 9, "threshold": 1.22543, "left": 10, "right": 11}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 9, "threshold": 1.21915, "left": 1, "right": 8}, {"is_leaf": false, "feature": 7, "threshold": 0.11393, "left": 2, "right": 3}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.00086, "left": 4, "right": 7}, {"is_leaf": false, "feature": 14, "threshold": 0.53833, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 0, "threshold": 0.85614, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 9, "threshold": 1.22543, "left": 3, "right": 10}, {"is_leaf": false, "feature": 5, "threshold": 0.01046, "left": 4, "right": 9}, {"is_leaf": false, "feature": 4, "threshold": -0.00874, "left": 5, "right": 8}, {"is_leaf": false, "feature": 11, "threshold": 0.59375, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": 0.00549, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.9161, "left": 13, "right": 18}, {"is_leaf": false, "feature": 5, "threshold": 0.03201, "left": 14, "right": 17}, {"is_leaf": false, "feature": 2, "threshold": 1.15265, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 12, "threshold": -0.00219, "left": 19, "right": 26}, {"is_leaf": false, "feature": 3, "threshold": 1.39651, "left": 20, "right": 23}, {"is_leaf": false, "feature": 1, "threshold": 1.02051, "left": 21, "right": 22}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 0, "threshold": 1.19287, "left": 24, "right": 25}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}], [{"is_leaf": false, "feature": 8, "threshold": 0.61381, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 3, "threshold": 1.21769, "left": 3, "right": 8}, {"is_leaf": false, "feature": 8, "threshold": 0.92402, "left": 4, "right": 7}, {"is_leaf": false, "feature": 6, "threshold": -0.0084, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.91726, "left": 9, "right": 16}, {"is_leaf": false, "feature": 0, "threshold": 1.1201, "left": 10, "right": 13}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.21875, "left": 14, "right": 15}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 5, "threshold": 0.04455, "left": 17, "right": 20}, {"is_leaf": false, "feature": 11, "threshold": 0.28125, "left": 18, "right": 19}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 3, "threshold": 1.22543, "left": 1, "right": 10}, {"is_leaf": false, "feature": 0, "threshold": 0.98487, "left": 2, "right": 7}, {"is_leaf": false, "feature": 5, "threshold": -0.0324, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 6, "threshold": -0.00766, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.01119, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.28125, "left": 11, "right": 14}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 7, "threshold": 0.11393, "left": 1, "right": 4}, {"is_leaf": false, "feature": 2, "threshold": 0.92383, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 14, "threshold": 0.54123, "left": 5, "right": 6}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 3, "threshold": 1.21769, "left": 7, "right": 10}, {"is_leaf": false, "feature": 11, "threshold": 0.6875, "left": 8, "right": 9}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": -0.03363, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 6, "threshold": 0.01369, "left": 3, "right": 10}, {"is_leaf": false, "feature": 6, "threshold": -0.00838, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 12, "threshold": 0.01764, "left": 6, "right": 9}, {"is_leaf": false, "feature": 1, "threshold": 0.9353, "left": 7, "right": 8}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.4844, "left": 11, "right": 14}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": false, "feature": 15, "threshold": -0.02386, "left": 15, "right": 16}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 7, "threshold": 0.51132, "left": 17, "right": 20}, {"is_leaf": false, "feature": 6, "threshold": 0.03003, "left": 18, "right": 19}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 11, "threshold": 0.1875, "left": 21, "right": 24}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 22, "right": 23}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 6, "threshold": -0.02663, "left": 1, "right": 2}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 3, "right": 10}, {"is_leaf": false, "feature": 9, "threshold": 1.22543, "left": 4, "right": 9}, {"is_leaf": false, "feature": 12, "threshold": 0.01588, "left": 5, "right": 8}, {"is_leaf": false, "feature": 7, "threshold": 0.16019, "left": 6, "right": 7}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 3, "threshold": 1.21769, "left": 1, "right": 8}, {"is_leaf": false, "feature": 3, "threshold": 0.8879, "left": 2, "right": 5}, {"is_leaf": false, "feature": 5, "threshold": -0.03259, "left": 3, "right": 4}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 8, "threshold": 0.92402, "left": 6, "right": 7}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 15, "threshold": -0.0238, "left": 9, "right": 10}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 11, "right": 12}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}], [{"is_leaf": false, "feature": 5, "threshold": -0.00689, "left": 1, "right": 6}, {"is_leaf": false, "feature": 5, "threshold": -0.03363, "left": 2, "right": 3}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 0.0, 1.0]}, {"is_leaf": false, "feature": 4, "threshold": -0.00392, "left": 4, "right": 5}, {"is_leaf": true, "probs": [0.0, 1.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 13, "threshold": 0.5, "left": 7, "right": 14}, {"is_leaf": false, "feature": 5, "threshold": 0.00936, "left": 8, "right": 11}, {"is_leaf": false, "feature": 7, "threshold": 0.13409, "left": 9, "right": 10}, {"is_leaf": true, "probs": [1.0, 0.0, 0.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": false, "feature": 2, "threshold": 1.0205, "left": 12, "right": 13}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 1.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 1.0, 0.0, 0.0, 0.0]}, {"is_leaf": true, "probs": [0.0, 0.0, 0.0, 0.0, 1.0, 0.0]}]];

/**
 * Trích xuất vector 16 đặc trưng âm học từ chuỗi tần số cơ bản F0
 * @param {Float32Array|number[]} f0Trajectory - Mảng các giá trị F0 (Hz) lấy mẫu đều theo thời gian (>= 8 điểm)
 * @param {number} [durationMs=350] - Độ dài âm tiết (ms)
 * @param {Float32Array} [outVector] - Vùng đệm 16 phần tử tùy chọn (Zero-GC)
 * @returns {Float32Array} Vector 16 chiều
 */
export function extractToneFeatures(f0Trajectory, durationMs = 350, outVector) {
  const feat = outVector || new Float32Array(16);
  const n = f0Trajectory.length;
  if (n < 4) return feat;

  // Lọc bỏ giá trị không hợp lệ (<= 0)
  let sumF0 = 0;
  let countValid = 0;
  for (let i = 0; i < n; i++) {
    if (f0Trajectory[i] > 50 && f0Trajectory[i] < 600) {
      sumF0 += f0Trajectory[i];
      countValid++;
    }
  }

  const baseF0 = countValid > 0 ? (sumF0 / countValid) : 200;

  // Chuẩn hóa tỷ số cao độ theo baseline F0
  let normSum = 0;
  let minVal = Infinity;
  let maxVal = -Infinity;
  let peakIdx = 0;
  let troughIdx = 0;

  const norm = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const val = f0Trajectory[i] > 50 ? (f0Trajectory[i] / baseF0) : 1.0;
    norm[i] = val;
    normSum += val;
    if (val > maxVal) {
      maxVal = val;
      peakIdx = i;
    }
    if (val < minVal) {
      minVal = val;
      troughIdx = i;
    }
  }

  const meanF0 = normSum / n;
  const startF0 = norm[0];
  const half = Math.floor(n / 2);
  const midF0 = norm[half];
  const endF0 = norm[n - 1];

  const slopeFirst = (norm[half] - norm[0]) / Math.max(1, half);
  const slopeSecond = (norm[n - 1] - norm[half]) / Math.max(1, n - half);
  const overallSlope = (norm[n - 1] - norm[0]) / Math.max(1, n);

  let glottalDrop = 0;
  for (let i = 2; i < n - 2; i++) {
    if (norm[i] < norm[i - 1] * 0.82 && norm[i] < norm[i + 1] * 0.85) {
      glottalDrop = 1.0;
      break;
    }
  }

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
}

/**
 * Phân loại thanh điệu tiếng Việt từ vector 16 đặc trưng âm học
 * @param {Float32Array|number[]} features - Vector 16 chiều
 * @returns {{ predictedTone: string, nameVi: string, ipaContour: string, advice: string, confidence: number, probabilities: Object }}
 */
export function predictVietnameseTone(features) {
  const numClasses = VIETNAMESE_TONE_CLASSES.length;
  const votes = new Float32Array(numClasses);
  const numTrees = VIETNAMESE_TONE_TREES.length;

  for (let t = 0; t < numTrees; t++) {
    const nodes = VIETNAMESE_TONE_TREES[t];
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
    probabilities[VIETNAMESE_TONE_CLASSES[c]] = Math.round(p * 1000) / 1000;
    if (p > maxScore) {
      maxScore = p;
      bestIdx = c;
    }
  }

  const predictedTone = VIETNAMESE_TONE_CLASSES[bestIdx];
  const meta = VIETNAMESE_TONE_METADATA[predictedTone] || {
    name_vi: predictedTone,
    ipa_contour: '',
    advice: ''
  };

  return {
    predictedTone,
    nameVi: meta.name_vi,
    ipaContour: meta.ipa_contour,
    advice: meta.advice,
    confidence: Math.round(maxScore * 1000) / 1000,
    probabilities
  };
}
