"""CLI runner for Stage s06_eval_gates Q5 Adversarial Evaluation & Promotion Check."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .promotion_gate import check_promotion_eligibility, promote_candidate_to_public
from .q5_evaluator import run_q5_adversarial_evaluation


def main() -> None:
    parser = argparse.ArgumentParser(description="Run Gate 1-3 + Q5 Adversarial Evaluation")
    parser.add_argument("--train-npz", default="data/processed/online_vsl_train.npz")
    parser.add_argument("--val-npz", default="data/processed/online_vsl_val.npz")
    parser.add_argument("--test-npz", default="data/processed/online_vsl_test.npz")
    parser.add_argument("--metadata", default="data/processed/online_vsl_metadata.json")
    parser.add_argument("--extra-train-npz", default="data/processed/web_lecture_extra_train.npz")
    parser.add_argument("--baseline-fp32", default="data/backups/signnet_vsl_fp32.onnx.bak")
    parser.add_argument("--baseline-int8", default="data/backups/signnet_vsl_int8.onnx.bak")
    parser.add_argument("--candidate-fp32", default="public/models/signnet_vsl_fp32.onnx")
    parser.add_argument("--candidate-int8", default="public/models/signnet_vsl_int8.onnx")
    parser.add_argument("--candidate-manifest", default="public/models/signnet_vsl_manifest.json")
    parser.add_argument("--report-out", default="data/pipeline/experiments/q5_eval_report.json")
    parser.add_argument("--promote-if-eligible", action="store_true")
    args = parser.parse_args()

    extra_p = Path(args.extra_train_npz) if args.extra_train_npz else None
    report = run_q5_adversarial_evaluation(
        train_npz=Path(args.train_npz),
        val_npz=Path(args.val_npz),
        test_npz=Path(args.test_npz),
        metadata_json=Path(args.metadata),
        baseline_fp32_onnx=Path(args.baseline_fp32),
        baseline_int8_onnx=Path(args.baseline_int8),
        candidate_fp32_onnx=Path(args.candidate_fp32),
        candidate_int8_onnx=Path(args.candidate_int8),
        report_out_json=Path(args.report_out),
        extra_train_npz=extra_p,
    )

    print("=== HAND/ANGLE FIDELITY GATE ===")
    print(json.dumps(report["hand_angle_fidelity_gate"], indent=2))
    print("=== ONNX HARDWARE GATE (CANDIDATE) ===")
    print(json.dumps(report["onnx_hardware_gate"]["candidate"], indent=2))
    for tag in ("baseline_int8", "candidate_int8", "candidate_hybrid_dtw_onnx"):
        d = report[tag]
        vo = d["val_observer"]
        to = d["test_observer"]
        tp = d["test_pov45"]
        inv = d["invariance_summary"]
        print(
            f"[{tag:26s}] ValObs={vo['top1_accuracy']:5.2f}% | "
            f"TestObs={to['top1_accuracy']:5.2f}%/{to['top5_accuracy']:5.2f}% (F1={to['present_classes_macro_f1']:5.2f}% ECE={to['ece']:.3f}) | "
            f"TestPOV45={tp['top1_accuracy']:5.2f}%/{tp['top5_accuracy']:5.2f}% | "
            f"Static={inv['static_pose_only_top1_pct']:5.2f}% LH_Con={inv['left_hand_mirror_consistency_pct']:5.2f}% "
            f"Scale_Con={inv['scale_05x_20x_mean_consistency_pct']:5.2f}% Noise_Con={inv['noise_5_8pct_mean_consistency_pct']:5.2f}%"
        )
    cs = {k: v["top1_accuracy"] for k, v in report["closed_set_invariance_benchmark"].items() if isinstance(v, dict)}
    print("=== CLOSED-SET PERTURBATION BENCHMARK ===", json.dumps(cs))
    print(
        f"=== BLOCKED_BY_DATA === lt3_signers={report['blocked_by_data']['strict_lt3_signer_count']}, "
        f"total_blocked={report['blocked_by_data']['blocked_by_data_count']}"
    )

    if args.promote_if_eligible:
        promo = promote_candidate_to_public(
            q5_report=report,
            candidate_fp32_onnx=Path(args.candidate_fp32),
            candidate_int8_onnx=Path(args.candidate_int8),
            candidate_manifest_json=Path(args.candidate_manifest),
            public_fp32_onnx=Path("public/models/signnet_vsl_fp32.onnx"),
            public_int8_onnx=Path("public/models/signnet_vsl_int8.onnx"),
            public_manifest_json=Path("public/models/signnet_vsl_manifest.json"),
            model_registry_json=Path("models/model_registry.json"),
        )
        print("=== PROMOTION RESULT ===", json.dumps(promo, indent=2))
    else:
        eligible, checks = check_promotion_eligibility(report, Path(args.candidate_manifest))
        print("=== PROMOTION ELIGIBILITY (DRY RUN) ===", json.dumps(checks, indent=2))


if __name__ == "__main__":
    main()
