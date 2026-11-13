"""
AudioMelNet: Mạng Nơ-ron Tích chập 2D-CNN trên Log-Mel Spectrogram
Nhận diện 15 loại âm thanh môi trường, còi báo cháy, và phân loại 5 nhu cầu tiếng khóc trẻ sơ sinh
"""

import torch
import torch.nn as nn


class AudioMelNet(nn.Module):
    """
    Input: (Batch, 1, 128, 64) - 1 kênh phổ Log-Mel, 128 dải tần số, 64 bước thời gian
    Output: (Batch, 15) - Phân loại 15 nhóm âm thanh môi trường & y tế
    """

    def __init__(self, num_classes=15):
        super().__init__()
        self.features = nn.Sequential(
            # Block 1
            nn.Conv2d(1, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2, 2),  # (B, 32, 64, 32)
            nn.Dropout2d(0.1),

            # Block 2
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(inplace=True),
            nn.MaxPool2d(2, 2),  # (B, 64, 32, 16)
            nn.Dropout2d(0.15),

            # Block 3
            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(inplace=True),
            nn.AdaptiveAvgPool2d((1, 1)),  # (B, 128, 1, 1)
        )

        self.classifier = nn.Sequential(
            nn.Flatten(),
            nn.Linear(128, 64),
            nn.BatchNorm1d(64),
            nn.ReLU(inplace=True),
            nn.Dropout(0.3),
            nn.Linear(64, num_classes),
        )

    def forward(self, x):
        feats = self.features(x)
        logits = self.classifier(feats)
        return logits
