"""
Pure-NumPy Forward Kinematics & SLERP engine mirroring the Three.js Organic Humanoid Rig.

Matches exact bone hierarchy and biomechanical constraints from:
  - src/avatar/rig/organicHumanoidBuilder.js
  - src/avatar/motion/biomechanicalConstraints.js
  - src/avatar/motion/vslMotionLibrary.js
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.motion_builder.quaternion_math import (
    quat_from_axis_angle,
    quat_mul,
    quat_normalize,
    quat_rotate_vec,
)

# Exact Three.js Organic Humanoid Rig hierarchy constants
ROOT_POS = np.array([0.0, -0.46, 0.0], dtype=np.float64)
ROOT_SCALE = 1.16
TORSO_POS = np.array([0.0, 0.44, 0.0], dtype=np.float64)
SHOULDER_Y = 0.184
SHOULDER_X = 0.242
SHOULDER_Z = 0.028
ELBOW_OFFSET = np.array([0.0, -0.26, 0.0], dtype=np.float64)
WRIST_OFFSET = np.array([0.0, -0.24, 0.0], dtype=np.float64)
REST_BONE_AXIS = np.array([0.0, -1.0, 0.0], dtype=np.float64)
REST_PALM_NORMAL = np.array([0.0, 0.0, 1.0], dtype=np.float64)

# Exact BIOMECHANICAL_LIMITS from src/avatar/motion/biomechanicalConstraints.js
BIOMECH_LIMITS: Dict[str, Tuple[float, float]] = {
    "shoulderX": (-2.05, -0.12),
    "shoulderYRight": (-1.25, 1.05),
    "shoulderYLeft": (-1.05, 1.25),
    "shoulderZRight": (-0.85, 1.05),
    "shoulderZLeft": (-1.05, 0.85),
    "elbowX": (-2.35, -0.15),
    "elbowZ": (0.0, 0.0),
    "forearmTwistY": (-0.35, math.pi),
    "wristX": (-1.20, 1.20),
    "wristY": (-0.75, 0.75),
    "wristZ": (-0.55, 0.55),
}


def soft_clamp(value: float, lo: float, hi: float, margin: float = 0.12) -> float:
    """C1-smooth tanh boundary clamp matching biomechanicalConstraints.js softClamp."""
    if not math.isfinite(value):
        return 0.5 * (lo + hi)
    span = hi - lo
    if span <= 0.0:
        return lo
    m = min(max(0.0, margin), span * 0.25)
    if m <= 1e-6:
        return max(lo, min(hi, value))
    inner_min = lo + m
    inner_max = hi - m
    if value > inner_max:
        return inner_max + m * math.tanh((value - inner_max) / m)
    if value < inner_min:
        return inner_min - m * math.tanh((inner_min - value) / m)
    return value


def quat_slerp(q0: Sequence[float], q1: Sequence[float], alpha: float) -> np.ndarray:
    """Shortest-arc unit-quaternion SLERP [x, y, z, w] with zero-NaN guarantee."""
    a = quat_normalize(q0)
    b = quat_normalize(q1)
    t = max(0.0, min(1.0, float(alpha) if math.isfinite(alpha) else 0.0))

    dot = float(np.dot(a, b))
    if dot < 0.0:
        b = -b
        dot = -dot

    if dot > 0.9995:
        return quat_normalize((1.0 - t) * a + t * b)

    dot = max(-1.0, min(1.0, dot))
    theta_0 = math.acos(dot)
    sin_theta_0 = math.sin(theta_0)
    if abs(sin_theta_0) < 1e-7:
        return quat_normalize((1.0 - t) * a + t * b)

    theta = theta_0 * t
    s0 = math.sin(theta_0 - theta) / sin_theta_0
    s1 = math.sin(theta) / sin_theta_0
    return quat_normalize(s0 * a + s1 * b)


def quat_to_rotmat(q: Sequence[float]) -> np.ndarray:
    """Convert unit quaternion [x, y, z, w] to 3x3 rotation matrix."""
    qn = quat_normalize(q)
    x, y, z, w = float(qn[0]), float(qn[1]), float(qn[2]), float(qn[3])
    xx, yy, zz = x * x, y * y, z * z
    xy, xz, yz = x * y, x * z, y * z
    wx, wy, wz = w * x, w * y, w * z
    return np.array(
        [
            [1.0 - 2.0 * (yy + zz), 2.0 * (xy - wz), 2.0 * (xz + wy)],
            [2.0 * (xy + wz), 1.0 - 2.0 * (xx + zz), 2.0 * (yz - wx)],
            [2.0 * (xz - wy), 2.0 * (yz + wx), 1.0 - 2.0 * (xx + yy)],
        ],
        dtype=np.float64,
    )


def quat_to_euler_xyz(q: Sequence[float]) -> Tuple[float, float, float]:
    """
    Extract intrinsic XYZ Euler angles (rx, ry, rz) matching Three.js
    `THREE.Euler.setFromQuaternion(q, 'XYZ')`.
    """
    m = quat_to_rotmat(q)
    m11, m12, m13 = float(m[0, 0]), float(m[0, 1]), float(m[0, 2])
    m22, m23 = float(m[1, 1]), float(m[1, 2])
    m32, m33 = float(m[2, 1]), float(m[2, 2])

    ry = math.asin(max(-1.0, min(1.0, m13)))
    if abs(m13) < 0.9999999:
        rx = math.atan2(-m23, m33)
        rz = math.atan2(-m12, m11)
    else:
        rx = math.atan2(m32, m22)
        rz = 0.0
    return rx, ry, rz


def euler_xyz_to_quat(rx: float, ry: float, rz: float) -> np.ndarray:
    """Convert intrinsic XYZ Euler angles to unit quaternion [x, y, z, w]."""
    qx = quat_from_axis_angle([1.0, 0.0, 0.0], rx)
    qy = quat_from_axis_angle([0.0, 1.0, 0.0], ry)
    qz = quat_from_axis_angle([0.0, 0.0, 1.0], rz)
    return quat_mul(quat_mul(qx, qy), qz)


def _lerp_num(a: float, b: float, alpha: float) -> float:
    va = float(a) if math.isfinite(a) else 0.0
    vb = float(b) if math.isfinite(b) else va
    return va + (vb - va) * alpha


def _interpolate_arm(arm_a: Optional[Dict[str, Any]], arm_b: Optional[Dict[str, Any]], alpha: float) -> Optional[Dict[str, Any]]:
    if arm_a is None and arm_b is None:
        return None
    if arm_a is None:
        return arm_b
    if arm_b is None:
        return arm_a
    f_a = arm_a.get("fingers", [0.25] * 5)
    f_b = arm_b.get("fingers", [0.25] * 5)
    fingers = [max(0.0, min(1.2, _lerp_num(f_a[i], f_b[i], alpha))) for i in range(5)]
    return {
        "shoulderQ": quat_slerp(arm_a["shoulderQ"], arm_b["shoulderQ"], alpha).tolist(),
        "elbowQ": quat_slerp(arm_a["elbowQ"], arm_b["elbowQ"], alpha).tolist(),
        "forearmTwistY": _lerp_num(arm_a.get("forearmTwistY", 0.0), arm_b.get("forearmTwistY", 0.0), alpha),
        "wristQ": quat_slerp(arm_a["wristQ"], arm_b["wristQ"], alpha).tolist(),
        "fingers": fingers,
        "thumbOpposition": _lerp_num(arm_a.get("thumbOpposition", 0.2), arm_b.get("thumbOpposition", 0.2), alpha),
        "spread": _lerp_num(arm_a.get("spread", 0.15), arm_b.get("spread", 0.15), alpha),
    }


def sample_clip_slerp(clip: Dict[str, Any], t_normalized: float, smoothstep: bool = True) -> Optional[Dict[str, Any]]:
    """
    Sample a compiled motion clip at normalized phase u in [0, 1] using unit-quaternion SLERP.
    Mirrors `vslMotionLibrary.js:sampleMotionClip`.
    """
    kfs = clip.get("keyframes")
    if not isinstance(kfs, list) or len(kfs) < 2:
        return None
    u = max(0.0, min(1.0, float(t_normalized) if math.isfinite(t_normalized) else 0.0))

    k0 = kfs[0]
    k1 = kfs[-1]
    for i in range(len(kfs) - 1):
        t0 = float(kfs[i]["t"])
        t1 = float(kfs[i + 1]["t"])
        if t0 <= u <= t1:
            k0 = kfs[i]
            k1 = kfs[i + 1]
            break

    span = max(1e-5, float(k1["t"]) - float(k0["t"]))
    raw_a = max(0.0, min(1.0, (u - float(k0["t"])) / span))
    alpha = raw_a * raw_a * (3.0 - 2.0 * raw_a) if smoothstep else raw_a

    left_a = k0.get("leftArm")
    left_b = k1.get("leftArm")
    return {
        "t": u,
        "twoHanded": bool(clip.get("twoHanded", False)),
        "rightArm": _interpolate_arm(k0.get("rightArm"), k1.get("rightArm"), alpha),
        "leftArm": _interpolate_arm(left_a, left_b, alpha) if (left_a is not None or left_b is not None) else None,
    }


def arm_fk_unclamped(arm_frame: Dict[str, Any]) -> Dict[str, np.ndarray]:
    """
    Pure quaternion-chain Forward Kinematics directly from compiled arm quaternions
    (viewer-mirrored chest-normalized frame with rest bone -Y and rest palm +Z).
    """
    q_sh = quat_normalize(arm_frame["shoulderQ"])
    q_el = quat_normalize(arm_frame["elbowQ"])
    twist_y = float(arm_frame.get("forearmTwistY", 0.0))
    q_tw = quat_from_axis_angle([0.0, 1.0, 0.0], twist_y)
    q_wr = quat_normalize(arm_frame["wristQ"])

    q_arm = quat_mul(q_sh, q_el)
    q_forearm = quat_mul(q_arm, q_tw)
    q_hand = quat_mul(q_forearm, q_wr)

    upper_dir = quat_rotate_vec(q_sh, REST_BONE_AXIS)
    forearm_dir = quat_rotate_vec(q_arm, REST_BONE_AXIS)
    palm_normal = quat_rotate_vec(q_hand, REST_PALM_NORMAL)
    finger_dir = quat_rotate_vec(q_hand, REST_BONE_AXIS)

    return {
        "upper_dir": upper_dir,
        "forearm_dir": forearm_dir,
        "palm_normal": palm_normal,
        "finger_dir": finger_dir,
        "q_arm": q_arm,
        "q_hand": q_hand,
    }


def _compute_world_positions(
    sh_rx: float,
    sh_ry: float,
    sh_rz: float,
    el_rx: float,
    twist_y: float,
    wr_rx: float,
    wr_ry: float,
    wr_rz: float,
    side: int,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Compute Three.js world positions of shoulder, elbow, wrist and world palm normal."""
    dir_sign = -1 if side < 0 else 1
    q_sh = euler_xyz_to_quat(sh_rx, sh_ry, sh_rz)
    q_el = quat_from_axis_angle([1.0, 0.0, 0.0], el_rx)
    q_tw = quat_from_axis_angle([0.0, 1.0, 0.0], twist_y)
    q_wr = euler_xyz_to_quat(wr_rx, wr_ry, wr_rz)

    sh_local = np.array([dir_sign * SHOULDER_X, SHOULDER_Y, SHOULDER_Z], dtype=np.float64)
    el_local = sh_local + quat_rotate_vec(q_sh, ELBOW_OFFSET)
    q_arm = quat_mul(q_sh, q_el)
    q_forearm = quat_mul(q_arm, q_tw)
    wr_local = el_local + quat_rotate_vec(q_forearm, WRIST_OFFSET)

    sh_world = ROOT_POS + ROOT_SCALE * (TORSO_POS + sh_local)
    el_world = ROOT_POS + ROOT_SCALE * (TORSO_POS + el_local)
    wr_world = ROOT_POS + ROOT_SCALE * (TORSO_POS + wr_local)
    palm_world = quat_rotate_vec(quat_mul(q_forearm, q_wr), REST_PALM_NORMAL)
    return sh_world, el_world, wr_world, palm_world


