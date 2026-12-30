"""
Reproducible Training & Experiment Runner for SignNetGeo (Stage s05_train).

Strict ML Engineering guarantees:
1. Enforces signer & video disjointness across train / val / test before any training.
2. Multi-task supervision: fused logits + dynamic branch + static pose-only head +
   Observer <-> POV45 view-consistency embedding alignment + hard-negative focal weighting.
3. Checkpoint selection, temperature calibration, and DTW+ONNX fusion weights are fitted
   STRICTLY on `val` (NEVER touching `test`).
4. Exports self-contained ONNX FP32 + INT8 + paired manifest & verifies PyTorch<->FP32
   and FP32<->INT8 numerical parity, INT8 size <= 3.0 MB, and CPU latency < 14.5 ms.
"""

from __future__ import annotations

import copy
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader

from src.khkt_signcam.ml.finetune_online_vsl import (
    _assert_zero_leakage,
    _compute_metrics_from_logits,
)
from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.models.vsl_onnx_exporter import export_signnet_bundle

from .config import ExperimentConfig
from .dataset import DualViewGeoDataset, extract_peak_static_hold
from .fusion_calibration import (
    GeometryDtwMatcher,
    TemperatureScaler,
    WeightedDtwOnnxFusion,
)
from .signnet_geo import SignNetGeo, SignNetGeoEnsemble


def _focal_ce_loss(
    logits: torch.Tensor,
    targets: torch.Tensor,
    class_weights: Optional[torch.Tensor] = None,
    label_smoothing: float = 0.10,
    gamma: float = 1.0,
) -> torch.Tensor:
    """Focal-weighted Cross-Entropy with label smoothing for hard-negative emphasis."""
    ce = F.cross_entropy(
        logits,
        targets,
        weight=class_weights,
        label_smoothing=label_smoothing,
        reduction="none",
    )
    if gamma <= 0.0:
        return ce.mean()
    with torch.no_grad():
        probs = F.softmax(logits, dim=-1)
        pt = probs.gather(1, targets.unsqueeze(1)).squeeze(1).clamp(1e-6, 1.0)
        focal_factor = (1.0 - pt) ** gamma
    return (focal_factor * ce).mean()


def _predict_torch_heads(
    model: SignNetGeo,
    seqs: np.ndarray,
    device: torch.device,
    batch_size: int = 64,
) -> Dict[str, np.ndarray]:
    model.eval()
    fused_list: List[np.ndarray] = []
    static_list: List[np.ndarray] = []
    dyn_list: List[np.ndarray] = []
    with torch.no_grad():
        for i in range(0, len(seqs), batch_size):
            xb = torch.from_numpy(seqs[i : i + batch_size].astype(np.float32)).to(device)
            out = model.forward_with_heads(xb)
            fused_list.append(out["logits"].cpu().numpy())
            static_list.append(out["static_logits"].cpu().numpy())
            dyn_list.append(out["dynamic_logits"].cpu().numpy())
    return {
        "logits": np.concatenate(fused_list, axis=0),
        "static_logits": np.concatenate(static_list, axis=0),
        "dynamic_logits": np.concatenate(dyn_list, axis=0),
    }


