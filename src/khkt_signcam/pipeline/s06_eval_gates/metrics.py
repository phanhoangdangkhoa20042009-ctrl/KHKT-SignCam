"""
Core Metrics, Confusion Matrix, Hand/Angle Fidelity, ONNX Parity/Latency & BLOCKED_BY_DATA Diagnostics.
"""

from __future__ import annotations

import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import onnxruntime as ort

from src.khkt_signcam.data.pov_projection import reconstruct_observer_landmarks_from_162
from src.khkt_signcam.ml.finetune_online_vsl import _compute_metrics_from_logits
from src.khkt_signcam.pipeline.s05_train.dataset import scale_sequence_coords
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import compute_ece
from src.khkt_signcam.pipeline.s05_train.geometry_features import extract_geometry_features_np


def compute_confusion_matrix_report(
    logits: np.ndarray,
    labels: np.ndarray,
    label_names: Sequence[str],
    top_confused_k: int = 12,
) -> Dict[str, Any]:
    """Compute full per-class confusion matrix, precision/recall/F1, and top confused pairs."""
    num_classes = int(logits.shape[1])
    preds = np.argmax(logits, axis=1)
    cm = np.zeros((num_classes, num_classes), dtype=np.int32)
    for t, p in zip(labels, preds):
        cm[int(t), int(p)] += 1

    per_class: List[Dict[str, Any]] = []
    for c in range(num_classes):
        support = int(np.sum(cm[c, :]))
        tp = int(cm[c, c])
        fp = int(np.sum(cm[:, c]) - tp)
        fn = int(support - tp)
        prec = (tp / (tp + fp) * 100.0) if (tp + fp) > 0 else 0.0
        rec = (tp / support * 100.0) if support > 0 else 0.0
        f1 = (2.0 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        name = str(label_names[c]) if c < len(label_names) else f"class_{c}"
        per_class.append(
            {
                "class_idx": c,
                "name": name,
                "support": support,
                "correct": tp,
                "precision": round(prec, 2),
                "recall": round(rec, 2),
                "f1": round(f1, 2),
            }
        )

    confused_pairs: List[Dict[str, Any]] = []
    for t in range(num_classes):
        for p in range(num_classes):
            if t != p and cm[t, p] > 0:
                confused_pairs.append(
                    {
                        "true_class": str(label_names[t]) if t < len(label_names) else f"class_{t}",
                        "pred_class": str(label_names[p]) if p < len(label_names) else f"class_{p}",
                        "count": int(cm[t, p]),
                    }
                )
    confused_pairs.sort(key=lambda x: (-x["count"], x["true_class"], x["pred_class"]))

    return {
        "matrix": cm.tolist(),
        "per_class": per_class,
        "top_confused_pairs": confused_pairs[:top_confused_k],
    }


def compute_prediction_agreement(logits_ref: np.ndarray, logits_pert: np.ndarray) -> Dict[str, float]:
    """Measure invariance agreement (argmax match % and logit cosine similarity) vs reference."""
    pred_ref = np.argmax(logits_ref, axis=1)
    pred_pert = np.argmax(logits_pert, axis=1)
    agree_pct = float(np.mean(pred_ref == pred_pert) * 100.0)

    r_flat = logits_ref.reshape(-1).astype(np.float64)
    p_flat = logits_pert.reshape(-1).astype(np.float64)
    denom = float(np.linalg.norm(r_flat) * np.linalg.norm(p_flat)) + 1e-12
    cos_sim = float(np.dot(r_flat, p_flat) / denom)
    return {
        "argmax_consistency_pct": round(agree_pct, 2),
        "logit_cosine_similarity": round(cos_sim, 6),
    }


def evaluate_hand_angle_fidelity(seqs: np.ndarray, min_fidelity_pct: float = 90.0) -> Dict[str, Any]:
    """
    Verify Hand Extraction & Geometry Angle/Position Fidelity >= 90%:
    1. Zero NaN / Inf across all sequences.
    2. Hand presence validity across sequences.
    3. Anatomical finger flexion angle cosines in [-1, 1] with non-degenerate palm basis.
    4. Exact 0.5x & 2.0x scale-invariance fidelity of extracted finger angles & palm normals.
    5. Round-trip landmark reconstruction fidelity (reconstruct 21x3 hand -> re-normalize -> compare).
    """
    arr = np.asarray(seqs, dtype=np.float32)
    finite_ok = bool(np.isfinite(arr).all())
    nan_count = int(np.isnan(arr).sum())
    inf_count = int(np.isinf(arr).sum())

    geo_base = extract_geometry_features_np(arr, canonicalize_single_left=False)
    static_base = geo_base["static_feats"]  # (N, T, 153)
    active_mask = geo_base["active_mask"][:, :, 0] > 0.5

    # Check active-hand sequences
    seq_has_hand = np.any(active_mask, axis=1)
    hand_valid_seq_pct = float(np.mean(seq_has_hand) * 100.0)

    # Check finger flexion angle cosines [0:15] (left) and [65:80] (right) are bounded & finite
    l_pres = arr[:, :, 88] > 0.5
    r_pres = arr[:, :, 157] > 0.5
    angle_checks: List[bool] = []
    for pres_m, offset in ((l_pres, 0), (r_pres, 65)):
        if np.any(pres_m):
            flex = static_base[pres_m, offset : offset + 15]
            ok = np.isfinite(flex) & (flex >= -1.001) & (flex <= 1.001)
            angle_checks.append(bool(np.all(ok)))
    angle_bounds_valid = all(angle_checks) if angle_checks else False

    # Check scale invariance of extracted handshape angles across 0.5x and 2.0x
    scale_fidelities: List[float] = []
    for scale in (0.5, 2.0):
        scaled = np.stack([scale_sequence_coords(arr[i], scale) for i in range(len(arr))], axis=0)
        geo_s = extract_geometry_features_np(scaled, canonicalize_single_left=False)["static_feats"]
        # Compare angle & palm blocks (left [0:25], right [65:90]) on active frames
        idx_angles = list(range(0, 25)) + list(range(65, 90))
        ref_v = static_base[active_mask][:, idx_angles]
        scl_v = geo_s[active_mask][:, idx_angles]
        if len(ref_v) > 0:
            diff = np.mean(np.abs(ref_v - scl_v))
            scale_fidelities.append(float(np.clip((1.0 - diff) * 100.0, 0.0, 100.0)))

    # Round-trip 3D hand reconstruction fidelity (21x3 position accuracy)
    pos_scores: List[float] = []
    sample_stride = max(1, len(arr) // 25)
    for i in range(0, len(arr), sample_stride):
        for t in range(0, arr.shape[1], 5):
            v = arr[i, t]
            lh, rh = reconstruct_observer_landmarks_from_162(v)
            for hand_pts, off in ((lh, 20), (rh, 89)):
                if hand_pts is not None and float(v[off + 68]) > 0.5:
                    rel_rec = (hand_pts - hand_pts[0:1]) / max(float(np.linalg.norm(hand_pts[9] - hand_pts[0])), 1e-5)
                    rel_orig = v[off : off + 63].reshape(21, 3)
                    orig_palm = max(float(np.linalg.norm(rel_orig[9] - rel_orig[0])), 1e-5)
                    rel_orig_norm = (rel_orig - rel_orig[0:1]) / orig_palm
                    err = float(np.mean(np.linalg.norm(rel_rec - rel_orig_norm, axis=-1)))
                    pos_scores.append(float(np.clip((1.0 - err) * 100.0, 0.0, 100.0)))

    position_fidelity_pct = float(np.mean(pos_scores)) if pos_scores else 0.0
    angle_scale_fidelity_pct = float(np.mean(scale_fidelities)) if scale_fidelities else 0.0
    overall_fidelity_pct = float(
        0.40 * hand_valid_seq_pct + 0.30 * angle_scale_fidelity_pct + 0.30 * position_fidelity_pct
    )
    if not finite_ok or not angle_bounds_valid:
        overall_fidelity_pct = 0.0

    passed = bool(finite_ok and angle_bounds_valid and overall_fidelity_pct >= min_fidelity_pct)
    return {
        "finite_ok": finite_ok,
        "nan_count": nan_count,
        "inf_count": inf_count,
        "angle_bounds_valid": angle_bounds_valid,
        "hand_valid_sequence_pct": round(hand_valid_seq_pct, 2),
        "angle_scale_invariance_fidelity_pct": round(angle_scale_fidelity_pct, 2),
        "position_roundtrip_fidelity_pct": round(position_fidelity_pct, 2),
        "overall_fidelity_pct": round(overall_fidelity_pct, 2),
        "threshold_pct": float(min_fidelity_pct),
        "passed": passed,
    }


def predict_onnx_logits(onnx_path: Path, seqs: np.ndarray, batch_size: int = 64) -> np.ndarray:
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    in_name = sess.get_inputs()[0].name
    arr = np.asarray(seqs, dtype=np.float32)
    chunks = [sess.run(None, {in_name: arr[i : i + batch_size]})[0] for i in range(0, len(arr), batch_size)]
    return np.concatenate(chunks, axis=0).astype(np.float32)


def benchmark_onnx_parity_and_latency(
    fp32_path: Path,
    int8_path: Path,
    sample_inputs: np.ndarray,
    min_cosine: float = 0.999,
    max_latency_ms: float = 14.5,
    max_int8_size_mb: float = 3.0,
    warmup_runs: int = 5,
    timed_runs: int = 50,
) -> Dict[str, Any]:
    """Measure FP32 <-> INT8 cosine parity, argmax match, file sizes, and CPU latency (mean/p50/p95)."""
    fp32_p = Path(fp32_path)
    int8_p = Path(int8_path)

    fp32_logits = predict_onnx_logits(fp32_p, sample_inputs)
    int8_logits = predict_onnx_logits(int8_p, sample_inputs)

    abs_diff = np.abs(fp32_logits - int8_logits)
    max_abs_diff = float(np.max(abs_diff))
    mean_abs_diff = float(np.mean(abs_diff))
    argmax_match = float(np.mean(np.argmax(fp32_logits, axis=1) == np.argmax(int8_logits, axis=1)) * 100.0)

    f_flat = fp32_logits.reshape(-1).astype(np.float64)
    i_flat = int8_logits.reshape(-1).astype(np.float64)
    cos_sim = float(np.dot(f_flat, i_flat) / (np.linalg.norm(f_flat) * np.linalg.norm(i_flat) + 1e-12))

    # Single-sample CPU latency benchmark on INT8
    sess_int8 = ort.InferenceSession(str(int8_p), providers=["CPUExecutionProvider"])
    in_name = sess_int8.get_inputs()[0].name
    x1 = np.asarray(sample_inputs[:1], dtype=np.float32)
    for _ in range(warmup_runs):
        _ = sess_int8.run(None, {in_name: x1})
    latencies: List[float] = []
    for _ in range(timed_runs):
        t0 = time.perf_counter()
        _ = sess_int8.run(None, {in_name: x1})
        t1 = time.perf_counter()
        latencies.append((t1 - t0) * 1000.0)

    mean_ms = float(np.mean(latencies))
    p50_ms = float(np.percentile(latencies, 50))
    p95_ms = float(np.percentile(latencies, 95))
    fp32_mb = fp32_p.stat().st_size / (1024.0 * 1024.0)
    int8_mb = int8_p.stat().st_size / (1024.0 * 1024.0)

    cosine_passed = bool(cos_sim >= min_cosine)
    latency_passed = bool(mean_ms < max_latency_ms)
    size_passed = bool(int8_mb <= max_int8_size_mb)

    return {
        "fp32_path": str(fp32_p),
        "int8_path": str(int8_p),
        "fp32_size_bytes": int(fp32_p.stat().st_size),
        "int8_size_bytes": int(int8_p.stat().st_size),
        "fp32_size_mb": round(fp32_mb, 4),
        "int8_size_mb": round(int8_mb, 4),
        "fp32_vs_int8_cosine": round(cos_sim, 6),
        "fp32_vs_int8_argmax_match_pct": round(argmax_match, 2),
        "fp32_vs_int8_max_abs_diff": round(max_abs_diff, 6),
        "fp32_vs_int8_mean_abs_diff": round(mean_abs_diff, 6),
        "int8_cpu_latency_mean_ms": round(mean_ms, 3),
        "int8_cpu_latency_p50_ms": round(p50_ms, 3),
        "int8_cpu_latency_p95_ms": round(p95_ms, 3),
        "thresholds": {
            "min_cosine": min_cosine,
            "max_latency_ms": max_latency_ms,
            "max_int8_size_mb": max_int8_size_mb,
        },
        "cosine_passed": cosine_passed,
        "latency_passed": latency_passed,
        "size_passed": size_passed,
        "passed": bool(cosine_passed and latency_passed and size_passed),
    }


def identify_blocked_by_data_classes(
    metadata: Dict[str, Any],
    per_class_obs: Sequence[Dict[str, Any]],
    per_class_pov: Sequence[Dict[str, Any]],
    min_signers_required: int = 3,
    target_accuracy_pct: float = 90.0,
) -> Dict[str, Any]:
    """
    Honestly identify every class blocked by scarce multi-signer training data (<3 independent
    signers or only 1 train signer/sample on unseen-signer holdout) with concrete collection targets.
    """
    obs_by_name = {c["name"]: c for c in per_class_obs}
    pov_by_name = {c["name"]: c for c in per_class_pov}

    blocked: List[Dict[str, Any]] = []
    under_3_signers: List[str] = []
    one_train_sample_classes: List[str] = []

    for k in sorted(metadata.keys(), key=lambda x: int(x)):
        entry = metadata[k]
        name = str(entry["name"])
        num_signers = int(entry.get("num_signers", 0))
        train_samples = int(entry.get("train_samples", 0))
        obs_rec = float(obs_by_name.get(name, {}).get("recall", 0.0))
        pov_rec = float(pov_by_name.get(name, {}).get("recall", 0.0))
        support = int(obs_by_name.get(name, {}).get("support", 0))

        reasons: List[str] = []
        if num_signers < min_signers_required:
            under_3_signers.append(name)
            reasons.append(f"total_signers={num_signers} < {min_signers_required}")
        if train_samples < 3 and (support == 0 or obs_rec < target_accuracy_pct or pov_rec < target_accuracy_pct):
            one_train_sample_classes.append(name)
            reasons.append(f"train_samples={train_samples} (<3 diverse train signers for unseen-signer >=90%)")

        if reasons:
            add_signers = max(min_signers_required - num_signers, 5 - max(train_samples, 1))
            blocked.append(
                {
                    "class_name": name,
                    "label_vi": str(entry.get("label_vi", "")),
                    "status": "BLOCKED_BY_DATA",
                    "num_signers": num_signers,
                    "train_samples": train_samples,
                    "test_support": support,
                    "test_observer_recall_pct": round(obs_rec, 2),
                    "test_pov45_recall_pct": round(pov_rec, 2),
                    "reasons": reasons,
                    "data_collection_requirement": {
                        "additional_independent_signers_needed": int(max(2, add_signers)),
                        "recommended_clips_per_signer": 3,
                        "required_views": ["observer_front_1080p", "ov5647_pov45_hat"],
                    },
                }
            )

    return {
        "target_accuracy_pct": float(target_accuracy_pct),
        "min_signers_required": int(min_signers_required),
        "total_classes": len(metadata),
        "strict_lt3_signer_count": len(under_3_signers),
        "strict_lt3_signer_classes": under_3_signers,
        "blocked_by_data_count": len(blocked),
        "blocked_classes": blocked,
    }


def enrich_metrics_with_ece(logits: np.ndarray, labels: np.ndarray) -> Dict[str, Any]:
    m = _compute_metrics_from_logits(logits, labels)
    m["ece"] = compute_ece(logits, labels, temperature=1.0)
    return m
