"""Picklable single-video extraction worker and time-window slicing/trimming helpers."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.video_landmark_extractor import (
    extract_dual_from_video_file,
    save_dual_npz,
)


def _extract_single_video_worker(args: Tuple[str, str, str, str, str, str, int, int, bool]) -> Dict[str, Any]:
    (
        video_path_str,
        video_id,
        signer_id,
        cache_path_str,
        models_dir_str,
        label,
        frame_stride,
        max_width,
        force_refresh,
    ) = args
    video_path = Path(video_path_str)
    cache_path = Path(cache_path_str)
    models_dir = Path(models_dir_str)

    if not video_path.exists():
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "failed",
            "reason": f"missing_file:{video_path}",
            "from_cache": False,
        }

    if cache_path.exists() and not force_refresh:
        try:
            with np.load(cache_path) as data:
                req = ("frames", "nmm_frames", "pose_3d", "left_hand_3d", "right_hand_3d", "pose_vis", "hand_present", "timestamps_sec")
                if all(k in data for k in req) and len(data["frames"]) > 0:
                    hp = np.asarray(data["hand_present"], dtype=bool)
                    return {
                        "video_id": video_id,
                        "signer_id": signer_id,
                        "status": "succeeded",
                        "from_cache": True,
                        "extracted_frames": int(data["frames"].shape[0]),
                        "fps": float(data["fps"]),
                        "effective_fps": float(data["effective_fps"]),
                        "frame_stride": int(data["frame_stride"]),
                        "hand_ratio": round(float(np.mean(np.any(hp, axis=1))), 4),
                        "cache_path": str(cache_path),
                    }
        except Exception:
            pass

    try:
        res = extract_dual_from_video_file(
            video_path=video_path,
            video_id=video_id,
            signer_id=signer_id,
            label=label,
            models_dir=models_dir,
            frame_stride=frame_stride,
            max_width=max_width,
            normalize_3d=True,
            smooth_3d=True,
        )
        save_dual_npz(res, cache_path)
        hp = res["hand_present"]
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "succeeded",
            "from_cache": False,
            "extracted_frames": int(res["extracted_frames"]),
            "fps": float(res["fps"]),
            "effective_fps": float(res["effective_fps"]),
            "frame_stride": int(res["frame_stride"]),
            "hand_ratio": round(float(np.mean(np.any(hp, axis=1))), 4),
            "cache_path": str(cache_path),
        }
    except Exception as exc:
        return {
            "video_id": video_id,
            "signer_id": signer_id,
            "status": "failed",
            "reason": f"extraction_error:{type(exc).__name__}:{exc}",
            "from_cache": False,
        }


def _slice_window_by_time(npz_data: Dict[str, np.ndarray], start_sec: float, end_sec: float) -> Optional[Dict[str, Any]]:
    ts = npz_data["timestamps_sec"]
    T = len(ts)
    if T == 0:
        return None
    mask = (ts >= float(start_sec) - 0.15) & (ts <= float(end_sec) + 0.15)
    idxs = np.flatnonzero(mask)
    if len(idxs) == 0:
        return None
    s = int(idxs[0])
    e = int(idxs[-1]) + 1
    return {
        "frames": npz_data["frames"][s:e],
        "nmm_frames": npz_data["nmm_frames"][s:e],
        "pose_3d": npz_data["pose_3d"][s:e],
        "left_hand_3d": npz_data["left_hand_3d"][s:e],
        "right_hand_3d": npz_data["right_hand_3d"][s:e],
        "pose_vis": npz_data["pose_vis"][s:e],
        "hand_present": npz_data["hand_present"][s:e],
        "duration_sec": max(0.5, float(end_sec) - float(start_sec)),
    }


def _trim_active_subwindow(win: Dict[str, Any], max_window_sec: float = 6.0) -> Dict[str, Any]:
    """
    Với các cửa sổ dài (như một số bài corpus có giải thích kèm), thu gọn về đoạn
    có tay hoạt động liên tục tốt nhất (tối đa max_window_sec) để motion avatar cô đọng.
    """
    hp = np.asarray(win["hand_present"], dtype=bool)
    any_h = np.any(hp, axis=1)
    idxs = np.flatnonzero(any_h)
    if len(idxs) < 4:
        return win
    s = max(0, int(idxs[0]) - 1)
    e = min(len(any_h), int(idxs[-1]) + 2)
    T_sub = e - s
    # Nếu vẫn quá dài (> 50 frame ~ 6s), lấy đoạn 40 frame giàu tay nhất quanh giữa
    if T_sub > 48:
        best_s = s
        best_score = -1.0
        span = 40
        for cand_s in range(s, e - span + 1, 2):
            score = float(np.mean(any_h[cand_s : cand_s + span]))
            if score > best_score:
                best_score = score
                best_s = cand_s
        s, e = best_s, best_s + span

    orig_dur = float(win.get("duration_sec", max(0.5, len(any_h) / 8.0)))
    ratio = (e - s) / float(max(1, len(any_h)))
    trimmed_dur = float(np.clip(orig_dur * ratio, 0.8, max_window_sec))
    return {
        "frames": win["frames"][s:e],
        "nmm_frames": win["nmm_frames"][s:e],
        "pose_3d": win["pose_3d"][s:e],
        "left_hand_3d": win["left_hand_3d"][s:e],
        "right_hand_3d": win["right_hand_3d"][s:e],
        "pose_vis": win["pose_vis"][s:e],
        "hand_present": win["hand_present"][s:e],
        "duration_sec": trimmed_dur,
    }
