"""
Trích xuất MediaPipe Hand+Pose+Face và lưu/đọc cache .npz cho video VSL cục bộ.
"""

from __future__ import annotations

import json
import logging
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Tuple

import numpy as np

from src.khkt_signcam.data.dataset_builder.local_video_manifest import (
    DEFAULT_INTERIM_CACHE_DIR,
    DEFAULT_LOCAL_VIDEO_DIR,
    build_local_video_manifest,
)
from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    NMM_DIM,
    build_frame_vectors,
    segment_active_sign_windows,
)

logger = logging.getLogger(__name__)


def extract_or_load_cached_video_landmarks(
    video_path: Path,
    cache_path: Path,
    models_dir: Path = Path("public/models"),
    frame_stride: int = 3,
    max_width: int = 640,
) -> Tuple[np.ndarray, np.ndarray, Dict[str, Any]]:
    """
    Trích xuất MediaPipe Hand+Pose+Face (RunningMode.VIDEO) thành (T, 162) & (T, 16) float32
    với 0 NaN/Inf và lưu cache tại `cache_path`. Nếu cache đã hợp lệ thì đọc trực tiếp.
    """
    import cv2  # type: ignore

    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise RuntimeError(f"Không mở được video: {video_path}")
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
    if not np.isfinite(fps) or fps <= 0.0:
        fps = 30.0
    total_source_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)

    if cache_path.exists():
        try:
            with np.load(cache_path) as cached:
                frames = np.asarray(cached["frames"], dtype=np.float32)
                nmm_frames = np.asarray(cached["nmm_frames"], dtype=np.float32)
                cached_stride = int(cached["frame_stride"]) if "frame_stride" in cached else frame_stride
                cached_src = int(cached["total_source_frames"]) if "total_source_frames" in cached else total_source_frames
                cached_fps = float(cached["fps"]) if "fps" in cached else fps
            if (
                frames.ndim == 2
                and frames.shape[1] == FEATURE_DIM
                and frames.shape[0] > 0
                and nmm_frames.shape == (frames.shape[0], NMM_DIM)
                and np.all(np.isfinite(frames))
                and np.all(np.isfinite(nmm_frames))
            ):
                cap.release()
                return frames, nmm_frames, {
                    "fps": cached_fps,
                    "effective_fps": cached_fps / max(1, cached_stride),
                    "frame_stride": cached_stride,
                    "total_source_frames": cached_src,
                    "extracted_frames": int(frames.shape[0]),
                    "duration_sec": round(cached_src / max(1.0, cached_fps), 2),
                    "width": width,
                    "height": height,
                    "from_cache": True,
                }
        except Exception as exc:
            logger.warning("Cache hỏng %s (%s), sẽ trích xuất lại.", cache_path, exc)

    import mediapipe as mp  # type: ignore
    from mediapipe.tasks import python as mp_python  # type: ignore
    from mediapipe.tasks.python import vision  # type: ignore

    stride = max(1, int(frame_stride))
    hand_opt = vision.HandLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "hand_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=2,
    )
    pose_opt = vision.PoseLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "pose_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
    )
    face_opt = vision.FaceLandmarkerOptions(
        base_options=mp_python.BaseOptions(model_asset_path=str(models_dir / "face_landmarker.task")),
        running_mode=vision.RunningMode.VIDEO,
        output_face_blendshapes=True,
    )

    frames_162: List[np.ndarray] = []
    frames_16: List[np.ndarray] = []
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
                    new_h = max(1, int(round(bgr.shape[0] * max_width / bgr.shape[1])))
                    bgr = cv2.resize(bgr, (max_width, new_h), interpolation=cv2.INTER_AREA)

                rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
                mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                ts_ms = int(round((frame_idx / fps) * 1000.0))
                if ts_ms <= last_ts_ms:
                    ts_ms = last_ts_ms + 1
                last_ts_ms = ts_ms

                h_res = hand_det.detect_for_video(mp_img, ts_ms)
                p_res = pose_det.detect_for_video(mp_img, ts_ms)
                f_res = face_det.detect_for_video(mp_img, ts_ms)

                pose_lms = None
                if p_res.pose_landmarks:
                    pose_lms = [
                        [lm.x, lm.y, lm.z, lm.visibility]
                        if getattr(lm, "visibility", None) is not None
                        else [lm.x, lm.y, lm.z]
                        for lm in p_res.pose_landmarks[0]
                    ]

                left_hand = None
                right_hand = None
                if h_res.hand_landmarks:
                    detected_hands: List[Tuple[List[List[float]], str]] = []
                    h_list = h_res.handedness if h_res.handedness else [None] * len(h_res.hand_landmarks)
                    for lms, hd in zip(h_res.hand_landmarks, h_list):
                        pts = [[lm.x, lm.y, lm.z] for lm in lms]
                        cat = hd[0].category_name.lower() if hd else ""
                        detected_hands.append((pts, cat))

                    # Ưu tiên ghép tay theo khoảng cách tới cổ tay pose[15] (trái) & pose[16] (phải)
                    # để khắc phục lỗi đảo Left/Right của MediaPipe trên video YouTube không lật gương.
                    pose_lw = pose_lms[15] if (pose_lms and len(pose_lms) > 16 and (len(pose_lms[15]) < 4 or pose_lms[15][3] >= 0.25)) else None
                    pose_rw = pose_lms[16] if (pose_lms and len(pose_lms) > 16 and (len(pose_lms[16]) < 4 or pose_lms[16][3] >= 0.25)) else None
                    if pose_lw is not None and pose_rw is not None:
                        if len(detected_hands) == 1:
                            pts, _ = detected_hands[0]
                            w = pts[0]
                            d_l = (w[0] - pose_lw[0]) ** 2 + (w[1] - pose_lw[1]) ** 2
                            d_r = (w[0] - pose_rw[0]) ** 2 + (w[1] - pose_rw[1]) ** 2
                            if d_l <= d_r:
                                left_hand = pts
                            else:
                                right_hand = pts
                        elif len(detected_hands) >= 2:
                            p0, p1 = detected_hands[0][0], detected_hands[1][0]
                            w0, w1 = p0[0], p1[0]
                            cost_0l_1r = (
                                (w0[0] - pose_lw[0]) ** 2 + (w0[1] - pose_lw[1]) ** 2
                                + (w1[0] - pose_rw[0]) ** 2 + (w1[1] - pose_rw[1]) ** 2
                            )
                            cost_0r_1l = (
                                (w0[0] - pose_rw[0]) ** 2 + (w0[1] - pose_rw[1]) ** 2
                                + (w1[0] - pose_lw[0]) ** 2 + (w1[1] - pose_lw[1]) ** 2
                            )
                            if cost_0l_1r <= cost_0r_1l:
                                left_hand, right_hand = p0, p1
                            else:
                                right_hand, left_hand = p0, p1
                    else:
                        unassigned_hands: List[List[List[float]]] = []
                        for pts, cat in detected_hands:
                            if "left" in cat:
                                if left_hand is None:
                                    left_hand = pts
                                else:
                                    unassigned_hands.append(pts)
                            else:
                                if right_hand is None:
                                    right_hand = pts
                                else:
                                    unassigned_hands.append(pts)
                        for pts in unassigned_hands:
                            if left_hand is None:
                                left_hand = pts
                            elif right_hand is None:
                                right_hand = pts

                blendshapes = None
                if f_res.face_blendshapes:
                    blendshapes = {b.category_name: b.score for b in f_res.face_blendshapes[0]}

                v162, v16 = build_frame_vectors(pose_lms, left_hand, right_hand, blendshapes)
                frames_162.append(v162)
                frames_16.append(v16)
                frame_idx += 1
    finally:
        cap.release()

    if not frames_162:
        raise RuntimeError(f"Video không trích xuất được frame hợp lệ nào: {video_path}")

    arr_162 = np.nan_to_num(np.stack(frames_162).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_16 = np.nan_to_num(np.stack(frames_16).astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    actual_source_frames = max(total_source_frames, frame_idx)

    cache_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = cache_path.with_name(f"{cache_path.stem}.tmp.npz")
    np.savez_compressed(
        tmp_path,
        frames=arr_162,
        nmm_frames=arr_16,
        fps=np.float32(fps),
        frame_stride=np.int32(stride),
        total_source_frames=np.int64(actual_source_frames),
    )
    tmp_path.replace(cache_path)
    return arr_162, arr_16, {
        "fps": fps,
        "effective_fps": fps / stride,
        "frame_stride": stride,
        "total_source_frames": actual_source_frames,
        "extracted_frames": int(arr_162.shape[0]),
        "duration_sec": round(actual_source_frames / max(1.0, fps), 2),
        "width": width,
        "height": height,
        "from_cache": False,
    }


def _extract_local_video_worker(args: Tuple[Dict[str, Any], str, int, int]) -> Dict[str, Any]:
    entry, models_dir_str, frame_stride, max_width = args
    video_path = Path(entry["video_path"])
    cache_path = Path(entry["cache_path"])
    arr_162, arr_16, stats = extract_or_load_cached_video_landmarks(
        video_path=video_path,
        cache_path=cache_path,
        models_dir=Path(models_dir_str),
        frame_stride=frame_stride,
        max_width=max_width,
    )
    segments = segment_active_sign_windows(arr_162, arr_16)
    hand_frames = int(np.sum((arr_162[:, 88] > 0.5) | (arr_162[:, 157] > 0.5)))
    nan_inf = int(np.sum(~np.isfinite(arr_162)) + np.sum(~np.isfinite(arr_16)))
    result = dict(entry)
    result.update(stats)
    result["hand_detected_frames"] = hand_frames
    result["hand_detection_ratio"] = round(hand_frames / max(1, len(arr_162)), 4)
    result["num_active_windows"] = len(segments)
    result["nan_inf_count"] = nan_inf
    return result


def extract_all_local_videos(
    video_dir: Path = DEFAULT_LOCAL_VIDEO_DIR,
    interim_dir: Path = DEFAULT_INTERIM_CACHE_DIR,
    out_dir: Path = Path("data/processed"),
    models_dir: Path = Path("public/models"),
    num_signers: int = 11,
    frame_stride: int = 3,
    max_width: int = 640,
    max_workers: int = 6,
) -> Tuple[List[Dict[str, Any]], Path, Path]:
    """
    Trích xuất & lưu cache toàn bộ video trong `video_dir` (33 video .mp4/.mkv/.webm),
    đồng thời ghi `local_33_videos_manifest.json` và `local_33_videos_summary.json`.
    """
    manifest = build_local_video_manifest(video_dir, interim_dir=interim_dir, num_signers=num_signers)
    logger.info(
        "Bắt đầu trích xuất %d video cục bộ từ %s (%d workers, stride=%d, max_width=%d)...",
        len(manifest),
        video_dir,
        max_workers,
        frame_stride,
        max_width,
    )

    tasks = [(entry, str(models_dir), frame_stride, max_width) for entry in manifest]
    enriched: List[Dict[str, Any]] = []
    if max_workers <= 1:
        for done_idx, t in enumerate(tasks, start=1):
            res = _extract_local_video_worker(t)
            enriched.append(res)
            logger.info(
                "[%02d/%02d] %s | frames=%d | windows=%d | cache=%s",
                done_idx,
                len(tasks),
                res["video_id"],
                res["extracted_frames"],
                res["num_active_windows"],
                res["from_cache"],
            )
    else:
        with ProcessPoolExecutor(max_workers=max_workers) as pool:
            futures = {pool.submit(_extract_local_video_worker, t): t[0]["video_id"] for t in tasks}
            for done_idx, fut in enumerate(as_completed(futures), start=1):
                vid_id = futures[fut]
                res = fut.result()
                enriched.append(res)
                logger.info(
                    "[%02d/%02d] %s | frames=%d | windows=%d | nan_inf=%d | cache=%s",
                    done_idx,
                    len(tasks),
                    vid_id,
                    res["extracted_frames"],
                    res["num_active_windows"],
                    res["nan_inf_count"],
                    res["from_cache"],
                )

    enriched.sort(key=lambda e: int(e["index"]))
    out_dir.mkdir(parents=True, exist_ok=True)

    manifest_payload = {
        "video_dir": str(video_dir),
        "total_videos": len(enriched),
        "unique_video_ids": len({e["video_id"] for e in enriched}),
        "unique_signer_ids": len({e["signer_id"] for e in enriched}),
        "total_active_windows": sum(int(e["num_active_windows"]) for e in enriched),
        "total_nan_inf": sum(int(e["nan_inf_count"]) for e in enriched),
        "videos": enriched,
    }
    manifest_path = out_dir / "local_33_videos_manifest.json"
    manifest_path.write_text(json.dumps(manifest_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    summary_path = out_dir / "local_33_videos_summary.json"
    summary_path.write_text(json.dumps(manifest_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return enriched, manifest_path, summary_path
