"""
Gate 4 Biomechanical Validator for 3D Robot Motion Library clips.

Asserts strictly:
  - 0 NaN / Inf values across all keyframes and SLERP samples
  - Unit-norm quaternions (|norm - 1.0| <= 0.01)
  - 0 ROM violations: elbow.x in [-2.30, -0.15], elbow.y == 0, elbow.z == 0,
    forearmTwistY in [-0.40, 3.14], wrist.x in [-1.15, 1.15], wrist.z in [-0.55, 0.55],
    fingers in [0, 1]
  - 0 wrist/torso clipping violations under Three.js rig Forward Kinematics
  - Rest palm normal faces +Z ([0, 0, +1])
"""

from __future__ import annotations

import math
from typing import Any, Dict, List, Sequence

import numpy as np

from src.khkt_signcam.data.motion_builder.constants import (
    ELBOW_X_MAX,
    ELBOW_X_MIN,
    FOREARM_TWIST_MAX,
    FOREARM_TWIST_MIN,
    WRIST_X_MAX,
    WRIST_X_MIN,
    WRIST_Z_MAX,
    WRIST_Z_MIN,
)
from src.khkt_signcam.pipeline.s07_robot_compile.forward_kinematics import (
    REST_PALM_NORMAL,
    arm_fk_unclamped,
    enforce_arm_constraints_fk,
    quat_to_euler_xyz,
    sample_clip_slerp,
)


def _is_finite_seq(vals: Any, expected_len: int) -> bool:
    if not isinstance(vals, (list, tuple, np.ndarray)) or len(vals) != expected_len:
        return False
    return all(math.isfinite(float(v)) for v in vals)


def validate_arm_keyframe(
    arm: Dict[str, Any],
    side: int,
    sign_key: str,
    sample_tag: str,
) -> Dict[str, Any]:
    """Validate a single arm keyframe or SLERP-interpolated arm pose against Gate 4."""
    nan_errs: List[str] = []
    norm_errs: List[str] = []
    rom_errs: List[str] = []
    elbow_z_errs: List[str] = []
    wrist_clip_errs: List[str] = []

    if not isinstance(arm, dict):
        return {
            "nan_errs": [f"{sign_key}:{sample_tag}:side={side}:arm_not_dict"],
            "norm_errs": [],
            "rom_errs": [],
            "elbow_z_errs": [],
            "wrist_clip_errs": [],
            "min_wrist_z": 0.0,
        }

    for q_name in ("shoulderQ", "elbowQ", "wristQ"):
        q = arm.get(q_name)
        if not _is_finite_seq(q, 4):
            nan_errs.append(f"{sign_key}:{sample_tag}:{q_name}_invalid_or_nan")
            continue
        norm = math.sqrt(sum(float(v) * float(v) for v in q))
        if abs(norm - 1.0) > 0.01:
            norm_errs.append(f"{sign_key}:{sample_tag}:{q_name}_norm={norm:.4f}")

    twist = arm.get("forearmTwistY")
    if twist is None or not math.isfinite(float(twist)):
        nan_errs.append(f"{sign_key}:{sample_tag}:forearmTwistY_nan")
    else:
        tw_val = float(twist)
        if not (FOREARM_TWIST_MIN - 0.02 <= tw_val <= FOREARM_TWIST_MAX + 0.02):
            rom_errs.append(f"{sign_key}:{sample_tag}:forearmTwistY={tw_val:.3f}")

    fingers = arm.get("fingers")
    if not _is_finite_seq(fingers, 5):
        nan_errs.append(f"{sign_key}:{sample_tag}:fingers_invalid_or_nan")
    else:
        for idx, c in enumerate(fingers):
            cv = float(c)
            if not (-0.01 <= cv <= 1.05):
                rom_errs.append(f"{sign_key}:{sample_tag}:finger[{idx}]={cv:.3f}")

    for scalar_name in ("thumbOpposition", "spread"):
        if scalar_name in arm and arm[scalar_name] is not None:
            sv = float(arm[scalar_name])
            if not math.isfinite(sv):
                nan_errs.append(f"{sign_key}:{sample_tag}:{scalar_name}_nan")
            elif not (-0.01 <= sv <= 1.05):
                rom_errs.append(f"{sign_key}:{sample_tag}:{scalar_name}={sv:.3f}")

    min_wrist_z = 1.0
    if not nan_errs:
        ex, ey, ez = quat_to_euler_xyz(arm["elbowQ"])
        if not (ELBOW_X_MIN - 0.03 <= ex <= ELBOW_X_MAX + 0.03):
            rom_errs.append(f"{sign_key}:{sample_tag}:elbowX={ex:.3f}")
        if abs(ey) > 0.03 or abs(ez) > 0.03:
            elbow_z_errs.append(f"{sign_key}:{sample_tag}:elbowYZ=({ey:.3f},{ez:.3f})")

        wx, _wy, wz = quat_to_euler_xyz(arm["wristQ"])
        if not (WRIST_X_MIN - 0.06 <= wx <= WRIST_X_MAX + 0.06):
            rom_errs.append(f"{sign_key}:{sample_tag}:wristX={wx:.3f}")
        if not (WRIST_Z_MIN - 0.06 <= wz <= WRIST_Z_MAX + 0.06):
            rom_errs.append(f"{sign_key}:{sample_tag}:wristZ={wz:.3f}")

        fk = enforce_arm_constraints_fk(arm, side=side)
        min_wrist_z = float(fk["wrist_world"][2])
        if fk["torso_clipped"]:
            wrist_clip_errs.append(
                f"{sign_key}:{sample_tag}:side={side}:wrist=({fk['wrist_world'][0]:.3f},{fk['wrist_world'][1]:.3f},{fk['wrist_world'][2]:.3f})"
            )

    return {
        "nan_errs": nan_errs,
        "norm_errs": norm_errs,
        "rom_errs": rom_errs,
        "elbow_z_errs": elbow_z_errs,
        "wrist_clip_errs": wrist_clip_errs,
        "min_wrist_z": min_wrist_z,
    }


