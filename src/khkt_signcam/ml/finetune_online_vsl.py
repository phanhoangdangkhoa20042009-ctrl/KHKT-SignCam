"""
Fine-tune SignNet từ checkpoint pretrained (VOYA_VSL) sang bộ dữ liệu video thực tế
online_vsl (25 từ VSL công khai, chia tách theo video_id Zero Data Leakage),
xuất ONNX và đánh giá độc lập trên tập held-out test.
"""

from __future__ import annotations

import argparse
import copy
import json
import os
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset
from src.khkt_signcam.ml.eval_signnet import _cross_entropy_loss, evaluate_signnet
from src.khkt_signcam.ml.models.signnet import SignNet
from src.khkt_signcam.models.vsl_onnx_exporter import export_signnet_bundle


def _load_split_group_ids(
    npz_path: str,
    split_name: str,
    require_group_ids: bool,
) -> tuple[Set[str], Set[str]]:
    if not os.path.exists(npz_path):
        raise FileNotFoundError(f"Không tìm thấy tệp split {split_name}: {npz_path}")
    with np.load(npz_path) as data:
        has_vids = "video_ids" in data
        has_signers = "signer_ids" in data
        vids = set(data["video_ids"].tolist()) if has_vids else set()
        signers = set(data["signer_ids"].tolist()) if has_signers else set()
    if require_group_ids:
        if not has_vids or not vids:
            raise RuntimeError(f"Split {split_name} ({npz_path}) thiếu trường bắt buộc 'video_ids'")
        if not has_signers or not signers:
            raise RuntimeError(f"Split {split_name} ({npz_path}) thiếu trường bắt buộc 'signer_ids'")
    return vids, signers


def _assert_zero_leakage(
    train_npz: str,
    val_npz: Optional[str],
    test_npz: str,
    require_group_ids: bool = True,
) -> None:
    splits: Dict[str, tuple[Set[str], Set[str]]] = {
        "train": _load_split_group_ids(train_npz, "train", require_group_ids),
        "test": _load_split_group_ids(test_npz, "test", require_group_ids),
    }
    if val_npz and os.path.exists(val_npz):
        splits["val"] = _load_split_group_ids(val_npz, "val", require_group_ids)

    names = list(splits.keys())
    for i, a in enumerate(names):
        for b in names[i + 1 :]:
            a_vids, a_signers = splits[a]
            b_vids, b_signers = splits[b]
            vid_overlap = a_vids & b_vids
            if vid_overlap:
                raise RuntimeError(f"Phát hiện rò rỉ video_id giữa {a} và {b}: {sorted(vid_overlap)}")
            signer_overlap = a_signers & b_signers
            if signer_overlap:
                raise RuntimeError(f"Phát hiện rò rỉ signer_id giữa {a} và {b}: {sorted(signer_overlap)}")


def _set_batchnorm_eval(module: nn.Module) -> List[nn.Module]:
    toggled: List[nn.Module] = []
    for sub in module.modules():
        if isinstance(sub, nn.modules.batchnorm._BatchNorm) and sub.training:
            sub.eval()
            toggled.append(sub)
    return toggled


def _compute_metrics_from_logits(logits: np.ndarray, labels: np.ndarray) -> Dict[str, Any]:
    total = max(1, len(labels))
    num_classes = int(logits.shape[1])
    preds = np.argmax(logits, axis=1)
    top1_acc = float(np.mean(preds == labels) * 100.0)

    top_k3 = min(3, num_classes)
    top3_indices = np.argsort(logits, axis=1)[:, ::-1][:, :top_k3]
    top3_correct = sum(1 for j, y in enumerate(labels) if int(y) in top3_indices[j])
    top3_acc = float((top3_correct / total) * 100.0)

    top_k5 = min(5, num_classes)
    top5_indices = np.argsort(logits, axis=1)[:, ::-1][:, :top_k5]
    top5_correct = sum(1 for j, y in enumerate(labels) if int(y) in top5_indices[j])
    top5_acc = float((top5_correct / total) * 100.0)

    val_loss = _cross_entropy_loss(logits, labels)
    cm = np.zeros((num_classes, num_classes), dtype=np.int32)
    for t, p in zip(labels, preds):
        cm[int(t), int(p)] += 1

    f1s: List[float] = []
    present_classes = sorted(set(int(v) for v in labels.tolist()))
    present_f1s: List[float] = []
    for c in range(num_classes):
        tp = int(cm[c, c])
        fp = int(np.sum(cm[:, c]) - tp)
        fn = int(np.sum(cm[c, :]) - tp)
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2.0 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        f1s.append(f1)
        if c in present_classes:
            present_f1s.append(f1)
    macro_f1 = float(np.mean(f1s)) * 100.0 if f1s else 0.0
    present_macro_f1 = float(np.mean(present_f1s)) * 100.0 if present_f1s else 0.0

    return {
        "loss": round(val_loss, 4),
        "val_loss": round(val_loss, 4),
        "top1_accuracy": round(top1_acc, 2),
        "top3_accuracy": round(top3_acc, 2),
        "top5_accuracy": round(top5_acc, 2),
        "macro_f1": round(macro_f1, 2),
        "present_classes_macro_f1": round(present_macro_f1, 2),
        "num_present_classes": len(present_classes),
        "num_samples": int(len(labels)),
    }


