"""
Tier 2 E2E Tests: Boundary, Negative & Corner Cases (40 tests: T2-F1-01 .. T2-F8-05).
Opaque-box tests derived from ORIGINAL_REQUEST.md (R1-R4) and e2e_spec_miner_r1_2/handoff.md.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Dict

import numpy as np
import onnxruntime as ort
import pytest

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
    extract_from_video_file,
    resample_sequence,
    segment_active_sign_windows,
)
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset
from src.khkt_signcam.ml.eval_signnet import evaluate_signnet
from src.khkt_signcam.ml.finetune_online_vsl import _assert_zero_leakage, finetune_online_vsl
from tests.e2e_vsl_pipeline.conftest import (
    MODELS_DIR,
    PUBLIC_SIGNNET_INT8_ONNX,
    make_canonical_162_sequence,
    make_records_from_specs,
    make_separable_npz_splits,
    make_synthetic_video,
    normalize_segment_tuple,
    run_cli,
    run_node_esm,
)

pytestmark = pytest.mark.tier2


# ===========================================================================
# Feature 1 Boundaries (T2-F1-01 .. 05)
# ===========================================================================


def test_t2_f1_01_all_none_inputs_return_zero_float32() -> None:
    vec_162, vec_16 = build_frame_vectors(None, None, None, None)

    assert vec_162.shape == (FEATURE_DIM,) and vec_162.dtype == np.float32
    assert vec_16.shape == (NMM_DIM,) and vec_16.dtype == np.float32
    assert np.all(vec_162 == 0.0)
    assert np.all(vec_16 == 0.0)


def test_t2_f1_02_degenerate_zero_scale_hand_and_zero_length_arm() -> None:
    zero_hand = [[0.5, 0.5, 0.0] for _ in range(21)]
    collinear_pose = [[0.5, 0.5, 0.0] for _ in range(33)]

    vec_162, vec_16 = build_frame_vectors(collinear_pose, zero_hand, zero_hand, {})

    assert vec_162.shape == (FEATURE_DIM,) and vec_162.dtype == np.float32
    assert np.all(np.isfinite(vec_162))
    assert np.all(np.isfinite(vec_16))


def test_t2_f1_03_nan_and_inf_inputs_sanitized_to_finite() -> None:
    nan = float("nan")
    pinf = float("inf")
    ninf = float("-inf")
    bad_pose = [[nan, pinf, ninf] for _ in range(33)]
    bad_hand = [[0.5, nan, pinf] for _ in range(21)]
    bad_blend = {"browInnerUp": nan, "jawOpen": pinf, "mouthPucker": ninf}

    vec_162, vec_16 = build_frame_vectors(bad_pose, bad_hand, bad_hand, bad_blend)

    assert np.all(np.isfinite(vec_162)), f"Non-finite values in vec_162: {vec_162}"
    assert np.all(np.isfinite(vec_16)), f"Non-finite values in vec_16: {vec_16}"


def test_t2_f1_04_truncated_hand_and_short_pose_do_not_crash() -> None:
    short_hand = [[0.1 * i, 0.2, 0.0] for i in range(10)]
    short_pose = [[0.4, 0.4, 0.0] for _ in range(12)]

    vec_162, _ = build_frame_vectors(short_pose, short_hand, short_hand, None)

    assert vec_162.shape == (FEATURE_DIM,)
    assert np.all(np.isfinite(vec_162))
    assert np.allclose(vec_162, 0.0)


def test_t2_f1_05_extreme_coordinate_magnitudes_stay_finite() -> None:
    huge_pose = [[1e6 * ((-1) ** i), -1e6, 1e5] for i in range(33)]
    huge_hand = [[1e6 + i * 1e3, -1e6 + i * 1e3, 1e5] for i in range(21)]

    vec_162, vec_16 = build_frame_vectors(huge_pose, huge_hand, huge_hand, {"jawOpen": 1e6})

    assert vec_162.dtype == np.float32 and vec_16.dtype == np.float32
    assert np.all(np.isfinite(vec_162))
    assert np.all(np.isfinite(vec_16))


# ===========================================================================
# Feature 2 Boundaries (T2-F2-01 .. 05)
# ===========================================================================


def test_t2_f2_01_empty_and_single_frame_arrays_return_empty_windows() -> None:
    empty = np.zeros((0, FEATURE_DIM), dtype=np.float32)
    single = np.ones((1, FEATURE_DIM), dtype=np.float32)

    assert detect_active_sign_windows(empty) == []
    assert segment_active_sign_windows(empty) == []
    assert detect_active_sign_windows(single) == []
    assert segment_active_sign_windows(single) == []


def test_t2_f2_02_idle_zero_presence_sequence_returns_empty() -> None:
    rng = np.random.default_rng(12)
    seq = rng.normal(0.0, 0.2, size=(120, FEATURE_DIM)).astype(np.float32)
    # Force canonical presence flags OFF (and old flags OFF too)
    seq[:, 88] = 0.0
    seq[:, 157] = 0.0
    seq[:, 20] = 0.0
    seq[:, 89] = 0.0

    assert detect_active_sign_windows(seq) == []


def test_t2_f2_03_transient_flash_shorter_than_min_frames_filtered() -> None:
    seq = make_canonical_162_sequence(60, active_ranges=[(20, 26)])  # 6 frames < min_frames=8
    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=2, motion_threshold=0.012, padding_frames=2)
    assert windows == []


def test_t2_f2_04_adjacent_overlapping_padded_windows_merge_cleanly() -> None:
    seq = make_canonical_162_sequence(50, active_ranges=[(10, 22), (24, 36)])
    # Within max_gap_frames=3 (3-frame transition gap 22..24): bridges and merges into 1 window
    merged_windows = detect_active_sign_windows(
        seq, min_frames=8, max_gap_frames=3, motion_threshold=0.012, padding_frames=3
    )
    assert len(merged_windows) == 1

    # Outside max_gap_frames=1: padding_frames=3 must clamp at midpoint so s_next >= e_prev
    split_windows = detect_active_sign_windows(
        seq, min_frames=8, max_gap_frames=1, motion_threshold=0.012, padding_frames=3
    )
    assert len(split_windows) >= 1
    for i in range(len(split_windows) - 1):
        assert split_windows[i][1] <= split_windows[i + 1][0]


def test_t2_f2_05_nan_frames_do_not_crash_or_leak_nan_into_segments() -> None:
    seq = make_canonical_162_sequence(45, active_ranges=[(8, 28)])
    seq[15, 25:35] = np.nan
    seq[3, :] = np.nan

    raw_segs = segment_active_sign_windows(seq, min_frames=8)
    for item in raw_segs:
        s, e, seg_162, _ = normalize_segment_tuple(item)
        assert 0 <= s < e <= 45
        assert np.all(np.isfinite(seg_162))


# ===========================================================================
# Feature 3 Boundaries (T2-F3-01 .. 05)
# ===========================================================================


def test_t2_f3_01_single_signer_multi_video_leakage_trap() -> None:
    # Single signer appears in multiple videos across formats/classes: MUST stay in 1 split
    specs = [
        ("vid_1.mkv", "signer_A", "c0", 36),
        ("vid_2.mp4", "signer_A", "c1", 36),
        ("vid_3.mkv", "signer_A", "c0", 36),
        ("vid_4.mp4", "signer_B", "c0", 36),
        ("vid_5.mp4", "signer_B", "c1", 36),
        ("vid_6.mkv", "signer_C", "c0", 36),
        ("vid_7.mkv", "signer_C", "c1", 36),
        ("vid_8.mp4", "signer_D", "c0", 36),
        ("vid_9.mp4", "signer_D", "c1", 36),
        ("vid_10.mp4", "signer_E", "c0", 36),
        ("vid_11.mp4", "signer_E", "c1", 36),
    ]
    records = make_records_from_specs(specs)

    for splitter in (
        lambda r: assign_video_splits(r, val_ratio=0.2, test_ratio=0.2),
        assign_stratified_video_splits,
    ):
        assigned = splitter(records)
        signer_a_splits = {r.split for r in assigned if r.signer_id == "signer_A"}
        assert len(signer_a_splits) == 1, f"signer_A leaked across splits: {signer_a_splits}"


def test_t2_f3_02_invalid_split_ratios_raise_value_error() -> None:
    records = make_records_from_specs([("v1", "s1", "c0", 36)])
    with pytest.raises(ValueError):
        assign_video_splits(records, val_ratio=0.5, test_ratio=0.5)
    with pytest.raises(ValueError):
        assign_video_splits(records, val_ratio=-0.1, test_ratio=0.2)


def test_t2_f3_03_assert_zero_leakage_catches_video_id_overlap(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path)
    with np.load(ds["val"]) as va:
        va_dict = {k: va[k] for k in va.files}
    with np.load(ds["train"]) as tr:
        leaked_vid = str(tr["video_ids"][0])
    vids = va_dict["video_ids"].tolist()
    vids[0] = leaked_vid
    va_dict["video_ids"] = np.array(vids)
    leaked_val = tmp_path / "leaked_vid_val.npz"
    np.savez_compressed(leaked_val, **va_dict)

    with pytest.raises((RuntimeError, ValueError)) as exc_info:
        _assert_zero_leakage(str(ds["train"]), str(leaked_val), str(ds["test"]))
    assert leaked_vid in str(exc_info.value)


def test_t2_f3_04_assert_zero_leakage_catches_signer_id_overlap_even_with_disjoint_videos(
    tmp_path: Path,
) -> None:
    ds = make_separable_npz_splits(tmp_path)
    with np.load(ds["test"]) as te:
        te_dict = {k: te[k] for k in te.files}
    with np.load(ds["train"]) as tr:
        shared_signer = str(tr["signer_ids"][0])
    # video_ids remain strictly disjoint, only signer_id overlaps!
    signers = te_dict["signer_ids"].tolist()
    signers[0] = shared_signer
    te_dict["signer_ids"] = np.array(signers)
    leaked_test = tmp_path / "leaked_signer_test.npz"
    np.savez_compressed(leaked_test, **te_dict)

    with pytest.raises((RuntimeError, ValueError)) as exc_info:
        _assert_zero_leakage(str(ds["train"]), str(ds["val"]), str(leaked_test))
    assert shared_signer in str(exc_info.value) or "signer" in str(exc_info.value).lower()


def test_t2_f3_05_empty_record_list_handled_gracefully() -> None:
    assert assign_video_splits([]) == []
    assert assign_stratified_video_splits([]) == []


# ===========================================================================
# Feature 4 Boundaries (T2-F4-01 .. 05)
# ===========================================================================


def test_t2_f4_01_nonexistent_video_raises_clear_error(tmp_path: Path) -> None:
    missing = tmp_path / "does_not_exist.mp4"
    with pytest.raises((FileNotFoundError, RuntimeError)) as exc_info:
        extract_from_video_file(missing, "v_miss", "s_miss", "lbl", models_dir=MODELS_DIR)
    assert "does_not_exist.mp4" in str(exc_info.value)


def test_t2_f4_02_corrupt_zero_byte_video_raises_runtime_error(tmp_path: Path) -> None:
    corrupt = tmp_path / "corrupt.mp4"
    corrupt.write_bytes(b"")
    with pytest.raises(RuntimeError):
        extract_from_video_file(corrupt, "v_bad", "s_bad", "lbl", models_dir=MODELS_DIR)


def test_t2_f4_03_unicode_vietnamese_and_fullwidth_punctuation_path(tmp_path: Path) -> None:
    u_path = tmp_path / "vid hướng dẫn" / "Chủ đề ： Kiểm tra ⧸ #1.mkv"
    make_synthetic_video(u_path, num_frames=12)

    rec = extract_from_video_file(u_path, "v_unicode", "s_unicode", "kiểm_tra", models_dir=MODELS_DIR)
    assert rec.frames.shape == (12, FEATURE_DIM)
    assert np.all(np.isfinite(rec.frames))


def test_t2_f4_04_blank_solid_color_video_extracts_zero_vectors_no_nan(tmp_path: Path) -> None:
    blank = make_synthetic_video(tmp_path / "blank.mp4", num_frames=15, draw_motion=False)
    rec = extract_from_video_file(blank, "v_blank", "s_blank", "none", models_dir=MODELS_DIR)

    assert rec.frames.shape == (15, FEATURE_DIM)
    assert rec.nmm_frames.shape == (15, NMM_DIM)
    assert np.all(np.isfinite(rec.frames))
    assert np.all(np.isfinite(rec.nmm_frames))


def test_t2_f4_05_resample_sequence_empty_raises_and_single_frame_repeats() -> None:
    with pytest.raises(ValueError):
        resample_sequence(np.zeros((0, FEATURE_DIM), dtype=np.float32), TIME_STEPS)

    one = np.arange(FEATURE_DIM, dtype=np.float32).reshape(1, FEATURE_DIM)
    res = resample_sequence(one, TIME_STEPS)
    assert res.shape == (TIME_STEPS, FEATURE_DIM)
    assert np.all(np.isfinite(res))
    assert np.allclose(res, np.repeat(one, TIME_STEPS, axis=0))


# ===========================================================================
# Feature 5 Boundaries (T2-F5-01 .. 05)
# ===========================================================================


def test_t2_f5_01_vsl_dataset_missing_or_corrupt_npz_raises(tmp_path: Path) -> None:
    with pytest.raises(FileNotFoundError):
        VSLDataset(str(tmp_path / "missing.npz"))

    bad_npz = tmp_path / "bad_keys.npz"
    np.savez_compressed(bad_npz, foo=np.array([1, 2, 3]))
    with pytest.raises((KeyError, ValueError)):
        VSLDataset(str(bad_npz))


def test_t2_f5_02_missing_val_npz_must_not_silently_leak_test_npz(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(
        tmp_path / "data",
        num_classes=4,
        train_per_class=10,
        val_per_class=4,
        test_per_class=4,
        shift_test_labels=True,
    )
    missing_val = tmp_path / "data" / "nonexistent_val.npz"
    log_out = tmp_path / "log.json"
    eval_out = tmp_path / "eval.json"

    try:
        report = finetune_online_vsl(
            train_npz=str(ds["train"]),
            val_npz=str(missing_val),
            test_npz=str(ds["test"]),
            metadata_json=str(ds["metadata"]),
            pretrained_ckpt=str(tmp_path / "no_ckpt.pth"),
            checkpoint_out=str(tmp_path / "best.pth"),
            export_onnx=str(tmp_path / "model.onnx"),
            log_json=str(log_out),
            eval_json=str(eval_out),
            epochs=12,
            batch_size=8,
            lr=3e-3,
        )
    except (FileNotFoundError, ValueError, RuntimeError):
        return  # Explicit error on missing val_npz is compliant

    # If it held out from train instead of raising, val_acc must NOT reflect shifted test_npz
    log = json.loads(log_out.read_text(encoding="utf-8"))
    assert max(log["val_acc"]) >= 75.0 and float(report["top1_accuracy"]) <= 40.0, (
        "finetune_online_vsl silently leaked test_npz as val_npz when val_npz was missing!"
    )


def test_t2_f5_03_single_video_class_assigned_to_train() -> None:
    records = make_records_from_specs([("sole_vid", "sole_signer", "rare_word", 36)])
    assigned = assign_stratified_video_splits(records)
    assert len(assigned) == 1
    assert assigned[0].split == "train"


def test_t2_f5_04_unicode_vietnamese_labels_and_metadata_roundtrip(tmp_path: Path) -> None:
    records = make_records_from_specs(
        [
            ("v1", "s1", "dia_chi", 36),
            ("v2", "s2", "an_uong", 36),
        ]
    )
    records[0].split = "train"
    records[1].split = "test"
    _, meta_path = save_benchmark_npz_and_metadata(
        records,
        {"dia_chi": "địa chỉ", "an_uong": "Ăn uống"},
        tmp_path / "vi_meta",
    )
    raw_text = meta_path.read_text(encoding="utf-8")
    assert "địa chỉ" in raw_text and "Ăn uống" in raw_text
    meta = json.loads(raw_text)
    vi_vals = {v["label_vi"] for v in meta.values()}
    assert vi_vals == {"địa chỉ", "Ăn uống"}


def test_t2_f5_05_nan_sequence_rejected_or_sanitized_before_training(tmp_path: Path) -> None:
    frames = np.zeros((36, FEATURE_DIM), dtype=np.float32)
    frames[5, 10] = np.nan
    nmm = np.zeros((36, NMM_DIM), dtype=np.float32)
    rec = VideoSampleRecord("v_nan", "s_nan", "lbl", frames, nmm, split="train")

    try:
        saved, _ = save_benchmark_npz_and_metadata([rec], {"lbl": "Nhãn"}, tmp_path / "nan_chk")
    except ValueError:
        return  # Rejecting NaN explicitly is valid

    with np.load(saved["train"]) as d:
        assert np.all(np.isfinite(d["sequences"])), "NaN propagated into saved dataset .npz!"


# ===========================================================================
# Feature 6 Boundaries (T2-F6-01 .. 05)
# ===========================================================================


def test_t2_f6_01_missing_train_npz_or_metadata_raises_file_not_found(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data")
    with pytest.raises(FileNotFoundError):
        finetune_online_vsl(
            train_npz=str(tmp_path / "missing_train.npz"),
            val_npz=str(ds["val"]),
            test_npz=str(ds["test"]),
            metadata_json=str(ds["metadata"]),
            checkpoint_out=str(tmp_path / "c.pth"),
            export_onnx=str(tmp_path / "m.onnx"),
            log_json=str(tmp_path / "l.json"),
            eval_json=str(tmp_path / "e.json"),
            epochs=2,
        )


def test_t2_f6_02_batch_size_1_last_batch_avoids_batchnorm1d_crash(tmp_path: Path) -> None:
    # N=3 train samples with batch_size=2 produces a last batch of size 1
    ds = make_separable_npz_splits(
        tmp_path / "data", num_classes=3, train_per_class=1, val_per_class=2, test_per_class=2
    )
    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "no_pre.pth"),
        checkpoint_out=str(tmp_path / "c.pth"),
        export_onnx=str(tmp_path / "m.onnx"),
        log_json=str(tmp_path / "l.json"),
        eval_json=str(tmp_path / "e.json"),
        epochs=3,
        batch_size=2,
    )
    assert report["total_test_samples"] == 6


def test_t2_f6_03_evaluate_signnet_handles_zero_sample_class_without_zerodivision(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    # Keep only class 0 samples in test.npz while model & metadata have 4 classes
    with np.load(tiny_trained_onnx_bundle["test_npz"]) as d:
        mask = d["labels"] == 0
        subset = {k: d[k][mask] for k in d.files}
    sparse_test = tmp_path / "sparse_test.npz"
    np.savez_compressed(sparse_test, **subset)

    report = evaluate_signnet(
        onnx_path=str(tiny_trained_onnx_bundle["onnx_path"]),
        test_npz=str(sparse_test),
        eval_json=str(tmp_path / "sparse_eval.json"),
        metadata_json=str(tiny_trained_onnx_bundle["metadata_json"]),
    )
    assert np.isfinite(float(report["macro_f1"]))
    assert np.isfinite(float(report["val_loss"]))


def test_t2_f6_04_missing_pretrained_ckpt_trains_from_scratch(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data", num_classes=3, train_per_class=6, val_per_class=2, test_per_class=2)
    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "nonexistent_pretrained.pth"),
        checkpoint_out=str(tmp_path / "scratch.pth"),
        export_onnx=str(tmp_path / "scratch.onnx"),
        log_json=str(tmp_path / "scratch_log.json"),
        eval_json=str(tmp_path / "scratch_eval.json"),
        epochs=5,
        batch_size=6,
    )
    assert (tmp_path / "scratch.pth").exists()
    assert report["num_classes"] == 3


def test_t2_f6_05_finetune_aborts_before_epoch1_on_signer_leakage(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data")
    with np.load(ds["test"]) as te:
        te_dict = {k: te[k] for k in te.files}
    with np.load(ds["train"]) as tr:
        shared_signer = str(tr["signer_ids"][0])
    signers = te_dict["signer_ids"].tolist()
    signers[0] = shared_signer
    te_dict["signer_ids"] = np.array(signers)
    leaked_test = tmp_path / "data" / "leaked_test.npz"
    np.savez_compressed(leaked_test, **te_dict)

    ckpt_out = tmp_path / "should_not_exist.pth"
    with pytest.raises((RuntimeError, ValueError)):
        finetune_online_vsl(
            train_npz=str(ds["train"]),
            val_npz=str(ds["val"]),
            test_npz=str(leaked_test),
            metadata_json=str(ds["metadata"]),
            checkpoint_out=str(ckpt_out),
            export_onnx=str(tmp_path / "no.onnx"),
            log_json=str(tmp_path / "no.json"),
            eval_json=str(tmp_path / "no_eval.json"),
            epochs=5,
        )
    assert not ckpt_out.exists()


# ===========================================================================
# Feature 7 Boundaries (T2-F7-01 .. 05)
# ===========================================================================


@pytest.mark.parametrize("batch_size", [1, 7, 32])
def test_t2_f7_01_onnx_dynamic_batch_sizes(
    tiny_trained_onnx_bundle: Dict[str, Any], batch_size: int
) -> None:
    sess = ort.InferenceSession(str(tiny_trained_onnx_bundle["onnx_path"]))
    x = np.random.default_rng(batch_size).standard_normal((batch_size, TIME_STEPS, FEATURE_DIM)).astype(np.float32)
    logits = sess.run(None, {"landmarks": x})[0]
    assert logits.shape == (batch_size, tiny_trained_onnx_bundle["num_classes"])
    assert logits.dtype == np.float32
    assert np.all(np.isfinite(logits))


@pytest.mark.parametrize("bad_shape", [(1, 20, FEATURE_DIM), (1, TIME_STEPS, 100)])
def test_t2_f7_02_onnx_rejects_wrong_sequence_or_feature_dimensions(
    tiny_trained_onnx_bundle: Dict[str, Any], bad_shape: tuple[int, int, int]
) -> None:
    sess = ort.InferenceSession(str(tiny_trained_onnx_bundle["onnx_path"]))
    x = np.zeros(bad_shape, dtype=np.float32)
    with pytest.raises(Exception):
        sess.run(None, {"landmarks": x})


@pytest.mark.parametrize("bad_dtype", [np.float64, np.int32])
def test_t2_f7_03_onnx_rejects_wrong_input_dtype(
    tiny_trained_onnx_bundle: Dict[str, Any], bad_dtype: Any
) -> None:
    sess = ort.InferenceSession(str(tiny_trained_onnx_bundle["onnx_path"]))
    x = np.zeros((1, TIME_STEPS, FEATURE_DIM), dtype=bad_dtype)
    with pytest.raises(Exception):
        sess.run(None, {"landmarks": x})


def test_t2_f7_04_public_signnet_int8_all_zero_input_returns_finite_logits() -> None:
    sess = ort.InferenceSession(str(PUBLIC_SIGNNET_INT8_ONNX))
    x = np.zeros((1, TIME_STEPS, FEATURE_DIM), dtype=np.float32)
    logits = sess.run(None, {"landmarks": x})[0]
    assert logits.shape == (1, 161)
    assert np.all(np.isfinite(logits))


def test_t2_f7_05_js_signnet_inference_rejects_unloaded_and_wrong_length() -> None:
    js = """
    import { pathToFileURL } from 'node:url';
    import path from 'node:path';
    const mod = await import(pathToFileURL(path.resolve('src/domains/sign-recognition/signNetInference.js')).href);
    const engine = new mod.SignNetInference();
    const results = {};
    const validSeq = Array.from({ length: 35 }, () => new Array(162).fill(0));
    const shortSeq = Array.from({ length: 20 }, () => new Array(162).fill(0));
    try { await engine.predict(validSeq); results.unloaded = 'NO_ERROR'; }
    catch (e) { results.unloaded = e.message; }
    try { await engine.predict(shortSeq); results.shortLen = 'NO_ERROR'; }
    catch (e) { results.shortLen = e.message; }
    console.log(JSON.stringify(results));
    """
    proc = run_node_esm(js)
    assert proc.returncode == 0, f"Node failed: {proc.stderr}"
    res = json.loads(proc.stdout.strip().splitlines()[-1])
    assert res["unloaded"] != "NO_ERROR"
    assert res["shortLen"] != "NO_ERROR"


# ===========================================================================
# Feature 8 Boundaries (T2-F8-01 .. 05)
# ===========================================================================


def test_t2_f8_01_cli_nonexistent_video_exits_nonzero(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(tmp_path / "missing_clip.mp4"),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
        ]
    )
    assert proc.returncode != 0


def test_t2_f8_02_cli_missing_input_or_bogus_flag_exits_2() -> None:
    proc_no_args = run_cli(["-m", "src.khkt_signcam.ml.backtest_video"])
    proc_bogus = run_cli(["-m", "src.khkt_signcam.ml.backtest_video", "--bogus-flag"])
    assert proc_no_args.returncode == 2
    assert proc_bogus.returncode == 2


def test_t2_f8_03_silent_blank_video_falls_back_to_single_full_window(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    blank = make_synthetic_video(tmp_path / "silent_blank.mp4", num_frames=20, draw_motion=False)
    out_json = tmp_path / "blank_out.json"
    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(blank),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"CLI failed: {proc.stderr}"
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["num_windows"] == 1
    assert data["windows"][0]["start_frame"] == 0
    assert data["windows"][0]["end_frame"] == 20


def test_t2_f8_04_unicode_video_and_nested_out_json_dir_creation(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vid = make_synthetic_video(tmp_path / "vid hướng dẫn" / "Chủ đề ： Test ⧸ #1.mkv", num_frames=24)
    out_json = tmp_path / "nested" / "sub dir" / "báo_cáo.json"

    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(vid),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"Unicode CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert out_json.exists()
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["total_frames"] == 24


def test_t2_f8_05_topk_clamped_gracefully_against_num_classes(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vid = make_synthetic_video(tmp_path / "topk_test.mp4", num_frames=24)
    out_1 = tmp_path / "top1.json"
    out_10 = tmp_path / "top10.json"

    for k, out_p in ((1, out_1), (10, out_10)):
        proc = run_cli(
            [
                "-m", "src.khkt_signcam.ml.backtest_video",
                "--video", str(vid),
                "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
                "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
                "--top-k", str(k),
                "--out-json", str(out_p),
            ]
        )
        assert proc.returncode == 0, f"CLI top-k={k} failed: {proc.stderr}"

    d1 = json.loads(out_1.read_text(encoding="utf-8"))
    d10 = json.loads(out_10.read_text(encoding="utf-8"))
    assert len(d1["windows"][0]["predictions"]) == 1
    assert len(d10["windows"][0]["predictions"]) == tiny_trained_onnx_bundle["num_classes"]
