"""
Stage 02 — High-Precision 3D Hand/Arm Geometry Feature Extractor.

Extracts a deterministic, NaN-free 92-dimensional per-frame geometry tensor
(`GEOMETRY_DIM = 92`) and an 84-dimensional static pose-only descriptor
(`STATIC_POSE_DIM = 84`) from either:
  (A) Raw 3D landmarks: `left_hand_3d (T,21,3)`, `right_hand_3d (T,21,3)`,
      `pose_3d (T,33,3)` or `pose_upper_3d (T,11,3)`
  (B) Canonical Observer 162-D sequence `(T, 162)` (exact 3D finger angles,
      spread, palm normal, and wrist orientation because hand landmarks [0:63]
      preserve full scale-normalized 3D geometry).

Per-frame 92-D Layout (`GEOMETRY_FEATURE_SCHEMA`):
  [0..38]   Left hand block (39 dims):
            - [0..2]   wrist relative to chest midpoint (torso-normalized)
            - [3..5]   wrist relative to chin anchor (torso-normalized)
            - [6..8]   wrist relative to left shoulder (torso-normalized)
            - [9..23]  15 finger flexion angles (rad in [0, pi], 0=extended, pi=flexed):
                       Thumb(3), Index(3), Middle(3), Ring(3), Pinky(3) [MCP/PIP/DIP]
            - [24..27] 4 finger spread abduction angles (rad in [0, pi])
            - [28..30] unit palm_normal vector (pointing out of inner palm)
            - [31..33] wrist roll, pitch, yaw (rad in [-pi, pi])
            - [34..37] wrist unit quaternion [qx, qy, qz, qw] (qw >= 0)
            - [38]     hand presence flag (0.0 or 1.0)
  [39..77]  Right hand block (39 dims, identical layout relative to chest/chin/right_shoulder)
  [78..83]  Inter-hand geometry (6 dims):
            - [78..80] (right_wrist - left_wrist) torso-normalized
            - [81]     inter-wrist distance (torso-normalized)
            - [82]     dot(left_palm_normal, right_palm_normal)
            - [83]     both_hands_present flag (0.0 or 1.0)
  [84..91]  Temporal kinematics & Static Pose-Only flags (8 dims):
            - [84]     left_wrist_speed
            - [85]     right_wrist_speed
            - [86]     left_finger_shape_velocity (mean abs delta flexion rad/step)
            - [87]     right_finger_shape_velocity
            - [88]     total_motion_energy
            - [89]     is_static_frame (1.0 if hand present and low velocity)
            - [90]     sequence_is_static_pose (1.0 if sequence is static pose-only)
            - [91]     frame_hand_confidence (0..1)
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.pov_projection import (
    CANONICAL_PALM_SCALE,
    convert_observer_seq_to_pov,
    reconstruct_observer_landmarks_from_162,
)
from src.khkt_signcam.pipeline import (
    GEOMETRY_DIM,
    HAND_GEOM_DIM,
    INTER_HAND_GEOM_DIM,
    KINEMATICS_FLAG_DIM,
    OV5647_POV_PITCHES_DEG,
    STATIC_POSE_DIM,
)

# 15 anatomical finger flexion triplets (A, B, C) where flexion = pi - angle(A-B, C-B)
# Ordered: Thumb(3), Index(3), Middle(3), Ring(3), Pinky(3)
FINGER_FLEXION_TRIPLETS: Tuple[Tuple[int, int, int], ...] = (
    # Thumb: CMC, MCP, IP
    (0, 1, 2),
    (1, 2, 3),
    (2, 3, 4),
    # Index: MCP, PIP, DIP
    (0, 5, 6),
    (5, 6, 7),
    (6, 7, 8),
    # Middle: MCP, PIP, DIP
    (0, 9, 10),
    (9, 10, 11),
    (10, 11, 12),
    # Ring: MCP, PIP, DIP
    (0, 13, 14),
    (13, 14, 15),
    (14, 15, 16),
    # Pinky: MCP, PIP, DIP
    (0, 17, 18),
    (17, 18, 19),
    (18, 19, 20),
)

# 4 adjacent inter-finger spread pairs: ((base1, tip1), (base2, tip2))
FINGER_SPREAD_PAIRS: Tuple[Tuple[Tuple[int, int], Tuple[int, int]], ...] = (
    ((2, 4), (5, 6)),    # Thumb - Index
    ((5, 6), (9, 10)),   # Index - Middle
    ((9, 10), (13, 14)), # Middle - Ring
    ((13, 14), (17, 18)), # Ring - Pinky
)

GEOMETRY_FEATURE_SCHEMA: Dict[str, Any] = {
    "geometry_dim": GEOMETRY_DIM,
    "static_pose_dim": STATIC_POSE_DIM,
    "hand_block_dim": HAND_GEOM_DIM,
    "inter_hand_dim": INTER_HAND_GEOM_DIM,
    "kinematics_dim": KINEMATICS_FLAG_DIM,
    "slices": {
        "left_hand": [0, 39],
        "right_hand": [39, 78],
        "inter_hand": [78, 84],
        "kinematics_flags": [84, 92],
    },
    "hand_block_layout": {
        "wrist_rel_chest": [0, 3],
        "wrist_rel_chin": [3, 6],
        "wrist_rel_shoulder": [6, 9],
        "finger_flexion_15_rad": [9, 24],
        "finger_spread_4_rad": [24, 28],
        "palm_normal_unit": [28, 31],
        "wrist_rpy_rad": [31, 34],
        "wrist_quat_xyzw": [34, 38],
        "hand_present": [38, 39],
    },
    "kinematics_layout": {
        "left_wrist_speed": 84,
        "right_wrist_speed": 85,
        "left_shape_velocity": 86,
        "right_shape_velocity": 87,
        "total_motion_energy": 88,
        "is_static_frame": 89,
        "sequence_is_static_pose": 90,
        "frame_hand_confidence": 91,
    },
}

_EPS = 1e-7


def _safe_unit(v: np.ndarray, fallback: Tuple[float, float, float] = (0.0, 0.0, 1.0)) -> np.ndarray:
    arr = np.asarray(v, dtype=np.float64)
    n = float(np.linalg.norm(arr))
    if not math.isfinite(n) or n < _EPS:
        return np.asarray(fallback, dtype=np.float64)
    return arr / n


def _is_valid_hand_3d(hand_pts: Optional[np.ndarray]) -> bool:
    if hand_pts is None:
        return False
    arr = np.asarray(hand_pts, dtype=np.float64)
    if arr.shape != (21, 3):
        return False
    if not np.isfinite(arr).all():
        return False
    if float(np.max(np.abs(arr))) < 1e-8:
        return False
    palm = float(np.linalg.norm(arr[9] - arr[0]))
    return math.isfinite(palm) and palm > 1e-6


def compute_finger_flexion_angles_15(hand_pts: Optional[np.ndarray]) -> np.ndarray:
    """
    Compute 15 anatomical finger flexion angles in radians `[0, pi]`.
    `0.0` = straight/extended joint; `pi` = maximally folded joint.
    """
    out = np.zeros(15, dtype=np.float32)
    if not _is_valid_hand_3d(hand_pts):
        return out
    pts = np.asarray(hand_pts, dtype=np.float64)
    for idx, (a, b, c) in enumerate(FINGER_FLEXION_TRIPLETS):
        v1 = pts[a] - pts[b]
        v2 = pts[c] - pts[b]
        n1 = float(np.linalg.norm(v1))
        n2 = float(np.linalg.norm(v2))
        if n1 < _EPS or n2 < _EPS:
            out[idx] = 0.0
            continue
        cos_v = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
        interior = math.acos(cos_v)
        flexion = max(0.0, min(math.pi, math.pi - interior))
        out[idx] = float(flexion)
    return out


def compute_finger_spread_angles_4(hand_pts: Optional[np.ndarray]) -> np.ndarray:
    """Compute 4 inter-finger abduction/spread angles in radians `[0, pi]`."""
    out = np.zeros(4, dtype=np.float32)
    if not _is_valid_hand_3d(hand_pts):
        return out
    pts = np.asarray(hand_pts, dtype=np.float64)
    for idx, ((a0, a1), (b0, b1)) in enumerate(FINGER_SPREAD_PAIRS):
        v1 = pts[a1] - pts[a0]
        v2 = pts[b1] - pts[b0]
        n1 = float(np.linalg.norm(v1))
        n2 = float(np.linalg.norm(v2))
        if n1 < _EPS or n2 < _EPS:
            out[idx] = 0.0
            continue
        cos_v = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
        out[idx] = float(math.acos(cos_v))
    return out


def compute_palm_normal(hand_pts: Optional[np.ndarray], handedness: str = "right") -> np.ndarray:
    """
    Compute unit palm normal vector `(3,)` from wrist (0), index MCP (5), pinky MCP (17).
    Sign convention matches MediaPipe image coordinates (x right, y down, z away/toward)
    so left and right hands have symmetric inner-palm orientation.
    """
    if not _is_valid_hand_3d(hand_pts):
        return np.zeros(3, dtype=np.float32)
    pts = np.asarray(hand_pts, dtype=np.float64)
    v_index = pts[5] - pts[0]
    v_pinky = pts[17] - pts[0]
    cross = np.cross(v_index, v_pinky)
    if str(handedness).lower().startswith("l"):
        cross = -cross
    return _safe_unit(cross, fallback=(0.0, 0.0, 1.0)).astype(np.float32)


def rotation_matrix_to_quaternion_xyzw(R: np.ndarray) -> np.ndarray:
    """Convert proper 3x3 rotation matrix R in SO(3) to canonical unit quaternion [qx, qy, qz, qw] (qw >= 0)."""
    m = np.asarray(R, dtype=np.float64)
    tr = float(m[0, 0] + m[1, 1] + m[2, 2])
    if tr > 0.0:
        s = math.sqrt(tr + 1.0) * 2.0
        qw = 0.25 * s
        qx = (m[2, 1] - m[1, 2]) / s
        qy = (m[0, 2] - m[2, 0]) / s
        qz = (m[1, 0] - m[0, 1]) / s
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = math.sqrt(max(1e-12, 1.0 + m[0, 0] - m[1, 1] - m[2, 2])) * 2.0
        qw = (m[2, 1] - m[1, 2]) / s
        qx = 0.25 * s
        qy = (m[0, 1] + m[1, 0]) / s
        qz = (m[0, 2] + m[2, 0]) / s
    elif m[1, 1] > m[2, 2]:
        s = math.sqrt(max(1e-12, 1.0 + m[1, 1] - m[0, 0] - m[2, 2])) * 2.0
        qw = (m[0, 2] - m[2, 0]) / s
        qx = (m[0, 1] + m[1, 0]) / s
        qy = 0.25 * s
        qz = (m[1, 2] + m[2, 1]) / s
    else:
        s = math.sqrt(max(1e-12, 1.0 + m[2, 2] - m[0, 0] - m[1, 1])) * 2.0
        qw = (m[1, 0] - m[0, 1]) / s
        qx = (m[0, 2] + m[2, 0]) / s
        qy = (m[1, 2] + m[2, 1]) / s
        qz = 0.25 * s

    q = np.array([qx, qy, qz, qw], dtype=np.float64)
    n = float(np.linalg.norm(q))
    if not math.isfinite(n) or n < _EPS:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
    q /= n
    if q[3] < 0.0:
        q = -q
    return q.astype(np.float32)


def rotation_matrix_to_rpy(R: np.ndarray) -> np.ndarray:
    """Extract extrinsic XYZ (roll, pitch, yaw) Euler angles in radians from 3x3 rotation matrix."""
    m = np.asarray(R, dtype=np.float64)
    sy = math.sqrt(max(0.0, float(m[0, 0] * m[0, 0] + m[1, 0] * m[1, 0])))
    singular = sy < 1e-6
    if not singular:
        roll = math.atan2(float(m[2, 1]), float(m[2, 2]))
        pitch = math.atan2(float(-m[2, 0]), sy)
        yaw = math.atan2(float(m[1, 0]), float(m[0, 0]))
    else:
        roll = math.atan2(float(-m[1, 2]), float(m[1, 1]))
        pitch = math.atan2(float(-m[2, 0]), sy)
        yaw = 0.0
    return np.array([roll, pitch, yaw], dtype=np.float32)


def compute_hand_orientation(
    hand_pts: Optional[np.ndarray],
    handedness: str = "right",
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Build a right-handed orthonormal palm frame (u_right, u_up, u_normal) and return:
      `(palm_normal (3,), wrist_rpy (3,), wrist_quat_xyzw (4,))`.
    """
    if not _is_valid_hand_3d(hand_pts):
        return (
            np.zeros(3, dtype=np.float32),
            np.zeros(3, dtype=np.float32),
            np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32),
        )
    pts = np.asarray(hand_pts, dtype=np.float64)
    u_up = _safe_unit(pts[9] - pts[0], fallback=(0.0, -1.0, 0.0))
    n_raw = compute_palm_normal(pts, handedness=handedness).astype(np.float64)
    # Gram-Schmidt orthogonalization so R is strictly in SO(3)
    u_right = _safe_unit(np.cross(u_up, n_raw), fallback=(1.0, 0.0, 0.0))
    u_normal = _safe_unit(np.cross(u_right, u_up), fallback=(0.0, 0.0, 1.0))
    R = np.column_stack([u_right, u_up, u_normal])
    if float(np.linalg.det(R)) < 0.0:
        R[:, 0] = -R[:, 0]
    rpy = rotation_matrix_to_rpy(R)
    quat = rotation_matrix_to_quaternion_xyzw(R)
    return u_normal.astype(np.float32), rpy, quat