def _compute_per_signer_metrics(
    logits: np.ndarray,
    labels: np.ndarray,
    signer_ids: np.ndarray,
) -> Dict[str, Dict[str, Any]]:
    per_signer: Dict[str, Dict[str, Any]] = {}
    unique_signers = sorted(set(str(s) for s in signer_ids.tolist()))
    for s in unique_signers:
        mask = np.array([str(v) == s for v in signer_ids.tolist()], dtype=bool)
        if not np.any(mask):
            continue
        m = _compute_metrics_from_logits(logits[mask], labels[mask])
        per_signer[s] = {
            "num_samples": m["num_samples"],
            "num_present_classes": m["num_present_classes"],
            "loss": m["loss"],
            "top1_accuracy": m["top1_accuracy"],
            "top3_accuracy": m["top3_accuracy"],
            "top5_accuracy": m["top5_accuracy"],
            "present_classes_macro_f1": m["present_classes_macro_f1"],
        }
    return per_signer


def _compute_nn_leakage_audit(
    train_npz: str,
    val_npz: str,
    test_npz: str,
    near_dup_threshold: float = 1e-3,
) -> Dict[str, Any]:
    with np.load(train_npz) as tr:
        x_tr = tr["sequences"].astype(np.float32).reshape(len(tr["labels"]), -1)
        y_tr = tr["labels"].astype(np.int64)

    audit: Dict[str, Any] = {"near_dup_threshold": float(near_dup_threshold), "splits": {}}
    for name, path in (("val", val_npz), ("test", test_npz)):
        with np.load(path) as sp:
            x_sp = sp["sequences"].astype(np.float32).reshape(len(sp["labels"]), -1)
            y_sp = sp["labels"].astype(np.int64)
        any_d: List[float] = []
        same_d: List[float] = []
        near_dups = 0
        for vec, lbl in zip(x_sp, y_sp):
            dists = np.linalg.norm(x_tr - vec[None, :], axis=1)
            d_min = float(np.min(dists))
            any_d.append(d_min)
            if d_min < near_dup_threshold:
                near_dups += 1
            same_mask = y_tr == lbl
            if np.any(same_mask):
                same_d.append(float(np.min(dists[same_mask])))
        audit["splits"][name] = {
            "min_any_class_l2": round(float(min(any_d)), 6) if any_d else None,
            "median_any_class_l2": round(float(np.median(any_d)), 6) if any_d else None,
            "min_same_class_l2": round(float(min(same_d)), 6) if same_d else None,
            "median_same_class_l2": round(float(np.median(same_d)), 6) if same_d else None,
            "near_duplicate_count": int(near_dups),
        }
    return audit


def _predict_pytorch_logits_on_npz(model: nn.Module, npz_path: str, device: torch.device) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    with np.load(npz_path) as data:
        seqs = data["sequences"].astype(np.float32)
        labels = data["labels"].astype(np.int64)
        signers = data["signer_ids"] if "signer_ids" in data else np.array(["unknown"] * len(labels))

    was_training = model.training
    model.eval()
    all_logits: List[np.ndarray] = []
    with torch.no_grad():
        for i in range(0, len(labels), 64):
            batch = torch.from_numpy(seqs[i : i + 64]).to(device)
            all_logits.append(model(batch).cpu().numpy())
    if was_training:
        model.train()

    return np.concatenate(all_logits, axis=0), labels, signers


def _evaluate_pytorch_on_npz(model: nn.Module, npz_path: str, device: torch.device) -> Dict[str, Any]:
    logits_cat, labels, _signers = _predict_pytorch_logits_on_npz(model, npz_path, device)
    return _compute_metrics_from_logits(logits_cat, labels)


