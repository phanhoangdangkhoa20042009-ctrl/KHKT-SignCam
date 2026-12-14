"""
Tier 1 E2E Tests: Isolated Feature Coverage (40 tests: T1-F1-01 .. T1-F8-05).
Opaque-box tests derived from ORIGINAL_REQUEST.md (R1-R4) and PROJECT.md Feature Inventory #1-#8.
"""

from __future__ import annotations

import json
import math
import shutil
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
import onnx
import onnxruntime as ort
import pytest
import torch

from src.khkt_signcam.data.build_online_vsl_dataset import (
    assign_stratified_video_splits,
    save_benchmark_npz_and_metadata,
)
from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    NMM_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    assign_video_splits,
    build_frame_vectors,
    detect_active_sign_windows,
    extract_active_segments_from_video_file,
    extract_from_video_file,
    resample_sequence,
    save_extracted_npz,
    segment_active_sign_windows,
)
from src.khkt_signcam.ml.backtest_video import run_backtest_on_arrays
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset
from src.khkt_signcam.ml.eval_signnet import evaluate_signnet
from src.khkt_signcam.ml.finetune_online_vsl import _assert_zero_leakage, finetune_online_vsl
from src.khkt_signcam.ml.models.signnet import SignNet
from tests.e2e_vsl_pipeline.conftest import (
    INTER_HAND_SLICE,
    LEFT_HAND_PRESENCE_IDX,
    LEFT_HAND_TIP_DISTS_SLICE,
    LEFT_HAND_WRIST_REL_SLICE,
    LEGACY_REAL_VSL_TEST_NPZ,
    LEGACY_REAL_VSL_TRAIN_NPZ,
    MODELS_DIR,
    PUBLIC_SIGNNET_INT8_ONNX,
    RIGHT_HAND_PRESENCE_IDX,
    RIGHT_HAND_TIP_DISTS_SLICE,
    RIGHT_HAND_WRIST_REL_SLICE,
    discover_real_manifest,
    list_real_videos,
    make_canonical_162_sequence,
    make_canonical_hand,
    make_canonical_pose,
    make_records_from_specs,
    make_separable_npz_splits,
    make_synthetic_video,
    normalize_segment_tuple,
    run_cli,
    run_node_esm,
)

pytestmark = pytest.mark.tier1


# ===========================================================================
# Feature 1: Canonical 162-dim & 16-dim Feature Alignment (T1-F1-01 .. 05)
# ===========================================================================


def test_t1_f1_01_full_frame_canonical_shapes_and_flags() -> None:
    pose = make_canonical_pose()
    lh = make_canonical_hand(wrist=(0.25, 0.50, 0.05))
    rh = make_canonical_hand(wrist=(0.75, 0.50, 0.05))
    blendshapes = {"browInnerUp": 0.4, "jawOpen": 0.2}

    vec_162, vec_16 = build_frame_vectors(pose, lh, rh, blendshapes)

    assert vec_162.shape == (FEATURE_DIM,)
    assert vec_162.dtype == np.float32
    assert vec_16.shape == (NMM_DIM,)
    assert vec_16.dtype == np.float32
    assert np.all(np.isfinite(vec_162))
    assert np.all(np.isfinite(vec_16))
    assert vec_162[0] == pytest.approx(1.0)
    assert vec_162[10] == pytest.approx(1.0)
    assert vec_162[LEFT_HAND_PRESENCE_IDX] == pytest.approx(1.0)
    assert vec_162[RIGHT_HAND_PRESENCE_IDX] == pytest.approx(1.0)


def test_t1_f1_02_canonical_hand_wrist_zero_and_tip_distances() -> None:
    wrist = (0.50, 0.50, 0.0)
    palm_scale = 0.10
    lh = make_canonical_hand(wrist=wrist, palm_scale=palm_scale, finger_spread=1.0)

    vec_162, _ = build_frame_vectors(None, lh, None, None)

    assert np.allclose(vec_162[LEFT_HAND_WRIST_REL_SLICE], [0.0, 0.0, 0.0], atol=1e-6)
    expected_tip_dists = [
        math.dist(lh[tip], lh[0]) / palm_scale for tip in (4, 8, 12, 16, 20)
    ]
    assert np.allclose(vec_162[LEFT_HAND_TIP_DISTS_SLICE], expected_tip_dists, atol=1e-5)
    assert vec_162[LEFT_HAND_PRESENCE_IDX] == pytest.approx(1.0)
    assert vec_162[RIGHT_HAND_PRESENCE_IDX] == pytest.approx(0.0)


