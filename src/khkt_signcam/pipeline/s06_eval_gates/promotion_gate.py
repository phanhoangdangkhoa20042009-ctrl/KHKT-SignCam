"""
Fail-Closed Promotion Gate for public/models/signnet_vsl_*.onnx & models/model_registry.json.

ONLY promotes a candidate ONNX bundle when ALL hard checks pass:
1. Strict zero-leakage verified (signer_id & video_id disjoint + 0 near-duplicates).
2. Candidate INT8 preserves or improves baseline on identical holdout test:
   - Test Observer Top-1 >= baseline Test Observer Top-1
   - Test POV45 Top-1 >= baseline Test POV45 Top-1
   - Val+Test combined Observer & POV45 do not regress beyond tolerance
3. FP32 <-> INT8 cosine parity >= 0.999
4. INT8 size <= 3.0 MB and CPU latency < 14.5 ms
5. Manifest schema preserves `numClasses=36`, `seqLen=35`, `featureDim=162`, `inputName="landmarks"`, `outputName="logits"`.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any, Dict, Tuple


def check_promotion_eligibility(
    q5_report: Dict[str, Any],
    candidate_manifest_path: Path,
    required_num_classes: int = 36,
) -> Tuple[bool, Dict[str, Any]]:
    """Evaluate all fail-closed promotion criteria without modifying any public file."""
    base = q5_report["baseline_int8"]
    cand = q5_report["candidate_int8"]
    hw = q5_report["onnx_hardware_gate"]["candidate"]
    fidelity = q5_report["hand_angle_fidelity_gate"]

    manifest = json.loads(Path(candidate_manifest_path).read_text(encoding="utf-8"))
    schema_ok = bool(
        manifest.get("inputName") == "landmarks"
        and manifest.get("outputName") == "logits"
        and int(manifest.get("seqLen", 0)) == 35
        and int(manifest.get("featureDim", 0)) == 162
        and int(manifest.get("numClasses", 0)) == required_num_classes
        and len(manifest.get("labels", [])) == required_num_classes
    )

    zero_leak = bool(q5_report.get("zero_leakage_verified", False))
    nn_splits = q5_report.get("nn_leakage_audit", {}).get("splits", {})
    zero_near_dups = all(int(v.get("near_duplicate_count", 1)) == 0 for v in nn_splits.values()) if nn_splits else False

    obs_top1_delta = round(cand["test_observer"]["top1_accuracy"] - base["test_observer"]["top1_accuracy"], 2)
    obs_top5_delta = round(cand["test_observer"]["top5_accuracy"] - base["test_observer"]["top5_accuracy"], 2)
    pov_top1_delta = round(cand["test_pov45"]["top1_accuracy"] - base["test_pov45"]["top1_accuracy"], 2)
    pov_top5_delta = round(cand["test_pov45"]["top5_accuracy"] - base["test_pov45"]["top5_accuracy"], 2)
    vt_obs_delta = round(cand["val_plus_test_observer"]["top1_accuracy"] - base["val_plus_test_observer"]["top1_accuracy"], 2)
    vt_pov_delta = round(cand["val_plus_test_pov45"]["top1_accuracy"] - base["val_plus_test_pov45"]["top1_accuracy"], 2)

    beats_or_preserves_test = bool(
        obs_top1_delta >= 0.0
        and pov_top1_delta >= 0.0
        and (obs_top1_delta > 0.0 or pov_top1_delta > 0.0 or obs_top5_delta > 0.0 or pov_top5_delta > 0.0)
        and vt_obs_delta >= -2.0
        and vt_pov_delta >= -2.0
    )

    hw_ok = bool(hw.get("passed", False))
    fp32_parity_ok = bool(manifest.get("fp32Parity", {}).get("passed", False))
    fidelity_ok = bool(fidelity.get("passed", False))

    checks = {
        "zero_leakage_verified": zero_leak and zero_near_dups,
        "schema_compatible": schema_ok,
        "hand_angle_fidelity_ok": fidelity_ok,
        "fp32_pytorch_parity_ok": fp32_parity_ok,
        "int8_cosine_ge_0999": bool(hw.get("cosine_passed", False)),
        "int8_size_le_3mb": bool(hw.get("size_passed", False)),
        "cpu_latency_lt_14_5ms": bool(hw.get("latency_passed", False)),
        "beats_or_preserves_baseline_holdout": beats_or_preserves_test,
        "deltas_pp": {
            "test_observer_top1": obs_top1_delta,
            "test_observer_top5": obs_top5_delta,
            "test_pov45_top1": pov_top1_delta,
            "test_pov45_top5": pov_top5_delta,
            "val_plus_test_observer_top1": vt_obs_delta,
            "val_plus_test_pov45_top1": vt_pov_delta,
        },
    }
    eligible = bool(
        checks["zero_leakage_verified"]
        and checks["schema_compatible"]
        and checks["hand_angle_fidelity_ok"]
        and checks["fp32_pytorch_parity_ok"]
        and hw_ok
        and checks["beats_or_preserves_baseline_holdout"]
    )
    checks["eligible"] = eligible
    return eligible, checks


def promote_candidate_to_public(
    q5_report: Dict[str, Any],
    candidate_fp32_onnx: Path,
    candidate_int8_onnx: Path,
    candidate_manifest_json: Path,
    public_fp32_onnx: Path,
    public_int8_onnx: Path,
    public_manifest_json: Path,
    model_registry_json: Path,
) -> Dict[str, Any]:
    """Promote candidate ONNX artifacts & update manifest + model_registry.json ONLY if all checks pass."""
    eligible, checks = check_promotion_eligibility(q5_report, candidate_manifest_json)
    if not eligible:
        return {"promoted": False, "checks": checks}

    shutil.copy2(candidate_fp32_onnx, public_fp32_onnx)
    shutil.copy2(candidate_int8_onnx, public_int8_onnx)

    manifest = json.loads(Path(candidate_manifest_json).read_text(encoding="utf-8"))
    cand = q5_report["candidate_int8"]
    hw = q5_report["onnx_hardware_gate"]["candidate"]
    g2 = q5_report["gate2_observer"]

    manifest["modelPath"] = "/models/signnet_vsl_int8.onnx"
    manifest["fp32ModelPath"] = "/models/signnet_vsl_fp32.onnx"
    manifest["fp32SizeBytes"] = int(public_fp32_onnx.stat().st_size)
    manifest["int8SizeBytes"] = int(public_int8_onnx.stat().st_size)
    manifest["int8LatencyMs"] = hw["int8_cpu_latency_mean_ms"]
    manifest["int8Consistency"] = {
        "cosine_similarity": hw["fp32_vs_int8_cosine"],
        "argmax_match_rate": hw["fp32_vs_int8_argmax_match_pct"],
        "max_abs_diff": hw["fp32_vs_int8_max_abs_diff"],
    }
    manifest["gate1After"] = cand["test_observer"]
    manifest["gate1AfterPov45"] = cand["test_pov45"]
    manifest["gate2Summary"] = {
        "train_val_acc_gap": g2["train_val_acc_gap"],
        "train_test_acc_gap": g2["train_test_acc_gap"],
        "overfitting_detected": g2["overfitting_detected"],
    }
    manifest["q5InvarianceSummary"] = cand["invariance_summary"]
    public_manifest_json.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # Update ONLY the `signnet_vsl_int8` entry in models/model_registry.json (preserve all other entries)
    if model_registry_json.exists():
        reg = json.loads(model_registry_json.read_text(encoding="utf-8"))
        for entry in reg.get("trainedModels", []):
            if entry.get("name") == "signnet_vsl_int8":
                entry["sizeBytes"] = int(public_int8_onnx.stat().st_size)
                entry["fp32SizeBytes"] = int(public_fp32_onnx.stat().st_size)
                entry["latencyMs"] = hw["int8_cpu_latency_mean_ms"]
                entry["int8CosineSimilarity"] = hw["fp32_vs_int8_cosine"]
                entry["fp32ParityMaxAbsDiff"] = manifest.get("fp32Parity", {}).get("max_abs_diff")
                obs = cand["test_observer"]
                pov = cand["test_pov45"]
                val_obs = cand["val_observer"]
                entry["testAccuracy"] = (
                    f"{obs['top1_accuracy']}% Obs Top-1 / {obs['top5_accuracy']}% Top-5 "
                    f"| {pov['top1_accuracy']}% POV45 Top-1 / {pov['top5_accuracy']}% Top-5 "
                    f"(strict unseen-signer holdout; Val Obs {val_obs['top1_accuracy']}%)"
                )
                entry["gate2OverfittingGap"] = (
                    f"train-val {g2['train_val_acc_gap']}% / train-test {g2['train_test_acc_gap']}% "
                    f"(overfitting_detected={str(g2['overfitting_detected']).lower()})"
                )
                break
        model_registry_json.write_text(json.dumps(reg, ensure_ascii=False, indent=2), encoding="utf-8")

    return {"promoted": True, "checks": checks}
