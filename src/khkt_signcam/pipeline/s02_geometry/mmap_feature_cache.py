"""
Stage 02 — Memory-Mapped Multi-View Feature Cache & CPU Thermal Relief Utilities.

Pre-computes 3D camera-rotated Observer-162 sequences, 92-D torso-normalized
biomechanical geometry tensors, and 84-D static pose descriptors ONCE into
OS memory-mapped `.npy` files (`np.lib.format.open_memmap`).

Training and evaluation loops open these files read-only (`mmap_mode="r"`),
offloading repeated 3D rotation + geometry math from the CPU into RAM and the
Windows virtual memory / pagefile while keeping process RSS low.
"""

from __future__ import annotations

import argparse
import ctypes
import hashlib
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterator, Mapping, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.pov_projection import convert_observer_seq_to_pov
from src.khkt_signcam.pipeline import GEOMETRY_DIM, OBSERVER_DIM, STATIC_POSE_DIM
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    extract_geometry_from_observer_162,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    rotate_observer_162_camera_3d,
)

CACHE_SCHEMA_VERSION = "1.1.0"

DEFAULT_MULTIVIEW_NAMES: Tuple[str, ...] = (
    "front_0",
    "yaw_p10",
    "yaw_m10",
    "yaw_p20",
    "yaw_m20",
    "yaw_p30",
    "yaw_m30",
    "pov45",
)

# Windows process priority class constant
BELOW_NORMAL_PRIORITY_CLASS = 0x00004000

_VIEW_PATTERN = re.compile(r"^(front_0|yaw_(p|m)(\d+(?:\.\d+)?)|pitch_(p|m)(\d+(?:\.\d+)?)|pov(\d+(?:\.\d+)?))$")


def set_low_cpu_impact(max_threads: int = 3) -> Dict[str, Any]:
    """
    Configure current process for thermal-safe CPU usage (~55-75% instead of 100%):
    - Windows: sets `BELOW_NORMAL_PRIORITY_CLASS` (`0x00004000`) via `ctypes.windll.kernel32`.
    - Sets `OMP_NUM_THREADS=1`, `MKL_NUM_THREADS=1`, `OPENBLAS_NUM_THREADS=1`, `NUMEXPR_NUM_THREADS=1`.
    - Caps PyTorch intra-op threads to `max_threads` (if `torch` is installed).
    """
    threads = max(1, int(max_threads))

    os.environ["OMP_NUM_THREADS"] = "1"
    os.environ["MKL_NUM_THREADS"] = "1"
    os.environ["OPENBLAS_NUM_THREADS"] = "1"
    os.environ["NUMEXPR_NUM_THREADS"] = "1"

    below_normal_applied = False
    priority_class: Optional[int] = None

    if os.name == "nt":
        try:
            from ctypes import wintypes

            kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
            kernel32.GetCurrentProcess.restype = wintypes.HANDLE
            kernel32.SetPriorityClass.argtypes = [wintypes.HANDLE, wintypes.DWORD]
            kernel32.SetPriorityClass.restype = wintypes.BOOL
            kernel32.GetPriorityClass.argtypes = [wintypes.HANDLE]
            kernel32.GetPriorityClass.restype = wintypes.DWORD

            handle = kernel32.GetCurrentProcess()
            ok = bool(kernel32.SetPriorityClass(handle, BELOW_NORMAL_PRIORITY_CLASS))
            priority_class = int(kernel32.GetPriorityClass(handle))
            below_normal_applied = ok and (priority_class == BELOW_NORMAL_PRIORITY_CLASS)
        except Exception:
            below_normal_applied = False
    else:
        try:
            os.nice(5)
            below_normal_applied = True
        except Exception:
            below_normal_applied = False

    torch_threads_set = False
    torch_num_threads: Optional[int] = None
    try:
        import torch

        torch.set_num_threads(threads)
        try:
            torch.set_num_interop_threads(1)
        except RuntimeError:
            # PyTorch raises if interop thread pool is already initialized.
            pass
        torch_threads_set = True
        torch_num_threads = int(torch.get_num_threads())
    except Exception:
        torch_threads_set = False

    return {
        "platform": sys.platform,
        "below_normal_applied": below_normal_applied,
        "priority_class": priority_class,
        "max_threads": threads,
        "omp_num_threads": os.environ["OMP_NUM_THREADS"],
        "mkl_num_threads": os.environ["MKL_NUM_THREADS"],
        "torch_threads_set": torch_threads_set,
        "torch_num_threads": torch_num_threads,
    }


