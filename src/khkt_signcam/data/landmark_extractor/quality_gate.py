"""
Offline Quality Gate 3 validation for extracted VSL sign video windows.
"""

from __future__ import annotations

from typing import Any, Dict, List

import numpy as np

from src.khkt_signcam.data.landmark_extractor.record_splits import FEATURE_DIM


def check_gate3_window_quality(
    window: Dict[str, Any],
    min_hand_ratio: float = 0.35,
    min_pose_vis: float = 0.45,
    min_frames: int = 4,
    max_jump_threshold: float = 1.8,
    max_outlier_ratio: float = 0.25,
    max_abs_coord: float = 15.0,
) -> Dict[str, Any]:
    """
    Offline Quality Gate 3 cho cửa sổ video ký hiệu VSL:
    - Kiểm tra số frame tối thiểu, không NaN/Inf.
    - Tỷ lệ xuất hiện bàn tay >= min_hand_ratio (mặc định 0.35).
    - Độ tin cậy thân trên Pose[11..16] >= min_pose_vis (mặc định 0.45).
    - Phát hiện và từ chối ngoại lai nhảy cóc (outlier jumps > max_jump_threshold).
    """
    reasons: List[str] = []
    pose_3d = window.get("pose_3d")
    pose_vis = window.get("pose_vis")
    hand_present = window.get("hand_present")
    frames = window.get("frames")

    if pose_3d is not None:
        p3 = np.asarray(pose_3d, dtype=np.float32)
        T = int(p3.shape[0]) if p3.ndim >= 1 else 0
    elif frames is not None:
        f_arr = np.asarray(frames, dtype=np.float32)
        T = int(f_arr.shape[0]) if f_arr.ndim >= 1 else 0
        p3 = None
    else:
        return {
            "passed": False,
            "reasons": ["missing_sequence"],
            "quality_score": 0.0,
            "metrics": {
                "num_frames": 0,
                "hand_ratio": 0.0,
                "upper_pose_vis": 0.0,
                "outlier_ratio": 1.0,
                "max_jump": 0.0,
            },
        }

    if T < min_frames:
        reasons.append(f"too_few_frames:{T}<{min_frames}")

    # Kiểm tra hữu hạn & phạm vi tọa độ
    finite_ok = True
    coord_ok = True
    for key in ("pose_3d", "left_hand_3d", "right_hand_3d", "frames", "nmm_frames"):
        arr = window.get(key)
        if arr is not None:
            a = np.asarray(arr)
            if a.size > 0 and not np.isfinite(a).all():
                finite_ok = False
            if key in ("pose_3d", "left_hand_3d", "right_hand_3d") and a.size > 0 and np.isfinite(a).all():
                if float(np.max(np.abs(a))) > max_abs_coord:
                    coord_ok = False
    if not finite_ok:
        reasons.append("non_finite_values")
    if not coord_ok:
        reasons.append(f"coord_outlier_gt_{max_abs_coord}")

    # Tỷ lệ bàn tay hiện diện
    hand_ratio = 0.0
    if T > 0:
        if hand_present is not None:
            hp = np.asarray(hand_present, dtype=bool)
            any_hand = np.any(hp, axis=1) if hp.ndim == 2 else hp
            hand_ratio = float(np.mean(any_hand))
        elif frames is not None:
            f_arr = np.asarray(frames, dtype=np.float32)
            if f_arr.ndim == 2 and f_arr.shape[1] == FEATURE_DIM:
                any_hand = (f_arr[:, 88] > 0.5) | (f_arr[:, 157] > 0.5)
                hand_ratio = float(np.mean(any_hand))
        elif window.get("left_hand_3d") is not None or window.get("right_hand_3d") is not None:
            lh = window.get("left_hand_3d")
            rh = window.get("right_hand_3d")
            any_h = np.zeros(T, dtype=bool)
            if lh is not None:
                any_h |= np.any(np.abs(np.asarray(lh)) > 1e-9, axis=(1, 2))
            if rh is not None:
                any_h |= np.any(np.abs(np.asarray(rh)) > 1e-9, axis=(1, 2))
            hand_ratio = float(np.mean(any_h))

    if hand_ratio < min_hand_ratio:
        reasons.append(f"low_hand_ratio:{hand_ratio:.3f}<{min_hand_ratio}")

    # Độ tin cậy Pose thân trên [11..16] (vai, khuỷu, cổ tay)
    upper_pose_vis = 0.0
    if pose_vis is not None and T > 0:
        pv = np.nan_to_num(np.asarray(pose_vis, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
        if pv.ndim == 2 and pv.shape[1] >= 17:
            upper_pose_vis = float(np.mean(pv[:, 11:17]))
        elif pv.size > 0:
            upper_pose_vis = float(np.mean(pv))
    elif p3 is not None and T > 0 and p3.ndim == 3 and p3.shape[1] >= 17:
        upper_non_zero = np.linalg.norm(np.nan_to_num(p3[:, 11:17, :], nan=0.0), axis=2) > 1e-6
        upper_pose_vis = float(np.mean(upper_non_zero))
    elif frames is not None and T > 0:
        f_arr = np.asarray(frames, dtype=np.float32)
        if f_arr.ndim == 2 and f_arr.shape[1] == FEATURE_DIM:
            upper_pose_vis = float(np.mean((f_arr[:, 0] > 0.5) | (f_arr[:, 10] > 0.5)))

    if upper_pose_vis < min_pose_vis:
        reasons.append(f"low_pose_vis:{upper_pose_vis:.3f}<{min_pose_vis}")

    # Kiểm tra bước nhảy ngoại lai của cổ tay 3D
    outlier_ratio = 0.0
    max_jump = 0.0
    if p3 is not None and T >= 2 and p3.ndim == 3 and p3.shape[1] >= 17 and np.isfinite(p3).all():
        jumps: List[float] = []
        for wrist_idx in (15, 16):
            w = p3[:, wrist_idx, :]
            valid_w = np.linalg.norm(w, axis=1) > 1e-6
            both = valid_w[1:] & valid_w[:-1]
            if np.any(both):
                d = np.linalg.norm(w[1:] - w[:-1], axis=1)[both]
                jumps.extend(d.tolist())
        if jumps:
            j_arr = np.asarray(jumps, dtype=np.float32)
            max_jump = float(np.max(j_arr))
            outlier_ratio = float(np.mean(j_arr > max_jump_threshold))
            if outlier_ratio > max_outlier_ratio:
                reasons.append(f"high_outlier_ratio:{outlier_ratio:.3f}>{max_outlier_ratio}")

    passed = len(reasons) == 0
    stability_score = max(0.0, 1.0 - min(1.0, outlier_ratio * 2.0))
    quality_score = round(
        float(0.45 * min(1.0, hand_ratio) + 0.35 * min(1.0, upper_pose_vis) + 0.20 * stability_score),
        4,
    ) if passed else 0.0

    return {
        "passed": passed,
        "reasons": reasons,
        "quality_score": quality_score,
        "metrics": {
            "num_frames": T,
            "hand_ratio": round(hand_ratio, 4),
            "upper_pose_vis": round(upper_pose_vis, 4),
            "outlier_ratio": round(outlier_ratio, 4),
            "max_jump": round(max_jump, 4),
        },
    }
