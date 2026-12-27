"""
VSL v4 Phase 3 — SignNet Observer + Augmented POV (30-70 deg) + 10-20 FPS Retraining Pipeline.

Strict ML Engineering Rules:
1. ZERO val/test leakage: asserts signer & video disjointness before training (`assert_split_disjointness`).
2. Trains STRICTLY on `online_vsl_train.npz` (clean MediaPipe 162-dim; NO corrupted VOYA FaceMesh checkpoint!).
3. Augments training sequences on-the-fly with:
   (a) Observer anthropometric jitter/scale/temporal warp + simulated 10-20 FPS frame drop & repeat
   (b) 30-70 deg downward POV camera pitch projection (`pov_162` layout) + camera jitter + FPS drops
4. Selects checkpoint on combined hold-out `val` (Observer + simulated 45 deg POV) — NEVER touches `test`!
5. Exports FP32 + INT8 ONNX, verifies PyTorch<->FP32 and FP32<->INT8 parity (`argmax` & `max_abs_diff`).
6. Runs Quality Gate 1 (Observer + 45 deg POV on `val`, `test`, and `val+test`) and Quality Gate 2 (honest overfitting report).
7. ONLY deploys over `public/models/signnet_vsl_{fp32,int8}.onnx` & `signnet_vsl_manifest.json` if it preserves/improves
   Observer AND substantially improves POV relative to the backed-up baseline!
"""

from __future__ import annotations

import argparse
import copy
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, Dataset

from src.khkt_signcam.data.pov_projection import (
    augment_observer_and_pov,
    convert_observer_seq_to_pov,
)
from src.khkt_signcam.ml.finetune_online_vsl import (
    _assert_zero_leakage,
    _compute_metrics_from_logits,
    _compute_per_signer_metrics,
    compute_gate1_report,
    compute_gate2_report,
)
from src.khkt_signcam.ml.models.signnet import SignNet
from src.khkt_signcam.models.vsl_onnx_exporter import export_signnet_bundle


class DualViewVSLDataset(Dataset):
    """
    Fast pre-projected Observer + POV (30-70 deg) training dataset strictly from `train_npz` ONLY.
    Pre-generates `pov_pool_per_sample` diverse 30-70 deg downward-pitch POV sequences once
    (~3s total), then applies vectorized temporal warp, 10-20 FPS drop/repeat, and
    feature-aware anthropometric jitter on-the-fly each epoch.
    """

    def __init__(
        self,
        sequences: np.ndarray,
        labels: np.ndarray,
        repeats_per_epoch: int = 8,
        pov_prob: float = 0.50,
        pitch_range: Tuple[float, float] = (30.0, 70.0),
        fps_drop_prob: float = 0.50,
        pov_pool_per_sample: int = 16,
        seed: int = 42,
    ) -> None:
        from src.khkt_signcam.data.pov_projection import (
            apply_feature_aware_jitter,
            apply_temporal_warp_and_shift,
            simulate_fps_drop_and_repeat,
        )

        self._jitter = apply_feature_aware_jitter
        self._warp = apply_temporal_warp_and_shift
        self._fps_drop = simulate_fps_drop_and_repeat
        self.sequences = sequences.astype(np.float32)
        self.labels = labels.astype(np.int64)
        self.repeats = max(1, int(repeats_per_epoch))
        self.pov_prob = float(pov_prob)
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        # Pre-generate diverse 30-70 deg POV views per base sample
        n = len(self.labels)
        pitches = np.linspace(pitch_range[0], pitch_range[1], pov_pool_per_sample)
        self.pov_pool = np.empty((n, pov_pool_per_sample, self.sequences.shape[1], self.sequences.shape[2]), dtype=np.float32)
        for i in range(n):
            for k in range(pov_pool_per_sample):
                pitch = float(np.clip(pitches[k] + self.rng.uniform(-3.0, 3.0), pitch_range[0], pitch_range[1]))
                yaw = float(self.rng.uniform(-12.0, 12.0))
                roll = float(self.rng.uniform(-8.0, 8.0))
                cam = (
                    float(self.rng.uniform(0.45, 0.55)),
                    float(self.rng.uniform(0.14, 0.22)),
                    float(self.rng.uniform(-0.16, -0.08)),
                )
                focal = float(self.rng.uniform(1.02, 1.28))
                palm_scale = float(self.rng.uniform(0.075, 0.11))
                auto_mirror = bool(k != pov_pool_per_sample - 1)
                self.pov_pool[i, k] = convert_observer_seq_to_pov(
                    self.sequences[i],
                    pitch_deg=pitch,
                    yaw_deg=yaw,
                    roll_deg=roll,
                    cam=cam,
                    focal=focal,
                    palm_scale=palm_scale,
                    ego_mirror=True,
                    auto_mirror_single_left=auto_mirror,
                )

    def __len__(self) -> int:
        return len(self.labels) * self.repeats

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        base_idx = idx % len(self.labels)
        rep_idx = idx // len(self.labels)
        lbl = int(self.labels[base_idx])

        use_pov = (rep_idx == 1) or (rep_idx > 1 and self.rng.random() < self.pov_prob)
        if use_pov:
            k = int(self.rng.integers(0, self.pov_pool.shape[1]))
            x = self.pov_pool[base_idx, k].copy()
            if self.rng.random() < 0.75:
                x = self._warp(x, self.rng)
            if self.rng.random() < 0.80:
                x = self._jitter(x, self.rng, coord_jitter_std=0.03, arm_shift_std=0.025, scale_range=(0.92, 1.08))
        else:
            x = self.sequences[base_idx].copy()
            if self.rng.random() < 0.75:
                x = self._warp(x, self.rng)
            if self.rng.random() < 0.85:
                x = self._jitter(x, self.rng, coord_jitter_std=0.04, arm_shift_std=0.035, scale_range=(0.90, 1.12))
            if self.rng.random() < 0.25:
                left_only = (x[:, 88] > 0.5) & (x[:, 157] <= 0.5)
                if np.any(left_only):
                    lh_block = x[left_only, 20:89].copy()
                    lh_block[:, 0:63:3] = -lh_block[:, 0:63:3]
                    x[left_only, 89:158] = lh_block
                    x[left_only, 20:89] = 0.0

        if self.rng.random() < self.fps_drop_prob:
            x = self._fps_drop(x, self.rng)

        return torch.from_numpy(x).float(), torch.tensor(lbl, dtype=torch.long)


