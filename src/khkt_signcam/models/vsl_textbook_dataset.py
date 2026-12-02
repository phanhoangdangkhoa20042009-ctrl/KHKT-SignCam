"""
VSL Textbook Curriculum & Machine Learning Dataset Pipeline
Căn cứ theo: Giáo trình Ngôn ngữ ký hiệu thực hành - PGS.TS Trần Thị Thiệp (Chủ biên), NXB Đại học Sư Phạm.
Phục vụ:
- Mô hình ST-GCN / SignNet nhận diện 10 chủ đề thủ ngữ VSL.
- Quy trình học tăng dần theo độ khó (Curriculum Learning: từ Bảng chữ cái/Bản thân -> Xã hội/Giao thông).
- Tăng cường dữ liệu thời gian thực (Data Augmentation: Temporal Jitter, Spatial Scale/Rotation, Gaussian Noise).
"""

import math
from typing import Dict, List, Optional, Tuple, Any
import numpy as np
import torch
from torch.utils.data import Dataset, DataLoader
from .build_textbook_ontology import TEXTBOOK_THEMES_METADATA, TEXTBOOK_SIGNS_DATA
from .vsl_kinematic_synthesizer import synthesize_sign_landmarks, FEATURE_DIM, TIMESTEPS

# 10 Chủ đề chuẩn hóa theo Giáo trình Ngôn ngữ ký hiệu thực hành (Trần Thị Thiệp)
TEXTBOOK_THEMES = [
    {"id": "theme_1_alphabet_numbers", "index": 1, "name_vi": "Bảng Chữ Cái & Chữ Số", "difficulty": 1},
    {"id": "theme_2_self_identity", "index": 2, "name_vi": "Bản Thân & Nhận Diện", "difficulty": 1},
    {"id": "theme_3_family_relatives", "index": 3, "name_vi": "Gia Đình & Họ Hàng", "difficulty": 2},
    {"id": "theme_4_school_education", "index": 4, "name_vi": "Trường Học & Học Tập", "difficulty": 2},
    {"id": "theme_5_occupations_society", "index": 5, "name_vi": "Nghề Nghiệp & Xã Hội", "difficulty": 3},
    {"id": "theme_6_food_daily_living", "index": 6, "name_vi": "Ẩm Thực & Sinh Hoạt", "difficulty": 2},
    {"id": "theme_7_nature_weather", "index": 7, "name_vi": "Tự Nhiên & Thời Tiết", "difficulty": 3},
    {"id": "theme_8_animals_plants", "index": 8, "name_vi": "Động Vật & Thực Vật", "difficulty": 3},
    {"id": "theme_9_transport_places", "index": 9, "name_vi": "Giao Thông & Địa Điểm", "difficulty": 4},
    {"id": "theme_10_homeland_social", "index": 10, "name_vi": "Quê Hương & Xã Giao", "difficulty": 2},
]

# Danh mục cử chỉ cơ sở (10 chủ đề x các ký hiệu trọng tâm giáo trình VSL)
TEXTBOOK_SIGN_VOCABULARY = [
    {"sign_key": s["sign_key"], "theme_id": s["theme_id"], "label_vi": s["gloss_vi"]}
    for s in TEXTBOOK_SIGNS_DATA
]


class VSLTextbookCurriculum:
    """Quản lý lộ trình học tăng dần (Curriculum Learning) theo sách giáo khoa."""

    def __init__(self):
        self.themes = TEXTBOOK_THEMES
        self.vocabulary = TEXTBOOK_SIGN_VOCABULARY
        self.sign_to_idx = {item["sign_key"]: idx for idx, item in enumerate(self.vocabulary)}
        self.idx_to_sign = {idx: item["sign_key"] for idx, item in enumerate(self.vocabulary)}

    @property
    def num_classes(self) -> int:
        return len(self.vocabulary)

    def get_signs_by_theme(self, theme_id: str) -> List[Dict[str, str]]:
        return [v for v in self.vocabulary if v["theme_id"] == theme_id]

    def get_signs_up_to_difficulty(self, max_difficulty: int) -> List[Dict[str, str]]:
        valid_theme_ids = {t["id"] for t in self.themes if t["difficulty"] <= max_difficulty}
        return [v for v in self.vocabulary if v["theme_id"] in valid_theme_ids]