def compute_file_sha256(file_path: Path | str, chunk_size: int = 1024 * 1024) -> str:
    """Compute SHA-256 hex digest of a file using streaming reads (low RAM)."""
    path = Path(file_path)
    hasher = hashlib.sha256()
    with path.open("rb") as fh:
        while True:
            chunk = fh.read(chunk_size)
            if not chunk:
                break
            hasher.update(chunk)
    return hasher.hexdigest()


def transform_observer_162_view(seq_162: np.ndarray, view_name: str) -> np.ndarray:
    """
    Deterministically transform a `(T, 162)` Observer sequence into a named camera view.
    Supported view names:
      - `front_0`
      - `yaw_p<deg>` / `yaw_m<deg>` (e.g. `yaw_p10`, `yaw_m10`, `yaw_p20`, `yaw_m20`, `yaw_p30`, `yaw_m30`)
      - `pitch_p<deg>` / `pitch_m<deg>`
      - `pov<deg>` (e.g. `pov35`, `pov45`, `pov55`)
    """
    match = _VIEW_PATTERN.match(view_name)
    if not match:
        raise ValueError(
            f"Unsupported view name '{view_name}'. Expected front_0, yaw_p/m<deg>, pitch_p/m<deg>, or pov<deg>."
        )

    base = np.nan_to_num(
        np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0
    )
    if view_name == "front_0":
        return base.copy()

    if view_name.startswith("yaw_"):
        sign = 1.0 if match.group(2) == "p" else -1.0
        deg = sign * float(match.group(3))
        return rotate_observer_162_camera_3d(base, yaw_deg=deg)

    if view_name.startswith("pitch_"):
        sign = 1.0 if match.group(4) == "p" else -1.0
        deg = sign * float(match.group(5))
        return rotate_observer_162_camera_3d(base, pitch_deg=deg)

    if view_name.startswith("pov"):
        deg = float(match.group(6))
        return convert_observer_seq_to_pov(base, pitch_deg=deg)

    raise ValueError(f"Unhandled view name: {view_name}")


def extract_view_geometry_and_static_pose(
    seq_162: np.ndarray,
    view_name: str,
    seq_view: Optional[np.ndarray] = None,
) -> Dict[str, Any]:
    """
    Extract `(T, 92)` geometry and `(84,)` static pose descriptor for a named camera view.

    For `pov<deg>` views, `convert_observer_seq_to_pov` applies ego-mirroring (which swaps
    L/R hands) and zeros Observer arm/pose slots `[0:18]`. To preserve anatomical bone
    lengths, finger flexion angles, and exact L/R handedness (`hand_presence_flip == 0`),
    geometry for `pov<deg>` is extracted from non-mirrored 3D camera-pitched Observer-162
    landmarks (`rotate_observer_162_camera_3d(base, pitch_deg=-deg)`).
    """
    match = _VIEW_PATTERN.match(view_name)
    if not match:
        raise ValueError(f"Unsupported view name '{view_name}'.")

    if view_name.startswith("pov"):
        deg = float(match.group(6))
        base = np.nan_to_num(
            np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0
        )
        geom_source = rotate_observer_162_camera_3d(base, pitch_deg=-deg)
        return extract_geometry_from_observer_162(geom_source)

    source = seq_view if seq_view is not None else transform_observer_162_view(seq_162, view_name)
    return extract_geometry_from_observer_162(source)


