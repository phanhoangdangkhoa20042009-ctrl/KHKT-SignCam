"""
Script Huấn luyện Mô hình Mạng Nơ-ron SignNet (PyTorch) trên Dữ liệu VSL Thực Tế
Thực hiện huấn luyện với AdamW, Cosine Annealing, Label Smoothing, tách tập validation
độc lập hoàn toàn với held-out test (không test-as-validation leak) và xuất ONNX tự chứa.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

# Đảm bảo mã hóa UTF-8 an toàn trên Windows console
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

import numpy as np
import onnx
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset

from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset
from src.khkt_signcam.ml.models.signnet import SignNet


def set_seed(seed: int = 42) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


class _InMemoryVSLDataset(Dataset):
    """Dataset nội bộ từ mảng numpy để tách train/val độc lập mà không động vào test_npz."""

    def __init__(
        self,
        sequences: np.ndarray,
        labels: np.ndarray,
        augment: bool = False,
        jitter_std: float = 0.008,
        scale_range: Tuple[float, float] = (0.95, 1.05),
    ):
        self.sequences = np.asarray(sequences, dtype=np.float32)
        self.labels = np.asarray(labels, dtype=np.int64)
        self.augment = augment
        self.jitter_std = jitter_std
        self.scale_range = scale_range

    def __len__(self) -> int:
        return len(self.labels)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        seq = self.sequences[idx].copy()
        if self.augment:
            if np.random.rand() > 0.3:
                seq = seq + np.random.normal(0.0, self.jitter_std, size=seq.shape).astype(np.float32)
            if np.random.rand() > 0.4:
                seq = seq * float(np.random.uniform(self.scale_range[0], self.scale_range[1]))
            if np.random.rand() > 0.6 and seq.shape[0] > 2:
                drop_idx = int(np.random.randint(1, seq.shape[0] - 1))
                seq[drop_idx] = (seq[drop_idx - 1] + seq[drop_idx + 1]) / 2.0
        return torch.from_numpy(seq).float(), torch.tensor(int(self.labels[idx]), dtype=torch.long)


def _split_train_val_indices(
    labels: np.ndarray,
    val_ratio: float = 0.15,
    seed: int = 42,
    signer_ids: Optional[Sequence[str]] = None,
    video_ids: Optional[Sequence[str]] = None,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Tách chỉ số train/val tất định chỉ từ `train_npz` (tuyệt đối không chạm `test_npz`).
    Nếu có `signer_ids`/`video_ids`, ưu tiên tách theo nhóm độc lập để không rò rỉ signer/video.
    """
    n = len(labels)
    if n < 2:
        raise ValueError("Cần ít nhất 2 mẫu trong train_npz để tách validation độc lập.")
    rng = np.random.default_rng(seed)

    if signer_ids is not None and len(signer_ids) == n:
        unique_signers = sorted(set(str(s) for s in signer_ids))
        if len(unique_signers) >= 2:
            rng.shuffle(unique_signers)
            n_val_signers = max(1, int(round(len(unique_signers) * val_ratio)))
            if n_val_signers >= len(unique_signers):
                n_val_signers = len(unique_signers) - 1
            val_signer_set = set(unique_signers[:n_val_signers])
            val_idx = np.array([i for i, s in enumerate(signer_ids) if str(s) in val_signer_set], dtype=np.int64)
            tr_idx = np.array([i for i, s in enumerate(signer_ids) if str(s) not in val_signer_set], dtype=np.int64)
            if len(tr_idx) > 0 and len(val_idx) > 0:
                return tr_idx, val_idx

    if video_ids is not None and len(video_ids) == n:
        unique_vids = sorted(set(str(v) for v in video_ids))
        if len(unique_vids) >= 2:
            rng.shuffle(unique_vids)
            n_val_vids = max(1, int(round(len(unique_vids) * val_ratio)))
            if n_val_vids >= len(unique_vids):
                n_val_vids = len(unique_vids) - 1
            val_vid_set = set(unique_vids[:n_val_vids])
            val_idx = np.array([i for i, v in enumerate(video_ids) if str(v) in val_vid_set], dtype=np.int64)
            tr_idx = np.array([i for i, v in enumerate(video_ids) if str(v) not in val_vid_set], dtype=np.int64)
            if len(tr_idx) > 0 and len(val_idx) > 0:
                return tr_idx, val_idx

    # Stratified split theo nhãn khi không có group IDs
    by_label: Dict[int, List[int]] = defaultdict(list)
    for idx, lbl in enumerate(labels.tolist()):
        by_label[int(lbl)].append(idx)

    tr_list: List[int] = []
    va_list: List[int] = []
    for lbl in sorted(by_label.keys()):
        idxs = list(by_label[lbl])
        rng.shuffle(idxs)
        if len(idxs) == 1:
            tr_list.extend(idxs)
            continue
        k_val = max(1, int(round(len(idxs) * val_ratio)))
        if k_val >= len(idxs):
            k_val = len(idxs) - 1
        va_list.extend(idxs[:k_val])
        tr_list.extend(idxs[k_val:])

    if not va_list:
        va_list.append(tr_list.pop())
    return np.array(sorted(tr_list), dtype=np.int64), np.array(sorted(va_list), dtype=np.int64)


