"""
Test suite cho phân hệ Python CCDS src/khkt_signcam/
Kiểm tra cấu hình, trích xuất đặc trưng, Sakoe-Chiba DTW và DBA Centroid
"""

import math
import pytest
from src.khkt_signcam.config import (
    NUM_LANDMARKS,
    TARGET_SEQUENCE_LENGTH,
    SAKOE_CHIBA_WINDOW,
    PROJECT_ROOT,
    DATA_DIR,
    MODELS_DIR
)
from src.khkt_signcam.features.dtw_clustering import (
    sakoe_chiba_distance,
    frame_distance,
    compute_dba_centroid
)

def test_config_constants():
    """Kiểm tra tính nhất quán của tham số hệ thống"""
    assert NUM_LANDMARKS == 21
    assert TARGET_SEQUENCE_LENGTH == 35
    assert SAKOE_CHIBA_WINDOW == 7
    assert PROJECT_ROOT.exists()
    assert DATA_DIR.exists()
    assert MODELS_DIR.exists()

def test_frame_distance():
    """Kiểm tra khoảng cách giữa các frame đơn và đa chiều"""
    assert frame_distance(1.0, 1.0) == 0.0
    assert frame_distance(2.5, 1.5) == 1.0
    
    vec1 = [0.0, 0.0, 0.0]
    vec2 = [1.0, 2.0, 2.0]
    assert math.isclose(frame_distance(vec1, vec2), 3.0, abs_tol=1e-5)

def test_sakoe_chiba_dtw_distance():
    """Kiểm tra tính toán khoảng cách DTW với cửa sổ Sakoe-Chiba"""
    seq_a = [1.0, 2.0, 3.0, 4.0, 5.0]
    # Hai chuỗi giống hệt nhau có khoảng cách bằng 0
    assert sakoe_chiba_distance(seq_a, seq_a, window=7) == 0.0

    # Chuỗi có độ trễ thời gian (Warped)
    seq_b = [1.0, 1.0, 2.0, 3.0, 4.0, 5.0]
    d = sakoe_chiba_distance(seq_a, seq_b, window=7)
    assert d >= 0.0
    assert d < 1.0

    # Chuỗi vector đa chiều
    seq_vec_a = [[0.1, 0.2], [0.3, 0.4], [0.5, 0.6]]
    seq_vec_b = [[0.1, 0.2], [0.3, 0.4], [0.5, 0.6]]
    assert sakoe_chiba_distance(seq_vec_a, seq_vec_b, window=7) == 0.0

def test_dba_centroid_adaptation():
    """Task 3.1 (Ý tưởng 11): Kiểm tra thích ứng mẫu trung bình động DBA"""
    centroid = [[0.0, 0.0], [1.0, 1.0]]
    sample = [[1.0, 1.0], [2.0, 2.0]]
    alpha = 0.1

    adapted = compute_dba_centroid(centroid, sample, alpha=alpha)
    assert len(adapted) == 2
    # Frame 0: (1 - 0.1)*0 + 0.1*1 = 0.1
    assert math.isclose(adapted[0][0], 0.1, abs_tol=1e-5)
    assert math.isclose(adapted[0][1], 0.1, abs_tol=1e-5)
    # Frame 1: 0.9*1.0 + 0.1*2.0 = 1.1
    assert math.isclose(adapted[1][0], 1.1, abs_tol=1e-5)
    assert math.isclose(adapted[1][1], 1.1, abs_tol=1e-5)
