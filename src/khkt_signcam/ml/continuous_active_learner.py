"""
Continuous Active Learner: Học Tăng Cường & Tinh chỉnh Thích Ứng Cá Nhân Hóa (On-Device Few-Shot Calibration)
Dành cho Dự án KHKT SignCam
Cho phép người dùng Điếc hoặc Khiếm thính cá nhân hóa cử chỉ tay theo phương ngữ địa phương
hoặc đặc điểm khớp xương cá nhân mà không làm mất đi tri thức nền tảng của 161 từ vựng VSL.
"""

import os
import sys
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader, TensorDataset

from src.khkt_signcam.ml.models.signnet import SignNet

CALIBRATION_BUFFER_PATH = "data/processed/user_calibration_samples.npz"


class ContinuousActiveLearner:
    """
    Quản lý bộ nhớ đệm mẫu cá nhân hóa và tinh chỉnh đầu phân loại (Head Fine-tuning)
    """

    def __init__(self, num_classes=161, seq_len=35, feature_dim=162, max_buffer_size=200):
        self.num_classes = num_classes
        self.seq_len = seq_len
        self.feature_dim = feature_dim
        self.max_buffer_size = max_buffer_size

        self.samples = []
        self.labels = []

    def add_sample(self, sequence, label_idx):
        """Thêm một mẫu cử chỉ mới (35 x 162) vào bộ nhớ hiệu chỉnh"""
        seq_arr = np.array(sequence, dtype=np.float32)
        if seq_arr.shape != (self.seq_len, self.feature_dim):
            raise ValueError(f"Kích thước mẫu không hợp lệ: Cần ({self.seq_len}, {self.feature_dim}), nhận được {seq_arr.shape}")

        if len(self.samples) >= self.max_buffer_size:
            self.samples.pop(0)
            self.labels.pop(0)

        self.samples.append(seq_arr)
        self.labels.append(int(label_idx))

    def save_buffer(self, path=CALIBRATION_BUFFER_PATH):
        """Lưu bộ nhớ đệm mẫu người dùng ra file .npz an toàn (Disk Shield)"""
        if not self.samples:
            return False
        os.makedirs(os.path.dirname(path), exist_ok=True)
        np.savez_compressed(
            path,
            data=np.stack(self.samples, axis=0),
            labels=np.array(self.labels, dtype=np.int64),
        )
        return True

    def load_buffer(self, path=CALIBRATION_BUFFER_PATH):
        """Nạp các mẫu đã lưu trước đó"""
        if not os.path.exists(path):
            return 0
        loaded = np.load(path)
        data = loaded["data"]
        labels = loaded["labels"]
        self.samples = list(data)
        self.labels = list(labels)
        return len(self.samples)

    def fine_tune(self, model, epochs=5, lr=5e-4):
        """
        Đóng băng thân mạng (Frozen Backbone: 1D-CNN + Bi-LSTM)
        Chỉ tinh chỉnh lớp phân loại (Classifier Head) để thích ứng phương ngữ nhanh trong < 2 giây
        """
        if len(self.samples) < 2:
            return {"status": "INSUFFICIENT_SAMPLES", "count": len(self.samples)}

        # 1. Đóng băng các lớp biểu diễn đặc trưng
        for param in model.conv_block.parameters():
            param.requires_grad = False
        for param in model.lstm.parameters():
            param.requires_grad = False

        # Chỉ mở gradient cho Classifier
        for param in model.classifier.parameters():
            param.requires_grad = True

        optimizer = torch.optim.AdamW(model.classifier.parameters(), lr=lr, weight_decay=1e-4)
        criterion = nn.CrossEntropyLoss()

        X = torch.from_numpy(np.stack(self.samples, axis=0))
        y = torch.from_numpy(np.array(self.labels, dtype=np.int64))
        loader = DataLoader(TensorDataset(X, y), batch_size=min(16, len(self.samples)), shuffle=True)

        model.train()
        losses = []
        for epoch in range(epochs):
            epoch_loss = 0.0
            for bx, by in loader:
                optimizer.zero_grad()
                logits = model(bx)
                loss = criterion(logits, by)
                loss.backward()
                optimizer.step()
                epoch_loss += loss.item()
            losses.append(epoch_loss / len(loader))

        return {
            "status": "SUCCESS",
            "samples_tuned": len(self.samples),
            "initial_loss": round(losses[0], 4),
            "final_loss": round(losses[-1], 4),
            "improved": bool(losses[-1] <= losses[0]),
        }