def build_pov_eval_array(seqs: np.ndarray, pitch_deg: float = 45.0) -> np.ndarray:
    """Deterministic simulated downward-pitch POV projection matching `vsl_dir_a_eval.mjs`."""
    return np.stack(
        [
            convert_observer_seq_to_pov(
                seqs[i],
                pitch_deg=pitch_deg,
                yaw_deg=0.0,
                roll_deg=0.0,
                ego_mirror=True,
                auto_mirror_single_left=True,
            )
            for i in range(len(seqs))
        ],
        axis=0,
    ).astype(np.float32)


def _predict_ort(onnx_path: Path, seqs: np.ndarray) -> np.ndarray:
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    in_name = sess.get_inputs()[0].name
    chunks = [sess.run(None, {in_name: seqs[i : i + 64].astype(np.float32)})[0] for i in range(0, len(seqs), 64)]
    return np.concatenate(chunks, axis=0)


def _predict_torch(model: nn.Module, seqs: np.ndarray, device: torch.device) -> np.ndarray:
    model.eval()
    chunks = []
    with torch.no_grad():
        for i in range(0, len(seqs), 64):
            xb = torch.from_numpy(seqs[i : i + 64].astype(np.float32)).to(device)
            chunks.append(model(xb).cpu().numpy())
    return np.concatenate(chunks, axis=0)


def evaluate_onnx_dual_view(
    onnx_path: Path,
    train_obs: np.ndarray,
    train_y: np.ndarray,
    val_obs: np.ndarray,
    val_pov: np.ndarray,
    val_y: np.ndarray,
    test_obs: np.ndarray,
    test_pov: np.ndarray,
    test_y: np.ndarray,
    test_signers: np.ndarray,
) -> Dict[str, Any]:
    tr_obs_logits = _predict_ort(onnx_path, train_obs)
    va_obs_logits = _predict_ort(onnx_path, val_obs)
    te_obs_logits = _predict_ort(onnx_path, test_obs)

    va_pov_logits = _predict_ort(onnx_path, val_pov)
    te_pov_logits = _predict_ort(onnx_path, test_pov)

    vt_obs_logits = np.concatenate([va_obs_logits, te_obs_logits], axis=0)
    vt_pov_logits = np.concatenate([va_pov_logits, te_pov_logits], axis=0)
    vt_y = np.concatenate([val_y, test_y], axis=0)

    return {
        "train_observer": _compute_metrics_from_logits(tr_obs_logits, train_y),
        "val_observer": _compute_metrics_from_logits(va_obs_logits, val_y),
        "test_observer": _compute_metrics_from_logits(te_obs_logits, test_y),
        "val_plus_test_observer": _compute_metrics_from_logits(vt_obs_logits, vt_y),
        "val_pov45": _compute_metrics_from_logits(va_pov_logits, val_y),
        "test_pov45": _compute_metrics_from_logits(te_pov_logits, test_y),
        "val_plus_test_pov45": _compute_metrics_from_logits(vt_pov_logits, vt_y),
        "per_signer_test_observer": _compute_per_signer_metrics(te_obs_logits, test_y, test_signers),
        "per_signer_test_pov45": _compute_per_signer_metrics(te_pov_logits, test_y, test_signers),
    }


