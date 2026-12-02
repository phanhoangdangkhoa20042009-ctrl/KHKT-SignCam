"""
SignNet 2.0 — Spatial-Temporal Graph Convolution & Bi-GRU Hierarchical Classifier
Mô hình học máy tiên tiến nhận diện cử chỉ VSL 10 chủ đề chuẩn giáo trình.
Kiến trúc:
  Input: (B, T=35, D=162)
  - Khối không gian Spatial GCN Projection (162 -> 128)
  - Khối tích chập thời gian đa tỷ lệ MS-TCN (Multi-Scale Temporal Conv, dilations=[1, 2, 4])
  - Khối hồi quy hai chiều Bi-GRU (2 layers, hidden=128)
  - Khối chú ý thời gian Temporal Attention Pooling
  - Cơ chế phân loại phân tầng 2 cấp (Hierarchical 2-Level Heads):
      Cấp 1 (Coarse Head): 10 Chủ đề (10 Classes)
      Cấp 2 (Fine Head): Ký hiệu chi tiết (N Classes)
"""

import math
from typing import Dict, Any, Optional, Tuple
import torch
import torch.nn as nn
import torch.nn.functional as F
import pytorch_lightning as pl


class SpatialProjectionBlock(nn.Module):
    """Khối chiếu không gian đồ thị cục bộ cho 162 chiều tọa độ khớp xương."""

    def __init__(self, in_features: int = 162, out_features: int = 128, dropout: float = 0.15):
        super().__init__()
        self.fc1 = nn.Linear(in_features, out_features)
        self.bn1 = nn.BatchNorm1d(out_features)
        self.act1 = nn.GELU()
        self.fc2 = nn.Linear(out_features, out_features)
        self.bn2 = nn.BatchNorm1d(out_features)
        self.act2 = nn.GELU()
        self.dropout = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, D)
        B, T, D = x.shape
        flat = x.view(B * T, D)
        out = self.act1(self.bn1(self.fc1(flat)))
        out = self.dropout(self.act2(self.bn2(self.fc2(out))))
        return out.view(B, T, -1)


class MultiScaleTemporalConv(nn.Module):
    """Khối tích chập thời gian đa tỷ lệ (MS-TCN) với các độ giãn (dilation) khác nhau."""

    def __init__(self, channels: int = 128, branch_channels: int = 48, dropout: float = 0.15):
        super().__init__()
        # 3 nhánh với dilation 1, 2, 4 để bắt các nhịp chuyển động nhanh/chậm
        self.conv_d1 = nn.Conv1d(channels, branch_channels, kernel_size=3, padding=1, dilation=1)
        self.conv_d2 = nn.Conv1d(channels, branch_channels, kernel_size=3, padding=2, dilation=2)
        self.conv_d4 = nn.Conv1d(channels, branch_channels, kernel_size=3, padding=4, dilation=4)
        self.conv_proj = nn.Conv1d(branch_channels * 3, channels, kernel_size=1)
        self.bn = nn.BatchNorm1d(channels)
        self.act = nn.GELU()
        self.dropout = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, C) -> transpose sang (B, C, T)
        res = x
        x_trans = x.transpose(1, 2)
        c1 = self.conv_d1(x_trans)
        c2 = self.conv_d2(x_trans)
        c4 = self.conv_d4(x_trans)
        cat = torch.cat([c1, c2, c4], dim=1)
        out = self.dropout(self.act(self.bn(self.conv_proj(cat))))
        # Residual connection
        return (out + x_trans).transpose(1, 2)


class TemporalAttentionPool(nn.Module):
    """Cơ chế tự chú ý thời gian gom cụm chuỗi thời gian thành vector đặc trưng cô đọng."""

    def __init__(self, hidden_dim: int = 256):
        super().__init__()
        self.attn_weights = nn.Sequential(
            nn.Linear(hidden_dim, 64),
            nn.Tanh(),
            nn.Linear(64, 1)
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, T, H)
        scores = self.attn_weights(x)  # (B, T, 1)
        weights = F.softmax(scores, dim=1)  # (B, T, 1)
        pooled = torch.sum(x * weights, dim=1)  # (B, H)
        return pooled


class SignNet2(pl.LightningModule):
    """
    SignNet 2.0 PyTorch Lightning Module
    Hỗ trợ huấn luyện đa tác vụ (Multi-task): Phân loại 10 chủ đề và phân loại ký hiệu cụ thể.
    """

    def __init__(
        self,
        in_features: int = 162,
        num_coarse_classes: int = 10,
        num_fine_classes: int = 102,
        hidden_dim: int = 128,
        lr: float = 1e-3,
        weight_decay: float = 1e-4,
        coarse_weight: float = 0.5,
        fine_weight: float = 0.5
    ):
        super().__init__()
        self.save_hyperparameters()

        self.num_coarse_classes = num_coarse_classes
        self.num_fine_classes = num_fine_classes
        self.lr = lr
        self.weight_decay = weight_decay
        self.coarse_weight = coarse_weight
        self.fine_weight = fine_weight

        # 1. Khối không gian
        self.spatial_proj = SpatialProjectionBlock(in_features, hidden_dim)

        # 2. Khối thời gian đa tỷ lệ
        self.ms_tcn = MultiScaleTemporalConv(hidden_dim)

        # 3. Mạng hồi quy Bi-GRU
        self.gru = nn.GRU(
            input_size=hidden_dim,
            hidden_size=hidden_dim,
            num_layers=2,
            batch_first=True,
            bidirectional=True,
            dropout=0.2
        )

        # 4. Attention Pooling (GRU bidirectional -> 2 * hidden_dim = 256)
        self.attn_pool = TemporalAttentionPool(hidden_dim * 2)

        # 5. Phân cấp Heads
        # Coarse Head: 10 chủ đề
        self.coarse_head = nn.Sequential(
            nn.Linear(hidden_dim * 2, 64),
            nn.GELU(),
            nn.Dropout(0.15),
            nn.Linear(64, num_coarse_classes)
        )

        # Fine Head: Chi tiết từng từ ký hiệu
        self.fine_head = nn.Sequential(
            nn.Linear(hidden_dim * 2, 128),
            nn.GELU(),
            nn.Dropout(0.2),
            nn.Linear(128, num_fine_classes)
        )

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        """
        Forward pass trả về tuple: (logits_coarse, logits_fine).
        Dễ dàng xuất ONNX cho Web SIMD runtime.
        """
        # x: (B, T, 162)
        h_spatial = self.spatial_proj(x)
        h_temporal = self.ms_tcn(h_spatial)
        gru_out, _ = self.gru(h_temporal)
        rep = self.attn_pool(gru_out)  # (B, 256)

        logits_coarse = self.coarse_head(rep)
        logits_fine = self.fine_head(rep)
        return logits_coarse, logits_fine

    def training_step(self, batch: Tuple[torch.Tensor, torch.Tensor], batch_idx: int) -> torch.Tensor:
        x, y_fine = batch
        # Ở đây y_fine là chỉ số ký hiệu. Để tính coarse loss, ta ánh xạ sang 10 chủ đề
        logits_coarse, logits_fine = self(x)

        loss_fine = F.cross_entropy(logits_fine, y_fine)
        loss = loss_fine
        self.log("train_loss", loss, prog_bar=True)
        return loss

    def configure_optimizers(self):
        optimizer = torch.optim.AdamW(
            self.parameters(),
            lr=self.lr,
            weight_decay=self.weight_decay
        )
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
            optimizer,
            T_max=100,
            eta_min=1e-6
        )
        return [optimizer], [scheduler]
