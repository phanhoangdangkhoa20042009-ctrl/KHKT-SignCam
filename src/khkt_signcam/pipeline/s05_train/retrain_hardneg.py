"""
Tier-3 Iterative Re-Learning & Hard-Negative Mining Pipeline (`retrain_hardneg.py`).

Implements a strict zero-leakage, 3-round Iterative Learn -> Query Error Slices -> Re-Learn
workflow on the expanded verified VSL dataset (`data/pipeline/verified/`):

- Round A: Baseline geometry-aware `SignNetGeo` on the expanded verified `train` split,
  followed by strict `val`-only + `train`-prototype Error-Slice & Q3 Confusable-Pair Query.
- Round B: Targeted Hard-Negative Re-Learning using:
  * Mined confusable-pair logit margin + focal cross-entropy + cosine embedding separation loss
  * Error-weighted class-balanced sampling (prevents high-count shard classes from drowning rare ones)
  * Targeted geometric augmentation (elevated static-pose holds on static-error classes,
    left-hand mirroring, 0.5x-2.0x scale, POV 35-55 deg, +-1.5-8.5% noise, FPS drop)
  * Cross-view + mirror/static consistency alignment
  * Strict `val`-only Geometry-DTW + ONNX fusion weight search
- Round C: Multi-seed ensemble construction + knowledge distillation into a single lightweight
  ONNX-compatible `SignNetGeo` (`<= 3.0 MB INT8`, `< 14.5 ms CPU`, `FP32<->INT8 cos >= 0.999`),
  selected STRICTLY by frozen `val` score (NEVER tunes or selects on `test`).

Produces reproducible configs, best checkpoint + ONNX bundle, confusion matrix deltas,
and per-class `<90%` root-cause analysis (`BLOCKED_BY_DATA` vs `CONFUSABLE_GEOMETRY` vs
`ARCHITECTURE_OR_INVARIANCE`) under `data/pipeline/experiments/retrain_168/`.

NEVER modifies `public/models/` or `models/model_registry.json` directly — hands off to `@trainer`
for the official Q5 Promotion Gate.
"""

from __future__ import annotations

import argparse
import copy
import gc
import hashlib
import json
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset

from src.khkt_signcam.data.pov_projection import (
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    convert_observer_seq_to_pov,
    simulate_fps_drop_and_repeat,
)
from src.khkt_signcam.ml.finetune_online_vsl import (
    _assert_zero_leakage,
    _compute_metrics_from_logits,
    _compute_nn_leakage_audit,
)
from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.models.vsl_onnx_exporter import export_signnet_bundle
from src.khkt_signcam.pipeline.s05_train.dataset import (
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import (
    FusionParams,
    GeometryDtwMatcher,
    TemperatureScaler,
    WeightedDtwOnnxFusion,
    compute_ece,
)
from src.khkt_signcam.pipeline.s05_train.geometry_features import extract_geometry_features_np
from src.khkt_signcam.pipeline.s05_train.signnet_geo import SignNetGeo, SignNetGeoEnsemble
from src.khkt_signcam.pipeline.s05_train.trainer import load_verified_splits
from src.khkt_signcam.pipeline.s06_eval_gates.invariance import build_q5_perturbation_suite
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    benchmark_onnx_parity_and_latency,
    compute_confusion_matrix_report,
    compute_prediction_agreement,
    enrich_metrics_with_ece,
    identify_blocked_by_data_classes,
    predict_onnx_logits,
)


@dataclass(frozen=True)
class RetrainHardNegConfig:
    """Immutable, JSON-serializable config for the 3-round iterative re-learning pipeline."""

    experiment_name: str = "retrain_168"
    train_npz: str = "data/pipeline/verified/verified_train.npz"
    val_npz: str = "data/pipeline/verified/verified_val.npz"
    test_npz: str = "data/pipeline/verified/verified_test.npz"
    metadata_json: str = "data/pipeline/verified/verified_metadata.json"
    extra_train_npz: Optional[str] = None
    audit_report_json: Optional[str] = "data/pipeline/reports/query_audit_168_q1_q4.json"
    fallback_audit_report_json: Optional[str] = "data/pipeline/reports/query_audit_q1_q4.json"
    baseline_fp32_onnx: str = "public/models/signnet_vsl_fp32.onnx"
    baseline_int8_onnx: str = "public/models/signnet_vsl_int8.onnx"
    output_dir: str = "data/pipeline/experiments/retrain_168"

    # Architecture
    input_dim: int = 162
    seq_len: int = 35
    hidden_dim: int = 96
    dropout: float = 0.28
    cosine_scale_init: float = 12.0
    canonicalize_single_left: bool = True

    # Round A (Baseline on expanded train)
    round_a_architecture: str = "signnet_geo_tcn"
    round_a_epochs: int = 80
    round_a_lr: float = 1.5e-3
    round_a_weight_decay: float = 2.5e-2
    round_a_label_smoothing: float = 0.10
    round_a_seed: int = 42

    # Round B (Hard-Negative Mining & Targeted Re-Learning)
    round_b_epochs: int = 95
    round_b_lr: float = 1.35e-3
    round_b_weight_decay: float = 3.0e-2
    round_b_label_smoothing: float = 0.10
    round_b_seeds: Tuple[int, ...] = (42, 101, 202)
    round_b_architectures: Tuple[str, ...] = (
        "signnet_geo_tcn",
        "signnet_geo_tcn",
        "signnet_geo_bigru",
    )
    hard_negative_gamma: float = 1.6
    margin_loss_weight: float = 0.35
    confusable_margin: float = 1.4
    hardest_neg_margin: float = 0.9
    embedding_sep_weight: float = 0.15
    confusable_cos_threshold: float = 0.85
    max_class_sample_boost: float = 1.75
    max_class_loss_weight: float = 1.65

    # Multi-task loss & targeted invariance augmentation
    lambda_dynamic: float = 0.35
    lambda_static: float = 0.45
    lambda_view_consistency: float = 0.30
    pov_prob: float = 0.50
    static_hold_base_prob: float = 0.22
    static_hold_error_boost_prob: float = 0.42
    left_mirror_prob: float = 0.45
    scale_aug_range: Tuple[float, float] = (0.50, 2.00)
    noise_std_range: Tuple[float, float] = (0.015, 0.085)
    fps_drop_prob: float = 0.45
    pitch_range: Tuple[float, float] = (35.0, 55.0)
    pov_pool_per_sample: int = 12

    # Round C (Multi-Seed Ensemble + Knowledge Distillation into single lightweight SignNetGeo)
    distill_epochs: int = 95
    distill_lr: float = 1.3e-3
    distill_weight_decay: float = 2.8e-2
    distill_temperature: float = 2.5
    distill_alpha: float = 0.55
    distill_architecture: str = "signnet_geo_tcn"
    distill_seed: int = 303

    # Shared training / hardware settings
    batch_size: int = 32
    repeats_per_epoch: int = 10
    cpu_threads: int = 14
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    tags: Tuple[str, ...] = field(default_factory=lambda: ("round2", "168_lectures", "hardneg"))

    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        for k in (
            "round_b_seeds",
            "round_b_architectures",
            "scale_aug_range",
            "noise_std_range",
            "pitch_range",
            "tags",
        ):
            data[k] = list(data[k])
        return data

    def config_hash(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:12]

    def save_json(self, path: Path) -> Path:
        out = Path(path)
        out.parent.mkdir(parents=True, exist_ok=True)
        payload = self.to_dict()
        payload["config_hash"] = self.config_hash()
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return out

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "RetrainHardNegConfig":
        cleaned = dict(raw)
        cleaned.pop("config_hash", None)
        for pair_key in ("scale_aug_range", "noise_std_range", "pitch_range"):
            if pair_key in cleaned and isinstance(cleaned[pair_key], list):
                cleaned[pair_key] = (float(cleaned[pair_key][0]), float(cleaned[pair_key][1]))
        if "round_b_seeds" in cleaned and isinstance(cleaned["round_b_seeds"], list):
            cleaned["round_b_seeds"] = tuple(int(s) for s in cleaned["round_b_seeds"])
        for str_tuple_key in ("round_b_architectures", "tags"):
            if str_tuple_key in cleaned and isinstance(cleaned[str_tuple_key], list):
                cleaned[str_tuple_key] = tuple(str(v) for v in cleaned[str_tuple_key])
        valid = {f.name for f in cls.__dataclass_fields__.values()}
        return cls(**{k: v for k, v in cleaned.items() if k in valid})

    @classmethod
    def load_json(cls, path: Path) -> "RetrainHardNegConfig":
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


@dataclass
class HardNegativeMiningProfile:
    """Error-slice & confusable-pair profile mined strictly from `train` prototypes + `val` errors + Q3 audit."""

    num_classes: int
    confusable_pairs: List[Dict[str, Any]]
    confusable_matrix: np.ndarray  # (C, C) float32 symmetric/directed rival weights in [0, 1]
    class_sampling_weights: np.ndarray  # (C,) float32 multipliers >= 1.0
    class_loss_weights: np.ndarray  # (C,) float32 multipliers >= 1.0
    static_error_classes: List[int]
    val_error_slices: Dict[str, Any]
    train_prototype_max_neighbor_cos: Dict[str, Dict[str, Any]]

    def to_json_dict(self, label_names: Sequence[str]) -> Dict[str, Any]:
        return {
            "num_classes": self.num_classes,
            "confusable_pairs_count": len(self.confusable_pairs),
            "confusable_pairs": self.confusable_pairs,
            "static_error_classes": [
                {"class_idx": idx, "name": label_names[idx] if idx < len(label_names) else f"class_{idx}"}
                for idx in self.static_error_classes
            ],
            "class_sampling_weights": {
                (label_names[i] if i < len(label_names) else f"class_{i}"): round(float(self.class_sampling_weights[i]), 4)
                for i in range(self.num_classes)
            },
            "class_loss_weights": {
                (label_names[i] if i < len(label_names) else f"class_{i}"): round(float(self.class_loss_weights[i]), 4)
                for i in range(self.num_classes)
            },
            "val_error_slices": self.val_error_slices,
            "train_prototype_max_neighbor_cos": self.train_prototype_max_neighbor_cos,
        }


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def verify_frozen_splits_integrity(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
) -> Dict[str, Any]:
    """
    Fail-closed verification of strict signer & video disjointness + nearest-neighbor audit
    + SHA-256 fingerprints for frozen `val` and `test` splits.
    """
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)
    nn_audit = _compute_nn_leakage_audit(str(train_npz), str(val_npz), str(test_npz))
    near_dups = {
        split_name: int(info.get("near_duplicate_count", 0))
        for split_name, info in nn_audit.get("splits", {}).items()
    }
    if any(v > 0 for v in near_dups.values()):
        raise RuntimeError(f"Near-duplicate leakage detected between train and holdout: {near_dups}")

    return {
        "zero_leakage_verified": True,
        "nn_leakage_audit": nn_audit,
        "train_sha256": _sha256_file(train_npz),
        "val_sha256": _sha256_file(val_npz),
        "test_sha256": _sha256_file(test_npz),
    }