def mirror_hand_3d_x(
    hand_pts: Optional[np.ndarray],
    mirror_center_x: float = 0.5,
) -> Optional[np.ndarray]:
    """Mirror 21x3 hand landmarks horizontally around `mirror_center_x` for left-hand invariance."""
    if hand_pts is None:
        return None
    pts = np.asarray(hand_pts, dtype=np.float32).copy()
    pts[..., 0] = 2.0 * float(mirror_center_x) - pts[..., 0]
    return pts


def canonicalize_single_left_hand_3d(
    left_hand_3d: Optional[np.ndarray],
    right_hand_3d: Optional[np.ndarray],
    mirror_center_x: float = 0.5,
) -> Tuple[Optional[np.ndarray], Optional[np.ndarray], bool]:
    """
    If only the left hand is present, mirror it into canonical right-hand space so
    left-handed signers yield identical flexion/spread/palm/quaternion features.
    Returns `(eff_left, eff_right, was_mirrored)`.
    """
    l_ok = _is_valid_hand_3d(left_hand_3d)
    r_ok = _is_valid_hand_3d(right_hand_3d)
    if l_ok and not r_ok:
        return None, mirror_hand_3d_x(left_hand_3d, mirror_center_x=mirror_center_x), True
    return (left_hand_3d if l_ok else None), (right_hand_3d if r_ok else None), False


def mirror_observer_162_single_left(seq_162: np.ndarray) -> np.ndarray:
    """Mirror single-left-hand frames in an Observer-162 sequence into canonical right-hand slot."""
    out = np.asarray(seq_162, dtype=np.float32).copy()
    if out.ndim != 2 or out.shape[1] != 162:
        raise ValueError(f"Expected (T, 162) observer sequence, got {out.shape}")
    left_only = (out[:, 88] > 0.5) & (out[:, 157] <= 0.5)
    if np.any(left_only):
        lh = out[left_only, 20:89].copy()
        lh[:, 0:63:3] = -lh[:, 0:63:3]
        out[left_only, 89:158] = lh
        out[left_only, 20:89] = 0.0
        # Mirror arm block if present
        la = out[left_only, 0:10].copy()
        la_present = la[:, 0] > 0.5
        if np.any(la_present):
            la[la_present, 1] = 1.0 - la[la_present, 1]
            la[la_present, 3] = -la[la_present, 3]
            la[la_present, 5] = -la[la_present, 5]
            out[left_only, 10:20] = la
            out[left_only, 0:10] = 0.0
    return out


def _estimate_torso_anchors_from_pose(
    pose_frame: Optional[np.ndarray],
    min_shoulder_span: float = 0.15,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray, float]:
    """
    Return `(chest_mid, chin_anchor, left_shoulder, right_shoulder, shoulder_scale)`
    from either MediaPipe 33-pt Pose (`pose[11], pose[12], pose[0]`) or
    compact 11-pt upper Pose (indices matching [0, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
    or fallback shoulders at default image anchors).
    """
    l_sh = np.array([0.62, 0.36, 0.0], dtype=np.float64)
    r_sh = np.array([0.38, 0.36, 0.0], dtype=np.float64)
    chin: Optional[np.ndarray] = None

    if pose_frame is not None:
        p = np.asarray(pose_frame, dtype=np.float64)
        if p.ndim == 2 and p.shape[1] >= 3 and np.isfinite(p[:, :3]).all():
            if p.shape[0] >= 17:
                p11, p12 = p[11, :3], p[12, :3]
                if float(np.linalg.norm(p11)) > 1e-6 and float(np.linalg.norm(p12)) > 1e-6:
                    l_sh, r_sh = p11, p12
                # Chin approximated between mouth corners [9, 10] and nose [0]
                if p.shape[0] >= 11 and float(np.linalg.norm(p[9, :3])) > 1e-6 and float(np.linalg.norm(p[10, :3])) > 1e-6:
                    chin = 0.5 * (p[9, :3] + p[10, :3])
                elif float(np.linalg.norm(p[0, :3])) > 1e-6:
                    chin = p[0, :3] + np.array([0.0, 0.06, 0.0], dtype=np.float64)
            elif p.shape[0] == 11:
                # Compact upper body layout: try indices [5,6] (shoulders) or [1,2]
                c_l, c_r = p[5, :3], p[6, :3]
                if float(np.linalg.norm(c_l)) > 1e-6 and float(np.linalg.norm(c_r)) > 1e-6:
                    l_sh, r_sh = c_l, c_r
                if float(np.linalg.norm(p[0, :3])) > 1e-6:
                    chin = p[0, :3] + np.array([0.0, 0.06, 0.0], dtype=np.float64)

    chest = 0.5 * (l_sh + r_sh)
    scale = max(float(np.linalg.norm(l_sh - r_sh)), float(min_shoulder_span))
    if chin is None:
        chin = chest + np.array([0.0, -0.55 * scale, 0.0], dtype=np.float64)
    return chest, chin, l_sh, r_sh, scale


def _extract_single_hand_block(
    hand_pts: Optional[np.ndarray],
    handedness: str,
    chest: np.ndarray,
    chin: np.ndarray,
    shoulder: np.ndarray,
    torso_scale: float,
) -> np.ndarray:
    block = np.zeros(HAND_GEOM_DIM, dtype=np.float32)
    if not _is_valid_hand_3d(hand_pts):
        block[34:38] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        return block

    pts = np.asarray(hand_pts, dtype=np.float64)
    wrist = pts[0]
    inv_scale = 1.0 / max(float(torso_scale), 1e-4)

    block[0:3] = ((wrist - chest) * inv_scale).astype(np.float32)
    block[3:6] = ((wrist - chin) * inv_scale).astype(np.float32)
    block[6:9] = ((wrist - shoulder) * inv_scale).astype(np.float32)
    block[9:24] = compute_finger_flexion_angles_15(pts)
    block[24:28] = compute_finger_spread_angles_4(pts)
    palm_n, rpy, quat = compute_hand_orientation(pts, handedness=handedness)
    block[28:31] = palm_n
    block[31:34] = rpy
    block[34:38] = quat
    block[38] = 1.0
    return np.nan_to_num(block, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def _estimate_hand_confidence_from_3d(
    left_hand: Optional[np.ndarray],
    right_hand: Optional[np.ndarray],
) -> float:
    """Anatomical bone-length plausibility confidence score in [0, 1] when detector score is absent."""
    scores: List[float] = []
    for hand in (left_hand, right_hand):
        if not _is_valid_hand_3d(hand):
            continue
        pts = np.asarray(hand, dtype=np.float64)
        palm = float(np.linalg.norm(pts[9] - pts[0]))
        if palm < 1e-5:
            scores.append(0.0)
            continue
        # Check anatomical finger length ratios relative to palm (normal ~ 0.65..2.4x palm)
        tip_ratios = [float(np.linalg.norm(pts[tip] - pts[0])) / palm for tip in (4, 8, 12, 16, 20)]
        in_range = sum(1 for r in tip_ratios if 0.35 <= r <= 3.2) / 5.0
        # Check palm width (index MCP to pinky MCP) / palm_len (normal ~ 0.40..1.45)
        palm_w = float(np.linalg.norm(pts[5] - pts[17])) / palm
        width_ok = 1.0 if 0.25 <= palm_w <= 1.8 else 0.5
        scores.append(float(np.clip(0.75 * in_range + 0.25 * width_ok, 0.0, 1.0)))
    if not scores:
        return 0.0
    return float(max(scores))


def extract_geometry_from_3d(
    left_hand_3d: Optional[np.ndarray],
    right_hand_3d: Optional[np.ndarray],
    pose_3d: Optional[np.ndarray] = None,
    hand_conf: Optional[np.ndarray] = None,
    canonicalize_single_left: bool = False,
    static_vel_threshold: float = 0.06,
) -> Dict[str, Any]:
    """
    Extract full `(T, 92)` geometry tensor + `(84,)` static pose descriptor from 3D landmark sequences.
    Accepts `left_hand_3d (T,21,3)`, `right_hand_3d (T,21,3)`, optional `pose_3d (T,33,3)` or `(T,11,3)`.
    """
    T = 0
    for cand in (left_hand_3d, right_hand_3d, pose_3d):
        if cand is not None:
            T = int(np.asarray(cand).shape[0])
            break
    if T == 0:
        return {
            "geometry": np.zeros((0, GEOMETRY_DIM), dtype=np.float32),
            "static_pose": np.zeros(STATIC_POSE_DIM, dtype=np.float32),
            "is_static_pose": False,
            "mean_motion_energy": 0.0,
            "hand_presence_ratio": 0.0,
        }

    geom = np.zeros((T, GEOMETRY_DIM), dtype=np.float32)
    l_wrists = np.zeros((T, 3), dtype=np.float32)
    r_wrists = np.zeros((T, 3), dtype=np.float32)

    for t in range(T):
        p_t = pose_3d[t] if pose_3d is not None and t < len(pose_3d) else None
        chest, chin, l_sh, r_sh, scale = _estimate_torso_anchors_from_pose(p_t)
        lh_t = left_hand_3d[t] if left_hand_3d is not None and t < len(left_hand_3d) else None
        rh_t = right_hand_3d[t] if right_hand_3d is not None and t < len(right_hand_3d) else None

        if canonicalize_single_left:
            lh_t, rh_t, _ = canonicalize_single_left_hand_3d(
                lh_t, rh_t, mirror_center_x=float(chest[0])
            )

        l_blk = _extract_single_hand_block(lh_t, "left", chest, chin, l_sh, scale)
        r_blk = _extract_single_hand_block(rh_t, "right", chest, chin, r_sh, scale)
        geom[t, 0:39] = l_blk
        geom[t, 39:78] = r_blk

        l_pres = l_blk[38] > 0.5
        r_pres = r_blk[38] > 0.5
        if l_pres:
            l_wrists[t] = l_blk[0:3]
        if r_pres:
            r_wrists[t] = r_blk[0:3]

        if l_pres and r_pres:
            diff = r_wrists[t] - l_wrists[t]
            geom[t, 78:81] = diff
            geom[t, 81] = float(np.linalg.norm(diff))
            geom[t, 82] = float(np.clip(np.dot(l_blk[28:31], r_blk[28:31]), -1.0, 1.0))
            geom[t, 83] = 1.0

        if hand_conf is not None and t < len(hand_conf) and math.isfinite(float(hand_conf[t])):
            geom[t, 91] = float(np.clip(hand_conf[t], 0.0, 1.0))
        else:
            geom[t, 91] = _estimate_hand_confidence_from_3d(lh_t, rh_t)

    # Temporal kinematics & static pose detection
    l_present = geom[:, 38] > 0.5
    r_present = geom[:, 77] > 0.5
    any_present = l_present | r_present

    if T > 1:
        l_both = l_present[1:] & l_present[:-1]
        r_both = r_present[1:] & r_present[:-1]
        geom[1:, 84] = np.where(l_both, np.linalg.norm(l_wrists[1:] - l_wrists[:-1], axis=1), 0.0)
        geom[1:, 85] = np.where(r_both, np.linalg.norm(r_wrists[1:] - r_wrists[:-1], axis=1), 0.0)
        geom[1:, 86] = np.where(
            l_both, np.mean(np.abs(geom[1:, 9:24] - geom[:-1, 9:24]), axis=1), 0.0
        )
        geom[1:, 87] = np.where(
            r_both, np.mean(np.abs(geom[1:, 48:63] - geom[:-1, 48:63]), axis=1), 0.0
        )
        geom[0, 84:88] = geom[1, 84:88]

    energy = np.maximum(
        np.maximum(geom[:, 84], geom[:, 85]),
        0.5 * np.maximum(geom[:, 86], geom[:, 87]),
    )
    geom[:, 88] = energy.astype(np.float32)

    static_frames = any_present & (energy < float(static_vel_threshold))
    geom[:, 89] = static_frames.astype(np.float32)

    # Determine sequence-level static pose-only flag (low motion energy AND low wrist net span)
    active_count = int(np.sum(any_present))
    is_static_pose = False
    mean_energy = 0.0
    if active_count > 0:
        mean_energy = float(np.mean(energy[any_present]))
        static_ratio = float(np.mean(static_frames[any_present]))
        max_span = 0.0
        for mask, wr in ((l_present, l_wrists), (r_present, r_wrists)):
            if int(np.sum(mask)) >= 2:
                pts_w = wr[mask]
                span = float(np.linalg.norm(np.max(pts_w, axis=0) - np.min(pts_w, axis=0)))
                max_span = max(max_span, span)
        is_static_pose = bool(static_ratio >= 0.75 and max_span < 0.25)

    geom[:, 90] = 1.0 if is_static_pose else 0.0
    geom = np.nan_to_num(geom, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    static_pose = extract_static_pose_descriptor(geom)

    return {
        "geometry": geom,
        "static_pose": static_pose,
        "is_static_pose": is_static_pose,
        "mean_motion_energy": round(mean_energy, 5),
        "hand_presence_ratio": round(float(np.mean(any_present)), 4),
    }


def extract_static_pose_descriptor(geometry_seq: np.ndarray) -> np.ndarray:
    """
    Aggregate a `(T, 92)` geometry sequence into a clean `(84,)` static pose-only vector
    by taking the median over the most stable active frames (re-normalizing palm normals
    and unit quaternions so geometric invariants hold strictly).
    """
    arr = np.asarray(geometry_seq, dtype=np.float32)
    if arr.ndim != 2 or arr.shape[0] == 0 or arr.shape[1] < STATIC_POSE_DIM:
        out = np.zeros(STATIC_POSE_DIM, dtype=np.float32)
        out[34:38] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        out[73:77] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        return out

    active = (arr[:, 38] > 0.5) | (arr[:, 77] > 0.5)
    if not np.any(active):
        out = np.zeros(STATIC_POSE_DIM, dtype=np.float32)
        out[34:38] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        out[73:77] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        return out

    active_rows = arr[active]
    # Prefer lower-velocity hold frames (bottom 50% motion energy) when enough frames exist
    if arr.shape[1] >= 89 and len(active_rows) >= 4:
        energies = active_rows[:, 88]
        cutoff = float(np.median(energies))
        hold_rows = active_rows[energies <= cutoff + 1e-6]
        if len(hold_rows) >= 2:
            active_rows = hold_rows

    out = np.median(active_rows[:, :STATIC_POSE_DIM], axis=0).astype(np.float32)

    # Re-normalize unit palm normals & unit quaternions for each hand
    for base in (0, 39):
        if out[base + 38] > 0.5:
            out[base + 38] = 1.0
            out[base + 28 : base + 31] = _safe_unit(out[base + 28 : base + 31]).astype(np.float32)
            q = out[base + 34 : base + 38].astype(np.float64)
            qn = float(np.linalg.norm(q))
            if qn > _EPS:
                q /= qn
                if q[3] < 0.0:
                    q = -q
                out[base + 34 : base + 38] = q.astype(np.float32)
            else:
                out[base + 34 : base + 38] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)
        else:
            out[base : base + 39] = 0.0
            out[base + 34 : base + 38] = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float32)

    out[83] = 1.0 if (out[38] > 0.5 and out[77] > 0.5) else 0.0
    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


def reconstruct_arm_and_hands_from_162(
    seq_162: np.ndarray,
    palm_scale: float = CANONICAL_PALM_SCALE,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Reconstruct `(pose_33 (T,33,3), left_hand_3d (T,21,3), right_hand_3d (T,21,3))`
    from canonical Observer-162 sequence `(T, 162)`.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] != 162:
        raise ValueError(f"Expected (T, 162) observer sequence, got {arr.shape}")
    T = arr.shape[0]
    pose_33 = np.zeros((T, 33, 3), dtype=np.float32)
    lh_3d = np.zeros((T, 21, 3), dtype=np.float32)
    rh_3d = np.zeros((T, 21, 3), dtype=np.float32)

    for t in range(T):
        v = arr[t]
        lh, rh = reconstruct_observer_landmarks_from_162(v, palm_scale=palm_scale)
        if lh is not None:
            lh_3d[t] = lh.astype(np.float32)
        if rh is not None:
            rh_3d[t] = rh.astype(np.float32)

        # Reconstruct shoulder/elbow/wrist anchors in pose_33[11..16]
        if float(v[0]) > 0.5:
            tot = max(0.05, float(v[7]) if float(v[7]) > 0.0 else 0.5)
            l_sh = np.array([float(v[1]), float(v[2]), 0.0], dtype=np.float32)
            l_el = l_sh + np.array([float(v[3]) * tot, float(v[4]) * tot, 0.0], dtype=np.float32)
            l_wr = l_el + np.array([float(v[5]) * tot, float(v[6]) * tot, 0.0], dtype=np.float32)
            pose_33[t, 11] = l_sh
            pose_33[t, 13] = l_el
            pose_33[t, 15] = l_wr
        if float(v[10]) > 0.5:
            tot = max(0.05, float(v[17]) if float(v[17]) > 0.0 else 0.5)
            r_sh = np.array([float(v[11]), float(v[12]), 0.0], dtype=np.float32)
            r_el = r_sh + np.array([float(v[13]) * tot, float(v[14]) * tot, 0.0], dtype=np.float32)
            r_wr = r_el + np.array([float(v[15]) * tot, float(v[16]) * tot, 0.0], dtype=np.float32)
            pose_33[t, 12] = r_sh
            pose_33[t, 14] = r_el
            pose_33[t, 16] = r_wr

    return pose_33, lh_3d, rh_3d


def extract_geometry_from_observer_162(
    seq_162: np.ndarray,
    hand_conf: Optional[np.ndarray] = None,
    canonicalize_single_left: bool = False,
    static_vel_threshold: float = 0.06,
) -> Dict[str, Any]:
    """Extract `(T, 92)` geometry + `(84,)` static pose descriptor directly from `(T, 162)` Observer sequence."""
    pose_33, lh_3d, rh_3d = reconstruct_arm_and_hands_from_162(seq_162)
    return extract_geometry_from_3d(
        left_hand_3d=lh_3d,
        right_hand_3d=rh_3d,
        pose_3d=pose_33,
        hand_conf=hand_conf,
        canonicalize_single_left=canonicalize_single_left,
        static_vel_threshold=static_vel_threshold,
    )


def extract_ov5647_multiview_pov(
    seq_162: np.ndarray,
    pitches_deg: Sequence[float] = OV5647_POV_PITCHES_DEG,
    cam: Tuple[float, float, float] = (0.5, 0.18, -0.12),
    focal: float = 1.15,
    ego_mirror: bool = True,
    auto_mirror_single_left: bool = True,
) -> Dict[str, np.ndarray]:
    """
    Project an Observer-162 sequence `(T, 162)` into simulated OV5647 hat-camera
    downward-pitch POV-162 views at 35 / 45 / 55 deg.
    """
    views: Dict[str, np.ndarray] = {}
    for pitch in pitches_deg:
        key = f"pov{int(round(float(pitch)))}"
        views[key] = convert_observer_seq_to_pov(
            seq_162,
            pitch_deg=float(pitch),
            yaw_deg=0.0,
            roll_deg=0.0,
            cam=cam,
            focal=focal,
            ego_mirror=ego_mirror,
            auto_mirror_single_left=auto_mirror_single_left,
        )
    return views


__all__ = [
    "FINGER_FLEXION_TRIPLETS",
    "FINGER_SPREAD_PAIRS",
    "GEOMETRY_FEATURE_SCHEMA",
    "canonicalize_single_left_hand_3d",
    "compute_finger_flexion_angles_15",
    "compute_finger_spread_angles_4",
    "compute_hand_orientation",
    "compute_palm_normal",
    "extract_geometry_from_3d",
    "extract_geometry_from_observer_162",
    "extract_ov5647_multiview_pov",
    "extract_static_pose_descriptor",
    "mirror_hand_3d_x",
    "mirror_observer_162_single_left",
    "reconstruct_arm_and_hands_from_162",
    "rotation_matrix_to_quaternion_xyzw",
    "rotation_matrix_to_rpy",
]
