"""
Tải danh mục/video QIPEDC MOET và worker trích xuất trực tiếp từ video.
"""

from __future__ import annotations

import logging
import re
import unicodedata
from collections import defaultdict
from pathlib import Path
from typing import Dict, List, Tuple

import requests

from src.khkt_signcam.data.video_landmark_extractor import (
    VideoSampleRecord,
    extract_active_segments_from_video_file,
)

logger = logging.getLogger(__name__)

QIPEDC_LIST_URL = "https://qipedc.moet.gov.vn/dictionary/getAll"
QIPEDC_VIDEO_URL = "https://qipedc.moet.gov.vn/videos/{vid_id}.mp4"
SUPPORTED_VIDEO_EXTENSIONS = {".mp4", ".mkv", ".webm", ".avi", ".mov"}

# 25 từ vựng VSL cốt lõi có >= 3 video độc lập trên QIPEDC (Bắc / Trung / Nam)
CORE_VSL_WORDS: List[str] = [
    "địa chỉ",
    "giúp đỡ",
    "hỏi",
    "khỏi bệnh",
    "chăm sóc sức khỏe",
    "tôi yêu bạn",
    "vui mừng",
    "thích thú",
    "nhầm",
    "đúng không?",
    "phải không?",
    "cần không?",
    "không nên",
    "không cho",
    "từ chối",
    "không nghe lời",
    "bánh mì",
    "bán hàng",
    "mỳ tôm",
    "ghen tị",
    "thói quen",
    "không quen",
    "kí tên",
    "thương yêu",
    "trẻ con/con nít",
]


def slugify_vi(text: str) -> str:
    clean = text.replace("đ", "d").replace("Đ", "d")
    clean = unicodedata.normalize("NFKD", clean).encode("ASCII", "ignore").decode("utf-8")
    return re.sub(r"[^a-zA-Z0-9]+", "_", clean.lower()).strip("_")


def fetch_qipedc_catalog(timeout: int = 20) -> Dict[str, List[str]]:
    resp = requests.post(QIPEDC_LIST_URL, data={"group": 20, "text": ""}, timeout=timeout)
    resp.raise_for_status()
    items = resp.json().get("data", [])
    by_word: Dict[str, List[str]] = defaultdict(list)
    for it in items:
        w = (it.get("word") or "").strip().lower()
        vid = (it.get("_id") or "").strip()
        if w and vid:
            by_word[w].append(vid)
    return dict(by_word)


def download_qipedc_video(vid_id: str, dest_path: Path, timeout: int = 25) -> bool:
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    if dest_path.exists() and dest_path.stat().st_size > 10_000:
        return True
    url = QIPEDC_VIDEO_URL.format(vid_id=vid_id)
    try:
        resp = requests.get(url, timeout=timeout, stream=True)
        resp.raise_for_status()
        with open(dest_path, "wb") as f:
            for chunk in resp.iter_content(chunk_size=65536):
                if chunk:
                    f.write(chunk)
        return dest_path.stat().st_size > 10_000
    except Exception as exc:
        logger.warning("Không tải được %s: %s", url, exc)
        if dest_path.exists():
            dest_path.unlink(missing_ok=True)
        return False


def _extract_worker(args: Tuple[str, str, str, str, str]) -> List[VideoSampleRecord]:
    video_path_str, video_id, signer_id, label, models_dir_str = args
    return extract_active_segments_from_video_file(
        video_path=Path(video_path_str),
        video_id=video_id,
        signer_id=signer_id,
        label=label,
        models_dir=Path(models_dir_str),
    )
