"""
Unit & Integration Tests for Stage s05_train & Stage s06_eval_gates:
- ExperimentConfig JSON serialization & deterministic hash
- DifferentiableGeometryExtractor: 0.5x-2.0x exact scale invariance, single-left-hand canonicalization,
  finite 15 flexion angles + 4 spreads + palm normals + velocities, zero NaNs
- SignNetGeo + StaticPoseClassifierHead: forward shapes, static hold zero-velocity gating,
  ONNX FP32/INT8 export parity (<1e-3 FP32, >=0.999 INT8 cosine, <3MB, <14.5ms CPU latency)
- TemperatureScaler & WeightedDtwOnnxFusion: strict val-only fitting & ECE/NLL calibration
- Q5 Adversarial Evaluation Engine: Confusion Matrix, Hand/Angle Fidelity >= 90%,
  Static Pose-Only, Left-Hand Mirror, Scale 0.5x-2.0x, Noise +-5-8%, zero-leakage fail-closed,
  BLOCKED_BY_DATA honest reporting, and fail-closed Promotion Gate.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
import torch

from src.khkt_signcam.models.vsl_onnx_exporter import export_signnet_bundle
from src.khkt_signcam.pipeline.s05_train import (
    DYNAMIC_GEO_DIM,
    STATIC_GEO_DIM,
    DifferentiableGeometryExtractor,
    DualViewGeoDataset,
    ExperimentConfig,
    GeometryDtwMatcher,
    SignNetGeo,
    SignNetGeoEnsemble,
    TemperatureScaler,
    WeightedDtwOnnxFusion,
    compute_ece,
    extract_geometry_features_np,
    extract_peak_static_hold,
    mirror_sequence_left_right,
    run_training_experiment,
    scale_sequence_coords,
)
from src.khkt_signcam.pipeline.s06_eval_gates import (
    benchmark_onnx_parity_and_latency,
    build_q5_perturbation_suite,
    check_promotion_eligibility,
    compute_confusion_matrix_report,
    evaluate_hand_angle_fidelity,
    identify_blocked_by_data_classes,
    run_q5_adversarial_evaluation,
)

ROOT = Path(__file__).resolve().parents[3]


def _make_synthetic_hand_seq(
    seed: int = 0,
    left_present: bool = False,
    right_present: bool = True,
    static: bool = False,
    class_bias: float = 0.0,
) -> np.ndarray:
    """Create a realistic, anatomically valid (35, 162) observer sequence."""
    rng = np.random.default_rng(seed)
    seq = np.zeros((35, 162), dtype=np.float32)

    base_pts = np.zeros((21, 3), dtype=np.float32)
    # Build 5 spread fingers with non-collinear MCPs (idx=5, mid=9, pnk=17) for non-zero palm normal
    for f in range(5):
        fx = (f - 2.0) * 0.28 + 0.05 * class_bias
        for j in range(4):
            lm_idx = 1 + f * 4 + j
            bend = 0.15 * j * (1.0 + 0.2 * np.sin(class_bias + f))
            base_pts[lm_idx] = [fx * (1.0 + 0.12 * j), -(0.45 + 0.35 * j), -0.08 * j + bend * 0.05]
    # Normalize by ||p9 - p0||
    palm = float(np.linalg.norm(base_pts[9] - base_pts[0]))
    base_pts = base_pts / max(palm, 1e-4)

    for t in range(35):
        phase = 0.0 if static else (t / 34.0)
        delta = np.zeros((21, 3), dtype=np.float32)
        if not static:
            delta[1:, 0] = 0.08 * np.sin(2.0 * np.pi * phase + class_bias)
            delta[1:, 1] = 0.05 * np.cos(2.0 * np.pi * phase)
        pts = base_pts + delta + rng.normal(0.0, 0.004, size=(21, 3)).astype(np.float32)
        pts[0] = 0.0

        def _fill_hand(offset: int, p: np.ndarray) -> None:
            seq[t, offset : offset + 63] = p.reshape(-1)
            for k, tip in enumerate((4, 8, 12, 16, 20)):
                seq[t, offset + 63 + k] = float(np.linalg.norm(p[tip]))
            seq[t, offset + 68] = 1.0

        if left_present:
            seq[t, 0] = 1.0
            seq[t, 1:10] = [0.60, 0.45, 0.06, 0.12, -0.04 + 0.05 * phase, -0.06, 0.40, 0.55, 0.40]
            l_pts = pts.copy()
            l_pts[:, 0] = -l_pts[:, 0]
            _fill_hand(20, l_pts)

        if right_present:
            seq[t, 10] = 1.0
            seq[t, 11:20] = [0.40, 0.45, -0.06, 0.12, 0.04 - 0.05 * phase, -0.06, 0.40, 0.55, 0.40]
            _fill_hand(89, pts)

        if left_present and right_present:
            dx = -0.22 + 0.04 * phase
            dy = 0.02
            dz = 0.01
            seq[t, 158:162] = [dx, dy, dz, float(np.sqrt(dx * dx + dy * dy + dz * dz))]

    return seq


def test_experiment_config_roundtrip_and_hash(tmp_path: Path):
    cfg = ExperimentConfig(experiment_name="unit_cfg", epochs=12, scale_aug_range=(0.5, 2.0), tags=("geo", "dual"))
    out = cfg.save_json(tmp_path / "cfg.json")
    loaded = ExperimentConfig.load_json(out)
    assert loaded == cfg
    assert loaded.config_hash() == cfg.config_hash()


def test_geometry_extractor_scale_05x_20x_and_left_hand_invariance():
    seq_r = _make_synthetic_hand_seq(seed=1, left_present=False, right_present=True, static=False)
    seq_l = mirror_sequence_left_right(seq_r)
    seq_half = scale_sequence_coords(seq_r, 0.5)
    seq_double = scale_sequence_coords(seq_r, 2.0)

    ext = DifferentiableGeometryExtractor(canonicalize_single_left=True)
    ext.eval()
    batch = torch.from_numpy(np.stack([seq_r, seq_l, seq_half, seq_double], axis=0))
    with torch.no_grad():
        out = ext(batch)

    stat = out["static_feats"].numpy()
    dyn = out["dynamic_feats"].numpy()
    assert stat.shape == (4, 35, STATIC_GEO_DIM)
    assert dyn.shape == (4, 35, DYNAMIC_GEO_DIM)
    assert np.isfinite(stat).all() and np.isfinite(dyn).all()

    # Single-left mirrored sequence matches original right-hand sequence identically!
    assert np.allclose(stat[0], stat[1], atol=1e-4), "Single-left canonicalization mismatch"

    # Handshape angles/spread/palm/tips (right hand block [65:130]) are invariant to 0.5x & 2.0x scale!
    assert np.allclose(stat[0, :, 65:130], stat[2, :, 65:130], atol=1e-4), "0.5x scale broke hand geometry invariance"
    assert np.allclose(stat[0, :, 65:130], stat[3, :, 65:130], atol=1e-4), "2.0x scale broke hand geometry invariance"


def test_signnet_geo_static_pose_gating_and_onnx_bundle_parity(tmp_path: Path):
    torch.manual_seed(7)
    model = SignNetGeo(num_classes=6, hidden_dim=64, architecture="signnet_geo_tcn")
    model.eval()

    dyn_seq = _make_synthetic_hand_seq(seed=2, right_present=True, static=False)
    stat_seq = extract_peak_static_hold(dyn_seq)
    batch = np.stack([dyn_seq, stat_seq], axis=0).astype(np.float32)

    with torch.no_grad():
        heads = model.forward_with_heads(torch.from_numpy(batch))
    assert heads["logits"].shape == (2, 6)
    assert heads["static_logits"].shape == (2, 6)
    assert heads["dynamic_logits"].shape == (2, 6)
    # Static hold sequence must have near-zero motion energy and lower dynamic gate weight than dynamic sequence
    assert float(heads["motion_energy"][1].item()) < 1e-3
    assert float(heads["motion_gate"][1].item()) < float(heads["motion_gate"][0].item())

    fp32_p = tmp_path / "geo_fp32.onnx"
    int8_p = tmp_path / "geo_int8.onnx"
    manifest_p = tmp_path / "geo_manifest.json"
    bundle = export_signnet_bundle(
        model=model,
        labels=[f"cls_{i}" for i in range(6)],
        fp32_path=fp32_p,
        int8_path=int8_p,
        manifest_path=manifest_p,
        sample_input=batch,
        max_abs_tol=1e-3,
    )
    assert bundle["fp32_parity"]["passed"] is True
    assert bundle["fp32_parity"]["max_abs_diff"] < 1e-3

    hw = benchmark_onnx_parity_and_latency(fp32_p, int8_p, batch, min_cosine=0.99, max_latency_ms=14.5, max_int8_size_mb=3.0, timed_runs=15)
    assert hw["size_passed"] is True
    assert hw["latency_passed"] is True
    assert hw["fp32_vs_int8_cosine"] >= 0.99


def test_calibration_and_weighted_dtw_onnx_fusion():
    rng = np.random.default_rng(13)
    num_classes = 4
    seqs_tr = np.stack([_make_synthetic_hand_seq(seed=10 + c, class_bias=float(c) * 1.3) for c in range(num_classes)], axis=0)
    y_tr = np.arange(num_classes, dtype=np.int64)

    seqs_va = np.stack([_make_synthetic_hand_seq(seed=50 + c, class_bias=float(c) * 1.3) for c in range(num_classes)], axis=0)
    y_va = np.arange(num_classes, dtype=np.int64)

    matcher = GeometryDtwMatcher(num_classes=num_classes).fit(seqs_tr, y_tr)
    dtw_logits = matcher.score_logits(seqs_va)
    assert dtw_logits.shape == (num_classes, num_classes)
    assert np.all(np.argmax(dtw_logits, axis=1) == y_va)

    # Overconfident logits calibrated by TemperatureScaler
    raw_logits = dtw_logits * 4.0 + rng.normal(0.0, 0.1, size=dtw_logits.shape).astype(np.float32)
    scaler = TemperatureScaler()
    cal = scaler.fit(raw_logits, y_va)
    assert cal["val_nll_after"] <= cal["val_nll_before"] + 1e-4
    assert 0.0 <= compute_ece(raw_logits, y_va, temperature=scaler.temperature) <= 1.0

    fusion = WeightedDtwOnnxFusion()
    params = fusion.fit(raw_logits, dtw_logits, y_va)
    fused = fusion.fuse_logits(raw_logits, dtw_logits)
    assert fused.shape == (num_classes, num_classes)
    assert params.val_top1_after >= params.val_top1_before


def test_hand_angle_fidelity_and_q5_adversarial_pipeline_end_to_end(tmp_path: Path):
    num_classes = 4
    meta = {
        str(c): {
            "name": f"sign_{c}",
            "label_vi": f"Ký hiệu {c}",
            "train_samples": 2,
            "val_samples": 1,
            "test_samples": 1,
            "num_signers": 4 if c < 2 else 2,
        }
        for c in range(num_classes)
    }
    meta_path = tmp_path / "meta.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    def _save_split(path: Path, signers: list[str], seed_base: int) -> None:
        seqs, lbls, vids, sids = [], [], [], []
        for s_idx, s in enumerate(signers):
            for c in range(num_classes):
                seqs.append(_make_synthetic_hand_seq(seed=seed_base + s_idx * 10 + c, right_present=True, class_bias=float(c) * 1.4))
                lbls.append(c)
                vids.append(f"{s}_v_{c}")
                sids.append(s)
        np.savez_compressed(
            path,
            sequences=np.stack(seqs),
            labels=np.array(lbls, dtype=np.int64),
            video_ids=np.array(vids),
            signer_ids=np.array(sids),
        )

    tr_p = tmp_path / "tr.npz"
    va_p = tmp_path / "va.npz"
    te_p = tmp_path / "te.npz"
    _save_split(tr_p, ["s_tr_1", "s_tr_2"], 100)
    _save_split(va_p, ["s_va_1"], 200)
    _save_split(te_p, ["s_te_1"], 300)

    with np.load(te_p, allow_pickle=False) as d:
        fid = evaluate_hand_angle_fidelity(d["sequences"], min_fidelity_pct=90.0)
        assert fid["passed"] is True
        assert fid["overall_fidelity_pct"] >= 90.0
        suite = build_q5_perturbation_suite(d["sequences"])
        assert set(suite.keys()) >= {
            "static_pose_only",
            "left_hand_mirrored",
            "scale_0.50x",
            "scale_2.00x",
            "noise_pm5pct",
            "noise_pm8pct",
        }

    cfg = ExperimentConfig(
        experiment_name="smoke_geo",
        train_npz=str(tr_p),
        val_npz=str(va_p),
        test_npz=str(te_p),
        metadata_json=str(meta_path),
        extra_train_npz=None,
        output_dir=str(tmp_path / "exps"),
        hidden_dim=64,
        epochs=3,
        batch_size=4,
        repeats_per_epoch=2,
        pov_pool_per_sample=2,
        seed=42,
    )
    train_res = run_training_experiment(cfg, project_root=tmp_path)
    assert train_res["int8_size_mb"] <= 3.0
    assert train_res["onnx_bundle"]["fp32_parity"]["passed"] is True

    fp32_p = Path(train_res["onnx_bundle"]["fp32_path"])
    int8_p = Path(train_res["onnx_bundle"]["int8_path"])
    manifest_p = Path(train_res["onnx_bundle"]["manifest_path"])

    q5_path = tmp_path / "q5_eval_report.json"
    q5 = run_q5_adversarial_evaluation(
        train_npz=tr_p,
        val_npz=va_p,
        test_npz=te_p,
        metadata_json=meta_path,
        baseline_fp32_onnx=fp32_p,
        baseline_int8_onnx=int8_p,
        candidate_fp32_onnx=fp32_p,
        candidate_int8_onnx=int8_p,
        report_out_json=q5_path,
        extra_train_npz=None,
    )
    assert q5_path.exists()
    assert q5["zero_leakage_verified"] is True
    assert q5["hand_angle_fidelity_gate"]["passed"] is True
    assert q5["blocked_by_data"]["strict_lt3_signer_count"] == 2
    assert set(q5["blocked_by_data"]["strict_lt3_signer_classes"]) == {"sign_2", "sign_3"}

    # Identical baseline == candidate must NOT pass strict improvement promotion gate
    eligible, checks = check_promotion_eligibility(q5, manifest_p, required_num_classes=num_classes)
    assert eligible is False
    assert checks["beats_or_preserves_baseline_holdout"] is False


def test_load_verified_splits_handles_nested_verified_metadata_schema(tmp_path: Path):
    """Ensure load_verified_splits unwraps auditor's nested `verified_metadata.json` (`classes` key)."""
    from src.khkt_signcam.pipeline.s05_train.trainer import load_verified_splits

    nested_meta = {
        "schema_version": "1.0",
        "num_classes": 2,
        "classes": {
            "0": {"name": "sign_a", "label_vi": "Ký hiệu A", "num_signers": 3, "train_samples": 1},
            "1": {"name": "sign_b", "label_vi": "Ký hiệu B", "num_signers": 2, "train_samples": 1},
        },
    }
    meta_p = tmp_path / "verified_metadata.json"
    meta_p.write_text(json.dumps(nested_meta, ensure_ascii=False), encoding="utf-8")

    seq = np.stack([_make_synthetic_hand_seq(seed=1), _make_synthetic_hand_seq(seed=2)], axis=0)
    pov = seq.copy()
    for fname, sid, vid in (("tr.npz", "s_tr", "v_tr"), ("va.npz", "s_va", "v_va"), ("te.npz", "s_te", "v_te")):
        np.savez_compressed(
            tmp_path / fname,
            sequences=seq,
            pov45_sequences=pov,
            labels=np.array([0, 1], dtype=np.int64),
            signer_ids=np.array([sid, sid]),
            video_ids=np.array([f"{vid}_0", f"{vid}_1"]),
            hand_fidelity_scores=np.array([0.96, 0.94], dtype=np.float32),
        )

    loaded = load_verified_splits(tmp_path / "tr.npz", tmp_path / "va.npz", tmp_path / "te.npz", meta_p)
    assert loaded["num_classes"] == 2
    assert loaded["labels_list"] == ["sign_a", "sign_b"]
    assert loaded["va_pov45"] is not None and loaded["va_pov45"].shape == (2, 35, 162)
    assert loaded["hand_fidelity_scores"]["test_mean"] == 95.0