def _assert_optional_group_disjointness(split_paths: Dict[str, str]) -> None:
    loaded: Dict[str, Tuple[set[str], set[str]]] = {}
    for name, path in split_paths.items():
        if not path or not os.path.exists(path):
            continue
        with np.load(path) as data:
            vids = set(data["video_ids"].tolist()) if "video_ids" in data else set()
            signers = set(data["signer_ids"].tolist()) if "signer_ids" in data else set()
        loaded[name] = (vids, signers)

    names = list(loaded.keys())
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            v_overlap = loaded[a][0] & loaded[b][0]
            if v_overlap:
                raise RuntimeError(f"Rò rỉ video_id giữa {a} và {b}: {sorted(v_overlap)[:5]}")
            s_overlap = loaded[a][1] & loaded[b][1]
            if s_overlap:
                raise RuntimeError(f"Rò rỉ signer_id giữa {a} và {b}: {sorted(s_overlap)[:5]}")


def _evaluate_loader(
    model: nn.Module,
    loader: DataLoader,
    criterion: nn.Module,
    device: torch.device,
    num_classes: int,
) -> Dict[str, float]:
    model.eval()
    loss_total = 0.0
    total = 0
    all_logits: List[np.ndarray] = []
    all_labels: List[np.ndarray] = []
    with torch.no_grad():
        for seqs, labels in loader:
            seqs, labels = seqs.to(device), labels.to(device)
            logits = model(seqs)
            loss = criterion(logits, labels)
            loss_total += float(loss.item()) * seqs.size(0)
            total += labels.size(0)
            all_logits.append(logits.cpu().numpy())
            all_labels.append(labels.cpu().numpy())

    logits_np = np.concatenate(all_logits, axis=0)
    labels_np = np.concatenate(all_labels, axis=0)
    preds = np.argmax(logits_np, axis=1)
    top1 = float(np.mean(preds == labels_np) * 100.0)
    k5 = min(5, num_classes)
    top5_idx = np.argsort(logits_np, axis=1)[:, ::-1][:, :k5]
    top5 = float(np.mean([int(y) in top5_idx[i] for i, y in enumerate(labels_np)]) * 100.0)

    present = sorted(set(int(v) for v in labels_np.tolist()))
    f1s: List[float] = []
    for c in present:
        tp = int(np.sum((labels_np == c) & (preds == c)))
        fp = int(np.sum((labels_np != c) & (preds == c)))
        fn = int(np.sum((labels_np == c) & (preds != c)))
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1s.append((2.0 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0)
    macro_f1 = float(np.mean(f1s) * 100.0) if f1s else 0.0

    return {
        "loss": round(loss_total / max(1, total), 4),
        "top1_accuracy": round(top1, 2),
        "top5_accuracy": round(top5, 2),
        "macro_f1": round(macro_f1, 2),
    }


def _set_bn_eval(module: nn.Module) -> List[nn.Module]:
    toggled: List[nn.Module] = []
    for sub in module.modules():
        if isinstance(sub, nn.modules.batchnorm._BatchNorm) and sub.training:
            sub.eval()
            toggled.append(sub)
    return toggled


def train_signnet(
    train_npz: str = "data/processed/real_vsl_train.npz",
    test_npz: str = "data/processed/real_vsl_test.npz",
    val_npz: Optional[str] = None,
    val_ratio: float = 0.15,
    num_classes: Optional[int] = None,
    epochs: int = 50,
    batch_size: int = 32,
    lr: float = 1e-3,
    weight_decay: float = 1e-4,
    checkpoint_dir: str = "data/processed/checkpoints",
    export_onnx: str = "data/processed/signnet.onnx",
    log_json: str = "data/processed/signnet_training_log.json",
    seed: int = 42,
) -> Dict[str, Any]:
    set_seed(seed)
    os.makedirs(checkpoint_dir, exist_ok=True)
    Path(export_onnx).parent.mkdir(parents=True, exist_ok=True)
    Path(log_json).parent.mkdir(parents=True, exist_ok=True)

    if val_npz is not None and os.path.abspath(val_npz) == os.path.abspath(test_npz):
        raise ValueError(
            "Không được dùng test_npz làm val_npz (test-as-validation leak)! "
            "Hãy truyền tệp val_npz tách biệt hoặc để val_npz=None để tách validation từ train_npz."
        )

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[SignNet Trainer] Bắt đầu huấn luyện trên thiết bị: {device}")

    # 1. Khởi tạo Dataset & DataLoader — TUYỆT ĐỐI không dùng test_npz cho validation/early stopping
    if val_npz is not None:
        _assert_optional_group_disjointness({"train": train_npz, "val": val_npz, "test": test_npz})
        train_dataset: Dataset = VSLDataset(train_npz, augment=True)
        train_eval_dataset: Dataset = VSLDataset(train_npz, augment=False)
        val_dataset: Dataset = VSLDataset(val_npz, augment=False)
        val_source = f"dedicated:{val_npz}"
        all_labels_for_count = [train_dataset.labels, val_dataset.labels]
    else:
        _assert_optional_group_disjointness({"train": train_npz, "test": test_npz})
        with np.load(train_npz) as tr_data:
            x_tr_all = tr_data["sequences"].astype(np.float32)
            y_tr_all = tr_data["labels"].astype(np.int64)
            tr_signers = tr_data["signer_ids"].tolist() if "signer_ids" in tr_data else None
            tr_vids = tr_data["video_ids"].tolist() if "video_ids" in tr_data else None
        tr_idx, va_idx = _split_train_val_indices(
            y_tr_all, val_ratio=val_ratio, seed=seed, signer_ids=tr_signers, video_ids=tr_vids
        )
        train_dataset = _InMemoryVSLDataset(x_tr_all[tr_idx], y_tr_all[tr_idx], augment=True)
        train_eval_dataset = _InMemoryVSLDataset(x_tr_all[tr_idx], y_tr_all[tr_idx], augment=False)
        val_dataset = _InMemoryVSLDataset(x_tr_all[va_idx], y_tr_all[va_idx], augment=False)
        val_source = f"carved_from_train(val_ratio={val_ratio})"
        all_labels_for_count = [y_tr_all]

    test_dataset = VSLDataset(test_npz, augment=False)
    all_labels_for_count.append(test_dataset.labels)
    resolved_num_classes = (
        int(num_classes)
        if num_classes is not None
        else int(max(int(np.max(arr)) for arr in all_labels_for_count if len(arr) > 0) + 1)
    )

    train_loader = DataLoader(train_dataset, batch_size=batch_size, shuffle=True, drop_last=False)
    train_eval_loader = DataLoader(train_eval_dataset, batch_size=batch_size, shuffle=False)
    val_loader = DataLoader(val_dataset, batch_size=batch_size, shuffle=False)
    test_loader = DataLoader(test_dataset, batch_size=batch_size, shuffle=False)

    print(
        f"[SignNet Trainer] Train: {len(train_dataset)} | Val ({val_source}): {len(val_dataset)} "
        f"| Held-out Test (locked until final eval): {len(test_dataset)} | Classes: {resolved_num_classes}"
    )

    # 2. Khởi tạo Mô hình, Hàm mất mát & Tối ưu hóa
    model = SignNet(num_classes=resolved_num_classes).to(device)
    train_criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    eval_criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=max(1, epochs), eta_min=1e-5)

    history: Dict[str, Any] = {
        "train_loss": [],
        "train_acc": [],
        "val_loss": [],
        "val_acc": [],
        "epochs": epochs,
        "num_classes": resolved_num_classes,
        "val_source": val_source,
        "test_used_for_validation": False,
    }

    best_val_acc = -1.0
    best_val_loss = float("inf")
    best_epoch = 0
    patience_counter = 0
    early_stop_patience = 8
    best_checkpoint_path = os.path.join(checkpoint_dir, "signnet_best.pth")

    # 3. Vòng lặp Huấn luyện (Training Loop — CHỈ dùng val_loader để chọn checkpoint & early stop)
    for epoch in range(1, epochs + 1):
        model.train()
        running_loss = 0.0
        correct_train = 0
        total_train = 0

        for seqs, labels in train_loader:
            seqs, labels = seqs.to(device), labels.to(device)
            toggled = _set_bn_eval(model) if seqs.size(0) == 1 else []
            try:
                optimizer.zero_grad()
                logits = model(seqs)
                loss = train_criterion(logits, labels)
                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
                optimizer.step()
            finally:
                for bn in toggled:
                    bn.train()

            running_loss += float(loss.item()) * seqs.size(0)
            preds = torch.argmax(logits, dim=1)
            correct_train += int((preds == labels).sum().item())
            total_train += labels.size(0)

        scheduler.step()
        train_loss = running_loss / max(1, total_train)
        train_acc = (correct_train / max(1, total_train)) * 100.0

        # Đánh giá trên tập Validation độc lập (KHÔNG phải held-out test!)
        val_metrics = _evaluate_loader(model, val_loader, eval_criterion, device, resolved_num_classes)
        val_loss = val_metrics["loss"]
        val_acc = val_metrics["top1_accuracy"]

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

        if val_loss < best_val_loss - 1e-4 or val_acc > best_val_acc:
            if val_loss < best_val_loss - 1e-4:
                best_val_loss = val_loss
                patience_counter = 0
            else:
                patience_counter += 1
            if val_acc > best_val_acc:
                best_val_acc = val_acc
            best_epoch = epoch
            torch.save(
                {
                    "epoch": epoch,
                    "model_state_dict": model.state_dict(),
                    "optimizer_state_dict": optimizer.state_dict(),
                    "val_acc": val_acc,
                    "val_loss": val_loss,
                    "num_classes": resolved_num_classes,
                },
                best_checkpoint_path,
            )
        else:
            patience_counter += 1
            if patience_counter >= early_stop_patience:
                print(
                    f"[SignNet Trainer] EarlyStopping kích hoạt tại epoch {epoch} "
                    f"(best_epoch={best_epoch}, best_val_loss={best_val_loss:.4f})"
                )
                history["epochs"] = epoch
                break

    # 4. Nạp lại best validation checkpoint và đánh giá ĐÚNG 1 LẦN trên held-out test
    checkpoint = torch.load(best_checkpoint_path, map_location="cpu", weights_only=True)
    model.load_state_dict(checkpoint["model_state_dict"])
    model.eval()

    final_train = _evaluate_loader(model, train_eval_loader, eval_criterion, device, resolved_num_classes)
    final_val = _evaluate_loader(model, val_loader, eval_criterion, device, resolved_num_classes)
    final_test = _evaluate_loader(model, test_loader, eval_criterion, device, resolved_num_classes)

    history["best_epoch"] = best_epoch
    history["best_val_acc"] = round(best_val_acc, 2)
    history["best_val_loss"] = round(best_val_loss, 4)
    history["final_train_metrics"] = final_train
    history["final_val_metrics"] = final_val
    history["final_heldout_test_metrics"] = final_test
    history["gate2_overfitting"] = {
        "train_val_acc_gap": round(final_train["top1_accuracy"] - final_val["top1_accuracy"], 2),
        "train_test_acc_gap": round(final_train["top1_accuracy"] - final_test["top1_accuracy"], 2),
        "val_test_acc_gap": round(abs(final_val["top1_accuracy"] - final_test["top1_accuracy"]), 2),
        "val_train_loss_ratio": round(final_val["loss"] / max(final_train["loss"], 1e-6), 4),
    }

    print(
        f"\n[SignNet Trainer] Hoàn tất! Best Val Acc: {best_val_acc:.2f}% | "
        f"Held-out Test Top-1: {final_test['top1_accuracy']:.2f}% | "
        f"Top-5: {final_test['top5_accuracy']:.2f}% | Macro-F1: {final_test['macro_f1']:.2f}%"
    )

    with open(log_json, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)
    print(f"[SignNet Trainer] Đã lưu log huấn luyện: {log_json}")

    # 5. Xuất ONNX tự chứa hoàn toàn (không tạo .onnx.data tách rời)
    model_cpu = model.to("cpu").eval()
    dummy_input = torch.randn(1, 35, 162, dtype=torch.float32)
    torch.onnx.export(
        model_cpu,
        dummy_input,
        export_onnx,
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )
    loaded = onnx.load(export_onnx, load_external_data=True)
    onnx.save_model(loaded, export_onnx, save_as_external_data=False)
    ext_data = Path(f"{export_onnx}.data")
    if ext_data.exists():
        ext_data.unlink(missing_ok=True)
    onnx.checker.check_model(onnx.load(export_onnx))
    print(f"[SignNet Trainer] Đã xuất mô hình ONNX tự chứa thành công: {export_onnx}")

    return history


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Huấn luyện mô hình SignNet (không test-as-val leak)")
    parser.add_argument("--train-npz", default="data/processed/real_vsl_train.npz")
    parser.add_argument("--val-npz", default=None, help="Tệp validation tách biệt (mặc định tách từ train_npz)")
    parser.add_argument("--test-npz", default="data/processed/real_vsl_test.npz")
    parser.add_argument("--val-ratio", type=float, default=0.15)
    parser.add_argument("--epochs", type=int, default=30, help="Số epochs huấn luyện")
    parser.add_argument("--batch_size", type=int, default=32, help="Kích thước batch")
    parser.add_argument("--lr", type=float, default=1e-3, help="Tốc độ học")
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    train_signnet(
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        val_ratio=args.val_ratio,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        seed=args.seed,
    )
