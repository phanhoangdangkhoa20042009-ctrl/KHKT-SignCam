"""Hand geometry, ROM-clamped arm Swing-Twist IK solver, and head/NMM extraction."""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.motion_builder.constants import (
    ELBOW_X_MAX,
    ELBOW_X_MIN,
    FOREARM_TWIST_MAX,
    FOREARM_TWIST_MIN,
    REST_BONE_AXIS,
    WRIST_X_MAX,
    WRIST_X_MIN,
    WRIST_Z_MAX,
    WRIST_Z_MIN,
)
from src.khkt_signcam.data.motion_builder.quaternion_math import (
    _joint_bend_rad,
    _r3,
    _round_quat_unit,
    _safe_unit,
    quat_conj,
    quat_from_axis_angle,
    quat_from_two_vectors,
    quat_mul,
    quat_rotate_vec,
)


def compute_finger_curls_and_spread(hand_3d: np.ndarray) -> Tuple[List[float], float, float]:
    """
    Tính độ cong 5 ngón tay [thumb, index, middle, ring, pinky] trong [0, 1],
    độ đối chiếu ngón cái `thumbOpposition` trong [0, 1] và độ xòe `spread` trong [0, 1].
    """
    pts = np.nan_to_num(np.asarray(hand_3d, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    if pts.shape != (21, 3) or float(np.max(np.abs(pts))) < 1e-7:
        return [0.25, 0.25, 0.25, 0.25, 0.25], 0.2, 0.15

    palm_scale = max(float(np.linalg.norm(pts[9] - pts[0])), 1e-4)

    # Ngón cái: kết hợp góc gập MCP(2), IP(3) và khoảng cách đầu ngón cái tới gốc ngón út
    thumb_bend = _joint_bend_rad(pts[1], pts[2], pts[3]) + _joint_bend_rad(pts[2], pts[3], pts[4])
    thumb_tip_to_pinky = float(np.linalg.norm(pts[4] - pts[17])) / palm_scale
    thumb_curl = float(np.clip(0.55 * (thumb_bend / 1.9) + 0.45 * np.clip(1.35 - thumb_tip_to_pinky, 0.0, 1.0), 0.0, 1.0))

    # 4 ngón còn lại: tổng góc gập tại MCP + PIP + DIP
    chains = [
        (0, 5, 6, 7, 8),
        (0, 9, 10, 11, 12),
        (0, 13, 14, 15, 16),
        (0, 17, 18, 19, 20),
    ]
    curls: List[float] = [thumb_curl]
    for w_i, mcp, pip, dip, tip in chains:
        b_mcp = _joint_bend_rad(pts[w_i], pts[mcp], pts[pip])
        b_pip = _joint_bend_rad(pts[mcp], pts[pip], pts[dip])
        b_dip = _joint_bend_rad(pts[pip], pts[dip], pts[tip])
        # Ngón duỗi ~ 0.15 rad tổng; nắm chặt ~ 3.2-3.8 rad tổng
        angle_curl = (b_mcp * 0.7 + b_pip * 1.15 + b_dip * 0.85) / 2.85
        # Tỷ số khoảng cách đầu ngón tới cổ tay hỗ trợ chống nhiễu Z
        tip_ratio = float(np.linalg.norm(pts[tip] - pts[0])) / palm_scale
        dist_curl = float(np.clip((1.85 - tip_ratio) / 1.05, 0.0, 1.0))
        c_val = float(np.clip(0.65 * angle_curl + 0.35 * dist_curl, 0.0, 1.0))
        curls.append(c_val)

    # Đối chiếu ngón cái (thumbOpposition): đầu ngón cái (4) tiến gần tâm lòng bàn tay / gốc ngón giữa-áp út
    palm_center = (pts[0] + pts[5] + pts[9] + pts[13] + pts[17]) / 5.0
    d_opp = float(np.linalg.norm(pts[4] - palm_center)) / palm_scale
    thumb_opp = float(np.clip((1.25 - d_opp) / 0.85, 0.0, 1.0))

    # Độ xòe (spread): góc trung bình giữa 3 cặp đốt gần kề (index-middle, middle-ring, ring-pinky)
    prox_vecs = [
        _safe_unit(pts[6] - pts[5], REST_BONE_AXIS),
        _safe_unit(pts[10] - pts[9], REST_BONE_AXIS),
        _safe_unit(pts[14] - pts[13], REST_BONE_AXIS),
        _safe_unit(pts[18] - pts[17], REST_BONE_AXIS),
    ]
    pair_angles: List[float] = []
    for a_v, b_v in zip(prox_vecs[:-1], prox_vecs[1:]):
        cos_ab = float(np.clip(np.dot(a_v, b_v), -1.0, 1.0))
        pair_angles.append(math.acos(cos_ab))
    spread = float(np.clip((float(np.mean(pair_angles)) - 0.06) / 0.32, 0.0, 1.0))

    return [_r3(c) for c in curls], _r3(thumb_opp), _r3(spread)


def compute_palm_normal(hand_3d: np.ndarray, side: int = 1) -> np.ndarray:
    """
    Tính pháp tuyến mặt lòng bàn tay (unit-norm) trong hệ Three.js viewer-mirrored:
    - `side = +1` (rightArm tại +X): `normalize(v_finger x v_pinky_to_index)`
    - `side = -1` (leftArm tại -X): `normalize(v_pinky_to_index x v_finger)`
    Khớp chính xác cấu trúc `organicHumanoidBuilder.js` (rest palm faces +Z).
    """
    pts = np.nan_to_num(np.asarray(hand_3d, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    if pts.shape != (21, 3) or float(np.max(np.abs(pts))) < 1e-7:
        return np.array([0.0, 0.0, 1.0], dtype=np.float64)

    v_finger = _safe_unit(pts[9] - pts[0], REST_BONE_AXIS)
    v_p2i = _safe_unit(pts[5] - pts[17], np.array([float(side), 0.0, 0.0]))
    raw = np.cross(v_finger, v_p2i) if side >= 0 else np.cross(v_p2i, v_finger)
    return _safe_unit(raw, np.array([0.0, 0.0, 1.0]))


def solve_arm_pose_3d(
    shoulder: np.ndarray,
    elbow: np.ndarray,
    wrist: np.ndarray,
    hand_3d: Optional[np.ndarray] = None,
    side: int = 1,
) -> Dict[str, Any]:
    """
    Giải bộ Quaternion cánh tay (shoulderQ, elbowQ, forearmTwistY, wristQ) theo trục nghỉ `-Y`
    bằng phân tích Swing-Twist, kẹp chặt trong phạm vi giải phẫu (Biomechanical ROM):
      - elbow.z = 0, elbow.x in [-2.30, -0.15]
      - forearmTwistY in [-0.40, 3.14]
      - wrist.x in [-1.15, 1.15], wrist.z in [-0.55, 0.55]
      - fingers in [0, 1]
    """
    sh = np.nan_to_num(np.asarray(shoulder, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    el = np.nan_to_num(np.asarray(elbow, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    wr = np.nan_to_num(np.asarray(wrist, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)

    # Nếu cánh tay không có tọa độ hợp lệ -> tư thế nghỉ tự nhiên
    has_upper = float(np.linalg.norm(el - sh)) > 1e-4
    has_lower = float(np.linalg.norm(wr - el)) > 1e-4
    u_world = _safe_unit(el - sh, REST_BONE_AXIS) if has_upper else REST_BONE_AXIS.copy()
    f_world = _safe_unit(wr - el, np.array([0.0, -0.8, 0.6])) if has_lower else np.array([0.0, -0.8, 0.6])

    # 1. Shoulder Swing + Anatomical Elbow-Plane Twist
    q_swing = quat_from_two_vectors(REST_BONE_AXIS, u_world)
    f_in_swing = quat_rotate_vec(quat_conj(q_swing), f_world)
    proj_xz = math.hypot(float(f_in_swing[0]), float(f_in_swing[2]))
    if proj_xz > 0.12:
        raw_psi = math.atan2(float(f_in_swing[0]), float(f_in_swing[2]))
        blend = min(1.0, (proj_xz - 0.12) / 0.25)
        psi = float(np.clip(raw_psi * blend, -1.45, 1.45))
    else:
        psi = 0.0
    q_sh_twist = quat_from_axis_angle([0.0, 1.0, 0.0], psi)
    shoulder_q = quat_mul(q_swing, q_sh_twist)

    # 2. Elbow Pure Flexion (elbow.z = 0, elbow.y = 0, elbow.x in [-2.30, -0.15])
    f_local = quat_rotate_vec(quat_conj(shoulder_q), f_world)
    raw_elbow_x = -math.atan2(float(f_local[2]), float(-f_local[1]))
    elbow_x = float(np.clip(raw_elbow_x, ELBOW_X_MIN, ELBOW_X_MAX))
    elbow_q = quat_from_axis_angle([1.0, 0.0, 0.0], elbow_x)

    # 3. Forearm Pronation/Supination Twist + Wrist Flexion/Deviation + 5 Fingers
    q_arm = quat_mul(shoulder_q, elbow_q)
    hand_valid = (
        hand_3d is not None
        and np.asarray(hand_3d).shape == (21, 3)
        and np.isfinite(hand_3d).all()
        and float(np.max(np.abs(hand_3d))) > 1e-6
    )

    if hand_valid:
        h_pts = np.asarray(hand_3d, dtype=np.float64)
        v_palm = compute_palm_normal(h_pts, side=side)
        palm_local = quat_rotate_vec(quat_conj(q_arm), v_palm)
        # Tại rest (twist=0), palm_local = (0, 0, +1); Ry(twist) -> (sin, 0, cos)
        if math.hypot(float(palm_local[0]), float(palm_local[2])) > 0.15:
            raw_twist = math.atan2(float(palm_local[0]), float(palm_local[2]))
            if FOREARM_TWIST_MIN <= raw_twist <= FOREARM_TWIST_MAX:
                forearm_twist_y = raw_twist
            else:
                # Chọn đầu mút gần hơn trên đường tròn S^1 (tránh kẹp ngược 180 độ khi raw_twist gần -pi)
                wrapped = raw_twist + 2.0 * math.pi if raw_twist < 0.0 else raw_twist
                d_to_min = abs(((raw_twist - FOREARM_TWIST_MIN + math.pi) % (2.0 * math.pi)) - math.pi)
                d_to_max = abs(((raw_twist - FOREARM_TWIST_MAX + math.pi) % (2.0 * math.pi)) - math.pi)
                if d_to_max <= d_to_min:
                    forearm_twist_y = float(np.clip(wrapped, FOREARM_TWIST_MIN, FOREARM_TWIST_MAX))
                else:
                    forearm_twist_y = float(np.clip(raw_twist, FOREARM_TWIST_MIN, FOREARM_TWIST_MAX))
        else:
            forearm_twist_y = 0.0

        q_forearm_twisted = quat_mul(q_arm, quat_from_axis_angle([0.0, 1.0, 0.0], forearm_twist_y))
        v_finger = _safe_unit(h_pts[9] - h_pts[0], REST_BONE_AXIS)
        h_local = quat_rotate_vec(quat_conj(q_forearm_twisted), v_finger)
        wrist_x = float(np.clip(-math.atan2(float(h_local[2]), float(-h_local[1])), WRIST_X_MIN, WRIST_X_MAX))
        wrist_z = float(np.clip(math.atan2(float(h_local[0]), float(-h_local[1])), WRIST_Z_MIN, WRIST_Z_MAX))
        wrist_q = quat_mul(
            quat_from_axis_angle([1.0, 0.0, 0.0], wrist_x),
            quat_from_axis_angle([0.0, 0.0, 1.0], wrist_z),
        )
        fingers, thumb_opp, spread = compute_finger_curls_and_spread(h_pts)
    else:
        forearm_twist_y = 0.0
        wrist_q = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
        fingers, thumb_opp, spread = [0.25, 0.25, 0.25, 0.25, 0.25], 0.2, 0.15

    return {
        "shoulderQ": _round_quat_unit(shoulder_q, 3),
        "elbowQ": _round_quat_unit(elbow_q, 3),
        "forearmTwistY": _r3(forearm_twist_y),
        "wristQ": _round_quat_unit(wrist_q, 3),
        "fingers": fingers,
        "thumbOpposition": thumb_opp,
        "spread": spread,
    }


def extract_head_and_nmm(
    pose_3d_frame: Optional[np.ndarray],
    nmm_16_frame: Optional[np.ndarray],
) -> Dict[str, float]:
    """Trích xuất biểu cảm NMM (mày, miệng, má) và góc quay đầu (yaw/pitch/roll)."""
    nmm = np.zeros(16, dtype=np.float64)
    if nmm_16_frame is not None and len(nmm_16_frame) >= 16:
        nmm = np.nan_to_num(np.asarray(nmm_16_frame[:16], dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)

    brow_raise = float(np.clip(max(nmm[0], 0.5 * (nmm[3] + nmm[4])), 0.0, 1.0))
    brow_furrow = float(np.clip(0.5 * (nmm[1] + nmm[2]), 0.0, 1.0))
    smile = float(np.clip(0.5 * (nmm[9] + nmm[10]), 0.0, 1.0))
    mouth_open = float(np.clip(nmm[7], 0.0, 1.0))
    cheek_puff = float(np.clip(nmm[14], 0.0, 1.0))

    head_yaw = 0.0
    head_pitch = 0.0
    head_roll = 0.0
    if pose_3d_frame is not None and np.asarray(pose_3d_frame).shape == (33, 3):
        p = np.nan_to_num(np.asarray(pose_3d_frame, dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
        nose = p[0]
        l_ear = p[7]
        r_ear = p[8]
        ear_vec = r_ear - l_ear  # Trong Three.js viewer-mirrored: r_ear có +X, l_ear có -X
        ear_span = float(np.linalg.norm(ear_vec))
        if ear_span > 0.05:
            ear_mid = 0.5 * (l_ear + r_ear)
            head_roll = float(np.clip(math.atan2(float(ear_vec[1]), max(1e-4, float(ear_vec[0]))), -0.5, 0.5))
            rel_nose = (nose - ear_mid) / ear_span
            head_yaw = float(np.clip(float(rel_nose[0]) * 0.9, -0.6, 0.6))
            head_pitch = float(np.clip(float(rel_nose[1]) * 0.7, -0.5, 0.5))

    return {
        "browRaise": _r3(brow_raise),
        "browFurrow": _r3(brow_furrow),
        "smile": _r3(smile),
        "mouthOpen": _r3(mouth_open),
        "cheekPuff": _r3(cheek_puff),
        "headYaw": _r3(head_yaw),
        "headPitch": _r3(head_pitch),
        "headRoll": _r3(head_roll),
    }
