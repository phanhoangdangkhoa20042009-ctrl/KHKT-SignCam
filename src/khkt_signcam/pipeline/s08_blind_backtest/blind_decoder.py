"""
Strictly Blind Continuous VSL Tracker, Segmenter, Open-Vocab Classifier & Sentence Decoder.

STRICT BLIND PROTOCOL:
- This module NEVER imports, loads, or receives ground-truth subtitles or text hints.
- Every decode call accepts ONLY numeric landmark tensors `(observer_162, timestamps_sec, fps, hand_conf)`.
- Supports:
  1. Standard ONNX SignNet / Open-Vocab SignNet models (`landmarks: (B, 35, 162)` -> `logits` [+ optional `embeddings`]).
  2. Open-Vocab Prototype / Template retrieval (`open_vocab_prototypes.npz` or `vsl_clean_templates.json`)
     using geometry-invariant cosine similarity so classes beyond a closed softmax head are also recognized.
  3. Optional callable scorer injection for deterministic unit tests and pluggable continuous decoders.
"""

from __future__ import annotations

import json
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np
import onnxruntime as ort

from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.pipeline import OBSERVER_DIM, TIME_STEPS
from src.khkt_signcam.pipeline.s03_sub_align.subtitle_aligner import compute_hand_motion_energy
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import softmax_np
from src.khkt_signcam.pipeline.s05_train.geometry_features import extract_geometry_features_np


@dataclass(frozen=True)
class TrackingMetrics:
    """Per-video / per-viewpoint hand tracking coverage and continuity diagnostics."""

    total_frames: int
    active_frames: int
    tracking_coverage_pct: float
    tracking_continuity_pct: float
    dropout_count: int
    longest_dropout_frames: int
    mean_hand_conf: float

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass
class SegmentedWindow:
    """Candidate continuous signing window extracted blindly from landmark motion."""

    window_id: int
    start_frame: int
    end_frame: int
    start_sec: float
    end_sec: float
    hand_coverage_pct: float
    mean_motion_energy: float
    is_static_hold: bool
    sequence_35x162: np.ndarray  # (35, 162) float32


@dataclass(frozen=True)
class DecodedWindowPrediction:
    """Classifier output for a single segmented candidate window."""

    window_id: int
    start_sec: float
    end_sec: float
    top1_slug: str
    top1_vi: str
    top1_confidence: float
    top5_candidates: List[Dict[str, Any]]
    is_accepted: bool
    source_backend: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


@dataclass(frozen=True)
class BlindDecodeResult:
    """Complete strictly-blind decoding output for one `(video_id, viewpoint)` pair."""

    video_id: str
    viewpoint: str
    duration_sec: float
    tracking: TrackingMetrics
    windows_segmented: int
    raw_window_predictions: List[DecodedWindowPrediction]
    decoded_tokens: List[Dict[str, Any]]
    decoded_sentence_vi: str
    inference_latency_ms_per_window: float
    vocabulary_size: int
    vocabulary_slugs: List[str]
    vocabulary_vi: Dict[str, str]
    backend_summary: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "video_id": self.video_id,
            "viewpoint": self.viewpoint,
            "duration_sec": round(float(self.duration_sec), 3),
            "tracking": self.tracking.to_dict(),
            "windows_segmented": int(self.windows_segmented),
            "raw_window_predictions": [p.to_dict() for p in self.raw_window_predictions],
            "decoded_tokens": list(self.decoded_tokens),
            "decoded_sentence_vi": self.decoded_sentence_vi,
            "inference_latency_ms_per_window": round(float(self.inference_latency_ms_per_window), 3),
            "vocabulary_size": int(self.vocabulary_size),
            "backend_summary": self.backend_summary,
        }


