"""
Bộ Tải Dữ liệu Đa Nguồn Tự động từ Internet (Autonomous Multi-Source Internet Downloader)
Cho Dự án KHKT SignCam
Tuân thủ Luật Bất biến:
1. Real Data Only (100% dữ liệu thật từ Hugging Face & GitHub)
2. Disk Shield Max 2GB (Tự động kiểm tra dung lượng và dọn file thô)
3. Chống treo mạng (Timeout 25s, Max 3 retries)
"""

import os
import sys
import json
import logging
from pathlib import Path
import requests

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# Giới hạn dung lượng an toàn (2GB = 2048 MB)
MAX_DISK_MB = 2048.0
DATA_DIR = Path("data")


def get_data_dir_size_mb(path=DATA_DIR):
    """Tính toán tổng dung lượng của thư mục data"""
    if not os.path.exists(path):
        return 0.0
    total_bytes = sum(
        f.stat().st_size for f in Path(path).glob("**/*") if f.is_file()
    )
    return total_bytes / (1024 * 1024)


def check_disk_shield():
    """Kiểm tra lá chắn an toàn ổ cứng không vượt quá 2GB"""
    size_mb = get_data_dir_size_mb()
    logger.info("Kiểm tra lá chắn ổ cứng: %0.2f MB / %0.2f MB (%.1f%%)", size_mb, MAX_DISK_MB, (size_mb / MAX_DISK_MB) * 100)
    if size_mb > MAX_DISK_MB:
        raise RuntimeError(f"Dung lượng thư mục data ({size_mb:.2f} MB) vượt ngưỡng an toàn 2GB!")
    return size_mb


def download_with_retry(url, dest_path, timeout=25, max_retries=3):
    """Tải tệp từ internet với cơ chế timeout và retry chống treo mạng"""
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        logger.info("Tệp đã tồn tại sẵn, bỏ qua tải lại: %s", dest_path)
        return True

    for attempt in range(1, max_retries + 1):
        try:
            logger.info("Đang tải từ: %s (Lần thử %d/%d)...", url, attempt, max_retries)
            resp = requests.get(url, timeout=timeout, stream=True)
            resp.raise_for_status()

            with open(dest_path, "wb") as f:
                for chunk in resp.iter_content(chunk_size=65536):
                    if chunk:
                        f.write(chunk)

            logger.info("Tải thành công: %s (%0.2f KB)", dest_path, os.path.getsize(dest_path) / 1024)
            check_disk_shield()
            return True
        except Exception as e:
            logger.warning("Lỗi khi tải %s ở lần thử %d: %s", url, attempt, e)
            if os.path.exists(dest_path):
                os.remove(dest_path)

    logger.error("Không thể tải sau %d lần thử: %s", max_retries, url)
    return False


def sync_all_internet_datasets():
    """Tự động đồng bộ toàn bộ các nguồn dữ liệu học thuật mở chất lượng cao"""
    logger.info("=" * 60)
    logger.info("   BẮT ĐẦU ĐỒNG BỘ DỮ LIỆU TỰ ĐỘNG TỪ INTERNET (KHKT)")
    logger.info("=" * 60)

    # 1. Hugging Face VOYA_VSL labels
    vsl_labels_url = "https://huggingface.co/datasets/Kateht/VOYA_VSL/raw/main/labels.json"
    download_with_retry(vsl_labels_url, "data/raw/vsl_labels_huggingface.json")

    # 2. Hugging Face InSing1 landmark dataset
    insing1_url = "https://huggingface.co/datasets/adyamp/InSing1_landmark_sign_language/raw/main/landmark_sign_language.csv"
    download_with_retry(insing1_url, "data/raw/insing1_landmark_dataset.csv")

    # 3. ESC-50 Environmental Sound Meta CSV (GitHub Karol Piczak)
    esc50_meta_url = "https://raw.githubusercontent.com/karolpiczak/ESC-50/master/meta/esc50.csv"
    download_with_retry(esc50_meta_url, "data/raw/esc50_metadata.csv")

    final_size = check_disk_shield()
    logger.info("=" * 60)
    logger.info("ĐỒNG BỘ DỮ LIỆU HOÀN TẤT. Tổng dung lượng hiện tại: %0.2f MB", final_size)
    logger.info("=" * 60)
    return final_size


if __name__ == "__main__":
    sync_all_internet_datasets()
