"""
s07_robot_compile — 3D Robot Kinematics Compiler, Gate 4 Validator & Q6 Round-Trip Verifier.

Compiles verified 3D human sign landmarks into unit-quaternion SLERP keyframes for
ThreeAvatarRenderer (3D Robot teaching & sign performance), validates biomechanical
Gate 4 invariants (0 NaN, 0 ROM violations, 0 wrist clips, palm +Z), and verifies
Q6 round-trip angle/position/finger fidelity >= 90% against source human landmarks.
"""

from src.khkt_signcam.pipeline.s07_robot_compile.forward_kinematics import (
    BIOMECH_LIMITS,
    ELBOW_OFFSET,
    REST_BONE_AXIS,
    REST_PALM_NORMAL,
    ROOT_POS,
    ROOT_SCALE,
    TORSO_POS,
    WRIST_OFFSET,
    arm_fk_unclamped,
    enforce_arm_constraints_fk,
    euler_xyz_to_quat,
    quat_slerp,
    quat_to_euler_xyz,
    sample_clip_slerp,
    soft_clamp,
)
from src.khkt_signcam.pipeline.s07_robot_compile.gate4_validator import (
    validate_arm_keyframe,
    validate_motion_clip_gate4,
    validate_motion_library_gate4,
)
from src.khkt_signcam.pipeline.s07_robot_compile.q6_roundtrip_verifier import (
    enforce_quaternion_hemisphere_continuity,
    evaluate_clip_roundtrip_q6,
    summarize_q6_results,
)
from src.khkt_signcam.pipeline.s07_robot_compile.robot_compiler import (
    compile_verified_window_to_robot_clip,
    load_verified_3d_windows,
    reconstruct_3d_window_from_observer_162,
    run_s07_robot_compile_pipeline,
)

__all__ = [
    "BIOMECH_LIMITS",
    "ELBOW_OFFSET",
    "REST_BONE_AXIS",
    "REST_PALM_NORMAL",
    "ROOT_POS",
    "ROOT_SCALE",
    "TORSO_POS",
    "WRIST_OFFSET",
    "arm_fk_unclamped",
    "compile_verified_window_to_robot_clip",
    "enforce_arm_constraints_fk",
    "enforce_quaternion_hemisphere_continuity",
    "euler_xyz_to_quat",
    "evaluate_clip_roundtrip_q6",
    "load_verified_3d_windows",
    "quat_slerp",
    "quat_to_euler_xyz",
    "run_s07_robot_compile_pipeline",
    "sample_clip_slerp",
    "soft_clamp",
    "summarize_q6_results",
    "validate_arm_keyframe",
    "validate_motion_clip_gate4",
    "validate_motion_library_gate4",
]