def compute_tracking_metrics(
    observer_162: np.ndarray,
    hand_conf: Optional[np.ndarray] = None,
) -> TrackingMetrics:
    """Compute hand tracking coverage (%) and active-span continuity (%) without any labels."""
    arr = np.nan_to_num(np.asarray(observer_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    total = int(arr.shape[0]) if arr.ndim == 2 else 0
    if total == 0:
        return TrackingMetrics(0, 0, 0.0, 0.0, 0, 0, 0.0)

    present = (arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)
    active_idx = np.flatnonzero(present)
    active_frames = int(len(active_idx))
    coverage_pct = (active_frames / total) * 100.0

    if active_frames == 0:
        mean_hc = float(np.mean(hand_conf)) if hand_conf is not None and len(hand_conf) == total else 0.0
        return TrackingMetrics(total, 0, 0.0, 0.0, 0, 0, round(mean_hc, 4))

    # Measure continuity strictly inside the signer's active signing span [first_active..last_active]
    first_a, last_a = int(active_idx[0]), int(active_idx[-1])
    span = present[first_a : last_a + 1]
    span_len = len(span)
    dropout_count = 0
    longest_dropout = 0
    cur_drop = 0
    for is_p in span:
        if not bool(is_p):
            cur_drop += 1
            if cur_drop == 1:
                dropout_count += 1
            if cur_drop > longest_dropout:
                longest_dropout = cur_drop
        else:
            cur_drop = 0

    continuity_pct = (float(np.sum(span)) / max(1, span_len)) * 100.0
    if hand_conf is not None and len(hand_conf) == total:
        mean_hc = float(np.mean(np.clip(np.asarray(hand_conf, dtype=np.float32), 0.0, 1.0)))
    else:
        mean_hc = float(active_frames / total)

    return TrackingMetrics(
        total_frames=total,
        active_frames=active_frames,
        tracking_coverage_pct=round(coverage_pct, 2),
        tracking_continuity_pct=round(continuity_pct, 2),
        dropout_count=int(dropout_count),
        longest_dropout_frames=int(longest_dropout),
        mean_hand_conf=round(mean_hc, 4),
    )


def _find_valley_split_points(
    energy: np.ndarray,
    timestamps_sec: np.ndarray,
    span_start: int,
    span_end: int,
    min_seg_sec: float = 0.75,
    max_seg_sec: float = 3.20,
) -> List[Tuple[int, int]]:
    """
    Split a long continuous signing span at local motion-energy valleys (co-articulation troughs)
    or evenly bounded overlapping windows when signing has no clear pauses.
    """
    duration = float(timestamps_sec[span_end - 1] - timestamps_sec[span_start])
    if duration <= max_seg_sec:
        return [(span_start, span_end)]

    # Smooth energy with 3-frame moving average to avoid single-frame jitter valleys
    seg_e = energy[span_start:span_end].astype(np.float64)
    if len(seg_e) >= 3:
        kernel = np.array([0.25, 0.50, 0.25], dtype=np.float64)
        smooth_e = np.convolve(np.pad(seg_e, (1, 1), mode="edge"), kernel, mode="valid")
    else:
        smooth_e = seg_e

    # Collect interior local minima whose energy is below the 45th percentile of the span
    e_cut = float(np.percentile(smooth_e, 45))
    valleys: List[int] = []
    for k in range(2, len(smooth_e) - 2):
        if smooth_e[k] <= smooth_e[k - 1] and smooth_e[k] <= smooth_e[k + 1] and smooth_e[k] <= e_cut:
            valleys.append(span_start + k)

    # Greedily step through the span picking valleys inside [min_seg_sec, max_seg_sec]
    sub_spans: List[Tuple[int, int]] = []
    cur = span_start
    while cur < span_end:
        rem_dur = float(timestamps_sec[span_end - 1] - timestamps_sec[cur])
        if rem_dur <= max_seg_sec:
            if span_end - cur >= 4:
                sub_spans.append((cur, span_end))
            break

        cur_t = float(timestamps_sec[cur])
        cands = [
            v for v in valleys
            if v > cur and min_seg_sec <= (float(timestamps_sec[v]) - cur_t) <= max_seg_sec
        ]
        if cands:
            best_v = min(cands, key=lambda idx: float(smooth_e[idx - span_start]))
            sub_spans.append((cur, best_v))
            cur = best_v
        else:
            # No clear valley -> sliding window step (window ~1.8s, stride ~1.0s)
            target_end_t = cur_t + min(1.80, max_seg_sec * 0.85)
            end_i = int(np.searchsorted(timestamps_sec, target_end_t, side="right"))
            end_i = max(cur + 4, min(span_end, end_i))
            sub_spans.append((cur, end_i))
            next_t = cur_t + max(0.85, min_seg_sec)
            next_i = int(np.searchsorted(timestamps_sec, next_t, side="left"))
            cur = max(cur + 2, next_i)
            if cur >= span_end - 3:
                break

    return sub_spans


def segment_continuous_signing(
    observer_162: np.ndarray,
    timestamps_sec: np.ndarray,
    fps: float = 10.0,
    min_frames: int = 6,
    max_gap_frames: int = 4,
    motion_threshold: float = 0.008,
    min_seg_sec: float = 0.75,
    max_seg_sec: float = 3.20,
    target_steps: int = TIME_STEPS,
) -> List[SegmentedWindow]:
    """
    Blindly segment a continuous long-video `(T, 162)` stream into sign-level windows.
    Handles both discrete signs with pauses AND uninterrupted multi-sign continuous signing,
    as well as static pose holds (hand present with low motion energy).
    """
    arr = np.nan_to_num(np.asarray(observer_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    ts = np.asarray(timestamps_sec, dtype=np.float64).reshape(-1)
    n_frames = len(arr)
    if arr.ndim != 2 or n_frames == 0 or arr.shape[1] != OBSERVER_DIM or len(ts) != n_frames:
        return []

    hand_present = (arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)
    if not np.any(hand_present):
        return []

    energy = compute_hand_motion_energy(arr)

    # Fill tiny hand-tracking dropouts <= max_gap_frames so a 2-frame glitch doesn't shred a sign
    filled_present = hand_present.copy()
    p_idx = np.flatnonzero(filled_present)
    if len(p_idx) >= 2 and max_gap_frames > 0:
        for a, b in zip(p_idx[:-1], p_idx[1:]):
            if 0 < int(b - a - 1) <= max_gap_frames:
                filled_present[a + 1 : b] = True

    # Extract contiguous active hand spans
    raw_spans: List[Tuple[int, int]] = []
    start: Optional[int] = None
    for i, pres in enumerate(filled_present):
        if bool(pres) and start is None:
            start = i
        elif not bool(pres) and start is not None:
            if i - start >= min_frames:
                raw_spans.append((start, i))
            start = None
    if start is not None and n_frames - start >= min_frames:
        raw_spans.append((start, n_frames))

    windows: List[SegmentedWindow] = []
    win_id = 0
    for s_idx, e_idx in raw_spans:
        sub_spans = _find_valley_split_points(
            energy=energy,
            timestamps_sec=ts,
            span_start=s_idx,
            span_end=e_idx,
            min_seg_sec=min_seg_sec,
            max_seg_sec=max_seg_sec,
        )
        for ws, we in sub_spans:
            if we - ws < max(4, min_frames // 2):
                continue
            seg_obs = arr[ws:we]
            cov = float(np.mean(hand_present[ws:we]) * 100.0)
            if cov < 25.0:
                continue
            mean_en = float(np.mean(energy[ws:we]))
            is_static = bool(mean_en < motion_threshold)
            seq_35 = resample_sequence(seg_obs, target_len=target_steps).astype(np.float32)
            seq_35 = np.nan_to_num(seq_35, nan=0.0, posinf=0.0, neginf=0.0)
            windows.append(
                SegmentedWindow(
                    window_id=win_id,
                    start_frame=int(ws),
                    end_frame=int(we),
                    start_sec=round(float(ts[ws]), 4),
                    end_sec=round(float(ts[we - 1]), 4),
                    hand_coverage_pct=round(cov, 2),
                    mean_motion_energy=round(mean_en, 5),
                    is_static_hold=is_static,
                    sequence_35x162=seq_35,
                )
            )
            win_id += 1

    return windows


def _geometry_signature(seqs: np.ndarray, target_steps: int = 12) -> np.ndarray:
    """
    Fast invariant geometry embedding for open-vocab prototype matching:
    concatenates active-frame static geometry mean + subsampled dynamic trajectory, L2-normalized.
    """
    g = extract_geometry_features_np(np.asarray(seqs, dtype=np.float32), canonicalize_single_left=True)
    stat = g["static_feats"]  # (N, T, 157)
    dyn = g["dynamic_feats"]  # (N, T, 216)
    mask = g["active_mask"]   # (N, T, 1)

    denom = np.maximum(np.sum(mask, axis=1), 1.0)
    stat_mean = np.sum(stat * mask, axis=1) / denom  # (N, 157)

    t_len = dyn.shape[1]
    idx = np.linspace(0, t_len - 1, min(target_steps, t_len)).round().astype(np.int64)
    dyn_sub = dyn[:, idx, :].reshape(len(seqs), -1)  # (N, target_steps * 216)

    # Balance static pose invariance (weight 1.2) and temporal trajectory (weight 1.0)
    s_norm = stat_mean / (np.linalg.norm(stat_mean, axis=-1, keepdims=True) + 1e-6)
    d_norm = dyn_sub / (np.linalg.norm(dyn_sub, axis=-1, keepdims=True) + 1e-6)
    emb = np.concatenate([1.2 * s_norm, d_norm], axis=-1).astype(np.float32)
    emb /= np.linalg.norm(emb, axis=-1, keepdims=True) + 1e-6
    return emb


class PrototypeBankMatcher:
    """
    Open-vocab geometry prototype retriever supporting both `open_vocab_prototypes.npz`
    and `public/models/vsl_clean_templates.json`. Zero subtitle/ground-truth access.
    """

    def __init__(self) -> None:
        self.proto_embs: Optional[np.ndarray] = None
        self.proto_slugs: List[str] = []
        self.labels_vi: Dict[str, str] = {}
        self.unique_slugs: List[str] = []

    @classmethod
    def from_npz(cls, npz_path: Path, metadata_json: Optional[Path] = None) -> "PrototypeBankMatcher":
        bank = cls()
        p = Path(npz_path)
        if not p.exists():
            return bank
        with np.load(p, allow_pickle=False) as data:
            keys = set(data.files)
            seq_keys = [
                k for k in ("observer_prototypes", "pov45_prototypes", "sequences", "observer_162", "prototypes_seq")
                if k in keys
            ]
            emb_key = next((k for k in ("embeddings", "prototype_embeddings", "prototypes") if k in keys), None)

            # Extract class slugs
            slugs: List[str] = []
            if "label_names" in keys:
                slugs = [str(x).strip() for x in data["label_names"].reshape(-1)]
            elif "class_names" in keys:
                slugs = [str(x).strip() for x in data["class_names"].reshape(-1)]
            elif "labels" in keys:
                lbl_arr = data["labels"].reshape(-1)
                if lbl_arr.dtype.kind in ("U", "S", "O"):
                    slugs = [str(y).strip() for y in lbl_arr]
                elif metadata_json is not None and Path(metadata_json).exists():
                    meta = json.loads(Path(metadata_json).read_text(encoding="utf-8"))
                    id_to_slug, id_to_vi = _parse_label_maps(meta)
                    bank.labels_vi.update(id_to_vi)
                    slugs = [id_to_slug.get(int(y), f"class_{int(y)}") for y in lbl_arr]
                else:
                    slugs = [f"class_{int(y)}" for y in lbl_arr]

            if "labels_vi" in keys:
                vis = [str(x).strip() for x in data["labels_vi"].reshape(-1)]
                for s, vi in zip(slugs, vis):
                    if s and vi:
                        bank.labels_vi[s] = vi

            if metadata_json is not None and Path(metadata_json).exists():
                meta = json.loads(Path(metadata_json).read_text(encoding="utf-8"))
                _, slug_to_vi = _parse_label_maps(meta)
                bank.labels_vi.update(slug_to_vi)

            if seq_keys:
                all_seqs: List[np.ndarray] = []
                all_slugs: List[str] = []
                # Prefer pairing observer_prototypes + pov45_prototypes when available
                selected_seq_keys = (
                    [k for k in ("observer_prototypes", "pov45_prototypes") if k in seq_keys]
                    if ("observer_prototypes" in seq_keys or "pov45_prototypes" in seq_keys)
                    else [seq_keys[0]]
                )
                for sk in selected_seq_keys:
                    seqs = np.asarray(data[sk], dtype=np.float32)
                    if seqs.ndim == 3 and seqs.shape[2] == OBSERVER_DIM and len(seqs) == len(slugs):
                        all_seqs.append(seqs)
                        all_slugs.extend(slugs)
                if all_seqs:
                    bank.proto_embs = _geometry_signature(np.concatenate(all_seqs, axis=0))
                    bank.proto_slugs = all_slugs
            elif emb_key is not None:
                embs = np.asarray(data[emb_key], dtype=np.float32)
                if embs.ndim == 2 and len(embs) == len(slugs):
                    embs = embs / (np.linalg.norm(embs, axis=-1, keepdims=True) + 1e-6)
                    bank.proto_embs = embs
                    bank.proto_slugs = slugs

        bank.unique_slugs = sorted(set(bank.proto_slugs))
        for s in bank.unique_slugs:
            bank.labels_vi.setdefault(s, s.replace("_", " "))
        return bank

    @classmethod
    def from_templates_json(cls, templates_json: Path) -> "PrototypeBankMatcher":
        bank = cls()
        p = Path(templates_json)
        if not p.exists():
            return bank
        raw = json.loads(p.read_text(encoding="utf-8"))
        seqs: List[np.ndarray] = []
        slugs: List[str] = []
        for view_key in ("observer", "pov"):
            entries = raw.get(view_key, [])
            if not isinstance(entries, list):
                continue
            for item in entries:
                seq = item.get("sequence")
                slug = str(item.get("label") or item.get("name") or "").strip()
                vi = str(item.get("label_vi") or slug.replace("_", " ")).strip()
                if not slug or not isinstance(seq, list):
                    continue
                arr = np.asarray(seq, dtype=np.float32)
                if arr.ndim == 2 and arr.shape[1] == OBSERVER_DIM and np.isfinite(arr).all():
                    if arr.shape[0] != TIME_STEPS:
                        arr = resample_sequence(arr, TIME_STEPS)
                    seqs.append(arr)
                    slugs.append(slug)
                    bank.labels_vi[slug] = vi

        if seqs:
            bank.proto_embs = _geometry_signature(np.stack(seqs, axis=0))
            bank.proto_slugs = slugs
            bank.unique_slugs = sorted(set(slugs))
        return bank

    @property
    def is_ready(self) -> bool:
        return self.proto_embs is not None and len(self.proto_slugs) > 0

    def score_batch(
        self,
        windows_35x162: np.ndarray,
        model_embeddings: Optional[np.ndarray] = None,
    ) -> Tuple[List[str], np.ndarray]:
        """
        Return `(ordered_slugs, similarity_scores (N, C))` in [-1, 1] using max-prototype cosine.
        Automatically aligns against neural `model_embeddings` when dimensions match, else
        uses invariant geometry signatures.
        """
        if not self.is_ready or self.proto_embs is None:
            return [], np.zeros((len(windows_35x162), 0), dtype=np.float32)

        q_emb: Optional[np.ndarray] = None
        if model_embeddings is not None:
            m_arr = np.asarray(model_embeddings, dtype=np.float32)
            if m_arr.ndim == 2 and len(m_arr) == len(windows_35x162) and m_arr.shape[1] == self.proto_embs.shape[1]:
                q_emb = m_arr / (np.linalg.norm(m_arr, axis=-1, keepdims=True) + 1e-6)
        if q_emb is None:
            g_emb = _geometry_signature(windows_35x162)
            if g_emb.shape[1] == self.proto_embs.shape[1]:
                q_emb = g_emb
        if q_emb is None:
            return [], np.zeros((len(windows_35x162), 0), dtype=np.float32)

        sim = np.clip(q_emb @ self.proto_embs.T, -1.0, 1.0)  # (N, M)
        slug_to_idx = {s: i for i, s in enumerate(self.unique_slugs)}
        out = np.full((len(windows_35x162), len(self.unique_slugs)), -1.0, dtype=np.float32)
        for j, slug in enumerate(self.proto_slugs):
            c = slug_to_idx[slug]
            out[:, c] = np.maximum(out[:, c], sim[:, j])
        return self.unique_slugs, out

    @classmethod
    def from_manifest_prototypes(cls, manifest: Dict[str, Any]) -> "PrototypeBankMatcher":
        """Load optional L2-normalized neural prototype vectors embedded in manifest JSON."""
        bank = cls()
        raw_protos = manifest.get("prototypes")
        if not raw_protos:
            return bank
        _, slug_to_vi = _parse_label_maps(manifest)
        bank.labels_vi.update(slug_to_vi)

        vecs: List[np.ndarray] = []
        slugs: List[str] = []
        if isinstance(raw_protos, dict):
            for slug, val in raw_protos.items():
                vec = val.get("embedding") or val.get("vector") if isinstance(val, dict) else val
                if isinstance(vec, list) and len(vec) > 0:
                    arr = np.asarray(vec, dtype=np.float32).reshape(-1)
                    if np.isfinite(arr).all():
                        vecs.append(arr)
                        slugs.append(str(slug).strip())
                        if isinstance(val, dict) and (val.get("labelVi") or val.get("label_vi")):
                            bank.labels_vi[str(slug).strip()] = str(val.get("labelVi") or val.get("label_vi")).strip()
        elif isinstance(raw_protos, list):
            for item in raw_protos:
                if not isinstance(item, dict):
                    continue
                slug = str(item.get("slug") or item.get("label") or item.get("name") or "").strip()
                vec = item.get("embedding") or item.get("vector")
                if slug and isinstance(vec, list) and len(vec) > 0:
                    arr = np.asarray(vec, dtype=np.float32).reshape(-1)
                    if np.isfinite(arr).all():
                        vecs.append(arr)
                        slugs.append(slug)
                        if item.get("labelVi") or item.get("label_vi"):
                            bank.labels_vi[slug] = str(item.get("labelVi") or item.get("label_vi")).strip()

        if vecs and len({len(v) for v in vecs}) == 1:
            mat = np.stack(vecs, axis=0)
            mat /= np.linalg.norm(mat, axis=-1, keepdims=True) + 1e-6
            bank.proto_embs = mat.astype(np.float32)
            bank.proto_slugs = slugs
            bank.unique_slugs = sorted(set(slugs))
            for s in bank.unique_slugs:
                bank.labels_vi.setdefault(s, s.replace("_", " "))
        return bank


def _parse_label_maps(meta: Dict[str, Any]) -> Tuple[Dict[int, str], Dict[str, str]]:
    """Extract `{class_id: slug}` and `{slug: label_vi}` from manifest or metadata JSON."""
    id_to_slug: Dict[int, str] = {}
    slug_to_vi: Dict[str, str] = {}

    if isinstance(meta.get("labels"), list):
        for idx, slug in enumerate(meta["labels"]):
            s = str(slug).strip()
            id_to_slug[idx] = s
            slug_to_vi.setdefault(s, s.replace("_", " "))
    if isinstance(meta.get("labelsVi"), dict):
        for s, vi in meta["labelsVi"].items():
            slug_to_vi[str(s).strip()] = str(vi).strip()
    if isinstance(meta.get("classes"), list):
        for item in meta["classes"]:
            if isinstance(item, dict) and "name" in item:
                s = str(item["name"]).strip()
                if "class_index" in item:
                    id_to_slug[int(item["class_index"])] = s
                slug_to_vi[s] = str(item.get("label_vi") or s.replace("_", " ")).strip()
    elif isinstance(meta.get("classes"), dict):
        for k, item in meta["classes"].items():
            if isinstance(item, dict) and "name" in item:
                s = str(item["name"]).strip()
                if str(k).isdigit():
                    id_to_slug[int(k)] = s
                elif "class_index" in item:
                    id_to_slug[int(item["class_index"])] = s
                slug_to_vi[s] = str(item.get("label_vi") or s.replace("_", " ")).strip()
    # Metadata format `{"0": {"name": "...", "label_vi": "..."}, ...}`
    for k, v in meta.items():
        if str(k).isdigit() and isinstance(v, dict) and "name" in v:
            s = str(v["name"]).strip()
            id_to_slug[int(k)] = s
            slug_to_vi[s] = str(v.get("label_vi") or s.replace("_", " ")).strip()

    return id_to_slug, slug_to_vi


class OpenVocabBlindClassifier:
    """
    Hybrid ONNX + Open-Vocab Geometry Prototype Classifier.
    Supports:
    - Closed/Open-Vocab ONNX model (`signnet_vsl_int8.onnx` or `signnet_open_vocab_int8.onnx`)
    - Prototype bank retrieval (`open_vocab_prototypes.npz` or `vsl_clean_templates.json`)
    - Custom callable backend (`score_fn(windows) -> (slugs, probs, labels_vi)`) for unit tests
    """

    def __init__(
        self,
        onnx_path: Optional[Path] = None,
        manifest_path: Optional[Path] = None,
        prototypes_npz: Optional[Path] = None,
        templates_json: Optional[Path] = None,
        metadata_json: Optional[Path] = None,
        onnx_weight: float = 0.72,
        proto_temperature: float = 0.14,
        custom_scorer: Optional[Callable[[np.ndarray], Tuple[List[str], np.ndarray, Dict[str, str]]]] = None,
    ) -> None:
        self.onnx_weight = float(np.clip(onnx_weight, 0.0, 1.0))
        self.proto_temperature = max(0.02, float(proto_temperature))
        self._custom_scorer = custom_scorer

        self._session: Optional[ort.InferenceSession] = None
        self._input_name: str = "landmarks"
        self._logits_output_idx: int = 0
        self._embedding_output_idx: Optional[int] = None
        self._calibration_temp: float = 1.0
        self._onnx_slugs: List[str] = []
        self._labels_vi: Dict[str, str] = {}
        self._proto_bank: Optional[PrototypeBankMatcher] = None
        self.backend_summary: str = "uninitialized"

        if custom_scorer is not None:
            self.backend_summary = "custom_callable"
            return

        parts: List[str] = []
        if onnx_path is not None and Path(onnx_path).exists():
            self._session = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
            self._input_name = self._session.get_inputs()[0].name
            out_names = [o.name for o in self._session.get_outputs()]
            for oi, oname in enumerate(out_names):
                low = oname.lower()
                if "logit" in low:
                    self._logits_output_idx = oi
                elif "embed" in low or "proto" in low:
                    self._embedding_output_idx = oi
            parts.append(f"onnx:{Path(onnx_path).name}")

        manifest_data: Optional[Dict[str, Any]] = None
        if manifest_path is not None and Path(manifest_path).exists():
            manifest_data = json.loads(Path(manifest_path).read_text(encoding="utf-8"))
            id_to_slug, slug_to_vi = _parse_label_maps(manifest_data)
            self._labels_vi.update(slug_to_vi)
            self._onnx_slugs = [id_to_slug[i] for i in sorted(id_to_slug.keys())]
            cal_t = manifest_data.get("calibrationTemperature")
            if cal_t is not None and float(cal_t) > 0.05:
                self._calibration_temp = float(cal_t)

        if prototypes_npz is not None and Path(prototypes_npz).exists():
            bank = PrototypeBankMatcher.from_npz(Path(prototypes_npz), metadata_json=metadata_json)
            if bank.is_ready:
                self._proto_bank = bank
                self._labels_vi.update(bank.labels_vi)
                parts.append(f"prototypes_npz:{len(bank.unique_slugs)}cls")
        if self._proto_bank is None and manifest_data is not None and manifest_data.get("prototypes"):
            bank = PrototypeBankMatcher.from_manifest_prototypes(manifest_data)
            if bank.is_ready:
                self._proto_bank = bank
                self._labels_vi.update(bank.labels_vi)
                parts.append(f"manifest_protos:{len(bank.unique_slugs)}cls")
        if self._proto_bank is None and templates_json is not None and Path(templates_json).exists():
            bank = PrototypeBankMatcher.from_templates_json(Path(templates_json))
            if bank.is_ready:
                self._proto_bank = bank
                self._labels_vi.update(bank.labels_vi)
                parts.append(f"templates_json:{len(bank.unique_slugs)}cls")

        self.backend_summary = "+".join(parts) if parts else "none"

    def get_vocabulary(self) -> Tuple[List[str], Dict[str, str]]:
        if self._custom_scorer is not None:
            dummy = np.zeros((1, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
            slugs, _, vi_map = self._custom_scorer(dummy)
            return list(slugs), dict(vi_map)
        all_slugs: List[str] = list(self._onnx_slugs)
        seen = set(all_slugs)
        if self._proto_bank is not None:
            for s in self._proto_bank.unique_slugs:
                if s not in seen:
                    all_slugs.append(s)
                    seen.add(s)
        vi_map = {s: self._labels_vi.get(s, s.replace("_", " ")) for s in all_slugs}
        return all_slugs, vi_map

    def predict_batch(self, windows_35x162: np.ndarray) -> Tuple[List[str], np.ndarray, Dict[str, str], str]:
        """Return `(slugs, probabilities (N, V), labels_vi, source_backend)`."""
        arr = np.asarray(windows_35x162, dtype=np.float32)
        if len(arr) == 0:
            slugs, vi_map = self.get_vocabulary()
            return slugs, np.zeros((0, len(slugs)), dtype=np.float32), vi_map, self.backend_summary

        if self._custom_scorer is not None:
            slugs, probs, vi_map = self._custom_scorer(arr)
            return list(slugs), np.asarray(probs, dtype=np.float32), dict(vi_map), "custom"

        onnx_probs: Optional[np.ndarray] = None
        onnx_embeddings: Optional[np.ndarray] = None
        if self._session is not None:
            raw_outs = self._session.run(None, {self._input_name: arr})
            logits = np.asarray(raw_outs[self._logits_output_idx], dtype=np.float32)
            if self._embedding_output_idx is not None and self._embedding_output_idx < len(raw_outs):
                onnx_embeddings = np.asarray(raw_outs[self._embedding_output_idx], dtype=np.float32)
            if not self._onnx_slugs:
                self._onnx_slugs = [f"class_{i}" for i in range(logits.shape[1])]
            onnx_probs = softmax_np(logits, temperature=self._calibration_temp).astype(np.float32)

        proto_slugs: List[str] = []
        proto_probs: Optional[np.ndarray] = None
        if self._proto_bank is not None and self._proto_bank.is_ready:
            proto_slugs, sims = self._proto_bank.score_batch(arr, model_embeddings=onnx_embeddings)
            if sims.shape[1] > 0:
                proto_probs = softmax_np(sims, temperature=self.proto_temperature).astype(np.float32)

        if onnx_probs is not None and proto_probs is None:
            vi_map = {s: self._labels_vi.get(s, s.replace("_", " ")) for s in self._onnx_slugs}
            return list(self._onnx_slugs), onnx_probs, vi_map, "onnx"

        if proto_probs is not None and onnx_probs is None:
            vi_map = {s: self._labels_vi.get(s, s.replace("_", " ")) for s in proto_slugs}
            return list(proto_slugs), proto_probs, vi_map, "prototype"

        if onnx_probs is not None and proto_probs is not None:
            # Union vocabulary across ONNX head + open-vocab prototype bank
            union_slugs = list(self._onnx_slugs)
            slug_to_idx = {s: i for i, s in enumerate(union_slugs)}
            for s in proto_slugs:
                if s not in slug_to_idx:
                    slug_to_idx[s] = len(union_slugs)
                    union_slugs.append(s)

            n = len(arr)
            v = len(union_slugs)
            p_onnx_u = np.zeros((n, v), dtype=np.float32)
            p_proto_u = np.zeros((n, v), dtype=np.float32)
            for j, s in enumerate(self._onnx_slugs):
                p_onnx_u[:, slug_to_idx[s]] = onnx_probs[:, j]
            for j, s in enumerate(proto_slugs):
                p_proto_u[:, slug_to_idx[s]] = proto_probs[:, j]

            w = self.onnx_weight
            # If open-vocab prototypes cover classes outside the ONNX head, blend smoothly
            fused = w * p_onnx_u + (1.0 - w) * p_proto_u
            fused /= np.maximum(np.sum(fused, axis=1, keepdims=True), 1e-8)
            vi_map = {s: self._labels_vi.get(s, s.replace("_", " ")) for s in union_slugs}
            return union_slugs, fused.astype(np.float32), vi_map, "hybrid"

        raise RuntimeError("OpenVocabBlindClassifier has neither ONNX model nor PrototypeBank configured.")


def _decode_tokens_to_sentence(
    predictions: Sequence[DecodedWindowPrediction],
    min_confidence: float = 0.25,
    pause_punct_sec: float = 1.80,
) -> Tuple[List[Dict[str, Any]], str]:
    """
    Collapse consecutive duplicate glosses, filter low-confidence transitions, and compose
    a clean continuous Vietnamese sentence with pause-based clause boundaries.
    """
    decoded_tokens: List[Dict[str, Any]] = []
    sentence_parts: List[str] = []
    prev_slug: Optional[str] = None
    prev_end_sec: Optional[float] = None

    for pred in predictions:
        if not pred.is_accepted or pred.top1_confidence < min_confidence:
            continue
        # Collapse immediate repeated glosses from overlapping sliding windows
        if prev_slug == pred.top1_slug and prev_end_sec is not None and (pred.start_sec - prev_end_sec) < 0.75:
            if decoded_tokens and pred.top1_confidence > decoded_tokens[-1]["confidence"]:
                decoded_tokens[-1]["confidence"] = pred.top1_confidence
                decoded_tokens[-1]["end_sec"] = pred.end_sec
            prev_end_sec = max(prev_end_sec, pred.end_sec)
            continue

        if prev_end_sec is not None and (pred.start_sec - prev_end_sec) >= pause_punct_sec and sentence_parts:
            sentence_parts[-1] = sentence_parts[-1].rstrip(".,?!") + ","

        decoded_tokens.append(
            {
                "window_id": pred.window_id,
                "start_sec": pred.start_sec,
                "end_sec": pred.end_sec,
                "slug": pred.top1_slug,
                "text_vi": pred.top1_vi,
                "confidence": pred.top1_confidence,
            }
        )
        sentence_parts.append(pred.top1_vi.strip())
        prev_slug = pred.top1_slug
        prev_end_sec = pred.end_sec

    sentence = " ".join(p for p in sentence_parts if p).strip()
    return decoded_tokens, sentence


class BlindContinuousVSLDecoder:
    """
    End-to-end strictly blind VSL decoder:
      landmarks (T, 162) -> tracking analysis -> continuous segmentation
      -> open-vocab window classification -> continuous Vietnamese sentence decoding.
    """

    def __init__(
        self,
        classifier: OpenVocabBlindClassifier,
        min_confidence: float = 0.25,
        min_frames: int = 6,
        max_gap_frames: int = 4,
        motion_threshold: float = 0.008,
        min_seg_sec: float = 0.75,
        max_seg_sec: float = 3.20,
    ) -> None:
        self.classifier = classifier
        self.min_confidence = float(min_confidence)
        self.min_frames = int(min_frames)
        self.max_gap_frames = int(max_gap_frames)
        self.motion_threshold = float(motion_threshold)
        self.min_seg_sec = float(min_seg_sec)
        self.max_seg_sec = float(max_seg_sec)

    def decode_sequence(
        self,
        video_id: str,
        viewpoint: str,
        observer_162: np.ndarray,
        timestamps_sec: np.ndarray,
        fps: float = 10.0,
        hand_conf: Optional[np.ndarray] = None,
    ) -> BlindDecodeResult:
        """Strictly blind decode from numeric landmark arrays ONLY."""
        tracking = compute_tracking_metrics(observer_162, hand_conf=hand_conf)
        duration_sec = float(timestamps_sec[-1] - timestamps_sec[0]) if len(timestamps_sec) >= 2 else 0.0

        windows = segment_continuous_signing(
            observer_162=observer_162,
            timestamps_sec=timestamps_sec,
            fps=fps,
            min_frames=self.min_frames,
            max_gap_frames=self.max_gap_frames,
            motion_threshold=self.motion_threshold,
            min_seg_sec=self.min_seg_sec,
            max_seg_sec=self.max_seg_sec,
        )

        vocab_slugs, vocab_vi = self.classifier.get_vocabulary()
        if not windows:
            return BlindDecodeResult(
                video_id=video_id,
                viewpoint=viewpoint,
                duration_sec=duration_sec,
                tracking=tracking,
                windows_segmented=0,
                raw_window_predictions=[],
                decoded_tokens=[],
                decoded_sentence_vi="",
                inference_latency_ms_per_window=0.0,
                vocabulary_size=len(vocab_slugs),
                vocabulary_slugs=vocab_slugs,
                vocabulary_vi=vocab_vi,
                backend_summary=self.classifier.backend_summary,
            )

        batch = np.stack([w.sequence_35x162 for w in windows], axis=0)
        t0 = time.perf_counter()
        slugs, probs, labels_vi, backend = self.classifier.predict_batch(batch)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        ms_per_win = elapsed_ms / max(1, len(windows))

        raw_preds: List[DecodedWindowPrediction] = []
        k_top = min(5, len(slugs))
        # Scale acceptance floor cleanly for open-vocab heads (e.g., 350 classes has uniform prob 0.0028)
        eff_min_conf = (
            min(self.min_confidence, max(0.06, 8.0 / max(1, len(slugs))))
            if len(slugs) > 40
            else self.min_confidence
        )
        for idx, win in enumerate(windows):
            row = probs[idx]
            top_indices = np.argsort(row)[::-1][:k_top]
            top5 = [
                {
                    "slug": slugs[int(ci)],
                    "label_vi": labels_vi.get(slugs[int(ci)], slugs[int(ci)].replace("_", " ")),
                    "confidence": round(float(row[int(ci)]), 4),
                }
                for ci in top_indices
            ]
            best = top5[0] if top5 else {"slug": "", "label_vi": "", "confidence": 0.0}
            is_acc = bool(best["confidence"] >= eff_min_conf and bool(best["slug"]))
            raw_preds.append(
                DecodedWindowPrediction(
                    window_id=win.window_id,
                    start_sec=win.start_sec,
                    end_sec=win.end_sec,
                    top1_slug=str(best["slug"]),
                    top1_vi=str(best["label_vi"]),
                    top1_confidence=float(best["confidence"]),
                    top5_candidates=top5,
                    is_accepted=is_acc,
                    source_backend=backend,
                )
            )

        decoded_tokens, sentence_vi = _decode_tokens_to_sentence(
            raw_preds,
            min_confidence=eff_min_conf,
        )

        return BlindDecodeResult(
            video_id=video_id,
            viewpoint=viewpoint,
            duration_sec=duration_sec,
            tracking=tracking,
            windows_segmented=len(windows),
            raw_window_predictions=raw_preds,
            decoded_tokens=decoded_tokens,
            decoded_sentence_vi=sentence_vi,
            inference_latency_ms_per_window=round(ms_per_win, 3),
            vocabulary_size=len(slugs),
            vocabulary_slugs=list(slugs),
            vocabulary_vi=dict(labels_vi),
            backend_summary=self.classifier.backend_summary,
        )
