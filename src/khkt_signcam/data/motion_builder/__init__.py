"""
Subpackage `motion_builder` for Phase 2 VSL 3D Motion Library & Lesson Template Builder.

Modules (strictly acyclic DAG):
- `constants`: ROM bounds, coordinate system constants, default paths, QIPEDC mappings
- `quaternion_math`: Pure-NumPy zero-NaN quaternion & vector helpers
- `arm_hand_ik_solver`: Hand curls/palm normal, Swing-Twist arm IK, head/NMM extraction
- `motion_entry_compiler`: Keyframe/template compilers and curriculum JS mapping parser
- `video_window_extractor`: Picklable video extraction worker and window slicing/trimming
- `artifact_pipeline`: End-to-end Phase 2 batch extraction and JSON artifact compiler
"""