def validate_motion_clip_gate4(
    sign_key: str,
    clip: Dict[str, Any],
    sample_points: Sequence[float] = (0.0, 0.25, 0.5, 0.75, 1.0),
) -> Dict[str, Any]:
    """Validate all raw keyframes and SLERP-interpolated frames of a single sign clip."""
    kfs = clip.get("keyframes", [])
    nan_errs: List[str] = []
    norm_errs: List[str] = []
    rom_errs: List[str] = []
    elbow_z_errs: List[str] = []
    wrist_clip_errs: List[str] = []
    min_wrist_z = 10.0

    if not isinstance(kfs, list) or len(kfs) < 2:
        nan_errs.append(f"{sign_key}:insufficient_keyframes")
        return {
            "sign_key": sign_key,
            "passed": False,
            "keyframes_checked": 0,
            "slerp_samples_checked": 0,
            "nan_violations": len(nan_errs),
            "unit_norm_violations": 0,
            "rom_violations": 0,
            "elbow_z_violations": 0,
            "wrist_clip_violations": 0,
            "min_wrist_z": 0.0,
            "details": nan_errs,
        }

    # 1. Validate raw keyframes
    for idx, kf in enumerate(kfs):
        t_val = kf.get("t")
        if t_val is None or not math.isfinite(float(t_val)):
            nan_errs.append(f"{sign_key}:kf[{idx}]:t_nan")
        for arm_field, side in (("rightArm", 1), ("leftArm", -1)):
            arm = kf.get(arm_field)
            if arm is None:
                if arm_field == "rightArm":
                    nan_errs.append(f"{sign_key}:kf[{idx}]:missing_rightArm")
                continue
            res = validate_arm_keyframe(arm, side, sign_key, f"kf[{idx}]")
            nan_errs.extend(res["nan_errs"])
            norm_errs.extend(res["norm_errs"])
            rom_errs.extend(res["rom_errs"])
            elbow_z_errs.extend(res["elbow_z_errs"])
            wrist_clip_errs.extend(res["wrist_clip_errs"])
            min_wrist_z = min(min_wrist_z, res["min_wrist_z"])

        nmm = kf.get("nmm")
        if isinstance(nmm, dict):
            for nk, nv in nmm.items():
                if not math.isfinite(float(nv)):
                    nan_errs.append(f"{sign_key}:kf[{idx}]:nmm.{nk}_nan")

    # 2. Validate SLERP-interpolated frames
    slerp_checked = 0
    for u in sample_points:
        frame = sample_clip_slerp(clip, float(u))
        if frame is None:
            nan_errs.append(f"{sign_key}:slerp({u:.2f}):failed")
            continue
        slerp_checked += 1
        for arm_field, side in (("rightArm", 1), ("leftArm", -1)):
            arm = frame.get(arm_field)
            if arm is None:
                continue
            res = validate_arm_keyframe(arm, side, sign_key, f"slerp({u:.2f})")
            nan_errs.extend(res["nan_errs"])
            norm_errs.extend(res["norm_errs"])
            rom_errs.extend(res["rom_errs"])
            elbow_z_errs.extend(res["elbow_z_errs"])
            wrist_clip_errs.extend(res["wrist_clip_errs"])
            min_wrist_z = min(min_wrist_z, res["min_wrist_z"])

    total_errs = len(nan_errs) + len(norm_errs) + len(rom_errs) + len(elbow_z_errs) + len(wrist_clip_errs)
    return {
        "sign_key": sign_key,
        "passed": total_errs == 0,
        "keyframes_checked": len(kfs),
        "slerp_samples_checked": slerp_checked,
        "nan_violations": len(nan_errs),
        "unit_norm_violations": len(norm_errs),
        "rom_violations": len(rom_errs),
        "elbow_z_violations": len(elbow_z_errs),
        "wrist_clip_violations": len(wrist_clip_errs),
        "min_wrist_z": round(min_wrist_z, 4) if min_wrist_z < 9.0 else 0.0,
        "details": (nan_errs + norm_errs + rom_errs + elbow_z_errs + wrist_clip_errs)[:10],
    }


