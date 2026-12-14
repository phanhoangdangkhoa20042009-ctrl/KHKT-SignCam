"""
Tier 3 E2E Tests: Pairwise Cross-Feature Combinations (10 tests: T3-01 .. T3-10).
Zero fake mocks; chains real Python extractors, splitters, datasets, SignNet, ONNX Runtime,
CLIs, and Node ESM JS contract parity.
"""

from __future__ import annotations

import json
import math
import shutil
from pathlib import Path
from typing import Any, Dict, List

import numpy as np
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
    extract_active_segments_from_video_file,
    extract_from_video_file,
    segment_active_sign_windows,
)
from src.khkt_signcam.ml.backtest_video import run_backtest_on_arrays
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset
from src.khkt_signcam.ml.eval_signnet import _cross_entropy_loss, evaluate_signnet
from src.khkt_signcam.ml.finetune_online_vsl import finetune_online_vsl
from src.khkt_signcam.ml.models.signnet import SignNet
from tests.e2e_vsl_pipeline.conftest import (
    LEFT_HAND_PRESENCE_IDX,
    LEFT_HAND_WRIST_REL_SLICE,
    MODELS_DIR,
    PUBLIC_SIGNNET_INT8_ONNX,
    RIGHT_HAND_PRESENCE_IDX,
    RIGHT_HAND_WRIST_REL_SLICE,
    make_canonical_162_sequence,
    make_canonical_hand,
    make_canonical_pose,
    make_separable_npz_splits,
    make_synthetic_video,
    normalize_segment_tuple,
    run_cli,
    run_node_esm,
)

pytestmark = pytest.mark.tier3


def test_t3_01_f1_x_f2_build_frame_vectors_into_active_segmentation() -> None:
    vecs_162: List[np.ndarray] = []
    vecs_16: List[np.ndarray] = []

    for t in range(80):
        if 10 <= t < 26 or 50 <= t < 68:
            phase = t * 0.25
            pose = make_canonical_pose(
                left_wrist=(0.30 + 0.08 * math.sin(phase), 0.50, 0.0),
                right_wrist=(0.70 - 0.08 * math.cos(phase), 0.50, 0.0),
            )
            lh = make_canonical_hand(
                wrist=(0.25 + 0.08 * math.sin(phase), 0.50, 0.05),
                finger_spread=1.0 + 0.2 * math.sin(phase),
            )
            rh = make_canonical_hand(
                wrist=(0.75 - 0.08 * math.cos(phase), 0.50, 0.05),
                finger_spread=1.0 + 0.2 * math.cos(phase),
            )
            blend = {"jawOpen": 0.4, "browInnerUp": 0.2}
        else:
            pose, lh, rh, blend = None, None, None, None

        v162, v16 = build_frame_vectors(pose, lh, rh, blend)
        vecs_162.append(v162)
        vecs_16.append(v16)

    arr_162 = np.stack(vecs_162)
    arr_16 = np.stack(vecs_16)
    segments = [
        normalize_segment_tuple(item)
        for item in segment_active_sign_windows(arr_162, arr_16, min_frames=8, max_gap_frames=4, padding_frames=2)
    ]

    assert len(segments) == 2
    for s, e, seg_162, seg_nmm in segments:
        assert 0 <= s < e <= 80
        assert seg_nmm is not None and seg_nmm.shape == (e - s, NMM_DIM)
        assert np.any(seg_162[:, LEFT_HAND_PRESENCE_IDX] > 0.5)
        assert np.any(seg_162[:, RIGHT_HAND_PRESENCE_IDX] > 0.5)


def test_t3_02_f2_x_f3_multi_window_segmentation_preserves_video_and_signer_disjointness() -> None:
    records: List[VideoSampleRecord] = []
    for s_idx in range(6):
        signer_id = f"signer_{s_idx:02d}"
        for v_idx in range(2):
            vid_id = f"vid_s{s_idx}_v{v_idx}"
            lbl = f"class_{v_idx}"
            seq = make_canonical_162_sequence(85, active_ranges=[(10, 26), (52, 68)])
            nmm = np.full((85, NMM_DIM), 0.1 * (s_idx + 1), dtype=np.float32)
            for _s, _e, seg_162, seg_nmm in [
                normalize_segment_tuple(x) for x in segment_active_sign_windows(seq, nmm, min_frames=8)
            ]:
                records.append(
                    VideoSampleRecord(
                        video_id=vid_id,
                        signer_id=signer_id,
                        label=lbl,
                        frames=seg_162,
                        nmm_frames=seg_nmm if seg_nmm is not None else np.zeros((len(seg_162), NMM_DIM), dtype=np.float32),
                    )
                )

    assert len(records) >= 24
    for splitter in (
        lambda r: assign_video_splits(r, val_ratio=0.2, test_ratio=0.2),
        assign_stratified_video_splits,
    ):
        split_recs = splitter(records)
        signer_splits: Dict[str, set[str]] = {}
        video_splits: Dict[str, set[str]] = {}
        for rec in split_recs:
            signer_splits.setdefault(rec.signer_id, set()).add(rec.split)
            video_splits.setdefault(rec.video_id, set()).add(rec.split)
        assert all(len(sp) == 1 for sp in signer_splits.values()), f"Signer split leak: {signer_splits}"
        assert all(len(sp) == 1 for sp in video_splits.values()), f"Video split leak: {video_splits}"


