"""
Bộ kiểm thử tự động toàn diện cho quy trình huấn luyện và đánh giá mô hình thực tế
(VSL Real Training Pipeline Tests)
"""

import math
import numpy as np
import pytest

from src.khkt_signcam.config import TARGET_SEQUENCE_LENGTH, SAKOE_CHIBA_WINDOW
from src.khkt_signcam.data.download_real_vsl import (
    convert_frame_1605_to_162,
    resample_sequence_60_to_35,
    extract_arm_features,
    extract_hand_features,
    dist3d,
    angle3d,
)
from src.khkt_signcam.models.train_real_model import (
    train_class_centroid_dba,
    dba_iteration
)
from src.khkt_signcam.features.dtw_clustering import sakoe_chiba_distance

def test_dist3d_and_angle3d():
    """Kiểm tra độ chính xác của toán học không gian 3 chiều"""
    p1 = [0.0, 0.0, 0.0]
    p2 = [1.0, 2.0, 2.0]
    assert math.isclose(dist3d(p1, p2), 3.0, abs_tol=1e-5)

    # Góc vuông 90 độ (pi / 2 rad)
    a = [1.0, 0.0, 0.0]
    b = [0.0, 0.0, 0.0]
    c = [0.0, 1.0, 0.0]
    ang = angle3d(a, b, c)
    assert math.isclose(ang, math.pi / 2, abs_tol=1e-5)

def test_convert_frame_1605_to_162():
    """Kiểm tra hàm chuyển đổi frame 1,605 sang 162 chiều SignCam"""
    raw_frame = np.zeros(1605, dtype=np.float32)

    # Điền tọa độ tay và vai giả lập hợp lệ
    # 0..75: Pose (vai trái 11, vai phải 12, khuỷu trái 13, khuỷu phải 14, cổ tay trái 15, cổ tay phải 16)
    pose = np.zeros((25, 3), dtype=np.float32)
    pose[11] = [0.6, 0.4, 0.0]   # vai trái
    pose[12] = [0.4, 0.4, 0.0]   # vai phải
    pose[13] = [0.7, 0.6, 0.0]   # khuỷu trái
    pose[14] = [0.3, 0.6, 0.0]   # khuỷu phải
    pose[15] = [0.7, 0.8, 0.0]   # cổ tay trái
    pose[16] = [0.3, 0.8, 0.0]   # cổ tay phải
    raw_frame[0:75] = pose.flatten()

    # Bàn tay phải: 1542:1605 (21 x 3)
    rh = np.zeros((21, 3), dtype=np.float32)
    rh[0] = [0.3, 0.8, 0.0]  # wrist
    rh[9] = [0.3, 0.7, 0.0]  # middle MCP (scale = 0.1)
    raw_frame[1542:1605] = rh.flatten()

    converted = convert_frame_1605_to_162(raw_frame)
    assert len(converted) == 162

    # Kiểm tra cờ hiện diện
    assert converted[0] == 1.0   # Left arm presence
    assert converted[10] == 1.0  # Right arm presence
    assert converted[157] == 1.0 # Right hand presence (index 89 + 68 = 157)
    assert not any(math.isnan(x) for x in converted)

def test_resample_sequence_60_to_35():
    """Kiểm tra tính toàn vẹn khi resample chuỗi từ 60 về 35 timesteps"""
    dummy_seq = np.random.uniform(-1.0, 1.0, (60, 162)).astype(np.float32)
    resampled = resample_sequence_60_to_35(dummy_seq, target_len=TARGET_SEQUENCE_LENGTH)

    assert resampled.shape == (35, 162)
    # Khung đầu và khung cuối phải xấp xỉ bảo toàn
    assert np.allclose(resampled[0], dummy_seq[0], atol=1e-4)
    assert np.allclose(resampled[-1], dummy_seq[-1], atol=1e-4)

def test_dba_centroid_convergence():
    """Kiểm tra thuật toán Sakoe-Chiba DBA tìm trọng tâm hội tụ"""
    base_pattern = np.sin(np.linspace(0, 2 * np.pi, TARGET_SEQUENCE_LENGTH))
    
    # Tạo 5 chuỗi biến thiên từ cùng một cử chỉ
    cluster_seqs = []
    for k in range(5):
        noise = np.random.normal(0, 0.05, (TARGET_SEQUENCE_LENGTH, 162)).astype(np.float32)
        seq = np.zeros((TARGET_SEQUENCE_LENGTH, 162), dtype=np.float32)
        for t in range(TARGET_SEQUENCE_LENGTH):
            seq[t, 0] = base_pattern[t] + noise[t, 0]
            seq[t, 10] = base_pattern[t] + noise[t, 10]
        cluster_seqs.append(seq)

    centroid, mean_intra, std_intra, thresh = train_class_centroid_dba(cluster_seqs, max_iters=3)

    assert centroid.shape == (TARGET_SEQUENCE_LENGTH, 162)
    assert thresh > mean_intra
    assert mean_intra >= 0.0
    
    # Khoảng cách từ một chuỗi trong cụm tới centroid phải nhỏ hơn chuỗi ngẫu nhiên không liên quan
    unrelated_seq = np.random.uniform(5.0, 10.0, (TARGET_SEQUENCE_LENGTH, 162)).astype(np.float32)
    d_intra = sakoe_chiba_distance(cluster_seqs[0].tolist(), centroid.tolist(), window=SAKOE_CHIBA_WINDOW)
    d_unrelated = sakoe_chiba_distance(unrelated_seq.tolist(), centroid.tolist(), window=SAKOE_CHIBA_WINDOW)
    assert d_intra < d_unrelated
