"""
Unit test kiểm thử Lộ trình học tăng dần (Curriculum Schedule) & Trainer
"""

import pytest
import pytorch_lightning as pl
from src.khkt_signcam.models.vsl_textbook_trainer import (
    CURRICULUM_SCHEDULE,
    train_curriculum_stage
)
from src.khkt_signcam.models.vsl_signnet2 import SignNet2
from src.khkt_signcam.models.vsl_textbook_dataset import VSLTextbookCurriculum


def test_curriculum_schedule_stages():
    assert len(CURRICULUM_SCHEDULE) == 5
    for idx, stage in enumerate(CURRICULUM_SCHEDULE, start=1):
        assert stage["stage"] == idx
        assert "name" in stage
        assert 1 <= stage["max_difficulty"] <= 4
        assert stage["epochs"] > 0
        assert stage["lr"] > 0


def test_trainer_fast_dev_run():
    # Kiểm tra vòng lặp huấn luyện hoạt động không lỗi với fast_dev_run=True
    num_classes = VSLTextbookCurriculum().num_classes
    model = SignNet2(in_features=162, num_coarse_classes=10, num_fine_classes=num_classes)
    trained_model, trainer = train_curriculum_stage(
        stage_idx=1,
        model=model,
        samples_per_class=2,
        batch_size=8,
        fast_dev_run=True
    )

    assert trained_model is not None
    assert trainer is not None
    assert isinstance(trained_model, pl.LightningModule)
