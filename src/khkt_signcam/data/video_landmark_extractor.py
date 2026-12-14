"""
Video Landmark Extractor (MediaPipe Tasks: Hand + Pose + Face NMM)
Trích xuất chuỗi đặc trưng (T, 162) khớp Observer layout và (T, 16) NMM
từ video VSL công khai hoặc file MP4 cục bộ, chia tập train/val/test theo video_id/signer_id
để đảm bảo Zero Data Leakage.
"""

from __future__ import annotations

import hashlib
import math
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Set, Tuple

import numpy as np

FEATURE_DIM = 162
NMM_DIM = 16
TIME_STEPS = 35
_TIP_INDICES = (4, 8, 12, 16, 20)


@dataclass
class VideoSampleRecord:
    video_id: str
    signer_id: str
    label: str
    frames: np.ndarray      # (T, 162) float32
    nmm_frames: np.ndarray  # (T, 16) float32
    split: str = "train"
    pose_3d: Optional[np.ndarray] = None        # (T, 33, 3) float32
    left_hand_3d: Optional[np.ndarray] = None   # (T, 21, 3) float32
    right_hand_3d: Optional[np.ndarray] = None  # (T, 21, 3) float32
    pose_vis: Optional[np.ndarray] = None       # (T, 33) float32
    hand_present: Optional[np.ndarray] = None   # (T, 2) bool [left, right]


def _validate_record_ids(records: Sequence[VideoSampleRecord]) -> None:
    for idx, rec in enumerate(records):
        if not isinstance(rec.video_id, str) or not rec.video_id.strip():
            raise ValueError(f"Record[{idx}] có video_id rỗng hoặc không hợp lệ")
        if not isinstance(rec.signer_id, str) or not rec.signer_id.strip():
            raise ValueError(f"Record[{idx}] có signer_id rỗng hoặc không hợp lệ")


def _build_connected_group_components(
    records: Sequence[VideoSampleRecord],
) -> List[List[VideoSampleRecord]]:
    """
    Gom các VideoSampleRecord thành các thành phần liên thông trên đồ thị hai phía
    (signer_id <-> video_id) để đảm bảo không có signer_id hay video_id nào bị chia cắt.
    """
    parent: Dict[Tuple[str, str], Tuple[str, str]] = {}

    def find(node: Tuple[str, str]) -> Tuple[str, str]:
        root = node
        while parent[root] != root:
            root = parent[root]
        while parent[node] != root:
            nxt = parent[node]
            parent[node] = root
            node = nxt
        return root

    def union(a: Tuple[str, str], b: Tuple[str, str]) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for rec in records:
        s_node = ("s", rec.signer_id)
        v_node = ("v", rec.video_id)
        if s_node not in parent:
            parent[s_node] = s_node
        if v_node not in parent:
            parent[v_node] = v_node
        union(s_node, v_node)

    grouped: Dict[Tuple[str, str], List[VideoSampleRecord]] = defaultdict(list)
    for rec in records:
        grouped[find(("s", rec.signer_id))].append(rec)

    def _component_sort_key(comp: List[VideoSampleRecord]) -> str:
        signers = ",".join(sorted({r.signer_id for r in comp}))
        videos = ",".join(sorted({r.video_id for r in comp}))
        canonical = f"{signers}::{videos}"
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    components = list(grouped.values())
    components.sort(key=_component_sort_key)
    return components


def assert_split_disjointness(records: Sequence[VideoSampleRecord]) -> None:
    """Kiểm tra cả video_id và signer_id hoàn toàn tách biệt giữa train/val/test."""
    split_videos: Dict[str, Set[str]] = {"train": set(), "val": set(), "test": set()}
    split_signers: Dict[str, Set[str]] = {"train": set(), "val": set(), "test": set()}
    for rec in records:
        if rec.split not in split_videos:
            raise ValueError(f"Split không hợp lệ: {rec.split!r}")
        split_videos[rec.split].add(rec.video_id)
        split_signers[rec.split].add(rec.signer_id)

    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        vid_overlap = split_videos[a] & split_videos[b]
        if vid_overlap:
            raise RuntimeError(
                f"Phát hiện rò rỉ video_id giữa {a} và {b}: {sorted(vid_overlap)}"
            )
        signer_overlap = split_signers[a] & split_signers[b]
        if signer_overlap:
            raise RuntimeError(
                f"Phát hiện rò rỉ signer_id giữa {a} và {b}: {sorted(signer_overlap)}"
            )


