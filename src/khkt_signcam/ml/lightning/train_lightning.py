"""
Script Huấn luyện Tự động Chuẩn hóa bằng PyTorch Lightning
Tự động lưu Checkpoint tốt nhất, Early Stopping, ghi log CSV và xuất tệp ONNX
"""

import os
import sys
import argparse
import pytorch_lightning as pl
from pytorch_lightning.callbacks import ModelCheckpoint, EarlyStopping
from pytorch_lightning.loggers import CSVLogger
import torch

from src.khkt_signcam.ml.lightning.vsl_lightning_module import VSLLightningModule
from src.khkt_signcam.ml.lightning.vsl_data_module import VSLDataModule

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")


def train_vsl_lightning(
    epochs=30,
    batch_size=32,
    lr=1e-3,
    output_dir="data/processed/lightning_checkpoints",
    export_onnx="data/processed/signnet.onnx",
):
    os.makedirs(output_dir, exist_ok=True)
    pl.seed_everything(42, workers=True)

    print(f"[Lightning Trainer] Khởi tạo quy trình huấn luyện SignNet ({epochs} epochs)...")

    # 1. DataModule
    data_module = VSLDataModule(
        train_npz="data/processed/real_vsl_train.npz",
        test_npz="data/processed/real_vsl_test.npz",
        batch_size=batch_size,
    )

    # 2. LightningModule
    model = VSLLightningModule(
        num_classes=161,
        lr=lr,
        max_epochs=epochs,
    )

    # 3. Callbacks: Checkpointing, Early Stopping & CSV Logger
    checkpoint_callback = ModelCheckpoint(
        dirpath=output_dir,
        filename="signnet-lightning-{epoch:02d}-{val_acc:.2f}",
        save_top_k=1,
        monitor="val_acc",
        mode="max",
    )

    early_stop_callback = EarlyStopping(
        monitor="val_acc",
        patience=10,
        mode="max",
    )

    logger = CSVLogger(
        save_dir="data/processed",
        name="lightning_logs",
    )

    # 4. Trainer
    trainer = pl.Trainer(
        max_epochs=epochs,
        accelerator="auto",
        callbacks=[checkpoint_callback, early_stop_callback],
        logger=logger,
        enable_progress_bar=True,
    )

    # 5. Fit
    trainer.fit(model, datamodule=data_module)

    # 6. Test evaluation
    print(f"\n[Lightning Trainer] Best model path: {checkpoint_callback.best_model_path}")
    print(f"[Lightning Trainer] Best validation accuracy: {checkpoint_callback.best_model_score:.4f}")
    trainer.test(model, datamodule=data_module)

    # 7. Xuất mô hình tốt nhất sang ONNX
    best_model = VSLLightningModule.load_from_checkpoint(checkpoint_callback.best_model_path)
    best_model.eval()

    dummy_input = torch.randn(1, 35, 162)
    try:
        torch.onnx.export(
            best_model.model,
            dummy_input,
            export_onnx,
            input_names=["landmarks"],
            output_names=["logits"],
            dynamic_axes={"landmarks": {0: "batch_size"}, "logits": {0: "batch_size"}},
            opset_version=14,
            dynamo=False,
        )
        print(f"[Lightning Trainer] Đã cập nhật tệp ONNX tại: {export_onnx}")
    except Exception as e:
        print(f"[Lightning Trainer] Cảnh báo lỗi export ONNX: {e}")

    return checkpoint_callback.best_model_score


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Huấn luyện SignNet bằng PyTorch Lightning")
    parser.add_argument("--epochs", type=int, default=10, help="Số lượng epochs")
    parser.add_argument("--batch_size", type=int, default=32, help="Kích thước batch")
    parser.add_argument("--lr", type=float, default=1e-3, help="Tốc độ học")
    args = parser.parse_args()

    train_vsl_lightning(epochs=args.epochs, batch_size=args.batch_size, lr=args.lr)
