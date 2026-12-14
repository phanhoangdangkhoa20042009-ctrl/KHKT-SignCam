"""
Tải và xây dựng bộ dữ liệu VSL từ video công khai (QIPEDC MOET + video cục bộ)
- 25 từ vựng VSL cốt lõi, mỗi từ có nhiều video độc lập (Bắc / Trung / Nam / YouTube).
- Tự động cắt Active Sign Windows bằng video_landmark_extractor.
- Chia tập train/val/test theo video_id (Zero Data Leakage), lưu .npz chuẩn VSLDataset.
"""

from __future__ import annotations

import argparse
import json
import logging
import sys
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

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
from src.khkt_signcam.data.dataset_builder.local_video_cache import (
    _extract_local_video_worker,
    extract_all_local_videos,
    extract_or_load_cached_video_landmarks,
)
from src.khkt_signcam.data.dataset_builder.local_video_manifest import (
    DEFAULT_INTERIM_CACHE_DIR,
    DEFAULT_LOCAL_VIDEO_DIR,
    _TOPIC_RULES,
    build_local_video_manifest,
    discover_local_videos,
    infer_video_topic,
)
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
from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    NMM_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    _build_connected_group_components,
    _validate_record_ids,
    assert_split_disjointness,
    build_frame_vectors,
    extract_active_segments_from_video_file,
    resample_sequence,
    segment_active_sign_windows,
)

logger = logging.getLogger(__name__)


def build_online_vsl_dataset(
    words: Sequence[str] = CORE_VSL_WORDS,
    raw_dir: Path = Path("data/raw/online_vsl"),
    out_dir: Path = Path("data/processed"),
    models_dir: Path = Path("public/models"),
    max_workers: int = 4,
) -> Tuple[Dict[str, Path], Path]:
    logger.info("Đang lấy danh mục từ điển QIPEDC...")
    catalog = fetch_qipedc_catalog()

    tasks: List[Tuple[str, str, str, str, str]] = []
    label_vi_map: Dict[str, str] = {}

    for word in words:
        w_key = word.strip().lower()
        vid_ids = catalog.get(w_key, [])
        if len(vid_ids) < 2:
            logger.warning("Bỏ qua '%s' vì chỉ có %d video", word, len(vid_ids))
            continue
        slug = slugify_vi(w_key)
        label_vi_map[slug] = word
        for vid_id in vid_ids:
            dest = raw_dir / slug / f"{vid_id}.mp4"
            if download_qipedc_video(vid_id, dest):
                signer_id = f"qipedc_{vid_id[-1] if vid_id[-1] in ('B', 'N', 'T') else vid_id}"
                tasks.append((str(dest), vid_id, signer_id, slug, str(models_dir)))

    logger.info("Bắt đầu trích xuất MediaPipe + Active Window cho %d video (%d workers)...", len(tasks), max_workers)
    all_records: List[VideoSampleRecord] = []
    with ProcessPoolExecutor(max_workers=max_workers) as pool:
        futures = {pool.submit(_extract_worker, t): t for t in tasks}
        for done_idx, fut in enumerate(as_completed(futures), start=1):
            t = futures[fut]
            try:
                recs = fut.result()
                all_records.extend(recs)
                if done_idx % 10 == 0 or done_idx == len(tasks):
                    logger.info("Đã trích xuất %d/%d video (tổng %d segments)", done_idx, len(tasks), len(all_records))
            except Exception as exc:
                logger.warning("Lỗi trích xuất %s: %s", t[0], exc)

    if not all_records:
        raise RuntimeError("Không trích xuất được segment nào từ video online VSL!")

    split_records = assign_stratified_video_splits(all_records)
    saved, meta_path = save_benchmark_npz_and_metadata(split_records, label_vi_map, out_dir)
    logger.info("Hoàn tất xây dựng dataset: %s | metadata: %s", {k: str(v) for k, v in saved.items()}, meta_path)
    return saved, meta_path


