# Kiến Trúc & Huấn Luyện Học Sâu — `src/khkt_signcam/ml/`

Gói Mẹ chứa các kiến trúc mạng nơ-ron đa phương thức, module PyTorch Lightning, huấn luyện học liên tục (active/continuous learning) và backtest trên video thực tế.

## Cấu trúc Mẹ → Con

| Thư mục / Tệp | Chức năng chính |
|---|---|
| `models/` | 4 kiến trúc lõi: `signnet.py`, `mouthnet.py`, `audionet.py`, `visionnet.py` |
| `datasets/` | `vsl_dataset.py` — PyTorch `Dataset` cho chuỗi cử chỉ VSL |
| `lightning/` | `vsl_data_module.py`, `vsl_lightning_module.py`, `train_lightning.py` — quy trình huấn luyện Lightning |
| `train_signnet.py`, `eval_signnet.py` | Huấn luyện và đánh giá mô hình SignNet |
| `finetune_online_vsl.py` | Tinh chỉnh mô hình trên tập dữ liệu VSL trực tuyến |
| `continuous_active_learner.py` | Bộ đệm học chủ động và cập nhật mô hình từ mẫu mới |
| `deep_continuous_trainer.py`, `one_hour_experiment_trainer.py`, `two_hour_deep_trainer.py` | Các kịch bản huấn luyện dài hạn có checkpoint |
| `backtest_video.py` | Đánh giá ngoại tuyến mô hình ONNX trên chuỗi video/mảng landmark |