def test_t1_f1_03_inter_hand_delta_and_dist3d() -> None:
    lh = make_canonical_hand(wrist=(0.20, 0.50, 0.10))
    rh = make_canonical_hand(wrist=(0.60, 0.50, 0.10))

    vec_162, _ = build_frame_vectors(None, lh, rh, None)

    assert np.allclose(vec_162[INTER_HAND_SLICE], [0.4, 0.0, 0.0, 0.4], atol=1e-5)


def test_t1_f1_04_left_hand_only_zeros_right_hand_pose_and_interhand() -> None:
    lh = make_canonical_hand(wrist=(0.30, 0.50, 0.0))

    vec_162, vec_16 = build_frame_vectors(None, lh, None, None)

    assert np.allclose(vec_162[0:20], 0.0)
    assert np.allclose(vec_162[89:158], 0.0)
    assert np.allclose(vec_162[INTER_HAND_SLICE], 0.0)
    assert vec_162[LEFT_HAND_PRESENCE_IDX] == pytest.approx(1.0)
    assert vec_162[RIGHT_HAND_PRESENCE_IDX] == pytest.approx(0.0)
    assert np.allclose(vec_16, 0.0)


def test_t1_f1_05_nmm_blendshapes_subset_mapping() -> None:
    blendshapes = {"browInnerUp": 0.8, "jawOpen": 0.35}
    _, vec_16 = build_frame_vectors(None, None, None, blendshapes)

    assert vec_16.shape == (NMM_DIM,)
    assert np.all(np.isfinite(vec_16))
    assert vec_16[0] == pytest.approx(0.8, abs=1e-5)
    assert vec_16[7] == pytest.approx(0.35, abs=1e-5)
    for idx in range(NMM_DIM):
        if idx not in (0, 7):
            assert vec_16[idx] == pytest.approx(0.0)


# ===========================================================================
# Feature 2: Active Sign Window Segmentation (T1-F2-01 .. 05)
# ===========================================================================


def test_t1_f2_01_detect_two_distinct_active_bursts() -> None:
    seq = make_canonical_162_sequence(90, active_ranges=[(10, 26), (55, 72)])
    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=5, motion_threshold=0.012, padding_frames=2)

    assert len(windows) == 2
    assert windows[0][0] < windows[0][1] <= windows[1][0] < windows[1][1] <= 90
    assert windows[0][0] <= 10 and windows[0][1] >= 26
    assert windows[1][0] <= 55 and windows[1][1] >= 72


def test_t1_f2_02_bridges_short_hold_gap_within_max_gap() -> None:
    seq = make_canonical_162_sequence(
        60,
        active_ranges=[(10, 20), (23, 33)],
        steady_ranges=[(20, 23)],
    )
    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=5, motion_threshold=0.012, padding_frames=2)

    assert len(windows) == 1
    s, e = windows[0]
    assert s <= 10 and e >= 33


def test_t1_f2_03_segment_active_sign_windows_with_nmm_alignment() -> None:
    seq = make_canonical_162_sequence(90, active_ranges=[(10, 26), (55, 72)])
    nmm = np.linspace(0.0, 1.0, 90 * NMM_DIM, dtype=np.float32).reshape(90, NMM_DIM)

    raw_segments = segment_active_sign_windows(seq, nmm_frames=nmm, min_frames=8, max_gap_frames=5, padding_frames=2)
    segments = [normalize_segment_tuple(item) for item in raw_segments]

    assert len(segments) == 2
    for s, e, seg_162, seg_nmm in segments:
        assert 0 <= s < e <= 90
        assert seg_162.shape == (e - s, FEATURE_DIM)
        assert seg_nmm is not None and seg_nmm.shape == (e - s, NMM_DIM)
        assert np.allclose(seg_nmm, nmm[s:e])


def test_t1_f2_04_fallback_steady_hand_presence_span() -> None:
    seq = make_canonical_162_sequence(50, active_ranges=[], steady_ranges=[(10, 35)])
    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=5, motion_threshold=0.012, padding_frames=2)

    assert len(windows) == 1
    s, e = windows[0]
    assert (e - s) >= 8
    assert s <= 12 and e >= 33


