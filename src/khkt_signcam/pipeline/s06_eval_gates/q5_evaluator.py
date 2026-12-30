"""
Automated Gate 1-3 + Q5 Adversarial Evaluation Engine (`q5_evaluator.py`).

Evaluates Baseline ONNX vs Candidate ONNX vs Hybrid DTW+ONNX Fusion on strict
signer-independent holdout across ALL required axes:
- Zero-leakage proof (signer_id & video_id disjointness + nearest-neighbor audit)
- Gate 1: Signer-Independent Observer & OV5647 POV45 (+ POV30 / POV60) Top-1/Top-3/Top-5/F1/ECE
- Gate 2: Overfitting & Generalization Gap (Train vs Val vs Test)
- Gate 3 / Hand & Angle Fidelity >= 90%
- Q5 Adversarial Suite:
  * Per-class Confusion Matrix + top confused pairs
  * Static Pose-Only accuracy
  * Left-Hand Mirror Invariance (accuracy + agreement)
  * Scale 0.5x - 2.0x Invariance (accuracy + agreement)
  * Landmark Noise +-5% and +-8% Robustness (accuracy + agreement)
  * FP32 <-> INT8 cosine parity >= 0.999, size <= 3.0 MB, CPU latency < 14.5 ms
  * Honest BLOCKED_BY_DATA report for classes lacking >=3 independent signers
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

from src.khkt_signcam.ml.finetune_online_vsl import (
    _assert_zero_leakage,
    _compute_nn_leakage_audit,
    _compute_per_signer_metrics,
    compute_gate1_report,
    compute_gate2_report,
)
from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import (
    FusionParams,
    GeometryDtwMatcher,
    WeightedDtwOnnxFusion,
)
from src.khkt_signcam.pipeline.s05_train.trainer import load_verified_splits

from .invariance import build_q5_perturbation_suite
from .metrics import (
    benchmark_onnx_parity_and_latency,
    compute_confusion_matrix_report,
    compute_prediction_agreement,
    enrich_metrics_with_ece,
    evaluate_hand_angle_fidelity,
    identify_blocked_by_data_classes,
    predict_onnx_logits,
)


def _evaluate_model_full_suite(
    onnx_path: Path,
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    y_va: np.ndarray,
    x_te: np.ndarray,
    x_te_pov45: np.ndarray,
    x_te_pov30: np.ndarray,
    x_te_pov60: np.ndarray,
    y_te: np.ndarray,
    s_te: np.ndarray,
    label_names: List[str],
    q5_suite: Dict[str, np.ndarray],
    dtw_matcher: Optional[GeometryDtwMatcher] = None,
    fusion: Optional[WeightedDtwOnnxFusion] = None,
) -> Dict[str, Any]:
    def _infer(seqs: np.ndarray) -> np.ndarray:
        logits = predict_onnx_logits(onnx_path, seqs)
        if dtw_matcher is not None and fusion is not None:
            dtw_logits = dtw_matcher.score_logits(seqs)
            return fusion.fuse_logits(logits, dtw_logits)
        return logits

    tr_obs_l = _infer(x_tr)
    va_obs_l = _infer(x_va)
    te_obs_l = _infer(x_te)
    va_pov_l = _infer(x_va_pov45)
    te_pov45_l = _infer(x_te_pov45)
    te_pov30_l = _infer(x_te_pov30)
    te_pov60_l = _infer(x_te_pov60)

    vt_obs_l = np.concatenate([va_obs_l, te_obs_l], axis=0)
    vt_pov_l = np.concatenate([va_pov_l, te_pov45_l], axis=0)
    vt_y = np.concatenate([y_va, y_te], axis=0)

    # Evaluate Q5 adversarial perturbations on unseen test set
    pert_results: Dict[str, Any] = {}
    for pname, pseqs in q5_suite.items():
        plogits = _infer(pseqs)
        pert_results[pname] = {
            **enrich_metrics_with_ece(plogits, y_te),
            **compute_prediction_agreement(te_obs_l, plogits),
        }

    # Also compute clean invariance summary across all scales & noise levels
    scale_keys = [k for k in pert_results if k.startswith("scale_")]
    noise_keys = [k for k in pert_results if k.startswith("noise_")]
    invariance_summary = {
        "static_pose_only_top1_pct": pert_results["static_pose_only"]["top1_accuracy"],
        "static_pose_only_top5_pct": pert_results["static_pose_only"]["top5_accuracy"],
        "left_hand_mirror_top1_pct": pert_results["left_hand_mirrored"]["top1_accuracy"],
        "left_hand_mirror_consistency_pct": pert_results["left_hand_mirrored"]["argmax_consistency_pct"],
        "scale_05x_20x_mean_top1_pct": round(
            float(np.mean([pert_results[k]["top1_accuracy"] for k in scale_keys])), 2
        ) if scale_keys else 0.0,
        "scale_05x_20x_mean_consistency_pct": round(
            float(np.mean([pert_results[k]["argmax_consistency_pct"] for k in scale_keys])), 2
        ) if scale_keys else 0.0,
        "noise_5_8pct_mean_top1_pct": round(
            float(np.mean([pert_results[k]["top1_accuracy"] for k in noise_keys])), 2
        ) if noise_keys else 0.0,
        "noise_5_8pct_mean_consistency_pct": round(
            float(np.mean([pert_results[k]["argmax_consistency_pct"] for k in noise_keys])), 2
        ) if noise_keys else 0.0,
    }

    cm_obs = compute_confusion_matrix_report(te_obs_l, y_te, label_names)
    cm_pov = compute_confusion_matrix_report(te_pov45_l, y_te, label_names)

    return {
        "train_observer": enrich_metrics_with_ece(tr_obs_l, y_tr),
        "val_observer": enrich_metrics_with_ece(va_obs_l, y_va),
        "test_observer": enrich_metrics_with_ece(te_obs_l, y_te),
        "val_plus_test_observer": enrich_metrics_with_ece(vt_obs_l, vt_y),
        "val_pov45": enrich_metrics_with_ece(va_pov_l, y_va),
        "test_pov45": enrich_metrics_with_ece(te_pov45_l, y_te),
        "val_plus_test_pov45": enrich_metrics_with_ece(vt_pov_l, vt_y),
        "test_pov30": enrich_metrics_with_ece(te_pov30_l, y_te),
        "test_pov60": enrich_metrics_with_ece(te_pov60_l, y_te),
        "per_signer_test_observer": _compute_per_signer_metrics(te_obs_l, y_te, s_te),
        "per_signer_test_pov45": _compute_per_signer_metrics(te_pov45_l, y_te, s_te),
        "q5_perturbations": pert_results,
        "invariance_summary": invariance_summary,
        "confusion_matrix_test_observer": cm_obs,
        "confusion_matrix_test_pov45": cm_pov,
    }


def run_q5_adversarial_evaluation(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
    metadata_json: Path,
    baseline_fp32_onnx: Path,
    baseline_int8_onnx: Path,
    candidate_fp32_onnx: Path,
    candidate_int8_onnx: Path,
    report_out_json: Path,
    extra_train_npz: Optional[Path] = None,
    fusion_params: Optional[FusionParams] = None,
    canonicalize_single_left: bool = True,
    seed: int = 2026,
) -> Dict[str, Any]:
    """
    Run full Gate 1-3 + Q5 Adversarial Evaluation comparing Baseline vs Candidate ONNX
    vs Hybrid Geometry-DTW + Candidate ONNX on strict signer-independent holdout.
    """
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)
    nn_audit = _compute_nn_leakage_audit(str(train_npz), str(val_npz), str(test_npz))

    splits = load_verified_splits(
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=metadata_json,
        extra_train_npz=extra_train_npz,
    )
    x_tr, y_tr, s_tr = splits["x_tr"], splits["y_tr"], splits["s_tr"]
    x_va, y_va, s_va = splits["x_va"], splits["y_va"], splits["s_va"]
    x_te, y_te, s_te = splits["x_te"], splits["y_te"], splits["s_te"]
    label_names = splits["labels_list"]
    num_classes = int(splits["num_classes"])

    # Deterministic POV projections (prefer verified pre-computed OV5647 POV45 if supplied by s02_geometry)
    x_tr_pov45 = splits["tr_pov45"] if splits.get("tr_pov45") is not None else build_pov_eval_array(x_tr, pitch_deg=45.0)
    x_va_pov45 = splits["va_pov45"] if splits.get("va_pov45") is not None else build_pov_eval_array(x_va, pitch_deg=45.0)
    x_te_pov45 = splits["te_pov45"] if splits.get("te_pov45") is not None else build_pov_eval_array(x_te, pitch_deg=45.0)
    x_te_pov30 = build_pov_eval_array(x_te, pitch_deg=30.0)
    x_te_pov60 = build_pov_eval_array(x_te, pitch_deg=60.0)

    # Deterministic Q5 adversarial perturbation suite on unseen test set
    q5_suite = build_q5_perturbation_suite(x_te, seed=seed)

    # 1. Hand / Angle Geometry Fidelity check (>= 90%) on all holdout splits
    hand_fidelity = evaluate_hand_angle_fidelity(np.concatenate([x_tr, x_va, x_te], axis=0), min_fidelity_pct=90.0)

    # 2. Baseline INT8 Evaluation
    baseline_eval = _evaluate_model_full_suite(
        onnx_path=baseline_int8_onnx,
        x_tr=x_tr, y_tr=y_tr,
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60,
        y_te=y_te, s_te=s_te,
        label_names=label_names,
        q5_suite=q5_suite,
    )

    # 3. Candidate INT8 Evaluation (standalone ONNX)
    candidate_eval = _evaluate_model_full_suite(
        onnx_path=candidate_int8_onnx,
        x_tr=x_tr, y_tr=y_tr,
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60,
        y_te=y_te, s_te=s_te,
        label_names=label_names,
        q5_suite=q5_suite,
    )

    # 4. Hybrid Train-Only Geometry-DTW + Candidate ONNX Evaluation (fusion weights fitted STRICTLY on val)
    dtw_matcher = GeometryDtwMatcher(
        num_classes=num_classes,
        canonicalize_single_left=canonicalize_single_left,
    ).fit(
        np.concatenate([x_tr, x_tr_pov45], axis=0),
        np.concatenate([y_tr, y_tr], axis=0),
    )
    fusion = WeightedDtwOnnxFusion(params=fusion_params)
    if fusion_params is None:
        val_onnx_obs = predict_onnx_logits(candidate_int8_onnx, x_va)
        val_onnx_pov = predict_onnx_logits(candidate_int8_onnx, x_va_pov45)
        val_dtw_obs = dtw_matcher.score_logits(x_va)
        val_dtw_pov = dtw_matcher.score_logits(x_va_pov45)
        fusion.fit(
            np.concatenate([val_onnx_obs, val_onnx_pov], axis=0),
            np.concatenate([val_dtw_obs, val_dtw_pov], axis=0),
            np.concatenate([y_va, y_va], axis=0),
        )

    hybrid_eval = _evaluate_model_full_suite(
        onnx_path=candidate_int8_onnx,
        x_tr=x_tr, y_tr=y_tr,
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60,
        y_te=y_te, s_te=s_te,
        label_names=label_names,
        q5_suite=q5_suite,
        dtw_matcher=dtw_matcher,
        fusion=fusion,
    )

    # 5. Closed-set train-prototype + perturbation sanity benchmark (clearly labeled separate from unseen-signer holdout!)
    tr_static = build_q5_perturbation_suite(x_tr, scales=(0.5, 2.0), noise_stds=(0.05, 0.08), seed=seed)
    closed_set_checks: Dict[str, Any] = {
        "protocol": "closed_set_seen_signers_with_unseen_perturbations",
        "observer_clean": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, x_tr), y_tr),
        "pov45_projected": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, x_tr_pov45), y_tr),
        "static_pose_only": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["static_pose_only"]), y_tr),
        "left_hand_mirrored": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["left_hand_mirrored"]), y_tr),
        "scale_05x": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["scale_0.50x"]), y_tr),
        "scale_20x": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["scale_2.00x"]), y_tr),
        "noise_pm5pct": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["noise_pm5pct"]), y_tr),
        "noise_pm8pct": enrich_metrics_with_ece(predict_onnx_logits(candidate_int8_onnx, tr_static["noise_pm8pct"]), y_tr),
    }

    # 6. ONNX FP32 <-> INT8 Parity, Model Size & CPU Latency
    parity_inputs = np.concatenate([x_te, x_te_pov45], axis=0)
    baseline_hw = benchmark_onnx_parity_and_latency(baseline_fp32_onnx, baseline_int8_onnx, parity_inputs)
    candidate_hw = benchmark_onnx_parity_and_latency(candidate_fp32_onnx, candidate_int8_onnx, parity_inputs)

    # 7. Gate 1 & Gate 2 reports
    train_signers = sorted(set(s_tr.tolist()))
    val_signers = sorted(set(s_va.tolist()))
    test_signers = sorted(set(s_te.tolist()))

    gate1_obs = compute_gate1_report(
        before_test_metrics=baseline_eval["test_observer"],
        after_test_metrics=candidate_eval["test_observer"],
        per_signer_test=candidate_eval["per_signer_test_observer"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate1_pov45 = compute_gate1_report(
        before_test_metrics=baseline_eval["test_pov45"],
        after_test_metrics=candidate_eval["test_pov45"],
        per_signer_test=candidate_eval["per_signer_test_pov45"],
        train_signers=train_signers,
        val_signers=val_signers,
        test_signers=test_signers,
    )
    gate2_obs = compute_gate2_report(
        train_metrics=candidate_eval["train_observer"],
        val_metrics=candidate_eval["val_observer"],
        test_metrics=candidate_eval["test_observer"],
    )

    # 8. Honest BLOCKED_BY_DATA Diagnostics
    blocked_report = identify_blocked_by_data_classes(
        metadata=splits["meta"],
        per_class_obs=candidate_eval["confusion_matrix_test_observer"]["per_class"],
        per_class_pov=candidate_eval["confusion_matrix_test_pov45"]["per_class"],
        min_signers_required=3,
        target_accuracy_pct=90.0,
    )

    report: Dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "protocol": "strict_signer_and_video_disjoint",
        "zero_leakage_verified": True,
        "nn_leakage_audit": nn_audit,
        "dataset_summary": {
            "num_classes": num_classes,
            "train_samples": int(len(y_tr)),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
            "extra_train_samples_added": int(splits["extra_added"]),
            "train_signers": train_signers,
            "val_signers": val_signers,
            "test_signers": test_signers,
        },
        "hand_angle_fidelity_gate": hand_fidelity,
        "onnx_hardware_gate": {
            "baseline": baseline_hw,
            "candidate": candidate_hw,
        },
        "gate1_observer": gate1_obs,
        "gate1_pov45": gate1_pov45,
        "gate2_observer": gate2_obs,
        "baseline_int8": baseline_eval,
        "candidate_int8": candidate_eval,
        "candidate_hybrid_dtw_onnx": {
            "fusion_params": fusion.params.to_dict(),
            **hybrid_eval,
        },
        "closed_set_invariance_benchmark": closed_set_checks,
        "blocked_by_data": blocked_report,
    }

    report_out_json.parent.mkdir(parents=True, exist_ok=True)
    report_out_json.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report
