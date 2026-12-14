"""
Chức năng duy nhất: Hợp nhất danh mục ký hiệu VSL từ các tệp dữ liệu con thành TEXTBOOK_SIGNS_DATA giữ nguyên thứ tự chỉ mục gốc.
Đầu vào: Ba danh sách ký hiệu tĩnh (SIGNS_THEMES_1_TO_5_BASE, SIGNS_THEMES_6_TO_10_BASE, SIGNS_EXTENDED_ADDITIONS).
Đầu ra: Hằng số TEXTBOOK_SIGNS_DATA (102 ký hiệu) bảo toàn 100% chỉ mục cho Dataset và SignNet2.
Phụ thuộc: signs_basic_catalog, signs_social_catalog, signs_extended_catalog.
"""

from typing import Any, Dict, List

from .signs_basic_catalog import SIGNS_THEMES_1_TO_5_BASE
from .signs_extended_catalog import SIGNS_EXTENDED_ADDITIONS
from .signs_social_catalog import SIGNS_THEMES_6_TO_10_BASE

TEXTBOOK_SIGNS_DATA: List[Dict[str, Any]] = [
    *SIGNS_THEMES_1_TO_5_BASE,
    *SIGNS_THEMES_6_TO_10_BASE,
    *SIGNS_EXTENDED_ADDITIONS,
]

__all__ = [
    "SIGNS_EXTENDED_ADDITIONS",
    "SIGNS_THEMES_1_TO_5_BASE",
    "SIGNS_THEMES_6_TO_10_BASE",
    "TEXTBOOK_SIGNS_DATA",
]
