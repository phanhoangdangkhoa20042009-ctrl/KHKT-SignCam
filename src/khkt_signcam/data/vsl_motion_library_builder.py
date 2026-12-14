"""
VSL 3D Motion Library & Lesson Template Builder (Phase 2).

Chuyển đổi chuỗi 3D landmarks đã chuẩn hóa tâm ngực (Three.js viewer-mirrored:
X_right=-x, Y_up=-y, Z_front=-z, rest bone axis = [0, -1, 0]) và biểu cảm NMM
thành 2 tệp JSON gọn nhẹ cho frontend:
  1. `public/models/vsl_robot_motion_library.json` (Phase 3 Robot Avatar: Quaternions + ROM + 5 ngón + NMM)
  2. `public/models/lesson_templates.json` (Phase 4 GestureEvaluator DTW/Cosine)

Đồng thời chạy trích xuất kép trên 33 video VSL cục bộ (và clip QIPEDC nếu có),
áp dụng Offline Quality Gate 3 và xuất báo cáo `data/processed/phase2_extraction_report.json`.
"""

from __future__ import annotations

import argparse
import json
import logging
import math
import re
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.video_landmark_extractor import (
    check_gate3_window_quality,
    extract_dual_from_video_file,
    save_dual_npz,
)

logger = logging.getLogger(__name__)

MOTION_LIBRARY_VERSION = "1.0.0"
COORD_SYSTEM = "threejs_viewer_mirror_y_up_z_front"
REST_BONE_AXIS = np.array([0.0, -1.0, 0.0], dtype=np.float64)

# Giới hạn sinh cơ học (Biomechanical ROM — khớp tuyệt đối với Phase 3 ThreeAvatarRenderer)
ELBOW_X_MIN = -2.30
ELBOW_X_MAX = -0.15
FOREARM_TWIST_MIN = -0.40
FOREARM_TWIST_MAX = 3.14
WRIST_X_MIN = -1.15
WRIST_X_MAX = 1.15
WRIST_Z_MIN = -0.55
WRIST_Z_MAX = 0.55

DEFAULT_LOCAL_VIDEO_DIR = Path(r"C:\Users\ADMIN\Desktop\vid hướng dẫn")
DEFAULT_CAPTIONS_JSON = Path("data/processed/local_33_videos_captions.json")
DEFAULT_CORPUS_LESSONS_JS = Path("src/data/curriculum/vslCorpusLessons.js")
DEFAULT_QIPEDC_DIR = Path("data/raw/online_vsl")
DEFAULT_INTERIM_3D_DIR = Path("data/interim/vid33_3d")
DEFAULT_MODELS_DIR = Path("public/models")
DEFAULT_MOTION_LIB_OUT = Path("public/models/vsl_robot_motion_library.json")
DEFAULT_TEMPLATES_OUT = Path("public/models/lesson_templates.json")
DEFAULT_REPORT_OUT = Path("data/processed/phase2_extraction_report.json")

# Ánh xạ tên thư mục QIPEDC -> poseKey chuẩn của vslPoseCatalog / poseKeyResolver
QIPEDC_SLUG_TO_POSE_KEY: Dict[str, str] = {
    "giup_do": "giup_do",
    "thuong_yeu": "yeu_thuong",
    "toi_yeu_ban": "yeu_thuong",
    "vui_mung": "rat_vui",
    "thich_thu": "vui_ve",
    "banh_mi": "an",
    "my_tom": "an",
    "cham_soc_suc_khoe": "kham_benh",
    "khoi_benh": "khoe_khong",
    "tu_choi": "khong_dong_y",
    "khong_cho": "khong_dong_y",
    "khong_nen": "khong_dong_y",
    "phai_khong": "hieu_khong",
    "dung_khong": "hieu_khong",
    "can_khong": "muon",
    "hoi": "o_dau",
    "dia_chi": "o_dau",
    "ban_hang": "cho_mua_ban",
    "ki_ten": "ho_ten",
    "tre_con_con_nit": "con_cai",
}

QIPEDC_LABEL_VI: Dict[str, str] = {
    "ban_hang": "Bán hàng",
    "banh_mi": "Bánh mì",
    "can_khong": "Cần không",
    "cham_soc_suc_khoe": "Chăm sóc sức khỏe",
    "dia_chi": "Địa chỉ",
    "dung_khong": "Đúng không",
    "ghen_ti": "Ghen tị",
    "giup_do": "Giúp đỡ",
    "hoi": "Hỏi",
    "khoi_benh": "Khỏi bệnh",
    "khong_cho": "Không cho",
    "khong_nen": "Không nên",
    "khong_nghe_loi": "Không nghe lời",
    "khong_quen": "Không quen",
    "ki_ten": "Kí tên",
    "my_tom": "Mỳ tôm",
    "nham": "Nhầm",
    "phai_khong": "Phải không",
    "thich_thu": "Thích thú",
    "thoi_quen": "Thói quen",
    "thuong_yeu": "Thương yêu",
    "toi_yeu_ban": "Tôi yêu bạn",
    "tre_con_con_nit": "Trẻ con",
    "tu_choi": "Từ chối",
    "vui_mung": "Vui mừng",
}


