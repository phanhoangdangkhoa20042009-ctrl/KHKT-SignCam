"""
Stage 02 — True 3D Multi-Angle Camera Rotation & User Pose Variance Generator.

Supports:
- True 3D rigid camera rotations around torso midpoint `(0.5, 0.38, 0.0)`:
  `yaw_deg` (±20° / ±30°), `pitch_deg` (±20°), `roll_deg` (±15°).
- Realistic 5–20% human execution variance (anthropometric scale, joint angle jitter,
  temporal speed/phase warp, small head/camera tilt) without corrupting binary
  presence flags `[0, 10, 88, 157]` or absent limbs.
- Deterministic 6-view multi-angle stress pack (`front_0`, `yaw_p20`, `yaw_m20`,
  `yaw_p30`, `yaw_m30`, `pov45`) aligned with `s08_blind_backtest`.
"""

from __future__ import annotations

import math
from typing import Dict, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import build_frame_vectors
from src.khkt_signcam.data.pov_projection import (
    CANONICAL_PALM_SCALE,
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    convert_observer_seq_to_pov,
)
from src.khkt_signcam.pipeline import OBSERVER_DIM
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    reconstruct_arm_and_hands_from_162,
)


def _rotation_matrix_euler_xyz(yaw_deg: float, pitch_deg: float, roll_deg: float) -> np.ndarray:
    """Build 3x3 rotation matrix R = Rz(roll) @ Rx(pitch) @ Ry(yaw)."""
    yr = math.radians(float(yaw_deg))
    pr = math.radians(float(pitch_deg))
    rr = math.radians(float(roll_deg))

    cy, sy = math.cos(yr), math.sin(yr)
    cp, sp = math.cos(pr), math.sin(pr)
    cr, sr = math.cos(rr), math.sin(rr)

    ry = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]], dtype=np.float64)
    rx = np.array([[1.0, 0.0, 0.0], [0.0, cp, -sp], [0.0, sp, cp]], dtype=np.float64)
    rz = np.array([[cr, -sr, 0.0], [sr, cr, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
    return rz @ rx @ ry


def _rotate_points_3d(
    pts: np.ndarray,
    R: np.ndarray,
    pivot: np.ndarray,
    perspective_depth: float = 2.2,
) -> np.ndarray:
    """Apply weak-perspective 3D camera rotation around `pivot` to `(..., 3)` points."""
    rel = np.asarray(pts, dtype=np.float64) - pivot
    rot = rel @ R.T
    # Weak-perspective foreshortening so ±20-30 deg yaw produces realistic 2D projection shift
    depth = np.maximum(0.65, perspective_depth + rot[..., 2:3])
    scale = perspective_depth / depth
    proj_xy = rot[..., :2] * scale + pivot[:2]
    proj_z = rot[..., 2:3] + pivot[2]
    return np.concatenate([proj_xy, proj_z], axis=-1).astype(np.float32)


def rotate_observer_162_camera_3d(
    seq_162: np.ndarray,
    yaw_deg: float = 0.0,
    pitch_deg: float = 0.0,
    roll_deg: float = 0.0,
    palm_scale: float = CANONICAL_PALM_SCALE,
) -> np.ndarray:
    """
    Rotate an Observer-162 sequence `(T, 162)` in 3D camera space by `(yaw, pitch, roll)`
    degrees (e.g. `yaw=±20°/±30°`, `pitch=±20°`, `roll=±15°`) and re-encode cleanly to
    canonical Observer-162 preserving exact presence flags and 0 NaN/Inf.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] != OBSERVER_DIM:
        raise ValueError(f"Expected (T, 162) observer sequence, got {arr.shape}")
    if abs(yaw_deg) < 1e-6 and abs(pitch_deg) < 1e-6 and abs(roll_deg) < 1e-6:
        return arr.copy()

    T = arr.shape[0]
    pose_33, lh_3d, rh_3d = reconstruct_arm_and_hands_from_162(arr, palm_scale=palm_scale)
    R = _rotation_matrix_euler_xyz(yaw_deg=yaw_deg, pitch_deg=pitch_deg, roll_deg=roll_deg)

    out = np.zeros((T, OBSERVER_DIM), dtype=np.float32)
    default_pivot = np.array([0.5, 0.38, 0.0], dtype=np.float64)

    for t in range(T):
        has_la = bool(arr[t, 0] > 0.5)
        has_ra = bool(arr[t, 10] > 0.5)
        has_lh = bool(arr[t, 88] > 0.5)
        has_rh = bool(arr[t, 157] > 0.5)

        if has_la and has_ra:
            pivot = 0.5 * (pose_33[t, 11].astype(np.float64) + pose_33[t, 12].astype(np.float64))
        elif has_la:
            pivot = pose_33[t, 11].astype(np.float64)
        elif has_ra:
            pivot = pose_33[t, 12].astype(np.float64)
        else:
            pivot = default_pivot

        pose_rot = np.zeros((33, 3), dtype=np.float32)
        if has_la:
            pose_rot[[11, 13, 15]] = _rotate_points_3d(pose_33[t, [11, 13, 15]], R, pivot)
        if has_ra:
            pose_rot[[12, 14, 16]] = _rotate_points_3d(pose_33[t, [12, 14, 16]], R, pivot)

        lh_rot = _rotate_points_3d(lh_3d[t], R, pivot) if has_lh else None
        rh_rot = _rotate_points_3d(rh_3d[t], R, pivot) if has_rh else None

        # Zero out absent arm pose slots so build_frame_vectors keeps exact presence mask
        pose_arg: Optional[np.ndarray] = pose_rot if (has_la or has_ra) else None
        if pose_arg is not None:
            pose_list = [
                [float(p[0]), float(p[1]), float(p[2]), 1.0 if np.linalg.norm(p) > 1e-6 else 0.0]
                for p in pose_arg
            ]
        else:
            pose_list = None

        v162, _ = build_frame_vectors(
            pose_landmarks=pose_list,
            left_hand=lh_rot.tolist() if lh_rot is not None else None,
            right_hand=rh_rot.tolist() if rh_rot is not None else None,
        )
        # Enforce exact presence parity with source frame
        if not has_la:
            v162[0:10] = 0.0
        if not has_ra:
            v162[10:20] = 0.0
        if not has_lh:
            v162[20:89] = 0.0
        if not has_rh:
            v162[89:158] = 0.0
        if not (has_lh and has_rh):
            v162[158:162] = 0.0
        out[t] = v162

    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def apply_user_pose_variance_162(
    seq_162: np.ndarray,
    rng: np.random.Generator,
    variance_level: float = 0.12,
    max_yaw_deg: float = 25.0,
    max_pitch_deg: float = 15.0,
    max_roll_deg: float = 10.0,
) -> np.ndarray:
    """
    Simulate realistic 5–20% human signing execution variance + off-axis camera angle:
    - 3D camera rotation (yaw/pitch/roll)
    - Temporal speed & phase warp
    - Feature-aware anthropometric scale & handshape jitter preserving presence flags
    """
    v = float(np.clip(variance_level, 0.02, 0.25))
    x = np.asarray(seq_162, dtype=np.float32).copy()

    yaw = float(rng.uniform(-max_yaw_deg, max_yaw_deg))
    pitch = float(rng.uniform(-max_pitch_deg, max_pitch_deg))
    roll = float(rng.uniform(-max_roll_deg, max_roll_deg))
    x = rotate_observer_162_camera_3d(x, yaw_deg=yaw, pitch_deg=pitch, roll_deg=roll)

    x = apply_temporal_warp_and_shift(
        x,
        rng,
        speed_range=(max(0.72, 1.0 - v * 1.4), min(1.30, 1.0 + v * 1.4)),
        max_shift=max(1, int(round(v * 20))),
    )
    x = apply_feature_aware_jitter(
        x,
        rng,
        coord_jitter_std=v * 0.45,
        arm_shift_std=v * 0.35,
        scale_range=(max(0.80, 1.0 - v), min(1.22, 1.0 + v)),
    )
    return np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def generate_multi_angle_views_162(
    seq_162: np.ndarray,
    include_pov35_55: bool = False,
) -> Dict[str, np.ndarray]:
    """
    Generate the canonical 6-view multi-angle stress pack for a sequence `(T, 162)`:
    `front_0`, `yaw_p20`, `yaw_m20`, `yaw_p30`, `yaw_m30`, `pov45` (plus optional `pov35`/`pov55`).
    """
    base = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    views: Dict[str, np.ndarray] = {
        "front_0": base.copy(),
        "yaw_p20": rotate_observer_162_camera_3d(base, yaw_deg=20.0),
        "yaw_m20": rotate_observer_162_camera_3d(base, yaw_deg=-20.0),
        "yaw_p30": rotate_observer_162_camera_3d(base, yaw_deg=30.0),
        "yaw_m30": rotate_observer_162_camera_3d(base, yaw_deg=-30.0),
        "pov45": convert_observer_seq_to_pov(base, pitch_deg=45.0),
    }
    if include_pov35_55:
        views["pov35"] = convert_observer_seq_to_pov(base, pitch_deg=35.0)
        views["pov55"] = convert_observer_seq_to_pov(base, pitch_deg=55.0)
    return views


__all__ = [
    "apply_user_pose_variance_162",
    "generate_multi_angle_views_162",
    "rotate_observer_162_camera_3d",
]
