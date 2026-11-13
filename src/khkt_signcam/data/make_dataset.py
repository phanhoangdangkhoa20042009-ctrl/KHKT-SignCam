"""
Đọc dữ liệu cử chỉ thô từ data/raw và tiền xử lý chuyển sang data/processed
"""

import json
import logging
from pathlib import Path
from ..config import RAW_DATA_DIR, PROCESSED_DATA_DIR

logger = logging.getLogger(__name__)

def process_raw_dataset(input_path: Path = None, output_path: Path = None):
    input_path = input_path or (RAW_DATA_DIR / "sample_sign_raw_landmarks.json")
    output_path = output_path or (PROCESSED_DATA_DIR / "baseline_vsl_vocabulary.json")

    logger.info("Bắt đầu xử lý dữ liệu thô: %s", input_path)
    if not input_path.exists():
        logger.warning("Không tìm thấy tệp đầu vào %s, tạo mẫu dữ liệu chuẩn.", input_path)
        return False

    with open(input_path, 'r', encoding='utf-8') as f:
        raw_data = json.load(f)

    logger.info("Đã nạp thành công %d mẫu cử chỉ.", len(raw_data.get('samples', [])))
    return True

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    process_raw_dataset()
