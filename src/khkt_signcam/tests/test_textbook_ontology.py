"""
Unit test kiểm tra tính toàn vẹn của VSL Textbook Ontology Master Database
"""

import json
import pytest
from src.khkt_signcam.config import PROCESSED_DATA_DIR
from src.khkt_signcam.models.build_textbook_ontology import (
    ONTOLOGY_OUTPUT_PATH,
    TEXTBOOK_THEMES_METADATA,
    TEXTBOOK_SIGNS_DATA,
    build_textbook_ontology
)


def test_ontology_json_exists_and_valid():
    assert ONTOLOGY_OUTPUT_PATH.exists(), f"Không tìm thấy file: {ONTOLOGY_OUTPUT_PATH}"
    with open(ONTOLOGY_OUTPUT_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    assert "metadata" in data
    assert "themes" in data
    assert "signs" in data
    assert data["metadata"]["version"] == "2.0.0"


def test_ontology_themes_structure():
    ontology = build_textbook_ontology()
    themes = ontology["themes"]
    assert len(themes) == 10, f"Phải có đúng 10 chủ đề, thực tế: {len(themes)}"

    indices = [t["index"] for t in themes]
    assert indices == list(range(1, 11))

    for theme in themes:
        assert theme["id"].startswith("theme_")
        assert len(theme["name_vi"]) > 0
        assert theme["page_start"] < theme["page_end"]
        assert 1 <= theme["difficulty"] <= 4


def test_ontology_signs_coverage():
    ontology = build_textbook_ontology()
    signs = ontology["signs"]
    assert len(signs) >= 55, f"Kỳ vọng ít nhất 55 ký hiệu, thực tế: {len(signs)}"

    theme_ids_in_signs = {s["theme_id"] for s in signs}
    all_theme_ids = {t["id"] for t in ontology["themes"]}
    assert theme_ids_in_signs == all_theme_ids, "Mọi chủ đề trong 10 chủ đề đều phải có ký hiệu đại diện"


def test_ontology_sign_entries_schema():
    ontology = build_textbook_ontology()
    required_fields = ["sign_id", "sign_key", "theme_id", "theme_index", "gloss_vi", "gloss_en", "morphology"]
    required_morph = ["handshape", "orientation", "location", "movement", "non_manual_marker"]

    for sign in ontology["signs"]:
        for field in required_fields:
            assert field in sign, f"Thiếu trường {field} trong sign {sign.get('sign_id')}"
            assert sign[field] is not None, f"Trường {field} không được None"

        morph = sign["morphology"]
        for m_field in required_morph:
            assert m_field in morph, f"Thiếu đặc trưng hình thái {m_field} trong sign {sign['sign_id']}"
            assert len(morph[m_field]) > 0


def test_ontology_grammar_and_safety_checks():
    ontology = build_textbook_ontology()
    signs = ontology["signs"]

    # Kiểm tra ký hiệu cứu hộ an toàn SOS không bị nhầm lẫn
    cuu_toi_signs = [s for s in signs if s["sign_key"] == "cuu_toi"]
    assert len(cuu_toi_signs) == 1
    sos = cuu_toi_signs[0]
    assert sos["morphology"]["location"] == "OVERHEAD"
    assert "SOS" in sos["gloss_en"]

    # Kiểm tra ví dụ câu ngữ pháp VSL
    for sign in signs:
        assert "usage_example_vi" in sign
        assert "vsl_grammar_gloss" in sign
        assert len(sign["vsl_grammar_gloss"]) > 0