def build_leak_free_vsl_dataset(
    video_dir: Path = DEFAULT_LOCAL_VIDEO_DIR,
    qipedc_raw_dir: Path = Path("data/raw/online_vsl"),
    qipedc_cache_dir: Path = Path("data/interim/qipedc"),
    vid33_3d_dir: Path = Path("data/interim/vid33_3d"),
    vid33_fallback_dir: Path = DEFAULT_INTERIM_CACHE_DIR,
    out_dir: Path = Path("data/processed"),
    models_dir: Path = Path("public/models"),
    captions_json: Optional[Path] = None,
    manifest_json: Optional[Path] = None,
    val_ratio: float = 0.25,
    test_ratio: float = 0.25,
    min_signers: int = 2,
    qipedc_frame_stride: int = 2,
    max_width: int = 480,
    max_workers: int = 4,
    include_voya_gallery: bool = False,
) -> Dict[str, Any]:
    """
    Xây dựng benchmark VSL KHÔNG RÒ RỈ (Strict Signer-Independent & Video-Disjoint):
    1. Nạp các clip thật đa người ký từ QIPEDC (25 từ cốt lõi, 3 signer B/N/T) và 33 video cục bộ
       (11 signer đã xác minh trực quan `local_signer_01..11`, ưu tiên đặc trưng mới từ `vid33_3d/`).
    2. Tách cứng các lớp đa người ký (`>= min_signers`) vào benchmark Gate 1; toàn bộ lớp đơn-signer
       (và mọi bản ghi VOYA không có signer_id thật nếu được yêu cầu) chỉ đi vào DTW retrieval gallery
       (`online_vsl_gallery.npz`), TUYỆT ĐỐI không rò rỉ vào độ chính xác held-out Gate 1.
    3. Chia `train`/`val`/`test` theo thành phần liên thông `(signer_id, video_id)` với
       `assert_split_disjointness` trên CẢ `video_id` LẪN `signer_id`, không bao giờ đổ 100% vid33
       vào train và không bao giờ tạo `voya_signer_*` modulo giả.
    4. Kiểm toán khoảng cách láng giềng gần nhất (NN L2) và lưu `online_vsl_split_audit.json`.
    """
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    cap_path = captions_json if captions_json is not None else (out_dir / "local_33_videos_captions.json")
    man_path = manifest_json if manifest_json is not None else (out_dir / "local_33_videos_manifest.json")

    if man_path.exists():
        enriched_manifest = json.loads(man_path.read_text(encoding="utf-8")).get("videos", [])
    elif Path(video_dir).exists():
        enriched_manifest = build_local_video_manifest(video_dir, interim_dir=vid33_fallback_dir, num_signers=11)
    else:
        enriched_manifest = []

    qipedc_records, qipedc_vi_map = load_local_qipedc_records(
        raw_dir=qipedc_raw_dir,
        cache_dir=qipedc_cache_dir,
        models_dir=models_dir,
        frame_stride=qipedc_frame_stride,
        max_width=max_width,
        max_workers=max_workers,
    )
    vid33_records, vid33_vi_map, vid33_source_tag = load_vid33_captioned_records(
        enriched_manifest=enriched_manifest,
        captions_json=cap_path,
        preferred_interim_dir=vid33_3d_dir,
        fallback_interim_dir=vid33_fallback_dir,
        skip_intro_banners=True,
    )

    label_vi_map: Dict[str, str] = {}
    label_vi_map.update(vid33_vi_map)
    label_vi_map.update(qipedc_vi_map)

    combined_real = list(qipedc_records) + list(vid33_records)
    if not combined_real:
        raise RuntimeError("Không tìm thấy dữ liệu thực tế nào từ QIPEDC hoặc vid33!")

    benchmark_raw, gallery_records = partition_multi_signer_benchmark_and_gallery(
        combined_real,
        min_signers=min_signers,
    )
    if not benchmark_raw:
        raise RuntimeError(
            f"Không có lớp nào đạt yêu cầu >= {min_signers} signer_id độc lập cho benchmark Gate 1!"
        )

    if include_voya_gallery:
        voya_recs, voya_vi = load_deduplicated_voya_vsl_records(processed_dir=out_dir)
        gallery_records.extend(voya_recs)
        for k, v in voya_vi.items():
            label_vi_map.setdefault(k, v)

    # Chia tập độc lập theo (signer_id, video_id)
    split_records = assign_stratified_video_splits(
        benchmark_raw,
        val_ratio=val_ratio,
        test_ratio=test_ratio,
        require_train_coverage=True,
    )

    # Nếu vì ràng buộc đồ thị signer vẫn còn lớp chỉ nằm ở val/test mà không có ở train,
    # hạ lớp đó sang gallery thay vì cho phép lớp unseen hay phá vỡ tính tách biệt signer.
    train_labels = {r.label for r in split_records if r.split == "train"}
    unseen_labels = {r.label for r in split_records if r.split in ("val", "test")} - train_labels
    if unseen_labels:
        logger.warning(
            "Chuyển %d lớp không có đại diện ở train sang gallery: %s",
            len(unseen_labels),
            sorted(unseen_labels),
        )
        demoted = [r for r in split_records if r.label in unseen_labels]
        gallery_records.extend(demoted)
        split_records = [r for r in split_records if r.label not in unseen_labels]

    assert_split_disjointness(split_records)
    train_labels = {r.label for r in split_records if r.split == "train"}
    val_labels = {r.label for r in split_records if r.split == "val"}
    test_labels = {r.label for r in split_records if r.split == "test"}
    if (val_labels - train_labels) or (test_labels - train_labels):
        raise RuntimeError("Vẫn còn lớp unseen ở val/test sau khi lọc!")

    saved, meta_path = save_benchmark_npz_and_metadata(split_records, label_vi_map, out_dir)
    gallery_npz, gallery_meta = save_gallery_npz_and_metadata(gallery_records, label_vi_map, out_dir)
    nn_audit = check_split_nearest_neighbor_leakage(split_records)

    def _source_breakdown(split_name: str) -> Dict[str, int]:
        sub = [r for r in split_records if r.split == split_name]
        return {
            "total": len(sub),
            "qipedc": sum(1 for r in sub if r.signer_id.startswith("qipedc_")),
            "vid33": sum(1 for r in sub if r.signer_id.startswith("local_signer_")),
            "classes": len({r.label for r in sub}),
            "signers": len({r.signer_id for r in sub}),
            "videos": len({r.video_id for r in sub}),
        }

    split_audit = {
        "protocol": "strict_signer_and_video_disjoint",
        "vid33_feature_source": vid33_source_tag,
        "zero_video_leakage_verified": True,
        "zero_signer_leakage_verified": True,
        "fake_voya_modulo_signers_used": False,
        "vid33_dumped_100pct_to_train": False,
        "benchmark_classes": len({r.label for r in split_records}),
        "gallery_only_classes": len({r.label for r in gallery_records}),
        "gallery_only_samples": len(gallery_records),
        "splits": {s: _source_breakdown(s) for s in ("train", "val", "test") if s in saved},
        "signers_by_split": {
            s: sorted({r.signer_id for r in split_records if r.split == s})
            for s in ("train", "val", "test")
            if s in saved
        },
        "nearest_neighbor_audit": nn_audit,
        "files": {
            "benchmark": {k: str(v) for k, v in saved.items()},
            "metadata": str(meta_path),
            "gallery_npz": str(gallery_npz) if gallery_npz else None,
            "gallery_metadata": str(gallery_meta) if gallery_meta else None,
        },
    }
    audit_path = out_dir / "online_vsl_split_audit.json"
    audit_path.write_text(json.dumps(split_audit, ensure_ascii=False, indent=2), encoding="utf-8")
    logger.info(
        "Hoàn tất dataset leak-free: benchmark_classes=%d, gallery_classes=%d | splits=%s | audit=%s",
        split_audit["benchmark_classes"],
        split_audit["gallery_only_classes"],
        split_audit["splits"],
        audit_path,
    )
    return split_audit


