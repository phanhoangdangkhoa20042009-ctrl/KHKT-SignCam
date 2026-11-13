"""
VSLDataModule: Quản lý Luồng Dữ liệu Chuẩn hóa PyTorch Lightning cho VSL Dataset
"""

import os
import pytorch_lightning as pl
from torch.utils.data import DataLoader

from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset


class VSLDataModule(pl.LightningDataModule):
    """
    DataModule nạp dữ liệu cử chỉ VSL thực tế và phân tách tập Train/Validation/Test
    """

    def __init__(
        self,
        train_npz="data/processed/real_vsl_train.npz",
        test_npz="data/processed/real_vsl_test.npz",
        batch_size=32,
        num_workers=0,
    ):
        super().__init__()
        self.train_npz = train_npz
        self.test_npz = test_npz
        self.batch_size = batch_size
        self.num_workers = num_workers

        self.train_dataset = None
        self.val_dataset = None
        self.test_dataset = None

    def setup(self, stage=None):
        if stage in (None, "fit"):
            self.train_dataset = VSLDataset(self.train_npz, augment=True)
            self.val_dataset = VSLDataset(self.test_npz, augment=False)

        if stage in (None, "test"):
            self.test_dataset = VSLDataset(self.test_npz, augment=False)

    def train_dataloader(self):
        return DataLoader(
            self.train_dataset,
            batch_size=self.batch_size,
            shuffle=True,
            num_workers=self.num_workers,
        )

    def val_dataloader(self):
        return DataLoader(
            self.val_dataset,
            batch_size=self.batch_size,
            shuffle=False,
            num_workers=self.num_workers,
        )

    def test_dataloader(self):
        return DataLoader(
            self.test_dataset,
            batch_size=self.batch_size,
            shuffle=False,
            num_workers=self.num_workers,
        )
