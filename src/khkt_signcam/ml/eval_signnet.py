"""
Đánh giá độc lập Mô hình Mạng Nơ-ron SignNet trên 966 chuỗi kiểm thử held-out thực tế
Đo lường Top-1 Accuracy, Top-3 Accuracy và Báo cáo Hiệu năng
"""

import os
import sys
import json
import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def _cross_entropy_loss(logits: np.ndarray, labels: np.ndarray) -> float:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    log_sum_exp = np.log(np.sum(np.exp(shifted), axis=1))
    target_logits = shifted[np.arange(len(labels)), labels]
    return float(np.mean(log_sum_exp - target_logits))


def evaluate_signnet(
    onnx_path="data/processed/signnet.onnx",
    test_npz="data/processed/real_vsl_test.npz",
    eval_json="data/processed/signnet_evaluation_report.json",
    metadata_json="data/processed/real_vsl_metadata.json",
):
    print(f"[SignNet Evaluation] Nạp mô hình ONNX: {onnx_path}")
    session = ort.InferenceSession(onnx_path)

    data = np.load(test_npz)
    sequences = data["sequences"].astype(np.float32)  # (N, 35, 162)
    labels = data["labels"].astype(np.int64)          # (N,)

    meta_dict = {}
    if os.path.exists(metadata_json):
        with open(metadata_json, "r", encoding="utf-8") as mf:
            meta_dict = json.load(mf)

    total = len(labels)
    top1_correct = 0
    top3_correct = 0
    all_logits = []
    all_preds = []

    batch_size = 64
    for i in range(0, total, batch_size):
        batch_seqs = sequences[i : i + batch_size]
        batch_labels = labels[i : i + batch_size]

        outputs = session.run(None, {"landmarks": batch_seqs})
        logits = outputs[0]  # (B, num_classes)
        all_logits.append(logits)

        # Top-1
        preds_top1 = np.argmax(logits, axis=1)
        all_preds.append(preds_top1)
        top1_correct += int(np.sum(preds_top1 == batch_labels))

        # Top-3
        sorted_indices = np.argsort(logits, axis=1)[:, ::-1]  # Giảm dần
        for j, true_lbl in enumerate(batch_labels):
            if true_lbl in sorted_indices[j, :3]:
                top3_correct += 1

    logits_cat = np.concatenate(all_logits, axis=0)
    preds_cat = np.concatenate(all_preds, axis=0)
    num_classes = int(logits_cat.shape[1])

    val_loss = _cross_entropy_loss(logits_cat, labels)
    cm = np.zeros((num_classes, num_classes), dtype=np.int32)
    for t, p in zip(labels, preds_cat):
        cm[int(t), int(p)] += 1

    f1s = []
    for c in range(num_classes):
        tp = int(cm[c, c])
        fp = int(np.sum(cm[:, c]) - tp)
        fn = int(np.sum(cm[c, :]) - tp)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1s.append((2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0)
    macro_f1 = float(np.mean(f1s)) * 100.0

    # Top 10 confused off-diagonal pairs
    confused = []
    for t in range(num_classes):
        for p in range(num_classes):
            if t != p and cm[t, p] > 0:
                t_name = meta_dict.get(str(t), {}).get("name", f"class_{t}")
                p_name = meta_dict.get(str(p), {}).get("name", f"class_{p}")
                confused.append({
                    "true_id": t,
                    "true_class": t_name,
                    "pred_id": p,
                    "pred_class": p_name,
                    "count": int(cm[t, p]),
                })
    confused.sort(key=lambda x: x["count"], reverse=True)
    top_confused_pairs = confused[:10]

    top1_acc = (top1_correct / total) * 100.0
    top3_acc = (top3_correct / total) * 100.0

    report = {
        "model": "SignNet (1D-CNN + Bi-LSTM)",
        "framework": "PyTorch -> ONNX Runtime",
        "total_test_samples": total,
        "num_classes": num_classes,
        "val_loss": round(val_loss, 4),
        "top1_accuracy": round(top1_acc, 2),
        "top3_accuracy": round(top3_acc, 2),
        "macro_f1": round(macro_f1, 2),
        "top_confused_pairs": top_confused_pairs,
        "test_dataset": test_npz,
    }

    print("\n" + "=" * 60)
    print("   BÁO CÁO NGHIỆM THU ĐÁNH GIÁ MÔ HÌNH HỌC MÁY SIGNNET")
    print("=" * 60)
    print(f"Tổng số chuỗi cử chỉ kiểm thử độc lập : {total}")
    print(f"Số lớp từ vựng thủ ngữ VSL          : {num_classes}")
    print(f"Validation Loss (Cross-Entropy)       : {val_loss:.4f}")
    print(f"Độ chính xác Top-1 (Top-1 Accuracy)   : {top1_acc:.2f}%")
    print(f"Độ chính xác Top-3 (Top-3 Accuracy)   : {top3_acc:.2f}%")
    print(f"Macro F1-Score                        : {macro_f1:.2f}%")
    print("=" * 60)

    with open(eval_json, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)
    print(f"[SignNet Evaluation] Đã lưu báo cáo tại: {eval_json}")

    return report


if __name__ == "__main__":
    evaluate_signnet()
