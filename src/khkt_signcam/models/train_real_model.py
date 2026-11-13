"""
Mô hình huấn luyện Centroid Templates từ dữ liệu thực tế VOYA_VSL
sử dụng Sakoe-Chiba DTW Barycenter Averaging (DBA).
Tính toán ngưỡng nhận diện động (Adaptive DTW Threshold) và phương sai nội cụm.
"""

import sys
import json
import logging
from pathlib import Path
import numpy as np

if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8')

from ..config import PROCESSED_DATA_DIR, SAKOE_CHIBA_WINDOW, TARGET_SEQUENCE_LENGTH
from ..features.dtw_clustering import sakoe_chiba_distance

logger = logging.getLogger(__name__)

def dba_iteration(centroid, sequences, window=SAKOE_CHIBA_WINDOW):
    """
    Thực hiện 1 bước lặp DTW Barycenter Averaging (DBA)
    trên chuỗi đa chiều (35 timesteps x 162 chiều)
    """
    n = len(centroid)
    dim = len(centroid[0])
    
    # Bảng tích lũy tọa độ và số lượng frame ánh xạ vào từng timestep của centroid
    accum = np.zeros((n, dim), dtype=np.float64)
    counts = np.zeros(n, dtype=np.int32)

    for seq in sequences:
        m = len(seq)
        w = max(window, abs(n - m))

        # 1. Tính toán ma trận chi phí tích lũy DTW
        cost = np.full((n + 1, m + 1), np.inf, dtype=np.float64)
        cost[0, 0] = 0.0

        for i in range(1, n + 1):
            j_start = max(1, i - w)
            j_end = min(m + 1, i + w + 1)
            for j in range(j_start, j_end):
                diff = np.linalg.norm(centroid[i - 1] - seq[j - 1])
                cost[i, j] = diff + min(cost[i - 1, j], cost[i, j - 1], cost[i - 1, j - 1])

        # 2. Truy vết đường gióng hàng tối ưu (Optimal Warping Path)
        i, j = n, m
        while i > 0 and j > 0:
            accum[i - 1] += seq[j - 1]
            counts[i - 1] += 1
            
            c_diag = cost[i - 1, j - 1]
            c_left = cost[i, j - 1]
            c_up = cost[i - 1, j]
            
            min_c = min(c_diag, c_left, c_up)
            if min_c == c_diag:
                i -= 1
                j -= 1
            elif min_c == c_up:
                i -= 1
            else:
                j -= 1

    # 3. Cập nhật centroid mới bằng trung bình trọng tâm
    new_centroid = np.zeros_like(centroid)
    for i in range(n):
        if counts[i] > 0:
            new_centroid[i] = accum[i] / counts[i]
        else:
            new_centroid[i] = centroid[i]

    return new_centroid

def train_class_centroid_dba(sequences, max_iters=5, window=SAKOE_CHIBA_WINDOW):
    """
    Huấn luyện biểu mẫu trọng tâm (Centroid Template) cho 1 lớp ký hiệu:
    1. Khởi tạo bằng Medoid (mẫu có tổng khoảng cách DTW nhỏ nhất tới các mẫu còn lại).
    2. Tinh chỉnh qua các bước lặp DBA.
    3. Đánh giá khoảng cách nội lớp (intra-class variance).
    """
    k = len(sequences)
    if k == 1:
        return sequences[0], 0.0, 0.0, 0.5

    # 1. Tìm Medoid sequence làm khởi đầu
    dist_matrix = np.zeros((k, k), dtype=np.float32)
    for i in range(k):
        for j in range(i + 1, k):
            d = sakoe_chiba_distance(sequences[i].tolist(), sequences[j].tolist(), window=window)
            dist_matrix[i, j] = d
            dist_matrix[j, i] = d

    medoid_idx = int(np.argmin(dist_matrix.sum(axis=1)))
    centroid = sequences[medoid_idx].copy()

    # 2. Lặp DBA
    for it in range(max_iters):
        prev_centroid = centroid.copy()
        centroid = dba_iteration(centroid, sequences, window=window)
        shift = np.linalg.norm(centroid - prev_centroid) / len(centroid)
        if shift < 1e-4:
            break

    # 3. Tính toán thống kê phương sai nội cụm
    intra_distances = [
        sakoe_chiba_distance(seq.tolist(), centroid.tolist(), window=window)
        for seq in sequences
    ]
    mean_intra = float(np.mean(intra_distances))
    std_intra = float(np.std(intra_distances))
    
    # Ngưỡng chấp nhận: mean + 2.5 * std (hoặc tối thiểu 0.35 nếu std quá nhỏ)
    threshold = float(max(mean_intra + 2.5 * std_intra, 0.35))

    return centroid, mean_intra, std_intra, threshold

def train_real_vsl_model(max_iters=5):
    """
    Đọc dữ liệu thực tế real_vsl_train.npz và metadata,
    huấn luyện các Centroid Templates và xuất file JSON chuẩn hóa.
    """
    train_file = PROCESSED_DATA_DIR / "real_vsl_train.npz"
    meta_file = PROCESSED_DATA_DIR / "real_vsl_metadata.json"

    if not train_file.exists() or not meta_file.exists():
        raise FileNotFoundError(f"Chưa có tệp huấn luyện: {train_file} hoặc {meta_file}. Hãy chạy download_real_vsl.py trước.")

    train_data = np.load(train_file)
    sequences = train_data["sequences"]
    labels = train_data["labels"]

    with open(meta_file, 'r', encoding='utf-8') as f:
        metadata = json.load(f)

    logger.info("Bắt đầu huấn luyện mô hình thực tế trên %d chuỗi train...", len(sequences))

    trained_templates = {}
    total_classes = len(metadata)

    for cls_idx_str, info in metadata.items():
        cls_idx = int(cls_idx_str)
        cls_name = info["name"]
        cls_seqs = sequences[labels == cls_idx]

        logger.info("Huấn luyện [%d/%d] lớp: %s (%d mẫu)...", cls_idx + 1, total_classes, cls_name, len(cls_seqs))
        
        centroid, mean_intra, std_intra, thresh = train_class_centroid_dba(
            cls_seqs, max_iters=max_iters, window=SAKOE_CHIBA_WINDOW
        )

        # Làm tròn tọa độ 5 chữ số thập phân để tối ưu hóa dung lượng JSON
        rounded_centroid = np.round(centroid, 5).tolist()

        trained_templates[cls_name] = {
            "class_index": cls_idx,
            "class_id": info["class_id"],
            "name": cls_name,
            "label_vi": info["label_vi"],
            "dialect": info["dialect"],
            "centroid": rounded_centroid,
            "intra_mean": round(mean_intra, 4),
            "intra_std": round(std_intra, 4),
            "threshold": round(thresh, 4),
            "num_train_samples": len(cls_seqs)
        }

    output_payload = {
        "metadata": {
            "dataset_source": "HuggingFace Kateht/VOYA_VSL (Real Deaf Signers)",
            "sequence_length": TARGET_SEQUENCE_LENGTH,
            "feature_dim": sequences.shape[2],
            "total_classes": total_classes,
            "total_train_sequences": len(sequences),
            "algorithm": "Sakoe-Chiba DTW Barycenter Averaging (DBA)"
        },
        "templates": trained_templates
    }

    out_file = PROCESSED_DATA_DIR / "vsl_real_templates.json"
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(output_payload, f, ensure_ascii=False, indent=2)

    logger.info("Đã lưu thành công bộ mẫu trọng tâm thực tế: %s", out_file)
    return output_payload

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
    train_real_vsl_model()
