"""
Reproducible Phase 2 Verified Training, Ensemble & Q5 Evaluation Suite.

Strict ML discipline:
- Trains strictly on `data/pipeline/verified/verified_train.npz` (zero leakage verified).
- Tunes checkpoints, temperature calibration, DTW+ONNX fusion weights, and architecture/ensemble
  selection STRICTLY on `verified_val.npz` — NEVER peeks at `verified_test.npz` during selection.
- Evaluates the selected candidate against baseline on frozen `verified_test.npz` via Q5 Adversarial Engine.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict, List

from src.khkt_signcam.pipeline.s05_train.config import ExperimentConfig
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import FusionParams
from src.khkt_signcam.pipeline.s05_train.trainer import (
    build_and_export_ensemble,
    run_training_experiment,
)
from src.khkt_signcam.pipeline.s06_eval_gates.promotion_gate import (
    check_promotion_eligibility,
)
from src.khkt_signcam.pipeline.s06_eval_gates.q5_evaluator import (
    run_q5_adversarial_evaluation,
)


def run_verified_phase2_suite(project_root: Path = Path(".")) -> Dict[str, Any]:
    root = Path(project_root).resolve()
    train_npz = root / "data/pipeline/verified/verified_train.npz"
    val_npz = root / "data/pipeline/verified/verified_val.npz"
    test_npz = root / "data/pipeline/verified/verified_test.npz"
    meta_json = root / "data/pipeline/verified/verified_metadata.json"
    exp_root = root / "data/pipeline/experiments"

    branch_configs = [
        ExperimentConfig(
            experiment_name="verified_geo_tcn_s42",
            train_npz=str(train_npz),
            val_npz=str(val_npz),
            test_npz=str(test_npz),
            metadata_json=str(meta_json),
            extra_train_npz=None,
            output_dir=str(exp_root),
            architecture="signnet_geo_tcn",
            hidden_dim=96,
            dropout=0.25,
            epochs=85,
            batch_size=32,
            repeats_per_epoch=10,
            lr=1.5e-3,
            weight_decay=2.5e-2,
            label_smoothing=0.10,
            seed=42,
            tags=("phase2", "verified", "tcn"),
        ),
        ExperimentConfig(
            experiment_name="verified_geo_tcn_s101",
            train_npz=str(train_npz),
            val_npz=str(val_npz),
            test_npz=str(test_npz),
            metadata_json=str(meta_json),
            extra_train_npz=None,
            output_dir=str(exp_root),
            architecture="signnet_geo_tcn",
            hidden_dim=96,
            dropout=0.28,
            epochs=85,
            batch_size=32,
            repeats_per_epoch=10,
            lr=1.4e-3,
            weight_decay=3.0e-2,
            label_smoothing=0.12,
            seed=101,
            tags=("phase2", "verified", "tcn"),
        ),
        ExperimentConfig(
            experiment_name="verified_geo_bigru_s202",
            train_npz=str(train_npz),
            val_npz=str(val_npz),
            test_npz=str(test_npz),
            metadata_json=str(meta_json),
            extra_train_npz=None,
            output_dir=str(exp_root),
            architecture="signnet_geo_bigru",
            hidden_dim=96,
            dropout=0.25,
            epochs=85,
            batch_size=32,
            repeats_per_epoch=10,
            lr=1.5e-3,
            weight_decay=2.5e-2,
            label_smoothing=0.10,
            seed=202,
            tags=("phase2", "verified", "bigru"),
        ),
    ]

    branch_results: List[Dict[str, Any]] = []
    ckpt_paths: List[Path] = []
    for cfg in branch_configs:
        print(f"=== Training {cfg.experiment_name} ({cfg.architecture}, seed={cfg.seed}) ===", flush=True)
        res = run_training_experiment(cfg, project_root=root)
        vo = res["best_val_snapshot"]["val_observer"]
        vp = res["best_val_snapshot"]["val_pov45"]
        vs = res["best_val_snapshot"]["val_static_pose"]
        print(
            f"  Best ep={res['best_epoch']} | ValObs={vo['top1_accuracy']}%/{vo['top5_accuracy']}% | "
            f"ValPOV45={vp['top1_accuracy']}%/{vp['top5_accuracy']}% | ValStatic={vs['top1_accuracy']}% | "
            f"INT8={res['int8_size_mb']}MB lat={res['onnx_bundle']['int8_latency_ms']}ms "
            f"cos={res['onnx_bundle']['int8_parity']['cosine_similarity']}",
            flush=True,
        )
        branch_results.append(res)
        ckpt_paths.append(Path(res["checkpoint_path"]))

    # Build 3-member single-ONNX ensemble (strictly val-calibrated)
    print("=== Building verified_geo_ensemble (TCN s42 + TCN s101 + BiGRU s202) ===", flush=True)
    ens_res = build_and_export_ensemble(
        checkpoint_paths=ckpt_paths,
        experiment_name="verified_geo_ensemble",
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=meta_json,
        output_dir=exp_root,
        extra_train_npz=None,
        weights=[0.40, 0.35, 0.25],
    )
    print(
        f"  Ensemble ValObs={ens_res['val_observer']['top1_accuracy']}%/{ens_res['val_observer']['top5_accuracy']}% | "
        f"ValPOV45={ens_res['val_pov45']['top1_accuracy']}%/{ens_res['val_pov45']['top5_accuracy']}% | "
        f"INT8={ens_res['int8_size_mb']}MB lat={ens_res['onnx_bundle']['int8_latency_ms']}ms "
        f"cos={ens_res['onnx_bundle']['int8_parity']['cosine_similarity']}",
        flush=True,
    )

    # Select best candidate STRICTLY by validation score (NEVER looking at test!)
    candidates: List[Dict[str, Any]] = []
    for res in branch_results:
        vo = res["best_val_snapshot"]["val_observer"]
        vp = res["best_val_snapshot"]["val_pov45"]
        val_score = 0.5 * vo["top1_accuracy"] + 0.5 * vp["top1_accuracy"] + 0.15 * (0.5 * vo["top5_accuracy"] + 0.5 * vp["top5_accuracy"]) - 2.0 * (0.5 * vo["loss"] + 0.5 * vp["loss"])
        candidates.append({"name": res["experiment_name"], "val_score": val_score, "bundle": res["onnx_bundle"], "fusion": res["fusion_params"]})

    ens_vo = ens_res["val_observer"]
    ens_vp = ens_res["val_pov45"]
    ens_val_score = 0.5 * ens_vo["top1_accuracy"] + 0.5 * ens_vp["top1_accuracy"] + 0.15 * (0.5 * ens_vo["top5_accuracy"] + 0.5 * ens_vp["top5_accuracy"]) - 2.0 * (0.5 * ens_vo["loss"] + 0.5 * ens_vp["loss"])
    candidates.append({"name": ens_res["experiment_name"], "val_score": ens_val_score, "bundle": ens_res["onnx_bundle"], "fusion": ens_res["fusion_params"]})

    candidates.sort(key=lambda c: -c["val_score"])
    selected = candidates[0]
    print(f"=== VAL-SELECTED CANDIDATE: {selected['name']} (val_score={selected['val_score']:.3f}) ===", flush=True)

    # Run official Q5 Adversarial Evaluation against CURRENT public model (strict apples-to-apples)
    fp = FusionParams(**selected["fusion"])
    q5_report = run_q5_adversarial_evaluation(
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=meta_json,
        baseline_fp32_onnx=root / "public/models/signnet_vsl_fp32.onnx",
        baseline_int8_onnx=root / "public/models/signnet_vsl_int8.onnx",
        candidate_fp32_onnx=Path(selected["bundle"]["fp32_path"]),
        candidate_int8_onnx=Path(selected["bundle"]["int8_path"]),
        report_out_json=exp_root / "q5_eval_report.json",
        extra_train_npz=None,
        fusion_params=fp,
    )

    eligible, checks = check_promotion_eligibility(q5_report, Path(selected["bundle"]["manifest_path"]))
    suite_summary = {
        "val_ranking": [{"name": c["name"], "val_score": round(c["val_score"], 3)} for c in candidates],
        "selected_candidate": selected["name"],
        "selected_bundle": selected["bundle"],
        "promotion_eligible": eligible,
        "promotion_checks": checks,
        "q5_report_path": str((exp_root / "q5_eval_report.json").as_posix()),
    }
    (exp_root / "phase2_suite_summary.json").write_text(json.dumps(suite_summary, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=== PHASE 2 SUITE SUMMARY ===", flush=True)
    print(json.dumps(suite_summary, ensure_ascii=False, indent=2), flush=True)
    return suite_summary


if __name__ == "__main__":
    run_verified_phase2_suite()
