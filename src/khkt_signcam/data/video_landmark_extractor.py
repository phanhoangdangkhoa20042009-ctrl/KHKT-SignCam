"""
Video Landmark Extractor (MediaPipe Tasks: Hand + Pose + Face NMM)
Trích xuất chuỗi đặc trưng (T, 162) khớp Observer layout và (T, 16) NMM
từ video VSL công khai hoặc file MP4 cục bộ, chia tập train/val/test theo video_id/signer_id
để đảm bảo Zero Data Leakage.

Façade module preserving 100% of public and internal symbols while delegating
implementation to `src.khkt_signcam.data.landmark_extractor.*`.
"""

from __future__ import annotations

from pathlib import Path
from typing import List, Tuple

import numpy as np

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
    "_build_connected_group_components",
    "_validate_record_ids",
    "assert_split_disjointness",
    "assign_hands_by_pose_proximity",
    "assign_video_splits",
    "build_frame_vectors",
    "check_gate3_window_quality",
    "detect_active_sign_windows",
    "extract_active_segments_from_video_file",
    "extract_dual_from_video_file",
    "extract_from_video_file",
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


def extract_from_video_file(
    video_path: Path,
    video_id: str,
    signer_id: str,
    label: str,
    models_dir: Path = Path("public/models"),
) -> VideoSampleRecord:
    """
    Trích xuất trực tiếp từ video MP4 bằng OpenCV + MediaPipe Tasks cục bộ.
    Yêu cầu cài đặt `opencv-python` và `mediapipe` trong môi trường Python.
    """
    try:
        import cv2  # type: ignore
        import mediapipe as mp  # type: ignore
        from mediapipe.tasks import python as mp_python  # type: ignore
        from mediapipe.tasks.python import vision  # type: ignore
    except ImportError as exc:
        raise ImportError(
            "Thiếu thư viện 'opencv-python' hoặc 'mediapipe' để giải mã video MP4. "
            "Hãy xin phép cài đặt vào .venv trước khi chạy trên video thật."
        ) from exc

    hand_opt = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "hand_landmarker.task")),
        num_hands=2,
    )
    pose_opt = vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "pose_landmarker.task")),
    )
    face_opt = vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "face_landmarker.task")),
        output_face_blendshapes=True,
    )

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Không mở được video: {video_path}")

    frames_162: List[np.ndarray] = []
    frames_16: List[np.ndarray] = []

    try:
        with (
            vision.HandLandmarker.create_from_options(hand_opt) as hand_det,
            vision.PoseLandmarker.create_from_options(pose_opt) as pose_det,
            vision.FaceLandmarker.create_from_options(face_opt) as face_det,
        ):
            while True:
                ok, bgr = cap.read()
                if not ok:
                    break
                rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

                h_res = hand_det.detect(mp_img)
                p_res = pose_det.detect(mp_img)
                f_res = face_det.detect(mp_img)

                pose_lms = None
                if p_res.pose_landmarks:
                    pose_lms = [
                        [lm.x, lm.y, lm.z, lm.visibility]
                        if getattr(lm, "visibility", None) is not None
                        else [lm.x, lm.y, lm.z]
                        for lm in p_res.pose_landmarks[0]
                    ]

                detected_hands: List[Tuple[List[List[float]], str]] = []
                if h_res.hand_landmarks:
                    handed_list = h_res.handedness if h_res.handedness else [[] for _ in h_res.hand_landmarks]
                    for lms, hd in zip(h_res.hand_landmarks, handed_list):
                        pts = [[lm.x, lm.y, lm.z] for lm in lms]
                        cat = hd[0].category_name if hd else ""
                        detected_hands.append((pts, cat))
                left_hand, right_hand = assign_hands_by_pose_proximity(detected_hands, pose_lms)

                blendshapes = None
                if f_res.face_blendshapes:
                    blendshapes = {b.category_name: b.score for b in f_res.face_blendshapes[0]}

                v162, v16 = build_frame_vectors(pose_lms, left_hand, right_hand, blendshapes)
                frames_162.append(v162)
                frames_16.append(v16)
    finally:
        cap.release()

    if not frames_162:
        raise RuntimeError(f"Video không có frame hợp lệ: {video_path}")

    return VideoSampleRecord(
        video_id=video_id,
        signer_id=signer_id,
        label=label,
        frames=np.stack(frames_162),
        nmm_frames=np.stack(frames_16),
    )


def extract_active_segments_from_video_file(
    video_path: Path,
    video_id: str,
    signer_id: str,
    label: str,
    models_dir: Path = Path("public/models"),
    min_frames: int = 8,
    max_gap_frames: int = 5,
    motion_threshold: float = 0.012,
    padding_frames: int = 3,
    fallback_on_empty: bool = False,
) -> List[VideoSampleRecord]:
    """
    Trích xuất video MP4 và tự động cắt thành các Active Sign Windows.
    Giữ nguyên video_id và signer_id cho mọi đoạn cắt để đảm bảo Zero Data Leakage.
    """
    raw = extract_from_video_file(
        video_path=video_path,
        video_id=video_id,
        signer_id=signer_id,
        label=label,
        models_dir=models_dir,
    )
    segments = segment_active_sign_windows(
        raw.frames,
        raw.nmm_frames,
        min_frames=min_frames,
        max_gap_frames=max_gap_frames,
        motion_threshold=motion_threshold,
        padding_frames=padding_frames,
    )
    if not segments:
        has_hands = bool((raw.frames[:, 88] > 0.5).any() or (raw.frames[:, 157] > 0.5).any())
        if has_hands or fallback_on_empty:
            return [raw]
        return []

    out: List[VideoSampleRecord] = []
    for _s, _e, seg_162, seg_16 in segments:
        out.append(
            VideoSampleRecord(
                video_id=video_id,
                signer_id=signer_id,
                label=label,
                frames=seg_162,
                nmm_frames=seg_16 if seg_16 is not None else np.zeros((len(seg_162), NMM_DIM), dtype=np.float32),
            )
        )
    return out
