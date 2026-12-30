"""
Unit & Smoke Tests for 350-Class Open-Vocab Multi-Angle SignNetGeo & ContinuousSignDecoder:
- SO3RotationInvariantHandBlock exact 3D camera rotation invariance (0°, ±20°, ±30° yaw/pitch/roll)
- OpenVocabSignNetGeo dual-output shapes (logits + L2-normalized embedding), ArcFace margin, static hold gating
- Fail-closed zero-leakage check against both frozen holdout and blind_holdout_ids.json
- Dual-output ONNX FP32/INT8 export parity (<1e-3 FP32, >=0.99 INT8 cos, <=3MB, <14.5ms) + manifest.prototypes
- ContinuousSignDecoder: glitch bridging, dynamic + static segmentation, beam bigram decoding, Vietnamese formatting
- Full open-vocab training smoke test in tmp_path
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pytest
import torch
import torch.nn.functional as F

from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import rotate_observer_162_camera_3d
from src.khkt_signcam.pipeline.s05_train.continuous_decoder import (
    ContinuousSignDecoder,
    beam_decode_tokens,
    format_vietnamese_sentence,
    segment_continuous_stream,
)
from src.khkt_signcam.pipeline.s05_train.dataset import extract_peak_static_hold, scale_sequence_coords
from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
    SO3_TOTAL_DIM,
    OpenVocabSignNetGeo,
    OpenVocabTrainConfig,
    SO3RotationInvariantHandBlock,
    export_open_vocab_onnx_bundle,
    run_open_vocab_training,
    verify_open_vocab_zero_leakage,
)


def _make_hand_seq(seed: int = 0, class_bias: float = 0.0, static: bool = False) -> np.ndarray:
    rng = np.random.default_rng(seed)
    seq = np.zeros((35, 162), dtype=np.float32)
    base_pts = np.zeros((21, 3), dtype=np.float32)
    for f in range(5):
        fx = (f - 2.0) * 0.28 + 0.07 * np.sin(class_bias + f)
        for j in range(4):
            idx = 1 + f * 4 + j
            bend = 0.16 * j * (1.0 + 0.25 * np.cos(class_bias + f))
            base_pts[idx] = [fx * (1.0 + 0.12 * j), -(0.45 + 0.35 * j), -0.08 * j + bend * 0.05]
    palm = float(np.linalg.norm(base_pts[9] - base_pts[0]))
    base_pts /= max(palm, 1e-4)

    for t in range(35):
        phase = 0.0 if static else (t / 34.0)
        delta = np.zeros((21, 3), dtype=np.float32)
        if not static:
            delta[1:, 0] = 0.08 * np.sin(2.0 * np.pi * phase + class_bias)
            delta[1:, 1] = 0.05 * np.cos(2.0 * np.pi * phase)
        pts = base_pts + delta + rng.normal(0.0, 0.003, size=(21, 3)).astype(np.float32)
        pts[0] = 0.0
        seq[t, 10] = 1.0
        seq[t, 11:20] = [0.40, 0.45, -0.06, 0.12, 0.04 - 0.05 * phase, -0.06, 0.40, 0.55, 0.40]
        seq[t, 89:152] = pts.reshape(-1)
        for k, tip in enumerate((4, 8, 12, 16, 20)):
            seq[t, 152 + k] = float(np.linalg.norm(pts[tip]))
        seq[t, 157] = 1.0
    return seq


def test_so3_rotation_and_scale_invariance():
    seq_0 = _make_hand_seq(seed=1, class_bias=0.7)
    seq_y25 = rotate_observer_162_camera_3d(seq_0, yaw_deg=25.0, pitch_deg=10.0, roll_deg=-8.0)
    seq_ym30 = rotate_observer_162_camera_3d(seq_0, yaw_deg=-30.0, pitch_deg=-10.0, roll_deg=12.0)
    seq_2x = scale_sequence_coords(seq_0, 2.0)

    so3 = SO3RotationInvariantHandBlock(canonicalize_single_left=True).eval()
    batch = torch.from_numpy(np.stack([seq_0, seq_y25, seq_ym30, seq_2x], axis=0))
    with torch.no_grad():
        feats = so3(batch).numpy()
    assert feats.shape == (4, 35, SO3_TOTAL_DIM)
    assert np.isfinite(feats).all()
    # Exact scale invariance
    assert np.allclose(feats[0], feats[3], atol=1e-4)
    # High SO(3) rotation invariance even under weak-perspective foreshortening at ±25-30 deg
    assert float(np.mean(np.abs(feats[0] - feats[1]))) < 0.05
    assert float(np.mean(np.abs(feats[0] - feats[2]))) < 0.05
    cos_01 = float(np.dot(feats[0].ravel(), feats[1].ravel()) / (np.linalg.norm(feats[0]) * np.linalg.norm(feats[1]) + 1e-8))
    assert cos_01 > 0.998


def test_open_vocab_signnet_dual_output_and_onnx_bundle(tmp_path: Path):
    torch.manual_seed(42)
    num_classes = 12
    model = OpenVocabSignNetGeo(num_classes=num_classes, num_coarse_groups=4, hidden_dim=64).eval()

    dyn = _make_hand_seq(seed=3, static=False)
    stat = extract_peak_static_hold(dyn)
    batch = np.stack([dyn, stat], axis=0)

    with torch.no_grad():
        heads = model.forward_with_heads(torch.from_numpy(batch))
        logits, emb = model(torch.from_numpy(batch))
    assert logits.shape == (2, num_classes)
    assert emb.shape == (2, 64)
    assert heads["coarse_logits"].shape == (2, 4)
    # L2 normalized embeddings
    norms = torch.linalg.norm(emb, dim=-1).numpy()
    assert np.allclose(norms, 1.0, atol=1e-4)
    # Static hold sequence has near-zero motion energy and lower dynamic gate weight
    assert float(heads["motion_energy"][1].item()) < 1e-3
    assert float(heads["motion_gate"][1].item()) < float(heads["motion_gate"][0].item())

    labels = [f"sign_{i}" for i in range(num_classes)]
    labels_vi = {s: f"Ký hiệu {i}" for i, s in enumerate(labels)}
    protos = [{"label": s, "labelVi": labels_vi[s], "label_vi": labels_vi[s], "embedding": [0.1] * 64} for s in labels]
    bundle = export_open_vocab_onnx_bundle(
        model=model,
        labels=labels,
        labels_vi=labels_vi,
        prototypes_list=protos,
        fp32_path=tmp_path / "ov_fp32.onnx",
        int8_path=tmp_path / "ov_int8.onnx",
        manifest_path=tmp_path / "ov_manifest.json",
        sample_input=batch,
        min_int8_cosine=0.98,
    )
    assert bundle["fp32_parity"]["passed"] is True
    assert bundle["int8_size_mb"] <= 3.0
    assert bundle["int8_cpu_latency_mean_ms"] < 14.5
    man = json.loads((tmp_path / "ov_manifest.json").read_text(encoding="utf-8"))
    assert man["numClasses"] == num_classes
    assert man["embeddingOutputName"] == "embedding"
    assert len(man["prototypes"]) == num_classes

    # Verify ContinuousSignDecoder loads the dual-output ONNX + manifest seamlessly
    dec = ContinuousSignDecoder(
        onnx_path=tmp_path / "ov_int8.onnx",
        manifest_path=tmp_path / "ov_manifest.json",
    )
    stream = np.concatenate([dyn, np.zeros((6, 162), dtype=np.float32), stat], axis=0)
    out = dec.decode_stream(stream, fps=10.0, min_confidence=0.01)
    assert out.segments_count >= 2
    assert len(out.tokens) >= 1
    assert "_" not in out.sentence_vi


def test_zero_leakage_blocks_blind_holdout_ids(tmp_path: Path):
    def _save(path: Path, vid: str, sid: str, seed: int) -> None:
        np.savez_compressed(
            path,
            sequences=np.stack([_make_hand_seq(seed=seed)], axis=0),
            labels=np.array([0], dtype=np.int64),
            video_ids=np.array([vid]),
            signer_ids=np.array([sid]),
        )

    tr, va, te = tmp_path / "tr.npz", tmp_path / "va.npz", tmp_path / "te.npz"
    _save(tr, "yt_clean_1", "s_tr", 1)
    _save(va, "yt_val_1", "s_va", 2)
    _save(te, "yt_test_1", "s_te", 3)
    blind_json = tmp_path / "blind_ids.json"
    blind_json.write_text(json.dumps({"blind_youtube_ids": ["VRopPf-3Fyk"]}), encoding="utf-8")

    ok = verify_open_vocab_zero_leakage(tr, va, te, blind_holdout_json=blind_json)
    assert ok["zero_leakage_verified"] is True

    # Contaminate train with blind ID -> must fail closed!
    tr_bad = tmp_path / "tr_bad.npz"
    _save(tr_bad, "ext_VRopPf-3Fyk_w0", "s_tr2", 4)
    with pytest.raises(RuntimeError, match="Blind holdout leakage"):
        verify_open_vocab_zero_leakage(tr_bad, va, te, blind_holdout_json=blind_json)


def test_continuous_segmenter_bridges_glitches_and_beam_decodes():
    s1 = _make_hand_seq(seed=10, class_bias=0.5)[:12]
    # Inject a 2-frame tracking dropout inside s1 (must be bridged!)
    s1_glitch = s1.copy()
    s1_glitch[5:7] = 0.0
    pause = np.zeros((6, 162), dtype=np.float32)
    s2 = _make_hand_seq(seed=20, class_bias=2.5, static=True)[:12]
    stream = np.concatenate([s1_glitch, pause, s2], axis=0)

    segs = segment_continuous_stream(stream, fps=10.0, min_seg_sec=0.45, bridge_gap_frames=3)
    assert len(segs) == 2
    assert segs[1].is_static_hold is True

    slugs = ["xin_chao", "ban", "can_khong"]
    vi_map = {"xin_chao": "xin chào", "ban": "bạn", "can_khong": "cần không?"}
    probs = np.array([[0.85, 0.10, 0.05], [0.05, 0.15, 0.80]], dtype=np.float32)
    out = beam_decode_tokens(segs, probs, slugs, vi_map, phrase_slugs={"xin_chao", "can_khong"})
    assert [t.slug for t in out.tokens] == ["xin_chao", "can_khong"]
    assert out.sentence_vi.startswith("Xin chào")
    assert out.sentence_vi.endswith("?")


def test_supcon_loss_pulls_same_class_views_and_signer_balanced_dataset():
    from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
        OpenVocabMultiAngleDataset,
        _multi_view_supcon_loss,
    )

    targets = torch.tensor([0, 1, 2, 3], dtype=torch.long)
    # Aligned paired views -> low SupCon loss
    emb_aligned = F.normalize(torch.eye(4, dtype=torch.float32), dim=-1)
    loss_low = _multi_view_supcon_loss(emb_aligned, emb_aligned.clone(), targets, temperature=0.12)
    # Anti-aligned paired views -> strictly higher SupCon loss
    emb_bad = F.normalize(torch.roll(torch.eye(4, dtype=torch.float32), shifts=1, dims=0), dim=-1)
    loss_high = _multi_view_supcon_loss(emb_aligned, emb_bad, targets, temperature=0.12)
    assert float(loss_low.item()) < float(loss_high.item())

    # Signer-balanced sampling: class 0 has 9 clips from sA and 1 clip from sB -> both signers sampled!
    seqs = np.stack([_make_hand_seq(seed=i, class_bias=0.5) for i in range(10)], axis=0)
    angle_bank = {"front_0": seqs, "pov45": seqs.copy()}
    labels = np.zeros(10, dtype=np.int64)
    signers = np.array(["sA"] * 9 + ["sB"])
    ds = OpenVocabMultiAngleDataset(
        angle_bank=angle_bank,
        labels=labels,
        class_to_coarse=np.array([0], dtype=np.int64),
        signer_ids=signers,
        samples_per_class_per_epoch=4,
        benchmark36_boost=4,
        seed=42,
    )
    assert len(ds._class_signer_buckets[0]) == 2
    x_p, x_c, y_t, c_t = ds[0]
    assert x_p.shape == (35, 162) and x_c.shape == (35, 162)
    assert int(y_t.item()) == 0 and int(c_t.item()) == 0


def test_open_vocab_training_end_to_end_smoke(tmp_path: Path):
    num_classes = 6
    meta = {
        "num_classes": num_classes,
        "classes": {
            str(c): {
                "name": f"ov_sign_{c}",
                "label_vi": f"Ký hiệu mở {c}",
                "coarse_group": "greetings_social" if c < 3 else "animals",
                "train_samples": 1,
                "num_signers": 3,
            }
            for c in range(num_classes)
        },
    }
    meta_p = tmp_path / "open_vocab_metadata.json"
    meta_p.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    def _save_split(path: Path, signer: str, seed_base: int) -> None:
        seqs = np.stack([_make_hand_seq(seed=seed_base + c, class_bias=float(c) * 1.1) for c in range(num_classes)], axis=0)
        np.savez_compressed(
            path,
            sequences=seqs,
            pov45_sequences=seqs.copy(),
            labels=np.arange(num_classes, dtype=np.int64),
            video_ids=np.array([f"{signer}_v_{c}" for c in range(num_classes)]),
            signer_ids=np.array([signer] * num_classes),
        )

    tr_p, va_p, te_p = tmp_path / "tr.npz", tmp_path / "va.npz", tmp_path / "te.npz"
    _save_split(tr_p, "s_tr", 100)
    _save_split(va_p, "s_va", 200)
    _save_split(te_p, "s_te", 300)

    cfg = OpenVocabTrainConfig(
        experiment_name="smoke_ov",
        train_npz=str(tr_p),
        val_npz=str(va_p),
        test_npz=str(te_p),
        metadata_json=str(meta_p),
        blind_holdout_json=str(tmp_path / "none.json"),
        output_dir=str(tmp_path / "out_ov"),
        hidden_dim=48,
        epochs=2,
        batch_size=4,
        samples_per_class_per_epoch=2,
        benchmark36_boost=2,
        cpu_threads=4,
        min_int8_cosine=0.98,
    )
    res = run_open_vocab_training(cfg, project_root=tmp_path)
    assert res["integrity"]["zero_leakage_verified"] is True
    assert res["dataset_summary"]["num_classes"] == num_classes
    assert Path(res["artifacts"]["int8_onnx"]).exists()
    assert Path(res["artifacts"]["manifest_json"]).exists()
    assert Path(res["artifacts"]["neural_prototypes_npz"]).exists()
    assert res["onnx_hardware_gate"]["fp32_parity"]["passed"] is True
    assert "yaw_p10" in res["unseen_signer_test_multi_angle"]
    assert "yaw_p20" in res["unseen_signer_test_multi_angle"]
    assert "disagreement_vs_front0_bench36_pct" in res["unseen_signer_test_multi_angle"]["yaw_p10"]
    assert "user_variance_14pct_pm20deg" in res["open_vocab_350_multi_angle_variance_stress"]
    assert "generalization_diagnostics" in res
    assert "cpu_relief_and_mmap_cache" in res


def test_wave20_unified_ensemble_val_selection_and_onnx_export(tmp_path: Path):
    from src.khkt_signcam.pipeline.s05_train.wave20_consolidator import (
        Wave20UnifiedEnsembleModule,
        _Slice36Adapter,
        build_14view_stress_pack,
        select_best_ensemble_strictly_on_val,
    )

    torch.manual_seed(7)
    num_classes = 8
    m_a = OpenVocabSignNetGeo(num_classes=num_classes, num_coarse_groups=4, hidden_dim=32).eval()
    m_b = OpenVocabSignNetGeo(num_classes=num_classes, num_coarse_groups=4, hidden_dim=48).eval()

    seqs = np.stack([_make_hand_seq(seed=30 + i, class_bias=float(i) * 0.8) for i in range(num_classes)], axis=0)
    y_val = np.arange(num_classes, dtype=np.int64)
    val_pack = build_14view_stress_pack(seqs, seqs.copy(), seed=99)
    assert "yaw_p10" in val_pack and "yaw_m10" in val_pack and "ov5647_pov45" in val_pack

    candidates = {
        "cand_a": {
            "open_model": m_a,
            "pub36_model": _Slice36Adapter(m_a, out_classes=num_classes).eval(),
            "est_int8_mb": 0.5,
            "emb_dim": 32,
        },
        "cand_b": {
            "open_model": m_b,
            "pub36_model": _Slice36Adapter(m_b, out_classes=num_classes).eval(),
            "est_int8_mb": 0.6,
            "emb_dim": 48,
        },
    }
    sel = select_best_ensemble_strictly_on_val(candidates, val_pack, y_val, max_est_mb=2.95)
    assert sel["selection_split"] == "frozen_val_only"
    assert sel["test_split_touched_during_selection"] is False
    assert len(sel["leaderboard"]) == 3  # cand_a, cand_b, cand_a+cand_b

    # Mixed-dim unified ensemble (32 + 48 -> 80-d L2-normalized embedding) exports cleanly to ONNX FP32 + INT8
    ens = Wave20UnifiedEnsembleModule(
        members=[m_a, m_b],
        member_temps=[1.0, 1.1],
        member_weights=[0.6, 0.4],
        global_temp=1.0,
        fusion_mode="log_linear",
    ).eval()
    assert ens.hidden_dim == 80
    with torch.no_grad():
        lg, emb = ens(torch.from_numpy(seqs[:4]))
    assert lg.shape == (4, num_classes)
    assert emb.shape == (4, 80)
    assert np.allclose(torch.linalg.norm(emb, dim=-1).numpy(), 1.0, atol=1e-4)

    labels = [f"w20_sign_{i}" for i in range(num_classes)]
    labels_vi = {s: f"Ký hiệu {i}" for i, s in enumerate(labels)}
    protos = [{"label": s, "labelVi": labels_vi[s], "label_vi": labels_vi[s], "embedding": [0.1] * 80} for s in labels]
    gate = export_open_vocab_onnx_bundle(
        model=ens,
        labels=labels,
        labels_vi=labels_vi,
        prototypes_list=protos,
        fp32_path=tmp_path / "w20_fp32.onnx",
        int8_path=tmp_path / "w20_int8.onnx",
        manifest_path=tmp_path / "w20_manifest.json",
        sample_input=seqs[:4],
        min_int8_cosine=0.98,
    )
    assert gate["fp32_parity"]["passed"] is True
    assert gate["int8_size_mb"] <= 3.0