def test_t3_03_f1_x_f4_video_extraction_obeys_canonical_162_invariants(tmp_path: Path) -> None:
    vid = make_synthetic_video(tmp_path / "canonical_check.mp4", num_frames=16)
    rec = extract_from_video_file(vid, "vid_canon", "signer_canon", "word_x", models_dir=MODELS_DIR)

    assert rec.frames.shape == (16, FEATURE_DIM) and rec.frames.dtype == np.float32
    assert rec.nmm_frames.shape == (16, NMM_DIM) and rec.nmm_frames.dtype == np.float32
    assert np.all(np.isfinite(rec.frames))
    assert np.all(np.isfinite(rec.nmm_frames))

    # Canonical presence flags must be strictly 0.0 or 1.0, and wrist relative xyz must be 0
    for row in rec.frames:
        assert row[LEFT_HAND_PRESENCE_IDX] in (0.0, 1.0)
        assert row[RIGHT_HAND_PRESENCE_IDX] in (0.0, 1.0)
        assert np.allclose(row[LEFT_HAND_WRIST_REL_SLICE], 0.0, atol=1e-6)
        assert np.allclose(row[RIGHT_HAND_WRIST_REL_SLICE], 0.0, atol=1e-6)


def test_t3_04_f3_x_f5_stratified_split_to_npz_and_metadata_zero_leakage(tmp_path: Path) -> None:
    records: List[VideoSampleRecord] = []
    for c_idx in range(3):
        for s_idx in range(5):
            vid_id = f"vid_c{c_idx}_s{s_idx}"
            signer_id = f"signer_{s_idx}"
            for _ in range(2):
                records.append(
                    VideoSampleRecord(
                        video_id=vid_id,
                        signer_id=signer_id,
                        label=f"tu_{c_idx}",
                        frames=make_canonical_162_sequence(40, [(5, 30)]),
                        nmm_frames=np.zeros((40, NMM_DIM), dtype=np.float32),
                    )
                )

    assigned = assign_stratified_video_splits(records)
    saved, meta_path = save_benchmark_npz_and_metadata(
        assigned, {f"tu_{i}": f"Từ {i}" for i in range(3)}, tmp_path / "out_ds"
    )
    meta = json.loads(meta_path.read_text(encoding="utf-8"))

    vid_sets: Dict[str, set[str]] = {}
    sig_sets: Dict[str, set[str]] = {}
    split_counts: Dict[str, int] = {}
    for sp, npz_p in saved.items():
        with np.load(npz_p) as d:
            vid_sets[sp] = set(d["video_ids"].tolist())
            sig_sets[sp] = set(d["signer_ids"].tolist())
            split_counts[sp] = int(len(d["labels"]))

    splits = list(saved.keys())
    for i in range(len(splits)):
        for j in range(i + 1, len(splits)):
            a, b = splits[i], splits[j]
            assert vid_sets[a].isdisjoint(vid_sets[b]), f"video_id overlap {a}/{b}"
            assert sig_sets[a].isdisjoint(sig_sets[b]), f"signer_id overlap {a}/{b}"

    for sp, count in split_counts.items():
        meta_sum = sum(int(entry[f"{sp}_samples"]) for entry in meta.values())
        assert meta_sum == count


