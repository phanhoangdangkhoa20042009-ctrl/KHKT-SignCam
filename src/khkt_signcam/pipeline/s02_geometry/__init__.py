"""Stage 02: High-precision 3D hand/arm geometry, angles, quaternions & POV projections."""

from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    FINGER_FLEXION_TRIPLETS,
    FINGER_SPREAD_PAIRS,
    GEOMETRY_FEATURE_SCHEMA,
    canonicalize_single_left_hand_3d,
    compute_finger_flexion_angles_15,
    compute_finger_spread_angles_4,
    compute_hand_orientation,
    compute_palm_normal,
    extract_geometry_from_3d,
    extract_geometry_from_observer_162,
    extract_ov5647_multiview_pov,
    extract_static_pose_descriptor,
    mirror_hand_3d_x,
    mirror_observer_162_single_left,
    reconstruct_arm_and_hands_from_162,
    rotation_matrix_to_quaternion_xyzw,
    rotation_matrix_to_rpy,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    apply_user_pose_variance_162,
    generate_multi_angle_views_162,
    rotate_observer_162_camera_3d,
)

__all__ = [
    "FINGER_FLEXION_TRIPLETS",
    "FINGER_SPREAD_PAIRS",
    "GEOMETRY_FEATURE_SCHEMA",
    "apply_user_pose_variance_162",
    "canonicalize_single_left_hand_3d",
    "compute_finger_flexion_angles_15",
    "compute_finger_spread_angles_4",
    "compute_hand_orientation",
    "compute_palm_normal",
    "extract_geometry_from_3d",
    "extract_geometry_from_observer_162",
    "extract_ov5647_multiview_pov",
    "extract_static_pose_descriptor",
    "generate_multi_angle_views_162",
    "mirror_hand_3d_x",
    "mirror_observer_162_single_left",
    "reconstruct_arm_and_hands_from_162",
    "rotate_observer_162_camera_3d",
    "rotation_matrix_to_quaternion_xyzw",
    "rotation_matrix_to_rpy",
]
