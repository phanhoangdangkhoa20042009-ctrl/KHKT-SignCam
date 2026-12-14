"""Pure-NumPy zero-NaN unit-norm quaternion & vector math helpers."""

from __future__ import annotations

import math
from typing import List, Sequence

import numpy as np

from src.khkt_signcam.data.motion_builder.constants import REST_BONE_AXIS


def _safe_unit(v: np.ndarray, fallback: np.ndarray) -> np.ndarray:
    arr = np.nan_to_num(np.asarray(v, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    n = float(np.linalg.norm(arr))
    if not math.isfinite(n) or n < 1e-7:
        return np.asarray(fallback, dtype=np.float64).copy()
    return arr / n


def quat_normalize(q: Sequence[float]) -> np.ndarray:
    """Chuẩn hóa quaternion [x, y, z, w] về chuẩn đơn vị và bán cầu w >= 0."""
    arr = np.nan_to_num(np.asarray(q, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.shape != (4,):
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    n = float(np.linalg.norm(arr))
    if not math.isfinite(n) or n < 1e-8:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    arr = arr / n
    if arr[3] < 0.0:
        arr = -arr
    return arr


def quat_mul(q1: np.ndarray, q2: np.ndarray) -> np.ndarray:
    x1, y1, z1, w1 = float(q1[0]), float(q1[1]), float(q1[2]), float(q1[3])
    x2, y2, z2, w2 = float(q2[0]), float(q2[1]), float(q2[2]), float(q2[3])
    return quat_normalize([
        w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2,
        w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2,
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2,
    ])


def quat_conj(q: np.ndarray) -> np.ndarray:
    return np.array([-q[0], -q[1], -q[2], q[3]], dtype=np.float64)


def quat_rotate_vec(q: np.ndarray, v: np.ndarray) -> np.ndarray:
    # Standard vector rotation: v' = v + 2 * cross(q_xyz, cross(q_xyz, v) + w * v)
    x1, y1, z1, w1 = q[0], q[1], q[2], q[3]
    q_xyz = np.array([x1, y1, z1], dtype=np.float64)
    v_arr = np.asarray(v, dtype=np.float64)
    t = 2.0 * np.cross(q_xyz, v_arr)
    return v_arr + w1 * t + np.cross(q_xyz, t)


def quat_from_axis_angle(axis: Sequence[float], angle_rad: float) -> np.ndarray:
    ax = _safe_unit(np.asarray(axis, dtype=np.float64), np.array([1.0, 0.0, 0.0]))
    if not math.isfinite(angle_rad):
        angle_rad = 0.0
    half = 0.5 * float(angle_rad)
    s = math.sin(half)
    c = math.cos(half)
    return quat_normalize([ax[0] * s, ax[1] * s, ax[2] * s, c])


def quat_from_two_vectors(v_from: np.ndarray, v_to: np.ndarray) -> np.ndarray:
    """Shortest-arc quaternion xoay v_from -> v_to, an toàn cả khi đối song song."""
    a = _safe_unit(v_from, REST_BONE_AXIS)
    b = _safe_unit(v_to, REST_BONE_AXIS)
    dot = float(np.clip(np.dot(a, b), -1.0, 1.0))
    if dot > 0.999999:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    if dot < -0.999999:
        # Tìm trục vuông góc bất kỳ (ưu tiên trục X để gập về trước tự nhiên)
        ortho = np.cross(np.array([1.0, 0.0, 0.0]), a)
        if np.linalg.norm(ortho) < 1e-4:
            ortho = np.cross(np.array([0.0, 0.0, 1.0]), a)
        return quat_from_axis_angle(ortho, math.pi)
    c = np.cross(a, b)
    w = math.sqrt((1.0 + dot) * 2.0) * 0.5
    if w < 1e-7:
        return np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
    return quat_normalize([c[0] / (2.0 * w), c[1] / (2.0 * w), c[2] / (2.0 * w), w])


def _round_quat_unit(q: np.ndarray, decimals: int = 3) -> List[float]:
    """Làm tròn quaternion tới `decimals` chữ số mà vẫn bảo toàn độ dài đơn vị chính xác cao."""
    qn = quat_normalize(q)
    x = round(float(qn[0]), decimals)
    y = round(float(qn[1]), decimals)
    z = round(float(qn[2]), decimals)
    rem = 1.0 - (x * x + y * y + z * z)
    if rem >= 0.0:
        w = round(math.sqrt(rem), decimals)
    else:
        # Hiếm khi xảy ra do làm tròn lên ở biên đơn vị -> re-normalize trực tiếp
        rn = quat_normalize([x, y, z, 0.0])
        x = round(float(rn[0]), decimals)
        y = round(float(rn[1]), decimals)
        z = round(float(rn[2]), decimals)
        w = 0.0
    # Đảm bảo norm trong [0.995, 1.005]
    out = [x, y, z, w]
    norm_sq = sum(v * v for v in out)
    if abs(norm_sq - 1.0) > 0.004:
        rn = quat_normalize(qn)
        out = [round(float(v), 4) for v in rn]
    return [0.0 if v == -0.0 else v for v in out]


def _r3(val: float) -> float:
    if not math.isfinite(val):
        return 0.0
    r = round(float(val), 3)
    return 0.0 if r == -0.0 else r


def _joint_bend_rad(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> float:
    """Góc gập tại khớp b (0 rad = thẳng hàng, pi = gập đôi hoàn toàn)."""
    v1 = a - b
    v2 = c - b
    n1 = float(np.linalg.norm(v1))
    n2 = float(np.linalg.norm(v2))
    if n1 < 1e-6 or n2 < 1e-6:
        return 0.0
    cos_ang = float(np.clip(np.dot(v1, v2) / (n1 * n2), -1.0, 1.0))
    interior = math.acos(cos_ang)  # thẳng hàng => pi
    return max(0.0, math.pi - interior)