# ---------------------------------------------------------------------------
# Quaternion & Vector Math (Pure NumPy, Zero-NaN, Unit-Norm)
# ---------------------------------------------------------------------------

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
    qv = np.array([v[0], v[1], v[2], 0.0], dtype=np.float64)
    # q * qv * q^-1 without flipping hemisphere mid-product
    x1, y1, z1, w1 = q[0], q[1], q[2], q[3]
    # Standard vector rotation: v' = v + 2 * cross(q_xyz, cross(q_xyz, v) + w * v)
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


# ---------------------------------------------------------------------------
# Hand Geometry: 5-Finger Curls, Spread, Thumb Opposition & Palm Normal
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Arm Swing-Twist Quaternion Solver (Biomechanical ROM Clamped)
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Sign Compilation: Robot Motion Library + Lesson DTW Templates
# ---------------------------------------------------------------------------

def _resample_indices(T: int, target_len: int) -> np.ndarray:
    if T <= 1:
        return np.zeros(target_len, dtype=np.float64)
    return np.linspace(0.0, float(T - 1), target_len)


def _interp_array_time(arr: np.ndarray, idx_float: np.ndarray) -> np.ndarray:
    T = arr.shape[0]
    if T == 1:
        return np.repeat(arr, len(idx_float), axis=0)
    flat = arr.reshape(T, -1).astype(np.float64)
    x_old = np.arange(T, dtype=np.float64)
    out = np.empty((len(idx_float), flat.shape[1]), dtype=np.float64)
    for d in range(flat.shape[1]):
        out[:, d] = np.interp(idx_float, x_old, flat[:, d])
    return out.reshape((len(idx_float),) + arr.shape[1:])