def test_t1_f2_05_extract_active_segments_from_video_file_contract(tmp_path: Path) -> None:
    vid_path = make_synthetic_video(tmp_path / "gesture_sample.mp4", num_frames=45)
    records = extract_active_segments_from_video_file(
        video_path=vid_path,
        video_id="vid_synth_01",
        signer_id="signer_01",
        label="xin_chao",
        models_dir=MODELS_DIR,
        fallback_on_empty=True,
    )

    assert isinstance(records, list) and len(records) >= 1
    for rec in records:
        assert rec.video_id == "vid_synth_01"
        assert rec.signer_id == "signer_01"
        assert rec.label == "xin_chao"
        assert rec.frames.ndim == 2 and rec.frames.shape[1] == FEATURE_DIM
        assert rec.nmm_frames.ndim == 2 and rec.nmm_frames.shape == (len(rec.frames), NMM_DIM)
        assert np.all(np.isfinite(rec.frames))
        assert np.all(np.isfinite(rec.nmm_frames))


# ===========================================================================
# Feature 3: Leakage-Free Group Splitting (T1-F3-01 .. 05)
# ===========================================================================


def test_t1_f3_01_assign_video_splits_disjoint_signers_and_videos() -> None:
    specs = [
        ("v1", "s1", "c0", 36), ("v1", "s1", "c0", 36),
        ("v2", "s1", "c1", 36), ("v2", "s1", "c1", 36),
        ("v3", "s2", "c0", 36), ("v4", "s2", "c1", 36),
        ("v5", "s3", "c0", 36), ("v6", "s3", "c1", 36),
        ("v7", "s4", "c0", 36), ("v8", "s4", "c1", 36),
        ("v9", "s5", "c0", 36), ("v10", "s5", "c1", 36),
    ]
    records = make_records_from_specs(specs)
    assigned = assign_video_splits(records, val_ratio=0.2, test_ratio=0.2)

    assert len(assigned) == len(records)
    by_signer: Dict[str, set[str]] = {}
    by_video: Dict[str, set[str]] = {}
    for rec in assigned:
        assert rec.split in {"train", "val", "test"}
        by_signer.setdefault(rec.signer_id, set()).add(rec.split)
        by_video.setdefault(rec.video_id, set()).add(rec.split)

    assert all(len(splits) == 1 for splits in by_signer.values()), f"Signer split leak: {by_signer}"
    assert all(len(splits) == 1 for splits in by_video.values()), f"Video split leak: {by_video}"


def test_t1_f3_02_assign_stratified_video_splits_disjoint_and_deterministic() -> None:
    specs = []
    for c_idx in range(4):
        for s_idx in range(6):
            vid = f"vid_c{c_idx}_s{s_idx}"
            sid = f"signer_{s_idx}"
            specs.append((vid, sid, f"class_{c_idx}", 36))
    records = make_records_from_specs(specs)

    run1 = assign_stratified_video_splits(records)
    run2 = assign_stratified_video_splits(records)
    assert [r.split for r in run1] == [r.split for r in run2]

    splits_by_signer: Dict[str, set[str]] = {}
    splits_by_video: Dict[str, set[str]] = {}
    for rec in run1:
        splits_by_signer.setdefault(rec.signer_id, set()).add(rec.split)
        splits_by_video.setdefault(rec.video_id, set()).add(rec.split)

    assert all(len(sp) == 1 for sp in splits_by_signer.values()), f"Signer leaked across splits: {splits_by_signer}"
    assert all(len(sp) == 1 for sp in splits_by_video.values()), f"Video leaked across splits: {splits_by_video}"


def test_t1_f3_03_assert_zero_leakage_passes_on_disjoint_splits(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path)
    _assert_zero_leakage(str(ds["train"]), str(ds["val"]), str(ds["test"]))


def test_t1_f3_04_save_extracted_npz_preserves_disjoint_ids(tmp_path: Path) -> None:
    specs = [
        ("v_tr", "s_tr", "hello", 36),
        ("v_tr", "s_tr", "hello", 40),
        ("v_va", "s_va", "hello", 36),
        ("v_te", "s_te", "hello", 36),
    ]
    records = make_records_from_specs(specs)
    records[0].split = "train"
    records[1].split = "train"
    records[2].split = "val"
    records[3].split = "test"

    saved = save_extracted_npz(records, tmp_path / "extracted")
    assert set(saved.keys()) == {"train", "val", "test"}

    vid_sets: Dict[str, set[str]] = {}
    sig_sets: Dict[str, set[str]] = {}
    for sp, p in saved.items():
        with np.load(p) as d:
            assert d["sequences"].shape[1:] == (TIME_STEPS, FEATURE_DIM)
            assert d["nmm_sequences"].shape[1:] == (TIME_STEPS, NMM_DIM)
            vid_sets[sp] = set(d["video_ids"].tolist())
            sig_sets[sp] = set(d["signer_ids"].tolist())

    assert vid_sets["train"].isdisjoint(vid_sets["val"])
    assert vid_sets["train"].isdisjoint(vid_sets["test"])
    assert vid_sets["val"].isdisjoint(vid_sets["test"])
    assert sig_sets["train"].isdisjoint(sig_sets["val"])
    assert sig_sets["train"].isdisjoint(sig_sets["test"])
    assert sig_sets["val"].isdisjoint(sig_sets["test"])


