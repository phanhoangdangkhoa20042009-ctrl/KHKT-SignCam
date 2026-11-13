"""
VSLLightningModule: Chuẩn hóa Huấn luyện & Đánh giá SignNet bằng PyTorch Lightning
Tích hợp TorchMetrics (Top-1, Top-3 Accuracy) và Cosine Annealing LR Scheduler
"""

import pytorch_lightning as pl
import torch
import torch.nn as nn
from torchmetrics.classification import MulticlassAccuracy

from src.khkt_signcam.ml.models.signnet import SignNet


class VSLLightningModule(pl.LightningModule):
    """
    LightningModule cho bài toán phân loại thủ ngữ VSL trên SignNet (161 lớp)
    """

    def __init__(
        self,
        num_classes=161,
        lr=1e-3,
        weight_decay=1e-4,
        max_epochs=50,
        label_smoothing=0.1,
    ):
        super().__init__()
        self.save_hyperparameters()

        self.num_classes = num_classes
        self.lr = lr
        self.weight_decay = weight_decay
        self.max_epochs = max_epochs

        # Khởi tạo mô hình nơ-ron lõi
        self.model = SignNet(num_classes=num_classes)
        self.criterion = nn.CrossEntropyLoss(label_smoothing=label_smoothing)

        # TorchMetrics theo dõi độ chính xác
        self.train_acc = MulticlassAccuracy(num_classes=num_classes, top_k=1)
        self.val_acc_top1 = MulticlassAccuracy(num_classes=num_classes, top_k=1)
        self.val_acc_top3 = MulticlassAccuracy(num_classes=num_classes, top_k=3)

    def forward(self, x):
        return self.model(x)

    def training_step(self, batch, batch_idx):
        x, y = batch
        logits = self(x)
        loss = self.criterion(logits, y)

        self.train_acc(logits, y)
        self.log("train_loss", loss, on_step=False, on_epoch=True, prog_bar=True)
        self.log("train_acc", self.train_acc, on_step=False, on_epoch=True, prog_bar=True)
        return loss

    def validation_step(self, batch, batch_idx):
        x, y = batch
        logits = self(x)
        loss = self.criterion(logits, y)

        self.val_acc_top1(logits, y)
        self.val_acc_top3(logits, y)

        self.log("val_loss", loss, on_step=False, on_epoch=True, prog_bar=True)
        self.log("val_acc", self.val_acc_top1, on_step=False, on_epoch=True, prog_bar=True)
        self.log("val_acc_top3", self.val_acc_top3, on_step=False, on_epoch=True, prog_bar=True)
        return loss

    def test_step(self, batch, batch_idx):
        return self.validation_step(batch, batch_idx)

    def configure_optimizers(self):
        optimizer = torch.optim.AdamW(
            self.parameters(),
            lr=self.lr,
            weight_decay=self.weight_decay,
        )
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
            optimizer,
            T_max=self.max_epochs,
            eta_min=1e-5,
        )
        return {
            "optimizer": optimizer,
            "lr_scheduler": {
                "scheduler": scheduler,
                "interval": "epoch",
            },
        }