def assign_video_splits(
    records: Sequence[VideoSampleRecord],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    require_all_splits: bool = False,
) -> List[VideoSampleRecord]:
    """
    Chia train/val/test theo thành phần liên thông (signer_id, video_id) tất định,
    đảm bảo 100% không rò rỉ video_id lẫn signer_id giữa các tập.
    """
    if val_ratio < 0.0 or test_ratio < 0.0 or (val_ratio + test_ratio) >= 1.0:
        raise ValueError("val_ratio, test_ratio phải >= 0 và val_ratio + test_ratio < 1.0")
    if not records:
        return []

    _validate_record_ids(records)
    components = _build_connected_group_components(records)
    n_groups = len(components)

    if n_groups == 1:
        if require_all_splits and (val_ratio > 0.0 or test_ratio > 0.0):
            raise ValueError(
                "Zero-leakage splitting requires >= 2 disjoint (signer_id, video_id) components "
                "when val/test splits are requested."
            )
        comp_splits = ["train"]
    else:
        if require_all_splits and val_ratio > 0.0 and test_ratio > 0.0 and n_groups < 3:
            raise ValueError(
                "require_all_splits=True with both val_ratio > 0 and test_ratio > 0 "
                "requires >= 3 disjoint (signer_id, video_id) components."
            )
        n_test = max(1, round(n_groups * test_ratio)) if (test_ratio > 0.0 and n_groups >= 2) else 0
        n_val = max(1, round(n_groups * val_ratio)) if (val_ratio > 0.0 and (n_groups - n_test) >= 2) else 0
        while n_test + n_val >= n_groups:
            if n_val > 0:
                n_val -= 1
            elif n_test > 0:
                n_test -= 1
            else:
                break
        comp_splits = (
            ["test"] * n_test
            + ["val"] * n_val
            + ["train"] * (n_groups - n_test - n_val)
        )

    pair_to_split: Dict[Tuple[str, str], str] = {}
    for comp, split_name in zip(components, comp_splits):
        for rec in comp:
            pair_to_split[(rec.signer_id, rec.video_id)] = split_name

    out: List[VideoSampleRecord] = []
    for rec in records:
        out.append(
            VideoSampleRecord(
                video_id=rec.video_id,
                signer_id=rec.signer_id,
                label=rec.label,
                frames=np.nan_to_num(np.asarray(rec.frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                nmm_frames=np.nan_to_num(np.asarray(rec.nmm_frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                split=pair_to_split[(rec.signer_id, rec.video_id)],
                pose_3d=rec.pose_3d,
                left_hand_3d=rec.left_hand_3d,
                right_hand_3d=rec.right_hand_3d,
                pose_vis=rec.pose_vis,
                hand_present=rec.hand_present,
            )
        )
    assert_split_disjointness(out)
    return out


def _is_finite_point(pt: Optional[Sequence[float]]) -> bool:
    if pt is None or len(pt) < 3:
        return False
    try:
        return (
            math.isfinite(float(pt[0]))
            and math.isfinite(float(pt[1]))
            and math.isfinite(float(pt[2]))
        )
    except (TypeError, ValueError):
        return False


def _is_all_zero_points(points: Sequence[Sequence[float]], tol: float = 1e-12) -> bool:
    for pt in points:
        if abs(float(pt[0])) > tol or abs(float(pt[1])) > tol or abs(float(pt[2])) > tol:
            return False
    return True


def _dist3d(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt(
        (float(a[0]) - float(b[0])) ** 2
        + (float(a[1]) - float(b[1])) ** 2
        + (float(a[2]) - float(b[2])) ** 2
    )


def _angle3d(a: Sequence[float], b: Sequence[float], c: Sequence[float]) -> float:
    ba = (float(a[0]) - float(b[0]), float(a[1]) - float(b[1]), float(a[2]) - float(b[2]))
    bc = (float(c[0]) - float(b[0]), float(c[1]) - float(b[1]), float(c[2]) - float(b[2]))
    norm_ba = math.sqrt(sum(v * v for v in ba))
    norm_bc = math.sqrt(sum(v * v for v in bc))
    if norm_ba < 1e-6 or norm_bc < 1e-6:
        return 0.0
    cos_val = max(-1.0, min(1.0, sum(u * v for u, v in zip(ba, bc)) / (norm_ba * norm_bc)))
    return math.acos(cos_val)


def extract_observer_arm_features(
    shoulder: Optional[Sequence[float]],
    elbow: Optional[Sequence[float]],
    wrist: Optional[Sequence[float]],
) -> List[float]:
    if not _is_finite_point(shoulder) or not _is_finite_point(elbow) or not _is_finite_point(wrist):
        return [0.0] * 10
    assert shoulder is not None and elbow is not None and wrist is not None
    if len(wrist) >= 4:
        try:
            vis = float(wrist[3])
        except (TypeError, ValueError):
            return [0.0] * 10
        if not math.isfinite(vis) or vis < 0.25:
            return [0.0] * 10

    upper_len = _dist3d(shoulder, elbow) or 1e-4
    fore_len = _dist3d(elbow, wrist) or 1e-4
    total = upper_len + fore_len
    elbow_rel_x = (float(elbow[0]) - float(shoulder[0])) / total
    elbow_rel_y = (float(elbow[1]) - float(shoulder[1])) / total
    wrist_rel_x = (float(wrist[0]) - float(elbow[0])) / total
    wrist_rel_y = (float(wrist[1]) - float(elbow[1])) / total
    elbow_angle = _angle3d(shoulder, elbow, wrist) / math.pi
    vertical = (float(shoulder[0]), float(shoulder[1]) + 1.0, float(shoulder[2]))
    shoulder_angle = _angle3d(vertical, shoulder, elbow) / math.pi
    return [
        1.0,
        float(shoulder[0]),
        float(shoulder[1]),
        float(elbow_rel_x),
        float(elbow_rel_y),
        float(wrist_rel_x),
        float(wrist_rel_y),
        float(total),
        float(elbow_angle),
        float(shoulder_angle),
    ]


def extract_hand_69(hand_landmarks: Optional[Sequence[Sequence[float]]]) -> List[float]:
    """
    Trích xuất vector 69 chiều chuẩn khớp download_real_vsl.py & JS handFeatures.js:
    - [0:63]: 21 điểm (lm - wrist) / palm_scale
    - [63:68]: 5 khoảng cách đầu ngón [4, 8, 12, 16, 20] tới wrist / palm_scale
    - [68]: cờ hiện diện 1.0
    """
    if hand_landmarks is None or len(hand_landmarks) < 21:
        return [0.0] * 69
    pts = hand_landmarks[:21]
    if not all(_is_finite_point(pt) for pt in pts) or _is_all_zero_points(pts):
        return [0.0] * 69

    wrist = pts[0]
    middle_mcp = pts[9]
    palm_scale = _dist3d(wrist, middle_mcp)
    if not math.isfinite(palm_scale) or palm_scale < 1e-4:
        palm_scale = 0.1

    wx, wy, wz = float(wrist[0]), float(wrist[1]), float(wrist[2])
    feats: List[float] = []
    for lm in pts:
        feats.extend([
            (float(lm[0]) - wx) / palm_scale,
            (float(lm[1]) - wy) / palm_scale,
            (float(lm[2]) - wz) / palm_scale,
        ])
    for tip in _TIP_INDICES:
        feats.append(_dist3d(pts[tip], wrist) / palm_scale)
    feats.append(1.0)
    return feats


def extract_nmm_16(blendshapes: Optional[Dict[str, float]] = None) -> List[float]:
    """Trích 16 đặc trưng biểu cảm mặt/đầu NMM từ FaceLandmarker blendshapes."""
    if not blendshapes:
        return [0.0] * NMM_DIM
    keys = [
        "browInnerUp",
        "browDownLeft",
        "browDownRight",
        "browOuterUpLeft",
        "browOuterUpRight",
        "eyeSquintLeft",
        "eyeSquintRight",
        "jawOpen",
        "mouthClose",
        "mouthSmileLeft",
        "mouthSmileRight",
        "mouthFrownLeft",
        "mouthFrownRight",
        "mouthPucker",
        "cheekPuff",
        "noseSneerLeft",
    ]
    out: List[float] = []
    for k in keys:
        val = float(blendshapes.get(k, 0.0))
        out.append(val if math.isfinite(val) else 0.0)
    return out


def build_frame_vectors(
    pose_landmarks: Optional[Sequence[Sequence[float]]],
    left_hand: Optional[Sequence[Sequence[float]]],
    right_hand: Optional[Sequence[Sequence[float]]],
    face_blendshapes: Optional[Dict[str, float]] = None,
) -> Tuple[np.ndarray, np.ndarray]:
    """Tạo 1 frame (162,) cho SignNet/Observer và (16,) cho NMM, đảm bảo không có NaN/Inf."""
    l_arm = (
        extract_observer_arm_features(pose_landmarks[11], pose_landmarks[13], pose_landmarks[15])
        if pose_landmarks is not None and len(pose_landmarks) > 15
        else [0.0] * 10
    )
    r_arm = (
        extract_observer_arm_features(pose_landmarks[12], pose_landmarks[14], pose_landmarks[16])
        if pose_landmarks is not None and len(pose_landmarks) > 16
        else [0.0] * 10
    )
    l_hand_vec = extract_hand_69(left_hand)
    r_hand_vec = extract_hand_69(right_hand)

    if l_hand_vec[68] > 0.5 and r_hand_vec[68] > 0.5:
        assert left_hand is not None and right_hand is not None
        lw = left_hand[0]
        rw = right_hand[0]
        inter_hand = [
            float(rw[0]) - float(lw[0]),
            float(rw[1]) - float(lw[1]),
            float(rw[2]) - float(lw[2]),
            float(_dist3d(lw, rw)),
        ]
    else:
        inter_hand = [0.0, 0.0, 0.0, 0.0]

    vec_162 = np.nan_to_num(
        np.asarray(l_arm + r_arm + l_hand_vec + r_hand_vec + inter_hand, dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    vec_16 = np.nan_to_num(
        np.asarray(extract_nmm_16(face_blendshapes), dtype=np.float32),
        nan=0.0,
        posinf=0.0,
        neginf=0.0,
    )
    return vec_162, vec_16


def resample_sequence(seq: np.ndarray, target_len: int = TIME_STEPS) -> np.ndarray:
    arr = np.asarray(seq, dtype=np.float32)
    if arr.ndim != 2 or arr.shape[0] == 0:
        raise ValueError("Chuỗi frame rỗng hoặc không phải mảng 2D, không thể resample")
    if target_len <= 0:
        raise ValueError("target_len phải > 0")
    arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
    if arr.shape[0] == target_len:
        return arr.astype(np.float32, copy=False)
    if arr.shape[0] == 1:
        return np.repeat(arr, target_len, axis=0).astype(np.float32)
    idx = np.linspace(0, arr.shape[0] - 1, target_len)
    out = np.zeros((target_len, arr.shape[1]), dtype=np.float32)
    x_old = np.arange(arr.shape[0])
    for d in range(arr.shape[1]):
        out[:, d] = np.interp(idx, x_old, arr[:, d])
    return np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)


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


def _dist2d(a: Sequence[float], b: Sequence[float]) -> float:
    return math.sqrt(
        (float(a[0]) - float(b[0])) ** 2
        + (float(a[1]) - float(b[1])) ** 2
    )


def assign_hands_by_pose_proximity(
    detected_hands: Sequence[Tuple[List[List[float]], str]],
    pose_landmarks: Optional[Sequence[Sequence[float]]] = None,
    min_wrist_vis: float = 0.25,
    max_match_dist: float = 0.35,
) -> Tuple[Optional[List[List[float]]], Optional[List[List[float]]]]:
    """
    Gán tay trái/phải theo khoảng cách tới cổ tay Pose (`pose[15]` trái vs `pose[16]` phải)
    để khắc phục lỗi MediaPipe HandLandmarker tự đảo Left/Right trên video YouTube chưa lật gương.
    Fallback về nhãn MediaPipe khi cổ tay Pose không khả dụng hoặc quá xa.
    """
    valid_hands: List[Tuple[List[List[float]], str]] = []
    for pts, cat in detected_hands:
        if pts and len(pts) >= 21 and all(_is_finite_point(p) for p in pts[:21]) and not _is_all_zero_points(pts[:21]):
            valid_hands.append((pts[:21], str(cat or "").lower()))

    if not valid_hands:
        return None, None

    p_lw: Optional[Sequence[float]] = None
    p_rw: Optional[Sequence[float]] = None
    if pose_landmarks is not None and len(pose_landmarks) > 16:
        cand_l = pose_landmarks[15]
        cand_r = pose_landmarks[16]
        if _is_finite_point(cand_l):
            vis_l = float(cand_l[3]) if len(cand_l) >= 4 else 1.0
            if math.isfinite(vis_l) and vis_l >= min_wrist_vis:
                p_lw = cand_l
        if _is_finite_point(cand_r):
            vis_r = float(cand_r[3]) if len(cand_r) >= 4 else 1.0
            if math.isfinite(vis_r) and vis_r >= min_wrist_vis:
                p_rw = cand_r

    if p_lw is not None and p_rw is not None:
        if len(valid_hands) == 1:
            pts, cat = valid_hands[0]
            dl = _dist2d(pts[0], p_lw)
            dr = _dist2d(pts[0], p_rw)
            if min(dl, dr) <= max_match_dist:
                return (pts, None) if dl < dr else (None, pts)
        else:
            # Chọn 2 bàn tay tốt nhất và giải bài toán ghép 1-1 chi phí nhỏ nhất
            h0, _ = valid_hands[0]
            h1, _ = valid_hands[1]
            cost_lr = _dist2d(h0[0], p_lw) + _dist2d(h1[0], p_rw)
            cost_rl = _dist2d(h0[0], p_rw) + _dist2d(h1[0], p_lw)
            if min(cost_lr, cost_rl) <= 2.0 * max_match_dist:
                return (h0, h1) if cost_lr <= cost_rl else (h1, h0)
    elif p_lw is not None or p_rw is not None:
        # Chỉ có 1 cổ tay Pose khả dụng
        if len(valid_hands) == 1:
            pts, cat = valid_hands[0]
            if p_lw is not None and _dist2d(pts[0], p_lw) <= max_match_dist:
                return pts, None
            if p_rw is not None and _dist2d(pts[0], p_rw) <= max_match_dist:
                return None, pts
        else:
            h0, _ = valid_hands[0]
            h1, _ = valid_hands[1]
            if p_lw is not None:
                d0, d1 = _dist2d(h0[0], p_lw), _dist2d(h1[0], p_lw)
                if min(d0, d1) <= max_match_dist:
                    return (h0, h1) if d0 <= d1 else (h1, h0)
            if p_rw is not None:
                d0, d1 = _dist2d(h0[0], p_rw), _dist2d(h1[0], p_rw)
                if min(d0, d1) <= max_match_dist:
                    return (h1, h0) if d0 <= d1 else (h0, h1)

    # Fallback về nhãn MediaPipe khi không có Pose wrist gần
    left_hand: Optional[List[List[float]]] = None
    right_hand: Optional[List[List[float]]] = None
    unassigned: List[List[List[float]]] = []
    for pts, cat in valid_hands[:2]:
        if "left" in cat:
            if left_hand is None:
                left_hand = pts
            else:
                unassigned.append(pts)
        else:
            if right_hand is None:
                right_hand = pts
            else:
                unassigned.append(pts)
    for pts in unassigned:
        if left_hand is None:
            left_hand = pts
        elif right_hand is None:
            right_hand = pts
    return left_hand, right_hand


def normalize_3d_landmarks_chest_frame(
    pose_3d: np.ndarray,
    left_hand_3d: np.ndarray,
    right_hand_3d: np.ndarray,
    hand_present: Optional[np.ndarray] = None,
    min_shoulder_span: float = 0.15,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Chuẩn hóa tọa độ 3D về hệ quy chiếu tâm ngực (origin = (pose[11]+pose[12])/2,
    scale = max(||pose[11]-pose[12]||, 0.15)) và chuyển từ MediaPipe (x_right, y_down, z_toward_cam)
    sang hệ Three.js viewer-mirrored (X_right=-x, Y_up=-y, Z_front=-z) sao cho
    tay phải chủ đạo của người ký hiệu ánh xạ chuẩn sang `rightArm` tại +X.

    Hỗ trợ đầu vào đơn frame (33,3)/(21,3) hoặc chuỗi (T,33,3)/(T,21,3).
    """
    p_arr = np.asarray(pose_3d, dtype=np.float32)
    lh_arr = np.asarray(left_hand_3d, dtype=np.float32)
    rh_arr = np.asarray(right_hand_3d, dtype=np.float32)

    single_frame = p_arr.ndim == 2
    if single_frame:
        p_arr = p_arr[None, ...]
        lh_arr = lh_arr[None, ...]
        rh_arr = rh_arr[None, ...]

    if p_arr.ndim != 3 or p_arr.shape[1] != 33 or p_arr.shape[2] != 3:
        raise ValueError(f"pose_3d phải có dạng (T, 33, 3) hoặc (33, 3), nhận {p_arr.shape}")
    T = p_arr.shape[0]
    if lh_arr.shape != (T, 21, 3) or rh_arr.shape != (T, 21, 3):
        raise ValueError(f"left_hand_3d/right_hand_3d phải có dạng ({T}, 21, 3)")

    p_clean = np.nan_to_num(p_arr, nan=0.0, posinf=0.0, neginf=0.0).copy()
    lh_clean = np.nan_to_num(lh_arr, nan=0.0, posinf=0.0, neginf=0.0).copy()
    rh_clean = np.nan_to_num(rh_arr, nan=0.0, posinf=0.0, neginf=0.0).copy()

    if hand_present is not None:
        hp = np.asarray(hand_present, dtype=bool)
        if single_frame and hp.ndim == 1:
            hp = hp[None, :]
        l_valid = hp[:, 0]
        r_valid = hp[:, 1]
    else:
        l_valid = np.any(np.abs(lh_clean) > 1e-9, axis=(1, 2))
        r_valid = np.any(np.abs(rh_clean) > 1e-9, axis=(1, 2))

    # Xác định origin và scale theo từng frame, kế thừa frame gần nhất nếu thiếu vai
    p11 = p_clean[:, 11, :]
    p12 = p_clean[:, 12, :]
    sh_valid = (np.linalg.norm(p11, axis=1) > 1e-6) & (np.linalg.norm(p12, axis=1) > 1e-6)

    origins = np.zeros((T, 3), dtype=np.float32)
    scales = np.full(T, float(min_shoulder_span), dtype=np.float32)
    last_origin = np.array([0.5, 0.35, 0.0], dtype=np.float32)
    last_scale = float(min_shoulder_span)

    # Tìm frame vai hợp lệ đầu tiên để backfill nếu đầu chuỗi thiếu vai
    valid_idxs = np.flatnonzero(sh_valid)
    if len(valid_idxs) > 0:
        first_i = int(valid_idxs[0])
        last_origin = 0.5 * (p11[first_i] + p12[first_i])
        last_scale = max(float(np.linalg.norm(p11[first_i] - p12[first_i])), float(min_shoulder_span))

    for t in range(T):
        if sh_valid[t]:
            last_origin = 0.5 * (p11[t] + p12[t])
            last_scale = max(float(np.linalg.norm(p11[t] - p12[t])), float(min_shoulder_span))
        origins[t] = last_origin
        scales[t] = last_scale

    # Neo Z của hand_landmarks (vốn có wrist.z ~ 0) vào pose_wrist.z để khớp độ sâu với xương cánh tay
    p_lw_valid = np.linalg.norm(p_clean[:, 15, :], axis=1) > 1e-6
    p_rw_valid = np.linalg.norm(p_clean[:, 16, :], axis=1) > 1e-6
    for t in range(T):
        if l_valid[t] and p_lw_valid[t]:
            dz_l = p_clean[t, 15, 2] - lh_clean[t, 0, 2]
            lh_clean[t, :, 2] += dz_l
        if r_valid[t] and p_rw_valid[t]:
            dz_r = p_clean[t, 16, 2] - rh_clean[t, 0, 2]
            rh_clean[t, :, 2] += dz_r

    # Biến đổi: (pt - origin) / scale rồi đảo dấu (-x, -y, -z) -> Three.js viewer-mirrored
    o_exp = origins[:, None, :]
    s_exp = scales[:, None, None]
    pose_out = -((p_clean - o_exp) / s_exp)
    lh_out = -((lh_clean - o_exp) / s_exp)
    rh_out = -((rh_clean - o_exp) / s_exp)

    # Giữ các frame không có bàn tay/pose ở 0.0 sạch sẽ
    pose_missing = ~np.any(np.abs(p_clean) > 1e-9, axis=(1, 2))
    pose_out[pose_missing] = 0.0
    lh_out[~l_valid] = 0.0
    rh_out[~r_valid] = 0.0

    pose_out = np.nan_to_num(pose_out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    lh_out = np.nan_to_num(lh_out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    rh_out = np.nan_to_num(rh_out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

    if single_frame:
        return pose_out[0], lh_out[0], rh_out[0]
    return pose_out, lh_out, rh_out


def _one_euro_smooth_segment(
    seg: np.ndarray,
    fps: float = 10.0,
    min_cutoff: float = 1.5,
    beta: float = 0.05,
    d_cutoff: float = 1.0,
) -> np.ndarray:
    """Bộ lọc One-Euro đa chiều cho 1 đoạn liên tục (L, D)."""
    L = seg.shape[0]
    if L <= 1:
        return seg.copy()
    dt = 1.0 / max(1e-3, float(fps))
    out = np.empty_like(seg, dtype=np.float32)
    out[0] = seg[0]
    dx_prev = np.zeros_like(seg[0], dtype=np.float32)

    def _alpha(cutoff: np.ndarray | float) -> np.ndarray | float:
        tau = 1.0 / (2.0 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / dt)

    a_d = float(_alpha(d_cutoff))
    for i in range(1, L):
        dx = (seg[i] - out[i - 1]) / dt
        dx_hat = a_d * dx + (1.0 - a_d) * dx_prev
        cutoff = float(min_cutoff) + float(beta) * np.abs(dx_hat)
        a = _alpha(cutoff)
        out[i] = a * seg[i] + (1.0 - a) * out[i - 1]
        dx_prev = dx_hat
    return out


def smooth_3d_sequence(
    seq: np.ndarray,
    present_mask: Optional[np.ndarray] = None,
    max_gap_frames: int = 3,
    method: str = "savgol",
    window_length: int = 5,
    polyorder: int = 2,
    fps: float = 10.0,
    min_cutoff: float = 1.5,
    beta: float = 0.05,
) -> np.ndarray:
    """
    Lấp khoảng trống tuyến tính ngắn (<= max_gap_frames) và làm mượt chuỗi 3D (T, N, 3) hoặc (T, D)
    bằng Savitzky-Golay hoặc One-Euro filter theo từng đoạn hợp lệ liên tiếp.
    Đảm bảo không bao giờ tạo NaN/Inf và giữ nguyên frame ngoài vùng hợp lệ = 0.
    """
    arr = np.asarray(seq, dtype=np.float32)
    if arr.size == 0 or arr.shape[0] == 0:
        return np.zeros_like(arr, dtype=np.float32)

    orig_shape = arr.shape
    T = orig_shape[0]
    flat = arr.reshape(T, -1).copy()
    finite_rows = np.all(np.isfinite(flat), axis=1)
    flat = np.nan_to_num(flat, nan=0.0, posinf=0.0, neginf=0.0)

    if present_mask is not None:
        valid = np.asarray(present_mask, dtype=bool).reshape(T) & finite_rows
    else:
        valid = finite_rows & np.any(np.abs(flat) > 1e-9, axis=1)

    if not np.any(valid):
        return np.zeros(orig_shape, dtype=np.float32)

    # 1. Lấp khoảng trống tuyến tính nội bộ <= max_gap_frames
    valid_filled = valid.copy()
    if max_gap_frames > 0:
        idxs = np.flatnonzero(valid)
        for a, b in zip(idxs[:-1], idxs[1:]):
            gap = int(b - a - 1)
            if 0 < gap <= max_gap_frames:
                for step in range(1, gap + 1):
                    alpha = step / float(gap + 1)
                    flat[a + step] = (1.0 - alpha) * flat[a] + alpha * flat[b]
                    valid_filled[a + step] = True

    # 2. Làm mượt từng đoạn liên tiếp
    out = np.zeros_like(flat, dtype=np.float32)
    seg_start: Optional[int] = None
    segments: List[Tuple[int, int]] = []
    for t in range(T):
        if valid_filled[t] and seg_start is None:
            seg_start = t
        elif not valid_filled[t] and seg_start is not None:
            segments.append((seg_start, t))
            seg_start = None
    if seg_start is not None:
        segments.append((seg_start, T))

    savgol_fn = None
    if method == "savgol":
        try:
            from scipy.signal import savgol_filter  # type: ignore
            savgol_fn = savgol_filter
        except ImportError:
            savgol_fn = None

    for s, e in segments:
        seg = flat[s:e]
        seg_len = e - s
        if method == "savgol" and savgol_fn is not None and seg_len >= polyorder + 2:
            w = min(int(window_length), seg_len if seg_len % 2 == 1 else seg_len - 1)
            if w >= polyorder + 2 and w % 2 == 1:
                smoothed = savgol_fn(seg, window_length=w, polyorder=polyorder, axis=0)
                out[s:e] = np.asarray(smoothed, dtype=np.float32)
            else:
                out[s:e] = seg
        elif method == "one_euro" and seg_len >= 2:
            out[s:e] = _one_euro_smooth_segment(seg, fps=fps, min_cutoff=min_cutoff, beta=beta)
        else:
            out[s:e] = seg

    out = np.nan_to_num(out, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    return out.reshape(orig_shape)


def check_gate3_window_quality(
    window: Dict[str, Any],
    min_hand_ratio: float = 0.35,
    min_pose_vis: float = 0.45,
    min_frames: int = 4,
    max_jump_threshold: float = 1.8,
    max_outlier_ratio: float = 0.25,
    max_abs_coord: float = 15.0,
) -> Dict[str, Any]:
    """
    Offline Quality Gate 3 cho cửa sổ video ký hiệu VSL:
    - Kiểm tra số frame tối thiểu, không NaN/Inf.
    - Tỷ lệ xuất hiện bàn tay >= min_hand_ratio (mặc định 0.35).
    - Độ tin cậy thân trên Pose[11..16] >= min_pose_vis (mặc định 0.45).
    - Phát hiện và từ chối ngoại lai nhảy cóc (outlier jumps > max_jump_threshold).
    """
    reasons: List[str] = []
    pose_3d = window.get("pose_3d")
    pose_vis = window.get("pose_vis")
    hand_present = window.get("hand_present")
    frames = window.get("frames")

    if pose_3d is not None:
        p3 = np.asarray(pose_3d, dtype=np.float32)
        T = int(p3.shape[0]) if p3.ndim >= 1 else 0
    elif frames is not None:
        f_arr = np.asarray(frames, dtype=np.float32)
        T = int(f_arr.shape[0]) if f_arr.ndim >= 1 else 0
        p3 = None
    else:
        return {
            "passed": False,
            "reasons": ["missing_sequence"],
            "quality_score": 0.0,
            "metrics": {
                "num_frames": 0,
                "hand_ratio": 0.0,
                "upper_pose_vis": 0.0,
                "outlier_ratio": 1.0,
                "max_jump": 0.0,
            },
        }

    if T < min_frames:
        reasons.append(f"too_few_frames:{T}<{min_frames}")

    # Kiểm tra hữu hạn & phạm vi tọa độ
    finite_ok = True
    coord_ok = True
    for key in ("pose_3d", "left_hand_3d", "right_hand_3d", "frames", "nmm_frames"):
        arr = window.get(key)
        if arr is not None:
            a = np.asarray(arr)
            if a.size > 0 and not np.isfinite(a).all():
                finite_ok = False
            if key in ("pose_3d", "left_hand_3d", "right_hand_3d") and a.size > 0 and np.isfinite(a).all():
                if float(np.max(np.abs(a))) > max_abs_coord:
                    coord_ok = False
    if not finite_ok:
        reasons.append("non_finite_values")
    if not coord_ok:
        reasons.append(f"coord_outlier_gt_{max_abs_coord}")

    # Tỷ lệ bàn tay hiện diện
    hand_ratio = 0.0
    if T > 0:
        if hand_present is not None:
            hp = np.asarray(hand_present, dtype=bool)
            any_hand = np.any(hp, axis=1) if hp.ndim == 2 else hp
            hand_ratio = float(np.mean(any_hand))
        elif frames is not None:
            f_arr = np.asarray(frames, dtype=np.float32)
            if f_arr.ndim == 2 and f_arr.shape[1] == FEATURE_DIM:
                any_hand = (f_arr[:, 88] > 0.5) | (f_arr[:, 157] > 0.5)
                hand_ratio = float(np.mean(any_hand))
        elif window.get("left_hand_3d") is not None or window.get("right_hand_3d") is not None:
            lh = window.get("left_hand_3d")
            rh = window.get("right_hand_3d")
            any_h = np.zeros(T, dtype=bool)
            if lh is not None:
                any_h |= np.any(np.abs(np.asarray(lh)) > 1e-9, axis=(1, 2))
            if rh is not None:
                any_h |= np.any(np.abs(np.asarray(rh)) > 1e-9, axis=(1, 2))
            hand_ratio = float(np.mean(any_h))

    if hand_ratio < min_hand_ratio:
        reasons.append(f"low_hand_ratio:{hand_ratio:.3f}<{min_hand_ratio}")

    # Độ tin cậy Pose thân trên [11..16] (vai, khuỷu, cổ tay)
    upper_pose_vis = 0.0
    if pose_vis is not None and T > 0:
        pv = np.nan_to_num(np.asarray(pose_vis, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
        if pv.ndim == 2 and pv.shape[1] >= 17:
            upper_pose_vis = float(np.mean(pv[:, 11:17]))
        elif pv.size > 0:
            upper_pose_vis = float(np.mean(pv))
    elif p3 is not None and T > 0 and p3.ndim == 3 and p3.shape[1] >= 17:
        upper_non_zero = np.linalg.norm(np.nan_to_num(p3[:, 11:17, :], nan=0.0), axis=2) > 1e-6
        upper_pose_vis = float(np.mean(upper_non_zero))
    elif frames is not None and T > 0:
        f_arr = np.asarray(frames, dtype=np.float32)
        if f_arr.ndim == 2 and f_arr.shape[1] == FEATURE_DIM:
            upper_pose_vis = float(np.mean((f_arr[:, 0] > 0.5) | (f_arr[:, 10] > 0.5)))

    if upper_pose_vis < min_pose_vis:
        reasons.append(f"low_pose_vis:{upper_pose_vis:.3f}<{min_pose_vis}")

    # Kiểm tra bước nhảy ngoại lai của cổ tay 3D
    outlier_ratio = 0.0
    max_jump = 0.0
    if p3 is not None and T >= 2 and p3.ndim == 3 and p3.shape[1] >= 17 and np.isfinite(p3).all():
        jumps: List[float] = []
        for wrist_idx in (15, 16):
            w = p3[:, wrist_idx, :]
            valid_w = np.linalg.norm(w, axis=1) > 1e-6
            both = valid_w[1:] & valid_w[:-1]
            if np.any(both):
                d = np.linalg.norm(w[1:] - w[:-1], axis=1)[both]
                jumps.extend(d.tolist())
        if jumps:
            j_arr = np.asarray(jumps, dtype=np.float32)
            max_jump = float(np.max(j_arr))
            outlier_ratio = float(np.mean(j_arr > max_jump_threshold))
            if outlier_ratio > max_outlier_ratio:
                reasons.append(f"high_outlier_ratio:{outlier_ratio:.3f}>{max_outlier_ratio}")

    passed = len(reasons) == 0
    stability_score = max(0.0, 1.0 - min(1.0, outlier_ratio * 2.0))
    quality_score = round(
        float(0.45 * min(1.0, hand_ratio) + 0.35 * min(1.0, upper_pose_vis) + 0.20 * stability_score),
        4,
    ) if passed else 0.0

    return {
        "passed": passed,
        "reasons": reasons,
        "quality_score": quality_score,
        "metrics": {
            "num_frames": T,
            "hand_ratio": round(hand_ratio, 4),
            "upper_pose_vis": round(upper_pose_vis, 4),
            "outlier_ratio": round(outlier_ratio, 4),
            "max_jump": round(max_jump, 4),
        },
    }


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
