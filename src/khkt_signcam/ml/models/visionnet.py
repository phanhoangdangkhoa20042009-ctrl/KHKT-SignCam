"""
EssentialVisionNet: Mạng Nơ-ron Nhận diện Tiền Polymer Việt Nam & Vật thể Thiết yếu FPV
Hỗ trợ 6 mệnh giá tiền Polymer (10k, 20k, 50k, 100k, 200k, 500k) và 20 vật thể đời sống
"""

import torch
import torch.nn as nn


class EssentialVisionNet(nn.Module):
    """
    Input: (Batch, 32) - 32 đặc trưng màu sắc HSV tuần hoàn, tỷ lệ khung hình và texture
    Output: (Batch, 26) - 6 mệnh giá tiền + 20 vật thể thiết yếu
    """

    def __init__(self, num_classes=26, input_dim=32):
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(input_dim, 128),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.2),

            nn.Linear(128, 128),
            nn.BatchNorm1d(128),
            nn.ReLU(inplace=True),
            nn.Dropout(0.25),

            nn.Linear(128, 64),
            nn.BatchNorm1d(64),
            nn.ReLU(inplace=True),

            nn.Linear(64, num_classes),
        )

    def forward(self, x):
        return self.net(x)
