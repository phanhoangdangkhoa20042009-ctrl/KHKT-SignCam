"""
Unit & Parity Tests for Stage 02 Memory-Mapped Multi-View Feature Cache & CPU Relief.

Verifies:
1. `set_low_cpu_impact()` sets Windows `BELOW_NORMAL_PRIORITY_CLASS`, `OMP_NUM_THREADS=1`,
   `MKL_NUM_THREADS=1`, and PyTorch thread cap cleanly.
2. `build_multiview_mmap_cache()` + `load_multiview_mmap_cache()` produce `0` NaN/Inf.
3. Exact numerical parity vs live `rotate_observer_162_camera_3d`, `convert_observer_seq_to_pov`,
   and `extract_geometry_from_observer_162`.
4. Explicit `±10°` (`yaw_p10`, `yaw_m10`) and `±20°` (`yaw_p20`, `yaw_m20`) views are present
   alongside `front_0`, `yaw_p30`, `yaw_m30`, `pov45`.
5. SHA-256 fingerprint check skips redundant rebuilds and auto-rebuilds when source `.npz` changes.
6. `mmap_mode="r"` returns read-only `np.memmap` views with minimal RSS growth.
"""

from __future__ import annotations

import os
from pathlib import Path

import numpy as np
import pytest

from src.khkt_signcam.data.pov_projection import convert_observer_seq_to_pov
from src.khkt_signcam.pipeline import GEOMETRY_DIM, OBSERVER_DIM, STATIC_POSE_DIM, TIME_STEPS
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    extract_geometry_from_observer_162,
)
from src.khkt_signcam.pipeline.s02_geometry.mmap_feature_cache import (
    BELOW_NORMAL_PRIORITY_CLASS,
    DEFAULT_MULTIVIEW_NAMES,
    build_multiview_mmap_cache,
    load_multiview_mmap_cache,
    set_low_cpu_impact,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    rotate_observer_162_camera_3d,
)


