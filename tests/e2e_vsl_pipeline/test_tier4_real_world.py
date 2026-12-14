"""
Tier 4 E2E Tests: Real-World Application Scenarios (6 tests: T4-01 .. T4-06).
Validates the real 33 tutorial videos in C:\\Users\\ADMIN\\Desktop\\vid hướng dẫn,
leakage-free 3-way .npz splits, SignNet Top-1 >= 90% & val_loss < 0.5, PyTorch/ONNX parity,
and real batch + single-video CLI execution. Never silently skips when M2/M3 artifacts are missing.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path
from typing import Any, Dict, List

import cv2
import numpy as np
import onnxruntime as ort
import pytest
import torch

from src.khkt_signcam.data.video_landmark_extractor import FEATURE_DIM, NMM_DIM, TIME_STEPS
from src.khkt_signcam.ml.eval_signnet import evaluate_signnet
from src.khkt_signcam.ml.finetune_online_vsl import _assert_zero_leakage
from src.khkt_signcam.ml.models.signnet import SignNet
from tests.e2e_vsl_pipeline.conftest import (
    REPO_ROOT,
    discover_real_3way_dataset,
    discover_real_eval_report,
    discover_real_manifest,
    discover_real_model_artifacts,
    discover_real_video_dir,
    list_real_videos,
    run_cli,
)

pytestmark = pytest.mark.tier4


def test_t4_01_real_33_video_corpus_inventory_unicode_and_cache_integrity() -> None:
    vdir = discover_real_video_dir()
    videos = list_real_videos(vdir)
    assert len(videos) == 33, f"Expected 33 videos in {vdir}, found {len(videos)}"

    exts = {p.suffix.lower() for p in videos}
    assert {".mkv", ".mp4", ".webm"}.issubset(exts), f"Unexpected extension mix: {exts}"

    for vp in videos:
        cap = cv2.VideoCapture(str(vp))
        try:
            assert cap.isOpened(), f"OpenCV failed to open real video: {vp}"
            frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            assert frame_count > 0, f"Zero frames reported for {vp}"
        finally:
            cap.release()

    manifest_path, manifest_data = discover_real_manifest()
    entries: List[Dict[str, Any]]
    if isinstance(manifest_data, list):
        entries = manifest_data
    elif isinstance(manifest_data, dict) and isinstance(manifest_data.get("videos"), list):
        entries = manifest_data["videos"]
    elif isinstance(manifest_data, dict):
        entries = list(manifest_data.values())
    else:
        raise AssertionError(f"Unsupported manifest structure in {manifest_path}")

    assert len(entries) == 33, f"Expected 33 entries in {manifest_path}, got {len(entries)}"
    video_ids = {str(e["video_id"]) for e in entries}
    signer_ids = {str(e["signer_id"]) for e in entries}
    assert len(video_ids) == 33
    assert len(signer_ids) == 11

    interim_dir = REPO_ROOT / "data" / "interim"
    for entry in entries:
        vid = str(entry["video_id"])
        cache_candidates = [
            Path(str(entry["cache_path"])) if entry.get("cache_path") else None,
            interim_dir / f"{vid}.npz",
            interim_dir / "vid33" / f"{vid}.npz",
            interim_dir / "real_vsl_33" / f"{vid}.npz",
        ]
        cache_file = next((c for c in cache_candidates if c is not None and c.exists()), None)
        assert cache_file is not None, (
            f"Missing interim landmark cache for video_id='{vid}' in {interim_dir}"
        )
        with np.load(cache_file) as cached:
            arr = cached["frames"] if "frames" in cached else cached["sequences"]
            assert arr.ndim == 2 and arr.shape[1] == FEATURE_DIM and arr.shape[0] > 0
            assert arr.dtype == np.float32
            assert np.all(np.isfinite(arr)), f"NaN/Inf in cached landmarks for {vid}"
            if "nmm_frames" in cached:
                nmm = cached["nmm_frames"]
                assert nmm.shape == (arr.shape[0], NMM_DIM)
                assert np.all(np.isfinite(nmm))


def test_t4_02_real_world_leakage_free_3way_split_and_metadata_parity() -> None:
    ds = discover_real_3way_dataset()
    _assert_zero_leakage(str(ds["train"]), str(ds["val"]), str(ds["test"]))

    required_keys = {"sequences", "nmm_sequences", "labels", "label_names", "video_ids", "signer_ids"}
    vid_sets: Dict[str, set[str]] = {}
    sig_sets: Dict[str, set[str]] = {}
    counts: Dict[str, int] = {}

    for split_name in ("train", "val", "test"):
        with np.load(ds[split_name]) as d:
            assert required_keys.issubset(set(d.files)), (
                f"{ds[split_name]} missing required keys: {required_keys - set(d.files)}"
            )
            seqs = d["sequences"]
            nmms = d["nmm_sequences"]
            assert seqs.ndim == 3 and seqs.shape[1:] == (TIME_STEPS, FEATURE_DIM)
            assert seqs.dtype == np.float32
            assert nmms.ndim == 3 and nmms.shape[1:] == (TIME_STEPS, NMM_DIM)
            assert np.all(np.isfinite(seqs))
            assert np.all(np.isfinite(nmms))
            vid_sets[split_name] = set(d["video_ids"].tolist())
            sig_sets[split_name] = set(d["signer_ids"].tolist())
            counts[split_name] = int(len(d["labels"]))
            assert counts[split_name] > 0

    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        assert vid_sets[a].isdisjoint(vid_sets[b]), f"video_id leakage {a} vs {b}: {vid_sets[a] & vid_sets[b]}"
        assert sig_sets[a].isdisjoint(sig_sets[b]), f"signer_id leakage {a} vs {b}: {sig_sets[a] & sig_sets[b]}"

    meta = json.loads(ds["metadata"].read_text(encoding="utf-8"))
    for split_name, expected_n in counts.items():
        meta_sum = sum(int(entry[f"{split_name}_samples"]) for entry in meta.values())
        assert meta_sum == expected_n, f"Metadata {split_name}_samples={meta_sum} != npz {expected_n}"


def test_t4_03_real_held_out_signnet_accuracy_and_val_loss_gate(tmp_path: Path) -> None:
    ds = discover_real_3way_dataset()
    models = discover_real_model_artifacts()
    persisted_eval_path = discover_real_eval_report()
    persisted_eval = json.loads(persisted_eval_path.read_text(encoding="utf-8"))

    live_eval_path = tmp_path / "live_held_out_eval.json"
    live_report = evaluate_signnet(
        onnx_path=str(models["onnx"]),
        test_npz=str(ds["test"]),
        eval_json=str(live_eval_path),
        metadata_json=str(ds["metadata"]),
    )

    assert float(live_report["top1_accuracy"]) >= 90.0, (
        f"Held-out Top-1 accuracy {live_report['top1_accuracy']}% < 90.0%"
    )
    assert float(live_report["val_loss"]) < 0.5, (
        f"Held-out val_loss {live_report['val_loss']} >= 0.5"
    )
    assert float(persisted_eval["top1_accuracy"]) == float(live_report["top1_accuracy"])
    assert abs(float(persisted_eval["val_loss"]) - float(live_report["val_loss"])) < 1e-3


def test_t4_04_pytorch_vs_self_contained_onnx_parity_on_real_held_out_samples(tmp_path: Path) -> None:
    ds = discover_real_3way_dataset()
    models = discover_real_model_artifacts()

    iso_dir = tmp_path / "isolated_real_onnx"
    iso_dir.mkdir(parents=True, exist_ok=True)
    iso_onnx = iso_dir / models["onnx"].name
    shutil.copy2(models["onnx"], iso_onnx)

    meta = json.loads(ds["metadata"].read_text(encoding="utf-8"))
    num_classes = len(meta)

    ckpt = torch.load(models["ckpt"], map_location="cpu", weights_only=True)
    state = ckpt.get("model_state_dict", ckpt)
    pt_model = SignNet(num_classes=int(ckpt.get("num_classes", num_classes)))
    pt_model.load_state_dict(state)
    pt_model.eval()

    with np.load(ds["test"]) as te:
        x_test = te["sequences"].astype(np.float32)

    sess = ort.InferenceSession(str(iso_onnx))

    # 1. batch=1 single-sample parity
    with torch.no_grad():
        pt_one = pt_model(torch.from_numpy(x_test[:1])).numpy()
    onnx_one = sess.run(None, {"landmarks": x_test[:1]})[0]
    assert np.max(np.abs(pt_one - onnx_one)) < 1e-4

    # 2. batch=N parity across held-out split
    with torch.no_grad():
        pt_all = pt_model(torch.from_numpy(x_test)).numpy()
    onnx_all = sess.run(None, {"landmarks": x_test})[0]

    max_diff = float(np.max(np.abs(pt_all - onnx_all)))
    assert max_diff < 1e-4, f"Real held-out PyTorch vs ONNX max_abs_diff={max_diff}"
    assert np.array_equal(np.argmax(pt_all, axis=1), np.argmax(onnx_all, axis=1))


@pytest.mark.slow
def test_t4_05_full_33_video_batch_backtest_cli(tmp_path: Path) -> None:
    vdir = discover_real_video_dir()
    ds = discover_real_3way_dataset()
    models = discover_real_model_artifacts()
    out_json = tmp_path / "batch_33_backtest.json"

    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video-dir", str(vdir),
            "--onnx", str(models["onnx"]),
            "--metadata", str(ds["metadata"]),
            "--top-k", "3",
            "--out-json", str(out_json),
        ],
        timeout=600,
    )
    assert proc.returncode == 0, f"33-video batch CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert out_json.exists()

    report = json.loads(out_json.read_text(encoding="utf-8"))
    entries = report.get("videos") or report.get("results") or []
    assert len(entries) == 33, f"Expected 33 backtested videos, got {len(entries)}"
    for item in entries:
        assert item["total_frames"] > 0
        assert item["num_windows"] >= 1
        assert len(item["windows"]) == item["num_windows"]
        for w in item["windows"]:
            assert len(w["predictions"]) >= 1
            for p in w["predictions"]:
                assert np.isfinite(float(p["confidence"]))


@pytest.mark.slow
def test_t4_06_single_video_cli_end_to_end_on_real_unicode_video(tmp_path: Path) -> None:
    vdir = discover_real_video_dir()
    ds = discover_real_3way_dataset()
    models = discover_real_model_artifacts()

    target_webm = vdir / "Chủ đề： Thiên nhiên #1.webm"
    if not target_webm.exists():
        target_webm = sorted(list_real_videos(vdir), key=lambda p: p.stat().st_size)[0]

    out_json = tmp_path / "single_real_backtest.json"
    proc = run_cli(
        [
            "-m", "src.khkt_signcam.ml.backtest_video",
            "--video", str(target_webm),
            "--onnx", str(models["onnx"]),
            "--metadata", str(ds["metadata"]),
            "--top-k", "3",
            "--out-json", str(out_json),
        ],
        timeout=180,
    )
    assert proc.returncode == 0, f"Single-video CLI failed:\nSTDOUT:{proc.stdout}\nSTDERR:{proc.stderr}"
    assert "BACKTEST VSL VIDEO" in proc.stdout
    assert out_json.exists()

    data = json.loads(out_json.read_text(encoding="utf-8"))
    assert Path(data["video_path"]).name == target_webm.name
    assert data["total_frames"] > 0
    assert data["fps"] > 0
    assert data["num_windows"] >= 1
    assert len(data["windows"][0]["predictions"]) >= 1