def _close_memmap(arr: np.ndarray) -> None:
    """Explicitly release OS mmap handle (important on Windows before unlink/rebuild)."""
    mm = getattr(arr, "_mmap", None)
    if mm is not None:
        try:
            mm.close()
        except Exception:
            pass


def _count_nonfinite_chunked(arr: np.ndarray, chunk_rows: int = 128) -> int:
    """Count NaN/Inf values in chunks so large memmaps do not spike RSS."""
    total = 0
    n = int(arr.shape[0])
    for start in range(0, n, chunk_rows):
        chunk = arr[start : min(n, start + chunk_rows)]
        total += int(np.size(chunk) - np.count_nonzero(np.isfinite(chunk)))
    return total


def _manifest_is_valid(
    cache_dir: Path,
    expected_sha256: Optional[str],
    required_views: Optional[Sequence[str]],
) -> Tuple[bool, Optional[Dict[str, Any]], str]:
    manifest_path = cache_dir / "manifest.json"
    if not manifest_path.is_file():
        return False, None, "manifest.json missing"

    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return False, None, f"manifest.json unreadable: {exc}"

    if manifest.get("schema_version") != CACHE_SCHEMA_VERSION:
        return False, manifest, "schema_version mismatch"

    if expected_sha256 is not None and manifest.get("source_sha256") != expected_sha256:
        return False, manifest, "source_sha256 mismatch"

    if int(manifest.get("nan_inf_count", -1)) != 0:
        return False, manifest, "manifest nan_inf_count != 0"

    cached_views = list(manifest.get("views", []))
    files_map = manifest.get("files", {})
    check_views = list(required_views) if required_views is not None else cached_views
    if not check_views:
        return False, manifest, "no views in manifest"

    for view_name in check_views:
        if view_name not in cached_views or view_name not in files_map:
            return False, manifest, f"missing view '{view_name}'"
        vfiles = files_map[view_name]
        for key in ("sequences", "geometry", "static_pose"):
            rel = vfiles.get(key)
            if not rel or not (cache_dir / rel).is_file():
                return False, manifest, f"missing file for view '{view_name}' key '{key}'"

    return True, manifest, "ok"


class MmapMultiviewCache(Mapping[str, Dict[str, np.ndarray]]):
    """
    Read-only container of OS memory-mapped (`mmap_mode="r"`) multi-view feature arrays.

    Supports dict-style access (`cache["yaw_p10"]["sequences"]`) as well as
    context-manager cleanup (`with load_multiview_mmap_cache(...) as cache:`).
    """

    def __init__(
        self,
        cache_dir: Path,
        manifest: Dict[str, Any],
        views: Dict[str, Dict[str, np.ndarray]],
    ) -> None:
        self.cache_dir = Path(cache_dir)
        self.manifest = manifest
        self._views = views

    @property
    def view_names(self) -> Tuple[str, ...]:
        return tuple(self._views.keys())

    @property
    def sha256(self) -> str:
        return str(self.manifest.get("source_sha256", ""))

    @property
    def num_samples(self) -> int:
        return int(self.manifest.get("num_samples", 0))

    @property
    def time_steps(self) -> int:
        return int(self.manifest.get("time_steps", 0))

    @property
    def total_bytes(self) -> int:
        return int(self.manifest.get("total_bytes", 0))

    def get_view(self, view_name: str) -> Dict[str, np.ndarray]:
        return self._views[view_name]

    def __getitem__(self, view_name: str) -> Dict[str, np.ndarray]:
        return self._views[view_name]

    def __iter__(self) -> Iterator[str]:
        return iter(self._views)

    def __len__(self) -> int:
        return len(self._views)

    def close(self) -> None:
        for view_dict in self._views.values():
            for arr in view_dict.values():
                _close_memmap(arr)
        self._views.clear()

    def __enter__(self) -> "MmapMultiviewCache":
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


