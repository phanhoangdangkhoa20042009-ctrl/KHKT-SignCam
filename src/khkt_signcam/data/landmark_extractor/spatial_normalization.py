"""
Pose-proximity hand assignment, chest-frame 3D normalization, and Savitzky-Golay / One-Euro smoothing.
"""

from __future__ import annotations

import math
from typing import List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import (
    _dist2d,
    _is_all_zero_points,
    _is_finite_point,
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
