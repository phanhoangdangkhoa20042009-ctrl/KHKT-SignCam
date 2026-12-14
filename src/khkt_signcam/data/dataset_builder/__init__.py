"""
Subpackage xây dựng dataset VSL trực tuyến & cục bộ (façade-backed modules).
Không có side-effect lúc import (Windows spawn pickling safe).
"""

from __future__ import annotations

from src.khkt_signcam.data.dataset_builder.qipedc_downloader import (
    CORE_VSL_WORDS,
    QIPEDC_LIST_URL,
    QIPEDC_VIDEO_URL,
    SUPPORTED_VIDEO_EXTENSIONS,
    _extract_worker,
    download_qipedc_video,
    fetch_qipedc_catalog,
    slugify_vi,
)
from src.khkt_signcam.data.dataset_builder.split_and_leakage import (
    assign_stratified_video_splits,
    check_split_nearest_neighbor_leakage,
    partition_multi_signer_benchmark_and_gallery,
    save_benchmark_npz_and_metadata,
    save_gallery_npz_and_metadata,
)
from src.khkt_signcam.data.dataset_builder.local_video_manifest import (
    DEFAULT_INTERIM_CACHE_DIR,
    DEFAULT_LOCAL_VIDEO_DIR,
    _TOPIC_RULES,
    build_local_video_manifest,
    discover_local_videos,
    infer_video_topic,
)
from src.khkt_signcam.data.dataset_builder.local_video_cache import (
    _extract_local_video_worker,
    extract_all_local_videos,
    extract_or_load_cached_video_landmarks,
)
from src.khkt_signcam.data.dataset_builder.corpus_loaders import (
    STOKOE_SIGN_FORM_LABELS_VI,
    _extract_qipedc_local_worker,
    _load_local_caption_map,
    _load_local_caption_windows,
    _strip_vietnamese_dialect_suffix,
    classify_stokoe_sign_form,
    load_deduplicated_voya_vsl_records,
    load_local_qipedc_records,
    load_vid33_captioned_records,
)

__all__ = [
    "CORE_VSL_WORDS",
    "DEFAULT_INTERIM_CACHE_DIR",
    "DEFAULT_LOCAL_VIDEO_DIR",
    "QIPEDC_LIST_URL",
    "QIPEDC_VIDEO_URL",
    "STOKOE_SIGN_FORM_LABELS_VI",
    "SUPPORTED_VIDEO_EXTENSIONS",
    "_TOPIC_RULES",
    "_extract_local_video_worker",
    "_extract_qipedc_local_worker",
    "_extract_worker",
    "_load_local_caption_map",
    "_load_local_caption_windows",
    "_strip_vietnamese_dialect_suffix",
    "assign_stratified_video_splits",
    "build_local_video_manifest",
    "check_split_nearest_neighbor_leakage",
    "classify_stokoe_sign_form",
    "discover_local_videos",
    "download_qipedc_video",
    "extract_all_local_videos",
    "extract_or_load_cached_video_landmarks",
    "fetch_qipedc_catalog",
    "infer_video_topic",
    "load_deduplicated_voya_vsl_records",
    "load_local_qipedc_records",
    "load_vid33_captioned_records",
    "partition_multi_signer_benchmark_and_gallery",
    "save_benchmark_npz_and_metadata",
    "save_gallery_npz_and_metadata",
    "slugify_vi",
]