def test_t3_05_f4_x_f5_unicode_multiformat_videos_to_vsl_dataset(tmp_path: Path) -> None:
    vdir = tmp_path / "vid hướng dẫn"
    video_specs = [
        ("Chủ đề ： Xin chào #1.mp4", "s1", "xin_chao"),
        ("Chủ đề ： Xin chào #2.mkv", "s2", "xin_chao"),
        ("Chủ đề ： Xin chào #3.avi", "s3", "xin_chao"),
        ("Chủ đề ： Xin chào #4.mp4", "s4", "xin_chao"),
        ("Cảm ơn ⧸ Phần 1.mp4", "s5", "cam_on"),
        ("Cảm ơn ⧸ Phần 2.mkv", "s6", "cam_on"),
        ("Cảm ơn ⧸ Phần 3.avi", "s7", "cam_on"),
        ("Cảm ơn ⧸ Phần 4.mp4", "s8", "cam_on"),
    ]
    all_records: List[VideoSampleRecord] = []
    for fname, signer_id, lbl in video_specs:
        vp = make_synthetic_video(vdir / fname, num_frames=12)
        recs = extract_active_segments_from_video_file(
            video_path=vp,
            video_id=vp.stem,
            signer_id=signer_id,
            label=lbl,
            models_dir=MODELS_DIR,
            fallback_on_empty=True,
        )
        all_records.extend(recs)

    assigned = assign_stratified_video_splits(all_records)
    saved, _ = save_benchmark_npz_and_metadata(
        assigned, {"xin_chao": "Xin chào", "cam_on": "Cảm ơn"}, tmp_path / "built_ds"
    )
    assert "train" in saved and "test" in saved

    ds_train = VSLDataset(str(saved["train"]), augment=False)
    assert len(ds_train) >= 1
    for i in range(len(ds_train)):
        x, _ = ds_train[i]
        assert x.shape == (TIME_STEPS, FEATURE_DIM)
        assert torch.all(torch.isfinite(x))


def test_t3_06_f5_x_f6_npz_dataset_to_leakage_checked_finetuning(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data", num_classes=4, train_per_class=12, val_per_class=4, test_per_class=4)
    ckpt_out = tmp_path / "ft.pth"
    onnx_out = tmp_path / "ft.onnx"
    log_out = tmp_path / "ft_log.json"
    eval_out = tmp_path / "ft_eval.json"

    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "no_pre.pth"),
        checkpoint_out=str(ckpt_out),
        export_onnx=str(onnx_out),
        log_json=str(log_out),
        eval_json=str(eval_out),
        epochs=18,
        batch_size=8,
        lr=3e-3,
    )

    assert float(report["top1_accuracy"]) >= 90.0
    assert float(report["val_loss"]) < 0.5
    re_eval = evaluate_signnet(
        onnx_path=str(onnx_out),
        test_npz=str(ds["test"]),
        eval_json=str(tmp_path / "re_eval.json"),
        metadata_json=str(ds["metadata"]),
    )
    assert re_eval["top1_accuracy"] == report["top1_accuracy"]


def test_t3_07_f6_x_f7_finetuned_ckpt_vs_isolated_onnx_parity(tmp_path: Path) -> None:
    ds = make_separable_npz_splits(tmp_path / "data", num_classes=4, train_per_class=12, val_per_class=4, test_per_class=4)
    ckpt_out = tmp_path / "ft.pth"
    onnx_out = tmp_path / "ft.onnx"

    report = finetune_online_vsl(
        train_npz=str(ds["train"]),
        val_npz=str(ds["val"]),
        test_npz=str(ds["test"]),
        metadata_json=str(ds["metadata"]),
        pretrained_ckpt=str(tmp_path / "no_pre.pth"),
        checkpoint_out=str(ckpt_out),
        export_onnx=str(onnx_out),
        log_json=str(tmp_path / "log.json"),
        eval_json=str(tmp_path / "eval.json"),
        epochs=15,
        batch_size=8,
        lr=3e-3,
    )

    iso_dir = tmp_path / "isolated"
    iso_dir.mkdir(parents=True, exist_ok=True)
    iso_onnx = iso_dir / "model_only.onnx"
    shutil.copy2(onnx_out, iso_onnx)

    ckpt = torch.load(ckpt_out, map_location="cpu", weights_only=True)
    pt_model = SignNet(num_classes=4)
    pt_model.load_state_dict(ckpt["model_state_dict"])
    pt_model.eval()

    with np.load(ds["test"]) as te:
        x_test = te["sequences"].astype(np.float32)
        y_test = te["labels"].astype(np.int64)

    with torch.no_grad():
        pt_logits = pt_model(torch.from_numpy(x_test)).numpy()

    sess = ort.InferenceSession(str(iso_onnx))
    onnx_logits = sess.run(None, {"landmarks": x_test})[0]

    max_diff = float(np.max(np.abs(pt_logits - onnx_logits)))
    assert max_diff < 1e-4, f"PyTorch/ONNX max_abs_diff={max_diff}"
    assert np.array_equal(np.argmax(pt_logits, axis=1), np.argmax(onnx_logits, axis=1))
    pt_acc = round(float(np.mean(np.argmax(pt_logits, axis=1) == y_test) * 100.0), 2)
    pt_loss = round(_cross_entropy_loss(pt_logits, y_test), 4)
    assert pt_acc == report["top1_accuracy"]
    assert abs(pt_loss - float(report["val_loss"])) < 1e-3