def test_t1_f3_05_save_benchmark_metadata_counts_match_segments(tmp_path: Path) -> None:
    specs = [
        ("v1", "s1", "alpha", 36),
        ("v1", "s1", "alpha", 38),
        ("v2", "s2", "alpha", 36),
        ("v3", "s3", "alpha", 36),
        ("v4", "s4", "beta", 36),
        ("v5", "s5", "beta", 36),
    ]
    records = make_records_from_specs(specs)
    records[0].split = "train"
    records[1].split = "train"
    records[2].split = "val"
    records[3].split = "test"
    records[4].split = "train"
    records[5].split = "test"

    saved, meta_path = save_benchmark_npz_and_metadata(
        records, {"alpha": "An pha", "beta": "Bê ta"}, tmp_path / "bench"
    )
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    assert len(meta) == 2
    alpha_entry = next(v for v in meta.values() if v["name"] == "alpha")
    beta_entry = next(v for v in meta.values() if v["name"] == "beta")
    assert alpha_entry["train_samples"] + alpha_entry["val_samples"] + alpha_entry["test_samples"] == 4
    assert alpha_entry["num_videos"] == 3
    assert beta_entry["train_samples"] + beta_entry["val_samples"] + beta_entry["test_samples"] == 2
    assert beta_entry["num_videos"] == 2
    assert "train" in saved and "val" in saved and "test" in saved


# ===========================================================================
# Feature 4: 33-Video Landmark Extraction & Caching (T1-F4-01 .. 05)
# ===========================================================================


def test_t1_f4_01_extract_from_mp4_video_file(tmp_path: Path) -> None:
    vid = make_synthetic_video(tmp_path / "clip.mp4", num_frames=18)
    rec = extract_from_video_file(vid, "vid_mp4", "signer_mp4", "test_lbl", models_dir=MODELS_DIR)

    assert rec.frames.shape == (18, FEATURE_DIM)
    assert rec.frames.dtype == np.float32
    assert rec.nmm_frames.shape == (18, NMM_DIM)
    assert rec.nmm_frames.dtype == np.float32
    assert np.all(np.isfinite(rec.frames))
    assert np.all(np.isfinite(rec.nmm_frames))


@pytest.mark.parametrize("ext", [".mkv", ".avi"])
def test_t1_f4_02_extract_from_mkv_and_avi_containers(tmp_path: Path, ext: str) -> None:
    vid = make_synthetic_video(tmp_path / f"container{ext}", num_frames=14)
    rec = extract_from_video_file(vid, f"vid_{ext}", "signer_c", "test_lbl", models_dir=MODELS_DIR)

    assert rec.frames.shape == (14, FEATURE_DIM)
    assert rec.frames.dtype == np.float32
    assert rec.nmm_frames.shape == (14, NMM_DIM)
    assert np.all(np.isfinite(rec.frames))


def test_t1_f4_03_interim_cache_roundtrip_preserves_dtype_and_values(tmp_path: Path) -> None:
    vid = make_synthetic_video(tmp_path / "cache_src.mp4", num_frames=16)
    rec = extract_from_video_file(vid, "vid_cache", "signer_cache", "cache_lbl", models_dir=MODELS_DIR)

    cache_file = tmp_path / "interim" / "vid_cache.npz"
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(cache_file, frames=rec.frames, nmm_frames=rec.nmm_frames)

    with np.load(cache_file) as loaded:
        assert loaded["frames"].dtype == np.float32
        assert loaded["nmm_frames"].dtype == np.float32
        assert np.array_equal(loaded["frames"], rec.frames)
        assert np.array_equal(loaded["nmm_frames"], rec.nmm_frames)