def build_multiview_mmap_cache(
    npz_path: Path | str,
    cache_dir: Path | str,
    views: Sequence[str] = DEFAULT_MULTIVIEW_NAMES,
    *,
    force_rebuild: bool = False,
    apply_low_cpu: bool = True,
    max_threads: int = 3,
) -> Dict[str, Any]:
    """
    Pre-compute rotated 162-D sequences, 92-D geometry tensors, and 84-D static
    pose descriptors ONCE into memory-mapped `.npy` files (`open_memmap`).

    Skips work when `manifest.json` already matches the source `.npz` SHA-256
    fingerprint and all requested views exist on disk (unless `force_rebuild=True`).
    """
    if apply_low_cpu:
        set_low_cpu_impact(max_threads=max_threads)

    src_path = Path(npz_path)
    out_dir = Path(cache_dir)
    if not src_path.is_file():
        raise FileNotFoundError(f"Source dataset not found: {src_path}")

    view_list = tuple(str(v) for v in views)
    if not view_list:
        raise ValueError("views must contain at least one view name.")
    for v in view_list:
        if not _VIEW_PATTERN.match(v):
            raise ValueError(f"Invalid view name: {v}")

    source_sha256 = compute_file_sha256(src_path)
    if not force_rebuild:
        valid, existing_manifest, _ = _manifest_is_valid(out_dir, source_sha256, view_list)
        if valid and existing_manifest is not None:
            return existing_manifest

    out_dir.mkdir(parents=True, exist_ok=True)
    t0 = time.perf_counter()

    with np.load(src_path, allow_pickle=False) as data:
        if "sequences" not in data.files:
            raise KeyError(f"'sequences' key missing in {src_path}; found {data.files}")
        sequences = np.asarray(data["sequences"], dtype=np.float32)

    if sequences.ndim != 3 or sequences.shape[2] != OBSERVER_DIM:
        raise ValueError(
            f"Expected sequences shape (N, T, {OBSERVER_DIM}), got {sequences.shape}"
        )

    num_samples, time_steps, _ = sequences.shape
    files_manifest: Dict[str, Dict[str, str]] = {}
    total_nonfinite = 0
    total_bytes = 0

    sha_tag = source_sha256[:8]
    for view_name in view_list:
        seq_final_name = f"{view_name}_sequences.npy"
        geom_final_name = f"{view_name}_geometry.npy"
        stat_final_name = f"{view_name}_static_pose.npy"

        # Build into temporary .npy files first so active Windows mmap readers never
        # see partial writes or fail the build with OSError(22)/PermissionError.
        seq_tmp_path = out_dir / f"{view_name}_{sha_tag}_sequences.tmp.npy"
        geom_tmp_path = out_dir / f"{view_name}_{sha_tag}_geometry.tmp.npy"
        stat_tmp_path = out_dir / f"{view_name}_{sha_tag}_static_pose.tmp.npy"

        seq_mm = np.lib.format.open_memmap(
            seq_tmp_path,
            mode="w+",
            dtype=np.float32,
            shape=(num_samples, time_steps, OBSERVER_DIM),
        )
        geom_mm = np.lib.format.open_memmap(
            geom_tmp_path,
            mode="w+",
            dtype=np.float32,
            shape=(num_samples, time_steps, GEOMETRY_DIM),
        )
        stat_mm = np.lib.format.open_memmap(
            stat_tmp_path,
            mode="w+",
            dtype=np.float32,
            shape=(num_samples, STATIC_POSE_DIM),
        )

        try:
            for idx in range(num_samples):
                seq_v = transform_observer_162_view(sequences[idx], view_name)
                geom_pack = extract_view_geometry_and_static_pose(
                    sequences[idx], view_name, seq_view=seq_v
                )
                seq_mm[idx] = seq_v
                geom_mm[idx] = geom_pack["geometry"]
                stat_mm[idx] = geom_pack["static_pose"]

            seq_mm.flush()
            geom_mm.flush()
            stat_mm.flush()

            total_nonfinite += _count_nonfinite_chunked(seq_mm)
            total_nonfinite += _count_nonfinite_chunked(geom_mm)
            total_nonfinite += _count_nonfinite_chunked(stat_mm)
        finally:
            _close_memmap(seq_mm)
            _close_memmap(geom_mm)
            _close_memmap(stat_mm)
            del seq_mm, geom_mm, stat_mm

        if total_nonfinite != 0:
            for p in (seq_tmp_path, geom_tmp_path, stat_tmp_path):
                try:
                    p.unlink(missing_ok=True)
                except OSError:
                    pass
            raise ValueError(
                f"Detected {total_nonfinite} NaN/Inf values while building view '{view_name}'."
            )

        def _commit_npy(tmp_path: Path, canonical_name: str, fallback_name: str) -> Tuple[str, Path]:
            canonical_path = out_dir / canonical_name
            try:
                os.replace(tmp_path, canonical_path)
                return canonical_name, canonical_path
            except OSError:
                fallback_path = out_dir / fallback_name
                os.replace(tmp_path, fallback_path)
                return fallback_name, fallback_path

        seq_fname, seq_path = _commit_npy(
            seq_tmp_path, seq_final_name, f"{view_name}_{sha_tag}_sequences.npy"
        )
        geom_fname, geom_path = _commit_npy(
            geom_tmp_path, geom_final_name, f"{view_name}_{sha_tag}_geometry.npy"
        )
        stat_fname, stat_path = _commit_npy(
            stat_tmp_path, stat_final_name, f"{view_name}_{sha_tag}_static_pose.npy"
        )

        files_manifest[view_name] = {
            "sequences": seq_fname,
            "geometry": geom_fname,
            "static_pose": stat_fname,
        }
        total_bytes += seq_path.stat().st_size + geom_path.stat().st_size + stat_path.stat().st_size

    elapsed_sec = round(time.perf_counter() - t0, 3)
    manifest: Dict[str, Any] = {
        "schema_version": CACHE_SCHEMA_VERSION,
        "source_npz": str(src_path.resolve()),
        "source_name": src_path.name,
        "source_sha256": source_sha256,
        "num_samples": int(num_samples),
        "time_steps": int(time_steps),
        "observer_dim": int(OBSERVER_DIM),
        "geometry_dim": int(GEOMETRY_DIM),
        "static_pose_dim": int(STATIC_POSE_DIM),
        "views": list(view_list),
        "files": files_manifest,
        "nan_inf_count": int(total_nonfinite),
        "total_bytes": int(total_bytes),
        "total_mb": round(total_bytes / (1024.0 * 1024.0), 2),
        "build_seconds": elapsed_sec,
        "built_at_utc": datetime.now(timezone.utc).isoformat(),
    }

    manifest_tmp = out_dir / "manifest.json.tmp"
    manifest_final = out_dir / "manifest.json"
    manifest_tmp.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    os.replace(manifest_tmp, manifest_final)
    return manifest