def precompute_pov_pool(
    sequences: np.ndarray,
    pitch_range: Tuple[float, float] = (35.0, 55.0),
    pov_pool_per_sample: int = 12,
    seed: int = 42,
) -> np.ndarray:
    """
    Pre-generate an OV5647 POV35-55 (configurable pitch range) projection pool once on `train`
    so multiple training seeds/rounds share memory cleanly without exceeding 7.8 GB RAM.
    """
    rng = np.random.default_rng(seed)
    n, t_len, feat_dim = sequences.shape
    pool_k = max(2, int(pov_pool_per_sample))
    lo, hi = float(pitch_range[0]), float(pitch_range[1])
    # Concentrate 75% of pitches in [lo, hi] (POV35-55) and 25% in slight wide tail [lo-5, hi+10]
    core_k = max(1, int(round(pool_k * 0.75)))
    tail_k = pool_k - core_k
    pitches_core = np.linspace(lo, hi, core_k)
    pitches_tail = np.linspace(max(25.0, lo - 5.0), min(68.0, hi + 10.0), max(1, tail_k))
    pitches = np.concatenate([pitches_core, pitches_tail[:tail_k]], axis=0)

    pool = np.empty((n, pool_k, t_len, feat_dim), dtype=np.float32)
    for i in range(n):
        for k in range(pool_k):
            pitch = float(np.clip(pitches[k] + rng.uniform(-2.0, 2.0), 25.0, 68.0))
            yaw = float(rng.uniform(-11.0, 11.0))
            roll = float(rng.uniform(-7.0, 7.0))
            cam = (
                float(rng.uniform(0.45, 0.55)),
                float(rng.uniform(0.14, 0.22)),
                float(rng.uniform(-0.16, -0.08)),
            )
            focal = float(rng.uniform(1.04, 1.26))
            palm_scale = float(rng.uniform(0.075, 0.108))
            pool[i, k] = convert_observer_seq_to_pov(
                sequences[i],
                pitch_deg=pitch,
                yaw_deg=yaw,
                roll_deg=roll,
                cam=cam,
                focal=focal,
                palm_scale=palm_scale,
                ego_mirror=True,
                auto_mirror_single_left=True,
            )
    return pool


def compute_train_prototype_confusable_pairs(
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    label_names: Sequence[str],
    cos_threshold: float = 0.85,
    canonicalize_single_left: bool = True,
) -> Tuple[List[Dict[str, Any]], Dict[str, Dict[str, Any]]]:
    """
    Compute class-prototype geometric cosine similarities strictly from `train` sequences.
    Returns (confusable_pairs, per_class_max_neighbor_cos).
    """
    num_classes = len(label_names)
    geo = extract_geometry_features_np(x_tr, canonicalize_single_left=canonicalize_single_left)
    dyn = geo["dynamic_feats"]  # (N, T, 216)
    mask = geo["active_mask"]   # (N, T, 1)
    denom = np.maximum(np.sum(mask, axis=1), 1.0)
    seq_emb = np.sum(dyn * mask, axis=1) / denom
    seq_emb = seq_emb / (np.linalg.norm(seq_emb, axis=-1, keepdims=True) + 1e-8)

    protos = np.zeros((num_classes, seq_emb.shape[1]), dtype=np.float32)
    present = np.zeros(num_classes, dtype=bool)
    for c in range(num_classes):
        idx = np.where(y_tr == c)[0]
        if len(idx) > 0:
            p = np.mean(seq_emb[idx], axis=0)
            protos[c] = p / (np.linalg.norm(p) + 1e-8)
            present[c] = True

    sim = np.clip(protos @ protos.T, -1.0, 1.0)
    pairs: List[Dict[str, Any]] = []
    max_neighbor: Dict[str, Dict[str, Any]] = {}

    for i in range(num_classes):
        if not present[i]:
            continue
        best_j = -1
        best_cos = -1.0
        for j in range(num_classes):
            if i == j or not present[j]:
                continue
            c_val = float(sim[i, j])
            if c_val > best_cos:
                best_cos = c_val
                best_j = j
            if j > i and c_val >= cos_threshold:
                pairs.append(
                    {
                        "class_a": str(label_names[i]),
                        "class_b": str(label_names[j]),
                        "idx_a": int(i),
                        "idx_b": int(j),
                        "cosine_similarity": round(c_val, 4),
                        "source": "train_geo_prototype",
                    }
                )
        if best_j >= 0:
            max_neighbor[str(label_names[i])] = {
                "nearest_class": str(label_names[best_j]),
                "cosine_similarity": round(best_cos, 4),
                "is_confusable": bool(best_cos >= cos_threshold),
            }

    pairs.sort(key=lambda item: -item["cosine_similarity"])
    return pairs, max_neighbor


def load_q3_confusable_pairs(
    audit_report_json: Optional[Path],
    label_names: Sequence[str],
) -> List[Dict[str, Any]]:
    """Parse Q3 confusable pairs from `@auditor`'s Q1-Q4 audit JSON (class-name level)."""
    if audit_report_json is None or not Path(audit_report_json).exists():
        return []
    raw = json.loads(Path(audit_report_json).read_text(encoding="utf-8"))
    q3 = raw.get("audit", {}).get("Q3", {})
    name_to_idx = {str(n): i for i, n in enumerate(label_names)}
    out: List[Dict[str, Any]] = []
    seen: set[Tuple[int, int]] = set()

    for item in q3.get("top_10_closest_pairs", []):
        if not item.get("confusable_flag", True):
            continue
        ca, cb = str(item.get("class_a", "")), str(item.get("class_b", ""))
        if ca in name_to_idx and cb in name_to_idx and ca != cb:
            ia, ib = name_to_idx[ca], name_to_idx[cb]
            key = (min(ia, ib), max(ia, ib))
            if key not in seen:
                seen.add(key)
                out.append(
                    {
                        "class_a": ca,
                        "class_b": cb,
                        "idx_a": int(ia),
                        "idx_b": int(ib),
                        "cosine_similarity": round(float(item.get("cosine_similarity", 0.90)), 4),
                        "source": "q3_audit_top_pairs",
                    }
                )

    for item in q3.get("known_confusable_pair_checks", []):
        if not item.get("present") or not item.get("confusable_flag"):
            continue
        pair = item.get("pair", [])
        if len(pair) == 2:
            ca, cb = str(pair[0]), str(pair[1])
            if ca in name_to_idx and cb in name_to_idx and ca != cb:
                ia, ib = name_to_idx[ca], name_to_idx[cb]
                key = (min(ia, ib), max(ia, ib))
                if key not in seen:
                    seen.add(key)
                    out.append(
                        {
                            "class_a": ca,
                            "class_b": cb,
                            "idx_a": int(ia),
                            "idx_b": int(ib),
                            "cosine_similarity": round(float(item.get("cosine_similarity", 0.88)), 4),
                            "source": "q3_audit_known_pair",
                        }
                    )
    return out


def _predict_torch_logits(
    model: nn.Module,
    seqs: np.ndarray,
    device: torch.device,
    batch_size: int = 64,
) -> np.ndarray:
    model.eval()
    chunks: List[np.ndarray] = []
    with torch.no_grad():
        for i in range(0, len(seqs), batch_size):
            xb = torch.from_numpy(seqs[i : i + batch_size].astype(np.float32)).to(device)
            logits = model(xb)
            chunks.append(logits.cpu().numpy())
    return np.concatenate(chunks, axis=0).astype(np.float32)


def query_error_slices(
    model: nn.Module,
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    y_va: np.ndarray,
    label_names: Sequence[str],
    device: torch.device,
    audit_report_json: Optional[Path] = None,
    confusable_cos_threshold: float = 0.85,
    max_class_sample_boost: float = 1.75,
    max_class_loss_weight: float = 1.65,
    canonicalize_single_left: bool = True,
) -> HardNegativeMiningProfile:
    """
    Query Round A error slices strictly on `val` (NEVER `test`!) + `train` prototypes + Q3 audit:
    - Confusion matrix on `val_observer` and `val_pov45`
    - Static pose-only errors on `val_static_pose`
    - Left-hand mirror & scale 0.5x-2.0x invariance errors on `val`
    Produces a `HardNegativeMiningProfile` to drive Round B targeted re-learning.
    """
    num_classes = len(label_names)
    val_suite = build_q5_perturbation_suite(x_va, scales=(0.5, 2.0), noise_stds=(0.05, 0.08), seed=2026)

    va_obs_l = _predict_torch_logits(model, x_va, device)
    va_pov_l = _predict_torch_logits(model, x_va_pov45, device)
    va_stat_l = _predict_torch_logits(model, val_suite["static_pose_only"], device)
    va_mir_l = _predict_torch_logits(model, val_suite["left_hand_mirrored"], device)
    va_sc05_l = _predict_torch_logits(model, val_suite["scale_0.50x"], device)
    va_sc20_l = _predict_torch_logits(model, val_suite["scale_2.00x"], device)

    cm_obs = compute_confusion_matrix_report(va_obs_l, y_va, label_names)
    cm_pov = compute_confusion_matrix_report(va_pov_l, y_va, label_names)
    cm_stat = compute_confusion_matrix_report(va_stat_l, y_va, label_names)

    # 1. Merge confusable pairs from: (a) train geometric prototypes, (b) Q3 audit, (c) val confusion matrices
    train_pairs, max_neighbor = compute_train_prototype_confusable_pairs(
        x_tr, y_tr, label_names,
        cos_threshold=confusable_cos_threshold,
        canonicalize_single_left=canonicalize_single_left,
    )
    q3_pairs = load_q3_confusable_pairs(audit_report_json, label_names)

    conf_mat = np.zeros((num_classes, num_classes), dtype=np.float32)
    merged_pairs: Dict[Tuple[int, int], Dict[str, Any]] = {}

    def _register_pair(ia: int, ib: int, weight: float, source: str, extra: Optional[Dict[str, Any]] = None) -> None:
        if ia == ib or not (0 <= ia < num_classes and 0 <= ib < num_classes):
            return
        conf_mat[ia, ib] = max(conf_mat[ia, ib], float(weight))
        conf_mat[ib, ia] = max(conf_mat[ib, ia], float(weight) * 0.85)
        key = (min(ia, ib), max(ia, ib))
        if key not in merged_pairs:
            merged_pairs[key] = {
                "class_a": str(label_names[key[0]]),
                "class_b": str(label_names[key[1]]),
                "idx_a": int(key[0]),
                "idx_b": int(key[1]),
                "weight": round(float(weight), 3),
                "sources": [source],
                **(extra or {}),
            }
        else:
            merged_pairs[key]["weight"] = round(max(float(merged_pairs[key]["weight"]), float(weight)), 3)
            if source not in merged_pairs[key]["sources"]:
                merged_pairs[key]["sources"].append(source)

    for p in train_pairs:
        w = float(np.clip((p["cosine_similarity"] - 0.75) / 0.25, 0.35, 1.0))
        _register_pair(p["idx_a"], p["idx_b"], w, "train_geo_prototype", {"cosine_similarity": p["cosine_similarity"]})

    for p in q3_pairs:
        w = float(np.clip((p["cosine_similarity"] - 0.75) / 0.25, 0.45, 1.0))
        _register_pair(p["idx_a"], p["idx_b"], w, p["source"], {"q3_cosine": p["cosine_similarity"]})

    name_to_idx = {str(n): i for i, n in enumerate(label_names)}
    for src_name, cm_rep in (("val_observer_cm", cm_obs), ("val_pov45_cm", cm_pov), ("val_static_cm", cm_stat)):
        for cp in cm_rep["top_confused_pairs"]:
            t_idx = name_to_idx.get(cp["true_class"], -1)
            p_idx = name_to_idx.get(cp["pred_class"], -1)
            if t_idx >= 0 and p_idx >= 0:
                w = 1.0 if src_name != "val_static_cm" else 0.75
                _register_pair(t_idx, p_idx, w, src_name, {"val_error_count": int(cp["count"])})

    # 2. Identify static pose-only error classes & per-class difficulty weights strictly from val + confusability
    sample_weights = np.ones(num_classes, dtype=np.float32)
    loss_weights = np.ones(num_classes, dtype=np.float32)
    static_error_classes: List[int] = []

    obs_rec_by_cls = {c["class_idx"]: c for c in cm_obs["per_class"]}
    pov_rec_by_cls = {c["class_idx"]: c for c in cm_pov["per_class"]}
    stat_rec_by_cls = {c["class_idx"]: c for c in cm_stat["per_class"]}

    for c in range(num_classes):
        has_confusable = bool(np.max(conf_mat[c]) > 0.0)
        obs_entry = obs_rec_by_cls[c]
        pov_entry = pov_rec_by_cls[c]
        stat_entry = stat_rec_by_cls[c]

        err_signal = 0.0
        if obs_entry["support"] > 0 and obs_entry["recall"] < 100.0:
            err_signal += 0.45 * (1.0 - obs_entry["recall"] / 100.0)
        if pov_entry["support"] > 0 and pov_entry["recall"] < 100.0:
            err_signal += 0.45 * (1.0 - pov_entry["recall"] / 100.0)
        if stat_entry["support"] > 0 and stat_entry["recall"] < 100.0:
            static_error_classes.append(c)
            err_signal += 0.25 * (1.0 - stat_entry["recall"] / 100.0)
        if has_confusable:
            err_signal += 0.20 * float(np.max(conf_mat[c]))

        sample_weights[c] = float(np.clip(1.0 + err_signal, 1.0, max_class_sample_boost))
        loss_weights[c] = float(np.clip(1.0 + 0.85 * err_signal, 1.0, max_class_loss_weight))

    # Normalize loss weights so mean is 1.0 (keeps effective learning rate stable)
    loss_weights = (loss_weights / max(float(np.mean(loss_weights)), 1e-6)).astype(np.float32)

    val_error_slices = {
        "val_observer": enrich_metrics_with_ece(va_obs_l, y_va),
        "val_pov45": enrich_metrics_with_ece(va_pov_l, y_va),
        "val_static_pose": enrich_metrics_with_ece(va_stat_l, y_va),
        "val_left_mirror": {
            **enrich_metrics_with_ece(va_mir_l, y_va),
            **compute_prediction_agreement(va_obs_l, va_mir_l),
        },
        "val_scale_05x": {
            **enrich_metrics_with_ece(va_sc05_l, y_va),
            **compute_prediction_agreement(va_obs_l, va_sc05_l),
        },
        "val_scale_20x": {
            **enrich_metrics_with_ece(va_sc20_l, y_va),
            **compute_prediction_agreement(va_obs_l, va_sc20_l),
        },
        "top_confused_val_observer": cm_obs["top_confused_pairs"],
        "top_confused_val_pov45": cm_pov["top_confused_pairs"],
        "top_confused_val_static": cm_stat["top_confused_pairs"],
    }

    sorted_pairs = sorted(merged_pairs.values(), key=lambda x: (-x["weight"], x["class_a"], x["class_b"]))
    return HardNegativeMiningProfile(
        num_classes=num_classes,
        confusable_pairs=sorted_pairs,
        confusable_matrix=conf_mat,
        class_sampling_weights=sample_weights,
        class_loss_weights=loss_weights,
        static_error_classes=sorted(set(static_error_classes)),
        val_error_slices=val_error_slices,
        train_prototype_max_neighbor_cos=max_neighbor,
    )


