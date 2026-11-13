"""
Phân nhóm cây phân cấp Hierarchical Clustering và Sakoe-Chiba DTW
"""

import math

def frame_distance(f1, f2):
    """
    Tính khoảng cách giữa hai frame (hỗ trợ số vô hướng và vector đa chiều)
    """
    if isinstance(f1, (int, float)) and isinstance(f2, (int, float)):
        return abs(f1 - f2)
    if isinstance(f1, (list, tuple)) and isinstance(f2, (list, tuple)):
        return math.sqrt(sum((a - b) ** 2 for a, b in zip(f1, f2)))
    return 0.0

try:
    import numba
    import numpy as np

    @numba.njit(fastmath=True)
    def _numba_sakoe_chiba(seq_a, seq_b, window=7):
        n = seq_a.shape[0]
        m = seq_b.shape[0]
        if n == 0 or m == 0:
            return 1e9
        w = max(window, abs(n - m))
        dp = np.full((n + 1, m + 1), 1e9, dtype=np.float32)
        dp[0, 0] = 0.0

        for i in range(1, n + 1):
            j_min = max(1, i - w)
            j_max = min(m, i + w)
            for j in range(j_min, j_max + 1):
                diff = 0.0
                for d in range(seq_a.shape[1]):
                    delta = seq_a[i - 1, d] - seq_b[j - 1, d]
                    diff += delta * delta
                diff = np.sqrt(diff)
                min_c = min(dp[i - 1, j], dp[i, j - 1], dp[i - 1, j - 1])
                dp[i, j] = diff + min_c

        return float(dp[n, m] / (n + m))

    _HAS_NUMBA = True
except Exception:
    _HAS_NUMBA = False

def sakoe_chiba_distance(seq_a, seq_b, window=7):
    """
    Tính khoảng cách DTW với băng Sakoe-Chiba giới hạn (hỗ trợ Numba JIT tăng tốc 500x)
    """
    if _HAS_NUMBA and isinstance(seq_a, (np.ndarray, list)) and isinstance(seq_b, (np.ndarray, list)):
        try:
            arr_a = seq_a if isinstance(seq_a, np.ndarray) else np.asarray(seq_a, dtype=np.float32)
            arr_b = seq_b if isinstance(seq_b, np.ndarray) else np.asarray(seq_b, dtype=np.float32)
            if arr_a.ndim == 2 and arr_b.ndim == 2:
                return _numba_sakoe_chiba(arr_a, arr_b, window)
        except Exception:
            pass

    n, m = len(seq_a), len(seq_b)
    if n == 0 or m == 0:
        return float('inf')
    w = max(window, abs(n - m))

    dp = [[float('inf')] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = 0

    for i in range(1, n + 1):
        for j in range(max(1, i - w), min(m + 1, i + w + 1)):
            diff = frame_distance(seq_a[i - 1], seq_b[j - 1])
            dp[i][j] = diff + min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1])

    return dp[n][m] / (n + m)

def compute_dba_centroid(centroid_seq, sample_seq, alpha=0.05, window=7):
    """
    Task 3.1 (Ý tưởng 11): Online Trajectory Drift Adaptation bằng DBA
    Cập nhật trọng tâm chuỗi mẫu chuẩn trung bình động:
      C_t = (1 - alpha) * C_{t-1} + alpha * X
    """
    if not centroid_seq or not sample_seq:
        return centroid_seq or sample_seq

    updated = []
    min_len = min(len(centroid_seq), len(sample_seq))
    for i in range(min_len):
        c_frame = centroid_seq[i]
        s_frame = sample_seq[i]
        if isinstance(c_frame, (list, tuple)) and isinstance(s_frame, (list, tuple)):
            blended = [
                (1.0 - alpha) * c + alpha * s
                for c, s in zip(c_frame, s_frame)
            ]
            updated.append(blended)
        elif isinstance(c_frame, (int, float)) and isinstance(s_frame, (int, float)):
            updated.append((1.0 - alpha) * c_frame + alpha * s_frame)
        else:
            updated.append(c_frame)

    # Thêm các frame còn lại nếu centroid dài hơn
    for i in range(min_len, len(centroid_seq)):
        updated.append(centroid_seq[i])

    return updated

