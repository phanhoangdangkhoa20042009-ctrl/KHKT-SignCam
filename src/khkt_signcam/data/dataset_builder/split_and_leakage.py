"""
Chia tập train/val/test phân tầng không rò rỉ (Signer- & Video-Disjoint),
tách benchmark/gallery, kiểm toán NN L2, và lưu .npz + metadata JSON.
"""

from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.video_landmark_extractor import (
    TIME_STEPS,
    VideoSampleRecord,
    _build_connected_group_components,
    _validate_record_ids,
    assert_split_disjointness,
    resample_sequence,
)


def assign_stratified_video_splits(
    records: Sequence[VideoSampleRecord],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    require_train_coverage: bool = True,
) -> List[VideoSampleRecord]:
    """
    Chia train/val/test phân tầng theo nhãn nhưng LUÔN nhóm theo thành phần liên thông
    (signer_id, video_id) để đảm bảo không có video_id lẫn signer_id nào bị rò rỉ giữa các tập.
    Khi `require_train_coverage=True`, bất kỳ thành phần nào là thành phần cuối cùng còn lại
    của một nhãn chưa xuất hiện trong `train` sẽ được ưu tiên đặt vào `train` để tránh lớp unseen
    ở `val`/`test`.
    """
    if val_ratio < 0.0 or test_ratio < 0.0 or (val_ratio + test_ratio) >= 1.0:
        raise ValueError("val_ratio, test_ratio phải >= 0 và val_ratio + test_ratio < 1.0")
    if not records:
        return []

    _validate_record_ids(records)
    components = _build_connected_group_components(records)
    n_comps = len(components)

    if n_comps == 1:
        comp_splits = ["train"]
    else:
        use_test = test_ratio > 0.0 and n_comps >= 2
        use_val = val_ratio > 0.0 and n_comps >= 3
        active_splits = ["train"]
        if use_test:
            active_splits.append("test")
        if use_val:
            active_splits.append("val")

        target_ratios: Dict[str, float] = {
            "train": 1.0 - (val_ratio if use_val else 0.0) - (test_ratio if use_test else 0.0)
        }
        if use_test:
            target_ratios["test"] = test_ratio
        if use_val:
            target_ratios["val"] = val_ratio

        # Thống kê nhãn trên từng component và toàn cục
        comp_label_counts: List[Dict[str, int]] = []
        label_num_comps: Dict[str, int] = defaultdict(int)
        total_label_samples: Dict[str, int] = defaultdict(int)
        for comp in components:
            cnts: Dict[str, int] = defaultdict(int)
            for r in comp:
                cnts[r.label] += 1
                total_label_samples[r.label] += 1
            for lbl in cnts:
                label_num_comps[lbl] += 1
            comp_label_counts.append(dict(cnts))

        remaining_comps_for_label: Dict[str, int] = dict(label_num_comps)

        def _comp_order_key(idx: int) -> Tuple[int, int, int, str]:
            cnts = comp_label_counts[idx]
            min_freq = min(label_num_comps[lbl] for lbl in cnts)
            signers = ",".join(sorted({r.signer_id for r in components[idx]}))
            videos = ",".join(sorted({r.video_id for r in components[idx]}))
            digest = hashlib.sha256(f"{signers}::{videos}".encode("utf-8")).hexdigest()
            return (min_freq, -len(cnts), -len(components[idx]), digest)

        sorted_indices = sorted(range(n_comps), key=_comp_order_key)

        total_samples = max(1, len(records))
        split_comp_counts: Dict[str, int] = {s: 0 for s in active_splits}
        split_sample_counts: Dict[str, int] = {s: 0 for s in active_splits}
        split_label_counts: Dict[str, Dict[str, int]] = {s: defaultdict(int) for s in active_splits}
        comp_splits = ["train"] * n_comps

        for pos, idx in enumerate(sorted_indices):
            comp = components[idx]
            cnts = comp_label_counts[idx]
            comp_size = len(comp)
            remaining = n_comps - pos
            empty_splits = [s for s in active_splits if split_comp_counts[s] == 0]

            must_go_train = require_train_coverage and any(
                split_label_counts["train"][lbl] == 0 and remaining_comps_for_label[lbl] <= 1
                for lbl in cnts
            )

            if must_go_train and not (remaining <= len(empty_splits) and "train" not in empty_splits):
                candidates = ["train"]
            elif remaining <= len(empty_splits):
                candidates = empty_splits
            else:
                candidates = active_splits

            best_split = candidates[0]
            best_score: Optional[Tuple[int, int, int, float, float, int]] = None

            for cand in candidates:
                is_empty_bonus = 1 if split_comp_counts[cand] == 0 else 0
                new_label_coverage = sum(
                    1 for lbl in cnts if split_label_counts[cand][lbl] == 0
                )
                # Ưu tiên đưa nhãn 2-signer chưa có ở train vào train trước khi đưa vào val/test
                train_rare_bonus = 0
                if require_train_coverage and cand == "train":
                    train_rare_bonus = sum(
                        1
                        for lbl in cnts
                        if label_num_comps[lbl] == 2 and split_label_counts["train"][lbl] == 0
                    )

                # Tính sai số bình phương tỷ lệ toàn cục và theo từng nhãn nếu đặt vào cand
                global_err = 0.0
                label_err = 0.0
                for s in active_splits:
                    s_samples = split_sample_counts[s] + (comp_size if s == cand else 0)
                    global_err += ((s_samples / total_samples) - target_ratios[s]) ** 2
                    for lbl in cnts:
                        s_lbl = split_label_counts[s][lbl] + (cnts[lbl] if s == cand else 0)
                        lbl_tot = max(1, total_label_samples[lbl])
                        label_err += ((s_lbl / lbl_tot) - target_ratios[s]) ** 2

                score = (
                    train_rare_bonus,
                    new_label_coverage,
                    is_empty_bonus,
                    -(label_err + global_err),
                    target_ratios[cand],
                    -active_splits.index(cand),
                )
                if best_score is None or score > best_score:
                    best_score = score
                    best_split = cand

            comp_splits[idx] = best_split
            split_comp_counts[best_split] += 1
            split_sample_counts[best_split] += comp_size
            for lbl, c in cnts.items():
                split_label_counts[best_split][lbl] += c
                remaining_comps_for_label[lbl] -= 1

    pair_to_split: Dict[Tuple[str, str], str] = {}
    for comp, split_name in zip(components, comp_splits):
        for r in comp:
            pair_to_split[(r.signer_id, r.video_id)] = split_name

    out: List[VideoSampleRecord] = []
    for r in records:
        out.append(
            VideoSampleRecord(
                video_id=r.video_id,
                signer_id=r.signer_id,
                label=r.label,
                frames=np.nan_to_num(np.asarray(r.frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                nmm_frames=np.nan_to_num(np.asarray(r.nmm_frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                split=pair_to_split[(r.signer_id, r.video_id)],
            )
        )
    assert_split_disjointness(out)
    return out


def partition_multi_signer_benchmark_and_gallery(
    records: Sequence[VideoSampleRecord],
    min_signers: int = 2,
) -> Tuple[List[VideoSampleRecord], List[VideoSampleRecord]]:
    """
    Tách nghiêm ngặt các lớp đa người ký (`>= min_signers` signer_id và video_id độc lập)
    vào tập benchmark Gate 1, và đẩy toàn bộ lớp chỉ có 1 signer vào DTW retrieval gallery
    (TUYỆT ĐỐI không rò rỉ vào độ chính xác held-out Gate 1).
    """
    _validate_record_ids(records)
    by_label: Dict[str, List[VideoSampleRecord]] = defaultdict(list)
    for rec in records:
        by_label[rec.label].append(rec)

    benchmark: List[VideoSampleRecord] = []
    gallery: List[VideoSampleRecord] = []
    for lbl in sorted(by_label.keys()):
        lbl_recs = by_label[lbl]
        n_signers = len({r.signer_id for r in lbl_recs})
        n_videos = len({r.video_id for r in lbl_recs})
        if n_signers >= min_signers and n_videos >= min_signers:
            benchmark.extend(lbl_recs)
        else:
            gallery.extend(lbl_recs)
    return benchmark, gallery


def check_split_nearest_neighbor_leakage(
    records: Sequence[VideoSampleRecord],
    near_dup_threshold: float = 1e-3,
) -> Dict[str, Any]:
    """
    Đo khoảng cách L2 nhỏ nhất giữa các chuỗi held-out (val/test) và tập train
    (cả cùng lớp và mọi lớp) để phát hiện bản sao/cận-trùng rò rỉ dữ liệu.
    """
    train_recs = [r for r in records if r.split == "train"]
    if not train_recs:
        return {"train_count": 0, "splits": {}}

    train_vecs = np.stack([resample_sequence(r.frames, TIME_STEPS).reshape(-1) for r in train_recs]).astype(np.float32)
    train_labels = np.array([r.label for r in train_recs])

    audit: Dict[str, Any] = {
        "train_count": len(train_recs),
        "near_dup_threshold": float(near_dup_threshold),
        "splits": {},
    }
    for split_name in ("val", "test"):
        sub = [r for r in records if r.split == split_name]
        if not sub:
            continue
        sub_vecs = np.stack([resample_sequence(r.frames, TIME_STEPS).reshape(-1) for r in sub]).astype(np.float32)
        any_dists: List[float] = []
        same_dists: List[float] = []
        near_dups = 0
        for rec, vec in zip(sub, sub_vecs):
            dists = np.linalg.norm(train_vecs - vec[None, :], axis=1)
            min_any = float(np.min(dists))
            any_dists.append(min_any)
            if min_any < near_dup_threshold:
                near_dups += 1
            same_mask = train_labels == rec.label
            if np.any(same_mask):
                same_dists.append(float(np.min(dists[same_mask])))
        audit["splits"][split_name] = {
            "count": len(sub),
            "min_any_class_l2": round(float(min(any_dists)), 6),
            "median_any_class_l2": round(float(np.median(any_dists)), 6),
            "min_same_class_l2": round(float(min(same_dists)), 6) if same_dists else None,
            "median_same_class_l2": round(float(np.median(same_dists)), 6) if same_dists else None,
            "near_duplicate_count": int(near_dups),
        }
    return audit


def save_gallery_npz_and_metadata(
    gallery_records: Sequence[VideoSampleRecord],
    label_vi_map: Dict[str, str],
    out_dir: Path,
) -> Tuple[Optional[Path], Optional[Path]]:
    """
    Lưu các lớp đơn-signer tách biệt hoàn toàn cho DTW retrieval gallery
    (KHÔNG dùng để đánh giá Gate 1 Signer-Independent).
    """
    if not gallery_records:
        return None, None
    out_dir.mkdir(parents=True, exist_ok=True)
    _validate_record_ids(gallery_records)
    sorted_labels = sorted({r.label for r in gallery_records})
    label_to_id = {lbl: idx for idx, lbl in enumerate(sorted_labels)}

    sequences = np.stack([resample_sequence(r.frames, TIME_STEPS) for r in gallery_records]).astype(np.float32)
    nmm_sequences = np.stack([resample_sequence(r.nmm_frames, TIME_STEPS) for r in gallery_records]).astype(np.float32)
    npz_path = out_dir / "online_vsl_gallery.npz"
    np.savez_compressed(
        npz_path,
        sequences=np.nan_to_num(sequences, nan=0.0, posinf=0.0, neginf=0.0),
        nmm_sequences=np.nan_to_num(nmm_sequences, nan=0.0, posinf=0.0, neginf=0.0),
        labels=np.array([label_to_id[r.label] for r in gallery_records], dtype=np.int64),
        label_names=np.array([r.label for r in gallery_records]),
        video_ids=np.array([r.video_id for r in gallery_records]),
        signer_ids=np.array([r.signer_id for r in gallery_records]),
    )
    meta: Dict[str, Dict[str, Any]] = {}
    for lbl, idx in label_to_id.items():
        lbl_recs = [r for r in gallery_records if r.label == lbl]
        meta[str(idx)] = {
            "class_id": f"gallery_{idx:04d}",
            "name": lbl,
            "label_vi": label_vi_map.get(lbl, lbl),
            "num_samples": len(lbl_recs),
            "num_videos": len({r.video_id for r in lbl_recs}),
            "num_signers": len({r.signer_id for r in lbl_recs}),
            "role": "dtw_retrieval_gallery_only",
        }
    meta_path = out_dir / "online_vsl_gallery_metadata.json"
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return npz_path, meta_path


def save_benchmark_npz_and_metadata(
    records: Sequence[VideoSampleRecord],
    label_vi_map: Dict[str, str],
    out_dir: Path,
) -> Tuple[Dict[str, Path], Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    _validate_record_ids(records)
    assert_split_disjointness(records)
    sorted_labels = sorted({r.label for r in records})
    label_to_id = {lbl: idx for idx, lbl in enumerate(sorted_labels)}

    saved: Dict[str, Path] = {}
    for split_name in ("train", "val", "test"):
        subset = [r for r in records if r.split == split_name]
        if not subset:
            continue
        sequences = np.stack([resample_sequence(r.frames, TIME_STEPS) for r in subset]).astype(np.float32)
        nmm_sequences = np.stack([resample_sequence(r.nmm_frames, TIME_STEPS) for r in subset]).astype(np.float32)
        if not np.isfinite(sequences).all() or not np.isfinite(nmm_sequences).all():
            raise ValueError(f"Split {split_name} chứa NaN/Inf trong sequences hoặc nmm_sequences")
        path = out_dir / f"online_vsl_{split_name}.npz"
        np.savez_compressed(
            path,
            sequences=sequences,
            nmm_sequences=nmm_sequences,
            labels=np.array([label_to_id[r.label] for r in subset], dtype=np.int64),
            label_names=np.array([r.label for r in subset]),
            video_ids=np.array([r.video_id for r in subset]),
            signer_ids=np.array([r.signer_id for r in subset]),
        )
        saved[split_name] = path

    metadata: Dict[str, Dict[str, object]] = {}
    for lbl, idx in label_to_id.items():
        lbl_recs = [r for r in records if r.label == lbl]
        metadata[str(idx)] = {
            "class_id": f"online_{idx:04d}",
            "name": lbl,
            "label_vi": label_vi_map.get(lbl, lbl),
            "train_samples": sum(1 for r in lbl_recs if r.split == "train"),
            "val_samples": sum(1 for r in lbl_recs if r.split == "val"),
            "test_samples": sum(1 for r in lbl_recs if r.split == "test"),
            "num_videos": len({r.video_id for r in lbl_recs}),
            "num_signers": len({r.signer_id for r in lbl_recs}),
        }

    meta_path = out_dir / "online_vsl_metadata.json"
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)
    return saved, meta_path