class HardNegativeMarginFocalLoss(nn.Module):
    """
    Composite Hard-Negative loss combining:
    1. Focal-weighted Cross-Entropy with label smoothing & bounded per-class weights.
    2. Targeted Confusable-Pair Margin Loss on logits (pushes true class above mined rival classes
       and above the hardest in-batch negative).
    3. Cosine Embedding Separation penalty between confusable-pair samples in the same mini-batch.
    """

    def __init__(
        self,
        confusable_matrix: Optional[np.ndarray] = None,
        class_weights: Optional[np.ndarray] = None,
        label_smoothing: float = 0.10,
        focal_gamma: float = 1.6,
        margin_loss_weight: float = 0.35,
        confusable_margin: float = 1.4,
        hardest_neg_margin: float = 0.9,
        embedding_sep_weight: float = 0.15,
    ) -> None:
        super().__init__()
        self.label_smoothing = float(label_smoothing)
        self.focal_gamma = float(focal_gamma)
        self.margin_loss_weight = float(margin_loss_weight)
        self.confusable_margin = float(confusable_margin)
        self.hardest_neg_margin = float(hardest_neg_margin)
        self.embedding_sep_weight = float(embedding_sep_weight)

        if confusable_matrix is not None:
            self.register_buffer("conf_mat", torch.from_numpy(confusable_matrix.astype(np.float32)))
        else:
            self.conf_mat = None

        if class_weights is not None:
            self.register_buffer("cls_weights", torch.from_numpy(class_weights.astype(np.float32)))
        else:
            self.cls_weights = None

    def forward(
        self,
        logits: torch.Tensor,
        targets: torch.Tensor,
        embeddings: Optional[torch.Tensor] = None,
    ) -> torch.Tensor:
        # 1. Focal Cross-Entropy
        ce = F.cross_entropy(
            logits,
            targets,
            weight=self.cls_weights,
            label_smoothing=self.label_smoothing,
            reduction="none",
        )
        if self.focal_gamma > 0.0:
            with torch.no_grad():
                probs = F.softmax(logits, dim=-1)
                pt = probs.gather(1, targets.unsqueeze(1)).squeeze(1).clamp(1e-6, 1.0)
                focal_factor = (1.0 - pt) ** self.focal_gamma
            loss_ce = (focal_factor * ce).mean()
        else:
            loss_ce = ce.mean()

        if self.margin_loss_weight <= 0.0 and self.embedding_sep_weight <= 0.0:
            return loss_ce

        b_sz, num_classes = logits.shape
        device = logits.device
        pos_logits = logits.gather(1, targets.unsqueeze(1))  # (B, 1)

        # 2. Hardest non-target negative margin + mined confusable-pair margin
        mask_self = F.one_hot(targets, num_classes=num_classes).bool()
        neg_logits = logits.masked_fill(mask_self, -1e4)
        hardest_neg = neg_logits.max(dim=1, keepdim=True).values
        loss_hardest = F.relu(self.hardest_neg_margin - (pos_logits - hardest_neg)).mean()

        loss_conf = torch.tensor(0.0, device=device, dtype=logits.dtype)
        if self.conf_mat is not None:
            rival_w = self.conf_mat[targets]  # (B, C)
            rival_w = rival_w.masked_fill(mask_self, 0.0)
            w_sum = rival_w.sum()
            if float(w_sum.item()) > 1e-6:
                pair_gap = pos_logits - logits  # (B, C)
                pair_hinge = F.relu(self.confusable_margin - pair_gap)
                loss_conf = (pair_hinge * rival_w).sum() / w_sum

        total = loss_ce + self.margin_loss_weight * (0.65 * loss_conf + 0.35 * loss_hardest)

        # 3. Cosine embedding separation for confusable pairs present in the batch
        if embeddings is not None and self.embedding_sep_weight > 0.0 and self.conf_mat is not None and b_sz > 1:
            emb_norm = F.normalize(embeddings, p=2.0, dim=-1, eps=1e-6)
            sim_mat = torch.matmul(emb_norm, emb_norm.t())  # (B, B)
            pair_w = self.conf_mat[targets][:, targets]     # (B, B)
            diff_cls = targets.unsqueeze(1) != targets.unsqueeze(0)
            pair_w = pair_w * diff_cls.to(pair_w.dtype)
            pw_sum = pair_w.sum()
            if float(pw_sum.item()) > 1e-6:
                sep_pen = F.relu(sim_mat - 0.35)
                total = total + self.embedding_sep_weight * ((sep_pen * pair_w).sum() / pw_sum)

        return total


class HardNegativeDualViewDataset(Dataset):
    """
    Class-balanced, hard-negative-aware Dual-View dataset strictly on `train`.
    Shares a precomputed POV35-55 pool to minimize RAM usage on 7.8 GB Windows hosts.
    Applies targeted static-hold boosting on static-error classes, mirror, 0.5x-2.0x scale,
    POV35-55, landmark jitter (+-1.5%..+-8.5%), and FPS drop augmentations.
    """

    def __init__(
        self,
        sequences: np.ndarray,
        labels: np.ndarray,
        pov_pool: np.ndarray,
        repeats_per_epoch: int = 10,
        pov_prob: float = 0.50,
        static_hold_base_prob: float = 0.22,
        static_hold_error_boost_prob: float = 0.42,
        static_error_classes: Optional[Sequence[int]] = None,
        class_sampling_weights: Optional[np.ndarray] = None,
        left_mirror_prob: float = 0.45,
        scale_aug_range: Tuple[float, float] = (0.50, 2.00),
        noise_std_range: Tuple[float, float] = (0.015, 0.085),
        fps_drop_prob: float = 0.45,
        seed: int = 42,
    ) -> None:
        self.sequences = sequences.astype(np.float32, copy=False)
        self.labels = labels.astype(np.int64, copy=False)
        self.pov_pool = pov_pool
        self.repeats = max(1, int(repeats_per_epoch))
        self.pov_prob = float(pov_prob)
        self.static_hold_base_prob = float(static_hold_base_prob)
        self.static_hold_error_boost_prob = float(static_hold_error_boost_prob)
        self.static_error_set = set(int(c) for c in (static_error_classes or []))
        self.left_mirror_prob = float(left_mirror_prob)
        self.scale_aug_range = (float(scale_aug_range[0]), float(scale_aug_range[1]))
        self.noise_std_range = (float(noise_std_range[0]), float(noise_std_range[1]))
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_to_indices = {
            c: np.where(self.labels == c)[0].tolist() for c in self._unique_classes
        }

        # Build class-balanced epoch schedule with controlled hard-class boost
        schedule: List[int] = []
        for c in self._unique_classes:
            mult = 1.0
            if class_sampling_weights is not None and c < len(class_sampling_weights):
                mult = max(1.0, float(class_sampling_weights[c]))
            count = max(1, int(round(self.repeats * mult)))
            schedule.extend([c] * count)
        self._class_schedule = schedule

    def __len__(self) -> int:
        return len(self._class_schedule)

    def _augment_one(
        self,
        base_seq: np.ndarray,
        cls_id: int,
        is_pov: bool,
        force_static: bool = False,
        force_mirror: bool = False,
    ) -> np.ndarray:
        x = base_seq.copy()
        stat_prob = (
            self.static_hold_error_boost_prob
            if cls_id in self.static_error_set
            else self.static_hold_base_prob
        )
        if force_static or (self.rng.random() < stat_prob):
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.015)
        else:
            if self.rng.random() < 0.75:
                x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.75, 1.28), max_shift=3)

        if force_mirror or (self.rng.random() < self.left_mirror_prob):
            x = mirror_sequence_left_right(x)

        if self.rng.random() < 0.55:
            scale = float(self.rng.uniform(self.scale_aug_range[0], self.scale_aug_range[1]))
            x = scale_sequence_coords(x, scale)

        if self.rng.random() < 0.85:
            std = float(self.rng.uniform(self.noise_std_range[0], self.noise_std_range[1]))
            if is_pov:
                std *= 0.85
            x = apply_feature_aware_jitter(
                x,
                self.rng,
                coord_jitter_std=std,
                arm_shift_std=min(0.04, std * 0.65),
                scale_range=(0.93, 1.07),
            )

        if self.rng.random() < self.fps_drop_prob:
            x = simulate_fps_drop_and_repeat(x, self.rng)

        return x.astype(np.float32)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        cls_id = self._class_schedule[idx]
        bucket = self._class_to_indices[cls_id]
        base_idx = bucket[int(self.rng.integers(0, len(bucket)))] if len(bucket) > 1 else bucket[0]
        lbl = int(self.labels[base_idx])

        obs_base = self.sequences[base_idx]
        pov_k = int(self.rng.integers(0, self.pov_pool.shape[1]))
        pov_base = self.pov_pool[base_idx, pov_k]

        use_pov_primary = (idx % 2 == 1) or (self.rng.random() < self.pov_prob)
        # Occasionally force companion to be static hold or mirror so view-consistency enforces invariance
        r_mode = self.rng.random()
        comp_force_static = r_mode < (0.28 if cls_id in self.static_error_set else 0.14)
        comp_force_mirror = 0.28 <= r_mode < 0.50

        if use_pov_primary:
            x_primary = self._augment_one(pov_base, cls_id=cls_id, is_pov=True)
            x_companion = self._augment_one(
                obs_base,
                cls_id=cls_id,
                is_pov=False,
                force_static=comp_force_static,
                force_mirror=comp_force_mirror,
            )
        else:
            x_primary = self._augment_one(obs_base, cls_id=cls_id, is_pov=False)
            x_companion = self._augment_one(
                pov_base,
                cls_id=cls_id,
                is_pov=True,
                force_static=comp_force_static,
                force_mirror=comp_force_mirror,
            )

        return (
            torch.from_numpy(x_primary).float(),
            torch.from_numpy(x_companion).float(),
            torch.tensor(lbl, dtype=torch.long),
        )


