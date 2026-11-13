"""
SignNet: Kiến trúc Mạng Nơ-ron Tích hợp 1D-CNN và Bi-LSTM
Dành riêng cho Nhận diện Thủ ngữ VSL Góc nhìn thứ nhất (FPV) và Đa phương ngữ
"""

import torch
import torch.nn as nn


class SignNet(nn.Module):
    """
    SignNet Architecture:
    1. 1D Temporal Spatial Convolutions: Trích xuất đặc trưng cục bộ giữa các khớp xương
    2. Bidirectional LSTM: Học quan hệ phụ thuộc chuỗi thời gian hai chiều (Preparation -> Nucleus -> Hold)
    3. Temporal Pooling + Dense Head: Phân loại đa lớp trên 161 từ vựng VSL
    """

    def __init__(self, num_classes=161, input_dim=162, seq_len=35, hidden_dim=64):
        super().__init__()
        self.num_classes = num_classes
        self.seq_len = seq_len
        self.input_dim = input_dim

        # 1. Khối tích chập không gian - thời gian cục bộ (Spatial-Temporal 1D-CNN)
        self.conv_block = nn.Sequential(
            nn.Conv1d(in_channels=input_dim, out_channels=128, kernel_size=3, padding=1),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.2),
            nn.Conv1d(in_channels=128, out_channels=hidden_dim, kernel_size=3, padding=1),
            nn.BatchNorm1d(hidden_dim),
            nn.ReLU(inplace=True),
        )

        # 2. Khối chuỗi thời gian hai chiều (Bidirectional LSTM)
        self.lstm = nn.LSTM(
            input_size=hidden_dim,
            hidden_size=hidden_dim,
            num_layers=2,
            batch_first=True,
            bidirectional=True,
            dropout=0.2,
        )

        # 3. Phân loại đa lớp (Classifier Head)
        lstm_out_dim = hidden_dim * 2  # 64 * 2 = 128
        self.classifier = nn.Sequential(
            nn.Linear(lstm_out_dim, 128),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(128, num_classes),
        )

    def forward(self, x):
        """
        Input x: (Batch_size, 35, 162)
        Output: (Batch_size, num_classes)
        """
        # Đổi trục cho Conv1D: (B, T, C) -> (B, C, T)
        x_conv = x.transpose(1, 2)
        feats = self.conv_block(x_conv)  # (B, 64, 35)

        # Đổi trục lại cho LSTM: (B, C, T) -> (B, T, C)
        feats_seq = feats.transpose(1, 2)  # (B, 35, 64)

        # Chạy qua Bi-LSTM
        lstm_out, _ = self.lstm(feats_seq)  # (B, 35, 128)

        # Global Average Pooling theo chiều thời gian (Time Pooling)
        pooled = torch.mean(lstm_out, dim=1)  # (B, 128)

        # Phân loại
        logits = self.classifier(pooled)  # (B, num_classes)
        return logits
