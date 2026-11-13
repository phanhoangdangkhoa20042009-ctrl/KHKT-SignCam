"""
Cấu hình đường dẫn và tham số mô hình chuẩn CCDS
"""

from pathlib import Path

# Thư mục gốc dự án
PROJECT_ROOT = Path(__file__).resolve().parents[2]

# Cấu hình đường dẫn dữ liệu
DATA_DIR = PROJECT_ROOT / "data"
RAW_DATA_DIR = DATA_DIR / "raw"
INTERIM_DATA_DIR = DATA_DIR / "interim"
PROCESSED_DATA_DIR = DATA_DIR / "processed"
EXTERNAL_DATA_DIR = DATA_DIR / "external"

# Cấu hình models và figures
MODELS_DIR = PROJECT_ROOT / "models"
REPORTS_FIGURES_DIR = PROJECT_ROOT / "reports" / "figures"

# Tham số nhận diện cử chỉ & DTW
NUM_LANDMARKS = 21
TARGET_SEQUENCE_LENGTH = 35
SAKOE_CHIBA_WINDOW = 7
PRIMARY_SIGNER_CENTER_WEIGHT = 0.45
PRIMARY_SIGNER_AREA_WEIGHT = 0.35
PRIMARY_SIGNER_TEMPORAL_WEIGHT = 0.20
PRIMARY_SIGNER_LOCK_THRESHOLD = 0.85