def _update_ema(ema_model: nn.Module, model: nn.Module, decay: float = 0.96) -> None:
    with torch.no_grad():
        for p_ema, p in zip(ema_model.parameters(), model.parameters()):
            p_ema.data.mul_(decay).add_(p.data, alpha=1.0 - decay)
        for b_ema, b in zip(ema_model.buffers(), model.buffers()):
            b_ema.data.copy_(b.data)


def evaluate_val_selection_score(
    model: nn.Module,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    val_suite: Dict[str, np.ndarray],
    y_va: np.ndarray,
    device: torch.device,
) -> Dict[str, Any]:
    """
    Comprehensive validation-only scoring across Observer, POV45, Static Pose-Only,
    Left-Hand Mirror, Scale 0.5x-2.0x, and calibrated NLL. NEVER touches `test`.
    """
    l_obs = _predict_torch_logits(model, x_va, device)
    l_pov = _predict_torch_logits(model, x_va_pov45, device)
    l_stat = _predict_torch_logits(model, val_suite["static_pose_only"], device)
    l_mir = _predict_torch_logits(model, val_suite["left_hand_mirrored"], device)
    l_sc05 = _predict_torch_logits(model, val_suite["scale_0.50x"], device)
    l_sc20 = _predict_torch_logits(model, val_suite["scale_2.00x"], device)

    m_obs = enrich_metrics_with_ece(l_obs, y_va)
    m_pov = enrich_metrics_with_ece(l_pov, y_va)
    m_stat = enrich_metrics_with_ece(l_stat, y_va)
    m_mir = {**enrich_metrics_with_ece(l_mir, y_va), **compute_prediction_agreement(l_obs, l_mir)}
    m_sc05 = {**enrich_metrics_with_ece(l_sc05, y_va), **compute_prediction_agreement(l_obs, l_sc05)}
    m_sc20 = {**enrich_metrics_with_ece(l_sc20, y_va), **compute_prediction_agreement(l_obs, l_sc20)}
    scale_top1_mean = 0.5 * (m_sc05["top1_accuracy"] + m_sc20["top1_accuracy"])

    joint_score = (
        0.36 * m_obs["top1_accuracy"]
        + 0.34 * m_pov["top1_accuracy"]
        + 0.14 * m_stat["top1_accuracy"]
        + 0.08 * m_mir["top1_accuracy"]
        + 0.08 * scale_top1_mean
        + 0.12 * (0.5 * m_obs["top5_accuracy"] + 0.5 * m_pov["top5_accuracy"])
        - 2.2 * (0.5 * m_obs["loss"] + 0.5 * m_pov["loss"])
    )
    return {
        "joint_score": round(float(joint_score), 4),
        "val_observer": m_obs,
        "val_pov45": m_pov,
        "val_static_pose": m_stat,
        "val_left_mirror": m_mir,
        "val_scale_mean_top1": round(float(scale_top1_mean), 2),
    }