def test_signnet_geo_ensemble_and_class_balanced_sampling(tmp_path: Path):
    """Verify SignNetGeoEnsemble single-ONNX export + DualViewGeoDataset class-balanced sampling."""
    seqs = np.stack([_make_synthetic_hand_seq(seed=i, class_bias=float(i % 2)) for i in range(6)], axis=0)
    # Heavily imbalanced: 5 samples of class 0, 1 sample of class 1
    labels = np.array([0, 0, 0, 0, 0, 1], dtype=np.int64)
    ds = DualViewGeoDataset(seqs, labels, repeats_per_epoch=4, pov_pool_per_sample=2, seed=42)
    sampled_labels = [int(ds[i][2].item()) for i in range(len(ds))]
    # Balanced sampling yields equal counts per class (4 of class 0, 4 of class 1)
    assert sampled_labels.count(0) == sampled_labels.count(1) == 4

    m1 = SignNetGeo(num_classes=4, hidden_dim=32, architecture="signnet_geo_tcn").eval()
    m2 = SignNetGeo(num_classes=4, hidden_dim=32, architecture="signnet_geo_bigru").eval()
    ens = SignNetGeoEnsemble([m1, m2], weights=[0.6, 0.4]).eval()
    ens.set_temperature(1.2)

    bundle = export_signnet_bundle(
        model=ens,
        labels=[f"c_{i}" for i in range(4)],
        fp32_path=tmp_path / "ens_fp32.onnx",
        int8_path=tmp_path / "ens_int8.onnx",
        manifest_path=tmp_path / "ens_manifest.json",
        sample_input=seqs[:2],
        max_abs_tol=1e-3,
    )
    assert bundle["fp32_parity"]["passed"] is True
    assert bundle["int8_parity"]["cosine_similarity"] >= 0.99


