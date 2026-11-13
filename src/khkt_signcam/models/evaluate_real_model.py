"""
Hệ thống đánh giá mô hình thực tế (Rigorous Offline Evaluation Harness)
Kiểm thử đối kháng trên tập dữ liệu kiểm thử độc lập (Held-out Test Set) của người Điếc.
Tuyệt đối KHÔNG giả lập dữ liệu, tính toán ma trận nhầm lẫn (Confusion Matrix),
Top-1 Accuracy, Top-3 Accuracy, Macro F1-Score và biên phân tách khoảng cách DTW.
"""

import sys
import json
import logging
from pathlib import Path
import numpy as np

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR, REPORTS_FIGURES_DIR, SAKOE_CHIBA_WINDOW
from ..features.dtw_clustering import sakoe_chiba_distance

logger = logging.getLogger(__name__)

def evaluate_real_vsl_model():
    """
    Đánh giá mô hình đã huấn luyện trên tập kiểm thử real_vsl_test.npz.
    """
    test_file = PROCESSED_DATA_DIR / "real_vsl_test.npz"
    templates_file = PROCESSED_DATA_DIR / "vsl_real_templates.json"
    meta_file = PROCESSED_DATA_DIR / "real_vsl_metadata.json"

    if not test_file.exists() or not templates_file.exists():
        raise FileNotFoundError("Không tìm thấy tệp kiểm thử hoặc tệp templates. Hãy hoàn tất tải và huấn luyện trước.")

    test_data = np.load(test_file)
    test_seqs = test_data["sequences"]
    test_labels = test_data["labels"]

    with open(templates_file, 'r', encoding='utf-8') as f:
        templates_dict = json.load(f)["templates"]

    with open(meta_file, 'r', encoding='utf-8') as f:
        meta_dict = json.load(f)

    num_classes = len(meta_dict)
    class_names = [meta_dict[str(i)]["name"] for i in range(num_classes)]
    class_labels_vi = [meta_dict[str(i)]["label_vi"] for i in range(num_classes)]

    # Chuẩn bị centroids danh sách dưới dạng numpy float32 để tăng tốc Numba JIT
    centroids = [
        np.asarray(templates_dict[class_names[i]]["centroid"], dtype=np.float32)
        for i in range(num_classes)
    ]

    num_test = len(test_seqs)
    logger.info("Bắt đầu đánh giá kiểm thử độc lập trên %d chuỗi video kiểm thử thực tế...", num_test)

    confusion_matrix = np.zeros((num_classes, num_classes), dtype=np.int32)
    top1_correct = 0
    top3_correct = 0
    prediction_records = []
    intra_distances = []
    inter_distances = []

    for idx in range(num_test):
        seq = test_seqs[idx].astype(np.float32)
        true_label = int(test_labels[idx])

        # Tính khoảng cách DTW tới tất cả các centroid lớp
        distances = []
        for c_idx in range(num_classes):
            d = sakoe_chiba_distance(seq, centroids[c_idx], window=SAKOE_CHIBA_WINDOW)
            distances.append((d, c_idx))

        # Sắp xếp theo khoảng cách tăng dần
        distances.sort(key=lambda x: x[0])
        pred_top1 = distances[0][1]
        top3_preds = [d[1] for d in distances[:3]]

        is_top1 = (pred_top1 == true_label)
        is_top3 = (true_label in top3_preds)

        if is_top1:
            top1_correct += 1
        if is_top3:
            top3_correct += 1

        confusion_matrix[true_label, pred_top1] += 1

        # Lưu khoảng cách nội lớp (true class) và khoảng cách ngoại lớp (các lớp khác)
        for d, c_idx in distances:
            if c_idx == true_label:
                intra_distances.append(d)
            else:
                inter_distances.append(d)

        # Margin phân tách giữa hạng 1 và hạng 2
        margin = distances[1][0] - distances[0][0] if len(distances) > 1 else 0.0

        prediction_records.append({
            "sample_index": idx,
            "true_class": class_names[true_label],
            "true_label_vi": class_labels_vi[true_label],
            "pred_top1": class_names[pred_top1],
            "is_correct": is_top1,
            "min_distance": round(distances[0][0], 4),
            "margin_to_second": round(margin, 4),
            "top3_classes": [class_names[c] for c in top3_preds]
        })

    # Tính toán các chỉ số chi tiết từng lớp
    per_class_metrics = {}
    precisions = []
    recalls = []
    f1s = []

    for c in range(num_classes):
        tp = confusion_matrix[c, c]
        fp = np.sum(confusion_matrix[:, c]) - tp
        fn = np.sum(confusion_matrix[c, :]) - tp
        support = np.sum(confusion_matrix[c, :])

        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0

        precisions.append(precision)
        recalls.append(recall)
        f1s.append(f1)

        per_class_metrics[class_names[c]] = {
            "label_vi": class_labels_vi[c],
            "support": int(support),
            "tp": int(tp),
            "fp": int(fp),
            "fn": int(fn),
            "precision": round(float(precision), 4),
            "recall": round(float(recall), 4),
            "f1": round(float(f1), 4)
        }

    top1_acc = float(top1_correct / num_test) if num_test > 0 else 0.0
    top3_acc = float(top3_correct / num_test) if num_test > 0 else 0.0
    macro_precision = float(np.mean(precisions))
    macro_recall = float(np.mean(recalls))
    macro_f1 = float(np.mean(f1s))

    mean_intra_dist = float(np.mean(intra_distances)) if intra_distances else 0.0
    mean_inter_dist = float(np.mean(inter_distances)) if inter_distances else 0.0
    separation_ratio = float(mean_inter_dist / (mean_intra_dist + 1e-6))

    eval_results = {
        "dataset_name": "VOYA_VSL Held-out Test Split",
        "total_test_samples": num_test,
        "num_classes": num_classes,
        "top1_accuracy": round(top1_acc, 4),
        "top3_accuracy": round(top3_acc, 4),
        "macro_precision": round(macro_precision, 4),
        "macro_recall": round(macro_recall, 4),
        "macro_f1": round(macro_f1, 4),
        "mean_intra_class_distance": round(mean_intra_dist, 4),
        "mean_inter_class_distance": round(mean_inter_dist, 4),
        "separation_ratio": round(separation_ratio, 4),
        "per_class_metrics": per_class_metrics,
        "confusion_matrix": confusion_matrix.tolist(),
        "class_names": class_names,
        "prediction_records": prediction_records
    }

    REPORTS_FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    report_file = REPORTS_FIGURES_DIR / "real_model_evaluation.json"
    with open(report_file, 'w', encoding='utf-8') as f:
        json.dump(eval_results, f, ensure_ascii=False, indent=2)

    # In kết quả định dạng bảng chi tiết ra console
    print("\n" + "=" * 80)
    print("           BÁO CÁO ĐÁNH GIÁ MÔ HÌNH VSL TRÊN DỮ LIỆU THẬT (VOYA_VSL)")
    print("=" * 80)
    print(f"Tổng số mẫu kiểm thử:           {num_test} chuỗi video thực tế của người Điếc")
    print(f"Số lượng lớp từ vựng:           {num_classes}")
    print(f"Top-1 Accuracy:                 {top1_acc * 100:.2f}%")
    print(f"Top-3 Accuracy:                 {top3_acc * 100:.2f}%")
    print(f"Macro Precision:                {macro_precision * 100:.2f}%")
    print(f"Macro Recall:                   {macro_recall * 100:.2f}%")
    print(f"Macro F1-Score:                 {macro_f1 * 100:.2f}%")
    print(f"Khoảng cách DTW nội cụm:        {mean_intra_dist:.4f}")
    print(f"Khoảng cách DTW ngoại cụm:       {mean_inter_dist:.4f}")
    print(f"Tỷ lệ phân tách (Separation):   {separation_ratio:.2f}x")
    print("-" * 80)
    print(f"{'Lớp từ vựng':<22} | {'Tiếng Việt':<26} | {'Mẫu':<5} | {'Prec':<6} | {'Rec':<6} | {'F1':<6}")
    print("-" * 80)
    for c_name, met in per_class_metrics.items():
        print(f"{c_name:<22} | {met['label_vi'][:24]:<26} | {met['support']:<5} | {met['precision']:<6.2f} | {met['recall']:<6.2f} | {met['f1']:<6.2f}")
    print("=" * 80 + "\n")

    return eval_results

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    evaluate_real_vsl_model()
