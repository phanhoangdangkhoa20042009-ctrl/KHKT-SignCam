"""
Unit & Integration Tests for VSL v4 Phase 3 deliverables:
- Merged YouTube VSL manifest (`data/manifests/vsl_youtube_sources.json`) & harvester anti-bot guard
- Observer <-> POV (30-70 deg) projection & feature-aware augmentation (`pov_projection.py`)
- Clean train-only MediaPipe templates (`public/models/vsl_clean_templates.json`) & zero-leakage proof
- SignNet v4 ONNX bundle sanity, backups, and Motion Library Gate 4 integrity
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pytest

from src.khkt_signcam.data.build_clean_templates import verify_train_only_disjoint
from src.khkt_signcam.data.pov_projection import (
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    augment_observer_and_pov,
    convert_observer_seq_to_pov,
    extract_pov_frame_vector,
    project_hand_to_pov,
    reconstruct_observer_landmarks_from_162,
    simulate_fps_drop_and_repeat,
)
from src.khkt_signcam.data.youtube_vsl_harvester import (
    is_bot_block_error,
    select_candidate_sources,
)
from src.khkt_signcam.ml.train_signnet_v4 import DualViewVSLDataset

ROOT = Path(__file__).resolve().parents[3]


# ---------------------------------------------------------------------------
# 1. YouTube Manifest & Anti-Bot Guard Tests
# ---------------------------------------------------------------------------


def test_youtube_manifest_exists_and_deduplicated():
    manifest_path = ROOT / "data/manifests/vsl_youtube_sources.json"
    assert manifest_path.exists()
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    sources = data["sources"]
    assert len(sources) >= 160
    ids = [s["youtube_id"] for s in sources]
    assert len(ids) == len(set(ids)), "Duplicate youtube_id found in merged manifest"
    assert data["total_sources"] == len(sources)


def test_youtube_manifest_required_schema_fields():
    manifest_path = ROOT / "data/manifests/vsl_youtube_sources.json"
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    req = {
        "youtube_id",
        "url",
        "channel",
        "title",
        "type",
        "dialect",
        "signer_id",
        "camera_view",
        "verified_status",
        "license_note",
    }
    allowed_status = {"VERIFIED", "VERIFIED_OEMBED", "BLOCKED_BOT", "UNVERIFIED"}
    allowed_types = {"word", "phrase", "sentence"}
    for entry in data["sources"]:
        assert req.issubset(entry.keys())
        assert entry["url"].startswith("https://www.youtube.com/watch?v=")
        assert entry["verified_status"] in allowed_status
        assert entry["type"] in allowed_types


def test_youtube_harvester_bot_detection_markers():
    assert is_bot_block_error("ERROR: Sign in to confirm you're not a bot.")
    assert is_bot_block_error("Sign in to confirm you’re not a bot. Use --cookies")
    assert is_bot_block_error("HTTP Error 429: Too Many Requests")
    assert is_bot_block_error("CAPTCHA challenge required")
    assert not is_bot_block_error("ERROR: Video unavailable in your country")
    assert not is_bot_block_error("")


def test_youtube_harvester_candidate_selection_excludes_existing():
    sources = [
        {"youtube_id": "a1", "channel": "C1", "type": "phrase", "verified_status": "VERIFIED_OEMBED", "license_note": "ok"},
        {"youtube_id": "a2", "channel": "C1", "type": "sentence", "verified_status": "VERIFIED_OEMBED", "license_note": "ok"},
        {"youtube_id": "b1", "channel": "C2", "type": "phrase", "verified_status": "VERIFIED_OEMBED", "license_note": "ok"},
        {"youtube_id": "c1", "channel": "C3", "type": "word", "verified_status": "BLOCKED_BOT", "license_note": "ok"},
    ]
    chosen = select_candidate_sources(sources, existing_ids={"a1"}, max_videos=2)
    chosen_ids = [c["youtube_id"] for c in chosen]
    assert "a1" not in chosen_ids
    assert "c1" not in chosen_ids
    assert set(chosen_ids) == {"a2", "b1"}


def test_raw_youtube_dir_has_gitignore():
    gi = ROOT / "data/raw/youtube_vsl_v4/.gitignore"
    assert gi.exists()
    content = gi.read_text(encoding="utf-8")
    assert "*" in content


# ---------------------------------------------------------------------------
# 2. POV 30-70 deg Projection & Augmentation Tests
# ---------------------------------------------------------------------------


def _sample_observer_seq() -> np.ndarray:
    with np.load(ROOT / "data/processed/online_vsl_train.npz", allow_pickle=False) as d:
        return d["sequences"][0].astype(np.float32)


def test_reconstruct_observer_landmarks_handles_present_and_absent_hands():
    zero_vec = np.zeros(162, dtype=np.float32)
    lh0, rh0 = reconstruct_observer_landmarks_from_162(zero_vec)
    assert lh0 is None and rh0 is None

    seq = _sample_observer_seq()
    found_any = False
    for t in range(seq.shape[0]):
        lh, rh = reconstruct_observer_landmarks_from_162(seq[t])
        if lh is not None:
            assert lh.shape == (21, 3) and np.isfinite(lh).all()
            found_any = True
        if rh is not None:
            assert rh.shape == (21, 3) and np.isfinite(rh).all()
            found_any = True
    assert found_any


@pytest.mark.parametrize("pitch_deg", [30.0, 45.0, 60.0, 70.0])
def test_project_hand_to_pov_bounds_and_finiteness(pitch_deg: float):
    hand = np.zeros((21, 3), dtype=np.float64)
    for i in range(21):
        hand[i] = [0.45 + 0.005 * i, 0.55 - 0.004 * i, -0.02 + 0.001 * i]
    proj = project_hand_to_pov(hand, pitch_deg=pitch_deg)
    assert proj is not None
    assert proj.shape == (21, 3)
    assert np.isfinite(proj).all()
    assert np.all(proj[:, 0] >= 0.02) and np.all(proj[:, 0] <= 0.98)
    assert np.all(proj[:, 1] >= 0.02) and np.all(proj[:, 1] <= 0.98)


def test_extract_pov_frame_vector_auto_mirror_and_no_mirror():
    hand = np.zeros((21, 3), dtype=np.float64)
    for i in range(21):
        hand[i] = [0.6 + 0.004 * i, 0.5 - 0.005 * i, 0.0]

    v_mirrored = extract_pov_frame_vector(hand, None, auto_mirror_single_left=True)
    assert v_mirrored.shape == (162,)
    assert v_mirrored[88] == 0.0 and v_mirrored[157] == 1.0
    assert v_mirrored[0] == 0.0 and v_mirrored[10] == 1.0

    v_native = extract_pov_frame_vector(hand, None, auto_mirror_single_left=False)
    assert v_native[88] == 1.0 and v_native[157] == 0.0
    assert v_native[0] == 1.0 and v_native[10] == 0.0


def test_extract_pov_frame_vector_both_hands_inter_hand():
    lh = np.tile([0.65, 0.55, 0.0], (21, 1)) + np.arange(21)[:, None] * 0.003
    rh = np.tile([0.35, 0.55, 0.0], (21, 1)) + np.arange(21)[:, None] * 0.003
    v = extract_pov_frame_vector(lh, rh)
    assert v[88] == 1.0 and v[157] == 1.0
    assert abs(v[158] - (-0.30)) < 1e-4
    assert abs(v[161] - 0.30) < 1e-4


@pytest.mark.parametrize("pitch_deg", [30.0, 45.0, 60.0, 70.0])
def test_convert_observer_seq_to_pov_shape_and_clean(pitch_deg: float):
    seq = _sample_observer_seq()
    pov = convert_observer_seq_to_pov(seq, pitch_deg=pitch_deg)
    assert pov.shape == (35, 162)
    assert pov.dtype == np.float32
    assert np.isfinite(pov).all()


def test_simulate_fps_drop_and_repeat_shape():
    seq = _sample_observer_seq()
    rng = np.random.default_rng(7)
    dropped = simulate_fps_drop_and_repeat(seq, rng)
    assert dropped.shape == seq.shape
    assert np.isfinite(dropped).all()


def test_temporal_warp_preserves_binary_presence_flags():
    seq = _sample_observer_seq()
    rng = np.random.default_rng(11)
    warped = apply_temporal_warp_and_shift(seq, rng)
    assert warped.shape == seq.shape
    for idx in (0, 10, 88, 157):
        vals = set(warped[:, idx].tolist())
        assert vals.issubset({0.0, 1.0})


def test_feature_aware_jitter_preserves_presence_and_absent_hands():
    seq = _sample_observer_seq()
    rng = np.random.default_rng(19)
    jittered = apply_feature_aware_jitter(seq, rng)
    assert jittered.shape == seq.shape
    for idx in (0, 10, 88, 157):
        assert np.array_equal(jittered[:, idx], seq[:, idx])
    absent_lh = seq[:, 88] <= 0.5
    if np.any(absent_lh):
        assert np.array_equal(jittered[absent_lh, 20:89], seq[absent_lh, 20:89])


def test_augment_observer_and_pov_both_modes():
    seq = _sample_observer_seq()
    rng = np.random.default_rng(23)
    obs_aug = augment_observer_and_pov(seq, rng, pov_prob=0.0)
    pov_aug = augment_observer_and_pov(seq, rng, pov_prob=1.0)
    assert obs_aug.shape == (35, 162) and np.isfinite(obs_aug).all()
    assert pov_aug.shape == (35, 162) and np.isfinite(pov_aug).all()


# ---------------------------------------------------------------------------
# 3. Clean Real VSL Templates & Zero-Leakage Tests
# ---------------------------------------------------------------------------


def test_clean_templates_exist_compact_and_legacy_preserved():
    clean_path = ROOT / "public/models/vsl_clean_templates.json"
    legacy_path = ROOT / "public/models/real_vsl_templates.json"
    assert clean_path.exists()
    assert legacy_path.exists(), "Legacy real_vsl_templates.json must NOT be deleted"
    size_mb = clean_path.stat().st_size / (1024 * 1024)
    assert 0.2 <= size_mb <= 4.0, f"Expected compact template file, got {size_mb:.2f} MB"


def test_clean_templates_metadata_and_zero_leakage():
    clean_path = ROOT / "public/models/vsl_clean_templates.json"
    data = json.loads(clean_path.read_text(encoding="utf-8"))
    meta = data["metadata"]
    assert meta["split"] == "train_only"
    assert meta["signer_disjoint"] is True
    assert meta["video_disjoint"] is True
    assert meta["numClasses"] == 36
    assert meta["seqLen"] == 35
    assert meta["featureDim"] == 162

    with np.load(ROOT / "data/processed/online_vsl_val.npz", allow_pickle=False) as va, \
         np.load(ROOT / "data/processed/online_vsl_test.npz", allow_pickle=False) as te:
        holdout_signers = set(str(x) for x in va["signer_ids"].tolist()) | set(str(x) for x in te["signer_ids"].tolist())
        holdout_videos = set(str(x) for x in va["video_ids"].tolist()) | set(str(x) for x in te["video_ids"].tolist())

    for section in ("observer", "pov"):
        assert len(data[section]) >= 36
        for entry in data[section]:
            assert entry["split"] == "train_only"
            assert entry["signer_id"] not in holdout_signers
            assert entry["video_id"] not in holdout_videos
            arr = np.asarray(entry["sequence"], dtype=np.float32)
            assert arr.shape == (35, 162)
            assert np.isfinite(arr).all()


def test_clean_templates_are_not_facemesh_corrupted():
    clean_path = ROOT / "public/models/vsl_clean_templates.json"
    data = json.loads(clean_path.read_text(encoding="utf-8"))
    obs = np.array([e["sequence"] for e in data["observer"]], dtype=np.float32)
    both_ratio = float(np.mean((obs[:, :, 88] > 0.5) & (obs[:, :, 157] > 0.5)))
    # Corrupted M3 VOYA FaceMesh data has both_ratio == 1.000; clean MediaPipe has natural variation < 0.95
    assert both_ratio < 0.95
    # Inter-sample std across 162 dims is >> 0.06 (corrupted M3 was 0.0605)
    assert float(np.mean(np.std(obs, axis=0))) > 0.15


def test_verify_train_only_disjoint_rejects_leakage(tmp_path: Path):
    seq = np.zeros((2, 35, 162), dtype=np.float32)
    tr = tmp_path / "tr.npz"
    va = tmp_path / "va.npz"
    te = tmp_path / "te.npz"
    np.savez(tr, sequences=seq, labels=[0, 1], signer_ids=["s1", "s2"], video_ids=["v1", "v2"])
    np.savez(va, sequences=seq, labels=[0, 1], signer_ids=["s2", "s3"], video_ids=["v3", "v4"])
    np.savez(te, sequences=seq, labels=[0, 1], signer_ids=["s4", "s5"], video_ids=["v5", "v6"])
    with pytest.raises(RuntimeError, match="Signer leakage"):
        verify_train_only_disjoint(tr, va, te)


# ---------------------------------------------------------------------------
# 4. Backups, SignNet ONNX Bundle, Dataset & Motion Library Gate 4 Tests
# ---------------------------------------------------------------------------


def test_model_backups_exist():
    for fname in (
        "signnet_vsl_fp32.onnx.bak",
        "signnet_vsl_int8.onnx.bak",
        "signnet_vsl_manifest.json.bak",
        "vsl_robot_motion_library.json.bak",
    ):
        p = ROOT / "data/backups" / fname
        assert p.exists() and p.stat().st_size > 100


def test_public_signnet_vsl_onnx_runs_observer_and_pov():
    manifest = json.loads((ROOT / "public/models/signnet_vsl_manifest.json").read_text(encoding="utf-8"))
    assert manifest["numClasses"] == 36
    assert manifest["seqLen"] == 35
    assert manifest["featureDim"] == 162

    seq = _sample_observer_seq()
    pov = convert_observer_seq_to_pov(seq, pitch_deg=45.0)
    batch = np.stack([seq, pov], axis=0).astype(np.float32)

    for onnx_name in ("signnet_vsl_fp32.onnx", "signnet_vsl_int8.onnx"):
        sess = ort.InferenceSession(str(ROOT / "public/models" / onnx_name), providers=["CPUExecutionProvider"])
        out = sess.run(None, {manifest["inputName"]: batch})[0]
        assert out.shape == (2, 36)
        assert np.isfinite(out).all()


def test_dual_view_vsl_dataset_shapes():
    with np.load(ROOT / "data/processed/online_vsl_train.npz", allow_pickle=False) as tr:
        ds = DualViewVSLDataset(
            tr["sequences"][:4],
            tr["labels"][:4],
            repeats_per_epoch=3,
            pov_pool_per_sample=4,
            seed=42,
        )
    assert len(ds) == 12
    x0, y0 = ds[0]
    x1, y1 = ds[4]
    assert x0.shape == (35, 162) and x1.shape == (35, 162)
    assert torch_finite(x0) and torch_finite(x1)
    assert 0 <= int(y0) < 36 and 0 <= int(y1) < 36


def torch_finite(t) -> bool:
    import torch
    return bool(torch.isfinite(t).all().item())


def test_motion_library_passes_gate4_rom_and_zero_nan():
    mlib = json.loads((ROOT / "public/models/vsl_robot_motion_library.json").read_text(encoding="utf-8"))
    signs = mlib["signs"]
    assert len(signs) >= 379
    for key, sign in signs.items():
        for kf in sign.get("keyframes", []):
            for side in ("L", "R"):
                sd = kf.get(side)
                if not sd:
                    continue
                q = sd.get("shoulderQ")
                if q:
                    assert all(math.isfinite(float(v)) for v in q), f"NaN quat in {key}"
                    norm = math.sqrt(sum(float(v) ** 2 for v in q))
                    assert abs(norm - 1.0) < 1e-2, f"Non-unit quat in {key}"
                if "elbowX" in sd:
                    assert -2.31 <= float(sd["elbowX"]) <= -0.14
                if "forearmY" in sd:
                    assert -0.41 <= float(sd["forearmY"]) <= 3.15
                if "wristX" in sd:
                    assert -1.16 <= float(sd["wristX"]) <= 1.16
                if "wristZ" in sd:
                    assert -0.56 <= float(sd["wristZ"]) <= 0.56
                for f in sd.get("fingers", []):
                    assert -0.01 <= float(f) <= 1.01
