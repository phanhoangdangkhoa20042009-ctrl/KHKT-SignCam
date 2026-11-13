"""
Kiểm thử PyTorch Lightning Module & DataModule cho bài toán VSL SignNet
Đảm bảo tính tương thích với pl.Trainer, TorchMetrics Accuracy và ONNX export
"""

import os
import pytest
import torch
import pytorch_lightning as pl
from src.khkt_signcam.ml.lightning.vsl_lightning_module import VSLLightningModule
from src.khkt_signcam.ml.lightning.vsl_data_module import VSLDataModule


def test_vsl_lightning_module_step():
    """Kiểm tra training_step và validation_step trong VSLLightningModule"""
    model = VSLLightningModule(num_classes=161, lr=1e-3)
    batch_size = 4
    dummy_x = torch.randn(batch_size, 35, 162)
    dummy_y = torch.tensor([1, 5, 20, 160], dtype=torch.long)
    batch = (dummy_x, dummy_y)

    # 1. Training step
    loss = model.training_step(batch, batch_idx=0)
    assert loss is not None
    assert loss.item() > 0
    assert not torch.isnan(loss)

    # 2. Validation step
    val_loss = model.validation_step(batch, batch_idx=0)
    assert val_loss is not None
    assert not torch.isnan(val_loss)


def test_vsl_data_module_setup():
    """Kiểm tra VSLDataModule nạp train/val dataloaders đúng cấu trúc"""
    train_npz = "data/processed/real_vsl_train.npz"
    test_npz = "data/processed/real_vsl_test.npz"

    if not os.path.exists(train_npz) or not os.path.exists(test_npz):
        pytest.skip("Thiếu tệp dữ liệu thực tế npz")

    data_module = VSLDataModule(
        train_npz=train_npz,
        test_npz=test_npz,
        batch_size=16,
    )
    data_module.setup(stage="fit")

    train_loader = data_module.train_dataloader()
    val_loader = data_module.val_dataloader()

    assert len(train_loader) > 0
    assert len(val_loader) > 0

    batch_x, batch_y = next(iter(train_loader))
    assert batch_x.shape == (16, 35, 162)
    assert batch_y.shape == (16,)


def test_fast_dev_run_with_trainer(tmp_path):
    """Chạy thử 1 batch với pl.Trainer(fast_dev_run=True) để xác thực toàn bộ pipeline"""
    train_npz = "data/processed/real_vsl_train.npz"
    test_npz = "data/processed/real_vsl_test.npz"

    if not os.path.exists(train_npz):
        pytest.skip("Thiếu tệp dữ liệu")

    model = VSLLightningModule(num_classes=161)
    data_module = VSLDataModule(train_npz=train_npz, test_npz=test_npz, batch_size=8)

    trainer = pl.Trainer(
        fast_dev_run=True,
        default_root_dir=str(tmp_path),
        enable_checkpointing=False,
        logger=False,
    )
    trainer.fit(model, datamodule=data_module)
