"""
Multi-Angle (±20°/±30° Yaw + OV5647 POV45) & 5-20% User Pose Variance Evaluation Gate (`multi_angle_eval.py`).

Evaluates any ONNX SignNet / SignNetOpenVocab model across:
- Front 0° (`front_0deg`)
- Yaw +20° / -20° / +30° / -30° (`yaw_p20`, `yaw_m20`, `yaw_p30`, `yaw_m30`)
- OV5647 POV45 (`ov5647_pov45`)
- User Pose Variance 10% & 20% (`pose_var_10pct`, `pose_var_20pct`)
- Static Pose-Only, Left-Hand Mirror, Scale 0.5x & 2.0x
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, Optional

import numpy as np

from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    apply_user_pose_variance_162,
    rotate_observer_162_camera_3d,
)
from src.khkt_signcam.pipeline.s06_eval_gates.invariance import (
    make_left_hand_mirrored_sequences,
    make_scaled_sequences,
    make_static_pose_sequences,
)
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_prediction_agreement,
    enrich_metrics_with_ece,
    predict_onnx_logits,
)


def build_multi_angle_stress_pack(seqs: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """Generate deterministic 8-angle (0°, ±10°, ±20°, ±30°, POV45) + 10-20% pose variance + invariance stress pack."""
    arr = np.asarray(seqs, dtype=np.float32)
    rng10 = np.random.default_rng(seed + 10)
    rng20 = np.random.default_rng(seed + 20)
    return {
        "front_0deg": arr,
        "yaw_p10": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=10.0) for i in range(len(arr))], axis=0),
        "yaw_m10": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-10.0) for i in range(len(arr))], axis=0),
        "yaw_p20": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=20.0) for i in range(len(arr))], axis=0),
        "yaw_m20": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-20.0) for i in range(len(arr))], axis=0),
        "yaw_p30": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=30.0) for i in range(len(arr))], axis=0),
        "yaw_m30": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-30.0) for i in range(len(arr))], axis=0),
        "ov5647_pov45": build_pov_eval_array(arr, pitch_deg=45.0),
        "pose_var_10pct": np.stack([apply_user_pose_variance_162(arr[i], variance_level=0.10, rng=rng10) for i in range(len(arr))], axis=0),
        "pose_var_20pct": np.stack([apply_user_pose_variance_162(arr[i], variance_level=0.20, rng=rng20) for i in range(len(arr))], axis=0),
        "static_pose_only": make_static_pose_sequences(arr),
        "left_hand_mirrored": make_left_hand_mirrored_sequences(arr),
        "scale_0.50x": make_scaled_sequences(arr, 0.5),
        "scale_2.00x": make_scaled_sequences(arr, 2.0),
    }


def evaluate_onnx_multi_angle(
    onnx_path: Path,
    seqs: np.ndarray,
    labels: np.ndarray,
    seed: int = 2026,
    report_out: Optional[Path] = None,
) -> Dict[str, Any]:
    """Run full multi-angle (0°, ±10°, ±20°, ±30°, POV45) & pose-variance evaluation on an ONNX model."""
    pack = build_multi_angle_stress_pack(seqs, seed=seed)
    ref_logits = predict_onnx_logits(onnx_path, pack["front_0deg"])

    results: Dict[str, Any] = {}
    for view_name, view_seqs in pack.items():
        logits = ref_logits if view_name == "front_0deg" else predict_onnx_logits(onnx_path, view_seqs)
        results[view_name] = {
            **enrich_metrics_with_ece(logits, labels),
            **compute_prediction_agreement(ref_logits, logits),
        }

    yaw10_keys = ("yaw_p10", "yaw_m10")
    yaw20_keys = ("yaw_p20", "yaw_m20")
    yaw10_20_keys = ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20")
    yaw_keys = ("yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")
    var_keys = ("pose_var_10pct", "pose_var_20pct")

    yaw10_con = round(float(np.mean([results[k]["argmax_consistency_pct"] for k in yaw10_keys])), 2)
    yaw20_con = round(float(np.mean([results[k]["argmax_consistency_pct"] for k in yaw20_keys])), 2)
    yaw10_20_con = round(float(np.mean([results[k]["argmax_consistency_pct"] for k in yaw10_20_keys])), 2)

    summary = {
        "onnx_path": str(onnx_path),
        "num_samples": int(len(labels)),
        "front_0deg_top1": results["front_0deg"]["top1_accuracy"],
        "yaw_pm10_mean_top1": round(float(np.mean([results[k]["top1_accuracy"] for k in yaw10_keys])), 2),
        "yaw_pm10_mean_consistency": yaw10_con,
        "yaw_pm10_disagreement_pct": round(100.0 - yaw10_con, 2),
        "yaw_pm20_mean_top1": round(float(np.mean([results[k]["top1_accuracy"] for k in yaw20_keys])), 2),
        "yaw_pm20_mean_consistency": yaw20_con,
        "yaw_pm20_disagreement_pct": round(100.0 - yaw20_con, 2),
        "yaw_pm10_20_mean_top1": round(float(np.mean([results[k]["top1_accuracy"] for k in yaw10_20_keys])), 2),
        "yaw_pm10_20_mean_consistency": yaw10_20_con,
        "yaw_pm10_20_disagreement_pct": round(100.0 - yaw10_20_con, 2),
        "yaw_pm20_30_mean_top1": round(float(np.mean([results[k]["top1_accuracy"] for k in yaw_keys])), 2),
        "yaw_pm20_30_mean_consistency": round(float(np.mean([results[k]["argmax_consistency_pct"] for k in yaw_keys])), 2),
        "ov5647_pov45_top1": results["ov5647_pov45"]["top1_accuracy"],
        "pose_var_10_20pct_mean_top1": round(float(np.mean([results[k]["top1_accuracy"] for k in var_keys])), 2),
        "pose_var_10_20pct_mean_consistency": round(float(np.mean([results[k]["argmax_consistency_pct"] for k in var_keys])), 2),
        "static_pose_only_top1": results["static_pose_only"]["top1_accuracy"],
        "left_hand_mirrored_top1": results["left_hand_mirrored"]["top1_accuracy"],
        "scale_05x_20x_mean_consistency": round(
            0.5 * (results["scale_0.50x"]["argmax_consistency_pct"] + results["scale_2.00x"]["argmax_consistency_pct"]), 2
        ),
        "views": results,
    }
    if report_out is not None:
        report_out.parent.mkdir(parents=True, exist_ok=True)
        report_out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary
