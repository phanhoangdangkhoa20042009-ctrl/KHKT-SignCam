"""
Observer <-> Hat-Mounted POV (30-70 deg Downward Pitch) 3D Projection & Feature Extraction.

Matches JS runtime formulas in:
- `src/recognition/features/povFeatures.js` (`writePovArm`, `extractPovFrameVector`)
- `src/recognition/features/handFeatures.js` (`writeHandFeatures`)
- `scripts/bench/vsl_dir_a_eval.mjs` (`reconstructObserverLandmarksFrom162`, `projectHandToSimulated45DegPov`)

Also provides physically grounded training augmentations for SignNet v4:
- Observer anthropometric jitter, small 3D rotation, shoulder framing shift, temporal speed warp
- Simulated 10-20 FPS camera frame drop & repeat (ESP32 / mobile real-time jitter)
- 30-70 deg downward-pitch POV camera projection into `pov_162` feature layout
"""

from __future__ import annotations

import math
from typing import Dict, Optional, Tuple

import numpy as np

FEATURE_DIM = 162
POV_ARM_DIM = 10
HAND_FEATURE_DIM = 69
CANONICAL_PALM_SCALE = 0.09
_TIP_INDICES = (4, 8, 12, 16, 20)
_INV_PI = 1.0 / math.pi


def _dist3d(a: np.ndarray, b: np.ndarray) -> float:
    d = a - b
    return float(math.sqrt(float(d[0] * d[0] + d[1] * d[1] + d[2] * d[2])))


def _angle3d_scalar(
    ax: float, ay: float, az: float,
    bx: float, by: float, bz: float,
    cx: float, cy: float, cz: float,
) -> float:
    v1x, v1y, v1z = ax - bx, ay - by, az - bz
    v2x, v2y, v2z = cx - bx, cy - by, cz - bz
    n1 = math.sqrt(v1x * v1x + v1y * v1y + v1z * v1z)
    n2 = math.sqrt(v2x * v2x + v2y * v2y + v2z * v2z)
    if n1 < 1e-6 or n2 < 1e-6:
        return 0.0
    cos_v = (v1x * v2x + v1y * v2y + v1z * v2z) / (n1 * n2)
    cos_v = max(-1.0, min(1.0, cos_v))
    return math.acos(cos_v)


def _reconstruct_hand_block(
    vec: np.ndarray,
    offset: int,
    wrist_anchor: np.ndarray,
    palm_scale: float = CANONICAL_PALM_SCALE,
) -> Optional[np.ndarray]:
    if float(vec[offset + 68]) <= 0.5:
        return None
    rel = vec[offset : offset + 63].reshape(21, 3).astype(np.float64)
    return wrist_anchor[None, :] + rel * float(palm_scale)


def reconstruct_observer_landmarks_from_162(
    vec: np.ndarray,
    palm_scale: float = CANONICAL_PALM_SCALE,
) -> Tuple[Optional[np.ndarray], Optional[np.ndarray]]:
    """Reconstruct (left_hand_21x3, right_hand_21x3) in Observer normalized space from a 162-dim frame vector."""
    has_left_arm = float(vec[0]) > 0.5
    has_right_arm = float(vec[10]) > 0.5
    has_left_hand = float(vec[88]) > 0.5
    has_right_hand = float(vec[157]) > 0.5

    l_wrist = np.array([0.58, 0.62, 0.0], dtype=np.float64)
    if has_left_arm:
        total = max(0.05, float(vec[7]) if float(vec[7]) != 0.0 else 0.5)
        lx = float(vec[1]) + float(vec[3]) * total + float(vec[5]) * total
        ly = float(vec[2]) + float(vec[4]) * total + float(vec[6]) * total
        l_wrist = np.array([lx, ly, 0.0], dtype=np.float64)

    r_wrist = np.array([0.42, 0.62, 0.0], dtype=np.float64)
    if has_right_arm:
        total = max(0.05, float(vec[17]) if float(vec[17]) != 0.0 else 0.5)
        rx = float(vec[11]) + float(vec[13]) * total + float(vec[15]) * total
        ry = float(vec[12]) + float(vec[14]) * total + float(vec[16]) * total
        r_wrist = np.array([rx, ry, 0.0], dtype=np.float64)

    if has_left_hand and has_right_hand:
        inter = np.array([float(vec[158]), float(vec[159]), float(vec[160])], dtype=np.float64)
        if has_right_arm and not has_left_arm:
            l_wrist = r_wrist - inter
        elif has_left_arm and not has_right_arm:
            r_wrist = l_wrist + inter
        elif has_left_arm and has_right_arm:
            mid = 0.5 * (l_wrist + r_wrist)
            l_wrist = mid - 0.5 * inter
            r_wrist = mid + 0.5 * inter

    left_hand = _reconstruct_hand_block(vec, 20, l_wrist, palm_scale)
    right_hand = _reconstruct_hand_block(vec, 89, r_wrist, palm_scale)
    return left_hand, right_hand


def project_hand_to_pov(
    hand_pts: Optional[np.ndarray],
    pitch_deg: float = 45.0,
    yaw_deg: float = 0.0,
    roll_deg: float = 0.0,
    cam: Tuple[float, float, float] = (0.5, 0.18, -0.12),
    focal: float = 1.15,
    ego_mirror: bool = True,
) -> Optional[np.ndarray]:
    """
    Project 21x3 Observer-view hand landmarks into a simulated head-mounted hat camera
    pitched downward by `pitch_deg` (30-70 deg).
    At default parameters (45 deg, yaw=0, roll=0, cam=(0.5,0.18,-0.12), focal=1.15),
    this matches `projectHandToSimulated45DegPov()` in `scripts/bench/vsl_dir_a_eval.mjs`.
    """
    if hand_pts is None or len(hand_pts) < 21:
        return None

    pts = np.asarray(hand_pts, dtype=np.float64)
    if ego_mirror:
        ego_x = 1.0 - pts[:, 0]
        ego_y = pts[:, 1]
        ego_z = -pts[:, 2]
    else:
        ego_x = pts[:, 0]
        ego_y = pts[:, 1]
        ego_z = pts[:, 2]

    dx = ego_x - cam[0]
    dy = ego_y - cam[1]
    dz = ego_z - cam[2]

    # Optional yaw (Y-axis) and roll (Z-axis) jitter for training diversity
    if yaw_deg != 0.0:
        yr = math.radians(yaw_deg)
        cy, sy = math.cos(yr), math.sin(yr)
        dx, dz = dx * cy + dz * sy, -dx * sy + dz * cy
    if roll_deg != 0.0:
        rr = math.radians(roll_deg)
        cr, sr = math.cos(rr), math.sin(rr)
        dx, dy = dx * cr - dy * sr, dx * sr + dy * cr

    pr = math.radians(pitch_deg)
    cp, sp = math.cos(pr), math.sin(pr)
    y_rot = dy * cp - dz * sp
    z_rot = dy * sp + dz * cp

    depth = np.maximum(0.35, 0.65 + z_rot)
    scale = focal / depth
    px = np.clip(0.5 + dx * scale * 0.72, 0.02, 0.98)
    py = np.clip(0.42 + y_rot * scale * 0.72, 0.02, 0.98)
    pz = z_rot * 0.5

    return np.stack([px, py, pz], axis=-1)


def _write_pov_arm(hand_pts: Optional[np.ndarray], mirror_x: bool, out: np.ndarray, offset: int) -> None:
    if hand_pts is None or len(hand_pts) < 21:
        out[offset : offset + POV_ARM_DIM] = 0.0
        return

    wrist = hand_pts[0]
    mcp = hand_pts[9]
    palm_scale = _dist3d(wrist, mcp)
    if palm_scale <= 0.0:
        palm_scale = 0.1
    inv_scale = 1.0 / palm_scale

    dx = float(wrist[0] - mcp[0]) * inv_scale
    if mirror_x:
        dx = -dx
    dy = float(wrist[1] - mcp[1]) * inv_scale
    dz = float(wrist[2] - mcp[2]) * inv_scale

    wx = (1.0 - float(wrist[0])) if mirror_x else float(wrist[0])
    wy = float(wrist[1])
    wz = float(wrist[2])
    outward_sign = 1.0 if wx >= 0.5 else -1.0

    ex_off = (dx * 2.2 + outward_sign * 0.25) * palm_scale
    ey_off = (dy * 2.2 + 0.30) * palm_scale
    ez_off = (dz * 2.2 + 0.15) * palm_scale
    ex, ey, ez = wx + ex_off, wy + ey_off, wz + ez_off

    sx_off = (dx * 1.4 - outward_sign * 0.35) * palm_scale
    sy_off = (dy * 1.4 - 0.50) * palm_scale
    sz_off = (dz * 1.4 + 0.35) * palm_scale
    sx, sy, sz = ex + sx_off, ey + sy_off, ez + sz_off

    arm_angle = _angle3d_scalar(sx, sy, sz, ex, ey, ez, wx, wy, wz)
    elevation = _angle3d_scalar(sx, sy + 1.0, sz, sx, sy, sz, ex, ey, ez)

    out[offset + 0] = 1.0
    out[offset + 1] = wx
    out[offset + 2] = wy
    out[offset + 3] = ex_off
    out[offset + 4] = ey_off
    out[offset + 5] = sx_off
    out[offset + 6] = sy_off
    out[offset + 7] = palm_scale * 4.0
    out[offset + 8] = arm_angle * _INV_PI
    out[offset + 9] = elevation * _INV_PI


def _write_hand_features(hand_pts: Optional[np.ndarray], out: np.ndarray, offset: int, mirror_x: bool = False) -> None:
    if hand_pts is None or len(hand_pts) < 21:
        out[offset : offset + HAND_FEATURE_DIM] = 0.0
        return

    wrist = hand_pts[0]
    mcp = hand_pts[9]
    palm_scale = _dist3d(wrist, mcp)
    if palm_scale < 1e-4:
        palm_scale = 0.1
    inv_scale = 1.0 / palm_scale

    rel = (hand_pts - wrist[None, :]) * inv_scale
    if mirror_x:
        rel = rel.copy()
        rel[:, 0] = -rel[:, 0]
    out[offset : offset + 63] = rel.reshape(-1)

    for k, tip_idx in enumerate(_TIP_INDICES):
        out[offset + 63 + k] = _dist3d(hand_pts[tip_idx], wrist) * inv_scale
    out[offset + 68] = 1.0


def extract_pov_frame_vector(
    left_hand: Optional[np.ndarray],
    right_hand: Optional[np.ndarray],
    auto_mirror_single_left: bool = True,
) -> np.ndarray:
    """Exact Python port of JS `extractPovFrameVector(leftHand, rightHand)`."""
    eff_left = left_hand
    eff_right = right_hand
    mirror_left = False
    mirror_right = False

    if auto_mirror_single_left and eff_left is not None and eff_right is None:
        eff_right = eff_left
        eff_left = None
        mirror_right = True

    out = np.zeros(FEATURE_DIM, dtype=np.float32)
    _write_pov_arm(eff_left, mirror_left, out, 0)
    _write_pov_arm(eff_right, mirror_right, out, 10)
    _write_hand_features(eff_left, out, 20, mirror_left)
    _write_hand_features(eff_right, out, 89, mirror_right)

    if eff_left is not None and eff_right is not None:
        lw = eff_left[0]
        rw = eff_right[0]
        out[158] = float(rw[0] - lw[0])
        out[159] = float(rw[1] - lw[1])
        out[160] = float(rw[2] - lw[2])
        out[161] = _dist3d(lw, rw)
    return out


def convert_observer_seq_to_pov(
    seq: np.ndarray,
    pitch_deg: float = 45.0,
    yaw_deg: float = 0.0,
    roll_deg: float = 0.0,
    cam: Tuple[float, float, float] = (0.5, 0.18, -0.12),
    focal: float = 1.15,
    palm_scale: float = CANONICAL_PALM_SCALE,
    ego_mirror: bool = True,
    auto_mirror_single_left: bool = True,
) -> np.ndarray:
    """Convert an Observer-162 sequence (T, 162) into a simulated POV-162 sequence (T, 162)."""
    t_len = seq.shape[0]
    out = np.zeros((t_len, FEATURE_DIM), dtype=np.float32)
    for t in range(t_len):
        lh, rh = reconstruct_observer_landmarks_from_162(seq[t], palm_scale=palm_scale)
        pov_lh = project_hand_to_pov(
            lh, pitch_deg=pitch_deg, yaw_deg=yaw_deg, roll_deg=roll_deg,
            cam=cam, focal=focal, ego_mirror=ego_mirror,
        )
        pov_rh = project_hand_to_pov(
            rh, pitch_deg=pitch_deg, yaw_deg=yaw_deg, roll_deg=roll_deg,
            cam=cam, focal=focal, ego_mirror=ego_mirror,
        )
        out[t] = extract_pov_frame_vector(
            pov_lh, pov_rh, auto_mirror_single_left=auto_mirror_single_left,
        )
    return out


def simulate_fps_drop_and_repeat(
    seq: np.ndarray,
    rng: np.random.Generator,
    min_keep_ratio: float = 0.35,
    max_keep_ratio: float = 0.70,
) -> np.ndarray:
    """
    Simulate 10-20 FPS camera frame drops (relative to 30 FPS) by subsampling frames
    and holding/repeating the last seen frame or linearly interpolating.
    """
    t_len = seq.shape[0]
    keep_ratio = float(rng.uniform(min_keep_ratio, max_keep_ratio))
    n_keep = max(6, min(t_len, int(round(t_len * keep_ratio))))
    keep_idx = np.sort(rng.choice(t_len, size=n_keep, replace=False))
    keep_idx[0] = 0

    out = np.empty_like(seq)
    if rng.random() < 0.7:
        # Zero-order hold (stale frame repeat — exact behavior of ESP32/MediaPipe frame drops)
        last_k = 0
        k_ptr = 0
        for t in range(t_len):
            while k_ptr + 1 < len(keep_idx) and keep_idx[k_ptr + 1] <= t:
                k_ptr += 1
            last_k = keep_idx[k_ptr]
            out[t] = seq[last_k]
    else:
        # Linear interpolation across dropped frames
        xs = keep_idx.astype(np.float32)
        target_x = np.arange(t_len, dtype=np.float32)
        for d in range(seq.shape[1]):
            out[:, d] = np.interp(target_x, xs, seq[keep_idx, d])
    return out


def apply_temporal_warp_and_shift(
    seq: np.ndarray,
    rng: np.random.Generator,
    speed_range: Tuple[float, float] = (0.78, 1.25),
    max_shift: int = 3,
) -> np.ndarray:
    """Apply smooth temporal speed scaling and start/end phase shift."""
    t_len = seq.shape[0]
    speed = float(rng.uniform(speed_range[0], speed_range[1]))
    shift = float(rng.uniform(-max_shift, max_shift))
    center = (t_len - 1) * 0.5
    src_t = np.clip((np.arange(t_len, dtype=np.float32) - center) * speed + center + shift, 0.0, t_len - 1.0)
    idx_lo = np.floor(src_t).astype(np.int64)
    idx_hi = np.minimum(idx_lo + 1, t_len - 1)
    alpha = (src_t - idx_lo)[:, None]
    out = (1.0 - alpha) * seq[idx_lo] + alpha * seq[idx_hi]
    # Keep presence flags strictly binary
    for flag_idx in (0, 10, 88, 157):
        out[:, flag_idx] = (out[:, flag_idx] >= 0.5).astype(np.float32)
    return out.astype(np.float32)


def apply_feature_aware_jitter(
    seq: np.ndarray,
    rng: np.random.Generator,
    coord_jitter_std: float = 0.035,
    arm_shift_std: float = 0.03,
    scale_range: Tuple[float, float] = (0.90, 1.12),
) -> np.ndarray:
    """
    Apply realistic anthropometric noise WITHOUT corrupting binary presence flags [0, 10, 88, 157]
    or zeroed-out absent limbs.
    """
    out = seq.copy().astype(np.float32)
    scale = float(rng.uniform(scale_range[0], scale_range[1]))
    dx_shift = float(rng.normal(0.0, arm_shift_std))
    dy_shift = float(rng.normal(0.0, arm_shift_std))

    for arm_off in (0, 10):
        present = out[:, arm_off] > 0.5
        if np.any(present):
            out[present, arm_off + 1] = np.clip(out[present, arm_off + 1] + dx_shift, 0.0, 1.0)
            out[present, arm_off + 2] = np.clip(out[present, arm_off + 2] + dy_shift, 0.0, 1.0)
            noise = rng.normal(0.0, coord_jitter_std * 0.6, size=(int(np.sum(present)), 7)).astype(np.float32)
            out[present, arm_off + 3 : arm_off + 10] += noise
            out[present, arm_off + 7] = np.maximum(0.02, out[present, arm_off + 7] * scale)

    for hand_off in (20, 89):
        present = out[:, hand_off + 68] > 0.5
        if np.any(present):
            n_p = int(np.sum(present))
            # Wrist [0..2] stays at origin (0, 0, 0); perturb landmarks 1..20 + tip dists
            h_noise = rng.normal(0.0, coord_jitter_std, size=(n_p, 60)).astype(np.float32)
            out[present, hand_off + 3 : hand_off + 63] = (
                out[present, hand_off + 3 : hand_off + 63] * scale + h_noise
            )
            t_noise = rng.normal(0.0, coord_jitter_std * 0.5, size=(n_p, 5)).astype(np.float32)
            out[present, hand_off + 63 : hand_off + 68] = np.maximum(
                0.0, out[present, hand_off + 63 : hand_off + 68] * scale + t_noise
            )

    both = (out[:, 88] > 0.5) & (out[:, 157] > 0.5)
    if np.any(both):
        n_b = int(np.sum(both))
        out[both, 158:161] += rng.normal(0.0, coord_jitter_std * 0.5, size=(n_b, 3)).astype(np.float32)
        out[both, 161] = np.linalg.norm(out[both, 158:161], axis=1)

    return out


def augment_observer_and_pov(
    seq: np.ndarray,
    rng: np.random.Generator,
    pov_prob: float = 0.45,
    pitch_range: Tuple[float, float] = (30.0, 70.0),
    fps_drop_prob: float = 0.50,
    mirror_left_only_prob: float = 0.25,
) -> np.ndarray:
    """
    Unified SignNet v4 training augmentation:
    - With prob `pov_prob`: projects into 30-70 deg downward POV camera (`pov_162` layout)
      with random pitch/yaw/roll/camera-anchor/focal jitter.
    - Otherwise: Observer-162 anthropometric jitter + scale + temporal warp.
    - With prob `fps_drop_prob`: simulates 10-20 FPS camera frame drops & repeat.
    """
    x = seq.copy().astype(np.float32)

    if rng.random() < 0.75:
        x = apply_temporal_warp_and_shift(x, rng)

    if rng.random() < pov_prob:
        pitch = float(rng.uniform(pitch_range[0], pitch_range[1]))
        yaw = float(rng.uniform(-12.0, 12.0))
        roll = float(rng.uniform(-8.0, 8.0))
        cam = (
            float(rng.uniform(0.45, 0.55)),
            float(rng.uniform(0.14, 0.22)),
            float(rng.uniform(-0.16, -0.08)),
        )
        focal = float(rng.uniform(1.02, 1.28))
        palm_scale = float(rng.uniform(0.075, 0.11))
        auto_mirror = bool(rng.random() < 0.85)
        x = convert_observer_seq_to_pov(
            x,
            pitch_deg=pitch,
            yaw_deg=yaw,
            roll_deg=roll,
            cam=cam,
            focal=focal,
            palm_scale=palm_scale,
            ego_mirror=True,
            auto_mirror_single_left=auto_mirror,
        )
        if rng.random() < 0.7:
            x = apply_feature_aware_jitter(x, rng, coord_jitter_std=0.025, arm_shift_std=0.02, scale_range=(0.93, 1.07))
    else:
        if rng.random() < 0.85:
            x = apply_feature_aware_jitter(x, rng, coord_jitter_std=0.04, arm_shift_std=0.035, scale_range=(0.90, 1.12))
        # Optionally simulate JS M1 left-only auto-mirror for robustness
        if rng.random() < mirror_left_only_prob:
            left_only = (x[:, 88] > 0.5) & (x[:, 157] <= 0.5)
            if np.any(left_only):
                # Move left hand to right hand with X negated
                lh_block = x[left_only, 20:89].copy()
                lh_block[:, 0:63:3] = -lh_block[:, 0:63:3]
                x[left_only, 89:158] = lh_block
                x[left_only, 20:89] = 0.0

    if rng.random() < fps_drop_prob:
        x = simulate_fps_drop_and_repeat(x, rng)

    return x.astype(np.float32)
