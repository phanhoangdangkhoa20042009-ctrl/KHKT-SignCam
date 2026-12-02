"""
Trích xuất ảnh trang scan (JPEG streams) từ Giáo trình Ngôn ngữ ký hiệu thực hành (Trần Thị Thiệp).
Sử dụng phân tích binary stream chuẩn của Python (không yêu cầu pypdf/fitz).
Output: data/raw/textbook_scans/page_001.jpg ...
"""

import re
import logging
from pathlib import Path
from typing import List, Tuple
from ..config import PROJECT_ROOT, RAW_DATA_DIR

logger = logging.getLogger(__name__)

DEFAULT_PDF_FILENAME = "[studocu.com] - Giáo Trình Ngôn Ngữ Kí Hiệu Thực Hành - SÁCH SCAN (Trần Thị Thiệp Cb).pdf"
DEFAULT_OUTPUT_DIR = RAW_DATA_DIR / "textbook_scans"

STREAM_PATTERN = re.compile(b"stream[\r\n]+(.*?)(?:[\r\n]+endstream)", re.DOTALL)
JPEG_SOI = b"\xff\xd8\xff"
JPEG_EOI = b"\xff\xd9"


def extract_jpeg_streams_from_pdf(pdf_path: Path) -> List[bytes]:
    """
    Đọc file PDF scan dưới dạng binary và trích xuất tất cả các luồng ảnh JPEG.
    Trả về danh sách các chuỗi bytes hợp lệ của ảnh JPEG.
    """
    if not pdf_path.exists():
        raise FileNotFoundError(f"Không tìm thấy file PDF tại: {pdf_path}")

    with open(pdf_path, "rb") as f:
        data = f.read()

    jpeg_streams: List[bytes] = []
    for match in STREAM_PATTERN.finditer(data):
        stream_bytes = match.group(1)
        if stream_bytes.startswith(JPEG_SOI):
            # Cắt chuẩn đến đúng vị trí kết thúc EOI nếu có phần đệm sau
            eoi_idx = stream_bytes.rfind(JPEG_EOI)
            if eoi_idx != -1:
                stream_bytes = stream_bytes[: eoi_idx + 2]
            jpeg_streams.append(stream_bytes)

    logger.info("Đã tìm thấy %d luồng ảnh JPEG trong file PDF", len(jpeg_streams))
    return jpeg_streams


def extract_textbook_pages(
    pdf_path: Path = None,
    output_dir: Path = None,
    overwrite: bool = False
) -> List[Path]:
    """
    Trích xuất toàn bộ các trang scan ra thư mục chỉ định.
    Trả về danh sách đường dẫn các file ảnh đã trích xuất.
    """
    if pdf_path is None:
        pdf_path = PROJECT_ROOT / DEFAULT_PDF_FILENAME
    if output_dir is None:
        output_dir = DEFAULT_OUTPUT_DIR

    output_dir.mkdir(parents=True, exist_ok=True)

    # Nếu đã tồn tại đủ ảnh và không yêu cầu ghi đè
    existing = sorted(output_dir.glob("page_*.jpg"))
    if len(existing) >= 150 and not overwrite:
        logger.info("Thư mục %s đã có sẵn %d ảnh. Bỏ qua trích xuất.", output_dir, len(existing))
        return existing

    jpeg_streams = extract_jpeg_streams_from_pdf(pdf_path)
    output_files: List[Path] = []

    for idx, img_bytes in enumerate(jpeg_streams, start=1):
        filename = f"page_{idx:03d}.jpg"
        file_path = output_dir / filename
        with open(file_path, "wb") as f:
            f.write(img_bytes)
        output_files.append(file_path)

    logger.info("Đã trích xuất thành công %d ảnh vào %s", len(output_files), output_dir)
    return output_files


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    extracted = extract_textbook_pages(overwrite=False)
    print(f"Trích xuất thành công: {len(extracted)} ảnh.")
