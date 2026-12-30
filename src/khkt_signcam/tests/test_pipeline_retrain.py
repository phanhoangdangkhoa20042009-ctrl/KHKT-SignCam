"""
Unit & End-to-End Tests for Tier-3 Iterative Hard-Negative Re-Learning (`retrain_hardneg.py`):
- RetrainHardNegConfig roundtrip & deterministic hash
- Fail-closed zero-leakage & frozen val/test SHA-256 integrity checks
- HardNegativeMarginFocalLoss confusable-pair margin + embedding separation gradients
- Query Error Slices (val CM + static errors + train prototypes + Q3 audit) strictly without test
- HardNegativeDualViewDataset class-balanced error-weighted sampling & static-hold boost
- Confusion matrix deltas & per-class <90% root-cause classification
- Strict val-only candidate selection with hardware gate enforcement
- Full 3-round (Round A -> Query -> Round B -> Round C Ensemble + Distillation) end-to-end smoke test
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
import torch

from src.khkt_signcam.pipeline.s05_train.retrain_hardneg import (
    HardNegativeDualViewDataset,
    HardNegativeMarginFocalLoss,
    RetrainHardNegConfig,
    analyze_sub90_root_causes,
    compute_confusion_matrix_delta,
    precompute_pov_pool,
    query_error_slices,
    run_iterative_retrain_168,
    select_best_candidate_on_val,
    verify_frozen_splits_integrity,
)
from src.khkt_signcam.pipeline.s05_train.signnet_geo import SignNetGeo
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import compute_confusion_matrix_report


def _make_synthetic_hand_seq(
    seed: int = 0,
    left_present: bool = False,
    right_present: bool = True,
    static: bool = False,
    class_bias: float = 0.0,
) -> np.ndarray:
    """Anatomically valid (35, 162) observer sequence with distinct per-class geometry."""
    rng = np.random.default_rng(seed)
    seq = np.zeros((35, 162), dtype=np.float32)

    base_pts = np.zeros((21, 3), dtype=np.float32)
    for f in range(5):
        fx = (f - 2.0) * 0.28 + 0.08 * np.sin(class_bias + f)
        for j in range(4):
            lm_idx = 1 + f * 4 + j
            bend = 0.16 * j * (1.0 + 0.25 * np.cos(class_bias * 1.3 + f))
            base_pts[lm_idx] = [fx * (1.0 + 0.12 * j), -(0.45 + 0.35 * j), -0.08 * j + bend * 0.06]
    palm = float(np.linalg.norm(base_pts[9] - base_pts[0]))
    base_pts = base_pts / max(palm, 1e-4)

    for t in range(35):
        phase = 0.0 if static else (t / 34.0)
        delta = np.zeros((21, 3), dtype=np.float32)
        if not static:
            delta[1:, 0] = 0.09 * np.sin(2.0 * np.pi * phase + class_bias)
            delta[1:, 1] = 0.06 * np.cos(2.0 * np.pi * phase + 0.5 * class_bias)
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
            seq[t, 158:162] = [dx, 0.02, 0.01, float(np.sqrt(dx * dx + 0.0005))]

    return seq


def _write_synthetic_split(
    path: Path,
    signers: list[str],
    num_classes: int,
    seed_base: int,
    class_biases: list[float] | None = None,
) -> None:
    seqs, lbls, vids, sids = [], [], [], []
    biases = class_biases if class_biases is not None else [float(c) * 1.5 for c in range(num_classes)]
    for s_idx, sid in enumerate(signers):
        for c in range(num_classes):
            seqs.append(
                _make_synthetic_hand_seq(
                    seed=seed_base + s_idx * 100 + c,
                    right_present=True,
                    class_bias=biases[c],
                )
            )
            lbls.append(c)
            vids.append(f"{sid}_vid_{c}")
            sids.append(sid)
    np.savez_compressed(
        path,
        sequences=np.stack(seqs),
        labels=np.array(lbls, dtype=np.int64),
        video_ids=np.array(vids),
        signer_ids=np.array(sids),
    )


def test_retrain_config_roundtrip_and_hash(tmp_path: Path):
    cfg = RetrainHardNegConfig(
        experiment_name="unit_retrain",
        round_a_epochs=5,
        round_b_epochs=7,
        round_b_seeds=(11, 22),
        round_b_architectures=("signnet_geo_tcn", "signnet_geo_bigru"),
        pitch_range=(35.0, 55.0),
    )
    saved = cfg.save_json(tmp_path / "cfg.json")
    loaded = RetrainHardNegConfig.load_json(saved)
    assert loaded == cfg
    assert loaded.config_hash() == cfg.config_hash()


def test_verify_frozen_splits_integrity_rejects_leakage(tmp_path: Path):
    tr_p = tmp_path / "tr.npz"
    va_p = tmp_path / "va.npz"
    te_p = tmp_path / "te.npz"
    _write_synthetic_split(tr_p, ["s_tr_1", "s_tr_2"], num_classes=4, seed_base=1000)
    _write_synthetic_split(va_p, ["s_va_1"], num_classes=4, seed_base=2000)
    _write_synthetic_split(te_p, ["s_te_1"], num_classes=4, seed_base=3000)

    info = verify_frozen_splits_integrity(tr_p, va_p, te_p)
    assert info["zero_leakage_verified"] is True
    assert len(info["val_sha256"]) == 64
    assert len(info["test_sha256"]) == 64

    # Signer leakage must fail closed
    leaked_va = tmp_path / "va_leaked.npz"
    _write_synthetic_split(leaked_va, ["s_tr_1"], num_classes=4, seed_base=900)
    with pytest.raises(RuntimeError):
        verify_frozen_splits_integrity(tr_p, leaked_va, te_p)


def test_hard_negative_margin_focal_loss_penalizes_confusable_rivals():
    conf_mat = np.zeros((4, 4), dtype=np.float32)
    conf_mat[0, 1] = 1.0
    conf_mat[1, 0] = 1.0
    loss_fn = HardNegativeMarginFocalLoss(
        confusable_matrix=conf_mat,
        class_weights=np.array([1.2, 1.2, 0.8, 0.8], dtype=np.float32),
        focal_gamma=1.5,
        margin_loss_weight=0.5,
        confusable_margin=2.0,
        hardest_neg_margin=1.0,
        embedding_sep_weight=0.25,
    )

    targets = torch.tensor([0, 1, 2, 3], dtype=torch.long)
    # Case 1: confusable pair (0 vs 1) has close logits & close embeddings
    logits_confused = torch.tensor(
        [
            [2.0, 1.8, -1.0, -1.0],
            [1.8, 2.0, -1.0, -1.0],
            [-1.0, -1.0, 2.5, -1.0],
            [-1.0, -1.0, -1.0, 2.5],
        ],
        dtype=torch.float32,
        requires_grad=True,
    )
    emb_close = torch.tensor(
        [
            [1.0, 0.0, 0.0, 0.0],
            [0.95, 0.31, 0.0, 0.0],
            [0.0, 0.0, 1.0, 0.0],
            [0.0, 0.0, 0.0, 1.0],
        ],
        dtype=torch.float32,
        requires_grad=True,
    )
    loss_high = loss_fn(logits_confused, targets, emb_close)
    loss_high.backward()
    assert torch.isfinite(loss_high)
    assert logits_confused.grad is not None and torch.isfinite(logits_confused.grad).all()
    assert emb_close.grad is not None and torch.isfinite(emb_close.grad).all()

    # Case 2: well-separated logits & orthogonal embeddings -> strictly lower loss
    logits_sep = torch.tensor(
        [
            [4.0, -1.0, -1.0, -1.0],
            [-1.0, 4.0, -1.0, -1.0],
            [-1.0, -1.0, 4.0, -1.0],
            [-1.0, -1.0, -1.0, 4.0],
        ],
        dtype=torch.float32,
    )
    emb_sep = torch.eye(4, dtype=torch.float32)
    loss_low = loss_fn(logits_sep, targets, emb_sep)
    assert float(loss_low.item()) < float(loss_high.item())


def test_query_error_slices_and_dataset_boost(tmp_path: Path):
    num_classes = 4
    labels_list = ["can_khong", "phai_khong", "con_ga", "tam_biet"]
    # Make classes 0 and 1 geometrically close to trigger train prototype confusable pair
    biases = [0.5, 0.55, 2.5, 4.5]
    tr_p = tmp_path / "tr.npz"
    va_p = tmp_path / "va.npz"
    _write_synthetic_split(tr_p, ["s_tr_1"], num_classes=num_classes, seed_base=1, class_biases=biases)
    _write_synthetic_split(va_p, ["s_va_1"], num_classes=num_classes, seed_base=50, class_biases=biases)

    audit_json = tmp_path / "audit.json"
    audit_json.write_text(
        json.dumps(
            {
                "audit": {
                    "Q3": {
                        "top_10_closest_pairs": [
                            {
                                "class_a": "can_khong",
                                "class_b": "phai_khong",
                                "cosine_similarity": 0.978,
                                "confusable_flag": True,
                            }
                        ],
                        "known_confusable_pair_checks": [],
                    }
                }
            }
        ),
        encoding="utf-8",
    )

    with np.load(tr_p, allow_pickle=False) as tr, np.load(va_p, allow_pickle=False) as va:
        x_tr, y_tr = tr["sequences"], tr["labels"]
        x_va, y_va = va["sequences"], va["labels"]

    torch.manual_seed(0)
    model = SignNetGeo(num_classes=num_classes, hidden_dim=32, architecture="signnet_geo_tcn").eval()
    profile = query_error_slices(
        model=model,
        x_tr=x_tr,
        y_tr=y_tr,
        x_va=x_va,
        x_va_pov45=x_va,
        y_va=y_va,
        label_names=labels_list,
        device=torch.device("cpu"),
        audit_report_json=audit_json,
    )
    assert profile.confusable_matrix.shape == (num_classes, num_classes)
    assert profile.confusable_matrix[0, 1] > 0.5
    assert np.all(profile.class_sampling_weights >= 1.0)
    assert np.isclose(float(np.mean(profile.class_loss_weights)), 1.0, atol=1e-4)

    # Dataset uses class-balanced + boosted sampling cleanly
    pov_pool = precompute_pov_pool(x_tr, pitch_range=(35.0, 55.0), pov_pool_per_sample=2, seed=42)
    weights = np.array([1.75, 1.5, 1.0, 1.0], dtype=np.float32)
    ds = HardNegativeDualViewDataset(
        sequences=x_tr,
        labels=y_tr,
        pov_pool=pov_pool,
        repeats_per_epoch=4,
        static_error_classes=[0],
        class_sampling_weights=weights,
        seed=42,
    )
    sampled = [int(ds[i][2].item()) for i in range(len(ds))]
    assert sampled.count(0) > sampled.count(2)
    assert sampled.count(1) >= sampled.count(3)
    x_p, x_c, lbl = ds[0]
    assert x_p.shape == (35, 162) and x_c.shape == (35, 162)
    assert torch.isfinite(x_p).all() and torch.isfinite(x_c).all()


def test_confusion_matrix_delta_and_sub90_root_cause_analysis():
    names = ["can_khong", "phai_khong", "con_ga", "tam_biet"]
    y_true = np.array([0, 1, 2, 3], dtype=np.int64)
    # Before: class 0 misclassified as 1, class 2 misclassified as 3
    logits_before = np.array(
        [
            [0.1, 2.0, 0.0, 0.0],
            [0.0, 2.0, 0.0, 0.0],
            [0.0, 0.0, 0.1, 2.0],
            [0.0, 0.0, 0.0, 2.0],
        ],
        dtype=np.float32,
    )
    # After: class 0 fixed; class 2 still misclassified as 3
    logits_after = np.array(
        [
            [2.0, 0.1, 0.0, 0.0],
            [0.0, 2.0, 0.0, 0.0],
            [0.0, 0.0, 0.1, 2.0],
            [0.0, 0.0, 0.0, 2.0],
        ],
        dtype=np.float32,
    )
    cm_b = compute_confusion_matrix_report(logits_before, y_true, names)
    cm_a = compute_confusion_matrix_report(logits_after, y_true, names)
    delta = compute_confusion_matrix_delta(cm_b, cm_a)
    assert delta["total_errors_before"] == 2
    assert delta["total_errors_after"] == 1
    assert delta["resolved_confusions_count"] == 1
    assert delta["persistent_confusions_count"] == 1
    assert delta["improved_classes"][0]["class_name"] == "can_khong"

    # Root cause: class 0 (>=3 signers, 100%) OK; class 1 (sufficient data, 0% pov, high cos) -> CONFUSABLE_GEOMETRY;
    # class 2 (<3 signers, 0% obs) -> BLOCKED_BY_DATA; class 3 (sufficient data, 0% pov, low cos) -> ARCHITECTURE_OR_INVARIANCE
    meta = {
        "0": {"name": "can_khong", "label_vi": "cần không", "num_signers": 4, "train_samples": 4},
        "1": {"name": "phai_khong", "label_vi": "phải không", "num_signers": 4, "train_samples": 4},
        "2": {"name": "con_ga", "label_vi": "con gà", "num_signers": 2, "train_samples": 1},
        "3": {"name": "tam_biet", "label_vi": "tạm biệt", "num_signers": 4, "train_samples": 4},
    }
    y_tr = np.array([0, 0, 0, 0, 1, 1, 1, 1, 2, 3, 3, 3, 3], dtype=np.int64)
    s_tr = np.array(["s1", "s2", "s3", "s4", "s1", "s2", "s3", "s4", "s1", "s1", "s2", "s3", "s4"])
    per_cls_pov = [
        {"class_idx": 0, "name": "can_khong", "support": 1, "recall": 100.0},
        {"class_idx": 1, "name": "phai_khong", "support": 1, "recall": 0.0},
        {"class_idx": 2, "name": "con_ga", "support": 1, "recall": 0.0},
        {"class_idx": 3, "name": "tam_biet", "support": 1, "recall": 0.0},
    ]
    neighbors = {
        "phai_khong": {"nearest_class": "can_khong", "cosine_similarity": 0.96, "is_confusable": True},
        "tam_biet": {"nearest_class": "con_ga", "cosine_similarity": 0.62, "is_confusable": False},
    }
    rc = analyze_sub90_root_causes(
        metadata=meta,
        y_tr=y_tr,
        s_tr=s_tr,
        per_class_val_obs=cm_a["per_class"],
        per_class_test_obs=cm_a["per_class"],
        per_class_test_pov=per_cls_pov,
        cm_test_obs=cm_a,
        train_proto_neighbors=neighbors,
    )
    cause_by_name = {c["class_name"]: c["root_cause"] for c in rc["sub90_classes"]}
    assert cause_by_name["con_ga"] == "BLOCKED_BY_DATA"
    assert cause_by_name["phai_khong"] == "CONFUSABLE_GEOMETRY"
    assert cause_by_name["tam_biet"] == "ARCHITECTURE_OR_INVARIANCE"
    assert "can_khong" not in cause_by_name
    assert rc["official_q5_blocked_by_data"]["strict_lt3_signer_count"] == 1


def test_select_best_candidate_on_val_enforces_hw_gate():
    cands = [
        {
            "name": "too_big",
            "val_selection": {"joint_score": 95.0},
            "export": {"hardware_gate": {"passed": False}, "onnx_bundle": {"fp32_parity": {"passed": True}}},
        },
        {
            "name": "passing_best",
            "val_selection": {"joint_score": 82.5},
            "export": {"hardware_gate": {"passed": True}, "onnx_bundle": {"fp32_parity": {"passed": True}}},
        },
        {
            "name": "passing_lower",
            "val_selection": {"joint_score": 78.0},
            "export": {"hardware_gate": {"passed": True}, "onnx_bundle": {"fp32_parity": {"passed": True}}},
        },
    ]
    winner = select_best_candidate_on_val(cands)
    assert winner["name"] == "passing_best"


def test_iterative_retrain_168_end_to_end_smoke(tmp_path: Path):
    num_classes = 4
    meta = {
        "schema_version": "1.0",
        "num_classes": num_classes,
        "classes": {
            str(c): {
                "name": f"sign_{c}",
                "label_vi": f"Ký hiệu {c}",
                "train_samples": 2,
                "val_samples": 1,
                "test_samples": 1,
                "num_signers": 4 if c < 2 else 2,
            }
            for c in range(num_classes)
        },
    }
    meta_p = tmp_path / "verified_metadata.json"
    meta_p.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    tr_p = tmp_path / "verified_train.npz"
    va_p = tmp_path / "verified_val.npz"
    te_p = tmp_path / "verified_test.npz"
    _write_synthetic_split(tr_p, ["s_tr_1", "s_tr_2"], num_classes=num_classes, seed_base=1000)
    _write_synthetic_split(va_p, ["s_va_1"], num_classes=num_classes, seed_base=2000)
    _write_synthetic_split(te_p, ["s_te_1"], num_classes=num_classes, seed_base=3000)

    out_dir = tmp_path / "retrain_168"
    cfg = RetrainHardNegConfig(
        experiment_name="smoke_retrain_168",
        train_npz=str(tr_p),
        val_npz=str(va_p),
        test_npz=str(te_p),
        metadata_json=str(meta_p),
        extra_train_npz=None,
        audit_report_json=None,
        fallback_audit_report_json=None,
        baseline_fp32_onnx=str(tmp_path / "nonexistent_fp32.onnx"),
        baseline_int8_onnx=str(tmp_path / "nonexistent_int8.onnx"),
        output_dir=str(out_dir),
        hidden_dim=32,
        round_a_epochs=2,
        round_b_epochs=2,
        round_b_seeds=(42, 101),
        round_b_architectures=("signnet_geo_tcn", "signnet_geo_bigru"),
        distill_epochs=2,
        batch_size=4,
        repeats_per_epoch=2,
        pov_pool_per_sample=2,
        cpu_threads=4,
        min_int8_cosine=0.98,
    )
    summary = run_iterative_retrain_168(cfg, project_root=tmp_path)

    assert summary["integrity"]["zero_leakage_verified"] is True
    assert len(summary["val_ranking"]) == 5  # Round A + 2 Round B + Ensemble + Distilled
    assert Path(summary["selected_candidate"]["checkpoint_path"]).exists()
    assert Path(summary["selected_candidate"]["int8_path"]).exists()
    assert Path(summary["selected_candidate"]["fp32_path"]).exists()
    assert Path(summary["selected_candidate"]["manifest_path"]).exists()
    assert Path(summary["confusion_matrix_deltas_path"]).exists()
    assert Path(summary["per_class_sub90_root_cause_path"]).exists()
    assert (out_dir / "retrain_168_summary.json").exists()
    assert (out_dir / "round_a_error_slices_and_mining.json").exists()
    assert summary["selected_candidate"]["hardware_gate"]["size_passed"] is True
    assert summary["selected_candidate"]["hardware_gate"]["latency_passed"] is True
    assert summary["root_cause_summary"]["official_q5_blocked_by_data"]["strict_lt3_signer_count"] == 2