def _make_synthetic_observer_npz(path: Path, n_samples: int = 6, seed: int = 42) -> np.ndarray:
    """Create a realistic synthetic Observer-162 .npz dataset with valid hand & arm presence."""
    rng = np.random.default_rng(seed)
    seqs = np.zeros((n_samples, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)

    for i in range(n_samples):
        # Right arm present [10..19]
        seqs[i, :, 10] = 1.0
        seqs[i, :, 11] = 0.38 + rng.normal(0.0, 0.01, size=TIME_STEPS)
        seqs[i, :, 12] = 0.36 + rng.normal(0.0, 0.01, size=TIME_STEPS)
        seqs[i, :, 13] = 0.12
        seqs[i, :, 14] = 0.25
        seqs[i, :, 15] = 0.08
        seqs[i, :, 16] = -0.18
        seqs[i, :, 17] = 0.45

        # Right hand present [89..157]: 21*3 normalized coords + wrist pos + palm scale + flag
        for lm in range(1, 21):
            base_x = (lm % 5) * 0.18 - 0.36
            base_y = -(lm // 5) * 0.25 - 0.15
            base_z = 0.02 * (lm % 3)
            seqs[i, :, 89 + lm * 3 + 0] = base_x + rng.normal(0.0, 0.01, size=TIME_STEPS)
            seqs[i, :, 89 + lm * 3 + 1] = base_y + rng.normal(0.0, 0.01, size=TIME_STEPS)
            seqs[i, :, 89 + lm * 3 + 2] = base_z + rng.normal(0.0, 0.005, size=TIME_STEPS)
        seqs[i, :, 152] = 0.48 + 0.02 * np.sin(np.linspace(0.0, np.pi, TIME_STEPS))
        seqs[i, :, 153] = 0.52 + 0.02 * np.cos(np.linspace(0.0, np.pi, TIME_STEPS))
        seqs[i, :, 154] = 0.0
        seqs[i, :, 155] = 0.11  # palm scale
        seqs[i, :, 157] = 1.0  # right hand present flag

    np.savez_compressed(
        path,
        sequences=seqs,
        labels=np.arange(n_samples, dtype=np.int64),
    )
    return seqs


def test_set_low_cpu_impact_windows_and_threads() -> None:
    status = set_low_cpu_impact(max_threads=3)
    assert status["omp_num_threads"] == "1"
    assert status["mkl_num_threads"] == "1"
    assert os.environ["OMP_NUM_THREADS"] == "1"
    assert os.environ["MKL_NUM_THREADS"] == "1"
    assert status["max_threads"] == 3

    if os.name == "nt":
        assert status["below_normal_applied"] is True
        assert status["priority_class"] == BELOW_NORMAL_PRIORITY_CLASS

    if status["torch_threads_set"]:
        assert status["torch_num_threads"] == 3


def test_build_and_load_exact_parity_and_views(tmp_path: Path) -> None:
    npz_path = tmp_path / "mini_train.npz"
    cache_dir = tmp_path / "mmap_cache"
    seqs = _make_synthetic_observer_npz(npz_path, n_samples=4, seed=123)

    manifest = build_multiview_mmap_cache(
        npz_path=npz_path,
        cache_dir=cache_dir,
        views=DEFAULT_MULTIVIEW_NAMES,
        apply_low_cpu=False,
    )
    assert manifest["nan_inf_count"] == 0
    assert manifest["num_samples"] == 4
    assert manifest["time_steps"] == TIME_STEPS

    # Verify +-10 and +-20 views are explicitly present
    for required_view in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45"):
        assert required_view in manifest["views"]

    with load_multiview_mmap_cache(cache_dir, npz_path=npz_path, auto_rebuild=False) as cache:
        assert tuple(cache.view_names) == DEFAULT_MULTIVIEW_NAMES
        assert cache.num_samples == 4

        # Check read-only memmap type & shapes
        for v in DEFAULT_MULTIVIEW_NAMES:
            view_pack = cache[v]
            assert isinstance(view_pack["sequences"], np.memmap)
            assert isinstance(view_pack["geometry"], np.memmap)
            assert isinstance(view_pack["static_pose"], np.memmap)
            assert view_pack["sequences"].flags.writeable is False
            assert view_pack["sequences"].shape == (4, TIME_STEPS, OBSERVER_DIM)
            assert view_pack["geometry"].shape == (4, TIME_STEPS, GEOMETRY_DIM)
            assert view_pack["static_pose"].shape == (4, STATIC_POSE_DIM)
            assert np.isfinite(view_pack["sequences"]).all()
            assert np.isfinite(view_pack["geometry"]).all()
            assert np.isfinite(view_pack["static_pose"]).all()

        # Exact numerical parity vs live rotate_observer_162_camera_3d & extract_geometry_from_observer_162
        sample_idx = 2
        for view_name, yaw in (
            ("yaw_p10", 10.0),
            ("yaw_m10", -10.0),
            ("yaw_p20", 20.0),
            ("yaw_m20", -20.0),
            ("yaw_p30", 30.0),
            ("yaw_m30", -30.0),
        ):
            live_rot = rotate_observer_162_camera_3d(seqs[sample_idx], yaw_deg=yaw)
            live_geom = extract_geometry_from_observer_162(live_rot)
            np.testing.assert_allclose(cache[view_name]["sequences"][sample_idx], live_rot, atol=1e-6, rtol=0.0)
            np.testing.assert_allclose(cache[view_name]["geometry"][sample_idx], live_geom["geometry"], atol=1e-6, rtol=0.0)
            np.testing.assert_allclose(cache[view_name]["static_pose"][sample_idx], live_geom["static_pose"], atol=1e-6, rtol=0.0)

        live_pov45 = convert_observer_seq_to_pov(seqs[sample_idx], pitch_deg=45.0)
        np.testing.assert_allclose(cache["pov45"]["sequences"][sample_idx], live_pov45, atol=1e-6, rtol=0.0)
        live_pov45_geom = extract_geometry_from_observer_162(
            rotate_observer_162_camera_3d(seqs[sample_idx], pitch_deg=-45.0)
        )
        np.testing.assert_allclose(
            cache["pov45"]["geometry"][sample_idx], live_pov45_geom["geometry"], atol=1e-6, rtol=0.0
        )
        np.testing.assert_allclose(
            cache["pov45"]["static_pose"][sample_idx], live_pov45_geom["static_pose"], atol=1e-6, rtol=0.0
        )


def test_multiview_anatomical_parity_and_no_lr_swap(tmp_path: Path) -> None:
    """
    Regression test for Section A Q7:
    Verify ALL 8 views (including pov45 and +-10/+-20/+-30 deg yaw) preserve:
    - exact L/R handedness (`hand_presence_flip == 0`) on asymmetric single-hand and two-hand frames
    - anatomical finger flexion angles (`max_flex_err < 0.35 rad`)
    """
    npz_path = tmp_path / "asymmetric_lr.npz"
    cache_dir = tmp_path / "asymmetric_cache"
    seqs = _make_synthetic_observer_npz(npz_path, n_samples=4, seed=321)

    # Sample 0: right-hand only (from helper)
    # Sample 1: left-hand only (mirror right hand into left slot [20..88], zero right [89..157])
    seqs[1, :, 0:10] = seqs[1, :, 10:20]
    seqs[1, :, 1] = 1.0 - seqs[1, :, 1]
    seqs[1, :, 10:20] = 0.0
    seqs[1, :, 20:89] = seqs[1, :, 89:158]
    seqs[1, :, 20:83:3] = -seqs[1, :, 20:83:3]
    seqs[1, :, 83] = 1.0 - seqs[1, :, 83]
    seqs[1, :, 89:158] = 0.0

    # Sample 2: both hands present with distinct L/R presence windows
    seqs[2, :20, 0:10] = seqs[1, :20, 0:10]
    seqs[2, :20, 20:89] = seqs[1, :20, 20:89]
    seqs[2, 15:, 10:20] = seqs[0, 15:, 10:20]
    seqs[2, 15:, 89:158] = seqs[0, 15:, 89:158]
    seqs[2, :15, 89:158] = 0.0
    seqs[2, :15, 10:20] = 0.0

    np.savez_compressed(npz_path, sequences=seqs, labels=np.arange(4, dtype=np.int64))

    build_multiview_mmap_cache(
        npz_path=npz_path,
        cache_dir=cache_dir,
        views=DEFAULT_MULTIVIEW_NAMES,
        apply_low_cpu=False,
    )

    with load_multiview_mmap_cache(cache_dir, npz_path=npz_path, auto_rebuild=False) as cache:
        g0 = np.asarray(cache["front_0"]["geometry"])
        for view_name in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45"):
            gv = np.asarray(cache[view_name]["geometry"])
            flips_l = int(np.sum((g0[..., 38] > 0.5) != (gv[..., 38] > 0.5)))
            flips_r = int(np.sum((g0[..., 77] > 0.5) != (gv[..., 77] > 0.5)))
            assert flips_l + flips_r == 0, f"{view_name}: L/R hand presence flipped ({flips_l}, {flips_r})"

            mask_l = (g0[..., 38] > 0.5) & (gv[..., 38] > 0.5)
            mask_r = (g0[..., 77] > 0.5) & (gv[..., 77] > 0.5)
            if np.any(mask_l):
                max_err_l = float(np.max(np.abs(g0[mask_l, 9:24] - gv[mask_l, 9:24])))
                assert max_err_l < 0.35, f"{view_name}: max_flex_err_L={max_err_l:.4f} >= 0.35"
            if np.any(mask_r):
                max_err_r = float(np.max(np.abs(g0[mask_r, 48:63] - gv[mask_r, 48:63])))
                assert max_err_r < 0.35, f"{view_name}: max_flex_err_R={max_err_r:.4f} >= 0.35"


def test_sha256_fingerprint_skip_and_auto_rebuild(tmp_path: Path) -> None:
    npz_path = tmp_path / "dataset.npz"
    cache_dir = tmp_path / "cache"
    _make_synthetic_observer_npz(npz_path, n_samples=3, seed=7)

    m1 = build_multiview_mmap_cache(
        npz_path=npz_path,
        cache_dir=cache_dir,
        views=("front_0", "yaw_p10", "yaw_m10"),
        apply_low_cpu=False,
    )
    # Second call with unchanged npz should skip rebuild (same built_at_utc)
    m2 = build_multiview_mmap_cache(
        npz_path=npz_path,
        cache_dir=cache_dir,
        views=("front_0", "yaw_p10", "yaw_m10"),
        apply_low_cpu=False,
    )
    assert m1["source_sha256"] == m2["source_sha256"]
    assert m1["built_at_utc"] == m2["built_at_utc"]

    # Mutate source npz -> SHA-256 changes -> load_multiview_mmap_cache auto-rebuilds
    _make_synthetic_observer_npz(npz_path, n_samples=5, seed=99)
    with pytest.raises(ValueError, match="source_sha256 mismatch"):
        load_multiview_mmap_cache(
            cache_dir,
            npz_path=npz_path,
            views=("front_0", "yaw_p10", "yaw_m10"),
            auto_rebuild=False,
        )

    with load_multiview_mmap_cache(
        cache_dir,
        npz_path=npz_path,
        views=("front_0", "yaw_p10", "yaw_m10"),
        auto_rebuild=True,
    ) as rebuilt:
        assert rebuilt.num_samples == 5
        assert rebuilt.sha256 != m1["source_sha256"]
        assert rebuilt["yaw_p10"]["sequences"].shape == (5, TIME_STEPS, OBSERVER_DIM)


def test_mmap_low_rss_footprint(tmp_path: Path) -> None:
    """Verify opening read-only mmap views keeps RSS delta well below file payload size."""
    npz_path = tmp_path / "rss_test.npz"
    cache_dir = tmp_path / "rss_cache"
    _make_synthetic_observer_npz(npz_path, n_samples=40, seed=11)

    manifest = build_multiview_mmap_cache(
        npz_path=npz_path,
        cache_dir=cache_dir,
        views=DEFAULT_MULTIVIEW_NAMES,
        apply_low_cpu=False,
    )
    total_mb = manifest["total_mb"]
    assert total_mb > 5.0

    # Measure RSS around opening mmap (without materializing all pages)
    rss_before = _get_process_rss_mb()
    with load_multiview_mmap_cache(
        cache_dir,
        npz_path=npz_path,
        auto_rebuild=False,
        verify_finite=False,
    ) as cache:
        # Touch just a single slice from one view
        _ = float(cache["yaw_p20"]["sequences"][0, 0, 0])
        rss_after = _get_process_rss_mb()
        assert cache["yaw_p20"]["sequences"].flags.writeable is False

    if rss_before is not None and rss_after is not None:
        # Opening mmap should not load the full dataset into physical RSS
        assert (rss_after - rss_before) < max(total_mb * 0.6, 8.0)


def _get_process_rss_mb() -> float | None:
    try:
        import psutil  # type: ignore

        return float(psutil.Process(os.getpid()).memory_info().rss) / (1024.0 * 1024.0)
    except Exception:
        pass
    if os.name == "nt":
        try:
            import ctypes
            from ctypes import wintypes

            class PROCESS_MEMORY_COUNTERS(ctypes.Structure):
                _fields_ = [
                    ("cb", wintypes.DWORD),
                    ("PageFaultCount", wintypes.DWORD),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                ]

            counters = PROCESS_MEMORY_COUNTERS()
            counters.cb = ctypes.sizeof(PROCESS_MEMORY_COUNTERS)
            k32 = ctypes.WinDLL("kernel32", use_last_error=True)
            k32.GetCurrentProcess.restype = wintypes.HANDLE
            psapi = ctypes.WinDLL("psapi", use_last_error=True)
            psapi.GetProcessMemoryInfo.argtypes = [
                wintypes.HANDLE,
                ctypes.POINTER(PROCESS_MEMORY_COUNTERS),
                wintypes.DWORD,
            ]
            psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
            handle = k32.GetCurrentProcess()
            if psapi.GetProcessMemoryInfo(handle, ctypes.byref(counters), counters.cb):
                return float(counters.WorkingSetSize) / (1024.0 * 1024.0)
        except Exception:
            return None
    return None
