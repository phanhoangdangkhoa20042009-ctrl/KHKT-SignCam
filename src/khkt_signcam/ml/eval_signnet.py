"""
Đánh giá độc lập Mô hình Mạng Nơ-ron SignNet trên 966 chuỗi kiểm thử held-out thực tế
Đo lường Top-1 Accuracy, Top-3 Accuracy và Báo cáo Hiệu năng
"""

import sys
import json
import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def evaluate_signnet(
    onnx_path="data/processed/signnet.onnx",
    test_npz="data/processed/real_vsl_test.npz",
    eval_json="data/processed/signnet_evaluation_report.json",
):
    print(f"[SignNet Evaluation] Nạp mô hình ONNX: {onnx_path}")
    session = ort.InferenceSession(onnx_path)

    data = np.load(test_npz)
    sequences = data["sequences"].astype(np.float32)  # (N, 35, 162)
    labels = data["labels"].astype(np.int64)          # (N,)

    total = len(labels)
    top1_correct = 0
    top3_correct = 0

    batch_size = 64
    for i in range(0, total, batch_size):
        batch_seqs = sequences[i : i + batch_size]
        batch_labels = labels[i : i + batch_size]

        outputs = session.run(None, {"landmarks": batch_seqs})
        logits = outputs[0]  # (B, 161)

        # Top-1
        preds_top1 = np.argmax(logits, axis=1)
        top1_correct += int(np.sum(preds_top1 == batch_labels))

        # Top-3
        sorted_indices = np.argsort(logits, axis=1)[:, ::-1]  # Giảm dần
        for j, true_lbl in enumerate(batch_labels):
            if true_lbl in sorted_indices[j, :3]:
                top3_correct += 1

    top1_acc = (top1_correct / total) * 100.0
    top3_acc = (top3_correct / total) * 100.0

    report = {
        "model": "SignNet (1D-CNN + Bi-LSTM)",
        "framework": "PyTorch -> ONNX Runtime",
        "total_test_samples": total,
        "num_classes": 161,
        "top1_accuracy": round(top1_acc, 2),
        "top3_accuracy": round(top3_acc, 2),
        "test_dataset": test_npz,
    }

    print("\n" + "=" * 60)
    print("   BÁO CÁO NGHIỆM THU ĐÁNH GIÁ MÔ HÌNH HỌC MÁY SIGNNET")
    print("=" * 60)
    print(f"Tổng số chuỗi cử chỉ kiểm thử độc lập : {total}")
    print(f"Số lớp từ vựng thủ ngữ VSL          : 161")
    print(f"Độ chính xác Top-1 (Top-1 Accuracy)   : {top1_acc:.2f}%")
    print(f"Độ chính xác Top-3 (Top-3 Accuracy)   : {top3_acc:.2f}%")
    print("=" * 60)

    with open(eval_json, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(f"[SignNet Evaluation] Đã lưu báo cáo tại: {eval_json}")

    return report


if __name__ == "__main__":
    evaluate_signnet()
