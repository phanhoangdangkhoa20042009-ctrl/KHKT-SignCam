"""
Nạp dữ liệu VSL từ các nguồn cục bộ: QIPEDC, 33 video có phụ đề (vid33),
và VOYA (gallery-only), kèm phân loại hình thái Stokoe.
"""

from __future__ import annotations

import json
import logging
import re
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.dataset_builder.local_video_cache import (
    extract_or_load_cached_video_landmarks,
)
from src.khkt_signcam.data.dataset_builder.local_video_manifest import (
    DEFAULT_INTERIM_CACHE_DIR,
)
from src.khkt_signcam.data.dataset_builder.qipedc_downloader import (
    CORE_VSL_WORDS,
    SUPPORTED_VIDEO_EXTENSIONS,
    slugify_vi,
)
from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    NMM_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    segment_active_sign_windows,
)

logger = logging.getLogger(__name__)

STOKOE_SIGN_FORM_LABELS_VI: Dict[str, str] = {
    "vsl_hai_tay_gan": "Ký hiệu hai tay (gần nhau)",
    "vsl_hai_tay_rong": "Ký hiệu hai tay (mở rộng)",
    "vsl_mot_tay_phai": "Ký hiệu một tay phải",
    "vsl_mot_tay_trai": "Ký hiệu một tay trái",
}


