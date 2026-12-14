"""Constants, biomechanical ROM bounds, default paths, and QIPEDC mappings."""

from __future__ import annotations

from pathlib import Path
from typing import Dict

import numpy as np

MOTION_LIBRARY_VERSION = "1.0.0"
COORD_SYSTEM = "threejs_viewer_mirror_y_up_z_front"
REST_BONE_AXIS = np.array([0.0, -1.0, 0.0], dtype=np.float64)

# Giới hạn sinh cơ học (Biomechanical ROM — khớp tuyệt đối với Phase 3 ThreeAvatarRenderer)
ELBOW_X_MIN = -2.30
ELBOW_X_MAX = -0.15
FOREARM_TWIST_MIN = -0.40
FOREARM_TWIST_MAX = 3.14
WRIST_X_MIN = -1.15
WRIST_X_MAX = 1.15
WRIST_Z_MIN = -0.55
WRIST_Z_MAX = 0.55

DEFAULT_LOCAL_VIDEO_DIR = Path(r"C:\Users\ADMIN\Desktop\vid hướng dẫn")
DEFAULT_CAPTIONS_JSON = Path("data/processed/local_33_videos_captions.json")
DEFAULT_CORPUS_LESSONS_JS = Path("src/data/curriculum/vslCorpusLessons.js")
DEFAULT_QIPEDC_DIR = Path("data/raw/online_vsl")
DEFAULT_INTERIM_3D_DIR = Path("data/interim/vid33_3d")
DEFAULT_MODELS_DIR = Path("public/models")
DEFAULT_MOTION_LIB_OUT = Path("public/models/vsl_robot_motion_library.json")
DEFAULT_TEMPLATES_OUT = Path("public/models/lesson_templates.json")
DEFAULT_REPORT_OUT = Path("data/processed/phase2_extraction_report.json")

# Ánh xạ tên thư mục QIPEDC -> poseKey chuẩn của vslPoseCatalog / poseKeyResolver
QIPEDC_SLUG_TO_POSE_KEY: Dict[str, str] = {
    "giup_do": "giup_do",
    "thuong_yeu": "yeu_thuong",
    "toi_yeu_ban": "yeu_thuong",
    "vui_mung": "rat_vui",
    "thich_thu": "vui_ve",
    "banh_mi": "an",
    "my_tom": "an",
    "cham_soc_suc_khoe": "kham_benh",
    "khoi_benh": "khoe_khong",
    "tu_choi": "khong_dong_y",
    "khong_cho": "khong_dong_y",
    "khong_nen": "khong_dong_y",
    "phai_khong": "hieu_khong",
    "dung_khong": "hieu_khong",
    "can_khong": "muon",
    "hoi": "o_dau",
    "dia_chi": "o_dau",
    "ban_hang": "cho_mua_ban",
    "ki_ten": "ho_ten",
    "tre_con_con_nit": "con_cai",
}

QIPEDC_LABEL_VI: Dict[str, str] = {
    "ban_hang": "Bán hàng",
    "banh_mi": "Bánh mì",
    "can_khong": "Cần không",
    "cham_soc_suc_khoe": "Chăm sóc sức khỏe",
    "dia_chi": "Địa chỉ",
    "dung_khong": "Đúng không",
    "ghen_ti": "Ghen tị",
    "giup_do": "Giúp đỡ",
    "hoi": "Hỏi",
    "khoi_benh": "Khỏi bệnh",
    "khong_cho": "Không cho",
    "khong_nen": "Không nên",
    "khong_nghe_loi": "Không nghe lời",
    "khong_quen": "Không quen",
    "ki_ten": "Kí tên",
    "my_tom": "Mỳ tôm",
    "nham": "Nhầm",
    "phai_khong": "Phải không",
    "thich_thu": "Thích thú",
    "thoi_quen": "Thói quen",
    "thuong_yeu": "Thương yêu",
    "toi_yeu_ban": "Tôi yêu bạn",
    "tre_con_con_nit": "Trẻ con",
    "tu_choi": "Từ chối",
    "vui_mung": "Vui mừng",
}