def compute_gate1_report(
    before_test_metrics: Dict[str, Any],
    after_test_metrics: Dict[str, Any],
    per_signer_test: Dict[str, Dict[str, Any]],
    train_signers: List[str],
    val_signers: List[str],
    test_signers: List[str],
    min_top1: float = 70.0,
    min_top5: float = 85.0,
    min_macro_f1: float = 65.0,
) -> Dict[str, Any]:
    """Gate 1: Signer-Independent Accuracy (Top-1, Top-5, Macro-F1) — trung thực BEFORE vs AFTER."""
    passed = bool(
        after_test_metrics["top1_accuracy"] >= min_top1
        and after_test_metrics["top5_accuracy"] >= min_top5
        and after_test_metrics["present_classes_macro_f1"] >= min_macro_f1
    )
    return {
        "gate": "Gate 1 — Signer-Independent Recognition",
        "before": {
            "loss": before_test_metrics["loss"],
            "top1_accuracy": before_test_metrics["top1_accuracy"],
            "top3_accuracy": before_test_metrics["top3_accuracy"],
            "top5_accuracy": before_test_metrics["top5_accuracy"],
            "macro_f1": before_test_metrics["macro_f1"],
            "present_classes_macro_f1": before_test_metrics["present_classes_macro_f1"],
        },
        "after": {
            "loss": after_test_metrics["loss"],
            "top1_accuracy": after_test_metrics["top1_accuracy"],
            "top3_accuracy": after_test_metrics["top3_accuracy"],
            "top5_accuracy": after_test_metrics["top5_accuracy"],
            "macro_f1": after_test_metrics["macro_f1"],
            "present_classes_macro_f1": after_test_metrics["present_classes_macro_f1"],
        },
        "delta": {
            "top1_accuracy": round(after_test_metrics["top1_accuracy"] - before_test_metrics["top1_accuracy"], 2),
            "top5_accuracy": round(after_test_metrics["top5_accuracy"] - before_test_metrics["top5_accuracy"], 2),
            "present_classes_macro_f1": round(
                after_test_metrics["present_classes_macro_f1"] - before_test_metrics["present_classes_macro_f1"], 2
            ),
            "loss": round(after_test_metrics["loss"] - before_test_metrics["loss"], 4),
        },
        "per_signer_test": per_signer_test,
        "signers": {
            "train": train_signers,
            "val": val_signers,
            "test": test_signers,
        },
        "thresholds": {
            "min_top1_accuracy": min_top1,
            "min_top5_accuracy": min_top5,
            "min_present_classes_macro_f1": min_macro_f1,
        },
        "passed": passed,
    }


def compute_gate2_report(
    train_metrics: Dict[str, Any],
    val_metrics: Dict[str, Any],
    test_metrics: Dict[str, Any],
    max_allowed_acc_gap_pct: float = 15.0,
) -> Dict[str, Any]:
    """Gate 2: Overfitting Gap (Train vs Val/Test Accuracy & Loss)."""
    train_val_acc_gap = round(float(train_metrics["top1_accuracy"] - val_metrics["top1_accuracy"]), 2)
    train_test_acc_gap = round(float(train_metrics["top1_accuracy"] - test_metrics["top1_accuracy"]), 2)
    val_test_acc_gap = round(float(abs(val_metrics["top1_accuracy"] - test_metrics["top1_accuracy"])), 2)
    train_val_loss_gap = round(float(val_metrics["loss"] - train_metrics["loss"]), 4)
    train_test_loss_gap = round(float(test_metrics["loss"] - train_metrics["loss"]), 4)
    val_train_loss_ratio = round(float(val_metrics["loss"] / max(train_metrics["loss"], 1e-6)), 4)
    test_train_loss_ratio = round(float(test_metrics["loss"] / max(train_metrics["loss"], 1e-6)), 4)
    overfitting_detected = bool(
        train_val_acc_gap > max_allowed_acc_gap_pct or train_test_acc_gap > max_allowed_acc_gap_pct
    )
    return {
        "gate": "Gate 2 — Overfitting & Generalization Gap",
        "train": {
            "top1_accuracy": train_metrics["top1_accuracy"],
            "top5_accuracy": train_metrics["top5_accuracy"],
            "loss": train_metrics["loss"],
        },
        "val": {
            "top1_accuracy": val_metrics["top1_accuracy"],
            "top5_accuracy": val_metrics["top5_accuracy"],
            "loss": val_metrics["loss"],
        },
        "test": {
            "top1_accuracy": test_metrics["top1_accuracy"],
            "top5_accuracy": test_metrics["top5_accuracy"],
            "loss": test_metrics["loss"],
        },
        "train_val_acc_gap": train_val_acc_gap,
        "train_test_acc_gap": train_test_acc_gap,
        "val_test_acc_gap": val_test_acc_gap,
        "train_val_loss_gap": train_val_loss_gap,
        "train_test_loss_gap": train_test_loss_gap,
        "val_train_loss_ratio": val_train_loss_ratio,
        "test_train_loss_ratio": test_train_loss_ratio,
        "max_allowed_acc_gap_pct": max_allowed_acc_gap_pct,
        "overfitting_detected": overfitting_detected,
        "passed": not overfitting_detected,
    }


