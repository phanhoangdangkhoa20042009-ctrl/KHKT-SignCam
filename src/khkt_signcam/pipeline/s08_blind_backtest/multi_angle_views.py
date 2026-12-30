"""
Multi-Angle 3D Camera Stress Matrix Generator (6 Viewpoints + 5-15% Hand Pose Noise).

Generates physically grounded rotated/POV camera views from canonical Observer-162
sequences `(T, 162)` across 6 viewpoints:
  1. `front_0deg`   — Clean 0 deg front camera baseline (0% noise)
  2. `yaw_p20deg`   — 3D camera yaw +20 deg + 5% realistic hand pose noise
  3. `yaw_m20deg`   — 3D camera yaw -20 deg + 5% realistic hand pose noise
  4. `yaw_p30deg`   — 3D camera yaw +30 deg + 10% realistic hand pose noise
  5. `yaw_m30deg`   — 3D camera yaw -30 deg + 10% realistic hand pose noise
  6. `ov5647_pov45` — OV5647 45 deg downward-pitch hat-camera POV + 15% hand pose noise

Zero subtitle or label dependency: strictly operates on numeric landmark tensors.
"""

from __future__ import annotations

import math
from dataclasses import asdict, dataclass
from typing import Dict, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.pov_projection import (
    CANONICAL_PALM_SCALE,
    FEATURE_DIM,
    _angle3d_scalar,
    _dist3d,
    _write_hand_features,
    convert_observer_seq_to_pov,
    reconstruct_observer_landmarks_from_162,
)

_INV_PI = 1.0 / math.pi


@dataclass(frozen=True)
class ViewpointSpec:
    """Specification for a single camera viewpoint in the multi-angle stress matrix."""

    name: str
    yaw_deg: float = 0.0
    pitch_deg: float = 0.0
    roll_deg: float = 0.0
    is_pov: bool = False
    noise_std: float = 0.0
    description: str = ""

    def to_dict(self) -> Dict[str, object]:
        return asdict(self)


DEFAULT_SIX_VIEWPOINTS: Tuple[ViewpointSpec, ...] = (
    ViewpointSpec(
        name="front_0deg",
        yaw_deg=0.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.0,
        description="Front Observer 0 deg (clean baseline)",
    ),
    ViewpointSpec(
        name="yaw_p20deg",
        yaw_deg=20.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.05,
        description="Camera Yaw +20 deg + 5% hand pose noise",
    ),
    ViewpointSpec(
        name="yaw_m20deg",
        yaw_deg=-20.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.05,
        description="Camera Yaw -20 deg + 5% hand pose noise",
    ),
    ViewpointSpec(
        name="yaw_p30deg",
        yaw_deg=30.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.10,
        description="Camera Yaw +30 deg + 10% hand pose noise",
    ),
    ViewpointSpec(
        name="yaw_m30deg",
        yaw_deg=-30.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.10,
        description="Camera Yaw -30 deg + 10% hand pose noise",
    ),
    ViewpointSpec(
        name="ov5647_pov45",
        yaw_deg=0.0,
        pitch_deg=45.0,
        roll_deg=0.0,
        is_pov=True,
        noise_std=0.15,
        description="OV5647 Hat POV45 + 15% hand pose noise",
    ),
)

EXTENDED_EIGHT_VIEWPOINTS: Tuple[ViewpointSpec, ...] = (
    DEFAULT_SIX_VIEWPOINTS[0],
    ViewpointSpec(
        name="yaw_p10deg",
        yaw_deg=10.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.03,
        description="Camera Yaw +10 deg + 3% hand pose noise",
    ),
    ViewpointSpec(
        name="yaw_m10deg",
        yaw_deg=-10.0,
        pitch_deg=0.0,
        roll_deg=0.0,
        is_pov=False,
        noise_std=0.03,
        description="Camera Yaw -10 deg + 3% hand pose noise",
    ),
    *DEFAULT_SIX_VIEWPOINTS[1:],
)


def _rotation_matrix_3d(yaw_deg: float, pitch_deg: float, roll_deg: float) -> np.ndarray:
    """Build right-handed 3x3 SO(3) camera rotation matrix (Y-yaw, X-pitch, Z-roll)."""
    yr = math.radians(yaw_deg)
    pr = math.radians(pitch_deg)
    rr = math.radians(roll_deg)

    cy, sy = math.cos(yr), math.sin(yr)
    cp, sp = math.cos(pr), math.sin(pr)
    cr, sr = math.cos(rr), math.sin(rr)

    r_y = np.array([[cy, 0.0, sy], [0.0, 1.0, 0.0], [-sy, 0.0, cy]], dtype=np.float64)
    r_x = np.array([[1.0, 0.0, 0.0], [0.0, cp, -sp], [0.0, sp, cp]], dtype=np.float64)
    r_z = np.array([[cr, -sr, 0.0], [sr, cr, 0.0], [0.0, 0.0, 1.0]], dtype=np.float64)
    return r_z @ r_x @ r_y