class VSLTextbookDataset(Dataset):
    """
    Dataset PyTorch chuẩn hóa cho dữ liệu chuỗi chuyển động VSL:
    Mỗi mẫu: Chuỗi shape (T=35, D=162) gồm:
      - 33 mốc cơ thể Pose Landmarker x 3 (x, y, z) = 99 giá trị (hoặc trích rút 12 mốc vai/khuỷu/cổ tay)
      - 21 mốc bàn tay trái x 3 = 63 giá trị
      - 21 mốc bàn tay phải x 3 = 63 giá trị
      -> Tổng vector đặc trưng thời không (Spatiotemporal): 35 timesteps x 162 features.
    """

    def __init__(
        self,
        samples_per_class: int = 15,
        timesteps: int = 35,
        features_dim: int = 162,
        augment: bool = True,
        max_difficulty: Optional[int] = None,
        seed: int = 42
    ):
        super().__init__()
        self.curriculum = VSLTextbookCurriculum()
        if max_difficulty is not None:
            self.active_vocab = self.curriculum.get_signs_up_to_difficulty(max_difficulty)
        else:
            self.active_vocab = self.curriculum.vocabulary

        self.samples_per_class = samples_per_class
        self.timesteps = timesteps
        self.features_dim = features_dim
        self.augment = augment
        self.rng = np.random.RandomState(seed)

        self.data: List[np.ndarray] = []
        self.labels: List[int] = []
        self.metadata: List[Dict[str, Any]] = []

        self._generate_synthetic_baseline()

    def _generate_synthetic_baseline(self):
        """Khởi tạo tập mẫu cơ sở kết hợp Kinematic Synthesizer chuẩn giải phẫu và sóng hài sinh học."""
        ontology_sign_map = {s["sign_key"]: s for s in TEXTBOOK_SIGNS_DATA}

        for vocab_idx, vocab in enumerate(self.active_vocab):
            class_idx = self.curriculum.sign_to_idx[vocab["sign_key"]]
            sign_key = vocab["sign_key"]

            # Nếu ký hiệu có trong Ontology chuẩn giải phẫu
            if sign_key in ontology_sign_map:
                base_kinematic = synthesize_sign_landmarks(
                    ontology_sign_map[sign_key],
                    timesteps=self.timesteps
                )
            else:
                base_kinematic = None

            base_freq = 0.5 + (class_idx % 8) * 0.25
            base_phase = (class_idx * 0.4) % (2 * math.pi)

            for sample_idx in range(self.samples_per_class):
                if base_kinematic is not None:
                    feat = base_kinematic.copy()
                    # Thêm biến thiên sinh học vi mô cho từng mẫu
                    sample_variation = self.rng.normal(0, 0.012, feat.shape).astype(np.float32)
                    feat += sample_variation
                else:
                    t = np.linspace(0, 2 * math.pi, self.timesteps)
                    feat = np.zeros((self.timesteps, self.features_dim), dtype=np.float32)
                    wave = np.sin(base_freq * t + base_phase)
                    cos_wave = np.cos(base_freq * t + base_phase)
                    feat[:, 0] = wave * 0.35 + 0.5
                    feat[:, 1] = cos_wave * 0.25 + 0.4
                    feat[:, 2] = wave * 0.15
                    for f_idx in range(3, min(63, self.features_dim)):
                        feat[:, f_idx] = (wave * 0.1) + ((f_idx % 5) * 0.08)
                    feat += self.rng.normal(0, 0.015, feat.shape).astype(np.float32)

                self.data.append(feat)
                self.labels.append(class_idx)
                self.metadata.append({
                    "sign_key": vocab["sign_key"],
                    "theme_id": vocab["theme_id"],
                    "label_vi": vocab["label_vi"]
                })

    def _apply_augmentation(self, seq: np.ndarray) -> np.ndarray:
        """Kỹ thuật tăng cường dữ liệu cử chỉ (Data Augmentation) toàn diện: Temporal, Spatial 3D, Mirror, Noise."""
        augmented = seq.copy()

        # 1. Temporal Jitter: Biến dạng co giãn thời gian (+/- 12%)
        speed_factor = float(self.rng.uniform(0.88, 1.12))
        orig_t = np.linspace(0.0, 1.0, self.timesteps)
        query_t = np.clip(np.linspace(0.0, 1.0, self.timesteps) * speed_factor, 0.0, 1.0)
        resampled = np.zeros_like(augmented)
        for d in range(self.features_dim):
            resampled[:, d] = np.interp(query_t, orig_t, augmented[:, d])
        augmented = resampled

        # 2. Spatial Scale & Rotation Jitter (+/- 8%, +/- 8 độ)
        scale = float(self.rng.uniform(0.92, 1.08))
        angle = float(self.rng.uniform(-0.14, 0.14))  # ~ +/- 8 độ
        cos_a = math.cos(angle)
        sin_a = math.sin(angle)

        # Áp dụng tỷ lệ và góc xoay quanh tâm (0.5, 0.5) cho các cặp (X, Y)
        for c in range(0, self.features_dim - 1, 3):
            x = (augmented[:, c] - 0.5) * scale
            y = (augmented[:, c + 1] - 0.5) * scale
            augmented[:, c] = (x * cos_a - y * sin_a) + 0.5
            augmented[:, c + 1] = (x * sin_a + y * cos_a) + 0.5

        # 3. Left-Handed Mirroring Inversion (20% xác suất lật đối xứng cho người thuận tay trái)
        if self.rng.rand() < 0.20:
            for c in range(0, self.features_dim, 3):
                augmented[:, c] = 1.0 - augmented[:, c]

        # 4. Gaussian Noise trên mốc khớp xương (sigma = 0.012)
        noise = self.rng.normal(0, 0.012, augmented.shape).astype(np.float32)
        augmented += noise

        return augmented

    def __len__(self) -> int:
        return len(self.data)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        seq = self.data[idx]
        label = self.labels[idx]

        if self.augment:
            seq = self._apply_augmentation(seq)

        tensor_seq = torch.from_numpy(seq).float()
        tensor_label = torch.tensor(label, dtype=torch.long)
        return tensor_seq, tensor_label


def get_curriculum_dataloader(
    batch_size: int = 16,
    samples_per_class: int = 10,
    max_difficulty: Optional[int] = None,
    shuffle: bool = True
) -> DataLoader:
    """Tạo DataLoader sẵn sàng cho huấn luyện PyTorch."""
    dataset = VSLTextbookDataset(
        samples_per_class=samples_per_class,
        max_difficulty=max_difficulty,
        augment=True
    )
    return DataLoader(dataset, batch_size=batch_size, shuffle=shuffle)