def test_t1_f4_04_real_33_video_manifest_and_11_signers() -> None:
    videos = list_real_videos()
    assert len(videos) == 33, f"Expected 33 videos, found {len(videos)}"
    manifest_path, manifest_data = discover_real_manifest()

    entries: List[Dict[str, Any]]
    if isinstance(manifest_data, list):
        entries = manifest_data
    elif isinstance(manifest_data, dict):
        if "videos" in manifest_data and isinstance(manifest_data["videos"], list):
            entries = manifest_data["videos"]
        else:
            entries = list(manifest_data.values())
    else:
        raise AssertionError(f"Unsupported manifest structure in {manifest_path}")

    assert len(entries) == 33, f"Manifest {manifest_path} lists {len(entries)} entries, expected 33"
    video_ids = {str(e.get("video_id") or "") for e in entries}
    signer_ids = {str(e.get("signer_id") or "") for e in entries}
    video_ids.discard("")
    signer_ids.discard("")
    assert len(video_ids) == 33, f"Expected 33 unique video_ids in {manifest_path}, got {len(video_ids)}"
    assert len(signer_ids) == 11, f"Expected 11 unique signer_ids in {manifest_path}, got {len(signer_ids)}"


def test_t1_f4_05_resample_sequence_upsamples_and_downsamples_cleanly() -> None:
    short = np.linspace(0.0, 1.0, 18 * FEATURE_DIM, dtype=np.float32).reshape(18, FEATURE_DIM)
    long_seq = np.linspace(-1.0, 1.0, 72 * FEATURE_DIM, dtype=np.float32).reshape(72, FEATURE_DIM)

    res_short = resample_sequence(short, TIME_STEPS)
    res_long = resample_sequence(long_seq, TIME_STEPS)

    for orig, res in ((short, res_short), (long_seq, res_long)):
        assert res.shape == (TIME_STEPS, FEATURE_DIM)
        assert res.dtype == np.float32
        assert np.all(np.isfinite(res))
        assert np.allclose(res[0], orig[0], atol=1e-5)
        assert np.allclose(res[-1], orig[-1], atol=1e-5)


# ===========================================================================
# Feature 5: Leakage-Free Real-World VSL Dataset Construction (T1-F5-01 .. 05)
# ===========================================================================


def test_t1_f5_01_benchmark_npz_contains_all_required_keys(tmp_path: Path) -> None:
    specs = [
        ("v1", "s1", "c0", 36),
        ("v2", "s2", "c0", 36),
        ("v3", "s3", "c0", 36),
        ("v4", "s4", "c0", 36),
    ]
    records = make_records_from_specs(specs)
    assigned = assign_stratified_video_splits(records)
    saved, _ = save_benchmark_npz_and_metadata(assigned, {"c0": "C0"}, tmp_path / "ds")

    required_keys = {"sequences", "nmm_sequences", "labels", "label_names", "video_ids", "signer_ids"}
    for path in saved.values():
        with np.load(path) as data:
            assert required_keys.issubset(set(data.files)), f"Missing keys in {path}: {data.files}"
            assert data["sequences"].shape[1:] == (TIME_STEPS, FEATURE_DIM)
            assert data["sequences"].dtype == np.float32
            assert data["nmm_sequences"].shape[1:] == (TIME_STEPS, NMM_DIM)
            assert np.all(np.isfinite(data["sequences"]))
            assert np.all(np.isfinite(data["nmm_sequences"]))


def test_t1_f5_02_vsl_dataset_no_augment_shapes_and_labels(tmp_path: Path) -> None:
    ds_info = make_separable_npz_splits(tmp_path)
    ds = VSLDataset(str(ds_info["train"]), augment=False)

    assert len(ds) == 4 * 12
    for i in range(min(10, len(ds))):
        seq_t, lbl_t = ds[i]
        assert seq_t.shape == (TIME_STEPS, FEATURE_DIM)
        assert seq_t.dtype == torch.float32
        assert 0 <= int(lbl_t.item()) < ds_info["num_classes"]
        assert torch.all(torch.isfinite(seq_t))


def test_t1_f5_03_vsl_dataset_with_augment_zero_nan_and_shape(tmp_path: Path) -> None:
    ds_info = make_separable_npz_splits(tmp_path)
    ds = VSLDataset(str(ds_info["train"]), augment=True)

    for i in range(len(ds)):
        seq_t, lbl_t = ds[i]
        assert seq_t.shape == (TIME_STEPS, FEATURE_DIM)
        assert torch.all(torch.isfinite(seq_t))
        assert 0 <= int(lbl_t.item()) < ds_info["num_classes"]


def test_t1_f5_04_metadata_json_schema_validation(tmp_path: Path) -> None:
    ds_info = make_separable_npz_splits(tmp_path)
    meta = json.loads(Path(ds_info["metadata"]).read_text(encoding="utf-8"))

    assert set(meta.keys()) == {str(i) for i in range(ds_info["num_classes"])}
    required = {"class_id", "name", "label_vi", "train_samples", "val_samples", "test_samples", "num_videos"}
    for idx_key, entry in meta.items():
        assert required.issubset(set(entry.keys())), f"Missing fields in class {idx_key}: {entry}"


