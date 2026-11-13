"""
Kiểm thử Mô-đun Học Tăng Cường & Tinh chỉnh Thích Ứng (Continuous Active Learner)
"""

import os
import pytest
import numpy as np
import torch
from src.khkt_signcam.ml.continuous_active_learner import ContinuousActiveLearner
from src.khkt_signcam.ml.models.signnet import SignNet


def test_continuous_learner_buffer_operations(tmp_path):
    learner = ContinuousActiveLearner(max_buffer_size=10)

    # Thêm 5 mẫu hợp lệ
    dummy_sample = np.random.randn(35, 162).astype(np.float32)
    for i in range(5):
        learner.add_sample(dummy_sample, label_idx=i % 3)

    assert len(learner.samples) == 5

    # Lưu và nạp lại buffer
    buf_file = os.path.join(tmp_path, "test_calib.npz")
    saved = learner.save_buffer(buf_file)
    assert saved is True
    assert os.path.exists(buf_file)

    learner_2 = ContinuousActiveLearner()
    count = learner_2.load_buffer(buf_file)
    assert count == 5
    assert len(learner_2.samples) == 5


def test_continuous_learner_input_validation():
    learner = ContinuousActiveLearner()
    invalid_sample = np.random.randn(20, 162)  # Sai sequence length
    with pytest.raises(ValueError, match="Kích thước mẫu không hợp lệ"):
        learner.add_sample(invalid_sample, label_idx=0)


def test_continuous_learner_fine_tuning():
    learner = ContinuousActiveLearner()
    for i in range(8):
        sample = np.random.randn(35, 162).astype(np.float32)
        learner.add_sample(sample, label_idx=i % 2)

    model = SignNet(num_classes=161)
    res = learner.fine_tune(model, epochs=3, lr=1e-3)

    assert res["status"] == "SUCCESS"
    assert res["samples_tuned"] == 8
    assert res["final_loss"] >= 0.0
