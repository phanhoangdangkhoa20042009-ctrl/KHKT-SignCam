"""
Active sign window detection, temporal segmentation, and atomic NPZ serialization.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.data.landmark_extractor.record_splits import (
    FEATURE_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    _validate_record_ids,
    assert_split_disjointness,
)


def detect_active_sign_windows(
    frames_162: np.ndarray,
    min_frames: int = 8,
    max_gap_frames: int = 5,
    motion_threshold: float = 0.012,
    padding_frames: int = 3,
    wrist_coords: Optional[np.ndarray] = None,
) -> List[Tuple[int, int]]:
    """
    Phát hiện các cửa sổ chuyển động tay (Active Sign Windows) từ chuỗi chuẩn (T, 162).
    Sử dụng cờ hiện diện chuẩn tại [88]/[157] (tay) và [0]/[10] (cánh tay),
    tính vận tốc có che mặt nạ chuyển tiếp hiện diện, lấp khoảng nghỉ ngắn,
    và trả về các đoạn [start, end) đã thêm padding an toàn không làm dính pause.
    """
    arr = np.nan_to_num(np.asarray(frames_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[0] == 0 or arr.shape[1] != FEATURE_DIM:
        return []

    total_frames = arr.shape[0]
    l_hand_pres = arr[:, 88] > 0.5
    r_hand_pres = arr[:, 157] > 0.5
    hand_present = l_hand_pres | r_hand_pres
    if not np.any(hand_present):
        return []

    l_arm_pres = arr[:, 0] > 0.5
    r_arm_pres = arr[:, 10] > 0.5

    motion = np.zeros(total_frames, dtype=np.float32)
    if total_frames > 1:
        l_arm_both = l_arm_pres[1:] & l_arm_pres[:-1]
        r_arm_both = r_arm_pres[1:] & r_arm_pres[:-1]
        l_hand_both = l_hand_pres[1:] & l_hand_pres[:-1]
        r_hand_both = r_hand_pres[1:] & r_hand_pres[:-1]
        both_hands = l_hand_both & r_hand_both

        l_arm_d = np.where(l_arm_both, np.linalg.norm(arr[1:, 5:7] - arr[:-1, 5:7], axis=1), 0.0)
        r_arm_d = np.where(r_arm_both, np.linalg.norm(arr[1:, 15:17] - arr[:-1, 15:17], axis=1), 0.0)
        l_shape_d = np.where(
            l_hand_both,
            np.sqrt(np.mean((arr[1:, 20:88] - arr[:-1, 20:88]) ** 2, axis=1)),
            0.0,
        )
        r_shape_d = np.where(
            r_hand_both,
            np.sqrt(np.mean((arr[1:, 89:157] - arr[:-1, 89:157]) ** 2, axis=1)),
            0.0,
        )
        inter_d = np.where(both_hands, np.linalg.norm(arr[1:, 158:162] - arr[:-1, 158:162], axis=1), 0.0)

        channels = [l_arm_d, r_arm_d, l_shape_d, r_shape_d, inter_d]
        if wrist_coords is not None:
            wc = np.nan_to_num(np.asarray(wrist_coords, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
            if wc.ndim == 2 and wc.shape == (total_frames, 6):
                wc = wc.reshape(total_frames, 2, 3)
            if wc.ndim == 3 and wc.shape == (total_frames, 2, 3):
                l_wc_d = np.where(l_hand_both, np.linalg.norm(wc[1:, 0] - wc[:-1, 0], axis=1), 0.0)
                r_wc_d = np.where(r_hand_both, np.linalg.norm(wc[1:, 1] - wc[:-1, 1], axis=1), 0.0)
                channels.extend([l_wc_d, r_wc_d])

        motion[1:] = np.maximum.reduce(channels)
        motion[0] = motion[1]

    active = hand_present & (motion >= motion_threshold)

    # Lấp khoảng nghỉ ngắn <= max_gap_frames giữa các khung chuyển động
    if max_gap_frames > 0 and total_frames > 2:
        active_indices = np.flatnonzero(active)
        if len(active_indices) >= 2:
            filled = active.copy()
            for a_idx, b_idx in zip(active_indices[:-1], active_indices[1:]):
                gap = int(b_idx - a_idx - 1)
                if 0 < gap <= max_gap_frames:
                    filled[a_idx + 1 : b_idx] = True
            active = filled

    # Gom các đoạn liên tiếp đạt độ dài tối thiểu
    raw_windows: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for idx, is_act in enumerate(active):
        if is_act and start is None:
            start = idx
        elif not is_act and start is not None:
            if idx - start >= min_frames:
                raw_windows.append((start, idx))
            start = None
    if start is not None and total_frames - start >= min_frames:
        raw_windows.append((start, total_frames))

    # Fallback đa đoạn: nếu không có burst vượt motion_threshold, giữ mọi đoạn tay hiện diện >= min_frames
    if not raw_windows:
        h_start: Optional[int] = None
        for idx, pres in enumerate(hand_present):
            if pres and h_start is None:
                h_start = idx
            elif not pres and h_start is not None:
                if idx - h_start >= min_frames:
                    raw_windows.append((h_start, idx))
                h_start = None
        if h_start is not None and total_frames - h_start >= min_frames:
            raw_windows.append((h_start, total_frames))

    if not raw_windows:
        return []

    # Mở rộng padding an toàn: chặn ở trung điểm nếu khoảng nghỉ > max_gap_frames để không gộp nhầm 2 ký hiệu tách biệt
    padded: List[Tuple[int, int]] = []
    for i, (s, e) in enumerate(raw_windows):
        pad_s = max(0, s - padding_frames)
        pad_e = min(total_frames, e + padding_frames)
        if i > 0:
            prev_raw_e = raw_windows[i - 1][1]
            if (s - prev_raw_e) > max_gap_frames:
                mid = (prev_raw_e + s) // 2
                prev_s, prev_e = padded[-1]
                padded[-1] = (prev_s, min(prev_e, mid))
                pad_s = max(pad_s, mid)
        padded.append((pad_s, pad_e))

    merged: List[Tuple[int, int]] = [padded[0]]
    for i, (s, e) in enumerate(padded[1:], start=1):
        prev_s, prev_e = merged[-1]
        separated_by_pause = (raw_windows[i][0] - raw_windows[i - 1][1]) > max_gap_frames
        if s < prev_e or (s == prev_e and not separated_by_pause):
            merged[-1] = (prev_s, max(prev_e, e))
        else:
            merged.append((s, e))
    return merged


def segment_active_sign_windows(
    frames_162: np.ndarray,
    nmm_frames: Optional[np.ndarray] = None,
    min_frames: int = 8,
    max_gap_frames: int = 5,
    motion_threshold: float = 0.012,
    padding_frames: int = 3,
    wrist_coords: Optional[np.ndarray] = None,
) -> List[Tuple[int, int, np.ndarray, Optional[np.ndarray]]]:
    """Cắt chuỗi (T, 162) và (T, 16) theo các Active Sign Windows đã phát hiện."""
    arr_162 = np.nan_to_num(np.asarray(frames_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    arr_nmm: Optional[np.ndarray] = None
    if nmm_frames is not None:
        arr_nmm = np.nan_to_num(np.asarray(nmm_frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
        if arr_nmm.ndim != 2 or len(arr_nmm) != len(arr_162):
            raise ValueError(
                f"Độ dài nmm_frames ({len(arr_nmm)}) phải khớp frames_162 ({len(arr_162)})"
            )

    windows = detect_active_sign_windows(
        arr_162,
        min_frames=min_frames,
        max_gap_frames=max_gap_frames,
        motion_threshold=motion_threshold,
        padding_frames=padding_frames,
        wrist_coords=wrist_coords,
    )
    segments: List[Tuple[int, int, np.ndarray, Optional[np.ndarray]]] = []
    for s, e in windows:
        seg_nmm = arr_nmm[s:e] if arr_nmm is not None else None
        segments.append((s, e, arr_162[s:e], seg_nmm))
    return segments


def save_extracted_npz(
    records: Sequence[VideoSampleRecord],
    out_dir: Path,
    label_to_id: Optional[Dict[str, int]] = None,
) -> Dict[str, Path]:
    """Lưu các split train/val/test ra file .npz chuẩn VSLDataset kèm video_ids & signer_ids."""
    out_dir.mkdir(parents=True, exist_ok=True)
    if not records:
        return {}

    _validate_record_ids(records)
    assert_split_disjointness(records)

    if label_to_id is None:
        label_to_id = {lbl: idx for idx, lbl in enumerate(sorted({r.label for r in records}))}

    saved: Dict[str, Path] = {}
    for split_name in ("train", "val", "test"):
        subset = [r for r in records if r.split == split_name]
        if not subset:
            continue
        sequences = np.stack([resample_sequence(r.frames, TIME_STEPS) for r in subset]).astype(np.float32)
        nmm_sequences = np.stack([resample_sequence(r.nmm_frames, TIME_STEPS) for r in subset]).astype(np.float32)
        if not np.isfinite(sequences).all() or not np.isfinite(nmm_sequences).all():
            raise ValueError(f"Split {split_name} chứa NaN/Inf trong sequences hoặc nmm_sequences")
        path = out_dir / f"online_vsl_{split_name}.npz"
        np.savez_compressed(
            path,
            sequences=sequences,
            nmm_sequences=nmm_sequences,
            labels=np.array([label_to_id[r.label] for r in subset], dtype=np.int64),
            label_names=np.array([r.label for r in subset]),
            video_ids=np.array([r.video_id for r in subset]),
            signer_ids=np.array([r.signer_id for r in subset]),
        )
        saved[split_name] = path
    return saved


def save_dual_npz(result: Dict[str, Any], out_path: Path) -> Path:
    """Lưu an toàn kết quả trích xuất kép (162+16+3D landmarks) ra tệp .npz nguyên tử."""
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_name(f"{out_path.stem}.tmp.npz")
    np.savez_compressed(
        tmp_path,
        frames=np.asarray(result["frames"], dtype=np.float32),
        nmm_frames=np.asarray(result["nmm_frames"], dtype=np.float32),
        pose_3d=np.asarray(result["pose_3d"], dtype=np.float32),
        left_hand_3d=np.asarray(result["left_hand_3d"], dtype=np.float32),
        right_hand_3d=np.asarray(result["right_hand_3d"], dtype=np.float32),
        pose_vis=np.asarray(result["pose_vis"], dtype=np.float32),
        hand_present=np.asarray(result["hand_present"], dtype=np.bool_),
        timestamps_sec=np.asarray(result["timestamps_sec"], dtype=np.float32),
        fps=np.float32(result.get("fps", 30.0)),
        effective_fps=np.float32(result.get("effective_fps", 10.0)),
        frame_stride=np.int32(result.get("frame_stride", 3)),
        total_source_frames=np.int64(result.get("total_source_frames", 0)),
        video_id=np.asarray(str(result.get("video_id", ""))),
        signer_id=np.asarray(str(result.get("signer_id", ""))),
    )
    tmp_path.replace(out_path)
    return out_path