def load_multiview_mmap_cache(
    cache_dir: Path | str,
    *,
    npz_path: Optional[Path | str] = None,
    views: Optional[Sequence[str]] = None,
    auto_rebuild: bool = True,
    verify_finite: bool = True,
    apply_low_cpu: bool = False,
    max_threads: int = 3,
) -> MmapMultiviewCache:
    """
    Open pre-computed multi-view `.npy` feature tensors in read-only memory-mapped mode
    (`np.load(..., mmap_mode="r")`).

    - Verifies SHA-256 fingerprint when `npz_path` is provided.
    - If fingerprint changed or cache is missing and `auto_rebuild=True` (with `npz_path`),
      automatically rebuilds the cache before opening.
    - Enforces `0` NaN/Inf check (chunked scan to preserve low RSS).
    """
    if apply_low_cpu:
        set_low_cpu_impact(max_threads=max_threads)

    out_dir = Path(cache_dir)
    expected_sha = compute_file_sha256(npz_path) if npz_path is not None else None
    valid, manifest, reason = _manifest_is_valid(out_dir, expected_sha, views)

    if not valid:
        if auto_rebuild and npz_path is not None:
            rebuild_views = tuple(views) if views is not None else DEFAULT_MULTIVIEW_NAMES
            manifest = build_multiview_mmap_cache(
                npz_path=npz_path,
                cache_dir=out_dir,
                views=rebuild_views,
                force_rebuild=True,
                apply_low_cpu=apply_low_cpu,
                max_threads=max_threads,
            )
        else:
            raise ValueError(
                f"Invalid or stale mmap feature cache at {out_dir} ({reason}). "
                "Provide npz_path with auto_rebuild=True or call build_multiview_mmap_cache()."
            )

    assert manifest is not None
    selected_views = tuple(views) if views is not None else tuple(manifest["views"])
    loaded: Dict[str, Dict[str, np.ndarray]] = {}

    try:
        for view_name in selected_views:
            vfiles = manifest["files"][view_name]
            seq_arr = np.load(out_dir / vfiles["sequences"], mmap_mode="r")
            geom_arr = np.load(out_dir / vfiles["geometry"], mmap_mode="r")
            stat_arr = np.load(out_dir / vfiles["static_pose"], mmap_mode="r")

            if verify_finite:
                bad = (
                    _count_nonfinite_chunked(seq_arr)
                    + _count_nonfinite_chunked(geom_arr)
                    + _count_nonfinite_chunked(stat_arr)
                )
                if bad != 0:
                    _close_memmap(seq_arr)
                    _close_memmap(geom_arr)
                    _close_memmap(stat_arr)
                    raise ValueError(
                        f"Corrupted mmap cache view '{view_name}': found {bad} NaN/Inf values."
                    )

            loaded[view_name] = {
                "sequences": seq_arr,
                "geometry": geom_arr,
                "static_pose": stat_arr,
            }
    except Exception:
        for vdict in loaded.values():
            for arr in vdict.values():
                _close_memmap(arr)
        raise

    return MmapMultiviewCache(cache_dir=out_dir, manifest=manifest, views=loaded)


