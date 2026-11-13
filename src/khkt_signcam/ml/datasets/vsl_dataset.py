"""
PyTorch Dataset cho Dữ liệu Thủ ngữ VSL (Góc nhìn thứ nhất FPV & Người Điếc Thực Tế)
Hỗ trợ Data Augmentation (Joint Jitter, Scaling, Masking) để tăng cường độ tổng quát hóa
"""

import os
import numpy as np
import torch
from torch.utils.data import Dataset


class VSLDataset(Dataset):
    """
    Dataset nạp chuỗi đặc trưng động học VSL (35 timesteps x 162 chiều)
    """

    def __init__(self, npz_path, augment=False, jitter_std=0.008, scale_range=(0.95, 1.05)):
        super().__init__()
        if not os.path.exists(npz_path):
            raise FileNotFoundError(f"Không tìm thấy tệp dataset: {npz_path}")

        data = np.load(npz_path)
        self.sequences = data["sequences"].astype(np.float32)  # Shape: (N, 35, 162)
        self.labels = data["labels"].astype(np.int64)          # Shape: (N,)
        self.augment = augment
        self.jitter_std = jitter_std
        self.scale_range = scale_range

    def __len__(self):
        return len(self.labels)

    def __getitem__(self, idx):
        seq = self.sequences[idx].copy()
        label = int(self.labels[idx])

        if self.augment:
            seq = self._apply_augmentation(seq)

        tensor_seq = torch.from_numpy(seq).float()
        tensor_label = torch.tensor(label, dtype=torch.long)
        return tensor_seq, tensor_label

    def _apply_augmentation(self, seq):
        """
        Áp dụng các kỹ thuật tăng cường dữ liệu cử chỉ sinh học:
        1. Nhiễu tọa độ không gian (Joint Gaussian Jitter)
        2. Co giãn tỷ lệ cơ thể (Anthropometric Scaling)
        3. Ẩn ngẫu nhiên khung hình (Temporal Frame Drop)
        """
        # 1. Spatial Jitter
        if np.random.rand() > 0.3:
            noise = np.random.normal(0, self.jitter_std, size=seq.shape).astype(np.float32)
            seq = seq + noise

        # 2. Scale
        if np.random.rand() > 0.4:
            scale = np.random.uniform(self.scale_range[0], self.scale_range[1])
            seq = seq * scale

        # 3. Temporal Masking (giả lập mất frame do camera mũ rung lắc)
        if np.random.rand() > 0.6:
            drop_idx = np.random.randint(0, seq.shape[0])
            if drop_idx > 0 and drop_idx < seq.shape[0] - 1:
                # Nội suy từ 2 frame lân cận
                seq[drop_idx] = (seq[drop_idx - 1] + seq[drop_idx + 1]) / 2.0

        return seq
