"""
Geometry primitives, Observer 162-D & NMM 16-D frame encoders, and temporal resampling.
"""

from __future__ import annotations

import math
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.record_splits import NMM_DIM, TIME_STEPS

_TIP_INDICES = (4, 8, 12, 16, 20)


def _is_finite_point(pt: Optional[Sequence[float]]) -> bool:
    if pt is None or len(pt) < 3:
        return False
    try:
        return (
            math.isfinite(float(pt[0]))
            and math.isfinite(float(pt[1]))
            and math.isfinite(float(pt[2]))
        )
    except (TypeError, ValueError):
        return False


def _is_all_zero_points(points: Sequence[Sequence[float]], tol: float = 1e-12) -> bool:
    for pt in points:
        if abs(float(pt[0])) > tol or abs(float(pt[1])) > tol or abs(float(pt[2])) > tol:
            return False
    return True


def _dist3d(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt(
        (float(a[0]) - float(b[0])) ** 2
        + (float(a[1]) - float(b[1])) ** 2
        + (float(a[2]) - float(b[2])) ** 2
    )


def _dist2d(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt(
        (float(a[0]) - float(b[0])) ** 2
        + (float(a[1]) - float(b[1])) ** 2
    )


def _angle3d(a: Sequence[float], b: Sequence[float], c: Sequence[float]) -> float:
    ba = (float(a[0]) - float(b[0]), float(a[1]) - float(b[1]), float(a[2]) - float(b[2]))
    bc = (float(c[0]) - float(b[0]), float(c[1]) - float(b[1]), float(c[2]) - float(b[2]))
    norm_ba = math.sqrt(sum(v * v for v in ba))
    norm_bc = math.sqrt(sum(v * v for v in bc))
    if norm_ba < 1e-6 or norm_bc < 1e-6:
        return 0.0
    cos_val = max(-1.0, min(1.0, sum(u * v for u, v in zip(ba, bc)) / (norm_ba * norm_bc)))
    return math.acos(cos_val)


def extract_observer_arm_features(
    shoulder: Optional[Sequence[float]],
    elbow: Optional[Sequence[float]],
    wrist: Optional[Sequence[float]],
) -> List[float]:
    if not _is_finite_point(shoulder) or not _is_finite_point(elbow) or not _is_finite_point(wrist):
        return [0.0] * 10
    assert shoulder is not None and elbow is not None and wrist is not None
    if len(wrist) >= 4:
        try:
            vis = float(wrist[3])
        except (TypeError, ValueError):
            return [0.0] * 10
        if not math.isfinite(vis) or vis < 0.25:
            return [0.0] * 10

    upper_len = _dist3d(shoulder, elbow) or 1e-4
    fore_len = _dist3d(elbow, wrist) or 1e-4
    total = upper_len + fore_len
    elbow_rel_x = (float(elbow[0]) - float(shoulder[0])) / total
    elbow_rel_y = (float(elbow[1]) - float(shoulder[1])) / total
    wrist_rel_x = (float(wrist[0]) - float(elbow[0])) / total
    wrist_rel_y = (float(wrist[1]) - float(elbow[1])) / total
    elbow_angle = _angle3d(shoulder, elbow, wrist) / math.pi
    vertical = (float(shoulder[0]), float(shoulder[1]) + 1.0, float(shoulder[2]))
    shoulder_angle = _angle3d(vertical, shoulder, elbow) / math.pi
    return [
        1.0,
        float(shoulder[0]),
        float(shoulder[1]),
        float(elbow_rel_x),
        float(elbow_rel_y),
        float(wrist_rel_x),
        float(wrist_rel_y),
        float(total),
        float(elbow_angle),
        float(shoulder_angle),
    ]


def extract_hand_69(hand_landmarks: Optional[Sequence[Sequence[float]]]) -> List[float]:
    """
    Trích xuất vector 69 chiều chuẩn khớp download_real_vsl.py & JS handFeatures.js:
    - [0:63]: 21 điểm (lm - wrist) / palm_scale
    - [63:68]: 5 khoảng cách đầu ngón [4, 8, 12, 16, 20] tới wrist / palm_scale
    - [68]: cờ hiện diện 1.0
    """
    if hand_landmarks is None or len(hand_landmarks) < 21:
        return [0.0] * 69
    pts = hand_landmarks[:21]
    if not all(_is_finite_point(pt) for pt in pts) or _is_all_zero_points(pts):
        return [0.0] * 69

    wrist = pts[0]
    middle_mcp = pts[9]
    palm_scale = _dist3d(wrist, middle_mcp)
    if not math.isfinite(palm_scale) or palm_scale < 1e-4:
        palm_scale = 0.1

    wx, wy, wz = float(wrist[0]), float(wrist[1]), float(wrist[2])
    feats: List[float] = []
    for lm in pts:
        feats.extend([
            (float(lm[0]) - wx) / palm_scale,
            (float(lm[1]) - wy) / palm_scale,
            (float(lm[2]) - wz) / palm_scale,
        ])
    for tip in _TIP_INDICES:
        feats.append(_dist3d(pts[tip], wrist) / palm_scale)
    feats.append(1.0)
    return feats


def extract_nmm_16(blendshapes: Optional[Dict[str, float]] = None) -> List[float]:
    """Trích 16 đặc trưng biểu cảm mặt/đầu NMM từ FaceLandmarker blendshapes."""
    if not blendshapes:
        return [0.0] * NMM_DIM
    keys = [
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
    ]
    out: List[float] = []
    for k in keys:
        val = float(blendshapes.get(k, 0.0))
        out.append(val if math.isfinite(val) else 0.0)
    return out


def build_frame_vectors(
    pose_landmarks: Optional[Sequence[Sequence[float]]],
    left_hand: Optional[Sequence[Sequence[float]]],
    right_hand: Optional[Sequence[Sequence[float]]],
    face_blendshapes: Optional[Dict[str, float]] = None,
) -> Tuple[np.ndarray, np.ndarray]:
    """Tạo 1 frame (162,) cho SignNet/Observer và (16,) cho NMM, đảm bảo không có NaN/Inf."""
    l_arm = (
        extract_observer_arm_features(pose_landmarks[11], pose_landmarks[13], pose_landmarks[15])
        if pose_landmarks is not None and len(pose_landmarks) > 15
        else [0.0] * 10
    )
    r_arm = (
        extract_observer_arm_features(pose_landmarks[12], pose_landmarks[14], pose_landmarks[16])
        if pose_landmarks is not None and len(pose_landmarks) > 16
        else [0.0] * 10
    )
    l_hand_vec = extract_hand_69(left_hand)
    r_hand_vec = extract_hand_69(right_hand)

    if l_hand_vec[68] > 0.5 and r_hand_vec[68] > 0.5:
        assert left_hand is not None and right_hand is not None
        lw = left_hand[0]
        rw = right_hand[0]
        inter_hand = [
            float(rw[0]) - float(lw[0]),
            float(rw[1]) - float(lw[1]),
            float(rw[2]) - float(lw[2]),
            float(_dist3d(lw, rw)),
        ]
    else:
        inter_hand = [0.0, 0.0, 0.0, 0.0]

    vec_162 = np.nan_to_num(
        np.asarray(l_arm + r_arm + l_hand_vec + r_hand_vec + inter_hand, dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    vec_16 = np.nan_to_num(
        np.asarray(extract_nmm_16(face_blendshapes), dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    return vec_162, vec_16


def resample_sequence(seq: np.ndarray, target_len: int = TIME_STEPS) -> np.ndarray:
    arr = np.asarray(seq, dtype=np.float32)
    if arr.ndim != 2 or arr.shape[0] == 0:
        raise ValueError("Chuỗi frame rỗng hoặc không phải mảng 2D, không thể resample")
    if target_len <= 0:
        raise ValueError("target_len phải > 0")
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    if arr.shape[0] == target_len:
        return arr.astype(np.float32, copy=False)
    if arr.shape[0] == 1:
        return np.repeat(arr, target_len, axis=0).astype(np.float32)
    idx = np.linspace(0, arr.shape[0] - 1, target_len)
    out = np.zeros((target_len, arr.shape[1]), dtype=np.float32)
    x_old = np.arange(arr.shape[0])
    for d in range(arr.shape[1]):
        out[:, d] = np.interp(idx, x_old, arr[:, d])
    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