def _parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build or verify KHKT SignCam multi-view memory-mapped feature cache."
    )
    parser.add_argument(
        "--npz",
        type=Path,
        default=Path("data/pipeline/open_vocab_500/open_vocab_500_train.npz"),
        help="Path to source dataset .npz file.",
    )
    parser.add_argument(
        "--cache-dir",
        type=Path,
        default=Path("data/pipeline/open_vocab_500/mmap_cache"),
        help="Directory to store memory-mapped .npy files and manifest.json.",
    )
    parser.add_argument(
        "--views",
        nargs="+",
        default=list(DEFAULT_MULTIVIEW_NAMES),
        help="Camera views to pre-compute.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Force rebuild even when SHA-256 fingerprint matches.",
    )
    parser.add_argument(
        "--max-threads",
        type=int,
        default=3,
        help="Maximum PyTorch intra-op threads for thermal relief.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = _parse_args(argv)
    cpu_info = set_low_cpu_impact(max_threads=args.max_threads)
    manifest = build_multiview_mmap_cache(
        npz_path=args.npz,
        cache_dir=args.cache_dir,
        views=args.views,
        force_rebuild=args.force,
        apply_low_cpu=False,
        max_threads=args.max_threads,
    )
    print(json.dumps({"cpu_policy": cpu_info, "manifest": manifest}, indent=2))
    return 0


__all__ = [
    "BELOW_NORMAL_PRIORITY_CLASS",
    "CACHE_SCHEMA_VERSION",
    "DEFAULT_MULTIVIEW_NAMES",
    "MmapMultiviewCache",
    "build_multiview_mmap_cache",
    "compute_file_sha256",
    "extract_view_geometry_and_static_pose",
    "load_multiview_mmap_cache",
    "set_low_cpu_impact",
    "transform_observer_162_view",
]


if __name__ == "__main__":
    raise SystemExit(main())
