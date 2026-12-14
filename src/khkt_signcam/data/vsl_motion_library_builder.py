"""
VSL 3D Motion Library & Lesson Template Builder (Phase 2).

Façade & CLI preserving 100% of public and test-imported symbols.
Implementation is modularized under `src.khkt_signcam.data.motion_builder`:
  - `constants`: ROM bounds, coordinate constants, default paths, QIPEDC mappings
  - `quaternion_math`: Pure-NumPy zero-NaN quaternion & vector helpers
  - `arm_hand_ik_solver`: Hand geometry, ROM-clamped arm IK, head/NMM extraction
  - `motion_entry_compiler`: Keyframe/template compilers and curriculum parser
  - `video_window_extractor`: Picklable video extraction worker & window helpers
  - `artifact_pipeline`: End-to-end Phase 2 batch extraction & JSON compilation
"""

from __future__ import annotations

import argparse
import json
import logging

from src.khkt_signcam.data.motion_builder.arm_hand_ik_solver import (
    compute_finger_curls_and_spread,
    compute_palm_normal,
    extract_head_and_nmm,
    solve_arm_pose_3d,
)
from src.khkt_signcam.data.motion_builder.artifact_pipeline import (
    build_phase2_3d_artifacts,
)
from src.khkt_signcam.data.motion_builder.constants import (
    COORD_SYSTEM,
    DEFAULT_CAPTIONS_JSON,
    DEFAULT_CORPUS_LESSONS_JS,
    DEFAULT_INTERIM_3D_DIR,
    DEFAULT_LOCAL_VIDEO_DIR,
    DEFAULT_MODELS_DIR,
    DEFAULT_MOTION_LIB_OUT,
    DEFAULT_QIPEDC_DIR,
    DEFAULT_REPORT_OUT,
    DEFAULT_TEMPLATES_OUT,
    ELBOW_X_MAX,
    ELBOW_X_MIN,
    FOREARM_TWIST_MAX,
    FOREARM_TWIST_MIN,
    MOTION_LIBRARY_VERSION,
    QIPEDC_LABEL_VI,
    QIPEDC_SLUG_TO_POSE_KEY,
    REST_BONE_AXIS,
    WRIST_X_MAX,
    WRIST_X_MIN,
    WRIST_Z_MAX,
    WRIST_Z_MIN,
)
from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (
    _interp_array_time,
    _resample_indices,
    compile_lesson_template_entry,
    compile_sign_motion_entry,
    parse_corpus_lessons_mapping,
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
    quat_normalize,
    quat_rotate_vec,
)
from src.khkt_signcam.data.motion_builder.video_window_extractor import (
    _extract_single_video_worker,
    _slice_window_by_time,
    _trim_active_subwindow,
)

logger = logging.getLogger(__name__)

__all__ = [
    "MOTION_LIBRARY_VERSION",
    "COORD_SYSTEM",
    "REST_BONE_AXIS",
    "ELBOW_X_MIN",
    "ELBOW_X_MAX",
    "FOREARM_TWIST_MIN",
    "FOREARM_TWIST_MAX",
    "WRIST_X_MIN",
    "WRIST_X_MAX",
    "WRIST_Z_MIN",
    "WRIST_Z_MAX",
    "DEFAULT_LOCAL_VIDEO_DIR",
    "DEFAULT_CAPTIONS_JSON",
    "DEFAULT_CORPUS_LESSONS_JS",
    "DEFAULT_QIPEDC_DIR",
    "DEFAULT_INTERIM_3D_DIR",
    "DEFAULT_MODELS_DIR",
    "DEFAULT_MOTION_LIB_OUT",
    "DEFAULT_TEMPLATES_OUT",
    "DEFAULT_REPORT_OUT",
    "QIPEDC_SLUG_TO_POSE_KEY",
    "QIPEDC_LABEL_VI",
    "quat_normalize",
    "quat_mul",
    "quat_conj",
    "quat_rotate_vec",
    "quat_from_axis_angle",
    "quat_from_two_vectors",
    "compute_finger_curls_and_spread",
    "compute_palm_normal",
    "solve_arm_pose_3d",
    "extract_head_and_nmm",
    "compile_sign_motion_entry",
    "compile_lesson_template_entry",
    "parse_corpus_lessons_mapping",
    "build_phase2_3d_artifacts",
    "main",
    "_safe_unit",
    "_round_quat_unit",
    "_r3",
    "_joint_bend_rad",
    "_resample_indices",
    "_interp_array_time",
    "_extract_single_video_worker",
    "_slice_window_by_time",
    "_trim_active_subwindow",
]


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
