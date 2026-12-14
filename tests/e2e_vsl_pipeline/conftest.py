"""
Shared fixtures, opaque-box builders, CLI runners, and Tier-4 artifact discovery
for tests/e2e_vsl_pipeline/.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import cv2
import numpy as np
import pytest
import torch

from src.khkt_signcam.data.video_landmark_extractor import VideoSampleRecord
from src.khkt_signcam.ml.models.signnet import SignNet

REPO_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = REPO_ROOT / "public" / "models"
PUBLIC_SIGNNET_INT8_ONNX = MODELS_DIR / "signnet_int8.onnx"
LEGACY_REAL_VSL_TRAIN_NPZ = REPO_ROOT / "data" / "processed" / "real_vsl_train.npz"
LEGACY_REAL_VSL_TEST_NPZ = REPO_ROOT / "data" / "processed" / "real_vsl_test.npz"
LEGACY_REAL_VSL_METADATA = REPO_ROOT / "data" / "processed" / "real_vsl_metadata.json"
DEFAULT_REAL_VIDEO_DIR = Path(r"C:\Users\ADMIN\Desktop\vid hướng dẫn")

FEATURE_DIM = 162
NMM_DIM = 16
TIME_STEPS = 35

# Canonical 162-dim frame layout indices (PROJECT.md § Interface Contracts)
LEFT_ARM_SLICE = slice(0, 10)
RIGHT_ARM_SLICE = slice(10, 20)
LEFT_HAND_SLICE = slice(20, 89)
LEFT_HAND_WRIST_REL_SLICE = slice(20, 23)
LEFT_HAND_TIP_DISTS_SLICE = slice(83, 88)
LEFT_HAND_PRESENCE_IDX = 88
RIGHT_HAND_SLICE = slice(89, 158)
RIGHT_HAND_WRIST_REL_SLICE = slice(89, 92)
RIGHT_HAND_TIP_DISTS_SLICE = slice(152, 157)
RIGHT_HAND_PRESENCE_IDX = 157
INTER_HAND_SLICE = slice(158, 162)

NMM_KEYS: Tuple[str, ...] = (
    "browInnerUp",
    "browDownLeft",
    "browDownRight",
    "browOuterUpLeft",
    "browOuterUpRight",
    "eyeSquintLeft",
    "eyeSquintRight",
    "jawOpen",
    "mouthClose",
    "mouthSmileLeft",
    "mouthSmileRight",
    "mouthFrownLeft",
    "mouthFrownRight",
    "mouthPucker",
    "cheekPuff",
    "noseSneerLeft",
)

VIDEO_EXTENSIONS = {".mkv", ".mp4", ".webm", ".avi", ".mov"}


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "tier1: Isolated feature coverage (40 tests)")
    config.addinivalue_line("markers", "tier2: Boundary, negative, and corner cases (40 tests)")
    config.addinivalue_line("markers", "tier3: Pairwise cross-feature E2E combinations (10 tests)")
    config.addinivalue_line("markers", "tier4: Real-world 33-video & trained model scenarios (6 tests)")
    config.addinivalue_line("markers", "slow: Long-running real-world MediaPipe or 33-video backtests")


def normalize_segment_tuple(
    item: Tuple[Any, ...],
) -> Tuple[int, int, np.ndarray, Optional[np.ndarray]]:
    """
    Normalize both (start, end, seg_162, seg_nmm) and (seg_162, seg_nmm, start, end)
    while strictly validating bounds, dtypes, shapes, and finiteness.
    """
    assert isinstance(item, tuple) and len(item) == 4, f"Expected 4-tuple segment, got {type(item)} len={len(item)}"
    if isinstance(item[0], (int, np.integer)) and isinstance(item[1], (int, np.integer)):
        start, end, seg_162, seg_nmm = item
    elif isinstance(item[2], (int, np.integer)) and isinstance(item[3], (int, np.integer)):
        seg_162, seg_nmm, start, end = item
    else:
        raise AssertionError(f"Unrecognized segment tuple types: {[type(x) for x in item]}")

    start_i = int(start)
    end_i = int(end)
    arr_162 = np.asarray(seg_162)
    assert arr_162.ndim == 2 and arr_162.shape[1] == FEATURE_DIM, f"Unexpected seg_162 shape: {arr_162.shape}"
    assert arr_162.shape[0] == end_i - start_i, (
        f"Segment length {arr_162.shape[0]} != end-start ({end_i - start_i})"
    )
    assert np.all(np.isfinite(arr_162)), "seg_162 contains NaN or Inf"

    arr_nmm: Optional[np.ndarray]
    if seg_nmm is not None:
        arr_nmm = np.asarray(seg_nmm)
        assert arr_nmm.ndim == 2 and arr_nmm.shape == (end_i - start_i, NMM_DIM), (
            f"Unexpected seg_nmm shape: {arr_nmm.shape}"
        )
        assert np.all(np.isfinite(arr_nmm)), "seg_nmm contains NaN or Inf"
    else:
        arr_nmm = None

    return start_i, end_i, arr_162, arr_nmm


def make_canonical_pose(
    left_wrist: Tuple[float, float, float] = (0.30, 0.55, 0.0),
    right_wrist: Tuple[float, float, float] = (0.70, 0.55, 0.0),
) -> List[List[float]]:
    pose = [[0.5, 0.3, 0.0] for _ in range(33)]
    pose[11] = [0.35, 0.35, 0.0]
    pose[13] = [0.30, 0.45, 0.0]
    pose[15] = list(left_wrist)
    pose[12] = [0.65, 0.35, 0.0]
    pose[14] = [0.70, 0.45, 0.0]
    pose[16] = list(right_wrist)
    return pose


def make_canonical_hand(
    wrist: Tuple[float, float, float] = (0.20, 0.50, 0.10),
    palm_scale: float = 0.10,
    finger_spread: float = 1.0,
) -> List[List[float]]:
    """
    Build 21 MediaPipe-shaped hand landmarks with exact palm_scale = dist3d(wrist, idx 9).
    Fingertip indices [4, 8, 12, 16, 20] get distinct offsets scaled by finger_spread.
    """
    wx, wy, wz = wrist
    pts: List[List[float]] = []
    for i in range(21):
        if i == 0:
            pts.append([wx, wy, wz])
        elif i == 9:
            pts.append([wx, wy - palm_scale, wz])
        elif i in (4, 8, 12, 16, 20):
            tip_rank = {4: 1, 8: 2, 12: 3, 16: 4, 20: 5}[i]
            dx = (tip_rank - 3) * 0.03 * finger_spread
            dy = -(0.12 + 0.02 * tip_rank) * finger_spread
            pts.append([wx + dx, wy + dy, wz + 0.01 * tip_rank])
        else:
            pts.append([wx + 0.01 * (i % 5 - 2), wy - 0.04 * (i % 4 + 1), wz])
    return pts


def make_canonical_162_sequence(
    total_frames: int,
    active_ranges: Sequence[Tuple[int, int]],
    steady_ranges: Sequence[Tuple[int, int]] = (),
    motion_step: float = 0.08,
) -> np.ndarray:
    """
    Build a (total_frames, 162) float32 sequence strictly adhering to the canonical
    162-dim layout ([88]=1.0 / [157]=1.0 presence, [20:88] & [89:157] normalized coords/tips,
    [158:162] inter-hand delta+dist3d).
    """
    seq = np.zeros((total_frames, FEATURE_DIM), dtype=np.float32)

    for s, e in steady_ranges:
        s_c, e_c = max(0, s), min(total_frames, e)
        for t in range(s_c, e_c):
            seq[t, LEFT_HAND_PRESENCE_IDX] = 1.0
            seq[t, 0] = 1.0
            seq[t, 23:26] = np.array([0.1, -0.5, 0.0], dtype=np.float32)
            seq[t, LEFT_HAND_TIP_DISTS_SLICE] = np.array([1.1, 1.3, 1.4, 1.3, 1.1], dtype=np.float32)

    for s, e in active_ranges:
        s_c, e_c = max(0, s), min(total_frames, e)
        for idx, t in enumerate(range(s_c, e_c)):
            phase = idx * motion_step
            seq[t, 0] = 1.0
            seq[t, 10] = 1.0
            seq[t, 5] = 0.25 * math.sin(phase)
            seq[t, 6] = 0.25 * math.cos(phase)
            seq[t, 15] = -0.25 * math.sin(phase)
            seq[t, 16] = 0.25 * math.cos(phase)

            # Left hand canonical: [20:23]=wrist rel (0,0,0), [23:83] finger joints, [83:88] tip dists, [88]=1.0
            seq[t, LEFT_HAND_PRESENCE_IDX] = 1.0
            seq[t, 23:83] = 0.2 * math.sin(phase) + np.linspace(0.05, 0.5, 60, dtype=np.float32)
            seq[t, LEFT_HAND_TIP_DISTS_SLICE] = 1.2 + 0.3 * math.sin(phase)

            # Right hand canonical
            seq[t, RIGHT_HAND_PRESENCE_IDX] = 1.0
            seq[t, 92:152] = 0.2 * math.cos(phase) + np.linspace(0.05, 0.5, 60, dtype=np.float32)
            seq[t, RIGHT_HAND_TIP_DISTS_SLICE] = 1.2 + 0.3 * math.cos(phase)

            # Inter-hand delta + dist3d
            dx = 0.4 + 0.1 * math.sin(phase)
            dy = 0.05 * math.cos(phase)
            seq[t, INTER_HAND_SLICE] = np.array([dx, dy, 0.0, math.hypot(dx, dy)], dtype=np.float32)

    return seq


def make_synthetic_video(
    path: Path,
    num_frames: int = 45,
    width: int = 320,
    height: int = 240,
    fps: float = 30.0,
    draw_motion: bool = True,
) -> Path:
    """Create a real OpenCV-encoded video (.mp4, .mkv, .avi) inside tmp_path."""
    path.parent.mkdir(parents=True, exist_ok=True)
    ext = path.suffix.lower()
    if ext == ".mp4":
        fourcc_candidates = ["mp4v"]
    elif ext == ".mkv":
        fourcc_candidates = ["MJPG", "XVID"]
    elif ext == ".avi":
        fourcc_candidates = ["MJPG", "XVID"]
    else:
        fourcc_candidates = ["mp4v", "MJPG", "XVID"]

    writer = None
    for code in fourcc_candidates:
        cand = cv2.VideoWriter(str(path), cv2.VideoWriter_fourcc(*code), fps, (width, height))
        if cand.isOpened():
            writer = cand
            break
        cand.release()

    if writer is None:
        raise RuntimeError(f"Could not open cv2.VideoWriter for {path} with codecs {fourcc_candidates}")

    try:
        for i in range(num_frames):
            frame = np.zeros((height, width, 3), dtype=np.uint8)
            if draw_motion:
                frame[:] = (30, 40, 50)
                cx = int(width * 0.25 + (width * 0.5) * (i / max(1, num_frames - 1)))
                cy = int(height * 0.5 + 35 * math.sin(i * 0.35))
                cv2.circle(frame, (cx, cy), 22, (220, 180, 140), -1)
                cv2.rectangle(frame, (width // 2 - 20, height // 2 - 40), (width // 2 + 20, height // 2 + 40), (80, 170, 210), 2)
            writer.write(frame)
    finally:
        writer.release()

    assert path.exists() and path.stat().st_size > 0, f"Synthetic video not written: {path}"
    return path


def make_separable_npz_splits(
    out_dir: Path,
    num_classes: int = 4,
    train_per_class: int = 12,
    val_per_class: int = 4,
    test_per_class: int = 4,
    prefix: str = "synth_vsl",
    shift_test_labels: bool = False,
    seed: int = 42,
) -> Dict[str, Any]:
    """
    Generate linearly-separable (N, 35, 162) + (N, 35, 16) train/val/test .npz files
    with strictly disjoint video_ids AND signer_ids across all splits, plus metadata.json.
    """
    rng = np.random.default_rng(seed)
    out_dir.mkdir(parents=True, exist_ok=True)
    class_names = [f"tu_vung_{c}" for c in range(num_classes)]
    label_vi_names = [f"Từ vựng {c} (địa chỉ)" for c in range(num_classes)]

    split_specs = {
        "train": train_per_class,
        "val": val_per_class,
        "test": test_per_class,
    }
    split_paths: Dict[str, Path] = {}
    counts_by_class: Dict[int, Dict[str, int]] = {c: {"train": 0, "val": 0, "test": 0} for c in range(num_classes)}

    for split_idx, (split_name, n_per_class) in enumerate(split_specs.items()):
        seqs: List[np.ndarray] = []
        nmms: List[np.ndarray] = []
        labels: List[int] = []
        label_names: List[str] = []
        video_ids: List[str] = []
        signer_ids: List[str] = []

        for c in range(num_classes):
            base_vec = np.zeros((TIME_STEPS, FEATURE_DIM), dtype=np.float32)
            # Plant strong class-specific signature across canonical hand + arm slots
            slot = 23 + (c * 14) % 50
            base_vec[:, slot : slot + 8] = 1.5
            base_vec[:, LEFT_HAND_PRESENCE_IDX] = 1.0
            base_vec[:, 0] = 1.0
            t_wave = np.sin(np.linspace(0, 2 * math.pi * (c + 1), TIME_STEPS, dtype=np.float32))[:, None]
            base_vec[:, 89 + (c * 10) % 45 : 89 + (c * 10) % 45 + 6] = 0.8 * t_wave

            for k in range(n_per_class):
                noise = rng.normal(0.0, 0.03, size=(TIME_STEPS, FEATURE_DIM)).astype(np.float32)
                seqs.append((base_vec + noise).astype(np.float32))
                nmms.append(rng.uniform(0.0, 0.4, size=(TIME_STEPS, NMM_DIM)).astype(np.float32))
                lbl = (c + 1) % num_classes if (shift_test_labels and split_name == "test") else c
                labels.append(lbl)
                label_names.append(class_names[lbl])
                video_ids.append(f"{split_name}_vid_{c}_{k // 2}")
                signer_ids.append(f"{split_name}_signer_{c}_{k // 2}")
                counts_by_class[lbl][split_name] += 1

        npz_path = out_dir / f"{prefix}_{split_name}.npz"
        np.savez_compressed(
            npz_path,
            sequences=np.stack(seqs).astype(np.float32),
            nmm_sequences=np.stack(nmms).astype(np.float32),
            labels=np.array(labels, dtype=np.int64),
            label_names=np.array(label_names),
            video_ids=np.array(video_ids),
            signer_ids=np.array(signer_ids),
        )
        split_paths[split_name] = npz_path

    metadata: Dict[str, Dict[str, Any]] = {}
    for c in range(num_classes):
        metadata[str(c)] = {
            "class_id": f"synth_{c:04d}",
            "name": class_names[c],
            "label_vi": label_vi_names[c],
            "train_samples": counts_by_class[c]["train"],
            "val_samples": counts_by_class[c]["val"],
            "test_samples": counts_by_class[c]["test"],
            "num_videos": (train_per_class + val_per_class + test_per_class + 1) // 2,
        }
    meta_path = out_dir / f"{prefix}_metadata.json"
    meta_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "train": split_paths["train"],
        "val": split_paths["val"],
        "test": split_paths["test"],
        "metadata": meta_path,
        "num_classes": num_classes,
    }


def make_records_from_specs(specs: Iterable[Tuple[str, str, str, int]]) -> List[VideoSampleRecord]:
    """Build deterministic VideoSampleRecord objects from (video_id, signer_id, label, n_frames)."""
    records: List[VideoSampleRecord] = []
    for idx, (vid, sid, lbl, n_frames) in enumerate(specs):
        frames = make_canonical_162_sequence(n_frames, [(2, max(12, n_frames - 2))])
        nmm = np.full((n_frames, NMM_DIM), 0.1 * ((idx % 5) + 1), dtype=np.float32)
        records.append(
            VideoSampleRecord(
                video_id=vid,
                signer_id=sid,
                label=lbl,
                frames=frames,
                nmm_frames=nmm,
            )
        )
    return records


def run_cli(
    args: Sequence[str],
    timeout: int = 120,
    env_extra: Optional[Dict[str, str]] = None,
) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    if env_extra:
        env.update(env_extra)
    return subprocess.run(
        [sys.executable, *args],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )


def run_node_esm(js_code: str, timeout: int = 30) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    return subprocess.run(
        ["node", "--input-type=module", "-e", js_code],
        cwd=str(REPO_ROOT),
        env=env,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        timeout=timeout,
    )


@pytest.fixture(scope="session")
def tiny_trained_onnx_bundle(tmp_path_factory: pytest.TempPathFactory) -> Dict[str, Any]:
    """
    Train a real SignNet(num_classes=4) on separable synthetic .npz splits, save .pth,
    export a self-contained .onnx model, and return all artifact paths.
    """
    bundle_dir = tmp_path_factory.mktemp("signnet_bundle")
    ds = make_separable_npz_splits(bundle_dir, num_classes=4, train_per_class=16, val_per_class=4, test_per_class=4)

    torch.manual_seed(7)
    train_data = np.load(ds["train"])
    x_tr = torch.from_numpy(train_data["sequences"].astype(np.float32))
    y_tr = torch.from_numpy(train_data["labels"].astype(np.int64))

    model = SignNet(num_classes=4)
    opt = torch.optim.AdamW(model.parameters(), lr=5e-3, weight_decay=1e-4)
    loss_fn = torch.nn.CrossEntropyLoss()

    model.train()
    for _ in range(35):
        opt.zero_grad()
        logits = model(x_tr)
        loss = loss_fn(logits, y_tr)
        loss.backward()
        opt.step()

    model.eval()
    ckpt_path = bundle_dir / "tiny_signnet.pth"
    torch.save(
        {
            "epoch": 35,
            "num_classes": 4,
            "model_state_dict": model.state_dict(),
        },
        ckpt_path,
    )

    onnx_path = bundle_dir / "tiny_signnet.onnx"
    dummy = torch.randn(1, TIME_STEPS, FEATURE_DIM)
    torch.onnx.export(
        model,
        dummy,
        str(onnx_path),
        input_names=["landmarks"],
        output_names=["logits"],
        dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
        opset_version=14,
        dynamo=False,
    )

    return {
        "dir": bundle_dir,
        "train_npz": ds["train"],
        "val_npz": ds["val"],
        "test_npz": ds["test"],
        "metadata_json": ds["metadata"],
        "ckpt_path": ckpt_path,
        "onnx_path": onnx_path,
        "num_classes": 4,
    }


# ---------------------------------------------------------------------------
# Tier 4 Real-World Artifact Discovery (Zero Silent Skips)
# ---------------------------------------------------------------------------

def discover_real_video_dir() -> Path:
    override = os.environ.get("SIGNCAM_E2E_VIDEO_DIR")
    vdir = Path(override) if override else DEFAULT_REAL_VIDEO_DIR
    assert vdir.exists() and vdir.is_dir(), (
        f"Real 33-video directory not found: {vdir} (override via SIGNCAM_E2E_VIDEO_DIR)"
    )
    return vdir


def list_real_videos(video_dir: Optional[Path] = None) -> List[Path]:
    vdir = video_dir or discover_real_video_dir()
    files = sorted([p for p in vdir.iterdir() if p.is_file() and p.suffix.lower() in VIDEO_EXTENSIONS])
    return files


def discover_real_manifest() -> Tuple[Path, Any]:
    """
    Locate the M2 33-video manifest mapping filenames -> unique video_id & 11 signer_ids.
    Fails loudly if missing so M2 deliverable gaps are never silently skipped.
    """
    override = os.environ.get("SIGNCAM_E2E_MANIFEST")
    candidates: List[Path] = []
    if override:
        candidates.append(Path(override))
    else:
        for base in (REPO_ROOT / "data" / "processed", REPO_ROOT / "data" / "interim", REPO_ROOT / "src" / "khkt_signcam" / "data"):
            if base.exists():
                candidates.extend(sorted(base.glob("*manifest*.json")))
                candidates.extend(sorted(base.glob("*33*metadata*.json")))

    for cand in candidates:
        if cand.exists() and cand.is_file():
            return cand, json.loads(cand.read_text(encoding="utf-8"))

    raise AssertionError(
        "Missing M2 33-video manifest JSON (checked SIGNCAM_E2E_MANIFEST and "
        "data/{processed,interim}/*manifest*.json). M2 must emit a manifest mapping all 33 videos "
        "to unique video_id and 11 signer_id values."
    )


def _npz_has_leakage_keys(npz_path: Path) -> bool:
    if not npz_path.exists():
        return False
    with np.load(npz_path, allow_pickle=False) as d:
        return "video_ids" in d and "signer_ids" in d and "sequences" in d and "labels" in d


def discover_real_3way_dataset() -> Dict[str, Path]:
    """
    Locate leakage-free 3-way (.npz train/val/test + metadata) dataset.
    Explicitly rejects legacy real_vsl_{train,test}.npz because they lack val/video_ids/signer_ids.
    """
    env_train = os.environ.get("SIGNCAM_E2E_TRAIN_NPZ")
    env_val = os.environ.get("SIGNCAM_E2E_VAL_NPZ")
    env_test = os.environ.get("SIGNCAM_E2E_TEST_NPZ")
    env_meta = os.environ.get("SIGNCAM_E2E_METADATA")

    if all([env_train, env_val, env_test, env_meta]):
        out = {
            "train": Path(env_train),  # type: ignore[arg-type]
            "val": Path(env_val),      # type: ignore[arg-type]
            "test": Path(env_test),    # type: ignore[arg-type]
            "metadata": Path(env_meta),  # type: ignore[arg-type]
        }
        for k, p in out.items():
            assert p.exists(), f"SIGNCAM_E2E_{k.upper()} missing: {p}"
        return out

    proc_dir = REPO_ROOT / "data" / "processed"
    checked: List[str] = []
    if proc_dir.exists():
        # Prefer 33-video / real-world prefixes before generic online_vsl
        train_candidates = sorted(proc_dir.glob("*_train.npz"))
        train_candidates.sort(key=lambda p: (0 if ("33" in p.name or "vid" in p.name or "tutorial" in p.name) else 1, p.name))
        for tr_path in train_candidates:
            if tr_path.name == "real_vsl_train.npz":
                checked.append(f"{tr_path.name} (rejected: legacy 2-way split without video_ids/signer_ids)")
                continue
            prefix = tr_path.name[: -len("_train.npz")]
            va_path = proc_dir / f"{prefix}_val.npz"
            te_path = proc_dir / f"{prefix}_test.npz"
            meta_cand = proc_dir / f"{prefix}_metadata.json"
            if _npz_has_leakage_keys(tr_path) and _npz_has_leakage_keys(va_path) and _npz_has_leakage_keys(te_path) and meta_cand.exists():
                return {"train": tr_path, "val": va_path, "test": te_path, "metadata": meta_cand}
            checked.append(f"{prefix}_{{train,val,test}}.npz (incomplete or missing video_ids/signer_ids/metadata)")

    raise AssertionError(
        "No leakage-free 3-way dataset (train/val/test .npz with video_ids + signer_ids + metadata.json) "
        f"found in {proc_dir}. Checked: {checked or ['none']}"
    )


def discover_real_model_artifacts() -> Dict[str, Path]:
    """
    Locate fine-tuned PyTorch checkpoint and self-contained ONNX model matching M3 deliverables.
    """
    env_ckpt = os.environ.get("SIGNCAM_E2E_CKPT")
    env_onnx = os.environ.get("SIGNCAM_E2E_ONNX")
    if env_ckpt and env_onnx:
        ckpt, onnx_p = Path(env_ckpt), Path(env_onnx)
        assert ckpt.exists(), f"SIGNCAM_E2E_CKPT missing: {ckpt}"
        assert onnx_p.exists(), f"SIGNCAM_E2E_ONNX missing: {onnx_p}"
        return {"ckpt": ckpt, "onnx": onnx_p}

    proc_dir = REPO_ROOT / "data" / "processed"
    ckpt_dir = proc_dir / "checkpoints"
    onnx_candidates = [
        proc_dir / "signnet_real_vsl_33.onnx",
        proc_dir / "signnet_vid33.onnx",
        proc_dir / "signnet_vsl_real.onnx",
        proc_dir / "signnet_online_vsl.onnx",
    ]
    ckpt_candidates = [
        ckpt_dir / "signnet_real_vsl_33_best.pth",
        ckpt_dir / "signnet_vid33_best.pth",
        ckpt_dir / "signnet_vsl_real_best.pth",
        ckpt_dir / "signnet_online_vsl_best.pth",
    ]
    if proc_dir.exists():
        for p in sorted(proc_dir.glob("signnet_*.onnx")):
            if p not in onnx_candidates and p.name != "signnet.onnx":
                onnx_candidates.append(p)
    if ckpt_dir.exists():
        for p in sorted(ckpt_dir.glob("signnet_*_best.pth")):
            if p not in ckpt_candidates and p.name != "signnet_best.pth":
                ckpt_candidates.append(p)

    found_onnx = next((p for p in onnx_candidates if p.exists()), None)
    found_ckpt = next((p for p in ckpt_candidates if p.exists()), None)
    if found_onnx and found_ckpt:
        return {"ckpt": found_ckpt, "onnx": found_onnx}

    raise AssertionError(
        "Missing M3 fine-tuned model artifacts (.pth checkpoint + self-contained .onnx). "
        f"Looked for ckpt in {[str(p) for p in ckpt_candidates]} and onnx in {[str(p) for p in onnx_candidates]} "
        "(or set SIGNCAM_E2E_CKPT & SIGNCAM_E2E_ONNX)."
    )


def discover_real_eval_report() -> Path:
    override = os.environ.get("SIGNCAM_E2E_EVAL_JSON")
    if override:
        p = Path(override)
        assert p.exists(), f"SIGNCAM_E2E_EVAL_JSON missing: {p}"
        return p

    proc_dir = REPO_ROOT / "data" / "processed"
    candidates = [
        proc_dir / "signnet_real_vsl_33_eval.json",
        proc_dir / "signnet_vid33_eval.json",
        proc_dir / "signnet_vsl_real_eval.json",
        proc_dir / "signnet_online_vsl_eval.json",
    ]
    if proc_dir.exists():
        for p in sorted(proc_dir.glob("*eval*.json")):
            if p not in candidates and p.name != "signnet_evaluation_report.json":
                candidates.append(p)

    found = next((p for p in candidates if p.exists()), None)
    if found:
        return found
    raise AssertionError(
        f"Missing M3 held-out evaluation report JSON in {proc_dir} (or set SIGNCAM_E2E_EVAL_JSON)."
    )


def discover_real_backtest_report() -> Optional[Path]:
    override = os.environ.get("SIGNCAM_E2E_BACKTEST_JSON")
    if override:
        p = Path(override)
        assert p.exists(), f"SIGNCAM_E2E_BACKTEST_JSON missing: {p}"
        return p

    proc_dir = REPO_ROOT / "data" / "processed"
    if proc_dir.exists():
        for p in sorted(proc_dir.glob("*backtest*.json")):
            return p
    return None
