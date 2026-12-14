"""Sign motion entry compiler, lesson DTW template compiler, and curriculum parser."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np

from src.khkt_signcam.data.motion_builder.arm_hand_ik_solver import (
    compute_finger_curls_and_spread,
    compute_palm_normal,
    extract_head_and_nmm,
    solve_arm_pose_3d,
)
from src.khkt_signcam.data.motion_builder.constants import DEFAULT_CORPUS_LESSONS_JS
from src.khkt_signcam.data.motion_builder.quaternion_math import _r3, _safe_unit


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