def test_t1_f5_05_legacy_real_vsl_npz_integrity() -> None:
    assert LEGACY_REAL_VSL_TRAIN_NPZ.exists(), f"Missing {LEGACY_REAL_VSL_TRAIN_NPZ}"
    assert LEGACY_REAL_VSL_TEST_NPZ.exists(), f"Missing {LEGACY_REAL_VSL_TEST_NPZ}"

    with np.load(LEGACY_REAL_VSL_TRAIN_NPZ) as tr, np.load(LEGACY_REAL_VSL_TEST_NPZ) as te:
        assert tr["sequences"].shape == (1932, TIME_STEPS, FEATURE_DIM)
        assert te["sequences"].shape == (966, TIME_STEPS, FEATURE_DIM)
        assert np.all(np.isfinite(tr["sequences"]))
        assert np.all(np.isfinite(te["sequences"]))
        assert int(tr["labels"].min()) >= 0 and int(tr["labels"].max()) <= 160
        assert int(te["labels"].min()) >= 0 and int(te["labels"].max()) <= 160


# ===========================================================================
# Feature 6: SignNet Fine-Tuning & Held-Out Evaluation (T1-F6-01 .. 05)
# ===========================================================================


def test_t1_f6_01_finetune_online_vsl_on_separable_dataset(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data", num_classes=4, train_per_class=12, val_per_class=4, test_per_class=4)
    ckpt_out = tmp_path / "out" / "best.pth"
    onnx_out = tmp_path / "out" / "model.onnx"
    log_out = tmp_path / "out" / "log.json"
    eval_out = tmp_path / "out" / "eval.json"

    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "no_pretrained.pth"),
        checkpoint_out=str(ckpt_out),
        export_onnx=str(onnx_out),
        log_json=str(log_out),
        eval_json=str(eval_out),
        epochs=18,
        batch_size=8,
        lr=3e-3,
    )

    assert ckpt_out.exists()
    assert onnx_out.exists()
    assert log_out.exists()
    assert eval_out.exists()
    assert float(report["top1_accuracy"]) >= 90.0
    assert float(report["val_loss"]) < 0.5


def test_t1_f6_02_val_vs_test_strict_separation_during_training(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(
        tmp_path / "data",
        num_classes=4,
        train_per_class=10,
        val_per_class=4,
        test_per_class=4,
        shift_test_labels=True,
    )
    log_out = tmp_path / "log.json"
    eval_out = tmp_path / "eval.json"

    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "missing_pre.pth"),
        checkpoint_out=str(tmp_path / "best.pth"),
        export_onnx=str(tmp_path / "model.onnx"),
        log_json=str(log_out),
        eval_json=str(eval_out),
        epochs=15,
        batch_size=8,
        lr=3e-3,
    )

    log = json.loads(log_out.read_text(encoding="utf-8"))
    assert max(log["val_acc"]) >= 75.0, f"Expected high val_acc on clean val.npz, got {log['val_acc']}"
    assert float(report["top1_accuracy"]) <= 40.0, (
        f"Expected low test accuracy on label-shifted test.npz, got {report['top1_accuracy']}"
    )


def test_t1_f6_03_evaluate_signnet_report_schema(tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]) -> None:
    eval_out = tmp_path / "eval_report.json"
    report = evaluate_signnet(
        onnx_path=str(tiny_trained_onnx_bundle["onnx_path"]),
        test_npz=str(tiny_trained_onnx_bundle["test_npz"]),
        eval_json=str(eval_out),
        metadata_json=str(tiny_trained_onnx_bundle["metadata_json"]),
    )

    required_keys = {
        "total_test_samples",
        "num_classes",
        "val_loss",
        "top1_accuracy",
        "top3_accuracy",
        "macro_f1",
        "top_confused_pairs",
    }
    assert required_keys.issubset(set(report.keys()))
    assert eval_out.exists()
    persisted = json.loads(eval_out.read_text(encoding="utf-8"))
    assert persisted == report


def test_t1_f6_04_finetune_loads_161_backbone_into_4_class_head(tmp_path: Path) -> None:
    pre_model = SignNet(num_classes=161)
    pre_ckpt = tmp_path / "pretrained_161.pth"
    torch.save({"model_state_dict": pre_model.state_dict()}, pre_ckpt)

    ds = make_separable_npz_splits(tmp_path / "data", num_classes=4, train_per_class=8, val_per_class=3, test_per_class=3)
    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(pre_ckpt),
        checkpoint_out=str(tmp_path / "ft_4.pth"),
        export_onnx=str(tmp_path / "ft_4.onnx"),
        log_json=str(tmp_path / "ft_4_log.json"),
        eval_json=str(tmp_path / "ft_4_eval.json"),
        epochs=10,
        batch_size=8,
        lr=3e-3,
    )
    assert report["num_classes"] == 4