def train_single_geo_model(
    *,
    name: str,
    architecture: str,
    num_classes: int,
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    pov_pool: np.ndarray,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    val_suite: Dict[str, np.ndarray],
    y_va: np.ndarray,
    epochs: int,
    batch_size: int,
    repeats_per_epoch: int,
    lr: float,
    weight_decay: float,
    label_smoothing: float,
    seed: int,
    hidden_dim: int = 96,
    dropout: float = 0.28,
    cosine_scale_init: float = 12.0,
    canonicalize_single_left: bool = True,
    lambda_dynamic: float = 0.35,
    lambda_static: float = 0.45,
    lambda_view_consistency: float = 0.30,
    pov_prob: float = 0.50,
    static_hold_base_prob: float = 0.22,
    static_hold_error_boost_prob: float = 0.42,
    left_mirror_prob: float = 0.45,
    scale_aug_range: Tuple[float, float] = (0.50, 2.00),
    noise_std_range: Tuple[float, float] = (0.015, 0.085),
    fps_drop_prob: float = 0.45,
    hard_negative_gamma: float = 1.0,
    margin_loss_weight: float = 0.0,
    confusable_margin: float = 1.4,
    hardest_neg_margin: float = 0.9,
    embedding_sep_weight: float = 0.0,
    mining_profile: Optional[HardNegativeMiningProfile] = None,
    teacher_model: Optional[nn.Module] = None,
    distill_temperature: float = 2.5,
    distill_alpha: float = 0.55,
    device: Optional[torch.device] = None,
) -> Tuple[SignNetGeo, Dict[str, Any]]:
    """
    Train one `SignNetGeo` model (Round A baseline, Round B hard-negative, or Round C distilled student).
    Selects best checkpoint & calibrates temperature STRICTLY on `val`.
    """
    torch.manual_seed(seed)
    np.random.seed(seed)
    dev = device or torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model = SignNetGeo(
        num_classes=num_classes,
        input_dim=162,
        seq_len=35,
        hidden_dim=hidden_dim,
        dropout=dropout,
        cosine_scale_init=cosine_scale_init,
        architecture=architecture,
        canonicalize_single_left=canonicalize_single_left,
    ).to(dev)
    ema_model = copy.deepcopy(model).to(dev)

    if teacher_model is not None:
        teacher_model = teacher_model.to(dev).eval()
        for p in teacher_model.parameters():
            p.requires_grad_(False)

    ds = HardNegativeDualViewDataset(
        sequences=x_tr,
        labels=y_tr,
        pov_pool=pov_pool,
        repeats_per_epoch=repeats_per_epoch,
        pov_prob=pov_prob,
        static_hold_base_prob=static_hold_base_prob,
        static_hold_error_boost_prob=static_hold_error_boost_prob,
        static_error_classes=mining_profile.static_error_classes if mining_profile else None,
        class_sampling_weights=mining_profile.class_sampling_weights if mining_profile else None,
        left_mirror_prob=left_mirror_prob,
        scale_aug_range=scale_aug_range,
        noise_std_range=noise_std_range,
        fps_drop_prob=fps_drop_prob,
        seed=seed,
    )
    # Windows RAM discipline: num_workers=0 avoids spawning duplicate Python memory arenas
    loader = DataLoader(ds, batch_size=batch_size, shuffle=True, drop_last=False, num_workers=0)

    criterion = HardNegativeMarginFocalLoss(
        confusable_matrix=mining_profile.confusable_matrix if mining_profile else None,
        class_weights=mining_profile.class_loss_weights if mining_profile else None,
        label_smoothing=label_smoothing,
        focal_gamma=hard_negative_gamma,
        margin_loss_weight=margin_loss_weight,
        confusable_margin=confusable_margin,
        hardest_neg_margin=hardest_neg_margin,
        embedding_sep_weight=embedding_sep_weight,
    ).to(dev)

    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, epochs), eta_min=max(lr * 0.02, 1e-5)
    )

    use_amp = dev.type == "cuda"
    scaler = torch.amp.GradScaler("cuda") if use_amp else None

    best_score = -1e9
    best_state: Optional[Dict[str, torch.Tensor]] = None
    best_epoch = 0
    best_val_eval: Dict[str, Any] = {}
    t_distill = max(0.5, float(distill_temperature))

    for epoch in range(1, epochs + 1):
        model.train()
        for x_pri, x_comp, yb in loader:
            if x_pri.size(0) < 2:
                continue
            x_pri = x_pri.to(dev)
            x_comp = x_comp.to(dev)
            yb = yb.to(dev)

            optimizer.zero_grad()
            with torch.amp.autocast(device_type=dev.type, enabled=use_amp):
                out_pri = model.forward_with_heads(x_pri)
                out_comp = model.forward_with_heads(x_comp)

                loss_fused = 0.5 * (
                    criterion(out_pri["logits"], yb, out_pri["embedding"])
                    + criterion(out_comp["logits"], yb, out_comp["embedding"])
                )
                loss_dyn = 0.5 * (
                    criterion(out_pri["dynamic_logits"], yb, out_pri["embedding"])
                    + criterion(out_comp["dynamic_logits"], yb, out_comp["embedding"])
                )
                loss_stat = 0.5 * (
                    criterion(out_pri["static_logits"], yb, out_pri["static_embedding"])
                    + criterion(out_comp["static_logits"], yb, out_comp["static_embedding"])
                )
                emb_cos = (out_pri["embedding"] * out_comp["embedding"]).sum(dim=-1)
                stat_cos = (out_pri["static_embedding"] * out_comp["static_embedding"]).sum(dim=-1)
                loss_view = (1.0 - emb_cos).mean() + 0.5 * (1.0 - stat_cos).mean()

                sup_loss = (
                    loss_fused
                    + lambda_dynamic * loss_dyn
                    + lambda_static * loss_stat
                    + lambda_view_consistency * loss_view
                )

                if teacher_model is not None:
                    with torch.no_grad():
                        t_pri = teacher_model(x_pri)
                        t_comp = teacher_model(x_comp)
                    kd_pri = F.kl_div(
                        F.log_softmax(out_pri["logits"] / t_distill, dim=-1),
                        F.softmax(t_pri / t_distill, dim=-1),
                        reduction="batchmean",
                    ) * (t_distill * t_distill)
                    kd_comp = F.kl_div(
                        F.log_softmax(out_comp["logits"] / t_distill, dim=-1),
                        F.softmax(t_comp / t_distill, dim=-1),
                        reduction="batchmean",
                    ) * (t_distill * t_distill)
                    loss_kd = 0.5 * (kd_pri + kd_comp)
                    loss = (1.0 - distill_alpha) * sup_loss + distill_alpha * loss_kd
                else:
                    loss = sup_loss

            if scaler is not None:
                scaler.scale(loss).backward()
                scaler.unscale_(optimizer)
                nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
                scaler.step(optimizer)
                scaler.update()
            else:
                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
                optimizer.step()

            _update_ema(ema_model, model, decay=0.95 if epoch > 5 else 0.80)

        scheduler.step()

        # Check both raw & EMA strictly on val (Observer + POV45 + Static + Mirror + Scale)
        for cand_src, cand_m in (("raw", model), ("ema", ema_model)):
            val_eval = evaluate_val_selection_score(cand_m, x_va, x_va_pov45, val_suite, y_va, dev)
            if val_eval["joint_score"] > best_score:
                best_score = val_eval["joint_score"]
                best_state = {k: v.detach().cpu().clone() for k, v in cand_m.state_dict().items()}
                best_epoch = epoch
                best_val_eval = {"source": cand_src, **val_eval}

    assert best_state is not None
    model_cpu = SignNetGeo(
        num_classes=num_classes,
        input_dim=162,
        seq_len=35,
        hidden_dim=hidden_dim,
        dropout=dropout,
        cosine_scale_init=cosine_scale_init,
        architecture=architecture,
        canonicalize_single_left=canonicalize_single_left,
    ).to("cpu")
    model_cpu.load_state_dict(best_state)
    model_cpu.eval()

    # Temperature calibration strictly on combined val (Observer + POV45)
    cpu_dev = torch.device("cpu")
    va_obs_l = _predict_torch_logits(model_cpu, x_va, cpu_dev)
    va_pov_l = _predict_torch_logits(model_cpu, x_va_pov45, cpu_dev)
    cal = TemperatureScaler()
    cal_report = cal.fit(
        np.concatenate([va_obs_l, va_pov_l], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )
    model_cpu.set_temperature(cal.temperature)
    model_cpu.eval()

    # Re-evaluate calibrated model strictly on val for apples-to-apples candidate ranking
    cal_val_eval = evaluate_val_selection_score(model_cpu, x_va, x_va_pov45, val_suite, y_va, cpu_dev)

    meta = {
        "name": name,
        "architecture": architecture,
        "seed": seed,
        "best_epoch": best_epoch,
        "raw_best_val": best_val_eval,
        "calibrated_val": cal_val_eval,
        "calibration": cal_report,
        "config": {
            "input_dim": 162,
            "seq_len": 35,
            "hidden_dim": hidden_dim,
            "dropout": dropout,
            "cosine_scale_init": cosine_scale_init,
            "architecture": architecture,
            "canonicalize_single_left": canonicalize_single_left,
            "seed": seed,
            "epochs": epochs,
            "lr": lr,
            "weight_decay": weight_decay,
            "label_smoothing": label_smoothing,
            "hard_negative_gamma": hard_negative_gamma,
            "margin_loss_weight": margin_loss_weight,
        },
    }
    return model_cpu, meta


def _export_and_benchmark_candidate(
    model: nn.Module,
    name: str,
    architecture: str,
    out_dir: Path,
    labels_list: List[str],
    labels_vi_map: Dict[str, str],
    parity_sample: np.ndarray,
    dtw_matcher: GeometryDtwMatcher,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    y_va: np.ndarray,
    cal_report: Dict[str, Any],
    cfg: RetrainHardNegConfig,
    extra_ckpt_fields: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Save CPU-loadable checkpoint, fit val-only DTW+ONNX fusion, export FP32+INT8 ONNX, and benchmark."""
    cand_dir = out_dir / name
    cand_dir.mkdir(parents=True, exist_ok=True)
    model_cpu = copy.deepcopy(model).to("cpu").eval()

    # Fit val-only DTW + ONNX fusion
    cpu_dev = torch.device("cpu")
    va_obs_l = _predict_torch_logits(model_cpu, x_va, cpu_dev)
    va_pov_l = _predict_torch_logits(model_cpu, x_va_pov45, cpu_dev)
    va_dtw_obs = dtw_matcher.score_logits(x_va)
    va_dtw_pov = dtw_matcher.score_logits(x_va_pov45)
    fusion = WeightedDtwOnnxFusion()
    fusion_params = fusion.fit(
        np.concatenate([va_obs_l, va_pov_l], axis=0),
        np.concatenate([va_dtw_obs, va_dtw_pov], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )

    ckpt_path = cand_dir / "signnet_geo_best.pth"
    ckpt_payload: Dict[str, Any] = {
        "model_state_dict": model_cpu.state_dict(),
        "architecture": architecture,
        "labels": labels_list,
        "calibration": cal_report,
        "fusion_params": fusion_params.to_dict(),
        **(extra_ckpt_fields or {}),
    }
    torch.save(ckpt_payload, ckpt_path)

    fp32_path = cand_dir / "signnet_vsl_fp32.onnx"
    int8_path = cand_dir / "signnet_vsl_int8.onnx"
    manifest_path = cand_dir / "signnet_vsl_manifest.json"
    bundle = export_signnet_bundle(
        model=model_cpu,
        labels=labels_list,
        fp32_path=fp32_path,
        int8_path=int8_path,
        manifest_path=manifest_path,
        web_model_path="/models/signnet_vsl_int8.onnx",
        labels_vi=labels_vi_map,
        sample_input=parity_sample,
        input_name="landmarks",
        output_name="logits",
        feature_dim=cfg.input_dim,
        seq_len=cfg.seq_len,
        feature_layout="observer_162",
        max_abs_tol=cfg.max_abs_tol,
        extra_manifest_fields={
            "version": f"4.1.0-{name}",
            "architecture": architecture,
            "evaluationProtocol": "strict_signer_and_video_disjoint",
            "supportedViews": ["observer_162", "pov_162_30_70deg", "static_pose_only"],
            "calibrationTemperature": round(float(cal_report.get("temperature", 1.0)), 4),
            "dtwFusionParams": fusion_params.to_dict(),
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    hw = benchmark_onnx_parity_and_latency(
        fp32_path=fp32_path,
        int8_path=int8_path,
        sample_inputs=parity_sample,
        min_cosine=cfg.min_int8_cosine,
        max_latency_ms=cfg.max_cpu_latency_ms,
        max_int8_size_mb=cfg.max_int8_size_mb,
        warmup_runs=3,
        timed_runs=30,
    )
    return {
        "checkpoint_path": str(ckpt_path),
        "fp32_path": str(fp32_path),
        "int8_path": str(int8_path),
        "manifest_path": str(manifest_path),
        "fusion_params": fusion_params.to_dict(),
        "onnx_bundle": bundle,
        "hardware_gate": hw,
    }


def compute_confusion_matrix_delta(
    before_cm: Dict[str, Any],
    after_cm: Dict[str, Any],
) -> Dict[str, Any]:
    """Compare Round A vs Retrain_168 confusion matrices: resolved, persistent, new pairs & per-class recall deltas."""
    def _pair_map(cm_rep: Dict[str, Any]) -> Dict[Tuple[str, str], int]:
        out: Dict[Tuple[str, str], int] = {}
        mat = cm_rep["matrix"]
        names = [c["name"] for c in cm_rep["per_class"]]
        for t in range(len(mat)):
            for p in range(len(mat[t])):
                if t != p and int(mat[t][p]) > 0:
                    out[(names[t], names[p])] = int(mat[t][p])
        return out

    b_map = _pair_map(before_cm)
    a_map = _pair_map(after_cm)
    all_keys = sorted(set(b_map.keys()) | set(a_map.keys()))

    resolved: List[Dict[str, Any]] = []
    persistent: List[Dict[str, Any]] = []
    introduced: List[Dict[str, Any]] = []
    for k in all_keys:
        bc = b_map.get(k, 0)
        ac = a_map.get(k, 0)
        entry = {"true_class": k[0], "pred_class": k[1], "before_count": bc, "after_count": ac, "delta": ac - bc}
        if bc > 0 and ac == 0:
            resolved.append(entry)
        elif bc == 0 and ac > 0:
            introduced.append(entry)
        elif bc > 0 and ac > 0:
            persistent.append(entry)

    b_cls = {c["name"]: c for c in before_cm["per_class"]}
    a_cls = {c["name"]: c for c in after_cm["per_class"]}
    improved_classes: List[Dict[str, Any]] = []
    regressed_classes: List[Dict[str, Any]] = []
    for name in sorted(a_cls.keys()):
        if a_cls[name]["support"] == 0:
            continue
        dr = round(float(a_cls[name]["recall"] - b_cls[name]["recall"]), 2)
        if dr > 0.0:
            improved_classes.append(
                {
                    "class_name": name,
                    "before_recall_pct": b_cls[name]["recall"],
                    "after_recall_pct": a_cls[name]["recall"],
                    "delta_pp": dr,
                }
            )
        elif dr < 0.0:
            regressed_classes.append(
                {
                    "class_name": name,
                    "before_recall_pct": b_cls[name]["recall"],
                    "after_recall_pct": a_cls[name]["recall"],
                    "delta_pp": dr,
                }
            )

    return {
        "total_errors_before": int(sum(b_map.values())),
        "total_errors_after": int(sum(a_map.values())),
        "error_count_delta": int(sum(a_map.values()) - sum(b_map.values())),
        "resolved_confusions_count": len(resolved),
        "persistent_confusions_count": len(persistent),
        "introduced_confusions_count": len(introduced),
        "resolved_confusions": resolved,
        "persistent_confusions": persistent,
        "introduced_confusions": introduced,
        "improved_classes": sorted(improved_classes, key=lambda x: -x["delta_pp"]),
        "regressed_classes": sorted(regressed_classes, key=lambda x: x["delta_pp"]),
    }


def analyze_sub90_root_causes(
    metadata: Dict[str, Any],
    y_tr: np.ndarray,
    s_tr: np.ndarray,
    per_class_val_obs: Sequence[Dict[str, Any]],
    per_class_test_obs: Sequence[Dict[str, Any]],
    per_class_test_pov: Sequence[Dict[str, Any]],
    cm_test_obs: Dict[str, Any],
    train_proto_neighbors: Dict[str, Dict[str, Any]],
    min_signers_required: int = 3,
    target_accuracy_pct: float = 90.0,
) -> Dict[str, Any]:
    """
    Root-cause analysis for every class with `<90%` accuracy on unseen-signer holdout:
    distinguishes `BLOCKED_BY_DATA` vs `CONFUSABLE_GEOMETRY` vs `ARCHITECTURE_OR_INVARIANCE`,
    and embeds exact `identify_blocked_by_data_classes` counts for parity with Q5 Evaluator.
    """
    official_blocked = identify_blocked_by_data_classes(
        metadata=metadata,
        per_class_obs=per_class_test_obs,
        per_class_pov=per_class_test_pov,
        min_signers_required=min_signers_required,
        target_accuracy_pct=target_accuracy_pct,
    )
    val_by_name = {c["name"]: c for c in per_class_val_obs}
    obs_by_name = {c["name"]: c for c in per_class_test_obs}
    pov_by_name = {c["name"]: c for c in per_class_test_pov}

    # Build top confused prediction per true class from test_obs confusion matrix
    mat = cm_test_obs["matrix"]
    names = [c["name"] for c in cm_test_obs["per_class"]]
    top_conf_by_name: Dict[str, List[Dict[str, Any]]] = {}
    for t in range(len(mat)):
        errs = [
            {"pred_class": names[p], "count": int(mat[t][p])}
            for p in range(len(mat[t]))
            if p != t and int(mat[t][p]) > 0
        ]
        errs.sort(key=lambda x: -x["count"])
        top_conf_by_name[names[t]] = errs

    sub90_classes: List[Dict[str, Any]] = []
    counts_by_cause = {
        "BLOCKED_BY_DATA": 0,
        "CONFUSABLE_GEOMETRY": 0,
        "ARCHITECTURE_OR_INVARIANCE": 0,
    }

    for k in sorted(metadata.keys(), key=lambda x: int(x)):
        cid = int(k)
        entry = metadata[k]
        name = str(entry["name"])
        total_signers = int(entry.get("num_signers", 0))
        tr_idx = np.where(y_tr == cid)[0]
        train_samples_actual = int(len(tr_idx))
        train_signers_actual = sorted(set(str(s_tr[i]) for i in tr_idx.tolist()))

        obs_c = obs_by_name.get(name, {"support": 0, "recall": 0.0})
        pov_c = pov_by_name.get(name, {"support": 0, "recall": 0.0})
        val_c = val_by_name.get(name, {"support": 0, "recall": 0.0})
        support = int(obs_c["support"])
        obs_rec = float(obs_c["recall"])
        pov_rec = float(pov_c["recall"])
        val_rec = float(val_c["recall"])

        is_sub90 = (support > 0 and (obs_rec < target_accuracy_pct or pov_rec < target_accuracy_pct)) or (
            support == 0 and total_signers < min_signers_required
        )
        if not is_sub90:
            continue

        neighbor_info = train_proto_neighbors.get(name, {})
        is_geo_confusable = bool(neighbor_info.get("is_confusable", False))

        reasons: List[str] = []
        if total_signers < min_signers_required:
            reasons.append(f"total_signers={total_signers} < {min_signers_required}")
        if len(train_signers_actual) < 2:
            reasons.append(f"train_signers={len(train_signers_actual)} (<2 distinct signers in train)")
        if train_samples_actual < 3:
            reasons.append(f"train_samples={train_samples_actual} (<3 train clips)")

        if reasons:
            root_cause = "BLOCKED_BY_DATA"
        elif is_geo_confusable:
            root_cause = "CONFUSABLE_GEOMETRY"
            reasons.append(
                f"high_train_geo_cosine={neighbor_info.get('cosine_similarity')} "
                f"with {neighbor_info.get('nearest_class')}"
            )
        else:
            root_cause = "ARCHITECTURE_OR_INVARIANCE"
            reasons.append(
                f"sufficient_train_data(signers={len(train_signers_actual)}, clips={train_samples_actual}) "
                f"but unseen-signer recall obs={obs_rec}% pov45={pov_rec}%"
            )

        counts_by_cause[root_cause] += 1
        sub90_classes.append(
            {
                "class_name": name,
                "label_vi": str(entry.get("label_vi", "")),
                "root_cause": root_cause,
                "total_signers": total_signers,
                "train_signers_count": len(train_signers_actual),
                "train_samples": train_samples_actual,
                "val_support": int(val_c["support"]),
                "val_observer_recall_pct": round(val_rec, 2),
                "test_support": support,
                "test_observer_recall_pct": round(obs_rec, 2),
                "test_pov45_recall_pct": round(pov_rec, 2),
                "nearest_train_neighbor": neighbor_info,
                "top_test_confusions": top_conf_by_name.get(name, []),
                "reasons": reasons,
            }
        )

    return {
        "target_accuracy_pct": float(target_accuracy_pct),
        "sub90_total_count": len(sub90_classes),
        "root_cause_counts": counts_by_cause,
        "official_q5_blocked_by_data": {
            "strict_lt3_signer_count": official_blocked["strict_lt3_signer_count"],
            "strict_lt3_signer_classes": official_blocked["strict_lt3_signer_classes"],
            "blocked_by_data_count": official_blocked["blocked_by_data_count"],
        },
        "sub90_classes": sub90_classes,
    }


def _evaluate_onnx_full(
    onnx_path: Path,
    x_va: np.ndarray,
    x_va_pov45: np.ndarray,
    y_va: np.ndarray,
    x_te: np.ndarray,
    x_te_pov45: np.ndarray,
    x_te_pov30: np.ndarray,
    x_te_pov60: np.ndarray,
    y_te: np.ndarray,
    label_names: Sequence[str],
    q5_test_suite: Dict[str, np.ndarray],
    dtw_matcher: Optional[GeometryDtwMatcher] = None,
    fusion: Optional[WeightedDtwOnnxFusion] = None,
) -> Dict[str, Any]:
    """Evaluate a frozen ONNX model (optionally fused with train-only Geometry-DTW) on val and test."""
    def _infer(seqs: np.ndarray) -> np.ndarray:
        logits = predict_onnx_logits(onnx_path, seqs)
        if dtw_matcher is not None and fusion is not None:
            return fusion.fuse_logits(logits, dtw_matcher.score_logits(seqs))
        return logits

    va_obs_l = _infer(x_va)
    va_pov_l = _infer(x_va_pov45)
    te_obs_l = _infer(x_te)
    te_pov45_l = _infer(x_te_pov45)
    te_pov30_l = _infer(x_te_pov30)
    te_pov60_l = _infer(x_te_pov60)

    pert: Dict[str, Any] = {}
    for pname, pseqs in q5_test_suite.items():
        pl = _infer(pseqs)
        pert[pname] = {
            **enrich_metrics_with_ece(pl, y_te),
            **compute_prediction_agreement(te_obs_l, pl),
        }

    scale_keys = [k for k in pert if k.startswith("scale_")]
    noise_keys = [k for k in pert if k.startswith("noise_")]
    inv = {
        "static_pose_only_top1_pct": pert["static_pose_only"]["top1_accuracy"],
        "static_pose_only_top5_pct": pert["static_pose_only"]["top5_accuracy"],
        "left_hand_mirror_top1_pct": pert["left_hand_mirrored"]["top1_accuracy"],
        "left_hand_mirror_consistency_pct": pert["left_hand_mirrored"]["argmax_consistency_pct"],
        "scale_05x_20x_mean_top1_pct": round(float(np.mean([pert[k]["top1_accuracy"] for k in scale_keys])), 2),
        "scale_05x_20x_mean_consistency_pct": round(
            float(np.mean([pert[k]["argmax_consistency_pct"] for k in scale_keys])), 2
        ),
        "noise_5_8pct_mean_top1_pct": round(float(np.mean([pert[k]["top1_accuracy"] for k in noise_keys])), 2),
        "noise_5_8pct_mean_consistency_pct": round(
            float(np.mean([pert[k]["argmax_consistency_pct"] for k in noise_keys])), 2
        ),
    }

    return {
        "val_observer": enrich_metrics_with_ece(va_obs_l, y_va),
        "val_pov45": enrich_metrics_with_ece(va_pov_l, y_va),
        "test_observer": enrich_metrics_with_ece(te_obs_l, y_te),
        "test_pov45": enrich_metrics_with_ece(te_pov45_l, y_te),
        "test_pov30": enrich_metrics_with_ece(te_pov30_l, y_te),
        "test_pov60": enrich_metrics_with_ece(te_pov60_l, y_te),
        "invariance_summary": inv,
        "q5_perturbations": pert,
        "confusion_matrix_val_observer": compute_confusion_matrix_report(va_obs_l, y_va, label_names),
        "confusion_matrix_test_observer": compute_confusion_matrix_report(te_obs_l, y_te, label_names),
        "confusion_matrix_test_pov45": compute_confusion_matrix_report(te_pov45_l, y_te, label_names),
    }


def select_best_candidate_on_val(candidates: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Strictly select the best candidate using ONLY frozen `val` joint_score and hardware compliance
    (`INT8 <= 3.0 MB`, `CPU latency < 14.5 ms`, `FP32<->INT8 cosine >= 0.999`, `fp32 parity passed`).
    NEVER inspects any `test` metric.
    """
    hw_passing = [
        c for c in candidates
        if c["export"]["hardware_gate"]["passed"]
        and c["export"]["onnx_bundle"]["fp32_parity"]["passed"]
    ]
    pool = hw_passing if hw_passing else list(candidates)
    ranked = sorted(pool, key=lambda c: -float(c["val_selection"]["joint_score"]))
    return ranked[0]


def run_iterative_retrain_168(
    cfg: RetrainHardNegConfig,
    project_root: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Execute the full 3-round Iterative Learn -> Query Error Slices -> Re-Learn pipeline:
      Round A -> Query Error Slices (val + train protos + Q3) -> Round B (multi-seed hard-neg)
      -> Round C (ensemble + distilled lightweight SignNetGeo) -> strict val-only selection
      -> frozen test evaluation, confusion matrix deltas & per-class <90% root-cause report.
    """
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    if device.type == "cpu" and cfg.cpu_threads > 0:
        torch.set_num_threads(int(cfg.cpu_threads))

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    metadata_json = _resolve(cfg.metadata_json)
    extra_train_npz = _resolve(cfg.extra_train_npz)
    assert train_npz and val_npz and test_npz and metadata_json

    out_dir = _resolve(cfg.output_dir)
    assert out_dir is not None
    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "retrain_config.json")

    # 1. Fail-closed zero-leakage & frozen val/test integrity verification
    integrity = verify_frozen_splits_integrity(train_npz, val_npz, test_npz)
    splits = load_verified_splits(
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=metadata_json,
        extra_train_npz=extra_train_npz,
    )
    x_tr, y_tr, s_tr = splits["x_tr"], splits["y_tr"], splits["s_tr"]
    x_va, y_va = splits["x_va"], splits["y_va"]
    x_te, y_te = splits["x_te"], splits["y_te"]
    label_names = splits["labels_list"]
    labels_vi_map = splits["labels_vi_map"]
    num_classes = int(splits["num_classes"])

    # Deterministic views (prefer auditor's verified POV45 if present)
    x_tr_pov45 = splits["tr_pov45"] if splits.get("tr_pov45") is not None else build_pov_eval_array(x_tr, 45.0)
    x_va_pov45 = splits["va_pov45"] if splits.get("va_pov45") is not None else build_pov_eval_array(x_va, 45.0)
    x_te_pov45 = splits["te_pov45"] if splits.get("te_pov45") is not None else build_pov_eval_array(x_te, 45.0)
    x_te_pov30 = build_pov_eval_array(x_te, 30.0)
    x_te_pov60 = build_pov_eval_array(x_te, 60.0)

    val_suite = build_q5_perturbation_suite(x_va, scales=(0.5, 2.0), noise_stds=(0.05, 0.08), seed=2026)
    parity_sample = np.concatenate([x_va[: min(24, len(x_va))], x_va_pov45[: min(24, len(x_va_pov45))]], axis=0)

    # Resolve Q3 audit report (prefer 168-lecture report, fallback to Round 1 report)
    audit_path = _resolve(cfg.audit_report_json)
    if audit_path is None or not audit_path.exists():
        audit_path = _resolve(cfg.fallback_audit_report_json)
    if audit_path is not None and not audit_path.exists():
        audit_path = None

    # Fit train-only Geometry-DTW matcher once (reused cleanly for val-only fusion tuning)
    dtw_matcher = GeometryDtwMatcher(
        num_classes=num_classes,
        canonicalize_single_left=cfg.canonicalize_single_left,
    ).fit(
        np.concatenate([x_tr, x_tr_pov45], axis=0),
        np.concatenate([y_tr, y_tr], axis=0),
    )

    # Precompute shared POV35-55 pool once to stay strictly within 7.8 GB RAM
    pov_pool = precompute_pov_pool(
        x_tr,
        pitch_range=cfg.pitch_range,
        pov_pool_per_sample=cfg.pov_pool_per_sample,
        seed=cfg.round_a_seed,
    )

    candidates: List[Dict[str, Any]] = []

    # =========================================================================
    # ROUND A: Baseline geometry-aware model on expanded verified train set
    # =========================================================================
    print(f"[Round A] Training baseline {cfg.round_a_architecture} on {len(y_tr)} verified train samples...", flush=True)
    model_a, meta_a = train_single_geo_model(
        name="round_a_baseline",
        architecture=cfg.round_a_architecture,
        num_classes=num_classes,
        x_tr=x_tr,
        y_tr=y_tr,
        pov_pool=pov_pool,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        val_suite=val_suite,
        y_va=y_va,
        epochs=cfg.round_a_epochs,
        batch_size=cfg.batch_size,
        repeats_per_epoch=cfg.repeats_per_epoch,
        lr=cfg.round_a_lr,
        weight_decay=cfg.round_a_weight_decay,
        label_smoothing=cfg.round_a_label_smoothing,
        seed=cfg.round_a_seed,
        hidden_dim=cfg.hidden_dim,
        dropout=cfg.dropout,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
        lambda_dynamic=cfg.lambda_dynamic,
        lambda_static=0.35,
        lambda_view_consistency=0.25,
        pov_prob=0.45,
        static_hold_base_prob=0.18,
        static_hold_error_boost_prob=0.18,
        left_mirror_prob=0.30,
        scale_aug_range=(0.55, 1.85),
        noise_std_range=cfg.noise_std_range,
        fps_drop_prob=cfg.fps_drop_prob,
        hard_negative_gamma=1.0,
        margin_loss_weight=0.0,
        embedding_sep_weight=0.0,
        mining_profile=None,
        device=device,
    )
    export_a = _export_and_benchmark_candidate(
        model=model_a,
        name="round_a_baseline",
        architecture=cfg.round_a_architecture,
        out_dir=out_dir,
        labels_list=label_names,
        labels_vi_map=labels_vi_map,
        parity_sample=parity_sample,
        dtw_matcher=dtw_matcher,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        y_va=y_va,
        cal_report=meta_a["calibration"],
        cfg=cfg,
        extra_ckpt_fields={"epoch": meta_a["best_epoch"], "config": meta_a["config"], "round": "A"},
    )
    candidates.append(
        {
            "name": "round_a_baseline",
            "round": "A",
            "architecture": cfg.round_a_architecture,
            "val_selection": meta_a["calibrated_val"],
            "meta": meta_a,
            "export": export_a,
        }
    )

    # =========================================================================
    # QUERY ERROR SLICES (strictly on val + train prototypes + Q3 audit)
    # =========================================================================
    print("[Query] Mining error slices on val + train prototypes + Q3 confusable pairs...", flush=True)
    mining_profile = query_error_slices(
        model=model_a,
        x_tr=x_tr,
        y_tr=y_tr,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        y_va=y_va,
        label_names=label_names,
        device=torch.device("cpu"),
        audit_report_json=audit_path,
        confusable_cos_threshold=cfg.confusable_cos_threshold,
        max_class_sample_boost=cfg.max_class_sample_boost,
        max_class_loss_weight=cfg.max_class_loss_weight,
        canonicalize_single_left=cfg.canonicalize_single_left,
    )
    mining_path = out_dir / "round_a_error_slices_and_mining.json"
    mining_path.write_text(
        json.dumps(mining_profile.to_json_dict(label_names), ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # Free Round A model reference (already saved to disk)
    del model_a
    gc.collect()

    # =========================================================================
    # ROUND B: Targeted Hard-Negative Multi-Seed Re-Learning
    # =========================================================================
    round_b_models: List[Tuple[str, SignNetGeo, Dict[str, Any]]] = []
    for idx, (seed, arch) in enumerate(zip(cfg.round_b_seeds, cfg.round_b_architectures)):
        b_name = f"round_b_{arch.replace('signnet_geo_', '')}_s{seed}"
        print(f"[Round B {idx + 1}/{len(cfg.round_b_seeds)}] Training {b_name}...", flush=True)
        m_b, meta_b = train_single_geo_model(
            name=b_name,
            architecture=arch,
            num_classes=num_classes,
            x_tr=x_tr,
            y_tr=y_tr,
            pov_pool=pov_pool,
            x_va=x_va,
            x_va_pov45=x_va_pov45,
            val_suite=val_suite,
            y_va=y_va,
            epochs=cfg.round_b_epochs,
            batch_size=cfg.batch_size,
            repeats_per_epoch=cfg.repeats_per_epoch,
            lr=cfg.round_b_lr,
            weight_decay=cfg.round_b_weight_decay,
            label_smoothing=cfg.round_b_label_smoothing,
            seed=seed,
            hidden_dim=cfg.hidden_dim,
            dropout=cfg.dropout,
            cosine_scale_init=cfg.cosine_scale_init,
            canonicalize_single_left=cfg.canonicalize_single_left,
            lambda_dynamic=cfg.lambda_dynamic,
            lambda_static=cfg.lambda_static,
            lambda_view_consistency=cfg.lambda_view_consistency,
            pov_prob=cfg.pov_prob,
            static_hold_base_prob=cfg.static_hold_base_prob,
            static_hold_error_boost_prob=cfg.static_hold_error_boost_prob,
            left_mirror_prob=cfg.left_mirror_prob,
            scale_aug_range=cfg.scale_aug_range,
            noise_std_range=cfg.noise_std_range,
            fps_drop_prob=cfg.fps_drop_prob,
            hard_negative_gamma=cfg.hard_negative_gamma,
            margin_loss_weight=cfg.margin_loss_weight,
            confusable_margin=cfg.confusable_margin,
            hardest_neg_margin=cfg.hardest_neg_margin,
            embedding_sep_weight=cfg.embedding_sep_weight,
            mining_profile=mining_profile,
            device=device,
        )
        export_b = _export_and_benchmark_candidate(
            model=m_b,
            name=b_name,
            architecture=arch,
            out_dir=out_dir,
            labels_list=label_names,
            labels_vi_map=labels_vi_map,
            parity_sample=parity_sample,
            dtw_matcher=dtw_matcher,
            x_va=x_va,
            x_va_pov45=x_va_pov45,
            y_va=y_va,
            cal_report=meta_b["calibration"],
            cfg=cfg,
            extra_ckpt_fields={"epoch": meta_b["best_epoch"], "config": meta_b["config"], "round": "B"},
        )
        candidates.append(
            {
                "name": b_name,
                "round": "B",
                "architecture": arch,
                "val_selection": meta_b["calibrated_val"],
                "meta": meta_b,
                "export": export_b,
            }
        )
        round_b_models.append((b_name, m_b, meta_b))

    # =========================================================================
    # ROUND C: Multi-Seed Ensemble + Distilled Lightweight Single SignNetGeo
    # =========================================================================
    # Weight ensemble members strictly proportional to positive val_selection joint_score
    raw_scores = np.array([max(1.0, float(m[2]["calibrated_val"]["joint_score"])) for m in round_b_models], dtype=np.float64)
    ens_weights = (raw_scores / np.sum(raw_scores)).tolist()
    ens_members = [m[1] for m in round_b_models]
    ensemble = SignNetGeoEnsemble(ens_members, weights=ens_weights).to("cpu").eval()

    va_ens_obs = _predict_torch_logits(ensemble, x_va, torch.device("cpu"))
    va_ens_pov = _predict_torch_logits(ensemble, x_va_pov45, torch.device("cpu"))
    ens_cal = TemperatureScaler()
    ens_cal_rep = ens_cal.fit(
        np.concatenate([va_ens_obs, va_ens_pov], axis=0),
        np.concatenate([y_va, y_va], axis=0),
    )
    ensemble.set_temperature(ens_cal.temperature)
    ensemble.eval()
    ens_val_eval = evaluate_val_selection_score(ensemble, x_va, x_va_pov45, val_suite, y_va, torch.device("cpu"))

    print("[Round C] Exporting calibrated multi-seed ensemble...", flush=True)
    export_ens = _export_and_benchmark_candidate(
        model=ensemble,
        name="round_c_ensemble",
        architecture="signnet_geo_ensemble",
        out_dir=out_dir,
        labels_list=label_names,
        labels_vi_map=labels_vi_map,
        parity_sample=parity_sample,
        dtw_matcher=dtw_matcher,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        y_va=y_va,
        cal_report=ens_cal_rep,
        cfg=cfg,
        extra_ckpt_fields={
            "round": "C_ensemble",
            "member_names": [m[0] for m in round_b_models],
            "member_weights": [round(w, 4) for w in ens_weights],
            "member_configs": [m[2]["config"] for m in round_b_models],
        },
    )
    candidates.append(
        {
            "name": "round_c_ensemble",
            "round": "C_ensemble",
            "architecture": "signnet_geo_ensemble",
            "val_selection": ens_val_eval,
            "meta": {
                "member_names": [m[0] for m in round_b_models],
                "member_weights": [round(w, 4) for w in ens_weights],
                "calibration": ens_cal_rep,
            },
            "export": export_ens,
        }
    )

    # Distill ensemble into a single lightweight ONNX-compatible SignNetGeo student
    print("[Round C] Distilling ensemble into single lightweight SignNetGeo student...", flush=True)
    student_model, meta_student = train_single_geo_model(
        name="round_c_distilled_single",
        architecture=cfg.distill_architecture,
        num_classes=num_classes,
        x_tr=x_tr,
        y_tr=y_tr,
        pov_pool=pov_pool,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        val_suite=val_suite,
        y_va=y_va,
        epochs=cfg.distill_epochs,
        batch_size=cfg.batch_size,
        repeats_per_epoch=cfg.repeats_per_epoch,
        lr=cfg.distill_lr,
        weight_decay=cfg.distill_weight_decay,
        label_smoothing=cfg.round_b_label_smoothing,
        seed=cfg.distill_seed,
        hidden_dim=cfg.hidden_dim,
        dropout=cfg.dropout,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
        lambda_dynamic=cfg.lambda_dynamic,
        lambda_static=cfg.lambda_static,
        lambda_view_consistency=cfg.lambda_view_consistency,
        pov_prob=cfg.pov_prob,
        static_hold_base_prob=cfg.static_hold_base_prob,
        static_hold_error_boost_prob=cfg.static_hold_error_boost_prob,
        left_mirror_prob=cfg.left_mirror_prob,
        scale_aug_range=cfg.scale_aug_range,
        noise_std_range=cfg.noise_std_range,
        fps_drop_prob=cfg.fps_drop_prob,
        hard_negative_gamma=cfg.hard_negative_gamma,
        margin_loss_weight=cfg.margin_loss_weight,
        confusable_margin=cfg.confusable_margin,
        hardest_neg_margin=cfg.hardest_neg_margin,
        embedding_sep_weight=cfg.embedding_sep_weight,
        mining_profile=mining_profile,
        teacher_model=ensemble,
        distill_temperature=cfg.distill_temperature,
        distill_alpha=cfg.distill_alpha,
        device=device,
    )
    export_student = _export_and_benchmark_candidate(
        model=student_model,
        name="round_c_distilled_single",
        architecture=cfg.distill_architecture,
        out_dir=out_dir,
        labels_list=label_names,
        labels_vi_map=labels_vi_map,
        parity_sample=parity_sample,
        dtw_matcher=dtw_matcher,
        x_va=x_va,
        x_va_pov45=x_va_pov45,
        y_va=y_va,
        cal_report=meta_student["calibration"],
        cfg=cfg,
        extra_ckpt_fields={
            "epoch": meta_student["best_epoch"],
            "config": meta_student["config"],
            "round": "C_distilled",
            "distilled_from": "round_c_ensemble",
        },
    )
    candidates.append(
        {
            "name": "round_c_distilled_single",
            "round": "C_distilled",
            "architecture": cfg.distill_architecture,
            "val_selection": meta_student["calibrated_val"],
            "meta": meta_student,
            "export": export_student,
        }
    )

    del ensemble, student_model, round_b_models, pov_pool
    gc.collect()

    # =========================================================================
    # STRICT VAL-ONLY SELECTION (NEVER looks at test!)
    # =========================================================================
    selected = select_best_candidate_on_val(candidates)
    best_single_pool = [c for c in candidates if c["architecture"] != "signnet_geo_ensemble"]
    best_single = select_best_candidate_on_val(best_single_pool)

    # =========================================================================
    # POST-SELECTION FROZEN TEST EVALUATION + DELTAS + ROOT-CAUSE ANALYSIS
    # =========================================================================
    q5_test_suite = build_q5_perturbation_suite(x_te, seed=2026)

    round_a_cand = candidates[0]
    eval_round_a = _evaluate_onnx_full(
        onnx_path=Path(round_a_cand["export"]["int8_path"]),
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60, y_te=y_te,
        label_names=label_names,
        q5_test_suite=q5_test_suite,
    )

    eval_winner = _evaluate_onnx_full(
        onnx_path=Path(selected["export"]["int8_path"]),
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60, y_te=y_te,
        label_names=label_names,
        q5_test_suite=q5_test_suite,
    )

    winner_fusion = WeightedDtwOnnxFusion(params=FusionParams(**selected["export"]["fusion_params"]))
    eval_winner_hybrid = _evaluate_onnx_full(
        onnx_path=Path(selected["export"]["int8_path"]),
        x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
        x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60, y_te=y_te,
        label_names=label_names,
        q5_test_suite=q5_test_suite,
        dtw_matcher=dtw_matcher,
        fusion=winner_fusion,
    )

    # Also evaluate current public baseline INT8 if present (read-only!) for clean Before vs Retrain_168 table
    public_baseline_eval: Optional[Dict[str, Any]] = None
    base_int8_p = _resolve(cfg.baseline_int8_onnx)
    if base_int8_p is not None and base_int8_p.exists():
        public_baseline_eval = _evaluate_onnx_full(
            onnx_path=base_int8_p,
            x_va=x_va, x_va_pov45=x_va_pov45, y_va=y_va,
            x_te=x_te, x_te_pov45=x_te_pov45, x_te_pov30=x_te_pov30, x_te_pov60=x_te_pov60, y_te=y_te,
            label_names=label_names,
            q5_test_suite=q5_test_suite,
        )

    # Confusion matrix deltas (Round A vs Winner on val & test, plus Public Baseline vs Winner if available)
    cm_deltas: Dict[str, Any] = {
        "round_a_vs_winner_val_observer": compute_confusion_matrix_delta(
            eval_round_a["confusion_matrix_val_observer"],
            eval_winner["confusion_matrix_val_observer"],
        ),
        "round_a_vs_winner_test_observer": compute_confusion_matrix_delta(
            eval_round_a["confusion_matrix_test_observer"],
            eval_winner["confusion_matrix_test_observer"],
        ),
        "round_a_vs_winner_test_pov45": compute_confusion_matrix_delta(
            eval_round_a["confusion_matrix_test_pov45"],
            eval_winner["confusion_matrix_test_pov45"],
        ),
    }
    if public_baseline_eval is not None:
        cm_deltas["public_baseline_vs_winner_test_observer"] = compute_confusion_matrix_delta(
            public_baseline_eval["confusion_matrix_test_observer"],
            eval_winner["confusion_matrix_test_observer"],
        )
        cm_deltas["public_baseline_vs_winner_test_pov45"] = compute_confusion_matrix_delta(
            public_baseline_eval["confusion_matrix_test_pov45"],
            eval_winner["confusion_matrix_test_pov45"],
        )

    cm_delta_path = out_dir / "confusion_matrix_deltas.json"
    cm_delta_path.write_text(json.dumps(cm_deltas, ensure_ascii=False, indent=2), encoding="utf-8")

    # Per-class <90% root-cause analysis
    root_causes = analyze_sub90_root_causes(
        metadata=splits["meta"],
        y_tr=y_tr,
        s_tr=s_tr,
        per_class_val_obs=eval_winner["confusion_matrix_val_observer"]["per_class"],
        per_class_test_obs=eval_winner["confusion_matrix_test_observer"]["per_class"],
        per_class_test_pov=eval_winner["confusion_matrix_test_pov45"]["per_class"],
        cm_test_obs=eval_winner["confusion_matrix_test_observer"],
        train_proto_neighbors=mining_profile.train_prototype_max_neighbor_cos,
        min_signers_required=3,
        target_accuracy_pct=90.0,
    )
    rc_path = out_dir / "per_class_sub90_root_cause.json"
    rc_path.write_text(json.dumps(root_causes, ensure_ascii=False, indent=2), encoding="utf-8")

    # Verify frozen val/test files were NOT modified during the run
    assert _sha256_file(val_npz) == integrity["val_sha256"], "Frozen val split checksum changed!"
    assert _sha256_file(test_npz) == integrity["test_sha256"], "Frozen test split checksum changed!"

    def _compact_metrics(ev: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "val_observer_top1": ev["val_observer"]["top1_accuracy"],
            "val_observer_top5": ev["val_observer"]["top5_accuracy"],
            "val_pov45_top1": ev["val_pov45"]["top1_accuracy"],
            "test_observer_top1": ev["test_observer"]["top1_accuracy"],
            "test_observer_top5": ev["test_observer"]["top5_accuracy"],
            "test_pov45_top1": ev["test_pov45"]["top1_accuracy"],
            "test_pov45_top5": ev["test_pov45"]["top5_accuracy"],
            "test_pov30_top1": ev["test_pov30"]["top1_accuracy"],
            "test_pov60_top1": ev["test_pov60"]["top1_accuracy"],
            "invariance_summary": ev["invariance_summary"],
        }

    val_ranking = [
        {
            "name": c["name"],
            "round": c["round"],
            "architecture": c["architecture"],
            "val_joint_score": c["val_selection"]["joint_score"],
            "val_observer_top1": c["val_selection"]["val_observer"]["top1_accuracy"],
            "val_pov45_top1": c["val_selection"]["val_pov45"]["top1_accuracy"],
            "val_static_top1": c["val_selection"]["val_static_pose"]["top1_accuracy"],
            "val_mirror_top1": c["val_selection"]["val_left_mirror"]["top1_accuracy"],
            "val_scale_mean_top1": c["val_selection"]["val_scale_mean_top1"],
            "int8_size_mb": c["export"]["hardware_gate"]["int8_size_mb"],
            "int8_latency_ms": c["export"]["hardware_gate"]["int8_cpu_latency_mean_ms"],
            "int8_cosine": c["export"]["hardware_gate"]["fp32_vs_int8_cosine"],
            "hardware_passed": c["export"]["hardware_gate"]["passed"],
            "checkpoint_path": c["export"]["checkpoint_path"],
            "int8_path": c["export"]["int8_path"],
            "fp32_path": c["export"]["fp32_path"],
            "manifest_path": c["export"]["manifest_path"],
        }
        for c in sorted(candidates, key=lambda x: -float(x["val_selection"]["joint_score"]))
    ]

    summary: Dict[str, Any] = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "experiment_name": cfg.experiment_name,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "protocol": "strict_signer_and_video_disjoint_val_only_selection",
        "integrity": integrity,
        "dataset_summary": {
            "num_classes": num_classes,
            "train_samples": int(len(y_tr)),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
            "train_signers_count": len(set(s_tr.tolist())),
        },
        "audit_report_used": str(audit_path) if audit_path else None,
        "mining_summary": {
            "confusable_pairs_count": len(mining_profile.confusable_pairs),
            "static_error_classes_count": len(mining_profile.static_error_classes),
            "artifact_path": str(mining_path),
        },
        "val_ranking": val_ranking,
        "selected_candidate": {
            "name": selected["name"],
            "round": selected["round"],
            "architecture": selected["architecture"],
            "val_joint_score": selected["val_selection"]["joint_score"],
            "checkpoint_path": selected["export"]["checkpoint_path"],
            "fp32_path": selected["export"]["fp32_path"],
            "int8_path": selected["export"]["int8_path"],
            "manifest_path": selected["export"]["manifest_path"],
            "fusion_params": selected["export"]["fusion_params"],
            "hardware_gate": selected["export"]["hardware_gate"],
        },
        "best_single_candidate": {
            "name": best_single["name"],
            "round": best_single["round"],
            "val_joint_score": best_single["val_selection"]["joint_score"],
            "checkpoint_path": best_single["export"]["checkpoint_path"],
            "fp32_path": best_single["export"]["fp32_path"],
            "int8_path": best_single["export"]["int8_path"],
            "manifest_path": best_single["export"]["manifest_path"],
            "hardware_gate": best_single["export"]["hardware_gate"],
        },
        "metrics_comparison": {
            "public_baseline_int8": _compact_metrics(public_baseline_eval) if public_baseline_eval else None,
            "round_a_baseline_int8": _compact_metrics(eval_round_a),
            "retrain_168_selected_int8": _compact_metrics(eval_winner),
            "retrain_168_selected_hybrid_dtw_onnx": {
                "fusion_params": selected["export"]["fusion_params"],
                **_compact_metrics(eval_winner_hybrid),
            },
        },
        "confusion_matrix_deltas_path": str(cm_delta_path),
        "per_class_sub90_root_cause_path": str(rc_path),
        "root_cause_summary": {
            "sub90_total_count": root_causes["sub90_total_count"],
            "root_cause_counts": root_causes["root_cause_counts"],
            "official_q5_blocked_by_data": root_causes["official_q5_blocked_by_data"],
        },
    }
    summary_path = out_dir / "retrain_168_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Tier-3 Iterative Hard-Negative Re-Learning Pipeline (Round A -> B -> C)"
    )
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/retrain_168")
    parser.add_argument("--epochs-a", type=int, default=80)
    parser.add_argument("--epochs-b", type=int, default=95)
    parser.add_argument("--epochs-c", type=int, default=95)
    parser.add_argument("--cpu-threads", type=int, default=14)
    parser.add_argument("--repeats", type=int, default=10)
    args = parser.parse_args(argv)

    cfg = RetrainHardNegConfig(
        output_dir=args.output_dir,
        round_a_epochs=args.epochs_a,
        round_b_epochs=args.epochs_b,
        distill_epochs=args.epochs_c,
        cpu_threads=args.cpu_threads,
        repeats_per_epoch=args.repeats,
    )
    summary = run_iterative_retrain_168(cfg, project_root=Path(args.project_root))
    print(json.dumps(summary["metrics_comparison"], ensure_ascii=False, indent=2))
    print(
        f"Selected: {summary['selected_candidate']['name']} | "
        f"ckpt={summary['selected_candidate']['checkpoint_path']} | "
        f"BLOCKED_BY_DATA={summary['root_cause_summary']['official_q5_blocked_by_data']['blocked_by_data_count']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