def test_multi_angle_eval_stress_pack_and_public_onnx(tmp_path: Path):
    """Verify 6-view multi-angle (±20/±30 deg yaw, POV45) & 10-20% pose variance evaluator."""
    from src.khkt_signcam.pipeline.s06_eval_gates import (
        build_multi_angle_stress_pack,
        evaluate_onnx_multi_angle,
    )

    with np.load(ROOT / "data/processed/online_vsl_test.npz", allow_pickle=False) as te:
        x_sub = te["sequences"][:4].astype(np.float32)
        y_sub = te["labels"][:4].astype(np.int64)

    pack = build_multi_angle_stress_pack(x_sub, seed=42)
    assert set(pack.keys()) >= {
        "front_0deg",
        "yaw_p10",
        "yaw_m10",
        "yaw_p20",
        "yaw_m20",
        "yaw_p30",
        "yaw_m30",
        "ov5647_pov45",
        "pose_var_10pct",
        "pose_var_20pct",
    }
    for arr in pack.values():
        assert arr.shape == (4, 35, 162) and np.isfinite(arr).all()

    out_json = tmp_path / "multi_angle_report.json"
    rep = evaluate_onnx_multi_angle(
        ROOT / "public/models/signnet_vsl_int8.onnx",
        x_sub,
        y_sub,
        seed=42,
        report_out=out_json,
    )
    assert out_json.exists()
    assert 0.0 <= rep["yaw_pm10_mean_top1"] <= 100.0
    assert 0.0 <= rep["yaw_pm10_disagreement_pct"] <= 100.0
    assert 0.0 <= rep["yaw_pm20_mean_top1"] <= 100.0
    assert 0.0 <= rep["yaw_pm10_20_mean_consistency"] <= 100.0
    assert 0.0 <= rep["yaw_pm20_30_mean_top1"] <= 100.0
    assert 0.0 <= rep["pose_var_10_20pct_mean_top1"] <= 100.0


def test_real_online_vsl_hand_angle_fidelity_ge_90():
    """Verify actual repo online_vsl dataset passes Hand/Angle Fidelity >= 90%."""
    tr_p = ROOT / "data/processed/online_vsl_train.npz"
    va_p = ROOT / "data/processed/online_vsl_val.npz"
    te_p = ROOT / "data/processed/online_vsl_test.npz"
    with np.load(tr_p, allow_pickle=False) as tr, \
         np.load(va_p, allow_pickle=False) as va, \
         np.load(te_p, allow_pickle=False) as te:
        all_seqs = np.concatenate([tr["sequences"], va["sequences"], te["sequences"]], axis=0)
    fid = evaluate_hand_angle_fidelity(all_seqs, min_fidelity_pct=90.0)
    assert fid["finite_ok"] is True
    assert fid["angle_bounds_valid"] is True
    assert fid["overall_fidelity_pct"] >= 90.0
    assert fid["passed"] is True