def test_t1_f6_05_checkpoint_reload_deterministic_eval_logits(tiny_trained_onnx_bundle: Dict[str, Any]) -> None:
    ckpt = torch.load(tiny_trained_onnx_bundle["ckpt_path"], map_location="cpu", weights_only=True)
    model = SignNet(num_classes=tiny_trained_onnx_bundle["num_classes"])
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()

    x = torch.randn(4, TIME_STEPS, FEATURE_DIM)
    with torch.no_grad():
        out1 = model(x)
        out2 = model(x)

    assert out1.shape == (4, 4)
    assert torch.all(torch.isfinite(out1))
    assert torch.allclose(out1, out2, atol=0.0)


# ===========================================================================
# Feature 7: Self-Contained ONNX Export & Numerical Parity (T1-F7-01 .. 05)
# ===========================================================================


def test_t1_f7_01_exported_onnx_schema_and_checker(tiny_trained_onnx_bundle: Dict[str, Any]) -> None:
    onnx_model = onnx.load(str(tiny_trained_onnx_bundle["onnx_path"]))
    onnx.checker.check_model(onnx_model)

    inputs = onnx_model.graph.input
    outputs = onnx_model.graph.output
    assert inputs[0].name == "landmarks"
    assert outputs[0].name == "logits"
    in_dims = [d.dim_param or d.dim_value for d in inputs[0].type.tensor_type.shape.dim]
    out_dims = [d.dim_param or d.dim_value for d in outputs[0].type.tensor_type.shape.dim]
    assert in_dims[1:] == [TIME_STEPS, FEATURE_DIM]
    assert out_dims[1:] == [tiny_trained_onnx_bundle["num_classes"]]


def test_t1_f7_02_onnx_self_contained_in_isolated_directory(tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]) -> None:
    iso_dir = tmp_path / "isolated_onnx"
    iso_dir.mkdir(parents=True, exist_ok=True)
    isolated_onnx = iso_dir / "standalone.onnx"
    shutil.copy2(tiny_trained_onnx_bundle["onnx_path"], isolated_onnx)

    sess = ort.InferenceSession(str(isolated_onnx))
    x = np.random.default_rng(1).standard_normal((2, TIME_STEPS, FEATURE_DIM)).astype(np.float32)
    logits = sess.run(None, {"landmarks": x})[0]
    assert logits.shape == (2, tiny_trained_onnx_bundle["num_classes"])
    assert np.all(np.isfinite(logits))


def test_t1_f7_03_pytorch_vs_onnx_numerical_parity(tiny_trained_onnx_bundle: Dict[str, Any]) -> None:
    ckpt = torch.load(tiny_trained_onnx_bundle["ckpt_path"], map_location="cpu", weights_only=True)
    model = SignNet(num_classes=tiny_trained_onnx_bundle["num_classes"])
    model.load_state_dict(ckpt["model_state_dict"])
    model.eval()

    x = np.random.default_rng(99).standard_normal((16, TIME_STEPS, FEATURE_DIM)).astype(np.float32)
    with torch.no_grad():
        pt_logits = model(torch.from_numpy(x)).numpy()

    sess = ort.InferenceSession(str(tiny_trained_onnx_bundle["onnx_path"]))
    onnx_logits = sess.run(None, {"landmarks": x})[0]

    max_diff = float(np.max(np.abs(pt_logits - onnx_logits)))
    assert max_diff < 1e-4, f"PyTorch vs ONNX max_abs_diff={max_diff}"
    assert np.array_equal(np.argmax(pt_logits, axis=1), np.argmax(onnx_logits, axis=1))


def test_t1_f7_04_public_signnet_int8_onnx_contract() -> None:
    assert PUBLIC_SIGNNET_INT8_ONNX.exists(), f"Missing {PUBLIC_SIGNNET_INT8_ONNX}"
    sess = ort.InferenceSession(str(PUBLIC_SIGNNET_INT8_ONNX))
    assert sess.get_inputs()[0].name == "landmarks"
    x = np.zeros((1, TIME_STEPS, FEATURE_DIM), dtype=np.float32)
    logits = sess.run(None, {"landmarks": x})[0]
    assert logits.shape == (1, 161)
    assert np.all(np.isfinite(logits))