def _project_points_camera(
    pts: np.ndarray,
    rot: np.ndarray,
    center: np.ndarray,
    focal: float = 1.40,
) -> np.ndarray:
    """Rotate 3D points around torso center and apply weak-perspective foreshortening."""
    rel = pts - center[None, :]
    rotated = rel @ rot.T
    depth = np.maximum(0.45, float(focal) + rotated[:, 2])
    scale = float(focal) / depth
    out = np.empty_like(rotated)
    out[:, 0] = center[0] + rotated[:, 0] * scale
    out[:, 1] = center[1] + rotated[:, 1] * scale
    out[:, 2] = center[2] + rotated[:, 2]
    return out


def _encode_observer_arm(
    shoulder: np.ndarray,
    elbow: np.ndarray,
    wrist: np.ndarray,
    out: np.ndarray,
    offset: int,
) -> None:
    """Encode 3D (shoulder, elbow, wrist) into Observer-162 10-dim arm block."""
    u = elbow - shoulder
    l = wrist - elbow
    len_u = float(np.linalg.norm(u[:2]))
    len_l = float(np.linalg.norm(l[:2]))
    total = max(0.05, len_u + len_l)

    elbow_ang = _angle3d_scalar(
        float(shoulder[0]), float(shoulder[1]), float(shoulder[2]),
        float(elbow[0]), float(elbow[1]), float(elbow[2]),
        float(wrist[0]), float(wrist[1]), float(wrist[2]),
    )
    elev_ang = _angle3d_scalar(
        float(shoulder[0]), float(shoulder[1]) + 1.0, float(shoulder[2]),
        float(shoulder[0]), float(shoulder[1]), float(shoulder[2]),
        float(elbow[0]), float(elbow[1]), float(elbow[2]),
    )

    out[offset + 0] = 1.0
    out[offset + 1] = float(np.clip(shoulder[0], 0.0, 1.0))
    out[offset + 2] = float(np.clip(shoulder[1], 0.0, 1.0))
    out[offset + 3] = float(u[0] / total)
    out[offset + 4] = float(u[1] / total)
    out[offset + 5] = float(l[0] / total)
    out[offset + 6] = float(l[1] / total)
    out[offset + 7] = float(total)
    out[offset + 8] = float(elbow_ang * _INV_PI)
    out[offset + 9] = float(elev_ang * _INV_PI)


