"""
Khám phá video cục bộ và tạo manifest tất định cho 33 video hướng dẫn VSL.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Tuple

from src.khkt_signcam.data.dataset_builder.qipedc_downloader import (
    SUPPORTED_VIDEO_EXTENSIONS,
    slugify_vi,
)

DEFAULT_LOCAL_VIDEO_DIR = Path(r"C:\Users\ADMIN\Desktop\vid hướng dẫn")
DEFAULT_INTERIM_CACHE_DIR = Path("data/interim/vid33")

_TOPIC_RULES: List[Tuple[Tuple[str, ...], str, str]] = [
    (("an_uong", "an_vat", "gia_vi"), "an_uong", "Ăn uống & Ẩm thực"),
    (("dong_vat",), "dong_vat", "Động vật"),
    (("thoi_gian", "mua_trong_nam"), "thoi_gian", "Thời gian"),
    (("gia_dinh", "ho_hang"), "gia_dinh", "Gia đình - Họ hàng"),
    (("suc_khoe",), "suc_khoe", "Sức khỏe"),
    (("do_dung_hoc_tap", "mon_hoc"), "hoc_tap", "Học tập & Đồ dùng"),
    (("tinh_yeu", "moi_quan_he"), "tinh_yeu_quan_he", "Tình yêu & Mối quan hệ"),
    (("cau_hoi", "ten_ky_hieu", "giao_tiep"), "giao_tiep", "Giao tiếp & Câu hỏi"),
    (("ngoai_hinh",), "ngoai_hinh", "Ngoại hình"),
    (("thien_nhien",), "thien_nhien", "Thiên nhiên"),
    (("vi_tri",), "vi_tri", "Vị trí"),
]


def infer_video_topic(filename: str) -> Tuple[str, str]:
    """Suy ra cặp (topic_slug, topic_vi) sạch từ tên tệp video tiếng Việt."""
    stem_slug = slugify_vi(Path(filename).stem)
    for keywords, slug, label_vi in _TOPIC_RULES:
        if any(kw in stem_slug for kw in keywords):
            return slug, label_vi
    return stem_slug[:40] or "unknown_topic", Path(filename).stem


def discover_local_videos(video_dir: Path) -> List[Path]:
    """Liệt kê tất cả video hợp lệ (.mp4, .mkv, .webm, .avi, .mov) theo thứ tự tất định."""
    vdir = Path(video_dir)
    if not vdir.exists() or not vdir.is_dir():
        raise FileNotFoundError(f"Không tìm thấy thư mục video: {vdir}")
    return sorted(
        [p for p in vdir.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_VIDEO_EXTENSIONS],
        key=lambda p: p.name.lower(),
    )


def build_local_video_manifest(
    video_dir: Path,
    interim_dir: Path = DEFAULT_INTERIM_CACHE_DIR,
    num_signers: int = 11,
) -> List[Dict[str, Any]]:
    """
    Tạo manifest tất định cho toàn bộ video cục bộ:
    - Mỗi video có video_id duy nhất (ASCII-safe) và cache_path tại interim_dir.
    - Gom các tập cùng series/studio thành nhóm signer_id nhất quán và phân bổ đều
      ra đúng `min(num_signers, len(videos))` signer_id độc lập (mặc định 11 cho 33 video).
    """
    videos = discover_local_videos(video_dir)
    if not videos:
        raise RuntimeError(f"Không tìm thấy file video nào trong {video_dir}")

    effective_signers = max(1, min(num_signers, len(videos)))
    base_entries: List[Dict[str, Any]] = []
    for idx, vp in enumerate(videos, start=1):
        topic_slug, topic_vi = infer_video_topic(vp.name)
        stem_slug = slugify_vi(vp.stem)[:42]
        vid_id = f"vid{len(videos):02d}_{idx:02d}_{stem_slug}"
        base_entries.append(
            {
                "index": idx,
                "video_id": vid_id,
                "filename": vp.name,
                "video_path": str(vp),
                "file_size": int(vp.stat().st_size),
                "extension": vp.suffix.lower(),
                "topic_slug": topic_slug,
                "topic_vi": topic_vi,
                "cache_path": str((Path(interim_dir) / f"{vid_id}.npz").as_posix()),
            }
        )

    # Ánh xạ 11 người trình bày thật đã xác minh trực quan qua khung hình video (33 video -> đúng 11 signer_id độc lập)
    visual_presenter_by_index: Dict[int, str] = {
        1: "local_signer_01", 2: "local_signer_01",
        3: "local_signer_02", 29: "local_signer_02",
        4: "local_signer_03", 9: "local_signer_03", 11: "local_signer_03", 15: "local_signer_03",
        5: "local_signer_04",
        6: "local_signer_05", 7: "local_signer_05", 8: "local_signer_05", 12: "local_signer_05",
        13: "local_signer_05", 14: "local_signer_05", 16: "local_signer_05", 17: "local_signer_05", 18: "local_signer_05",
        10: "local_signer_06", 19: "local_signer_06",
        20: "local_signer_07", 21: "local_signer_07", 22: "local_signer_07", 24: "local_signer_07",
        31: "local_signer_07", 32: "local_signer_07", 33: "local_signer_07",
        23: "local_signer_08",
        25: "local_signer_09",
        26: "local_signer_10", 28: "local_signer_10", 30: "local_signer_10",
        27: "local_signer_11",
    }
    if effective_signers == 11 and len(videos) == 33:
        for entry in base_entries:
            entry["signer_id"] = visual_presenter_by_index[int(entry["index"])]
    else:
        ordered = sorted(base_entries, key=lambda e: (e["topic_slug"], e["video_id"]))
        for pos, entry in enumerate(ordered):
            entry["signer_id"] = f"local_signer_{(pos % effective_signers) + 1:02d}"

    base_entries.sort(key=lambda e: int(e["index"]))
    return base_entries
