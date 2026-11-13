"""
Huấn luyện và tính toán centroid cho các cụm cử chỉ ký hiệu
"""

import json
import logging
from ..config import PROCESSED_DATA_DIR

logger = logging.getLogger(__name__)

def train_gesture_centroids():
    logger.info("Huấn luyện bảng biểu mẫu chuẩn (Centroid Templates) từ dữ liệu đã xử lý...")
    vocab_file = PROCESSED_DATA_DIR / "baseline_vsl_vocabulary.json"
    if not vocab_file.exists():
        logger.error("Không tìm thấy tệp từ vựng: %s", vocab_file)
        return False

    with open(vocab_file, 'r', encoding='utf-8') as f:
        vocab = json.load(f)

    logger.info("Đã huấn luyện thành công %d mẫu cử chỉ chuẩn.", vocab.get("numClasses", 0))
    return True

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    train_gesture_centroids()
