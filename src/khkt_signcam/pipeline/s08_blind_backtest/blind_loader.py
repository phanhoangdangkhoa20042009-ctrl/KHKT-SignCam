"""
Strictly Blind Sequence Loader & Zero-Leakage Wall Verifier.

This module ONLY loads landmark sequences from `sequences/*.npz` and verifies
holdout disjointness against training artifacts. It NEVER reads or imports
ground-truth subtitles (`hidden_subs/`).
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Set

import numpy as np

from src.khkt_signcam.pipeline import OBSERVER_DIM


@dataclass(frozen=True)
class BlindSequenceRecord:
    """Validated blind long-video landmark sequence (strictly zero subtitle info)."""

    video_id: str
    observer_162: np.ndarray          # (T, 162) float32, finite
    timestamps_sec: np.ndarray        # (T,) float64, strictly non-decreasing
    fps: float
    hand_conf: np.ndarray             # (T,) float32 in [0, 1]
    left_hand_3d: Optional[np.ndarray] = None   # (T, 21, 3) float32
    right_hand_3d: Optional[np.ndarray] = None  # (T, 21, 3) float32
    pose_upper_3d: Optional[np.ndarray] = None  # (T, K, 3) float32
    face_nmm: Optional[np.ndarray] = None       # (T, 16) float32
    source_path: str = ""
    sha256: str = ""


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def _extract_video_id_from_filename(path: Path) -> str:
    stem = path.stem
    for suffix in ("_frames", "_seq", "_sequence", "_landmarks"):
        if stem.endswith(suffix) and len(stem) > len(suffix):
            return stem[: -len(suffix)]
    return stem


def _validate_finite(name: str, arr: np.ndarray, path: Path) -> np.ndarray:
    if not np.isfinite(arr).all():
        n_bad = int((~np.isfinite(arr)).sum())
        raise ValueError(f"Blind sequence '{path.name}' field '{name}' contains {n_bad} NaN/Inf values.")
    return arr


def load_blind_sequence(npz_path: Path) -> BlindSequenceRecord:
    """
    Load a single blind long-video `.npz` with `allow_pickle=False` and strict finiteness checks.
    Supports `observer_162` (canonical) as well as fallback keys `frames` or `sequences`.
    """
    p = Path(npz_path)
    if not p.exists() or not p.is_file():
        raise FileNotFoundError(f"Blind sequence file not found: {p}")

    digest = _sha256_file(p)
    with np.load(p, allow_pickle=False) as data:
        keys = set(data.files)
        obs_key = None
        for cand in ("observer_162", "frames", "sequences"):
            if cand in keys:
                obs_key = cand
                break
        if obs_key is None:
            raise ValueError(
                f"Blind sequence '{p.name}' missing 'observer_162' (available keys: {sorted(keys)})"
            )

        obs = np.asarray(data[obs_key], dtype=np.float32)
        if obs.ndim != 2 or obs.shape[0] == 0 or obs.shape[1] != OBSERVER_DIM:
            raise ValueError(
                f"Blind sequence '{p.name}' invalid shape {obs.shape}; expected (T>0, {OBSERVER_DIM})."
            )
        _validate_finite(obs_key, obs, p)
        num_frames = int(obs.shape[0])

        # Video ID
        vid = _extract_video_id_from_filename(p)
        if "video_id" in keys:
            raw_vid = data["video_id"]
            if raw_vid.ndim == 0:
                parsed = str(raw_vid.item()).strip()
                if parsed:
                    vid = parsed

        # FPS
        fps = 10.0
        for fk in ("effective_fps", "fps"):
            if fk in keys:
                raw_fps = float(np.asarray(data[fk]).reshape(-1)[0])
                if np.isfinite(raw_fps) and raw_fps > 0.0:
                    fps = raw_fps
                    break

        # Timestamps
        if "timestamps_sec" in keys:
            ts = np.asarray(data["timestamps_sec"], dtype=np.float64).reshape(-1)
            if len(ts) != num_frames:
                raise ValueError(
                    f"Blind sequence '{p.name}' timestamps_sec length {len(ts)} != frames {num_frames}."
                )
            _validate_finite("timestamps_sec", ts, p)
        else:
            ts = np.arange(num_frames, dtype=np.float64) / float(fps)

        # Hand confidence
        if "hand_conf" in keys:
            hc = np.asarray(data["hand_conf"], dtype=np.float32).reshape(-1)
            if len(hc) != num_frames:
                raise ValueError(
                    f"Blind sequence '{p.name}' hand_conf length {len(hc)} != frames {num_frames}."
                )
            _validate_finite("hand_conf", hc, p)
            hc = np.clip(hc, 0.0, 1.0)
        else:
            pres = (obs[:, 88] > 0.5) | (obs[:, 157] > 0.5)
            hc = pres.astype(np.float32)

        def _opt_array(candidates: Sequence[str], expected_ndim: Optional[int] = None) -> Optional[np.ndarray]:
            for ck in candidates:
                if ck in keys:
                    arr = np.asarray(data[ck], dtype=np.float32)
                    if arr.shape[0] == num_frames:
                        if expected_ndim is None or arr.ndim == expected_ndim:
                            _validate_finite(ck, arr, p)
                            return arr
            return None

        left_hand_3d = _opt_array(("left_hand_3d",), expected_ndim=3)
        right_hand_3d = _opt_array(("right_hand_3d",), expected_ndim=3)
        pose_upper_3d = _opt_array(("pose_upper_3d", "pose_3d"), expected_ndim=3)
        face_nmm = _opt_array(("face_nmm", "nmm_frames"), expected_ndim=2)

    return BlindSequenceRecord(
        video_id=vid,
        observer_162=obs,
        timestamps_sec=ts,
        fps=float(fps),
        hand_conf=hc,
        left_hand_3d=left_hand_3d,
        right_hand_3d=right_hand_3d,
        pose_upper_3d=pose_upper_3d,
        face_nmm=face_nmm,
        source_path=str(p),
        sha256=digest,
    )


def discover_blind_sequences(sequences_dir: Path) -> List[Path]:
    """Return deterministically sorted list of blind sequence `.npz` files."""
    d = Path(sequences_dir)
    if not d.exists() or not d.is_dir():
        return []
    return sorted(p for p in d.glob("*.npz") if p.is_file() and not p.name.endswith(".tmp.npz"))


def load_blind_holdout_ids(holdout_ids_path: Optional[Path]) -> Set[str]:
    """Read declared blind holdout video & YouTube IDs from JSON (list or dict)."""
    if holdout_ids_path is None:
        return set()
    p = Path(holdout_ids_path)
    if not p.exists() or not p.is_file():
        return set()
    raw = json.loads(p.read_text(encoding="utf-8"))
    ids: Set[str] = set()

    def _add_item(item: Any) -> None:
        if isinstance(item, str) and item.strip():
            ids.add(item.strip())
        elif isinstance(item, dict):
            for fk in ("video_id", "youtube_id", "id"):
                val = item.get(fk)
                if isinstance(val, str) and val.strip():
                    ids.add(val.strip())

    if isinstance(raw, list):
        for item in raw:
            _add_item(item)
    elif isinstance(raw, dict):
        for key in (
            "blind_youtube_ids",
            "blind_video_ids",
            "video_ids",
            "blind_holdout_ids",
            "holdout_ids",
            "youtube_ids",
            "videos",
        ):
            val = raw.get(key)
            if isinstance(val, list):
                for item in val:
                    _add_item(item)
    return ids


def _extract_ids_from_npz(path: Path) -> Set[str]:
    found: Set[str] = set()
    if not path.exists() or not path.is_file():
        return found
    with np.load(path, allow_pickle=False) as data:
        for key in ("video_ids", "youtube_ids", "source_video_ids"):
            if key in data.files:
                for val in data[key].reshape(-1):
                    s = str(val).strip()
                    if s:
                        found.add(s)
    return found


def _extract_ids_from_json(path: Path) -> Set[str]:
    found: Set[str] = set()
    if not path.exists() or not path.is_file():
        return found
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return found

    def _walk(obj: Any) -> None:
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in ("video_id", "youtube_id") and isinstance(v, str) and v.strip():
                    found.add(v.strip())
                elif k in ("video_ids", "youtube_ids", "train_video_ids") and isinstance(v, list):
                    for item in v:
                        if isinstance(item, str) and item.strip():
                            found.add(item.strip())
                else:
                    _walk(v)
        elif isinstance(obj, list):
            for item in obj:
                _walk(item)

    _walk(raw)
    return found


def verify_zero_leakage_against_training(
    blind_video_ids: Iterable[str],
    holdout_ids_path: Optional[Path] = None,
    training_npz_paths: Sequence[Path] = (),
    training_json_paths: Sequence[Path] = (),
    fail_closed: bool = True,
) -> Dict[str, Any]:
    """
    Independently verify ZERO overlap between blind holdout video IDs and any training
    `.npz` / metadata artifact. Raises ValueError when `fail_closed=True` and any leak exists.
    """
    blind_set: Set[str] = set()
    for v in blind_video_ids:
        s = str(v).strip()
        if s:
            blind_set.add(s)
            if s.startswith("blind_") and len(s) > 6:
                blind_set.add(s[6:])
    declared_set = load_blind_holdout_ids(holdout_ids_path)
    expanded_declared: Set[str] = set()
    for s in declared_set:
        expanded_declared.add(s)
        if s.startswith("blind_") and len(s) > 6:
            expanded_declared.add(s[6:])
    all_blind = blind_set | expanded_declared

    checked_files: List[Dict[str, Any]] = []
    leaks: List[Dict[str, Any]] = []

    for npz_p in training_npz_paths:
        p = Path(npz_p)
        if not p.exists():
            continue
        train_ids = _extract_ids_from_npz(p)
        overlap = sorted(all_blind & train_ids)
        checked_files.append({"path": str(p), "type": "npz", "ids_checked": len(train_ids), "overlap_count": len(overlap)})
        if overlap:
            leaks.append({"path": str(p), "overlapping_ids": overlap})

    for json_p in training_json_paths:
        p = Path(json_p)
        if not p.exists():
            continue
        train_ids = _extract_ids_from_json(p)
        overlap = sorted(all_blind & train_ids)
        checked_files.append({"path": str(p), "type": "json", "ids_checked": len(train_ids), "overlap_count": len(overlap)})
        if overlap:
            leaks.append({"path": str(p), "overlapping_ids": overlap})

    passed = len(leaks) == 0
    report = {
        "passed": passed,
        "blind_video_count": len(all_blind),
        "blind_video_ids": sorted(all_blind),
        "checked_artifacts": checked_files,
        "leaks": leaks,
    }
    if fail_closed and not passed:
        raise ValueError(f"ZERO-LEAKAGE WALL VIOLATION: blind holdout IDs found in training artifacts: {leaks}")
    return report
