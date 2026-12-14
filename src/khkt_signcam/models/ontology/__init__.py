"""
Chức năng duy nhất: Điểm xuất công khai (Facade) cho gói con VSL Textbook Ontology (`src.khkt_signcam.models.ontology`).
Đầu vào: Không nhận đầu vào trực tiếp; gom xuất các danh mục tĩnh và hàm dựng/lưu Ontology.
Đầu ra: Các hằng số `ONTOLOGY_OUTPUT_PATH`, `TEXTBOOK_THEMES_METADATA`, `TEXTBOOK_SIGNS_DATA` và hàm `build_textbook_ontology`, `save_textbook_ontology`.
Phụ thuộc: themes_catalog, signs_catalog, builder.
"""

from .builder import (
    ONTOLOGY_OUTPUT_PATH,
    build_textbook_ontology,
    main,
    save_textbook_ontology,
)
from .signs_catalog import (
    SIGNS_EXTENDED_ADDITIONS,
    SIGNS_THEMES_1_TO_5_BASE,
    SIGNS_THEMES_6_TO_10_BASE,
    TEXTBOOK_SIGNS_DATA,
)
from .themes_catalog import ONTOLOGY_METADATA_SPEC, TEXTBOOK_THEMES_METADATA

__all__ = [
    "ONTOLOGY_METADATA_SPEC",
    "ONTOLOGY_OUTPUT_PATH",
    "SIGNS_EXTENDED_ADDITIONS",
    "SIGNS_THEMES_1_TO_5_BASE",
    "SIGNS_THEMES_6_TO_10_BASE",
    "TEXTBOOK_SIGNS_DATA",
    "TEXTBOOK_THEMES_METADATA",
    "build_textbook_ontology",
    "main",
    "save_textbook_ontology",
]