def build_local_vsl_dataset(
    video_dir: Path = DEFAULT_LOCAL_VIDEO_DIR,
    interim_dir: Path = DEFAULT_INTERIM_CACHE_DIR,
    out_dir: Path = Path("data/processed"),
    models_dir: Path = Path("public/models"),
    num_signers: int = 11,
    frame_stride: int = 8,
    max_width: int = 480,
    max_workers: int = 4,
    include_real_vsl_vocab: bool = False,
    captions_json: Optional[Path] = None,
    val_ratio: float = 0.25,
    test_ratio: float = 0.25,
) -> Tuple[Dict[str, Path], Path, Path, Path]:
    """
    Wrapper tương thích ngược gọi quy trình leak-free (`build_leak_free_vsl_dataset`).
    Không còn đổ 100% vid33 vào train và không còn dùng `voya_signer_*` modulo giả.
    """
    _enriched, manifest_path, summary_path = extract_all_local_videos(
        video_dir=video_dir,
        interim_dir=interim_dir,
        out_dir=out_dir,
        models_dir=models_dir,
        num_signers=num_signers,
        frame_stride=frame_stride,
        max_width=max_width,
        max_workers=max_workers,
    )
    audit = build_leak_free_vsl_dataset(
        video_dir=video_dir,
        vid33_fallback_dir=interim_dir,
        out_dir=out_dir,
        models_dir=models_dir,
        captions_json=captions_json,
        manifest_json=manifest_path,
        val_ratio=val_ratio,
        test_ratio=test_ratio,
        max_width=max_width,
        max_workers=max_workers,
        include_voya_gallery=include_real_vsl_vocab,
    )
    saved = {k: Path(v) for k, v in audit["files"]["benchmark"].items()}
    meta_path = Path(audit["files"]["metadata"])
    return saved, meta_path, manifest_path, summary_path