def verify_pytorch_onnx_parity(
    model: nn.Module,
    onnx_path: str,
    test_npz: str,
    tol: float = 1e-4,
) -> Dict[str, Any]:
    """Kiểm chứng tương đương số học giữa PyTorch và ONNX Runtime (batch=1 và toàn bộ test)."""
    model_cpu = copy.deepcopy(model).to("cpu").eval()
    with np.load(test_npz) as data:
        x_test = data["sequences"].astype(np.float32)

    sess = ort.InferenceSession(onnx_path)

    with torch.no_grad():
        pt_one = model_cpu(torch.from_numpy(x_test[:1])).numpy()
    onnx_one = sess.run(None, {"landmarks": x_test[:1]})[0]
    batch1_max_diff = float(np.max(np.abs(pt_one - onnx_one)))

    pt_chunks: List[np.ndarray] = []
    onnx_chunks: List[np.ndarray] = []
    with torch.no_grad():
        for i in range(0, len(x_test), 64):
            xb = x_test[i : i + 64]
            pt_chunks.append(model_cpu(torch.from_numpy(xb)).numpy())
            onnx_chunks.append(sess.run(None, {"landmarks": xb})[0])

    pt_all = np.concatenate(pt_chunks, axis=0)
    onnx_all = np.concatenate(onnx_chunks, axis=0)

    abs_diff = np.abs(pt_all - onnx_all)
    max_abs_diff = float(np.max(abs_diff))
    mean_abs_diff = float(np.mean(abs_diff))
    argmax_match_rate = float(np.mean(np.argmax(pt_all, axis=1) == np.argmax(onnx_all, axis=1)) * 100.0)
    passed = bool(max_abs_diff < tol and batch1_max_diff < tol and argmax_match_rate == 100.0)

    parity = {
        "batch1_max_abs_diff": batch1_max_diff,
        "max_abs_diff": max_abs_diff,
        "mean_abs_diff": mean_abs_diff,
        "argmax_match_rate": round(argmax_match_rate, 2),
        "tolerance": tol,
        "num_samples_checked": int(len(x_test)),
        "passed": passed,
    }
    if not passed:
        raise RuntimeError(
            f"PyTorch vs ONNX parity FAILED: max_abs_diff={max_abs_diff:.6g}, "
            f"batch1_max_abs_diff={batch1_max_diff:.6g}, argmax_match={argmax_match_rate:.2f}%"
        )
    return parity


def _export_self_contained_onnx(model: nn.Module, export_onnx: str) -> None:
    export_path = Path(export_onnx)
    export_path.parent.mkdir(parents=True, exist_ok=True)
    model_cpu = copy.deepcopy(model).to("cpu").eval()
    dummy = torch.randn(1, 35, 162, dtype=torch.float32)
    torch.onnx.export(
        model_cpu,
        dummy,
        str(export_path),
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )
    # Đảm bảo mô hình ONNX tự chứa hoàn toàn trọng số (không phụ thuộc file .onnx.data bên ngoài)
    loaded = onnx.load(str(export_path), load_external_data=True)
    onnx.save_model(loaded, str(export_path), save_as_external_data=False)
    ext_data = Path(f"{export_path}.data")
    if ext_data.exists():
        ext_data.unlink(missing_ok=True)
    onnx.checker.check_model(onnx.load(str(export_path)))


