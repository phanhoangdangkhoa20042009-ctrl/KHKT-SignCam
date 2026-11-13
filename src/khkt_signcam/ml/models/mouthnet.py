"""
MouthShapeNet: Mạng Nơ-ron Nhận diện Khuôn miệng & Âm vị Phát âm Tiếng Việt
Dành riêng cho Hệ thống Gia sư Phát âm (Speech Tutor) và Trợ thính SignCam
Phân tích 15 khung hình chuỗi chuyển động môi (20 điểm MediaPipe Face Mesh = 40 tọa độ x, y)
Phân loại 12 nguyên âm tiếng Việt (a, ă, â, e, ê, i, o, ô, ơ, u, ư, y)
và 6 trạng thái khẩu hình (Mở rộng, Tròn môi, Bẹt môi, Cắn răng, Chạm lưỡi, Trung tính)
"""

import torch
import torch.nn as nn


class MouthShapeNet(nn.Module):
    """
    Input: (Batch, 15, 40) - 15 frames, mỗi frame gồm 40 đặc trưng tọa độ chuẩn hóa của môi
    Output:
      - vowel_logits: (Batch, 12) - Xác suất 12 nguyên âm tiếng Việt
      - shape_logits: (Batch, 6) - Xác suất 6 trạng thái khẩu hình
    """

    def __init__(self, num_vowels=12, num_shapes=6, input_dim=40, seq_len=15, hidden_dim=48):
        super().__init__()
        self.seq_len = seq_len
        self.input_dim = input_dim

        # 1. Temporal 1D-CNN trích xuất biến thiên khoảng mở môi và bề rộng môi
        self.conv = nn.Sequential(
            nn.Conv1d(input_dim, 64, kernel_size=3, padding=1),
            nn.BatchNorm1d(64),
            nn.ReLU(inplace=True),
            nn.Dropout(0.15),
            nn.Conv1d(64, hidden_dim, kernel_size=3, padding=1),
            nn.BatchNorm1d(hidden_dim),
            nn.ReLU(inplace=True),
        )

        # 2. Bi-GRU học quy luật co giãn khẩu hình theo thời gian
        self.gru = nn.GRU(
            input_size=hidden_dim,
            hidden_size=hidden_dim,
            num_layers=2,
            batch_first=True,
            bidirectional=True,
            dropout=0.15,
        )

        # 3. Attention Pooling
        self.attention = nn.Sequential(
            nn.Linear(hidden_dim * 2, 32),
            nn.Tanh(),
            nn.Linear(32, 1),
        )

        # 4. Multi-task Heads
        gru_dim = hidden_dim * 2  # 96
        self.fc_shared = nn.Sequential(
            nn.Linear(gru_dim, 64),
            nn.BatchNorm1d(64),
            nn.ReLU(inplace=True),
            nn.Dropout(0.2),
        )

        self.vowel_head = nn.Linear(64, num_vowels)
        self.shape_head = nn.Linear(64, num_shapes)

    def forward(self, x):
        """
        Input x: (Batch, 15, 40)
        Returns:
            vowel_logits: (Batch, 12)
            shape_logits: (Batch, 6)
        """
        # Conv1d: (B, T, C) -> (B, C, T)
        x_trans = x.transpose(1, 2)
        conv_out = self.conv(x_trans)  # (B, 48, 15)

        # GRU: (B, C, T) -> (B, T, C)
        gru_in = conv_out.transpose(1, 2)  # (B, 15, 48)
        gru_out, _ = self.gru(gru_in)  # (B, 15, 96)

        # Attention weights
        attn_scores = self.attention(gru_out)  # (B, 15, 1)
        attn_weights = torch.softmax(attn_scores, dim=1)  # (B, 15, 1)
        pooled = torch.sum(gru_out * attn_weights, dim=1)  # (B, 96)

        # Shared representation
        shared = self.fc_shared(pooled)  # (B, 64)

        # Dual Heads
        vowel_logits = self.vowel_head(shared)
        shape_logits = self.shape_head(shared)

        return vowel_logits, shape_logits
