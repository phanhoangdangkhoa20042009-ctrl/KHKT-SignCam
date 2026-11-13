"""
Script Huấn luyện Mô hình Mạng Nơ-ron SignNet (PyTorch) trên Dữ liệu VSL Thực Tế
Thực hiện huấn luyện với AdamW, Cosine Annealing, Label Smoothing và xuất file trọng số ONNX
"""

import os
import sys
import json
import argparse

# Đảm bảo mã hóa UTF-8 an toàn trên Windows console
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader

from src.khkt_signcam.ml.models.signnet import SignNet
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset


def set_seed(seed=42):
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


def train_signnet(
    train_npz="data/processed/real_vsl_train.npz",
    test_npz="data/processed/real_vsl_test.npz",
    epochs=50,
    batch_size=32,
    lr=1e-3,
    weight_decay=1e-4,
    checkpoint_dir="data/processed/checkpoints",
    export_onnx="data/processed/signnet.onnx",
    log_json="data/processed/signnet_training_log.json",
):
    set_seed(42)
    os.makedirs(checkpoint_dir, exist_ok=True)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[SignNet Trainer] Bắt đầu huấn luyện trên thiết bị: {device}")

    # 1. Khởi tạo Dataset & DataLoader
    train_dataset = VSLDataset(train_npz, augment=True)
    test_dataset = VSLDataset(test_npz, augment=False)

    train_loader = DataLoader(train_dataset, batch_size=batch_size, shuffle=True, drop_last=False)
    test_loader = DataLoader(test_dataset, batch_size=batch_size, shuffle=False)

    print(f"[SignNet Trainer] Số mẫu Train: {len(train_dataset)} | Số mẫu Test: {len(test_dataset)}")

    # 2. Khởi tạo Mô hình, Hàm mất mát & Tối ưu hóa
    model = SignNet(num_classes=161).to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=1e-5)

    history = {
        "train_loss": [],
        "train_acc": [],
        "val_loss": [],
        "val_acc": [],
        "epochs": epochs,
    }

    best_val_acc = 0.0
    best_checkpoint_path = os.path.join(checkpoint_dir, "signnet_best.pth")

    # 3. Vòng lặp Huấn luyện (Training Loop)
    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        correct_train = 0
        total_train = 0

        for seqs, labels in train_loader:
            seqs, labels = seqs.to(device), labels.to(device)
            optimizer.zero_grad()

            logits = model(seqs)
            loss = criterion(logits, labels)
            loss.backward()

            # Gradient Clipping chống bùng nổ gradient
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()

            running_loss += loss.item() * seqs.size(0)
            preds = torch.argmax(logits, dim=1)
            correct_train += (preds == labels).sum().item()
            total_train += labels.size(0)

        scheduler.step()
        train_loss = running_loss / total_train
        train_acc = (correct_train / total_train) * 100.0

        # Đánh giá trên tập Validation / Held-out Test
        model.eval()
        val_loss_total = 0.0
        correct_val = 0
        total_val = 0

        with torch.no_grad():
            for seqs, labels in test_loader:
                seqs, labels = seqs.to(device), labels.to(device)
                logits = model(seqs)
                loss = criterion(logits, labels)

                val_loss_total += loss.item() * seqs.size(0)
                preds = torch.argmax(logits, dim=1)
                correct_val += (preds == labels).sum().item()
                total_val += labels.size(0)

        val_loss = val_loss_total / total_val
        val_acc = (correct_val / total_val) * 100.0

        history["train_loss"].append(round(train_loss, 4))
        history["train_acc"].append(round(train_acc, 2))
        history["val_loss"].append(round(val_loss, 4))
        history["val_acc"].append(round(val_acc, 2))

        if epoch % 5 == 0 or epoch == 1 or epoch == epochs:
            print(
                f"Epoch [{epoch:03d}/{epochs:03d}] | "
                f"Train Loss: {train_loss:.4f} | Train Acc: {train_acc:5.2f}% | "
                f"Val Loss: {val_loss:.4f} | Val Acc: {val_acc:5.2f}% | "
                f"LR: {scheduler.get_last_lr()[0]:.6f}"
            )

        # Lưu Checkpoint tốt nhất
        if val_acc > best_val_acc:
            best_val_acc = val_acc
            torch.save(
                {
                    "epoch": epoch,
                    "model_state_dict": model.state_dict(),
                    "optimizer_state_dict": optimizer.state_dict(),
                    "val_acc": val_acc,
                    "num_classes": 161,
                },
                best_checkpoint_path,
            )

    print(f"\n[SignNet Trainer] Huấn luyện hoàn tất! Best Val Acc: {best_val_acc:.2f}%")

    # 4. Xuất log lịch sử huấn luyện
    with open(log_json, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=2)
    print(f"[SignNet Trainer] Đã lưu log huấn luyện: {log_json}")

    # 5. Tải lại best weights để xuất sang ONNX
    checkpoint = torch.load(best_checkpoint_path, map_location="cpu")
    model.load_state_dict(checkpoint["model_state_dict"])
    model.eval()

    dummy_input = torch.randn(1, 35, 162)
    try:
        torch.onnx.export(
            model,
            dummy_input,
            export_onnx,
            input_names=["landmarks"],
            output_names=["logits"],
            dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
            opset_version=14,
            dynamo=False,
        )
        print(f"[SignNet Trainer] Đã xuất mô hình ONNX thành công: {export_onnx}")
    except Exception as e:
        print(f"[SignNet Trainer] Cảnh báo lỗi xuất ONNX: {e}")

    return history


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Huấn luyện mô hình SignNet")
    parser.add_argument("--epochs", type=int, default=30, help="Số epochs huấn luyện")
    parser.add_argument("--batch_size", type=int, default=32, help="Kích thước batch")
    parser.add_argument("--lr", type=float, default=1e-3, help="Tốc độ học")
    args = parser.parse_args()

    train_signnet(epochs=args.epochs, batch_size=args.batch_size, lr=args.lr)