def rotate_observer_seq_3d(
    seq_162: np.ndarray,
    yaw_deg: float = 0.0,
    pitch_deg: float = 0.0,
    roll_deg: float = 0.0,
    focal: float = 1.40,
    palm_scale: float = CANONICAL_PALM_SCALE,
) -> np.ndarray:
    """
    Apply true 3D camera rotation (yaw/pitch/roll) to an Observer-162 sequence `(T, 162)`.
    Reconstructs 3D arms & 21x3 hands, rotates in 3D around torso center `(0.5, 0.5, 0.0)`,
    applies weak-perspective projection, and re-encodes into canonical Observer-162.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] != FEATURE_DIM:
        raise ValueError(f"Expected (T, {FEATURE_DIM}) sequence, got {arr.shape}")
    if abs(yaw_deg) < 1e-6 and abs(pitch_deg) < 1e-6 and abs(roll_deg) < 1e-6:
        return arr.copy()

    rot = _rotation_matrix_3d(yaw_deg=yaw_deg, pitch_deg=pitch_deg, roll_deg=roll_deg)
    center = np.array([0.5, 0.5, 0.0], dtype=np.float64)
    t_len = arr.shape[0]
    out = np.zeros((t_len, FEATURE_DIM), dtype=np.float32)

    for t in range(t_len):
        v = arr[t]
        lh, rh = reconstruct_observer_landmarks_from_162(v, palm_scale=palm_scale)
        rot_lh = _project_points_camera(lh, rot, center, focal=focal) if lh is not None else None
        rot_rh = _project_points_camera(rh, rot, center, focal=focal) if rh is not None else None

        # Rotate arm kinematics when present
        for arm_off in (0, 10):
            if float(v[arm_off]) > 0.5:
                tot = max(0.05, float(v[arm_off + 7]) if float(v[arm_off + 7]) > 0.0 else 0.5)
                sh = np.array([float(v[arm_off + 1]), float(v[arm_off + 2]), 0.0], dtype=np.float64)
                el = sh + np.array([float(v[arm_off + 3]) * tot, float(v[arm_off + 4]) * tot, 0.0], dtype=np.float64)
                wr = el + np.array([float(v[arm_off + 5]) * tot, float(v[arm_off + 6]) * tot, 0.0], dtype=np.float64)
                arm_pts = _project_points_camera(np.stack([sh, el, wr], axis=0), rot, center, focal=focal)
                _encode_observer_arm(arm_pts[0], arm_pts[1], arm_pts[2], out[t], arm_off)

        _write_hand_features(rot_lh, out[t], 20, mirror_x=False)
        _write_hand_features(rot_rh, out[t], 89, mirror_x=False)

        if rot_lh is not None and rot_rh is not None:
            lw = rot_lh[0]
            rw = rot_rh[0]
            out[t, 158] = float(rw[0] - lw[0])
            out[t, 159] = float(rw[1] - lw[1])
            out[t, 160] = float(rw[2] - lw[2])
            out[t, 161] = _dist3d(lw, rw)

    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def apply_hand_pose_noise(
    seq_162: np.ndarray,
    noise_std: float,
    rng: np.random.Generator,
) -> np.ndarray:
    """
    Inject realistic 5-15% user hand-pose & arm execution noise into active frames only.
    Preserves hand/arm presence flags, keeps wrist origin anchored at 0, and recomputes
    fingertip-to-wrist distances and inter-wrist distance consistently with 0 NaN/Inf.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    std = float(max(0.0, noise_std))
    if std <= 1e-8:
        return arr.copy()

    out = arr.copy()
    t_len = out.shape[0]
    tip_indices = (4, 8, 12, 16, 20)

    # Smooth temporally correlated human execution variance + per-frame sensor jitter
    for offset in (20, 89):
        pres = out[:, offset + 68] > 0.5
        if not np.any(pres):
            continue
        n_active = int(np.sum(pres))
        rel = out[pres, offset : offset + 63].reshape(n_active, 21, 3)

        # Combine sequence-level human articulation bias (60%) + per-frame jitter (40%)
        seq_bias = rng.normal(0.0, std * 0.60, size=(1, 21, 3)).astype(np.float32)
        frame_jitter = rng.normal(0.0, std * 0.40, size=(n_active, 21, 3)).astype(np.float32)
        noise = seq_bias + frame_jitter
        noise[:, 0, :] = 0.0  # wrist stays origin in palm-normalized space

        noisy_rel = rel + noise
        out[pres, offset : offset + 63] = noisy_rel.reshape(n_active, 63)

        for k, tip_idx in enumerate(tip_indices):
            out[pres, offset + 63 + k] = np.linalg.norm(noisy_rel[:, tip_idx, :], axis=-1).astype(np.float32)

    # Mild arm anchor / angle execution variance on active arms
    for arm_off in (0, 10):
        pres = out[:, arm_off] > 0.5
        if not np.any(pres):
            continue
        n_active = int(np.sum(pres))
        out[pres, arm_off + 1 : arm_off + 7] += rng.normal(
            0.0, std * 0.25, size=(n_active, 6)
        ).astype(np.float32)
        out[pres, arm_off + 8 : arm_off + 10] = np.clip(
            out[pres, arm_off + 8 : arm_off + 10]
            + rng.normal(0.0, std * 0.12, size=(n_active, 2)).astype(np.float32),
            0.0,
            1.0,
        )

    # Inter-hand vector noise when both hands are present
    both = (out[:, 88] > 0.5) & (out[:, 157] > 0.5)
    if np.any(both):
        n_both = int(np.sum(both))
        out[both, 158:161] += rng.normal(0.0, std * 0.15, size=(n_both, 3)).astype(np.float32)
        out[both, 161] = np.linalg.norm(out[both, 158:161], axis=-1).astype(np.float32)

    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def generate_viewpoint_sequence(
    observer_162: np.ndarray,
    spec: ViewpointSpec,
    seed: int = 2026,
    noise_override: Optional[float] = None,
) -> np.ndarray:
    """Transform an Observer-162 sequence into a target viewpoint with deterministic noise."""
    if spec.is_pov:
        projected = convert_observer_seq_to_pov(
            observer_162,
            pitch_deg=float(spec.pitch_deg),
            yaw_deg=float(spec.yaw_deg),
            roll_deg=float(spec.roll_deg),
        )
    else:
        projected = rotate_observer_seq_3d(
            observer_162,
            yaw_deg=float(spec.yaw_deg),
            pitch_deg=float(spec.pitch_deg),
            roll_deg=float(spec.roll_deg),
        )

    eff_noise = float(spec.noise_std if noise_override is None else noise_override)
    if eff_noise > 0.0:
        rng = np.random.default_rng(int(seed))
        projected = apply_hand_pose_noise(projected, noise_std=eff_noise, rng=rng)
    return projected.astype(np.float32)


def generate_six_view_matrix(
    observer_162: np.ndarray,
    viewpoints: Sequence[ViewpointSpec] = DEFAULT_SIX_VIEWPOINTS,
    seed: int = 2026,
    noise_override: Optional[float] = None,
) -> Dict[str, np.ndarray]:
    """Generate the full Multi-Angle Stress Matrix for one blind long video."""
    matrix: Dict[str, np.ndarray] = {}
    for idx, spec in enumerate(viewpoints):
        matrix[spec.name] = generate_viewpoint_sequence(
            observer_162,
            spec=spec,
            seed=int(seed) + idx * 97,
            noise_override=noise_override,
        )
    return matrix
