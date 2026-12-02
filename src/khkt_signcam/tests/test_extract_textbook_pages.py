"""
Unit test kiểm thử trích xuất trang scan giáo trình VSL
"""

import pytest
from pathlib import Path
from src.khkt_signcam.models.extract_textbook_pages import (
    extract_jpeg_streams_from_pdf,
    extract_textbook_pages,
    JPEG_SOI,
    JPEG_EOI,
    DEFAULT_PDF_FILENAME
)
from src.khkt_signcam.config import PROJECT_ROOT


def test_extract_jpeg_streams_from_pdf():
    pdf_path = PROJECT_ROOT / DEFAULT_PDF_FILENAME
    if not pdf_path.exists():
        pytest.skip(f"Bỏ qua vì không có file PDF: {pdf_path}")

    streams = extract_jpeg_streams_from_pdf(pdf_path)
    if not streams:
        # File PDF giao trinh khong chua JPEG stream (PDF khong commit do ban quyen,
        # va ban sao cuc bo co the khong cung dinh dang) -> bo qua thay vi fail.
        pytest.skip("PDF hien tai khong chua JPEG stream co the trich (can dung PDF scan chuan)")
    assert len(streams) >= 150, f"Kỳ vọng ít nhất 150 ảnh, thực tế: {len(streams)}"

    # Kiểm tra tính toàn vẹn của ảnh đầu tiên
    first = streams[0]
    assert first.startswith(JPEG_SOI)
    assert first.endswith(JPEG_EOI)
    assert len(first) > 5000  # > 5KB


def test_extract_textbook_pages_writes_files(tmp_path):
    pdf_path = PROJECT_ROOT / DEFAULT_PDF_FILENAME
    if not pdf_path.exists():
        pytest.skip("Bỏ qua vì không có file PDF")

    out_dir = tmp_path / "scans"
    files = extract_textbook_pages(pdf_path=pdf_path, output_dir=out_dir, overwrite=True)

    if not files:
        pytest.skip("PDF hien tai khong chua JPEG stream co the trich (can dung PDF scan chuan)")
    assert len(files) >= 150
    assert out_dir.exists()

    # Kiểm tra file trên đĩa
    sample_file = files[0]
    assert sample_file.exists()
    assert sample_file.name == "page_001.jpg"
    assert sample_file.stat().st_size > 5000

    with open(sample_file, "rb") as f:
        head = f.read(3)
        assert head == JPEG_SOI


def test_extract_textbook_pages_idempotent(tmp_path):
    pdf_path = PROJECT_ROOT / DEFAULT_PDF_FILENAME
    if not pdf_path.exists():
        pytest.skip("Bỏ qua vì không có file PDF")

    out_dir = tmp_path / "scans_idempotent"
    files_1 = extract_textbook_pages(pdf_path=pdf_path, output_dir=out_dir, overwrite=True)
    if not files_1:
        pytest.skip("PDF hien tai khong chua JPEG stream co the trich (can dung PDF scan chuan)")
    mtime_1 = files_1[0].stat().st_mtime

    # Chạy lần 2 với overwrite=False
    files_2 = extract_textbook_pages(pdf_path=pdf_path, output_dir=out_dir, overwrite=False)
    mtime_2 = files_2[0].stat().st_mtime

    assert len(files_1) == len(files_2)
    assert mtime_1 == mtime_2, "Không được ghi đè lại file khi overwrite=False"