def finetune_online_vsl(
    train_npz: str = "data/processed/online_vsl_train.npz",
    val_npz: str = "data/processed/online_vsl_val.npz",
    test_npz: str = "data/processed/online_vsl_test.npz",
    metadata_json: str = "data/processed/online_vsl_metadata.json",
    pretrained_ckpt: str = "data/processed/checkpoints/signnet_best.pth",
    checkpoint_out: str = "data/processed/checkpoints/signnet_online_vsl_best.pth",
    export_onnx: str = "data/processed/signnet_online_vsl.onnx",
    log_json: str = "data/processed/signnet_online_vsl_log.json",
    eval_json: str = "data/processed/signnet_online_vsl_eval.json",
    epochs: int = 80,
    batch_size: int = 16,
    lr: float = 1e-3,
    weight_decay: float = 1e-4,
    label_smoothing: float = 0.05,
    patience: int = 25,
    backbone_lr_scale: float = 1.0,
    use_class_weights: bool = False,
    class_weight_power: float = 0.5,
    jitter_std: float = 0.01,
    scale_min: float = 0.94,
    scale_max: float = 1.06,
    select_by: str = "val_acc",
    seed: int = 42,
    secondary_eval_json: Optional[str] = None,
    public_fp32_onnx: Optional[str] = None,
    public_int8_onnx: Optional[str] = None,
    public_manifest_json: Optional[str] = None,
    parity_tol: float = 1e-3,
) -> Dict[str, Any]:
    torch.manual_seed(seed)
    np.random.seed(seed)

    if not train_npz or not os.path.exists(train_npz):
        raise FileNotFoundError(f"Thiếu tệp training '{train_npz}'.")
    if not val_npz or not os.path.exists(val_npz):
        raise FileNotFoundError(
            f"Thiếu tệp validation '{val_npz}'. Không được fallback sang test_npz để tránh rò rỉ dữ liệu."
        )
    if not test_npz or not os.path.exists(test_npz):
        raise FileNotFoundError(f"Thiếu tệp test '{test_npz}'.")
    if not metadata_json or not os.path.exists(metadata_json):
        raise FileNotFoundError(f"Thiếu tệp metadata '{metadata_json}'.")

    _assert_zero_leakage(train_npz, val_npz, test_npz, require_group_ids=True)

    with open(metadata_json, "r", encoding="utf-8") as f:
        meta = json.load(f)
    num_classes = len(meta)

    train_ds = VSLDataset(train_npz, augment=True, jitter_std=jitter_std, scale_range=(scale_min, scale_max))
    val_ds = VSLDataset(val_npz, augment=False)

    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, drop_last=False)
    val_loader = DataLoader(val_ds, batch_size=batch_size, shuffle=False)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = SignNet(num_classes=num_classes).to(device)

    # Nạp backbone pretrained (conv_block + lstm) nếu có
    loaded_pretrained = False
    if pretrained_ckpt and os.path.exists(pretrained_ckpt):
        ckpt = torch.load(pretrained_ckpt, map_location="cpu", weights_only=True)
        state = ckpt.get("model_state_dict", ckpt)
        backbone_state = {
            k: v for k, v in state.items()
            if not k.startswith("classifier.")
        }
        missing, unexpected = model.load_state_dict(backbone_state, strict=False)
        loaded_pretrained = True
        print(f"[FineTune] Nạp backbone từ {pretrained_ckpt} (missing={len(missing)}, unexpected={len(unexpected)})")

    # Đánh giá baseline (epoch 0 trước fine-tuning) trên cả train/val/test chỉ để đối chiếu trước/sau
    baseline_train_eval = _evaluate_pytorch_on_npz(model, train_npz, device)
    baseline_val_eval = _evaluate_pytorch_on_npz(model, val_npz, device)
    baseline_eval = _evaluate_pytorch_on_npz(model, test_npz, device)
    baseline_gate2 = compute_gate2_report(baseline_train_eval, baseline_val_eval, baseline_eval)

    class_weight_tensor: Optional[torch.Tensor] = None
    if use_class_weights:
        counts = np.bincount(train_ds.labels, minlength=num_classes).astype(np.float32)
        inv = np.where(counts > 0, (1.0 / np.maximum(counts, 1.0)) ** class_weight_power, 0.0)
        mean_pos = float(np.mean(inv[inv > 0])) if np.any(inv > 0) else 1.0
        weights = np.where(inv > 0, inv / mean_pos, 1.0)
        class_weight_tensor = torch.tensor(weights, dtype=torch.float32, device=device)

    train_criterion = nn.CrossEntropyLoss(weight=class_weight_tensor, label_smoothing=label_smoothing)
    val_criterion = nn.CrossEntropyLoss()

    if backbone_lr_scale < 1.0 and loaded_pretrained:
        backbone_params = [p for n, p in model.named_parameters() if not n.startswith("classifier.")]
        head_params = [p for n, p in model.named_parameters() if n.startswith("classifier.")]
        optimizer = torch.optim.AdamW(
            [
                {"params": backbone_params, "lr": lr * backbone_lr_scale},
                {"params": head_params, "lr": lr},
            ],
            weight_decay=weight_decay,
        )
    else:
        optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)

    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, epochs), eta_min=max(lr * 0.01, 1e-6)
    )

    best_val_acc = -1.0
    best_val_loss = float("inf")
    best_seen_loss = float("inf")
    best_epoch = 0
    epochs_no_improve = 0
    stopped_early = False
    history: Dict[str, Any] = {
        "train_loss": [],
        "train_acc": [],
        "val_loss": [],
        "val_acc": [],
        "lr": [],
        "num_classes": num_classes,
    }
    Path(checkpoint_out).parent.mkdir(parents=True, exist_ok=True)
    Path(log_json).parent.mkdir(parents=True, exist_ok=True)
    Path(eval_json).parent.mkdir(parents=True, exist_ok=True)

    for epoch in range(1, epochs + 1):
        model.train()
        tr_loss, tr_ok, tr_tot = 0.0, 0, 0
        for seqs, labels in train_loader:
            seqs, labels = seqs.to(device), labels.to(device)
            toggled_bn: List[nn.Module] = []
            if seqs.size(0) == 1:
                toggled_bn = _set_batchnorm_eval(model)
            try:
                optimizer.zero_grad()
                logits = model(seqs)
                loss = train_criterion(logits, labels)
                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
                optimizer.step()
            finally:
                for bn in toggled_bn:
                    bn.train()
            tr_loss += loss.item() * seqs.size(0)
            tr_ok += (logits.argmax(dim=1) == labels).sum().item()
            tr_tot += labels.size(0)
        scheduler.step()

        model.eval()
        va_loss, va_ok, va_tot = 0.0, 0, 0
        with torch.no_grad():
            for seqs, labels in val_loader:
                seqs, labels = seqs.to(device), labels.to(device)
                logits = model(seqs)
                loss = val_criterion(logits, labels)
                va_loss += loss.item() * seqs.size(0)
                va_ok += (logits.argmax(dim=1) == labels).sum().item()
                va_tot += labels.size(0)

        tr_l = tr_loss / max(1, tr_tot)
        tr_a = (tr_ok / max(1, tr_tot)) * 100.0
        va_l = va_loss / max(1, va_tot)
        va_a = (va_ok / max(1, va_tot)) * 100.0
        cur_lr = float(optimizer.param_groups[-1]["lr"])

        history["train_loss"].append(round(tr_l, 4))
        history["train_acc"].append(round(tr_a, 2))
        history["val_loss"].append(round(va_l, 4))
        history["val_acc"].append(round(va_a, 2))
        history["lr"].append(round(cur_lr, 6))

        if select_by == "val_loss":
            is_best = (va_l < best_val_loss - 1e-4) or (abs(va_l - best_val_loss) <= 1e-4 and va_a > best_val_acc)
        else:
            is_best = (va_a > best_val_acc) or (va_a == best_val_acc and va_l < best_val_loss)

        improved_for_es = is_best or (va_l < best_seen_loss - 1e-4)
        if va_l < best_seen_loss:
            best_seen_loss = va_l

        if is_best:
            best_val_acc = va_a
            best_val_loss = va_l
            best_epoch = epoch
            torch.save(
                {
                    "epoch": epoch,
                    "model_state_dict": model.state_dict(),
                    "num_classes": num_classes,
                    "val_acc": va_a,
                    "val_loss": va_l,
                },
                checkpoint_out,
            )

        if improved_for_es:
            epochs_no_improve = 0
        else:
            epochs_no_improve += 1

        if epoch % 10 == 0 or epoch == 1 or epoch == epochs:
            print(
                f"Epoch [{epoch:03d}/{epochs:03d}] | "
                f"Train Loss: {tr_l:.4f} Acc: {tr_a:5.2f}% | "
                f"Val Loss: {va_l:.4f} Acc: {va_a:5.2f}% | LR: {cur_lr:.6f}"
            )

        if patience > 0 and epochs_no_improve >= patience:
            stopped_early = True
            print(
                f"[FineTune] EarlyStopping tại epoch {epoch} "
                f"(best_epoch={best_epoch}, best_val_acc={best_val_acc:.2f}%, best_val_loss={best_val_loss:.4f})"
            )
            break

    history["best_epoch"] = best_epoch
    history["best_val_acc"] = round(best_val_acc, 2)
    history["best_val_loss"] = round(best_val_loss, 4)
    history["stopped_early"] = stopped_early

    with open(log_json, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=2)

    best_ckpt = torch.load(checkpoint_out, map_location="cpu", weights_only=True)
    model.load_state_dict(best_ckpt["model_state_dict"])
    model.eval()
    _export_self_contained_onnx(model, export_onnx)
    print(f"[FineTune] Đã xuất ONNX tự chứa (verified): {export_onnx}")

    onnx_parity = verify_pytorch_onnx_parity(model, export_onnx, test_npz, tol=parity_tol)
    print(
        f"[FineTune] PyTorch vs ONNX parity PASS: max_abs_diff={onnx_parity['max_abs_diff']:.2e}, "
        f"batch1={onnx_parity['batch1_max_abs_diff']:.2e}, argmax_match={onnx_parity['argmax_match_rate']:.2f}%"
    )

    report = evaluate_signnet(
        onnx_path=export_onnx,
        test_npz=test_npz,
        eval_json=eval_json,
        metadata_json=metadata_json,
    )

    # Đánh giá Gate 1 (Signer-Independent Top-1, Top-5, Macro-F1) & Gate 2 (Overfitting gap) bằng ONNXRuntime
    sess_eval = ort.InferenceSession(export_onnx, providers=["CPUExecutionProvider"])

    def _run_ort_on_npz(npz_p: str) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        with np.load(npz_p) as d:
            xs = d["sequences"].astype(np.float32)
            ys = d["labels"].astype(np.int64)
            ss = d["signer_ids"] if "signer_ids" in d else np.array(["unknown"] * len(ys))
        chunks = [sess_eval.run(None, {"landmarks": xs[i : i + 64]})[0] for i in range(0, len(ys), 64)]
        return np.concatenate(chunks, axis=0), ys, ss

    tr_logits, y_tr, s_tr = _run_ort_on_npz(train_npz)
    va_logits, y_va, s_va = _run_ort_on_npz(val_npz)
    te_logits, y_te, s_te = _run_ort_on_npz(test_npz)

    after_train_metrics = _compute_metrics_from_logits(tr_logits, y_tr)
    after_val_metrics = _compute_metrics_from_logits(va_logits, y_va)
    after_test_metrics = _compute_metrics_from_logits(te_logits, y_te)
    per_signer_test = _compute_per_signer_metrics(te_logits, y_te, s_te)

    train_signers = sorted(set(str(v) for v in s_tr.tolist()))
    val_signers = sorted(set(str(v) for v in s_va.tolist()))
    test_signers = sorted(set(str(v) for v in s_te.tolist()))

    gate1 = compute_gate1_report(
        before_test_metrics=baseline_eval,
        after_test_metrics=after_test_metrics,
        per_signer_test=per_signer_test,
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate2 = compute_gate2_report(
        train_metrics=after_train_metrics,
        val_metrics=after_val_metrics,
        test_metrics=after_test_metrics,
    )
    gate2["before"] = {
        "train_accuracy": baseline_gate2["train"]["top1_accuracy"],
        "val_accuracy": baseline_gate2["val"]["top1_accuracy"],
        "test_accuracy": baseline_gate2["test"]["top1_accuracy"],
        "train_val_acc_gap": baseline_gate2["train_val_acc_gap"],
        "train_test_acc_gap": baseline_gate2["train_test_acc_gap"],
        "train_loss": baseline_gate2["train"]["loss"],
        "val_loss": baseline_gate2["val"]["loss"],
        "test_loss": baseline_gate2["test"]["loss"],
    }
    nn_audit = _compute_nn_leakage_audit(train_npz, val_npz, test_npz)

    print(
        f"[Gate 1 Signer-Independent] BEFORE Top-1={gate1['before']['top1_accuracy']:.2f}% "
        f"Top-5={gate1['before']['top5_accuracy']:.2f}% F1={gate1['before']['present_classes_macro_f1']:.2f}% | "
        f"AFTER Top-1={gate1['after']['top1_accuracy']:.2f}% "
        f"Top-5={gate1['after']['top5_accuracy']:.2f}% F1={gate1['after']['present_classes_macro_f1']:.2f}% "
        f"(passed={gate1['passed']})"
    )
    print(
        f"[Gate 2 Overfitting Gap] Train={gate2['train']['top1_accuracy']:.2f}% "
        f"Val={gate2['val']['top1_accuracy']:.2f}% Test={gate2['test']['top1_accuracy']:.2f}% | "
        f"Train-Val gap={gate2['train_val_acc_gap']:.2f}% Train-Test gap={gate2['train_test_acc_gap']:.2f}% "
        f"(overfit={gate2['overfitting_detected']})"
    )

    report["top5_accuracy"] = after_test_metrics["top5_accuracy"]
    report["num_present_test_classes"] = after_test_metrics["num_present_classes"]
    report["present_classes_macro_f1"] = after_test_metrics["present_classes_macro_f1"]
    report["baseline"] = baseline_eval
    report["gate1_signer_independent"] = gate1
    report["gate2_overfitting"] = gate2
    report["nn_leakage_audit"] = nn_audit
    report["training_summary"] = {
        "epochs_requested": int(epochs),
        "epochs_completed": len(history["train_loss"]),
        "best_epoch": int(best_epoch),
        "best_val_acc": round(best_val_acc, 2),
        "best_val_loss": round(best_val_loss, 4),
        "stopped_early": stopped_early,
        "pretrained_ckpt": pretrained_ckpt if loaded_pretrained else None,
        "select_by": select_by,
    }
    report["onnx_parity"] = onnx_parity
    report["zero_leakage_verified"] = True

    if public_manifest_json:
        sorted_ids = sorted(meta.keys(), key=lambda k: int(k))
        labels_list = [str(meta[k].get("name", f"class_{k}")) for k in sorted_ids]
        labels_vi_map = {str(meta[k].get("name", f"class_{k}")): str(meta[k].get("label_vi", "")) for k in sorted_ids}
        with np.load(test_npz) as td:
            sample_in = td["sequences"].astype(np.float32)
        bundle = export_signnet_bundle(
            model=model,
            labels=labels_list,
            fp32_path=Path(public_fp32_onnx) if public_fp32_onnx else Path("public/models/signnet_vsl_fp32.onnx"),
            int8_path=Path(public_int8_onnx) if public_int8_onnx else Path("public/models/signnet_vsl_int8.onnx"),
            manifest_path=Path(public_manifest_json),
            labels_vi=labels_vi_map,
            sample_input=sample_in,
            max_abs_tol=parity_tol,
            extra_manifest_fields={
                "version": "2.0.0-leakfree",
                "evaluationProtocol": "strict_signer_and_video_disjoint",
                "gate1After": gate1["after"],
                "gate2Summary": {
                    "train_val_acc_gap": gate2["train_val_acc_gap"],
                    "train_test_acc_gap": gate2["train_test_acc_gap"],
                    "overfitting_detected": gate2["overfitting_detected"],
                },
            },
        )
        report["public_onnx_bundle"] = bundle

    with open(eval_json, "w", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    if secondary_eval_json:
        Path(secondary_eval_json).parent.mkdir(parents=True, exist_ok=True)
        with open(secondary_eval_json, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)

    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Fine-tune SignNet trên online_vsl")
    parser.add_argument("--train-npz", default="data/processed/online_vsl_train.npz")
    parser.add_argument("--val-npz", default="data/processed/online_vsl_val.npz")
    parser.add_argument("--test-npz", default="data/processed/online_vsl_test.npz")
    parser.add_argument("--metadata", default="data/processed/online_vsl_metadata.json")
    parser.add_argument("--pretrained-ckpt", default="data/processed/checkpoints/signnet_best.pth")
    parser.add_argument("--checkpoint-out", default="data/processed/checkpoints/signnet_online_vsl_best.pth")
    parser.add_argument("--export-onnx", default="data/processed/signnet_online_vsl.onnx")
    parser.add_argument("--log-json", default="data/processed/signnet_online_vsl_log.json")
    parser.add_argument("--eval-json", default="data/processed/signnet_online_vsl_eval.json")
    parser.add_argument("--secondary-eval-json", default="data/processed/online_vsl_evaluation_report.json")
    parser.add_argument("--epochs", type=int, default=80)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-3)
    parser.add_argument("--weight-decay", type=float, default=1e-4)
    parser.add_argument("--label-smoothing", type=float, default=0.05)
    parser.add_argument("--patience", type=int, default=25)
    parser.add_argument("--backbone-lr-scale", type=float, default=1.0)
    parser.add_argument("--use-class-weights", action="store_true")
    parser.add_argument("--class-weight-power", type=float, default=0.5)
    parser.add_argument("--jitter-std", type=float, default=0.01)
    parser.add_argument("--scale-min", type=float, default=0.94)
    parser.add_argument("--scale-max", type=float, default=1.06)
    parser.add_argument("--select-by", choices=["val_acc", "val_loss"], default="val_acc")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--public-fp32-onnx", default=None)
    parser.add_argument("--public-int8-onnx", default=None)
    parser.add_argument("--public-manifest-json", default=None)
    parser.add_argument("--parity-tol", type=float, default=1e-3)
    args = parser.parse_args()
    finetune_online_vsl(
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        metadata_json=args.metadata,
        pretrained_ckpt=args.pretrained_ckpt,
        checkpoint_out=args.checkpoint_out,
        export_onnx=args.export_onnx,
        log_json=args.log_json,
        eval_json=args.eval_json,
        epochs=args.epochs,
        batch_size=args.batch_size,
        lr=args.lr,
        weight_decay=args.weight_decay,
        label_smoothing=args.label_smoothing,
        patience=args.patience,
        backbone_lr_scale=args.backbone_lr_scale,
        use_class_weights=args.use_class_weights,
        class_weight_power=args.class_weight_power,
        jitter_std=args.jitter_std,
        scale_min=args.scale_min,
        scale_max=args.scale_max,
        select_by=args.select_by,
        seed=args.seed,
        secondary_eval_json=args.secondary_eval_json,
        public_fp32_onnx=args.public_fp32_onnx,
        public_int8_onnx=args.public_int8_onnx,
        public_manifest_json=args.public_manifest_json,
        parity_tol=args.parity_tol,
    )
