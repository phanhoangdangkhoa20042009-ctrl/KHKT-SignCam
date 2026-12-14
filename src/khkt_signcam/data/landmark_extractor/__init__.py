"""
Modular subpackage for KHKT-SignCam video landmark extraction.
"""

from __future__ import annotations

from src.khkt_signcam.data.landmark_extractor.dual_video_reader import (
    extract_dual_from_video_file,
)
from src.khkt_signcam.data.landmark_extractor.feature_encoders import (
    _TIP_INDICES,
    _angle3d,
    _dist2d,
    _dist3d,
    _is_all_zero_points,
    _is_finite_point,
    build_frame_vectors,
    extract_hand_69,
    extract_nmm_16,
    extract_observer_arm_features,
    resample_sequence,
)
from src.khkt_signcam.data.landmark_extractor.quality_gate import (
    check_gate3_window_quality,
)
from src.khkt_signcam.data.landmark_extractor.record_splits import (
    FEATURE_DIM,
    NMM_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    _build_connected_group_components,
    _validate_record_ids,
    assert_split_disjointness,
    assign_video_splits,
)
from src.khkt_signcam.data.landmark_extractor.spatial_normalization import (
    _one_euro_smooth_segment,
    assign_hands_by_pose_proximity,
    normalize_3d_landmarks_chest_frame,
    smooth_3d_sequence,
)
from src.khkt_signcam.data.landmark_extractor.window_segmentation import (
    detect_active_sign_windows,
    save_dual_npz,
    save_extracted_npz,
    segment_active_sign_windows,
)

__all__ = [
    "FEATURE_DIM",
    "NMM_DIM",
    "TIME_STEPS",
    "VideoSampleRecord",
    "assert_split_disjointness",
    "assign_hands_by_pose_proximity",
    "assign_video_splits",
    "build_frame_vectors",
    "check_gate3_window_quality",
    "detect_active_sign_windows",
    "extract_dual_from_video_file",
    "extract_hand_69",
    "extract_nmm_16",
    "extract_observer_arm_features",
    "normalize_3d_landmarks_chest_frame",
    "resample_sequence",
    "save_dual_npz",
    "save_extracted_npz",
    "segment_active_sign_windows",
    "smooth_3d_sequence",
]