def test_t1_f7_05_frontend_signnet_inference_js_contract() -> None:
    js = """
    import { pathToFileURL } from 'node:url';
    import path from 'node:path';
    const mod = await import(pathToFileURL(path.resolve('src/domains/sign-recognition/signNetInference.js')).href);
    const engine = new mod.SignNetInference();
    console.log(JSON.stringify({
      labelCount: mod.VSL_161_LABELS.length,
      sequenceLength: engine.sequenceLength,
      featureDim: engine.featureDim,
      numClasses: engine.numClasses,
      modelPath: engine.modelPath,
    }));
    """
    proc = run_node_esm(js)
    assert proc.returncode == 0, f"Node check failed: {proc.stderr}"
    info = json.loads(proc.stdout.strip().splitlines()[-1])
    assert info["labelCount"] == 161
    assert info["sequenceLength"] == TIME_STEPS
    assert info["featureDim"] == FEATURE_DIM
    assert info["numClasses"] == 161
    assert info["modelPath"].endswith(".onnx")


# ===========================================================================
# Feature 8: 33-Video Full Backtest & Single-Video CLI (T1-F8-01 .. 05)
# ===========================================================================


def test_t1_f8_01_single_video_backtest_cli_json_schema(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vid = make_synthetic_video(tmp_path / "single.mp4", num_frames=40)
    out_json = tmp_path / "single_out.json"
    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(vid),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--top-k", "3",
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert "BACKTEST VSL VIDEO" in proc.stdout
    assert out_json.exists()
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert Path(data["video_path"]).name == "single.mp4"
    assert data["total_frames"] == 40
    assert data["fps"] > 0
    assert data["num_windows"] >= 1
    assert len(data["windows"]) == data["num_windows"]
    assert 1 <= len(data["windows"][0]["predictions"]) <= 3


def test_t1_f8_02_run_backtest_on_arrays_multi_window_topk5(tmp_path: Path) -> None:
    # Build a 6-class self-contained ONNX + metadata so top_k=5 returns 5 ranked predictions
    model = SignNet(num_classes=6).eval()
    onnx_p = tmp_path / "six_cls.onnx"
    torch.onnx.export(
        model,
        torch.randn(1, TIME_STEPS, FEATURE_DIM),
        str(onnx_p),
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )
    meta = {str(i): {"class_id": f"c_{i}", "name": f"sign_{i}", "label_vi": f"Ký hiệu {i}"} for i in range(6)}
    meta_p = tmp_path / "six_meta.json"
    meta_p.write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")

    seq = make_canonical_162_sequence(90, active_ranges=[(8, 26), (55, 73)])
    windows = run_backtest_on_arrays(seq, onnx_path=str(onnx_p), metadata_json=str(meta_p), top_k=5, segment_active=True)

    assert len(windows) >= 2
    for w in windows:
        preds = w["predictions"]
        assert len(preds) == 5
        confs = [p["confidence"] for p in preds]
        assert confs == sorted(confs, reverse=True)
        assert sum(confs) <= 100.05


def test_t1_f8_03_backtest_cli_help_documents_video_and_video_dir() -> None:
    proc = run_cli(["-m", "src.khkt_signcam.ml.backtest_video", "--help"])
    assert proc.returncode == 0
    for flag in ("--video", "--video-dir", "--onnx", "--metadata", "--top-k", "--out-json"):
        assert flag in proc.stdout, f"Missing {flag} in --help output:\n{proc.stdout}"


def test_t1_f8_04_batch_video_dir_cli_processes_all_videos(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vdir = tmp_path / "batch_vids"
    make_synthetic_video(vdir / "clip_1.mp4", num_frames=30)
    make_synthetic_video(vdir / "clip_2.mkv", num_frames=32)
    make_synthetic_video(vdir / "clip_3.avi", num_frames=28)
    out_json = tmp_path / "batch_report.json"

    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video-dir", str(vdir),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"Batch CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert out_json.exists()
    report = json.loads(out_json.read_text(encoding="utf-8"))
    videos_list = report.get("videos") or report.get("results") or []
    assert len(videos_list) == 3
    if "total_videos" in report:
        assert report["total_videos"] == 3


def test_t1_f8_05_no_segment_active_cli_forces_single_full_window(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vid = make_synthetic_video(tmp_path / "full_clip.mp4", num_frames=36)
    out_json = tmp_path / "no_seg.json"

    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(vid),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--no-segment-active",
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"CLI failed:\n{proc.stderr}"
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["num_windows"] == 1
    assert data["windows"][0]["start_frame"] == 0
    assert data["windows"][0]["end_frame"] == data["total_frames"] == 36