def main(argv: Optional[Sequence[str]] = None) -> None:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    if hasattr(sys.stderr, "reconfigure"):
        sys.stderr.reconfigure(encoding="utf-8")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")

    parser = argparse.ArgumentParser(description="Xây dựng benchmark VSL leak-free từ QIPEDC + 33 video cục bộ")
    parser.add_argument("--leak-free", action="store_true", help="Chạy pipeline leak-free (QIPEDC + vid33 đa người ký)")
    parser.add_argument("--local-video-dir", type=str, default=None, help="Thư mục chứa 33 video VSL cục bộ")
    parser.add_argument("--workers", type=int, default=4, help="Số tiến trình song song")
    parser.add_argument("--stride", type=int, default=2, help="Bước nhảy khung hình cho clip QIPEDC")
    parser.add_argument("--max-width", type=int, default=480, help="Chiều rộng tối đa resize trước MediaPipe")
    parser.add_argument("--val-ratio", type=float, default=0.25, help="Tỷ lệ tập validation")
    parser.add_argument("--test-ratio", type=float, default=0.25, help="Tỷ lệ tập test")
    parser.add_argument("--include-voya-gallery", action="store_true", help="Thêm VOYA vào DTW gallery riêng")
    args = parser.parse_args(argv)
    if args.leak_free:
        build_leak_free_vsl_dataset(
            video_dir=Path(args.local_video_dir) if args.local_video_dir else DEFAULT_LOCAL_VIDEO_DIR,
            qipedc_frame_stride=args.stride,
            max_width=args.max_width,
            max_workers=args.workers,
            val_ratio=args.val_ratio,
            test_ratio=args.test_ratio,
            include_voya_gallery=args.include_voya_gallery,
        )
    elif args.local_video_dir:
        build_local_vsl_dataset(
            video_dir=Path(args.local_video_dir),
            frame_stride=args.stride,
            max_width=args.max_width,
            max_workers=args.workers,
            val_ratio=args.val_ratio,
            test_ratio=args.test_ratio,
        )
    else:
        build_online_vsl_dataset(max_workers=args.workers)


if __name__ == "__main__":
    main()