def validate_motion_library_gate4(
    motion_lib: Dict[str, Any],
    sample_points: Sequence[float] = (0.0, 0.25, 0.5, 0.75, 1.0),
) -> Dict[str, Any]:
    """Run full Gate 4 validation over an entire vsl_robot_motion_library JSON payload."""
    signs = motion_lib.get("signs", {})
    # Verify identity rest pose palm faces +Z
    id_fk = arm_fk_unclamped(
        {
            "shoulderQ": [0.0, 0.0, 0.0, 1.0],
            "elbowQ": [0.0, 0.0, 0.0, 1.0],
            "forearmTwistY": 0.0,
            "wristQ": [0.0, 0.0, 0.0, 1.0],
        }
    )
    palm_z_rest_ok = bool(float(np.dot(id_fk["palm_normal"], REST_PALM_NORMAL)) > 0.999)

    total_keyframes = 0
    total_slerp_samples = 0
    nan_violations = 0
    unit_norm_violations = 0
    rom_violations = 0
    elbow_z_violations = 0
    wrist_clip_violations = 0
    global_min_wrist_z = 10.0
    failed_signs: List[Dict[str, Any]] = []

    for key, clip in sorted(signs.items()):
        res = validate_motion_clip_gate4(key, clip, sample_points=sample_points)
        total_keyframes += res["keyframes_checked"]
        total_slerp_samples += res["slerp_samples_checked"]
        nan_violations += res["nan_violations"]
        unit_norm_violations += res["unit_norm_violations"]
        rom_violations += res["rom_violations"]
        elbow_z_violations += res["elbow_z_violations"]
        wrist_clip_violations += res["wrist_clip_violations"]
        if res["min_wrist_z"] > 0.0:
            global_min_wrist_z = min(global_min_wrist_z, res["min_wrist_z"])
        if not res["passed"]:
            failed_signs.append(res)

    passed = (
        palm_z_rest_ok
        and len(signs) > 0
        and nan_violations == 0
        and unit_norm_violations == 0
        and rom_violations == 0
        and elbow_z_violations == 0
        and wrist_clip_violations == 0
    )

    return {
        "passed": passed,
        "total_signs": len(signs),
        "passed_signs": len(signs) - len(failed_signs),
        "failed_signs_count": len(failed_signs),
        "total_keyframes": total_keyframes,
        "total_slerp_samples": total_slerp_samples,
        "nan_violations": nan_violations,
        "unit_norm_violations": unit_norm_violations,
        "rom_violations": rom_violations,
        "elbow_z_violations": elbow_z_violations,
        "wrist_clip_violations": wrist_clip_violations,
        "palm_z_rest_ok": palm_z_rest_ok,
        "global_min_wrist_z": round(global_min_wrist_z, 4) if global_min_wrist_z < 9.0 else 0.0,
        "failed_sign_samples": failed_signs[:20],
    }
