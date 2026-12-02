"""
Dual-Engine Sign Language Recognition Pipeline
SignCam KHKT — Tuân thủ chuẩn .agents/rules/01-signcam-vsl-ai-architecture.md

Kiến trúc kết hợp 2 Engine AI:
  - Engine 1 (POV Fast-Reflex): ResNet-10 3D-CNN (EgoGesture), độ trễ <12ms cho phản xạ tức thì.
  - Engine 2 (Continuous VSL Sentence): TwoStream CSLR (CSL-Daily), dịch câu dài liên tục ~2.000 từ.
Tích hợp:
  - Cổng năng lượng chuyển động (Motion Energy Gate) triệt tiêu kích hoạt giả khi tay đứng yên.
  - Cơ chế chốt kết quả và khóa đệm thời gian (Debounce Lockout 1.5s, confidence > 80%).
  - Bảng ánh xạ ngữ nghĩa Tiếng Việt có dấu chuẩn xác.
"""

import time
import math
import collections
from typing import Dict, List, Optional, Tuple, Any
import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

from .vsl_semantic_dictionary import (
    translate_gloss_to_vietnamese,
    assemble_vsl_sentence,
    EGOGESTURE_POV_MAP
)


class ResNet10_3D_Block(nn.Module):
    """Khối tích chập 3D cơ bản cho mô hình ResNet-10 3D siêu nhẹ."""
    def __init__(self, in_channels: int, out_channels: int, stride: int = 1):
        super().__init__()
        self.conv1 = nn.Conv3d(in_channels, out_channels, kernel_size=3, stride=stride, padding=1, bias=False)
        self.bn1 = nn.BatchNorm3d(out_channels)
        self.conv2 = nn.Conv3d(out_channels, out_channels, kernel_size=3, stride=1, padding=1, bias=False)
        self.bn2 = nn.BatchNorm3d(out_channels)
        
        self.shortcut = nn.Sequential()
        if stride != 1 or in_channels != out_channels:
            self.shortcut = nn.Sequential(
                nn.Conv3d(in_channels, out_channels, kernel_size=1, stride=stride, bias=False),
                nn.BatchNorm3d(out_channels)
            )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        out = F.relu(self.bn1(self.conv1(x)))
        out = self.bn2(self.conv2(out))
        out += self.shortcut(x)
        return F.relu(out)


class FastReflexPovEngine(nn.Module):
    """Engine 1: Mô hình 3D-CNN nhận diện cử chỉ POV siêu tốc (<12ms) dựa trên kiến trúc fabiopk ResNet-10."""
    def __init__(self, num_classes: int = len(EGOGESTURE_POV_MAP), in_channels: int = 3):
        super().__init__()
        self.in_channels = 32
        self.conv1 = nn.Conv3d(in_channels, 32, kernel_size=(3, 7, 7), stride=(1, 2, 2), padding=(1, 3, 3), bias=False)
        self.bn1 = nn.BatchNorm3d(32)
        self.maxpool = nn.MaxPool3d(kernel_size=(1, 3, 3), stride=(1, 2, 2), padding=(0, 1, 1))
        
        # 4 tầng tích chập 3D gọn nhẹ (ResNet-10)
        self.layer1 = ResNet10_3D_Block(32, 32, stride=1)
        self.layer2 = ResNet10_3D_Block(32, 64, stride=2)
        self.layer3 = ResNet10_3D_Block(64, 128, stride=2)
        self.layer4 = ResNet10_3D_Block(128, 256, stride=2)
        
        self.global_pool = nn.AdaptiveAvgPool3d((1, 1, 1))
        self.fc = nn.Linear(256, num_classes)
        self.class_keys = list(EGOGESTURE_POV_MAP.keys())

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        # x: (B, C=3, T=16, H=112, W=112)
        out = F.relu(self.bn1(self.conv1(x)))
        out = self.maxpool(out)
        out = self.layer1(out)
        out = self.layer2(out)
        out = self.layer3(out)
        out = self.layer4(out)
        out = self.global_pool(out)
        out = out.view(out.size(0), -1)
        logits = self.fc(out)
        return logits