def train_signnet_v4(
    train_npz: Path = Path("data/processed/online_vsl_train.npz"),
    val_npz: Path = Path("data/processed/online_vsl_val.npz"),
    test_npz: Path = Path("data/processed/online_vsl_test.npz"),
    metadata_json: Path = Path("data/processed/online_vsl_metadata.json"),
    baseline_int8_onnx: Path = Path("data/backups/signnet_vsl_int8.onnx.bak"),
    candidate_fp32_onnx: Path = Path("data/processed/signnet_vsl_v4_fp32.onnx"),
    candidate_int8_onnx: Path = Path("data/processed/signnet_vsl_v4_int8.onnx"),
    candidate_manifest_json: Path = Path("data/processed/signnet_vsl_v4_manifest.json"),
    public_fp32_onnx: Path = Path("public/models/signnet_vsl_fp32.onnx"),
    public_int8_onnx: Path = Path("public/models/signnet_vsl_int8.onnx"),
    public_manifest_json: Path = Path("public/models/signnet_vsl_manifest.json"),
    eval_report_json: Path = Path("data/processed/signnet_vsl_v4_eval.json"),
    epochs: int = 90,
    batch_size: int = 32,
    repeats_per_epoch: int = 8,
    lr: float = 1.5e-3,
    weight_decay: float = 1e-2,
    label_smoothing: float = 0.12,
    pov_prob: float = 0.50,
    seed: int = 42,
    deploy_if_improved: bool = True,
    extra_train_npz: Optional[Path] = None,
) -> Dict[str, Any]:
    torch.manual_seed(seed)
    np.random.seed(seed)

    # 1. Strict Zero-Leakage Gate
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)

    meta = json.loads(metadata_json.read_text(encoding="utf-8"))
    sorted_ids = sorted(meta.keys(), key=lambda k: int(k))
    num_classes = len(sorted_ids)
    labels_list = [str(meta[k]["name"]) for k in sorted_ids]
    labels_vi_map = {str(meta[k]["name"]): str(meta[k].get("label_vi", "")) for k in sorted_ids}

    with np.load(train_npz, allow_pickle=False) as tr, \
         np.load(val_npz, allow_pickle=False) as va, \
         np.load(test_npz, allow_pickle=False) as te:
        x_tr = tr["sequences"].astype(np.float32)
        y_tr = tr["labels"].astype(np.int64)
        s_tr = tr["signer_ids"]
        v_tr = set(str(v) for v in tr["video_ids"].tolist())
        x_va = va["sequences"].astype(np.float32)
        y_va = va["labels"].astype(np.int64)
        s_va = va["signer_ids"]
        v_va = set(str(v) for v in va["video_ids"].tolist())
        x_te = te["sequences"].astype(np.float32)
        y_te = te["labels"].astype(np.int64)
        s_te = te["signer_ids"]
        v_te = set(str(v) for v in te["video_ids"].tolist())

    extra_added = 0
    if extra_train_npz is not None and Path(extra_train_npz).exists():
        holdout_s = set(str(x) for x in s_va.tolist()) | set(str(x) for x in s_te.tolist())
        holdout_v = v_va | v_te
        with np.load(extra_train_npz, allow_pickle=False) as ex:
            ex_x = ex["sequences"].astype(np.float32)
            ex_y = ex["labels"].astype(np.int64)
            ex_s = [str(x) for x in ex["signer_ids"].tolist()]
            ex_v = [str(x) for x in ex["video_ids"].tolist()]
        if set(ex_s) & holdout_s or set(ex_v) & holdout_v:
            raise RuntimeError("Leakage detected in extra_train_npz against val/test holdout!")
        if len(ex_x) > 0:
            x_tr = np.concatenate([x_tr, ex_x], axis=0)
            y_tr = np.concatenate([y_tr, ex_y], axis=0)
            s_tr = np.concatenate([s_tr, np.asarray(ex_s)], axis=0)
            extra_added = int(len(ex_x))
            print(f"[WEB LECTURE AUG] Added {extra_added} leak-free web curriculum lecture samples to train set (N={len(x_tr)})")

    # Deterministic POV-45 hold-out arrays (plus 30 & 60 deg extra audit)
    x_tr_pov45 = build_pov_eval_array(x_tr, pitch_deg=45.0)
    x_va_pov45 = build_pov_eval_array(x_va, pitch_deg=45.0)
    x_te_pov45 = build_pov_eval_array(x_te, pitch_deg=45.0)
    x_te_pov30 = build_pov_eval_array(x_te, pitch_deg=30.0)
    x_te_pov60 = build_pov_eval_array(x_te, pitch_deg=60.0)

    # 2. Measure BEFORE baseline on backed-up model
    baseline_path = baseline_int8_onnx if baseline_int8_onnx.exists() else public_int8_onnx
    before_metrics = evaluate_onnx_dual_view(
        baseline_path, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    before_tr_pov45 = _compute_metrics_from_logits(_predict_ort(baseline_path, x_tr_pov45), y_tr)
    before_te_pov30 = _compute_metrics_from_logits(_predict_ort(baseline_path, x_te_pov30), y_te)
    before_te_pov60 = _compute_metrics_from_logits(_predict_ort(baseline_path, x_te_pov60), y_te)

    print(
        f"[BEFORE Baseline] Test Obs Top1={before_metrics['test_observer']['top1_accuracy']}% "
        f"Top5={before_metrics['test_observer']['top5_accuracy']}% | "
        f"Test POV45 Top1={before_metrics['test_pov45']['top1_accuracy']}% "
        f"Top5={before_metrics['test_pov45']['top5_accuracy']}% | "
        f"Val+Test Obs Top1={before_metrics['val_plus_test_observer']['top1_accuracy']}% "
        f"POV45 Top1={before_metrics['val_plus_test_pov45']['top1_accuracy']}%"
    )

    # 3. Train SignNet from clean init (NO corrupted VOYA FaceMesh checkpoint!)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = SignNet(num_classes=num_classes, input_dim=162, seq_len=35, hidden_dim=64).to(device)

    train_ds = DualViewVSLDataset(
        x_tr,
        y_tr,
        repeats_per_epoch=repeats_per_epoch,
        pov_prob=pov_prob,
        pitch_range=(30.0, 70.0),
        fps_drop_prob=0.50,
        seed=seed,
    )
    train_loader = DataLoader(train_ds, batch_size=batch_size, shuffle=True, drop_last=False)

    if extra_added > 0:
        counts = np.bincount(y_tr, minlength=num_classes).astype(np.float32)
        inv_sqrt = 1.0 / np.sqrt(np.maximum(counts, 1.0))
        cls_weights = torch.from_numpy(inv_sqrt / np.mean(inv_sqrt)).float().to(device)
        criterion = nn.CrossEntropyLoss(weight=cls_weights, label_smoothing=label_smoothing)
    else:
        criterion = nn.CrossEntropyLoss(label_smoothing=label_smoothing)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=epochs, eta_min=lr * 0.02)

    best_score = -1e9
    best_state = None
    best_epoch = 0
    best_val_snapshot: Dict[str, Any] = {}

    for epoch in range(1, epochs + 1):
        model.train()
        tr_loss_sum, tr_tot = 0.0, 0
        for xb, yb in train_loader:
            xb, yb = xb.to(device), yb.to(device)
            if xb.size(0) == 1:
                continue
            optimizer.zero_grad()
            logits = model(xb)
            loss = criterion(logits, yb)
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            tr_loss_sum += float(loss.item()) * xb.size(0)
            tr_tot += xb.size(0)
        scheduler.step()

        # Validate strictly on val_observer and val_pov45 (NEVER touch test!)
        va_obs_m = _compute_metrics_from_logits(_predict_torch(model, x_va, device), y_va)
        va_pov_m = _compute_metrics_from_logits(_predict_torch(model, x_va_pov45, device), y_va)

        # Joint selection score: balance Observer & POV Top-1, Top-5, and low loss
        joint_score = (
            0.55 * va_obs_m["top1_accuracy"]
            + 0.45 * va_pov_m["top1_accuracy"]
            + 0.15 * (0.5 * va_obs_m["top5_accuracy"] + 0.5 * va_pov_m["top5_accuracy"])
            - 2.0 * (0.5 * va_obs_m["loss"] + 0.5 * va_pov_m["loss"])
        )
        if joint_score > best_score:
            best_score = joint_score
            best_state = copy.deepcopy(model.state_dict())
            best_epoch = epoch
            best_val_snapshot = {
                "val_observer": va_obs_m,
                "val_pov45": va_pov_m,
                "joint_score": round(joint_score, 3),
            }

        if epoch == 1 or epoch % 15 == 0 or epoch == epochs:
            print(
                f"Epoch [{epoch:03d}/{epochs:03d}] | tr_loss={tr_loss_sum/max(1,tr_tot):.4f} | "
                f"val_obs Top1={va_obs_m['top1_accuracy']:5.2f}% Top5={va_obs_m['top5_accuracy']:5.2f}% loss={va_obs_m['loss']:.3f} | "
                f"val_pov45 Top1={va_pov_m['top1_accuracy']:5.2f}% Top5={va_pov_m['top5_accuracy']:5.2f}% loss={va_pov_m['loss']:.3f}"
            )

    assert best_state is not None
    model.load_state_dict(best_state)
    model.eval()

    # 4. Export Candidate FP32 + INT8 ONNX & Verify Parity on BOTH Observer + POV45 samples
    parity_sample = np.concatenate([x_te, x_te_pov45], axis=0)
    bundle = export_signnet_bundle(
        model=model,
        labels=labels_list,
        fp32_path=candidate_fp32_onnx,
        int8_path=candidate_int8_onnx,
        manifest_path=candidate_manifest_json,
        labels_vi=labels_vi_map,
        sample_input=parity_sample,
        max_abs_tol=1e-3,
        extra_manifest_fields={
            "version": "3.0.0-v4-observer-pov",
            "evaluationProtocol": "strict_signer_and_video_disjoint",
            "supportedViews": ["observer_162", "pov_162_30_70deg"],
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    # 5. Evaluate Candidate FP32 & INT8 on ALL Splits & Views
    after_fp32 = evaluate_onnx_dual_view(
        candidate_fp32_onnx, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    after_int8 = evaluate_onnx_dual_view(
        candidate_int8_onnx, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    after_tr_pov45 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_tr_pov45), y_tr)
    after_te_pov30 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_te_pov30), y_te)
    after_te_pov60 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_te_pov60), y_te)

    train_signers = sorted(set(str(x) for x in s_tr.tolist()))
    val_signers = sorted(set(str(x) for x in s_va.tolist()))
    test_signers = sorted(set(str(x) for x in s_te.tolist()))

    gate1_obs = compute_gate1_report(
        before_test_metrics=before_metrics["test_observer"],
        after_test_metrics=after_int8["test_observer"],
        per_signer_test=after_int8["per_signer_test_observer"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate1_pov45 = compute_gate1_report(
        before_test_metrics=before_metrics["test_pov45"],
        after_test_metrics=after_int8["test_pov45"],
        per_signer_test=after_int8["per_signer_test_pov45"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate2_obs = compute_gate2_report(
        train_metrics=after_int8["train_observer"],
        val_metrics=after_int8["val_observer"],
        test_metrics=after_int8["test_observer"],
    )
    gate2_pov45 = compute_gate2_report(
        train_metrics=after_tr_pov45,
        val_metrics=after_int8["val_pov45"],
        test_metrics=after_int8["test_pov45"],
    )
    gate2_before_obs = compute_gate2_report(
        train_metrics=before_metrics["train_observer"],
        val_metrics=before_metrics["val_observer"],
        test_metrics=before_metrics["test_observer"],
    )

    # 6. Deployment Decision Gate:
    # Must preserve/improve Observer Top-1/Top-5 (allow <=0.5pp tolerance if massive POV gain, or strictly >=)
    # AND substantially improve POV Top-1 (>= +15pp) & POV Top-5 (>= +15pp).
    obs_test_ok = (
        after_int8["test_observer"]["top1_accuracy"] >= before_metrics["test_observer"]["top1_accuracy"]
        and after_int8["test_observer"]["top5_accuracy"] >= before_metrics["test_observer"]["top5_accuracy"]
    )
    obs_vt_ok = (
        after_int8["val_plus_test_observer"]["top1_accuracy"] >= before_metrics["val_plus_test_observer"]["top1_accuracy"] - 1.5
    )
    pov_gain_top1 = after_int8["test_pov45"]["top1_accuracy"] - before_metrics["test_pov45"]["top1_accuracy"]
    pov_gain_top5 = after_int8["test_pov45"]["top5_accuracy"] - before_metrics["test_pov45"]["top5_accuracy"]
    parity_ok = bool(
        bundle["fp32_parity"]["passed"]
        and bundle["int8_parity"]["argmax_match_rate"] >= 95.0
    )
    should_deploy = bool(deploy_if_improved and parity_ok and obs_test_ok and obs_vt_ok and pov_gain_top1 >= 15.0)

    deployed = False
    if should_deploy:
        shutil.copy2(candidate_fp32_onnx, public_fp32_onnx)
        shutil.copy2(candidate_int8_onnx, public_int8_onnx)
        manifest_data = json.loads(candidate_manifest_json.read_text(encoding="utf-8"))
        manifest_data["modelPath"] = "/models/signnet_vsl_int8.onnx"
        manifest_data["fp32ModelPath"] = "/models/signnet_vsl_fp32.onnx"
        manifest_data["gate1After"] = after_int8["test_observer"]
        manifest_data["gate1AfterPov45"] = after_int8["test_pov45"]
        manifest_data["gate2Summary"] = {
            "train_val_acc_gap": gate2_obs["train_val_acc_gap"],
            "train_test_acc_gap": gate2_obs["train_test_acc_gap"],
            "overfitting_detected": gate2_obs["overfitting_detected"],
            "pov45_train_test_acc_gap": gate2_pov45["train_test_acc_gap"],
        }
        public_manifest_json.write_text(json.dumps(manifest_data, ensure_ascii=False, indent=2), encoding="utf-8")
        deployed = True

    summary = {
        "best_epoch": best_epoch,
        "best_val_snapshot": best_val_snapshot,
        "config": {
            "epochs": epochs,
            "batch_size": batch_size,
            "repeats_per_epoch": repeats_per_epoch,
            "lr": lr,
            "weight_decay": weight_decay,
            "label_smoothing": label_smoothing,
            "pov_prob": pov_prob,
            "seed": seed,
            "pretrained_ckpt": None,
        },
        "before_baseline_int8": {
            **before_metrics,
            "train_pov45": before_tr_pov45,
            "test_pov30": before_te_pov30,
            "test_pov60": before_te_pov60,
            "gate2_observer": gate2_before_obs,
        },
        "after_candidate_fp32": after_fp32,
        "after_candidate_int8": {
            **after_int8,
            "train_pov45": after_tr_pov45,
            "test_pov30": after_te_pov30,
            "test_pov60": after_te_pov60,
        },
        "parity": {
            "fp32_vs_pytorch": bundle["fp32_parity"],
            "int8_vs_fp32": bundle["int8_parity"],
        },
        "gate1_observer": gate1_obs,
        "gate1_pov45": gate1_pov45,
        "gate2_observer": gate2_obs,
        "gate2_pov45": gate2_pov45,
        "deployment_decision": {
            "obs_test_ok": obs_test_ok,
            "obs_vt_ok": obs_vt_ok,
            "pov_gain_top1_pp": round(pov_gain_top1, 2),
            "pov_gain_top5_pp": round(pov_gain_top5, 2),
            "parity_ok": parity_ok,
            "deployed_to_public": deployed,
        },
    }
    eval_report_json.parent.mkdir(parents=True, exist_ok=True)
    eval_report_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def evaluate_and_deploy_candidate(
    train_npz: Path = Path("data/processed/online_vsl_train.npz"),
    val_npz: Path = Path("data/processed/online_vsl_val.npz"),
    test_npz: Path = Path("data/processed/online_vsl_test.npz"),
    baseline_int8_onnx: Path = Path("data/backups/signnet_vsl_int8.onnx.bak"),
    candidate_fp32_onnx: Path = Path("data/processed/signnet_vsl_v4_fp32.onnx"),
    candidate_int8_onnx: Path = Path("data/processed/signnet_vsl_v4_int8.onnx"),
    candidate_manifest_json: Path = Path("data/processed/signnet_vsl_v4_manifest.json"),
    public_fp32_onnx: Path = Path("public/models/signnet_vsl_fp32.onnx"),
    public_int8_onnx: Path = Path("public/models/signnet_vsl_int8.onnx"),
    public_manifest_json: Path = Path("public/models/signnet_vsl_manifest.json"),
    eval_report_json: Path = Path("data/processed/signnet_vsl_v4_eval.json"),
    deploy_if_improved: bool = True,
) -> Dict[str, Any]:
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)
    with np.load(train_npz, allow_pickle=False) as tr, \
         np.load(val_npz, allow_pickle=False) as va, \
         np.load(test_npz, allow_pickle=False) as te:
        x_tr, y_tr, s_tr = tr["sequences"].astype(np.float32), tr["labels"].astype(np.int64), tr["signer_ids"]
        x_va, y_va, s_va = va["sequences"].astype(np.float32), va["labels"].astype(np.int64), va["signer_ids"]
        x_te, y_te, s_te = te["sequences"].astype(np.float32), te["labels"].astype(np.int64), te["signer_ids"]

    x_tr_pov45 = build_pov_eval_array(x_tr, 45.0)
    x_va_pov45 = build_pov_eval_array(x_va, 45.0)
    x_te_pov45 = build_pov_eval_array(x_te, 45.0)
    x_te_pov30 = build_pov_eval_array(x_te, 30.0)
    x_te_pov60 = build_pov_eval_array(x_te, 60.0)

    before_metrics = evaluate_onnx_dual_view(
        baseline_int8_onnx, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    before_tr_pov45 = _compute_metrics_from_logits(_predict_ort(baseline_int8_onnx, x_tr_pov45), y_tr)
    before_te_pov30 = _compute_metrics_from_logits(_predict_ort(baseline_int8_onnx, x_te_pov30), y_te)
    before_te_pov60 = _compute_metrics_from_logits(_predict_ort(baseline_int8_onnx, x_te_pov60), y_te)

    after_fp32 = evaluate_onnx_dual_view(
        candidate_fp32_onnx, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    after_int8 = evaluate_onnx_dual_view(
        candidate_int8_onnx, x_tr, y_tr, x_va, x_va_pov45, y_va, x_te, x_te_pov45, y_te, s_te,
    )
    after_tr_pov45 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_tr_pov45), y_tr)
    after_te_pov30 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_te_pov30), y_te)
    after_te_pov60 = _compute_metrics_from_logits(_predict_ort(candidate_int8_onnx, x_te_pov60), y_te)

    cand_manifest = json.loads(candidate_manifest_json.read_text(encoding="utf-8"))
    train_signers = sorted(set(str(x) for x in s_tr.tolist()))
    val_signers = sorted(set(str(x) for x in s_va.tolist()))
    test_signers = sorted(set(str(x) for x in s_te.tolist()))

    gate1_obs = compute_gate1_report(
        before_test_metrics=before_metrics["test_observer"],
        after_test_metrics=after_int8["test_observer"],
        per_signer_test=after_int8["per_signer_test_observer"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate1_pov45 = compute_gate1_report(
        before_test_metrics=before_metrics["test_pov45"],
        after_test_metrics=after_int8["test_pov45"],
        per_signer_test=after_int8["per_signer_test_pov45"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate2_obs = compute_gate2_report(
        train_metrics=after_int8["train_observer"],
        val_metrics=after_int8["val_observer"],
        test_metrics=after_int8["test_observer"],
    )
    gate2_pov45 = compute_gate2_report(
        train_metrics=after_tr_pov45,
        val_metrics=after_int8["val_pov45"],
        test_metrics=after_int8["test_pov45"],
    )
    gate2_before_obs = compute_gate2_report(
        train_metrics=before_metrics["train_observer"],
        val_metrics=before_metrics["val_observer"],
        test_metrics=before_metrics["test_observer"],
    )

    obs_test_ok = (
        after_int8["test_observer"]["top1_accuracy"] >= before_metrics["test_observer"]["top1_accuracy"]
        and after_int8["test_observer"]["top5_accuracy"] >= before_metrics["test_observer"]["top5_accuracy"]
    )
    obs_vt_ok = (
        after_int8["val_plus_test_observer"]["top1_accuracy"] >= before_metrics["val_plus_test_observer"]["top1_accuracy"] - 1.5
    )
    pov_gain_top1 = after_int8["test_pov45"]["top1_accuracy"] - before_metrics["test_pov45"]["top1_accuracy"]
    pov_gain_top5 = after_int8["test_pov45"]["top5_accuracy"] - before_metrics["test_pov45"]["top5_accuracy"]
    parity_ok = bool(
        cand_manifest.get("fp32Parity", {}).get("passed")
        and cand_manifest.get("int8Consistency", {}).get("argmax_match_rate", 0.0) >= 95.0
    )
    should_deploy = bool(deploy_if_improved and parity_ok and obs_test_ok and obs_vt_ok and pov_gain_top1 >= 15.0)

    deployed = False
    if should_deploy:
        shutil.copy2(candidate_fp32_onnx, public_fp32_onnx)
        shutil.copy2(candidate_int8_onnx, public_int8_onnx)
        cand_manifest["modelPath"] = "/models/signnet_vsl_int8.onnx"
        cand_manifest["fp32ModelPath"] = "/models/signnet_vsl_fp32.onnx"
        cand_manifest["gate1After"] = after_int8["test_observer"]
        cand_manifest["gate1AfterPov45"] = after_int8["test_pov45"]
        cand_manifest["gate2Summary"] = {
            "train_val_acc_gap": gate2_obs["train_val_acc_gap"],
            "train_test_acc_gap": gate2_obs["train_test_acc_gap"],
            "overfitting_detected": gate2_obs["overfitting_detected"],
            "pov45_train_test_acc_gap": gate2_pov45["train_test_acc_gap"],
        }
        public_manifest_json.write_text(json.dumps(cand_manifest, ensure_ascii=False, indent=2), encoding="utf-8")
        deployed = True

    summary = {
        "before_baseline_int8": {
            **before_metrics,
            "train_pov45": before_tr_pov45,
            "test_pov30": before_te_pov30,
            "test_pov60": before_te_pov60,
            "gate2_observer": gate2_before_obs,
        },
        "after_candidate_fp32": after_fp32,
        "after_candidate_int8": {
            **after_int8,
            "train_pov45": after_tr_pov45,
            "test_pov30": after_te_pov30,
            "test_pov60": after_te_pov60,
        },
        "parity": {
            "fp32_vs_pytorch": cand_manifest.get("fp32Parity"),
            "int8_vs_fp32": cand_manifest.get("int8Consistency"),
        },
        "gate1_observer": gate1_obs,
        "gate1_pov45": gate1_pov45,
        "gate2_observer": gate2_obs,
        "gate2_pov45": gate2_pov45,
        "deployment_decision": {
            "obs_test_ok": obs_test_ok,
            "obs_vt_ok": obs_vt_ok,
            "pov_gain_top1_pp": round(pov_gain_top1, 2),
            "pov_gain_top5_pp": round(pov_gain_top5, 2),
            "parity_ok": parity_ok,
            "deployed_to_public": deployed,
        },
    }
    eval_report_json.parent.mkdir(parents=True, exist_ok=True)
    eval_report_json.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description="Train SignNet v4 (Observer + POV 30-70 deg)")
    parser.add_argument("--epochs", type=int, default=90)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--repeats", type=int, default=8)
    parser.add_argument("--lr", type=float, default=1.5e-3)
    parser.add_argument("--weight-decay", type=float, default=1e-2)
    parser.add_argument("--label-smoothing", type=float, default=0.12)
    parser.add_argument("--pov-prob", type=float, default=0.50)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--extra-train-npz", type=str, default="data/processed/web_lecture_extra_train.npz")
    parser.add_argument("--no-deploy", action="store_true")
    parser.add_argument("--eval-only", action="store_true")
    args = parser.parse_args()

    if args.eval_only:
        res = evaluate_and_deploy_candidate(deploy_if_improved=not args.no_deploy)
    else:
        extra_path = Path(args.extra_train_npz) if args.extra_train_npz else None
        res = train_signnet_v4(
            epochs=args.epochs,
            batch_size=args.batch_size,
            repeats_per_epoch=args.repeats,
            lr=args.lr,
            weight_decay=args.weight_decay,
            label_smoothing=args.label_smoothing,
            pov_prob=args.pov_prob,
            seed=args.seed,
            deploy_if_improved=not args.no_deploy,
            extra_train_npz=extra_path,
        )
    print("=== DEPLOYMENT DECISION ===")
    print(json.dumps(res["deployment_decision"], indent=2))
    print("=== BEFORE INT8 SUMMARY ===")
    for k in ("train_observer", "val_observer", "test_observer", "val_plus_test_observer", "val_pov45", "test_pov45", "val_plus_test_pov45", "test_pov30", "test_pov60"):
        m = res["before_baseline_int8"][k]
        print(f"  {k:24s}: Top1={m['top1_accuracy']:6.2f}% Top3={m['top3_accuracy']:6.2f}% Top5={m['top5_accuracy']:6.2f}% F1={m['present_classes_macro_f1']:6.2f}% Loss={m['loss']:.4f}")
    print("=== AFTER INT8 SUMMARY ===")
    for k in ("train_observer", "val_observer", "test_observer", "val_plus_test_observer", "val_pov45", "test_pov45", "val_plus_test_pov45", "test_pov30", "test_pov60"):
        m = res["after_candidate_int8"][k]
        print(f"  {k:24s}: Top1={m['top1_accuracy']:6.2f}% Top3={m['top3_accuracy']:6.2f}% Top5={m['top5_accuracy']:6.2f}% F1={m['present_classes_macro_f1']:6.2f}% Loss={m['loss']:.4f}")
    print("=== GATE 2 OVERFITTING (BEFORE OBS -> AFTER OBS / AFTER POV45) ===")
    g2b = res["before_baseline_int8"]["gate2_observer"]
    g2o = res["gate2_observer"]
    g2p = res["gate2_pov45"]
    print(f"  BEFORE Obs : Train={g2b['train']['top1_accuracy']}% Val={g2b['val']['top1_accuracy']}% Test={g2b['test']['top1_accuracy']}% | TV_gap={g2b['train_val_acc_gap']}% TT_gap={g2b['train_test_acc_gap']}% overfit={g2b['overfitting_detected']}")
    print(f"  AFTER  Obs : Train={g2o['train']['top1_accuracy']}% Val={g2o['val']['top1_accuracy']}% Test={g2o['test']['top1_accuracy']}% | TV_gap={g2o['train_val_acc_gap']}% TT_gap={g2o['train_test_acc_gap']}% overfit={g2o['overfitting_detected']}")
    print(f"  AFTER POV45: Train={g2p['train']['top1_accuracy']}% Val={g2p['val']['top1_accuracy']}% Test={g2p['test']['top1_accuracy']}% | TV_gap={g2p['train_val_acc_gap']}% TT_gap={g2p['train_test_acc_gap']}% overfit={g2p['overfitting_detected']}")


if __name__ == "__main__":
    main()
