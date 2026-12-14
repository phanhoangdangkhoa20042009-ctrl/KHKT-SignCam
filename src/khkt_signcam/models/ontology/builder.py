"""
Chức năng duy nhất: Dựng cấu trúc từ điển VSL Textbook Ontology và xuất tệp JSON chuẩn hóa ra thư mục dữ liệu đã xử lý.
Đầu vào: Siêu dữ liệu chủ đề (TEXTBOOK_THEMES_METADATA), danh mục ký hiệu (TEXTBOOK_SIGNS_DATA) và đường dẫn đích tùy chọn.
Đầu ra: Dictionary Ontology đầy đủ (`build_textbook_ontology`) hoặc tệp JSON đã lưu (`save_textbook_ontology`).
Phụ thuộc: src.khkt_signcam.config.PROCESSED_DATA_DIR, themes_catalog, signs_catalog.
"""

import json
import logging
from pathlib import Path
from typing import Any, Dict, Optional

from ...config import PROCESSED_DATA_DIR
from .signs_catalog import TEXTBOOK_SIGNS_DATA
from .themes_catalog import ONTOLOGY_METADATA_SPEC, TEXTBOOK_THEMES_METADATA

logger = logging.getLogger(__name__)

ONTOLOGY_OUTPUT_PATH: Path = PROCESSED_DATA_DIR / "vsl_textbook_ontology.json"


def build_textbook_ontology() -> Dict[str, Any]:
    """Tạo dictionary chuẩn cấu trúc Ontology từ giáo trình Trần Thị Thiệp."""
    return {
        "metadata": {
            "title": ONTOLOGY_METADATA_SPEC["title"],
            "editor_in_chief": ONTOLOGY_METADATA_SPEC["editor_in_chief"],
            "publisher": ONTOLOGY_METADATA_SPEC["publisher"],
            "version": ONTOLOGY_METADATA_SPEC["version"],
            "total_themes": len(TEXTBOOK_THEMES_METADATA),
            "total_signs": len(TEXTBOOK_SIGNS_DATA),
            "standard_grammar": ONTOLOGY_METADATA_SPEC["standard_grammar"],
        },
        "themes": TEXTBOOK_THEMES_METADATA,
        "signs": TEXTBOOK_SIGNS_DATA,
    }


def save_textbook_ontology(output_path: Optional[Path] = None) -> Path:
    """Lưu Ontology ra file JSON chuẩn UTF-8."""
    target_path = output_path if output_path is not None else ONTOLOGY_OUTPUT_PATH
    target_path.parent.mkdir(parents=True, exist_ok=True)
    ontology = build_textbook_ontology()

    with open(target_path, "w", encoding="utf-8") as handle:
        json.dump(ontology, handle, ensure_ascii=False, indent=2)

    logger.info(
        "Đã lưu VSL Textbook Ontology (%d signs, %d themes) tại: %s",
        len(ontology["signs"]),
        len(ontology["themes"]),
        target_path,
    )
    return target_path


def main() -> Path:
    """Điểm vào CLI tạo và lưu tệp JSON VSL Textbook Ontology."""
    logging.basicConfig(level=logging.INFO)
    out = save_textbook_ontology()
    print(f"Ontology saved successfully to: {out}")
    return out


if __name__ == "__main__":
    main()