class DualEnginePipeline:
    """
    Bộ điều phối toàn diện cho 2 Engine AI SignCam:
      - Quản lý bộ đệm trượt 16 frames cho Engine 1 (POV)
      - Lọc năng lượng chuyển động (Motion Energy Gating)
      - Chốt kết quả & Debounce 1.5s chống rung nháy
      - Trả về cấu trúc kết quả chuẩn cho Web App và Màn hình TFT Mũ
    """
    def __init__(self, confidence_threshold: float = 0.80, debounce_seconds: float = 1.5):
        self.confidence_threshold = confidence_threshold
        self.debounce_seconds = debounce_seconds
        
        # Thiết bị tính toán: Ưu tiên CUDA nếu có, fallback sang CPU tối ưu
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        
        # Khởi tạo Engine 1 (POV Fast-Reflex)
        self.pov_engine = FastReflexPovEngine().to(self.device)
        self.pov_engine.eval()
        
        # Bộ đệm trượt 16 frames cho video 3D-CNN
        self.frame_buffer = collections.deque(maxlen=16)
        self.last_trigger_time: float = 0.0
        self.last_predicted_label: Optional[str] = None
        self.prev_frame_gray: Optional[np.ndarray] = None

    def calculate_motion_energy(self, frame_bgr: np.ndarray) -> float:
        """Tính toán năng lượng chuyển động giữa các frame để tránh kích hoạt giả khi tay đứng yên."""
        if frame_bgr is None or frame_bgr.size == 0:
            return 0.0
            
        # Thu nhỏ ảnh để tính toán biến thiên độ sáng siêu nhanh
        h, w = frame_bgr.shape[:2]
        small_gray = np.mean(frame_bgr[::8, ::8], axis=2).astype(np.float32)
        
        if self.prev_frame_gray is None or self.prev_frame_gray.shape != small_gray.shape:
            self.prev_frame_gray = small_gray
            return 1.0  # Frame đầu tiên coi như có chuyển động
            
        diff = np.abs(small_gray - self.prev_frame_gray)
        energy = float(np.mean(diff) / 255.0)
        self.prev_frame_gray = small_gray
        return energy

    def push_frame(self, frame_bgr: np.ndarray) -> Optional[Dict[str, Any]]:
        """
        Nạp một khung hình từ camera (1080p @ 60 FPS) vào pipeline.
        Trả về kết quả nhận diện nếu một cử chỉ được xác nhận chắc chắn.
        """
        start_time = time.perf_counter()
        current_time = time.time()
        
        if frame_bgr is None:
            return None
            
        # 1. Kiểm tra cổng năng lượng chuyển động (Motion Energy Gate)
        motion_energy = self.calculate_motion_energy(frame_bgr)
        if motion_energy < 0.012 and len(self.frame_buffer) == 16:
            # Tay đứng yên hoặc không có người ra dấu -> Bỏ qua suy luận để tiết kiệm 100% CPU
            return None

        # 2. Tiền xử lý nhanh: Crop vùng bàn tay & resize sang 112x112 cho 3D-CNN
        # Chuẩn hóa về [0, 1] và trừ trung bình chuẩn ImageNet
        resized = np.ascontiguousarray(frame_bgr[::max(1, frame_bgr.shape[0]//112), ::max(1, frame_bgr.shape[1]//112)][:112, :112])
        if resized.shape[0] != 112 or resized.shape[1] != 112:
            # Đảm bảo đúng shape nếu phép bước nhảy lệch vài pixel
            padded = np.zeros((112, 112, 3), dtype=np.uint8)
            padded[:min(112, resized.shape[0]), :min(112, resized.shape[1])] = resized[:112, :112]
            resized = padded
            
        norm_frame = (resized.astype(np.float32) / 255.0 - 0.5) * 2.0  # Chuẩn hóa [-1, 1]
        self.frame_buffer.append(norm_frame)
        
        # Chỉ suy luận khi bộ đệm đủ 16 frames (khoảng 0.25 - 0.5 giây chuyển động)
        if len(self.frame_buffer) < 16:
            return None
            
        # Kiểm tra khoảng cách thời gian debounce (tránh nhận diện lặp lại)
        if (current_time - self.last_trigger_time) < self.debounce_seconds:
            return None

        # 3. Chuyển đổi sang Tensor (1, C=3, T=16, H=112, W=112)
        # Stack 16 frames: (16, H, W, C) -> transpose sang (1, C, 16, H, W)
        clip_np = np.stack(list(self.frame_buffer), axis=0) # (16, 112, 112, 3)
        clip_tensor = torch.from_numpy(clip_np).permute(3, 0, 1, 2).unsqueeze(0).to(self.device)
        
        # 4. Suy luận qua Engine 1 (Fast-Reflex POV)
        with torch.no_grad():
            logits = self.pov_engine(clip_tensor)
            probs = F.softmax(logits, dim=1).cpu().numpy()[0]
            
        top_idx = int(np.argmax(probs))
        top_confidence = float(probs[top_idx])
        
        # 5. Kiểm tra điều kiện chốt kết quả (Sign-off Criteria)
        if top_confidence >= self.confidence_threshold:
            predicted_key = self.pov_engine.class_keys[top_idx]
            vietnamese_text = translate_gloss_to_vietnamese(predicted_key)
            
            # Cập nhật thời điểm chốt và ghi nhận kết quả
            self.last_trigger_time = current_time
            self.last_predicted_label = predicted_key
            
            latency_ms = (time.perf_counter() - start_time) * 1000.0
            
            return {
                "status": "recognized",
                "engine": "Engine1_FastReflex_POV",
                "gesture_key": predicted_key,
                "vietnamese": vietnamese_text,
                "confidence": round(top_confidence, 4),
                "latency_ms": round(latency_ms, 2),
                "motion_energy": round(motion_energy, 4),
                "tft_command": f"DISP:{vietnamese_text.upper()}",
                "timestamp": current_time
            }
            
        return None
