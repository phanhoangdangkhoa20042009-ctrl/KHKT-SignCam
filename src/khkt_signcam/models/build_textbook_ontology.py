"""
Chức năng duy nhất: Điểm xuất tương thích ngược (facade shim) cho bộ dựng Ontology 10 chủ đề Giáo trình Ngôn ngữ ký hiệu thực hành (PGS.TS Trần Thị Thiệp).
Đầu vào: Chạy trực tiếp qua CLI hoặc import từ các module huấn luyện/kiểm thử (`vsl_textbook_dataset`, `test_textbook_ontology`, v.v.).
Đầu ra: Tái xuất đầy đủ `ONTOLOGY_OUTPUT_PATH`, `TEXTBOOK_THEMES_METADATA`, `TEXTBOOK_SIGNS_DATA`, `build_textbook_ontology`, `save_textbook_ontology`.
Phụ thuộc: src.khkt_signcam.models.ontology.
"""

from .ontology import (
    ONTOLOGY_METADATA_SPEC,
    ONTOLOGY_OUTPUT_PATH,
    TEXTBOOK_SIGNS_DATA,
    TEXTBOOK_THEMES_METADATA,
    build_textbook_ontology,
    main,
    save_textbook_ontology,
)

__all__ = [
    "ONTOLOGY_METADATA_SPEC",
    "ONTOLOGY_OUTPUT_PATH",
    "TEXTBOOK_SIGNS_DATA",
    "TEXTBOOK_THEMES_METADATA",
    "build_textbook_ontology",
    "main",
    "save_textbook_ontology",
]

if __name__ == "__main__":
    main()