def enforce_arm_constraints_fk(arm_frame: Dict[str, Any], side: int = 1) -> Dict[str, Any]:
    """
    Mirror of `vslMotionLibrary._applyArmPoseFrame` + `biomechanicalConstraints.enforceArmConstraints`.
    Returns constrained joint angles, Three.js world positions, palm normal, and clip status.
    """
    dir_sign = -1 if side < 0 else 1
    sh_rx, sh_ry, sh_rz = quat_to_euler_xyz(arm_frame["shoulderQ"])
    el_rx, _el_ry, _el_rz = quat_to_euler_xyz(arm_frame["elbowQ"])
    wr_rx, wr_ry, wr_rz = quat_to_euler_xyz(arm_frame["wristQ"])
    twist_y = float(arm_frame.get("forearmTwistY", 0.0))

    # Apply biomechanicalLimits softClamp matching enforceArmConstraints
    sh_rx = soft_clamp(sh_rx, BIOMECH_LIMITS["shoulderX"][0], BIOMECH_LIMITS["shoulderX"][1], 0.10)
    sy_lo, sy_hi = BIOMECH_LIMITS["shoulderYRight"] if dir_sign > 0 else BIOMECH_LIMITS["shoulderYLeft"]
    sz_lo, sz_hi = BIOMECH_LIMITS["shoulderZRight"] if dir_sign > 0 else BIOMECH_LIMITS["shoulderZLeft"]
    sh_ry = soft_clamp(sh_ry, sy_lo, sy_hi, 0.10)
    sh_rz = soft_clamp(sh_rz, sz_lo, sz_hi, 0.10)

    el_rx = soft_clamp(el_rx, BIOMECH_LIMITS["elbowX"][0], BIOMECH_LIMITS["elbowX"][1], 0.10)
    el_rz = 0.0
    twist_y = soft_clamp(twist_y, BIOMECH_LIMITS["forearmTwistY"][0], BIOMECH_LIMITS["forearmTwistY"][1], 0.10)

    wr_rx = soft_clamp(wr_rx, BIOMECH_LIMITS["wristX"][0], BIOMECH_LIMITS["wristX"][1], 0.10)
    wr_ry = soft_clamp(wr_ry, BIOMECH_LIMITS["wristY"][0], BIOMECH_LIMITS["wristY"][1], 0.08)
    wr_rz = soft_clamp(wr_rz, BIOMECH_LIMITS["wristZ"][0], BIOMECH_LIMITS["wristZ"][1], 0.07)

    # Iterative wrist z > 0.145 guard (exact mirror of biomechanicalConstraints.js lines 248-273)
    sh_w, el_w, wr_w, palm_w = _compute_world_positions(sh_rx, sh_ry, sh_rz, el_rx, twist_y, wr_rx, wr_ry, wr_rz, dir_sign)
    min_z = 0.145
    for _ in range(8):
        if wr_w[2] >= min_z:
            break
        if sh_rx + el_rx < -math.pi + 0.15:
            el_rx = min(BIOMECH_LIMITS["elbowX"][1], el_rx + 0.18)
        else:
            sh_rx = max(BIOMECH_LIMITS["shoulderX"][0], sh_rx - 0.12)
            el_rx = max(BIOMECH_LIMITS["elbowX"][0], el_rx - 0.10)
        if abs(sh_ry) > 0.45:
            sh_ry *= 0.85
        sh_w, el_w, wr_w, palm_w = _compute_world_positions(sh_rx, sh_ry, sh_rz, el_rx, twist_y, wr_rx, wr_ry, wr_rz, dir_sign)

    if abs(float(wr_w[0])) < 0.12 and float(wr_w[1]) < 0.42 and float(wr_w[2]) < 0.21:
        sh_rx = min(sh_rx, -0.62)
        if sh_rx + el_rx < -2.35:
            el_rx = min(BIOMECH_LIMITS["elbowX"][1], el_rx + 0.15)
        sh_w, el_w, wr_w, palm_w = _compute_world_positions(sh_rx, sh_ry, sh_rz, el_rx, twist_y, wr_rx, wr_ry, wr_rz, dir_sign)

    torso_clipped = bool(float(wr_w[2]) < 0.12 or (abs(float(wr_w[0])) < 0.10 and float(wr_w[1]) < 0.38 and float(wr_w[2]) < 0.14))
    return {
        "shoulder_world": sh_w,
        "elbow_world": el_w,
        "wrist_world": wr_w,
        "palm_normal_world": palm_w,
        "shoulder_euler": (sh_rx, sh_ry, sh_rz),
        "elbow_x": el_rx,
        "elbow_z": el_rz,
        "forearm_twist_y": twist_y,
        "wrist_euler": (wr_rx, wr_ry, wr_rz),
        "torso_clipped": torso_clipped,
    }
