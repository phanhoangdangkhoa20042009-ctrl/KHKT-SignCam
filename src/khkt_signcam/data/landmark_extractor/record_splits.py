"""
Record dataclass and deterministic zero-leakage (signer_id, video_id) split logic.
"""

from __future__ import annotations

import hashlib
from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence, Set, Tuple

import numpy as np

FEATURE_DIM = 162
NMM_DIM = 16
TIME_STEPS = 35


@dataclass
class VideoSampleRecord:
    video_id: str
    signer_id: str
    label: str
    frames: np.ndarray      # (T, 162) float32
    nmm_frames: np.ndarray  # (T, 16) float32
    split: str = "train"
    pose_3d: Optional[np.ndarray] = None        # (T, 33, 3) float32
    left_hand_3d: Optional[np.ndarray] = None   # (T, 21, 3) float32
    right_hand_3d: Optional[np.ndarray] = None  # (T, 21, 3) float32
    pose_vis: Optional[np.ndarray] = None       # (T, 33) float32
    hand_present: Optional[np.ndarray] = None   # (T, 2) bool [left, right]


def _validate_record_ids(records: Sequence[VideoSampleRecord]) -> None:
    for idx, rec in enumerate(records):
        if not isinstance(rec.video_id, str) or not rec.video_id.strip():
            raise ValueError(f"Record[{idx}] có video_id rỗng hoặc không hợp lệ")
        if not isinstance(rec.signer_id, str) or not rec.signer_id.strip():
            raise ValueError(f"Record[{idx}] có signer_id rỗng hoặc không hợp lệ")


def _build_connected_group_components(
    records: Sequence[VideoSampleRecord],
) -> List[List[VideoSampleRecord]]:
    """
    Gom các VideoSampleRecord thành các thành phần liên thông trên đồ thị hai phía
    (signer_id <-> video_id) để đảm bảo không có signer_id hay video_id nào bị chia cắt.
    """
    parent: Dict[Tuple[str, str], Tuple[str, str]] = {}

    def find(node: Tuple[str, str]) -> Tuple[str, str]:
        root = node
        while parent[root] != root:
            root = parent[root]
        while parent[node] != root:
            nxt = parent[node]
            parent[node] = root
            node = nxt
        return root

    def union(a: Tuple[str, str], b: Tuple[str, str]) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[rb] = ra

    for rec in records:
        s_node = ("s", rec.signer_id)
        v_node = ("v", rec.video_id)
        if s_node not in parent:
            parent[s_node] = s_node
        if v_node not in parent:
            parent[v_node] = v_node
        union(s_node, v_node)

    grouped: Dict[Tuple[str, str], List[VideoSampleRecord]] = defaultdict(list)
    for rec in records:
        grouped[find(("s", rec.signer_id))].append(rec)

    def _component_sort_key(comp: List[VideoSampleRecord]) -> str:
        signers = ",".join(sorted({r.signer_id for r in comp}))
        videos = ",".join(sorted({r.video_id for r in comp}))
        canonical = f"{signers}::{videos}"
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()

    components = list(grouped.values())
    components.sort(key=_component_sort_key)
    return components


def assert_split_disjointness(records: Sequence[VideoSampleRecord]) -> None:
    """Kiểm tra cả video_id và signer_id hoàn toàn tách biệt giữa train/val/test."""
    split_videos: Dict[str, Set[str]] = {"train": set(), "val": set(), "test": set()}
    split_signers: Dict[str, Set[str]] = {"train": set(), "val": set(), "test": set()}
    for rec in records:
        if rec.split not in split_videos:
            raise ValueError(f"Split không hợp lệ: {rec.split!r}")
        split_videos[rec.split].add(rec.video_id)
        split_signers[rec.split].add(rec.signer_id)

    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        vid_overlap = split_videos[a] & split_videos[b]
        if vid_overlap:
            raise RuntimeError(
                f"Phát hiện rò rỉ video_id giữa {a} và {b}: {sorted(vid_overlap)}"
            )
        signer_overlap = split_signers[a] & split_signers[b]
        if signer_overlap:
            raise RuntimeError(
                f"Phát hiện rò rỉ signer_id giữa {a} và {b}: {sorted(signer_overlap)}"
            )


def assign_video_splits(
    records: Sequence[VideoSampleRecord],
    val_ratio: float = 0.15,
    test_ratio: float = 0.15,
    require_all_splits: bool = False,
) -> List[VideoSampleRecord]:
    """
    Chia train/val/test theo thành phần liên thông (signer_id, video_id) tất định,
    đảm bảo 100% không rò rỉ video_id lẫn signer_id giữa các tập.
    """
    if val_ratio < 0.0 or test_ratio < 0.0 or (val_ratio + test_ratio) >= 1.0:
        raise ValueError("val_ratio, test_ratio phải >= 0 và val_ratio + test_ratio < 1.0")
    if not records:
        return []

    _validate_record_ids(records)
    components = _build_connected_group_components(records)
    n_groups = len(components)

    if n_groups == 1:
        if require_all_splits and (val_ratio > 0.0 or test_ratio > 0.0):
            raise ValueError(
                "Zero-leakage splitting requires >= 2 disjoint (signer_id, video_id) components "
                "when val/test splits are requested."
            )
        comp_splits = ["train"]
    else:
        if require_all_splits and val_ratio > 0.0 and test_ratio > 0.0 and n_groups < 3:
            raise ValueError(
                "require_all_splits=True with both val_ratio > 0 and test_ratio > 0 "
                "requires >= 3 disjoint (signer_id, video_id) components."
            )
        n_test = max(1, round(n_groups * test_ratio)) if (test_ratio > 0.0 and n_groups >= 2) else 0
        n_val = max(1, round(n_groups * val_ratio)) if (val_ratio > 0.0 and (n_groups - n_test) >= 2) else 0
        while n_test + n_val >= n_groups:
            if n_val > 0:
                n_val -= 1
            elif n_test > 0:
                n_test -= 1
            else:
                break
        comp_splits = (
            ["test"] * n_test
            + ["val"] * n_val
            + ["train"] * (n_groups - n_test - n_val)
        )

    pair_to_split: Dict[Tuple[str, str], str] = {}
    for comp, split_name in zip(components, comp_splits):
        for rec in comp:
            pair_to_split[(rec.signer_id, rec.video_id)] = split_name

    out: List[VideoSampleRecord] = []
    for rec in records:
        out.append(
            VideoSampleRecord(
                video_id=rec.video_id,
                signer_id=rec.signer_id,
                label=rec.label,
                frames=np.nan_to_num(np.asarray(rec.frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                nmm_frames=np.nan_to_num(np.asarray(rec.nmm_frames, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0),
                split=pair_to_split[(rec.signer_id, rec.video_id)],
                pose_3d=rec.pose_3d,
                left_hand_3d=rec.left_hand_3d,
                right_hand_3d=rec.right_hand_3d,
                pose_vis=rec.pose_vis,
                hand_present=rec.hand_present,
            )
        )
    assert_split_disjointness(out)
    return out
