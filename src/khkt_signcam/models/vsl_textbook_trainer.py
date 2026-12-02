"""
VSL Textbook Curriculum Trainer — Bộ huấn luyện tăng dần theo lộ trình 5 giai đoạn
Căn cứ: Giáo trình Ngôn ngữ ký hiệu thực hành (PGS.TS Trần Thị Thiệp)
"""

import argparse
import os
import logging
from pathlib import Path
from typing import Dict, Any, Optional, Tuple, List
import torch
import pytorch_lightning as pl
from pytorch_lightning.callbacks import ModelCheckpoint, EarlyStopping

from ..config import PROCESSED_DATA_DIR, PROJECT_ROOT
from .vsl_signnet2 import SignNet2
from .vsl_textbook_dataset import VSLTextbookCurriculum, VSLTextbookDataset, get_curriculum_dataloader
from .vsl_onnx_exporter import (
    DEFAULT_FP32_PATH,
    DEFAULT_INT8_PATH,
    export_signnet2_to_onnx,
    quantize_signnet2_to_int8,
    verify_onnx_inference
)

logger = logging.getLogger(__name__)

CHECKPOINTS_DIR = PROCESSED_DATA_DIR / "checkpoints"

CURRICULUM_SCHEDULE = [
    {"stage": 1, "name": "Nền tảng: Chữ cái, Chữ số & Bản thân", "max_difficulty": 1, "epochs": 50, "lr": 1e-3},
    {"stage": 2, "name": "Sinh hoạt gia đình: Gia đình & Ẩm thực", "max_difficulty": 2, "epochs": 60, "lr": 8e-4},
    {"stage": 3, "name": "Học đường & Xã hội: Trường học, Nghề nghiệp, Thời tiết", "max_difficulty": 3, "epochs": 70, "lr": 5e-4},
    {"stage": 4, "name": "Giao thông & Hội thoại toàn diện 10 chủ đề", "max_difficulty": 4, "epochs": 80, "lr": 3e-4},
    {"stage": 5, "name": "Tối ưu hóa hội tụ toàn diện", "max_difficulty": 4, "epochs": 40, "lr": 1e-4}
]


def train_curriculum_stage(
    stage_idx: int = 1,
    model: Optional[SignNet2] = None,
    samples_per_class: int = 4,
    batch_size: int = 16,
    fast_dev_run: bool = False,
    max_epochs: Optional[int] = None
) -> Tuple[SignNet2, pl.Trainer]:
    """Huấn luyện mô hình theo một giai đoạn trong lộ trình giáo trình."""
    CHECKPOINTS_DIR.mkdir(parents=True, exist_ok=True)
    cfg = CURRICULUM_SCHEDULE[stage_idx - 1]

    curriculum = VSLTextbookCurriculum()
    num_classes = curriculum.num_classes

    if model is None:
        model = SignNet2(
            in_features=162,
            num_coarse_classes=10,
            num_fine_classes=num_classes,
            lr=cfg["lr"]
        )
    else:
        # Cập nhật learning rate theo từng stage
        model.lr = cfg["lr"]

    train_loader = get_curriculum_dataloader(
        batch_size=batch_size,
        samples_per_class=samples_per_class,
        max_difficulty=cfg["max_difficulty"],
        shuffle=True
    )

    epochs = max_epochs if max_epochs is not None else cfg["epochs"]

    best_checkpoint_callback = ModelCheckpoint(
        dirpath=CHECKPOINTS_DIR,
        filename=f"signnet2_stage{stage_idx}_best",
        save_top_k=1,
        monitor="train_loss",
        mode="min"
    )

    trainer = pl.Trainer(
        max_epochs=epochs,
        fast_dev_run=fast_dev_run,
        enable_checkpointing=not fast_dev_run,
        callbacks=[best_checkpoint_callback] if not fast_dev_run else [],
        logger=False,
        accelerator="auto"
    )

    print(f"\n=======================================================")
    print(f"BẮT ĐẦU STAGE {stage_idx}/5: {cfg['name']}")
    print(f"Độ khó: <= {cfg['max_difficulty']} | Epochs: {epochs} | LR: {cfg['lr']} | Samples/class: {samples_per_class}")
    print(f"=======================================================\n")

    trainer.fit(model, train_loader)
    return model, trainer


def run_full_curriculum_training(
    samples_per_class: int = 60,
    batch_size: int = 32,
    epochs_multiplier: float = 1.0,
    export_onnx: bool = True
) -> SignNet2:
    """Chạy toàn bộ lộ trình huấn luyện 5 stages tăng dần theo giáo trình."""
    print("=================================================================")
    print("KHỞI ĐỘNG PHIÊN HUẤN LUYỆN CHUYÊN SÂU SIGNNET 2.0 (VSL 102 CLASSES)")
    print(f"Samples per class: {samples_per_class} | Batch size: {batch_size}")
    print("=================================================================\n")

    model = None
    for stage_idx in range(1, 6):
        cfg = CURRICULUM_SCHEDULE[stage_idx - 1]
        epochs = max(1, int(cfg["epochs"] * epochs_multiplier))
        model, trainer = train_curriculum_stage(
            stage_idx=stage_idx,
            model=model,
            samples_per_class=samples_per_class,
            batch_size=batch_size,
            max_epochs=epochs
        )

    print("\nHOÀN THÀNH 5 STAGES HUẤN LUYỆN CHUYÊN SÂU SIGNNET 2.0!")

    if export_onnx and model is not None:
        print("\nĐANG XUẤT VÀ LƯỢNG TỬ HÓA ONNX INT8...")
        fp32_path = export_signnet2_to_onnx(model, DEFAULT_FP32_PATH)
        int8_path = quantize_signnet2_to_int8(fp32_path, DEFAULT_INT8_PATH)
        ok, latency_ms = verify_onnx_inference(int8_path)
        size_mb = int8_path.stat().st_size / (1024 * 1024)

        print(f"XUẤT ONNX THÀNH CÔNG:")
        print(f"- File: {int8_path}")
        print(f"- Kích thước: {size_mb:.2f} MB (< 3.0 MB: {'PASS' if size_mb < 3.0 else 'FAIL'})")
        print(f"- Độ trễ suy luận: {latency_ms:.2f} ms (< 14.5 ms: {'PASS' if latency_ms < 14.5 else 'FAIL'})")

    return model


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    parser = argparse.ArgumentParser(description="Huấn luyện SignNet 2.0 theo Giáo trình VSL")
    parser.add_argument("--full-training", action="store_true", help="Chạy toàn bộ 5 stages")
    parser.add_argument("--samples-per-class", type=int, default=60, help="Số mẫu sinh động học cho mỗi cử chỉ")
    parser.add_argument("--batch-size", type=int, default=32, help="Kích thước batch")
    parser.add_argument("--epochs-multiplier", type=float, default=1.0, help="Hệ số nhân số epoch")
    parser.add_argument("--stage", type=int, default=1, help="Chạy riêng một stage cụ thể (1-5)")

    args = parser.parse_args()

    if args.full_training:
        run_full_curriculum_training(
            samples_per_class=args.samples_per_class,
            batch_size=args.batch_size,
            epochs_multiplier=args.epochs_multiplier
        )
    else:
        train_curriculum_stage(
            stage_idx=args.stage,
            samples_per_class=args.samples_per_class,
            batch_size=args.batch_size
        )
