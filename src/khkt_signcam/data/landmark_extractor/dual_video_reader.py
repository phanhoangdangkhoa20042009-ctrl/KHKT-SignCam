"""
Dual-branch OpenCV + MediaPipe Tasks (RunningMode.VIDEO) landmark extraction.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import build_frame_vectors
from src.khkt_signcam.data.landmark_extractor.spatial_normalization import (
    assign_hands_by_pose_proximity,
    normalize_3d_landmarks_chest_frame,
    smooth_3d_sequence,
)


def extract_dual_from_video_file(
    video_path: Path,
    video_id: str,
    signer_id: str,
    label: str = "",
    models_dir: Path = Path("public/models"),
    frame_stride: int = 3,
    max_width: int = 640,
    normalize_3d: bool = True,
    smooth_3d: bool = True,
    smooth_method: str = "savgol",
) -> Dict[str, Any]:
    """
    Trích xuất KÉP từ tệp video cục bộ bằng OpenCV + MediaPipe Tasks (RunningMode.VIDEO):
    - Nhánh A (Recognition): `frames (T, 162)` + `nmm_frames (T, 16)` tương thích ngược hoàn toàn.
    - Nhánh B (3D Robot / DTW): `pose_3d (T, 33, 3)`, `left_hand_3d (T, 21, 3)`, `right_hand_3d (T, 21, 3)`,
      `pose_vis (T, 33)`, `hand_present (T, 2)`.
    Sử dụng `assign_hands_by_pose_proximity` để chống đảo tay trái/phải trên video YouTube chưa lật gương.
    """
    try:
        import cv2  # type: ignore
        import mediapipe as mp  # type: ignore
        from mediapipe.tasks import python as mp_python  # type: ignore
        from mediapipe.tasks.python import vision  # type: ignore
    except ImportError as exc:
        raise ImportError(
            "Thiếu thư viện 'opencv-python' hoặc 'mediapipe' để giải mã video. "
            "Hãy chạy bằng .venv\\Scripts\\python.exe."
        ) from exc

    stride = max(1, int(frame_stride))
    hand_opt = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "hand_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
        min_hand_detection_confidence=0.35,
        min_hand_presence_confidence=0.35,
        min_tracking_confidence=0.35,
    )
    pose_opt = vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "pose_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
        min_pose_detection_confidence=0.35,
        min_pose_presence_confidence=0.35,
        min_tracking_confidence=0.35,
    )
    face_opt = vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "face_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
        output_face_blendshapes=True,
        min_face_detection_confidence=0.35,
        min_face_presence_confidence=0.35,
        min_tracking_confidence=0.35,
    )

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Không mở được video: {video_path}")

    fps = float(cap.get(cv2.CAP_PROP_FPS))
    if not math.isfinite(fps) or fps <= 1.0:
        fps = 30.0
    total_source_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    frames_162: List[np.ndarray] = []
    frames_16: List[np.ndarray] = []
    pose_3d_list: List[np.ndarray] = []
    lh_3d_list: List[np.ndarray] = []
    rh_3d_list: List[np.ndarray] = []
    pose_vis_list: List[np.ndarray] = []
    hand_present_list: List[Tuple[bool, bool]] = []
    timestamps_sec: List[float] = []

    frame_idx = 0
    last_ts_ms = -1

    try:
        with (
            vision.HandLandmarker.create_from_options(hand_opt) as hand_det,
            vision.PoseLandmarker.create_from_options(pose_opt) as pose_det,
            vision.FaceLandmarker.create_from_options(face_opt) as face_det,
        ):
            while True:
                if frame_idx % stride != 0:
                    if not cap.grab():
                        break
                    frame_idx += 1
                    continue

                ok, bgr = cap.read()
                if not ok:
                    break

                if max_width > 0 and bgr.shape[1] > max_width:
                    scale = max_width / float(bgr.shape[1])
                    bgr = cv2.resize(
                        bgr,
                        (max_width, max(1, int(round(bgr.shape[0] * scale)))),
                        interpolation=cv2.INTER_AREA,
                    )

                rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

                sec = frame_idx / fps
                ts_ms = int(round(sec * 1000.0))
                if ts_ms <= last_ts_ms:
                    ts_ms = last_ts_ms + 1
                last_ts_ms = ts_ms

                h_res = hand_det.detect_for_video(mp_img, ts_ms)
                p_res = pose_det.detect_for_video(mp_img, ts_ms)
                f_res = face_det.detect_for_video(mp_img, ts_ms)

                pose_lms: Optional[List[List[float]]] = None
                p3_frame = np.zeros((33, 3), dtype=np.float32)
                pvis_frame = np.zeros((33,), dtype=np.float32)
                if p_res.pose_landmarks:
                    raw_pose = p_res.pose_landmarks[0]
                    pose_lms = []
                    for i, lm in enumerate(raw_pose[:33]):
                        vis = float(lm.visibility) if getattr(lm, "visibility", None) is not None else 1.0
                        if not math.isfinite(vis):
                            vis = 0.0
                        pose_lms.append([float(lm.x), float(lm.y), float(lm.z), vis])
                        p3_frame[i] = [float(lm.x), float(lm.y), float(lm.z)]
                        pvis_frame[i] = vis

                detected_hands: List[Tuple[List[List[float]], str]] = []
                if h_res.hand_landmarks:
                    handed_list = h_res.handedness if h_res.handedness else [[] for _ in h_res.hand_landmarks]
                    for lms, hd in zip(h_res.hand_landmarks, handed_list):
                        pts = [[float(lm.x), float(lm.y), float(lm.z)] for lm in lms[:21]]
                        cat = hd[0].category_name if hd else ""
                        detected_hands.append((pts, cat))

                left_hand, right_hand = assign_hands_by_pose_proximity(detected_hands, pose_lms)

                lh_frame = np.asarray(left_hand, dtype=np.float32) if left_hand is not None else np.zeros((21, 3), dtype=np.float32)
                rh_frame = np.asarray(right_hand, dtype=np.float32) if right_hand is not None else np.zeros((21, 3), dtype=np.float32)

                blendshapes = None
                if f_res.face_blendshapes:
                    blendshapes = {b.category_name: float(b.score) for b in f_res.face_blendshapes[0]}

                v162, v16 = build_frame_vectors(pose_lms, left_hand, right_hand, blendshapes)
                frames_162.append(v162)
                frames_16.append(v16)
                pose_3d_list.append(p3_frame)
                lh_3d_list.append(lh_frame)
                rh_3d_list.append(rh_frame)
                pose_vis_list.append(pvis_frame)
                hand_present_list.append((left_hand is not None, right_hand is not None))
                timestamps_sec.append(float(sec))
                frame_idx += 1
    finally:
        cap.release()

    if not frames_162:
        raise RuntimeError(f"Video không có frame hợp lệ: {video_path}")

    arr_162 = np.nan_to_num(np.stack(frames_162).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_16 = np.nan_to_num(np.stack(frames_16).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_pose = np.nan_to_num(np.stack(pose_3d_list).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_lh = np.nan_to_num(np.stack(lh_3d_list).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_rh = np.nan_to_num(np.stack(rh_3d_list).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_vis = np.nan_to_num(np.stack(pose_vis_list).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_hp = np.asarray(hand_present_list, dtype=np.bool_)
    arr_ts = np.asarray(timestamps_sec, dtype=np.float32)

    effective_fps = fps / float(stride)
    if normalize_3d:
        arr_pose, arr_lh, arr_rh = normalize_3d_landmarks_chest_frame(
            arr_pose, arr_lh, arr_rh, hand_present=arr_hp
        )
    if smooth_3d:
        pose_valid = np.any(np.abs(arr_pose) > 1e-9, axis=(1, 2))
        arr_pose = smooth_3d_sequence(arr_pose, present_mask=pose_valid, method=smooth_method, fps=effective_fps)
        arr_lh = smooth_3d_sequence(arr_lh, present_mask=arr_hp[:, 0], method=smooth_method, fps=effective_fps)
        arr_rh = smooth_3d_sequence(arr_rh, present_mask=arr_hp[:, 1], method=smooth_method, fps=effective_fps)

    actual_source_frames = max(total_source_frames, frame_idx)
    return {
        "video_id": video_id,
        "signer_id": signer_id,
        "label": label,
        "frames": arr_162,
        "nmm_frames": arr_16,
        "pose_3d": arr_pose,
        "left_hand_3d": arr_lh,
        "right_hand_3d": arr_rh,
        "pose_vis": arr_vis,
        "hand_present": arr_hp,
        "timestamps_sec": arr_ts,
        "fps": float(fps),
        "effective_fps": float(effective_fps),
        "frame_stride": int(stride),
        "total_source_frames": int(actual_source_frames),
        "extracted_frames": int(arr_162.shape[0]),
        "duration_sec": round(actual_source_frames / max(1.0, fps), 2),
    }