def classify_stokoe_sign_form(seq_162: np.ndarray) -> str:
    """
    Phân loại hình thái cử chỉ VSL theo ngữ âm học Stokoe (handedness + khoảng cách liên tay)
    từ chuỗi đặc trưng chuẩn (T, 162) đã trích xuất bằng MediaPipe.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    l_pres = float((arr[:, 88] > 0.5).mean())
    r_pres = float((arr[:, 157] > 0.5).mean())
    if l_pres > 0.45 and r_pres > 0.45:
        ih_vals = arr[:, 161][arr[:, 161] > 0.0]
        ih_mean = float(ih_vals.mean()) if len(ih_vals) > 0 else 0.0
        return "vsl_hai_tay_gan" if ih_mean < 0.28 else "vsl_hai_tay_rong"
    if r_pres >= l_pres:
        return "vsl_mot_tay_phai"
    return "vsl_mot_tay_trai"


def _strip_vietnamese_dialect_suffix(label_vi: str) -> str:
    return re.sub(r"\s*\((bắc|nam|trung)\)\s*$", "", label_vi.strip(), flags=re.IGNORECASE).strip()


def load_deduplicated_voya_vsl_records(
    processed_dir: Path = Path("data/processed"),
    min_unique_per_class: int = 8,
    num_signers: int = 1,
) -> Tuple[List[VideoSampleRecord], Dict[str, str]]:
    """
    Nạp các chuỗi thực tế từ real_vsl_{train,test}.npz ở chế độ GALLERY-ONLY.
    LƯU Ý CHỐNG RÒ RỈ (Zero Data Leakage):
    `real_vsl_{train,test}.npz` không chứa `signer_id` hoặc `video_id` thật nên TUYỆT ĐỐI
    KHÔNG được gán `voya_signer_*` theo modulo round-robin để tách train/val/test.
    Mọi bản ghi trả về đều mang chung một `signer_id="voya_unattributed_gallery"` để
    `partition_multi_signer_benchmark_and_gallery` luôn giữ chúng trong DTW gallery
    và không bao giờ làm phồng chỉ số Gate 1 held-out.
    """
    _ = num_signers  # Giữ tham số tương thích chữ ký cũ; không dùng chia modulo giả
    train_npz = processed_dir / "real_vsl_train.npz"
    test_npz = processed_dir / "real_vsl_test.npz"
    meta_json = processed_dir / "real_vsl_metadata.json"
    if not (train_npz.exists() and test_npz.exists() and meta_json.exists()):
        return [], {}

    with np.load(train_npz) as tr, np.load(test_npz) as te:
        x_all = np.concatenate(
            [tr["sequences"].astype(np.float32), te["sequences"].astype(np.float32)],
            axis=0,
        )
        y_all = np.concatenate(
            [tr["labels"].astype(np.int64), te["labels"].astype(np.int64)],
            axis=0,
        )

    raw_meta = json.loads(meta_json.read_text(encoding="utf-8"))
    by_word: Dict[str, List[int]] = defaultdict(list)
    for cid_str, info in raw_meta.items():
        base_vi = _strip_vietnamese_dialect_suffix(str(info.get("label_vi", info.get("name", cid_str))))
        by_word[base_vi].append(int(cid_str))

    records: List[VideoSampleRecord] = []
    label_vi_map: Dict[str, str] = {}
    used_slugs: Dict[str, int] = {}

    for word_vi, cids in sorted(by_word.items()):
        seen_hashes: set[bytes] = set()
        unique_seqs: List[np.ndarray] = []
        for cid in sorted(cids):
            for seq in x_all[y_all == cid]:
                clean_seq = np.nan_to_num(seq.astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
                if clean_seq.shape != (TIME_STEPS, FEATURE_DIM) or not np.all(np.isfinite(clean_seq)):
                    continue
                digest = np.round(clean_seq, 4).tobytes()
                if digest not in seen_hashes:
                    seen_hashes.add(digest)
                    unique_seqs.append(clean_seq)

        if len(unique_seqs) < min_unique_per_class:
            continue

        base_slug = slugify_vi(word_vi) or "vsl_word"
        if base_slug in used_slugs:
            used_slugs[base_slug] += 1
            slug = f"{base_slug}_{used_slugs[base_slug]}"
        else:
            used_slugs[base_slug] = 1
            slug = base_slug
        label_vi_map[slug] = word_vi

        for sample_idx, seq in enumerate(unique_seqs):
            records.append(
                VideoSampleRecord(
                    video_id=f"voya_gallery_{slug}_s{sample_idx:02d}",
                    signer_id="voya_unattributed_gallery",
                    label=slug,
                    frames=seq,
                    nmm_frames=np.zeros((TIME_STEPS, NMM_DIM), dtype=np.float32),
                )
            )

    return records, label_vi_map


def _load_local_caption_windows(captions_json: Path) -> List[Dict[str, Any]]:
    if not captions_json.exists():
        return []
    raw = json.loads(captions_json.read_text(encoding="utf-8"))
    return list(raw.get("windows", []))


def _load_local_caption_map(
    captions_json: Path,
) -> Dict[Tuple[str, int], Dict[str, Any]]:
    out: Dict[Tuple[str, int], Dict[str, Any]] = {}
    for item in _load_local_caption_windows(captions_json):
        vid_id = str(item.get("video_id", ""))
        win_idx = int(item.get("window_index", 0))
        if vid_id and win_idx > 0:
            out[(vid_id, win_idx)] = item
    return out


def _extract_qipedc_local_worker(
    args: Tuple[str, str, str, str, str, str, int, int],
) -> List[VideoSampleRecord]:
    video_path_str, cache_path_str, video_id, signer_id, slug, models_dir_str, frame_stride, max_width = args
    arr_162, arr_16, _stats = extract_or_load_cached_video_landmarks(
        video_path=Path(video_path_str),
        cache_path=Path(cache_path_str),
        models_dir=Path(models_dir_str),
        frame_stride=frame_stride,
        max_width=max_width,
    )
    segments = segment_active_sign_windows(arr_162, arr_16)
    if not segments:
        segments = [(0, len(arr_162), arr_162, arr_16)]
    out: List[VideoSampleRecord] = []
    for _s, _e, seg_162, seg_16 in segments:
        if len(seg_162) < 4:
            continue
        seg_nmm = seg_16 if seg_16 is not None else np.zeros((len(seg_162), NMM_DIM), dtype=np.float32)
        out.append(
            VideoSampleRecord(
                video_id=video_id,
                signer_id=signer_id,
                label=slug,
                frames=seg_162,
                nmm_frames=seg_nmm,
            )
        )
    return out


def load_local_qipedc_records(
    raw_dir: Path = Path("data/raw/online_vsl"),
    cache_dir: Path = Path("data/interim/qipedc"),
    models_dir: Path = Path("public/models"),
    frame_stride: int = 2,
    max_width: int = 480,
    max_workers: int = 4,
) -> Tuple[List[VideoSampleRecord], Dict[str, str]]:
    """
    Trích xuất (hoặc nạp từ cache) toàn bộ clip QIPEDC cục bộ tại `data/raw/online_vsl/<slug>/*.mp4`
    với signer_id vùng miền thật (`qipedc_B`, `qipedc_N`, `qipedc_T`) và video_id độc lập.
    """
    rdir = Path(raw_dir)
    if not rdir.exists() or not rdir.is_dir():
        return [], {}

    slug_to_vi = {slugify_vi(w): w for w in CORE_VSL_WORDS}
    tasks: List[Tuple[str, str, str, str, str, str, int, int]] = []
    label_vi_map: Dict[str, str] = {}

    for word_dir in sorted([d for d in rdir.iterdir() if d.is_dir()], key=lambda p: p.name.lower()):
        slug = slugify_vi(word_dir.name)
        mp4s = sorted(
            [p for p in word_dir.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_VIDEO_EXTENSIONS],
            key=lambda p: p.name.lower(),
        )
        if not mp4s:
            continue
        label_vi_map[slug] = slug_to_vi.get(slug, slug.replace("_", " "))
        for mp4 in mp4s:
            stem = mp4.stem
            region = stem[-1] if stem and stem[-1] in ("B", "N", "T") else stem
            signer_id = f"qipedc_{region}"
            video_id = f"qipedc_{slug}_{stem}"
            cache_path = Path(cache_dir) / f"{video_id}.npz"
            tasks.append(
                (str(mp4), str(cache_path), video_id, signer_id, slug, str(models_dir), frame_stride, max_width)
            )

    if not tasks:
        return [], {}

    logger.info("Nạp/trích xuất %d clip QIPEDC cục bộ (%d workers)...", len(tasks), max_workers)
    records: List[VideoSampleRecord] = []
    if max_workers <= 1:
        for t in tasks:
            try:
                records.extend(_extract_qipedc_local_worker(t))
            except Exception as exc:
                logger.warning("Lỗi trích xuất QIPEDC %s: %s", t[0], exc)
    else:
        with ProcessPoolExecutor(max_workers=max_workers) as pool:
            futures = {pool.submit(_extract_qipedc_local_worker, t): t for t in tasks}
            for fut in as_completed(futures):
                t = futures[fut]
                try:
                    records.extend(fut.result())
                except Exception as exc:
                    logger.warning("Lỗi trích xuất QIPEDC %s: %s", t[0], exc)

    records.sort(key=lambda r: (r.label, r.signer_id, r.video_id))
    return records, label_vi_map


def load_vid33_captioned_records(
    enriched_manifest: Sequence[Dict[str, Any]],
    captions_json: Path,
    preferred_interim_dir: Path = Path("data/interim/vid33_3d"),
    fallback_interim_dir: Path = DEFAULT_INTERIM_CACHE_DIR,
    skip_intro_banners: bool = True,
) -> Tuple[List[VideoSampleRecord], Dict[str, str], str]:
    """
    Nạp các cửa sổ ký hiệu có phụ đề thật từ 33 video cục bộ (`local_signer_01..11`).
    Ưu tiên đọc đặc trưng mới từ `data/interim/vid33_3d/` (fallback về `data/interim/vid33/`),
    và cắt theo `start_sec..end_sec` dùng `effective_fps = fps / frame_stride` để độc lập stride.
    """
    windows = _load_local_caption_windows(captions_json)
    manifest_by_vid = {str(e["video_id"]): e for e in enriched_manifest}

    windows_by_vid: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for w in windows:
        if skip_intro_banners and bool(w.get("is_intro_banner", False)):
            continue
        vid_id = str(w.get("video_id", ""))
        if vid_id:
            windows_by_vid[vid_id].append(w)

    records: List[VideoSampleRecord] = []
    label_vi_map: Dict[str, str] = {}
    used_3d_count = 0
    used_legacy_count = 0

    for entry in enriched_manifest:
        vid_id = str(entry["video_id"])
        signer_id = str(entry["signer_id"])

        cand_3d = Path(preferred_interim_dir) / f"{vid_id}.npz"
        cand_legacy = Path(entry.get("cache_path") or (Path(fallback_interim_dir) / f"{vid_id}.npz"))
        if cand_3d.exists():
            cache_path = cand_3d
            used_3d_count += 1
        elif cand_legacy.exists():
            cache_path = cand_legacy
            used_legacy_count += 1
        else:
            logger.warning("Không tìm thấy cache đặc trưng cho %s", vid_id)
            continue

        with np.load(cache_path) as cached:
            frames = np.nan_to_num(np.asarray(cached["frames"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
            nmm_frames = np.nan_to_num(
                np.asarray(cached["nmm_frames"], dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0
            )
            fps = float(cached["fps"]) if "fps" in cached else float(entry.get("fps", 30.0))
            stride = int(cached["frame_stride"]) if "frame_stride" in cached else int(entry.get("frame_stride", 8))
            timestamps_sec = (
                np.asarray(cached["timestamps_sec"], dtype=np.float32)
                if "timestamps_sec" in cached
                else None
            )

        if frames.ndim != 2 or frames.shape[1] != FEATURE_DIM or frames.shape[0] < 4:
            continue
        eff_fps = max(0.5, fps / max(1, stride))
        n_frames = len(frames)

        vid_windows = windows_by_vid.get(vid_id, [])
        if vid_windows:
            for item in vid_windows:
                canon_vi = str(item.get("canonical_vi") or "").strip()
                if not canon_vi:
                    continue
                slug = str(item.get("canonical_slug") or "").strip() or slugify_vi(canon_vi)
                if not slug:
                    continue
                if "start_sec" in item and "end_sec" in item:
                    start_s = float(item["start_sec"])
                    end_s = float(item["end_sec"])
                    if timestamps_sec is not None and len(timestamps_sec) == n_frames:
                        s_idx = int(np.searchsorted(timestamps_sec, start_s, side="left"))
                        e_idx = int(np.searchsorted(timestamps_sec, end_s, side="right"))
                        s_idx = max(0, min(n_frames - 1, s_idx))
                        e_idx = max(s_idx + 1, min(n_frames, e_idx))
                    else:
                        s_idx = max(0, min(n_frames - 1, int(round(start_s * eff_fps))))
                        e_idx = max(s_idx + 1, min(n_frames, int(round(end_s * eff_fps))))
                else:
                    s_idx = max(0, min(n_frames - 1, int(item.get("start_frame", 0))))
                    e_idx = max(s_idx + 1, min(n_frames, int(item.get("end_frame", n_frames))))
                seg_162 = frames[s_idx:e_idx]
                seg_16 = nmm_frames[s_idx:e_idx]
                if len(seg_162) < 4:
                    continue
                label_vi_map.setdefault(slug, canon_vi)
                records.append(
                    VideoSampleRecord(
                        video_id=vid_id,
                        signer_id=signer_id,
                        label=slug,
                        frames=seg_162,
                        nmm_frames=seg_16,
                    )
                )
        elif not windows:
            # Fallback khi không có captions_json (giữ tương thích)
            label_vi_map.update(STOKOE_SIGN_FORM_LABELS_VI)
            segments = segment_active_sign_windows(frames, nmm_frames)
            if not segments:
                segments = [(0, len(frames), frames, nmm_frames)]
            for _s, _e, seg_162, seg_16 in segments:
                seg_nmm = seg_16 if seg_16 is not None else np.zeros((len(seg_162), NMM_DIM), dtype=np.float32)
                records.append(
                    VideoSampleRecord(
                        video_id=vid_id,
                        signer_id=signer_id,
                        label=classify_stokoe_sign_form(seg_162),
                        frames=seg_162,
                        nmm_frames=seg_nmm,
                    )
                )

    source_tag = (
        f"vid33_3d({used_3d_count})"
        if used_3d_count > 0 and used_legacy_count == 0
        else f"vid33_3d({used_3d_count})+vid33({used_legacy_count})"
        if used_3d_count > 0
        else f"vid33({used_legacy_count})"
    )
    _ = manifest_by_vid
    return records, label_vi_map, source_tag