def compile_sign_motion_entry(
    pose_key: str,
    slug: str,
    label_vi: str,
    source_video_id: str,
    window_data: Dict[str, Any],
    quality_score: float = 1.0,
    num_keyframes: int = 12,
) -> Dict[str, Any]:
    """
    Biên dịch 1 cửa sổ ký hiệu 3D đã qua Gate 3 thành entry chuẩn cho
    `public/models/vsl_robot_motion_library.json`.
    """
    pose_3d = np.nan_to_num(np.asarray(window_data["pose_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    lh_3d = np.nan_to_num(np.asarray(window_data["left_hand_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    rh_3d = np.nan_to_num(np.asarray(window_data["right_hand_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    nmm_16 = np.nan_to_num(
        np.asarray(window_data.get("nmm_frames", np.zeros((len(pose_3d), 16), dtype=np.float32)), dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    hp = np.asarray(window_data["hand_present"], dtype=bool)
    T = int(pose_3d.shape[0])
    if T == 0:
        raise ValueError("Cửa sổ rỗng, không thể biên dịch motion entry")

    duration_sec = float(window_data.get("duration_sec", max(0.5, T / 10.0)))
    left_ratio = float(np.mean(hp[:, 0])) if T > 0 else 0.0
    right_ratio = float(np.mean(hp[:, 1])) if T > 0 else 0.0
    two_handed = bool(left_ratio >= 0.25 and right_ratio >= 0.25)
    include_left = bool(two_handed or (left_ratio >= 0.35 and right_ratio < 0.20))

    idx_f = _resample_indices(T, max(2, int(num_keyframes)))
    pose_k = _interp_array_time(pose_3d, idx_f)
    lh_k = _interp_array_time(lh_3d, idx_f)
    rh_k = _interp_array_time(rh_3d, idx_f)
    nmm_k = _interp_array_time(nmm_16, idx_f)
    hp_idx = np.clip(np.round(idx_f).astype(int), 0, T - 1)

    keyframes: List[Dict[str, Any]] = []
    k_len = len(idx_f)
    for k in range(k_len):
        t_norm = _r3(k / float(k_len - 1)) if k_len > 1 else 0.0
        p = pose_k[k]
        # Right arm: pose[12]=R_shoulder, pose[14]=R_elbow, pose[16]=R_wrist
        r_hand_in = rh_k[k] if bool(hp[hp_idx[k], 1]) or float(np.max(np.abs(rh_k[k]))) > 1e-5 else None
        right_arm = solve_arm_pose_3d(p[12], p[14], p[16], hand_3d=r_hand_in, side=1)

        left_arm: Optional[Dict[str, Any]] = None
        if include_left:
            l_hand_in = lh_k[k] if bool(hp[hp_idx[k], 0]) or float(np.max(np.abs(lh_k[k]))) > 1e-5 else None
            left_arm = solve_arm_pose_3d(p[11], p[13], p[15], hand_3d=l_hand_in, side=-1)

        nmm_dict = extract_head_and_nmm(p, nmm_k[k])
        keyframes.append({
            "t": t_norm,
            "rightArm": right_arm,
            "leftArm": left_arm,
            "nmm": nmm_dict,
        })

    return {
        "poseKey": str(pose_key),
        "slug": str(slug),
        "labelVi": str(label_vi),
        "sourceVideoId": str(source_video_id),
        "durationSec": _r3(duration_sec),
        "twoHanded": two_handed,
        "qualityScore": _r3(quality_score),
        "keyframes": keyframes,
    }


def compile_lesson_template_entry(
    pose_key: str,
    slug: str,
    source_video_id: str,
    window_data: Dict[str, Any],
    resample_len: int = 20,
) -> Dict[str, Any]:
    """
    Biên dịch 1 cửa sổ ký hiệu 3D thành mẫu DTW/Cosine chuẩn cho
    `public/models/lesson_templates.json` (Phase 4 GestureEvaluator).
    Mỗi khung trajectory có 11 chiều: `[dx, dy, dz, c0, c1, c2, c3, c4, nx, ny, nz]`.
    """
    pose_3d = np.nan_to_num(np.asarray(window_data["pose_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    lh_3d = np.nan_to_num(np.asarray(window_data["left_hand_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    rh_3d = np.nan_to_num(np.asarray(window_data["right_hand_3d"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    hp = np.asarray(window_data["hand_present"], dtype=bool)
    T = int(pose_3d.shape[0])
    if T == 0:
        raise ValueError("Cửa sổ rỗng, không thể biên dịch lesson template")

    left_ratio = float(np.mean(hp[:, 0]))
    right_ratio = float(np.mean(hp[:, 1]))
    two_handed = bool(left_ratio >= 0.25 and right_ratio >= 0.25)

    # Chọn tay chủ đạo (ưu tiên tay phải nếu đủ hiện diện, ngược lại tay trái)
    use_right = right_ratio >= left_ratio or right_ratio >= 0.35
    dom_hand = rh_3d if use_right else lh_3d
    dom_wrist_pose = pose_3d[:, 16, :] if use_right else pose_3d[:, 15, :]
    dom_present = hp[:, 1] if use_right else hp[:, 0]
    side = 1 if use_right else -1

    # Xây chuỗi tọa độ cổ tay (ưu tiên hand[0] khi hiện diện, fallback sang pose wrist)
    wrists = np.zeros((T, 3), dtype=np.float64)
    for t in range(T):
        if dom_present[t] and float(np.linalg.norm(dom_hand[t, 0])) > 1e-6:
            wrists[t] = dom_hand[t, 0]
        else:
            wrists[t] = dom_wrist_pose[t]

    idx_f = _resample_indices(T, int(resample_len))
    wrists_k = _interp_array_time(wrists, idx_f)
    hand_k = _interp_array_time(dom_hand, idx_f)
    origin_w = wrists_k[0].copy()

    # Năng lượng chuyển động (tổng độ dài quỹ đạo cổ tay theo đơn vị vai)
    if len(wrists_k) >= 2:
        diffs = np.linalg.norm(wrists_k[1:] - wrists_k[:-1], axis=1)
        motion_energy = float(np.sum(diffs))
    else:
        motion_energy = 0.0
    is_dynamic = bool(motion_energy >= 0.35)

    trajectory: List[List[float]] = []
    all_curls: List[List[float]] = []
    all_normals: List[np.ndarray] = []

    for k in range(int(resample_len)):
        rel_w = wrists_k[k] - origin_w
        h_frame = hand_k[k]
        if float(np.max(np.abs(h_frame))) > 1e-6:
            curls, _, _ = compute_finger_curls_and_spread(h_frame)
            p_norm = compute_palm_normal(h_frame, side=side)
            all_curls.append(curls)
            all_normals.append(p_norm)
        else:
            curls = [0.25, 0.25, 0.25, 0.25, 0.25]
            p_norm = np.array([0.0, 0.0, 1.0], dtype=np.float64)

        row = [
            _r3(rel_w[0]),
            _r3(rel_w[1]),
            _r3(rel_w[2]),
            _r3(curls[0]),
            _r3(curls[1]),
            _r3(curls[2]),
            _r3(curls[3]),
            _r3(curls[4]),
            _r3(p_norm[0]),
            _r3(p_norm[1]),
            _r3(p_norm[2]),
        ]
        trajectory.append(row)

    if all_curls:
        target_curls = [_r3(float(v)) for v in np.median(np.asarray(all_curls, dtype=np.float64), axis=0)]
    else:
        target_curls = [0.25, 0.25, 0.25, 0.25, 0.25]

    if all_normals:
        mean_n = np.mean(np.asarray(all_normals, dtype=np.float64), axis=0)
        unit_n = _safe_unit(mean_n, np.array([0.0, 0.0, 1.0]))
    else:
        unit_n = np.array([0.0, 0.0, 1.0], dtype=np.float64)
    target_palm_normal = [_r3(unit_n[0]), _r3(unit_n[1]), _r3(unit_n[2])]

    return {
        "slug": str(slug),
        "poseKey": str(pose_key),
        "sourceVideoId": str(source_video_id),
        "twoHanded": two_handed,
        "isDynamic": is_dynamic,
        "targetCurls": target_curls,
        "targetPalmNormal": target_palm_normal,
        "motionEnergy": _r3(motion_energy),
        "trajectory": trajectory,
    }


# ---------------------------------------------------------------------------
# Curriculum & Caption Metadata Parsers
# ---------------------------------------------------------------------------

def parse_corpus_lessons_mapping(js_path: Path = DEFAULT_CORPUS_LESSONS_JS) -> List[Dict[str, Any]]:
    """
    Đọc danh sách 139 bài học từ `src/data/curriculum/vslCorpusLessons.js`
    để lấy chính xác cặp `(slug, labelVi, poseKey, videoNum, windowId, startSec, endSec)`.
    """
    if not js_path.exists():
        return []
    text = js_path.read_text(encoding="utf-8")
    # Khớp đầu mỗi bản ghi trong RAW_CORPUS_LESSONS:
    # ['slug', 'Title', 'GlossEn', 'topicId', 'Level', 'poseKey', [...], 'signKey', 'HAND', 'RULE', videoNum, 'Wxxx', startSec, endSec, 'caption'
    pattern = re.compile(
        r"\[\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*'[^']*'\s*,\s*'([^']+)'\s*,\s*'[^']*'\s*,\s*'([^']+)'\s*,\s*\[[^\]]*\]\s*,\s*'([^']+)'\s*,\s*'[^']*'\s*,\s*'[^']*'\s*,\s*(\d+)\s*,\s*'([^']+)'\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)",
        re.MULTILINE,
    )
    lessons: List[Dict[str, Any]] = []
    for m in pattern.finditer(text):
        lessons.append({
            "slug": m.group(1),
            "labelVi": m.group(2),
            "topicId": m.group(3),
            "poseKey": m.group(4),
            "signKey": m.group(5),
            "videoNum": int(m.group(6)),
            "windowId": m.group(7),
            "startSec": float(m.group(8)),
            "endSec": float(m.group(9)),
        })
    return lessons


# ---------------------------------------------------------------------------
# Parallel Batch Extraction & Library Compilation
# ---------------------------------------------------------------------------

def _extract_single_video_worker(args: Tuple[str, str, str, str, str, str, int, int, bool]) -> Dict[str, Any]:
    (
        video_path_str,
        video_id,
        signer_id,
        cache_path_str,
        models_dir_str,
        label,
        frame_stride,
        max_width,
        force_refresh,
    ) = args
    video_path = Path(video_path_str)
    cache_path = Path(cache_path_str)
    models_dir = Path(models_dir_str)

    if not video_path.exists():
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "failed",
            "reason": f"missing_file:{video_path}",
            "from_cache": False,
        }

    if cache_path.exists() and not force_refresh:
        try:
            with np.load(cache_path) as data:
                req = ("frames", "nmm_frames", "pose_3d", "left_hand_3d", "right_hand_3d", "pose_vis", "hand_present", "timestamps_sec")
                if all(k in data for k in req) and len(data["frames"]) > 0:
                    hp = np.asarray(data["hand_present"], dtype=bool)
                    return {
                        "video_id": video_id,
                        "signer_id": signer_id,
                        "status": "succeeded",
                        "from_cache": True,
                        "extracted_frames": int(data["frames"].shape[0]),
                        "fps": float(data["fps"]),
                        "effective_fps": float(data["effective_fps"]),
                        "frame_stride": int(data["frame_stride"]),
                        "hand_ratio": round(float(np.mean(np.any(hp, axis=1))), 4),
                        "cache_path": str(cache_path),
                    }
        except Exception:
            pass

    try:
        res = extract_dual_from_video_file(
            video_path=video_path,
            video_id=video_id,
            signer_id=signer_id,
            label=label,
            models_dir=models_dir,
            frame_stride=frame_stride,
            max_width=max_width,
            normalize_3d=True,
            smooth_3d=True,
        )
        save_dual_npz(res, cache_path)
        hp = res["hand_present"]
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "succeeded",
            "from_cache": False,
            "extracted_frames": int(res["extracted_frames"]),
            "fps": float(res["fps"]),
            "effective_fps": float(res["effective_fps"]),
            "frame_stride": int(res["frame_stride"]),
            "hand_ratio": round(float(np.mean(np.any(hp, axis=1))), 4),
            "cache_path": str(cache_path),
        }
    except Exception as exc:
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "failed",
            "reason": f"extraction_error:{type(exc).__name__}:{exc}",
            "from_cache": False,
        }


def _slice_window_by_time(npz_data: Dict[str, np.ndarray], start_sec: float, end_sec: float) -> Optional[Dict[str, Any]]:
    ts = npz_data["timestamps_sec"]
    T = len(ts)
    if T == 0:
        return None
    mask = (ts >= float(start_sec) - 0.15) & (ts <= float(end_sec) + 0.15)
    idxs = np.flatnonzero(mask)
    if len(idxs) == 0:
        return None
    s = int(idxs[0])
    e = int(idxs[-1]) + 1
    return {
        "frames": npz_data["frames"][s:e],
        "nmm_frames": npz_data["nmm_frames"][s:e],
        "pose_3d": npz_data["pose_3d"][s:e],
        "left_hand_3d": npz_data["left_hand_3d"][s:e],
        "right_hand_3d": npz_data["right_hand_3d"][s:e],
        "pose_vis": npz_data["pose_vis"][s:e],
        "hand_present": npz_data["hand_present"][s:e],
        "duration_sec": max(0.5, float(end_sec) - float(start_sec)),
    }


def _trim_active_subwindow(win: Dict[str, Any], max_window_sec: float = 6.0) -> Dict[str, Any]:
    """
    Với các cửa sổ dài (như một số bài corpus có giải thích kèm), thu gọn về đoạn
    có tay hoạt động liên tục tốt nhất (tối đa max_window_sec) để motion avatar cô đọng.
    """
    hp = np.asarray(win["hand_present"], dtype=bool)
    any_h = np.any(hp, axis=1)
    idxs = np.flatnonzero(any_h)
    if len(idxs) < 4:
        return win
    s = max(0, int(idxs[0]) - 1)
    e = min(len(any_h), int(idxs[-1]) + 2)
    T_sub = e - s
    # Nếu vẫn quá dài (> 50 frame ~ 6s), lấy đoạn 40 frame giàu tay nhất quanh giữa
    if T_sub > 48:
        best_s = s
        best_score = -1.0
        span = 40
        for cand_s in range(s, e - span + 1, 2):
            score = float(np.mean(any_h[cand_s : cand_s + span]))
            if score > best_score:
                best_score = score
                best_s = cand_s
        s, e = best_s, best_s + span

    orig_dur = float(win.get("duration_sec", max(0.5, len(any_h) / 8.0)))
    ratio = (e - s) / float(max(1, len(any_h)))
    trimmed_dur = float(np.clip(orig_dur * ratio, 0.8, max_window_sec))
    return {
        "frames": win["frames"][s:e],
        "nmm_frames": win["nmm_frames"][s:e],
        "pose_3d": win["pose_3d"][s:e],
        "left_hand_3d": win["left_hand_3d"][s:e],
        "right_hand_3d": win["right_hand_3d"][s:e],
        "pose_vis": win["pose_vis"][s:e],
        "hand_present": win["hand_present"][s:e],
        "duration_sec": trimmed_dur,
    }


def build_phase2_3d_artifacts(
    video_dir: Path = DEFAULT_LOCAL_VIDEO_DIR,
    captions_json: Path = DEFAULT_CAPTIONS_JSON,
    corpus_lessons_js: Path = DEFAULT_CORPUS_LESSONS_JS,
    qipedc_dir: Optional[Path] = DEFAULT_QIPEDC_DIR,
    interim_3d_dir: Path = DEFAULT_INTERIM_3D_DIR,
    models_dir: Path = DEFAULT_MODELS_DIR,
    motion_lib_out: Path = DEFAULT_MOTION_LIB_OUT,
    templates_out: Path = DEFAULT_TEMPLATES_OUT,
    report_out: Path = DEFAULT_REPORT_OUT,
    frame_stride: int = 4,
    max_width: int = 640,
    max_workers: int = 6,
    num_keyframes: int = 12,
    resample_len: int = 20,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    """
    Pipeline toàn trình Phase 2 Extractor + Motion Library + Lesson Templates:
    1. Trích xuất kép 3D cho 33 video cục bộ -> `data/interim/vid33_3d/*.npz`
    2. Cắt theo cửa sổ chú thích (`local_33_videos_captions.json` + `vslCorpusLessons.js`)
       và tùy chọn clip QIPEDC (`data/raw/online_vsl/`), kiểm lọc bằng Offline Gate 3.
    3. Biên dịch `public/models/vsl_robot_motion_library.json` (< 2 MB) và
       `public/models/lesson_templates.json`.
    4. Xuất báo cáo minh bạch `data/processed/phase2_extraction_report.json`.
    """
    caps_payload = json.loads(captions_json.read_text(encoding="utf-8"))
    windows_meta: List[Dict[str, Any]] = list(caps_payload.get("windows", []))
    corpus_lessons = parse_corpus_lessons_mapping(corpus_lessons_js)

    # Bảng tra cứu nhanh windowId -> corpus lesson & canonical_slug -> poseKey
    lesson_by_wid: Dict[str, Dict[str, Any]] = {l["windowId"]: l for l in corpus_lessons}
    pose_key_by_slug: Dict[str, str] = {l["slug"]: l["poseKey"] for l in corpus_lessons}

    # Danh sách 33 video duy nhất
    video_entries: Dict[str, Dict[str, Any]] = {}
    for w in windows_meta:
        vid = w["video_id"]
        if vid not in video_entries:
            video_entries[vid] = {
                "video_id": vid,
                "video_num": int(w["video_num"]),
                "filename": w["filename"],
                "signer_id": w["signer_id"],
            }

    interim_3d_dir.mkdir(parents=True, exist_ok=True)
    tasks: List[Tuple[str, str, str, str, str, str, int, int, bool]] = []
    for vid, info in sorted(video_entries.items(), key=lambda kv: kv[1]["video_num"]):
        vpath = video_dir / info["filename"]
        cpath = interim_3d_dir / f"{vid}.npz"
        tasks.append((
            str(vpath),
            vid,
            info["signer_id"],
            str(cpath),
            str(models_dir),
            vid,
            int(frame_stride),
            int(max_width),
            bool(force_refresh),
        ))

    video_results: List[Dict[str, Any]] = []
    if max_workers <= 1:
        for t in tasks:
            video_results.append(_extract_single_video_worker(t))
    else:
        with ProcessPoolExecutor(max_workers=max_workers) as pool:
            futs = [pool.submit(_extract_single_video_worker, t) for t in tasks]
            for fut in as_completed(futs):
                video_results.append(fut.result())

    video_results.sort(key=lambda r: r["video_id"])
    succeeded_videos = [r for r in video_results if r["status"] == "succeeded"]
    failed_videos = [r for r in video_results if r["status"] != "succeeded"]

    # Tải cache .npz vừa trích xuất cho từng video thành công
    npz_cache: Dict[str, Dict[str, np.ndarray]] = {}
    for r in succeeded_videos:
        with np.load(Path(r["cache_path"])) as data:
            npz_cache[r["video_id"]] = {k: data[k].copy() for k in data.files}

    # Đánh giá Gate 3 trên từng cửa sổ từ vựng (bỏ qua intro banner)
    candidates_by_slug: Dict[str, List[Dict[str, Any]]] = {}
    candidates_by_pose_key: Dict[str, List[Dict[str, Any]]] = {}
    rejected_windows: List[Dict[str, Any]] = []
    passed_windows_count = 0
    skipped_intro_count = 0

    for w in windows_meta:
        if w.get("is_intro_banner", False):
            skipped_intro_count += 1
            continue
        vid = w["video_id"]
        wid = w["global_id"]
        slug = str(w["canonical_slug"])
        label_vi = str(w.get("canonical_vi") or w.get("caption_vi") or slug)

        lesson_match = lesson_by_wid.get(wid)
        pose_key = lesson_match["poseKey"] if lesson_match else pose_key_by_slug.get(slug, slug)
        if lesson_match:
            slug = lesson_match["slug"]
            label_vi = lesson_match["labelVi"]

        if vid not in npz_cache:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": ["video_extraction_failed"],
            })
            continue

        raw_win = _slice_window_by_time(npz_cache[vid], float(w["start_sec"]), float(w["end_sec"]))
        if raw_win is None:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": ["empty_time_slice"],
            })
            continue

        trimmed = _trim_active_subwindow(raw_win)
        g3 = check_gate3_window_quality(trimmed)
        if not g3["passed"]:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": g3["reasons"],
                "metrics": g3["metrics"],
            })
            continue

        passed_windows_count += 1
        cand = {
            "window_id": wid,
            "video_id": vid,
            "slug": slug,
            "pose_key": pose_key,
            "label_vi": label_vi,
            "quality_score": float(g3["quality_score"]),
            "window_data": trimmed,
            "source": "vid33",
        }
        candidates_by_slug.setdefault(slug, []).append(cand)
        candidates_by_pose_key.setdefault(pose_key, []).append(cand)

    # Trích xuất thêm QIPEDC (25 từ lõi vùng miền B/N/T) để phủ các poseKey lõi như giup_do, yeu_thuong, rat_vui...
    qipedc_stats = {"processed_clips": 0, "passed_clips": 0, "rejected_clips": 0}
    if qipedc_dir is not None and qipedc_dir.exists():
        qipedc_cache_dir = interim_3d_dir / "_qipedc"
        qipedc_cache_dir.mkdir(parents=True, exist_ok=True)
        q_tasks: List[Tuple[str, str, str, str, str, str, int, int, bool]] = []
        q_meta_by_id: Dict[str, Tuple[str, str]] = {}
        for word_dir in sorted(p for p in qipedc_dir.iterdir() if p.is_dir()):
            slug = word_dir.name
            clips = sorted(word_dir.glob("*.mp4"))
            if not clips:
                continue
            # Lấy tối đa 2 clip đầu mỗi từ để chọn mẫu chất lượng nhất (nhanh gọn)
            for clip in clips[:2]:
                qid = f"qipedc_{slug}_{clip.stem}"
                q_meta_by_id[qid] = (slug, clip.stem)
                q_tasks.append((
                    str(clip),
                    qid,
                    f"qipedc_{clip.stem[-1]}",
                    str(qipedc_cache_dir / f"{qid}.npz"),
                    str(models_dir),
                    slug,
                    max(2, frame_stride // 2),
                    max_width,
                    bool(force_refresh),
                ))

        q_results: List[Dict[str, Any]] = []
        if max_workers <= 1 or len(q_tasks) <= 2:
            for t in q_tasks:
                q_results.append(_extract_single_video_worker(t))
        else:
            with ProcessPoolExecutor(max_workers=min(max_workers, 6)) as pool:
                futs = [pool.submit(_extract_single_video_worker, t) for t in q_tasks]
                for fut in as_completed(futs):
                    q_results.append(fut.result())

        for qr in q_results:
            qipedc_stats["processed_clips"] += 1
            qid = qr["video_id"]
            slug, _stem = q_meta_by_id[qid]
            pose_key = QIPEDC_SLUG_TO_POSE_KEY.get(slug, slug)
            label_vi = QIPEDC_LABEL_VI.get(slug, slug.replace("_", " "))
            if qr["status"] != "succeeded":
                qipedc_stats["rejected_clips"] += 1
                rejected_windows.append({"window_id": qid, "video_id": qid, "slug": slug, "reasons": [qr.get("reason", "failed")]})
                continue
            with np.load(Path(qr["cache_path"])) as data:
                win_d = {
                    "frames": data["frames"].copy(),
                    "nmm_frames": data["nmm_frames"].copy(),
                    "pose_3d": data["pose_3d"].copy(),
                    "left_hand_3d": data["left_hand_3d"].copy(),
                    "right_hand_3d": data["right_hand_3d"].copy(),
                    "pose_vis": data["pose_vis"].copy(),
                    "hand_present": data["hand_present"].copy(),
                    "duration_sec": max(0.8, float(data["timestamps_sec"][-1]) if len(data["timestamps_sec"]) else 1.5),
                }
            trimmed = _trim_active_subwindow(win_d)
            g3 = check_gate3_window_quality(trimmed)
            if not g3["passed"]:
                qipedc_stats["rejected_clips"] += 1
                rejected_windows.append({"window_id": qid, "video_id": qid, "slug": slug, "reasons": g3["reasons"], "metrics": g3["metrics"]})
                continue
            qipedc_stats["passed_clips"] += 1
            cand = {
                "window_id": qid,
                "video_id": qid,
                "slug": slug,
                "pose_key": pose_key,
                "label_vi": label_vi,
                "quality_score": float(g3["quality_score"]),
                "window_data": trimmed,
                "source": "qipedc",
            }
            candidates_by_slug.setdefault(slug, []).append(cand)
            candidates_by_pose_key.setdefault(pose_key, []).append(cand)

    # Biên dịch 2 JSON đầu ra (chọn cửa sổ đạt quality_score cao nhất cho mỗi slug & poseKey)
    def _build_jsons_for_keyframes(k_frames: int) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        signs_map: Dict[str, Dict[str, Any]] = {}
        templates_map: Dict[str, Dict[str, Any]] = {}

        # 1. Trước hết biên dịch tất cả slug đạt Gate 3
        for slug, cands in sorted(candidates_by_slug.items()):
            best = max(cands, key=lambda c: c["quality_score"])
            motion_entry = compile_sign_motion_entry(
                pose_key=best["pose_key"],
                slug=best["slug"],
                label_vi=best["label_vi"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                quality_score=best["quality_score"],
                num_keyframes=k_frames,
            )
            tmpl_entry = compile_lesson_template_entry(
                pose_key=best["pose_key"],
                slug=best["slug"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                resample_len=resample_len,
            )
            signs_map[slug] = motion_entry
            templates_map[slug] = tmpl_entry

        # 2. Đảm bảo mọi poseKey ánh xạ từ vslCorpusLessons.js / vslPoseCatalog.js đều có khóa trực tiếp
        for pkey, cands in sorted(candidates_by_pose_key.items()):
            if pkey in signs_map:
                continue
            best = max(cands, key=lambda c: c["quality_score"])
            signs_map[pkey] = compile_sign_motion_entry(
                pose_key=pkey,
                slug=best["slug"],
                label_vi=best["label_vi"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                quality_score=best["quality_score"],
                num_keyframes=k_frames,
            )
            templates_map[pkey] = compile_lesson_template_entry(
                pose_key=pkey,
                slug=best["slug"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                resample_len=resample_len,
            )

        motion_lib = {
            "version": MOTION_LIBRARY_VERSION,
            "coordSystem": COORD_SYSTEM,
            "restBoneAxis": [0, -1, 0],
            "signs": signs_map,
        }
        lesson_templates = {
            "version": MOTION_LIBRARY_VERSION,
            "resampleLen": int(resample_len),
            "templates": templates_map,
        }
        return motion_lib, lesson_templates

    # Tự động giữ vsl_robot_motion_library.json < 2.0 MB
    chosen_k = int(num_keyframes)
    motion_lib, lesson_templates = _build_jsons_for_keyframes(chosen_k)
    motion_json_str = json.dumps(motion_lib, ensure_ascii=False, separators=(",", ":"))
    while len(motion_json_str.encode("utf-8")) >= 1_950_000 and chosen_k > 8:
        chosen_k -= 2
        motion_lib, lesson_templates = _build_jsons_for_keyframes(chosen_k)
        motion_json_str = json.dumps(motion_lib, ensure_ascii=False, separators=(",", ":"))

    templates_json_str = json.dumps(lesson_templates, ensure_ascii=False, separators=(",", ":"))

    motion_lib_out.parent.mkdir(parents=True, exist_ok=True)
    templates_out.parent.mkdir(parents=True, exist_ok=True)
    report_out.parent.mkdir(parents=True, exist_ok=True)

    motion_lib_out.write_text(motion_json_str, encoding="utf-8")
    templates_out.write_text(templates_json_str, encoding="utf-8")

    motion_size_bytes = motion_lib_out.stat().st_size
    templates_size_bytes = templates_out.stat().st_size

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "coordSystem": COORD_SYSTEM,
        "restBoneAxis": [0, -1, 0],
        "frameStride": int(frame_stride),
        "keyframesPerSign": chosen_k,
        "resampleLen": int(resample_len),
        "videos": {
            "total": len(video_results),
            "succeeded": len(succeeded_videos),
            "failed": len(failed_videos),
            "failedDetails": failed_videos,
            "perVideo": video_results,
        },
        "windows": {
            "totalCaptionWindows": len(windows_meta),
            "skippedIntroBanners": skipped_intro_count,
            "evaluatedVocabWindows": len(windows_meta) - skipped_intro_count,
            "passedGate3": passed_windows_count,
            "rejectedGate3": len([r for r in rejected_windows if not str(r["window_id"]).startswith("qipedc_")]),
            "qipedc": qipedc_stats,
            "rejectedDetails": rejected_windows,
        },
        "outputs": {
            "interim3dDir": str(interim_3d_dir),
            "interim3dNpzCount": len(succeeded_videos),
            "motionLibraryPath": str(motion_lib_out),
            "motionLibrarySignCount": len(motion_lib["signs"]),
            "motionLibrarySizeBytes": motion_size_bytes,
            "lessonTemplatesPath": str(templates_out),
            "lessonTemplatesCount": len(lesson_templates["templates"]),
            "lessonTemplatesSizeBytes": templates_size_bytes,
        },
    }
    report_out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    parser = argparse.ArgumentParser(description="Phase 2 3D Landmark Extractor & VSL Robot Motion Library Builder")
    parser.add_argument("--frame-stride", type=int, default=4)
    parser.add_argument("--max-width", type=int, default=640)
    parser.add_argument("--max-workers", type=int, default=6)
    parser.add_argument("--keyframes", type=int, default=12)
    parser.add_argument("--force-refresh", action="store_true")
    args = parser.parse_args()

    report = build_phase2_3d_artifacts(
        frame_stride=args.frame_stride,
        max_width=args.max_width,
        max_workers=args.max_workers,
        num_keyframes=args.keyframes,
        force_refresh=args.force_refresh,
    )
    print(json.dumps(report["outputs"], ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