def test_t3_08_f2_x_f8_segmentation_into_backtest_on_arrays(
    tiny_trained_onnx_bundle: Dict[str, Any],
) -> None:
    seq = make_canonical_162_sequence(90, active_ranges=[(10, 26), (54, 72)])
    windows = run_backtest_on_arrays(
        seq,
        onnx_path=str(tiny_trained_onnx_bundle["onnx_path"]),
        metadata_json=str(tiny_trained_onnx_bundle["metadata_json"]),
        top_k=3,
        segment_active=True,
    )
    assert len(windows) == 2
    assert windows[0]["start_frame"] <= 10 and windows[0]["end_frame"] >= 26
    assert windows[1]["start_frame"] <= 54 and windows[1]["end_frame"] >= 72
    for w in windows:
        confs = [p["confidence"] for p in w["predictions"]]
        assert len(confs) == 3
        assert confs == sorted(confs, reverse=True)


def test_t3_09_f4_x_f8_unicode_video_cli_end_to_end(
    tmp_path: Path, tiny_trained_onnx_bundle: Dict[str, Any]
) -> None:
    vid = make_synthetic_video(
        tmp_path / "vid hướng dẫn" / "Chủ đề ： Cuối kì ⧸ #9.mkv", num_frames=26
    )
    out_json = tmp_path / "cli_out" / "ket_qua.json"

    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(vid),
            "--onnx", str(tiny_trained_onnx_bundle["onnx_path"]),
            "--metadata", str(tiny_trained_onnx_bundle["metadata_json"]),
            "--out-json", str(out_json),
        ]
    )
    assert proc.returncode == 0, f"CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert out_json.exists()
    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert data["total_frames"] == 26
    assert data["num_windows"] >= 1
    assert len(data["windows"][0]["predictions"]) >= 1


def test_t3_10_f1_f7_cross_language_python_vs_js_162_parity_and_onnx_contract() -> None:
    pose = make_canonical_pose()
    lh = make_canonical_hand(wrist=(0.25, 0.50, 0.05), palm_scale=0.10, finger_spread=1.1)
    rh = make_canonical_hand(wrist=(0.75, 0.48, 0.02), palm_scale=0.12, finger_spread=0.9)

    py_vec_162, _ = build_frame_vectors(pose, lh, rh, None)

    payload = json.dumps(
        {
            "pose": [{"x": p[0], "y": p[1], "z": p[2]} for p in pose],
            "leftHand": [{"x": p[0], "y": p[1], "z": p[2]} for p in lh],
            "rightHand": [{"x": p[0], "y": p[1], "z": p[2]} for p in rh],
        }
    )
    js = f"""
    import {{ pathToFileURL }} from 'node:url';
    import path from 'node:path';
    const obs = await import(pathToFileURL(path.resolve('src/recognition/features/observerFeatures.js')).href);
    const sni = await import(pathToFileURL(path.resolve('src/domains/sign-recognition/signNetInference.js')).href);
    const inp = {payload};
    const vec = obs.extractObserverFrameVector(inp.pose, inp.leftHand, inp.rightHand, {{ isLeftHanded: false }});
    const engine = new sni.SignNetInference();
    console.log(JSON.stringify({{
      vec,
      labelCount: sni.VSL_161_LABELS.length,
      sequenceLength: engine.sequenceLength,
      featureDim: engine.featureDim,
      numClasses: engine.numClasses,
    }}));
    """
    proc = run_node_esm(js)
    assert proc.returncode == 0, f"Node parity runner failed:\n{proc.stderr}"
    js_out = json.loads(proc.stdout.strip().splitlines()[-1])
    js_vec = np.asarray(js_out["vec"], dtype=np.float32)

    assert js_vec.shape == (FEATURE_DIM,)
    max_diff = float(np.max(np.abs(py_vec_162 - js_vec)))
    assert max_diff < 1e-5, f"Python vs JS 162-dim parity drift max_abs_diff={max_diff}"

    # Verify public/models/signnet_int8.onnx matches JS SignNetInference contract
    sess = ort.InferenceSession(str(PUBLIC_SIGNNET_INT8_ONNX))
    inp_meta = sess.get_inputs()[0]
    out_meta = sess.get_outputs()[0]
    assert inp_meta.name == "landmarks"
    assert inp_meta.shape[1:] == [js_out["sequenceLength"], js_out["featureDim"]]
    assert out_meta.shape[1] == js_out["numClasses"] == js_out["labelCount"] == 161
