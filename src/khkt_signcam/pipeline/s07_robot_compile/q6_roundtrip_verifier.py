"""
Q6 Round-Trip Kinematics Verifier.

Measures true angle, 3D wrist position, palm normal, and 5-finger curl fidelity between
compiled unit-quaternion SLERP robot clips and their source human 3D landmarks.
Also ensures shortest-arc quaternion hemisphere continuity across keyframes.
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.motion_builder.arm_hand_ik_solver import (
    compute_finger_curls_and_spread,
    compute_palm_normal,
)
from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (
    _interp_array_time,
    _resample_indices,
)
from src.khkt_signcam.data.motion_builder.quaternion_math import _safe_unit, quat_normalize
from src.khkt_signcam.pipeline.s07_robot_compile.forward_kinematics import (
    REST_BONE_AXIS,
    arm_fk_unclamped,
    sample_clip_slerp,
)


def _angle_deg(v1: np.ndarray, v2: np.ndarray) -> float:
    u1 = _safe_unit(v1, REST_BONE_AXIS)
    u2 = _safe_unit(v2, REST_BONE_AXIS)
    dot = float(np.clip(np.dot(u1, u2), -1.0, 1.0))
    return math.degrees(math.acos(dot))


def enforce_quaternion_hemisphere_continuity(clip: Dict[str, Any]) -> Tuple[Dict[str, Any], int]:
    """
    Ensure adjacent keyframes lie in the same quaternion hemisphere (dot(q_k, q_{k+1}) >= 0)
    so Three.js SLERP always interpolates along the shortest geodesic arc without flips.
    Returns (updated_clip, flips_fixed_count).
    """
    kfs = clip.get("keyframes")
    if not isinstance(kfs, list) or len(kfs) < 2:
        return clip, 0

    flips_fixed = 0
    for arm_field in ("rightArm", "leftArm"):
        prev_quats: Dict[str, Optional[np.ndarray]] = {"shoulderQ": None, "elbowQ": None, "wristQ": None}
        for kf in kfs:
            arm = kf.get(arm_field)
            if not isinstance(arm, dict):
                continue
            for q_name in ("shoulderQ", "elbowQ", "wristQ"):
                raw_q = arm.get(q_name)
                if not isinstance(raw_q, list) or len(raw_q) != 4:
                    continue
                q_arr = np.asarray(raw_q, dtype=np.float64)
                n = float(np.linalg.norm(q_arr))
                if not math.isfinite(n) or n < 1e-8:
                    q_arr = np.array([0.0, 0.0, 0.0, 1.0], dtype=np.float64)
                else:
                    q_arr = q_arr / n
                prev = prev_quats[q_name]
                if prev is not None and float(np.dot(prev, q_arr)) < 0.0:
                    q_arr = -q_arr
                    flips_fixed += 1
                    arm[q_name] = [0.0 if round(float(v), 4) == -0.0 else round(float(v), 4) for v in q_arr]
                prev_quats[q_name] = q_arr
    return clip, flips_fixed


def _count_hemisphere_flips(clip: Dict[str, Any]) -> int:
    kfs = clip.get("keyframes", [])
    flips = 0
    for arm_field in ("rightArm", "leftArm"):
        prev_quats: Dict[str, Optional[np.ndarray]] = {"shoulderQ": None, "elbowQ": None, "wristQ": None}
        for kf in kfs:
            arm = kf.get(arm_field)
            if not isinstance(arm, dict):
                continue
            for q_name in ("shoulderQ", "elbowQ", "wristQ"):
                raw_q = arm.get(q_name)
                if not isinstance(raw_q, list) or len(raw_q) != 4:
                    continue
                q_arr = np.asarray(raw_q, dtype=np.float64)
                prev = prev_quats[q_name]
                if prev is not None and float(np.dot(prev, q_arr)) < -1e-6:
                    flips += 1
                prev_quats[q_name] = q_arr
    return flips


def evaluate_clip_roundtrip_q6(
    sign_key: str,
    clip: Dict[str, Any],
    window_data: Dict[str, Any],
    sample_points: Optional[Sequence[float]] = None,
) -> Dict[str, Any]:
    """
    Q6 Round-Trip Kinematics Verifier:
    Reconstructs 3D arm vectors, wrist positions, palm normals, and 5-finger curls from
    compiled unit-quaternion SLERP keyframes and measures exact fidelity vs source human
    3D landmarks (`pose_3d`, `left_hand_3d`, `right_hand_3d`, `hand_present`).
    """
    pose_3d = np.nan_to_num(np.asarray(window_data["pose_3d"], dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    lh_3d = np.nan_to_num(np.asarray(window_data["left_hand_3d"], dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    rh_3d = np.nan_to_num(np.asarray(window_data["right_hand_3d"], dtype=np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    hp = np.asarray(window_data["hand_present"], dtype=bool)

    T = int(pose_3d.shape[0])
    if T == 0:
        raise ValueError(f"Empty window_data for {sign_key}")

    kfs = clip.get("keyframes", [])
    if sample_points is None:
        # Evaluate at every keyframe t plus SLERP midpoints to verify interpolation fidelity too
        base_ts = [float(kf["t"]) for kf in kfs]
        eval_ts: List[float] = []
        for idx, t_val in enumerate(base_ts):
            eval_ts.append(t_val)
            if idx + 1 < len(base_ts):
                eval_ts.append(0.5 * (t_val + base_ts[idx + 1]))
    else:
        eval_ts = [max(0.0, min(1.0, float(u))) for u in sample_points]

    idx_f = np.asarray([u * max(0, T - 1) for u in eval_ts], dtype=np.float64)
    pose_s = _interp_array_time(pose_3d, idx_f)
    lh_s = _interp_array_time(lh_3d, idx_f)
    rh_s = _interp_array_time(rh_3d, idx_f)
    hp_idx = np.clip(np.round(idx_f).astype(int), 0, T - 1)

    upper_errs_deg: List[float] = []
    forearm_errs_deg: List[float] = []
    palm_errs_deg: List[float] = []
    finger_dir_errs_deg: List[float] = []
    pos_fidelities: List[float] = []
    finger_fidelities: List[float] = []
    angle_fidelities: List[float] = []

    for s_idx, u in enumerate(eval_ts):
        sampled = sample_clip_slerp(clip, u, smoothstep=False)
        if sampled is None:
            continue
        p = pose_s[s_idx]

        arm_specs = [("rightArm", 1, 12, 14, 16, rh_s[s_idx], bool(hp[hp_idx[s_idx], 1]))]
        if sampled.get("leftArm") is not None:
            arm_specs.append(("leftArm", -1, 11, 13, 15, lh_s[s_idx], bool(hp[hp_idx[s_idx], 0])))

        for arm_field, side, sh_i, el_i, wr_i, hand_pts, hand_flag in arm_specs:
            arm_frame = sampled.get(arm_field)
            if arm_frame is None:
                continue

            sh = p[sh_i]
            el = p[el_i]
            wr = p[wr_i]
            l_upper = float(np.linalg.norm(el - sh))
            l_lower = float(np.linalg.norm(wr - el))
            if l_upper < 1e-4 or l_lower < 1e-4:
                continue

            u_human = (el - sh) / l_upper
            f_human = (wr - el) / l_lower
            fk = arm_fk_unclamped(arm_frame)

            u_err = _angle_deg(u_human, fk["upper_dir"])
            f_err = _angle_deg(f_human, fk["forearm_dir"])
            upper_errs_deg.append(u_err)
            forearm_errs_deg.append(f_err)

            # Reconstruct 3D wrist position relative to shoulder using human bone lengths
            wr_human_rel = wr - sh
            wr_robot_rel = l_upper * fk["upper_dir"] + l_lower * fk["forearm_dir"]
            reach = max(l_upper + l_lower, 1e-4)
            pos_err_ratio = float(np.linalg.norm(wr_robot_rel - wr_human_rel)) / reach
            pos_fidelities.append(max(0.0, 1.0 - pos_err_ratio))

            frame_angle_sims = [max(0.0, 1.0 - u_err / 180.0), max(0.0, 1.0 - f_err / 180.0)]

            hand_valid = hand_flag and float(np.max(np.abs(hand_pts))) > 1e-5
            if hand_valid:
                palm_h = compute_palm_normal(hand_pts, side=side)
                palm_err = _angle_deg(palm_h, fk["palm_normal"])
                palm_errs_deg.append(palm_err)

                v_finger_h = _safe_unit(hand_pts[9] - hand_pts[0], REST_BONE_AXIS)
                fdir_err = _angle_deg(v_finger_h, fk["finger_dir"])
                finger_dir_errs_deg.append(fdir_err)

                frame_angle_sims.append(max(0.0, 1.0 - palm_err / 180.0))
                frame_angle_sims.append(max(0.0, 1.0 - fdir_err / 180.0))

                curls_h, _, _ = compute_finger_curls_and_spread(hand_pts)
                curls_r = np.asarray(arm_frame["fingers"], dtype=np.float64)
                curl_mae = float(np.mean(np.abs(curls_r - np.asarray(curls_h, dtype=np.float64))))
                finger_fidelities.append(max(0.0, 1.0 - curl_mae))

            angle_fidelities.append(float(np.mean(frame_angle_sims)))

    angle_fid_pct = float(np.mean(angle_fidelities) * 100.0) if angle_fidelities else 0.0
    pos_fid_pct = float(np.mean(pos_fidelities) * 100.0) if pos_fidelities else 0.0
    finger_fid_pct = float(np.mean(finger_fidelities) * 100.0) if finger_fidelities else None

    if finger_fid_pct is not None:
        overall_fid_pct = 0.40 * angle_fid_pct + 0.30 * pos_fid_pct + 0.30 * finger_fid_pct
    else:
        overall_fid_pct = 0.55 * angle_fid_pct + 0.45 * pos_fid_pct

    hemisphere_flips = _count_hemisphere_flips(clip)

    return {
        "sign_key": sign_key,
        "samples_evaluated": len(pos_fidelities),
        "hand_samples_evaluated": len(finger_fidelities),
        "mean_upper_arm_err_deg": round(float(np.mean(upper_errs_deg)), 3) if upper_errs_deg else 0.0,
        "mean_forearm_err_deg": round(float(np.mean(forearm_errs_deg)), 3) if forearm_errs_deg else 0.0,
        "mean_palm_normal_err_deg": round(float(np.mean(palm_errs_deg)), 3) if palm_errs_deg else None,
        "mean_hand_dir_err_deg": round(float(np.mean(finger_dir_errs_deg)), 3) if finger_dir_errs_deg else None,
        "angle_fidelity_pct": round(angle_fid_pct, 2),
        "position_fidelity_pct": round(pos_fid_pct, 2),
        "finger_fidelity_pct": round(finger_fid_pct, 2) if finger_fid_pct is not None else None,
        "overall_fidelity_pct": round(overall_fid_pct, 2),
        "hemisphere_flips": hemisphere_flips,
        "passed_q6_90pct": bool(overall_fid_pct >= 90.0 and angle_fid_pct >= 90.0 and pos_fid_pct >= 90.0),
    }


def summarize_q6_results(per_sign_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Aggregate per-sign Q6 round-trip metrics into a concise auditable summary."""
    if not per_sign_results:
        return {
            "signs_verified": 0,
            "passed_q6_90pct_count": 0,
            "passed_q6_90pct_rate": 0.0,
            "mean_angle_fidelity_pct": 0.0,
            "mean_position_fidelity_pct": 0.0,
            "mean_finger_fidelity_pct": 0.0,
            "mean_overall_fidelity_pct": 0.0,
            "mean_upper_arm_err_deg": 0.0,
            "mean_forearm_err_deg": 0.0,
            "mean_palm_normal_err_deg": 0.0,
            "total_hemisphere_flips": 0,
            "passed": False,
        }

    angle_vals = [r["angle_fidelity_pct"] for r in per_sign_results]
    pos_vals = [r["position_fidelity_pct"] for r in per_sign_results]
    finger_vals = [r["finger_fidelity_pct"] for r in per_sign_results if r["finger_fidelity_pct"] is not None]
    overall_vals = [r["overall_fidelity_pct"] for r in per_sign_results]
    upper_vals = [r["mean_upper_arm_err_deg"] for r in per_sign_results]
    forearm_vals = [r["mean_forearm_err_deg"] for r in per_sign_results]
    palm_vals = [r["mean_palm_normal_err_deg"] for r in per_sign_results if r["mean_palm_normal_err_deg"] is not None]
    passed_cnt = sum(1 for r in per_sign_results if r["passed_q6_90pct"])
    total_flips = sum(int(r["hemisphere_flips"]) for r in per_sign_results)

    mean_angle = float(np.mean(angle_vals))
    mean_pos = float(np.mean(pos_vals))
    mean_finger = float(np.mean(finger_vals)) if finger_vals else 0.0
    mean_overall = float(np.mean(overall_vals))

    return {
        "signs_verified": len(per_sign_results),
        "passed_q6_90pct_count": passed_cnt,
        "passed_q6_90pct_rate": round(passed_cnt / len(per_sign_results) * 100.0, 2),
        "mean_angle_fidelity_pct": round(mean_angle, 2),
        "mean_position_fidelity_pct": round(mean_pos, 2),
        "mean_finger_fidelity_pct": round(mean_finger, 2),
        "mean_overall_fidelity_pct": round(mean_overall, 2),
        "mean_upper_arm_err_deg": round(float(np.mean(upper_vals)), 3),
        "mean_forearm_err_deg": round(float(np.mean(forearm_vals)), 3),
        "mean_palm_normal_err_deg": round(float(np.mean(palm_vals)), 3) if palm_vals else 0.0,
        "total_hemisphere_flips": total_flips,
        "passed": bool(mean_overall >= 90.0 and mean_angle >= 90.0 and mean_pos >= 90.0),
    }