def load_verified_splits(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
    metadata_json: Path,
    extra_train_npz: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Load train/val/test splits with strict signer & video disjointness assertion.
    Supports both `data/processed/online_vsl_*` and `data/pipeline/verified/*` layouts.
    """
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)

    raw_meta = json.loads(Path(metadata_json).read_text(encoding="utf-8"))
    meta = raw_meta["classes"] if isinstance(raw_meta.get("classes"), dict) else raw_meta
    sorted_ids = sorted(meta.keys(), key=lambda k: int(k))
    labels_list = [str(meta[k]["name"]) for k in sorted_ids]
    labels_vi_map = {str(meta[k]["name"]): str(meta[k].get("label_vi", "")) for k in sorted_ids}

    with np.load(train_npz, allow_pickle=False) as tr, \
         np.load(val_npz, allow_pickle=False) as va, \
         np.load(test_npz, allow_pickle=False) as te:
        x_tr = tr["sequences"].astype(np.float32)
        y_tr = tr["labels"].astype(np.int64)
        s_tr = np.asarray([str(x) for x in tr["signer_ids"].tolist()])
        v_tr = np.asarray([str(x) for x in tr["video_ids"].tolist()])
        tr_pov45 = tr["pov45_sequences"].astype(np.float32) if "pov45_sequences" in tr else None
        tr_pov35 = tr["pov35_sequences"].astype(np.float32) if "pov35_sequences" in tr else None
        tr_pov55 = tr["pov55_sequences"].astype(np.float32) if "pov55_sequences" in tr else None
        tr_fid = tr["hand_fidelity_scores"].astype(np.float32) if "hand_fidelity_scores" in tr else None

        x_va = va["sequences"].astype(np.float32)
        y_va = va["labels"].astype(np.int64)
        s_va = np.asarray([str(x) for x in va["signer_ids"].tolist()])
        v_va = np.asarray([str(x) for x in va["video_ids"].tolist()])
        va_pov45 = va["pov45_sequences"].astype(np.float32) if "pov45_sequences" in va else None
        va_fid = va["hand_fidelity_scores"].astype(np.float32) if "hand_fidelity_scores" in va else None

        x_te = te["sequences"].astype(np.float32)
        y_te = te["labels"].astype(np.int64)
        s_te = np.asarray([str(x) for x in te["signer_ids"].tolist()])
        v_te = np.asarray([str(x) for x in te["video_ids"].tolist()])
        te_pov45 = te["pov45_sequences"].astype(np.float32) if "pov45_sequences" in te else None
        te_fid = te["hand_fidelity_scores"].astype(np.float32) if "hand_fidelity_scores" in te else None

    extra_added = 0
    if extra_train_npz is not None and Path(extra_train_npz).exists():
        holdout_s = set(s_va.tolist()) | set(s_te.tolist())
        holdout_v = set(v_va.tolist()) | set(v_te.tolist())
        with np.load(extra_train_npz, allow_pickle=False) as ex:
            ex_x = ex["sequences"].astype(np.float32)
            ex_y = ex["labels"].astype(np.int64)
            ex_s = [str(x) for x in ex["signer_ids"].tolist()]
            ex_v = [str(x) for x in ex["video_ids"].tolist()]
        if (set(ex_s) & holdout_s) or (set(ex_v) & holdout_v):
            raise RuntimeError("Leakage detected in extra_train_npz against val/test holdout!")
        # Deduplicate video_ids already present in train_npz (e.g. if verified_train already merged web lectures)
        existing_tr_v = set(v_tr.tolist())
        valid_mask = np.array(
            [
                (0 <= int(lbl) < len(labels_list)) and (vid not in existing_tr_v)
                for lbl, vid in zip(ex_y.tolist(), ex_v)
            ],
            dtype=bool,
        )
        if np.any(valid_mask):
            x_tr = np.concatenate([x_tr, ex_x[valid_mask]], axis=0)
            y_tr = np.concatenate([y_tr, ex_y[valid_mask]], axis=0)
            s_tr = np.concatenate([s_tr, np.asarray(ex_s)[valid_mask]], axis=0)
            v_tr = np.concatenate([v_tr, np.asarray(ex_v)[valid_mask]], axis=0)
            if tr_pov45 is not None:
                tr_pov45 = np.concatenate([tr_pov45, build_pov_eval_array(ex_x[valid_mask], 45.0)], axis=0)
            if tr_pov35 is not None:
                tr_pov35 = np.concatenate([tr_pov35, build_pov_eval_array(ex_x[valid_mask], 35.0)], axis=0)
            if tr_pov55 is not None:
                tr_pov55 = np.concatenate([tr_pov55, build_pov_eval_array(ex_x[valid_mask], 55.0)], axis=0)
            extra_added = int(np.sum(valid_mask))

    return {
        "meta": meta,
        "num_classes": len(labels_list),
        "labels_list": labels_list,
        "labels_vi_map": labels_vi_map,
        "x_tr": x_tr, "y_tr": y_tr, "s_tr": s_tr, "v_tr": v_tr,
        "x_va": x_va, "y_va": y_va, "s_va": s_va, "v_va": v_va,
        "x_te": x_te, "y_te": y_te, "s_te": s_te, "v_te": v_te,
        "tr_pov45": tr_pov45, "tr_pov35": tr_pov35, "tr_pov55": tr_pov55,
        "va_pov45": va_pov45, "te_pov45": te_pov45,
        "hand_fidelity_scores": {
            "train_mean": round(float(np.mean(tr_fid) * 100.0), 2) if tr_fid is not None and len(tr_fid) > 0 else None,
            "val_mean": round(float(np.mean(va_fid) * 100.0), 2) if va_fid is not None and len(va_fid) > 0 else None,
            "test_mean": round(float(np.mean(te_fid) * 100.0), 2) if te_fid is not None and len(te_fid) > 0 else None,
        },
        "extra_added": extra_added,
    }


def _update_ema(ema_model: nn.Module, model: nn.Module, decay: float = 0.96) -> None:
    with torch.no_grad():
        for p_ema, p in zip(ema_model.parameters(), model.parameters()):
            p_ema.data.mul_(decay).add_(p.data, alpha=1.0 - decay)
        for b_ema, b in zip(ema_model.buffers(), model.buffers()):
            b_ema.data.copy_(b.data)


def run_training_experiment(config: ExperimentConfig, project_root: Optional[Path] = None) -> Dict[str, Any]:
    """
    Execute a full reproducible SignNetGeo experiment:
    - Zero-leakage data loading
    - Multi-task dual-view training with EMA
    - Strict val-only checkpoint selection, temperature calibration & DTW+ONNX fusion fitting
    - ONNX FP32 + INT8 export & parity/latency verification
    - Saves config, checkpoint, ONNX bundle & summary JSON in `output_dir / experiment_name`
    """
    root = Path(project_root) if project_root is not None else Path.cwd()
    torch.manual_seed(config.seed)
    np.random.seed(config.seed)

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    splits = load_verified_splits(
        train_npz=_resolve(config.train_npz),  # type: ignore[arg-type]
        val_npz=_resolve(config.val_npz),      # type: ignore[arg-type]
        test_npz=_resolve(config.test_npz),    # type: ignore[arg-type]
        metadata_json=_resolve(config.metadata_json),  # type: ignore[arg-type]
        extra_train_npz=_resolve(config.extra_train_npz),
    )

    x_tr, y_tr = splits["x_tr"], splits["y_tr"]
    x_va, y_va = splits["x_va"], splits["y_va"]
    x_te = splits["x_te"]
    num_classes = int(splits["num_classes"])

    # Deterministic validation views (prefer auditor's verified OV5647 POV45 if present; NEVER touches test)
    x_va_pov45 = splits["va_pov45"] if splits.get("va_pov45") is not None else build_pov_eval_array(x_va, pitch_deg=45.0)
    x_va_static = np.stack([extract_peak_static_hold(x_va[i]) for i in range(len(x_va))], axis=0)
    x_te_pov45 = splits["te_pov45"] if splits.get("te_pov45") is not None else build_pov_eval_array(x_te, pitch_deg=45.0)

    exp_dir = _resolve(config.output_dir) / config.experiment_name  # type: ignore[operator]
    exp_dir.mkdir(parents=True, exist_ok=True)
    config_path = config.save_json(exp_dir / "config.json")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = SignNetGeo(
        num_classes=num_classes,
        input_dim=config.input_dim,
        seq_len=config.seq_len,
        hidden_dim=config.hidden_dim,
        dropout=config.dropout,
        cosine_scale_init=config.cosine_scale_init,
        architecture=config.architecture,
        canonicalize_single_left=config.canonicalize_single_left,
    ).to(device)
    ema_model = copy.deepcopy(model).to(device)

    train_ds = DualViewGeoDataset(
        x_tr,
        y_tr,
        repeats_per_epoch=config.repeats_per_epoch,
        pov_prob=config.pov_prob,
        static_hold_prob=config.static_hold_prob,
        left_mirror_prob=config.left_mirror_prob,
        scale_aug_range=config.scale_aug_range,
        noise_std_range=config.noise_std_range,
        fps_drop_prob=config.fps_drop_prob,
        pitch_range=config.pitch_range,
        pov_pool_per_sample=config.pov_pool_per_sample,
        seed=config.seed,
    )
    train_loader = DataLoader(train_ds, batch_size=config.batch_size, shuffle=True, drop_last=False)

    # DualViewGeoDataset uses exact class-balanced sampling across all 36 classes,
    # so uniform per-class loss weight avoids double-penalizing multi-sample shard classes.
    cls_weights: Optional[torch.Tensor] = None

    optimizer = torch.optim.AdamW(model.parameters(), lr=config.lr, weight_decay=config.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, config.epochs), eta_min=max(config.lr * 0.02, 1e-5)
    )

    best_score = -1e9
    best_state: Optional[Dict[str, torch.Tensor]] = None
    best_epoch = 0
    best_val_snapshot: Dict[str, Any] = {}

    for epoch in range(1, config.epochs + 1):
        model.train()
        for x_pri, x_comp, yb in train_loader:
            if x_pri.size(0) < 2:
                continue
            x_pri = x_pri.to(device)
            x_comp = x_comp.to(device)
            yb = yb.to(device)

            optimizer.zero_grad()
            out_pri = model.forward_with_heads(x_pri)
            out_comp = model.forward_with_heads(x_comp)

            loss_fused = 0.5 * (
                _focal_ce_loss(out_pri["logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
                + _focal_ce_loss(out_comp["logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
            )
            loss_dyn = 0.5 * (
                _focal_ce_loss(out_pri["dynamic_logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
                + _focal_ce_loss(out_comp["dynamic_logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
            )
            loss_stat = 0.5 * (
                _focal_ce_loss(out_pri["static_logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
                + _focal_ce_loss(out_comp["static_logits"], yb, cls_weights, config.label_smoothing, config.hard_negative_gamma)
            )
            # Observer <-> POV45 embedding alignment loss (maximize cosine similarity of paired views)
            emb_cos = (out_pri["embedding"] * out_comp["embedding"]).sum(dim=-1)
            stat_cos = (out_pri["static_embedding"] * out_comp["static_embedding"]).sum(dim=-1)
            loss_view = (1.0 - emb_cos).mean() + 0.5 * (1.0 - stat_cos).mean()

            loss = (
                loss_fused
                + config.lambda_dynamic * loss_dyn
                + config.lambda_static * loss_stat
                + config.lambda_view_consistency * loss_view
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            _update_ema(ema_model, model, decay=0.95 if epoch > 5 else 0.80)

        scheduler.step()

        # Evaluate both raw & EMA strictly on val (Observer + POV45 + Static Pose-Only)
        for cand_name, cand_m in (("raw", model), ("ema", ema_model)):
            va_obs = _compute_metrics_from_logits(_predict_torch_heads(cand_m, x_va, device)["logits"], y_va)
            va_pov = _compute_metrics_from_logits(_predict_torch_heads(cand_m, x_va_pov45, device)["logits"], y_va)
            va_stat = _compute_metrics_from_logits(_predict_torch_heads(cand_m, x_va_static, device)["logits"], y_va)

            joint_score = (
                0.45 * va_obs["top1_accuracy"]
                + 0.40 * va_pov["top1_accuracy"]
                + 0.15 * va_stat["top1_accuracy"]
                + 0.15 * (0.5 * va_obs["top5_accuracy"] + 0.5 * va_pov["top5_accuracy"])
                - 2.0 * (0.5 * va_obs["loss"] + 0.5 * va_pov["loss"])
            )
            if joint_score > best_score:
                best_score = joint_score
                best_state = copy.deepcopy(cand_m.state_dict())
                best_epoch = epoch
                best_val_snapshot = {
                    "source": cand_name,
                    "val_observer": va_obs,
                    "val_pov45": va_pov,
                    "val_static_pose": va_stat,
                    "joint_score": round(float(joint_score), 3),
                }

    assert best_state is not None
    model.load_state_dict(best_state)
    model.eval()

    # Temperature calibration strictly on combined val (Observer + POV45)
    val_obs_logits = _predict_torch_heads(model, x_va, device)["logits"]
    val_pov_logits = _predict_torch_heads(model, x_va_pov45, device)["logits"]
    cal_scaler = TemperatureScaler()
    cal_report = cal_scaler.fit(
        np.concatenate([val_obs_logits, val_pov_logits], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )
    # Bake calibrated temperature directly into model buffer so ONNX outputs calibrated logits!
    model.set_temperature(cal_scaler.temperature)
    model.eval()

    # Fit train-only Dual-View Geometry-DTW matcher & tune fusion weights strictly on val
    x_tr_pov45 = splits["tr_pov45"] if splits.get("tr_pov45") is not None else build_pov_eval_array(x_tr, pitch_deg=45.0)
    dtw_matcher = GeometryDtwMatcher(
        num_classes=num_classes,
        canonicalize_single_left=config.canonicalize_single_left,
    ).fit(
        np.concatenate([x_tr, x_tr_pov45], axis=0),
        np.concatenate([y_tr, y_tr], axis=0),
    )
    val_dtw_obs = dtw_matcher.score_logits(x_va)
    val_dtw_pov = dtw_matcher.score_logits(x_va_pov45)
    cal_val_obs_logits = val_obs_logits / cal_scaler.temperature
    cal_val_pov_logits = val_pov_logits / cal_scaler.temperature

    fusion = WeightedDtwOnnxFusion()
    fusion_params = fusion.fit(
        np.concatenate([cal_val_obs_logits, cal_val_pov_logits], axis=0),
        np.concatenate([val_dtw_obs, val_dtw_pov], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )

    # Save PyTorch checkpoint
    ckpt_path = exp_dir / "signnet_geo_best.pth"
    torch.save(
        {
            "epoch": best_epoch,
            "model_state_dict": model.state_dict(),
            "config": config.to_dict(),
            "calibration": cal_report,
            "fusion_params": fusion_params.to_dict(),
            "labels": splits["labels_list"],
        },
        ckpt_path,
    )

    # Export ONNX FP32 + INT8 + Manifest and verify parity on Observer + POV45 samples
    parity_sample = np.concatenate([x_te[: min(32, len(x_te))], x_te_pov45[: min(32, len(x_te_pov45))]], axis=0)
    fp32_path = exp_dir / "signnet_vsl_fp32.onnx"
    int8_path = exp_dir / "signnet_vsl_int8.onnx"
    manifest_path = exp_dir / "signnet_vsl_manifest.json"

    bundle = export_signnet_bundle(
        model=model,
        labels=splits["labels_list"],
        fp32_path=fp32_path,
        int8_path=int8_path,
        manifest_path=manifest_path,
        web_model_path="/models/signnet_vsl_int8.onnx",
        labels_vi=splits["labels_vi_map"],
        sample_input=parity_sample,
        input_name="landmarks",
        output_name="logits",
        feature_dim=config.input_dim,
        seq_len=config.seq_len,
        feature_layout="observer_162",
        max_abs_tol=config.max_abs_tol,
        extra_manifest_fields={
            "version": f"4.0.0-{config.experiment_name}",
            "architecture": config.architecture,
            "evaluationProtocol": "strict_signer_and_video_disjoint",
            "supportedViews": ["observer_162", "pov_162_30_70deg", "static_pose_only"],
            "calibrationTemperature": round(cal_scaler.temperature, 4),
            "dtwFusionParams": fusion_params.to_dict(),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    result = {
        "experiment_name": config.experiment_name,
        "config_hash": config.config_hash(),
        "config_path": str(config_path),
        "checkpoint_path": str(ckpt_path),
        "best_epoch": best_epoch,
        "best_val_snapshot": best_val_snapshot,
        "extra_train_samples_added": splits["extra_added"],
        "calibration": cal_report,
        "fusion_params": fusion_params.to_dict(),
        "onnx_bundle": bundle,
        "int8_size_mb": round(int8_path.stat().st_size / (1024.0 * 1024.0), 4),
        "fp32_size_mb": round(fp32_path.stat().st_size / (1024.0 * 1024.0), 4),
    }
    (exp_dir / "train_summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


def build_and_export_ensemble(
    checkpoint_paths: List[Path],
    experiment_name: str,
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
    metadata_json: Path,
    output_dir: Path = Path("data/pipeline/experiments"),
    extra_train_npz: Optional[Path] = None,
    weights: Optional[List[float]] = None,
    max_abs_tol: float = 1e-3,
) -> Dict[str, Any]:
    """
    Combine multiple trained SignNetGeo checkpoints into a single ONNX-exportable
    SignNetGeoEnsemble, fit temperature calibration & DTW+ONNX fusion strictly on `val`,
    and export FP32 + INT8 ONNX + manifest.
    """
    splits = load_verified_splits(
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=metadata_json,
        extra_train_npz=extra_train_npz,
    )
    x_tr, y_tr = splits["x_tr"], splits["y_tr"]
    x_va, y_va = splits["x_va"], splits["y_va"]
    x_te = splits["x_te"]
    num_classes = int(splits["num_classes"])

    x_tr_pov45 = splits["tr_pov45"] if splits.get("tr_pov45") is not None else build_pov_eval_array(x_tr, 45.0)
    x_va_pov45 = splits["va_pov45"] if splits.get("va_pov45") is not None else build_pov_eval_array(x_va, 45.0)
    x_te_pov45 = splits["te_pov45"] if splits.get("te_pov45") is not None else build_pov_eval_array(x_te, 45.0)

    members: List[SignNetGeo] = []
    member_configs: List[Dict[str, Any]] = []
    for ckpt_p in checkpoint_paths:
        ckpt = torch.load(ckpt_p, map_location="cpu", weights_only=False)
        cdict = ckpt["config"]
        m = SignNetGeo(
            num_classes=num_classes,
            input_dim=int(cdict.get("input_dim", 162)),
            seq_len=int(cdict.get("seq_len", 35)),
            hidden_dim=int(cdict.get("hidden_dim", 96)),
            dropout=float(cdict.get("dropout", 0.25)),
            cosine_scale_init=float(cdict.get("cosine_scale_init", 12.0)),
            architecture=str(cdict.get("architecture", "signnet_geo_tcn")),
            canonicalize_single_left=bool(cdict.get("canonicalize_single_left", True)),
        )
        m.load_state_dict(ckpt["model_state_dict"])
        m.eval()
        members.append(m)
        member_configs.append({"checkpoint": str(ckpt_p), "architecture": m.architecture, "seed": cdict.get("seed")})

    ensemble = SignNetGeoEnsemble(members, weights=weights)
    ensemble.eval()

    with torch.no_grad():
        va_obs_l = ensemble(torch.from_numpy(x_va)).cpu().numpy()
        va_pov_l = ensemble(torch.from_numpy(x_va_pov45)).cpu().numpy()

    cal_scaler = TemperatureScaler()
    cal_report = cal_scaler.fit(
        np.concatenate([va_obs_l, va_pov_l], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )
    ensemble.set_temperature(cal_scaler.temperature)
    ensemble.eval()

    dtw_matcher = GeometryDtwMatcher(num_classes=num_classes, canonicalize_single_left=True).fit(
        np.concatenate([x_tr, x_tr_pov45], axis=0),
        np.concatenate([y_tr, y_tr], axis=0),
    )
    va_dtw_obs = dtw_matcher.score_logits(x_va)
    va_dtw_pov = dtw_matcher.score_logits(x_va_pov45)
    fusion = WeightedDtwOnnxFusion()
    fusion_params = fusion.fit(
        np.concatenate([va_obs_l / cal_scaler.temperature, va_pov_l / cal_scaler.temperature], axis=0),
        np.concatenate([va_dtw_obs, va_dtw_pov], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )

    exp_dir = Path(output_dir) / experiment_name
    exp_dir.mkdir(parents=True, exist_ok=True)
    fp32_path = exp_dir / "signnet_vsl_fp32.onnx"
    int8_path = exp_dir / "signnet_vsl_int8.onnx"
    manifest_path = exp_dir / "signnet_vsl_manifest.json"
    parity_sample = np.concatenate([x_te[: min(32, len(x_te))], x_te_pov45[: min(32, len(x_te_pov45))]], axis=0)

    bundle = export_signnet_bundle(
        model=ensemble,
        labels=splits["labels_list"],
        fp32_path=fp32_path,
        int8_path=int8_path,
        manifest_path=manifest_path,
        web_model_path="/models/signnet_vsl_int8.onnx",
        labels_vi=splits["labels_vi_map"],
        sample_input=parity_sample,
        input_name="landmarks",
        output_name="logits",
        feature_dim=162,
        seq_len=35,
        feature_layout="observer_162",
        max_abs_tol=max_abs_tol,
        extra_manifest_fields={
            "version": f"4.0.0-{experiment_name}",
            "architecture": "signnet_geo_ensemble",
            "ensembleMembers": member_configs,
            "evaluationProtocol": "strict_signer_and_video_disjoint",
            "supportedViews": ["observer_162", "pov_162_30_70deg", "static_pose_only"],
            "calibrationTemperature": round(cal_scaler.temperature, 4),
            "dtwFusionParams": fusion_params.to_dict(),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    summary = {
        "experiment_name": experiment_name,
        "members": member_configs,
        "val_observer": _compute_metrics_from_logits(va_obs_l / cal_scaler.temperature, y_va),
        "val_pov45": _compute_metrics_from_logits(va_pov_l / cal_scaler.temperature, y_va),
        "calibration": cal_report,
        "fusion_params": fusion_params.to_dict(),
        "onnx_bundle": bundle,
        "int8_size_mb": round(int8_path.stat().st_size / (1024.0 * 1024.0), 4),
        "fp32_size_mb": round(fp32_path.stat().st_size / (1024.0 * 1024.0), 4),
    }
    (exp_dir / "ensemble_summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary

