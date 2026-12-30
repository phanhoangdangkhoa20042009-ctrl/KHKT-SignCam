"""
Experiment exp_3 — Calibrated Hybrid Multi-View Fusion (Stage s05_train).

Combines FOUR complementary recognition streams calibrated & weighted STRICTLY on frozen `val`
(0 test leakage, 0 blind-holdout leakage) to maximize unseen-signer accuracy AND >=95% cross-angle
stability (<=5% disagreement at ±10° / ±20°) across Front 0°, ±10°, ±20°, ±30°, OV5647 POV45,
Pose Variance 10–20%, Static Pose-Only, Left-Hand Mirror, and Scale 0.5x–2.0x:

  Stream 1 (Neural Backbone + Multi-View Embedding Prototype):
    - Multi-scale Residual TCN + SO(3) 3D Pairwise Hand Distance + Differentiable Geometry Extractor
    - Trained with Cross-Signer + Cross-Angle Pairing, Multi-View SupCon, and Symmetric KL Consistency
    - Emits calibrated neural `logits` AND L2-normalized `embedding` matched against train-only
      multi-view neural prototypes (`front_yaw`, `pov45`, `static_hold`) via smooth LogSumExp.

  Stream 2 (Biomechanical Geometry-92 + SO(3) Multi-View Cosine Prototype):
    - Non-parametric uncentered cosine matcher (preserving exact 0.0 for absent hands!) over
      rotation-/scale-invariant finger flexion, finger spread, palm basis, inter-hand geometry,
      and 56-dim SO(3) 3D pairwise hand distances.
    - Evaluated both natively inside the ONNX graph (`DifferentiableBioProtoHead`) AND via exact
      Stage-02 Geometry-92 (`s02_geometry/geometry_extractor.py`) in the full Python fusion engine.

  Stream 3 (Weighted Multi-View Banded DTW):
    - Exact vectorized Sakoe-Chiba banded DTW (`band_ratio=0.25`) over weighted Geometry-92 +
      SO(3) temporal sequences against train-only multi-view templates.
    - Paired with an ONNX opset-14 differentiable 4-phase banded (±1 phase shift) SO(3) temporal
      alignment layer baked directly into the exported ONNX FP32/INT8 graph.

  Stream 4 (Dedicated Static Pose-Only Head):
    - Neural Static Pose-Only branch + Geometry-84 median-hold static prototype cosine matcher,
      adaptively boosted by a smooth motion-energy gate whenever input motion is near zero.

CPU Thermal Relief & Virtual-Memory Offload:
  - Applies `set_low_cpu_impact(max_threads=3)` (`BELOW_NORMAL_PRIORITY_CLASS`, `OMP_NUM_THREADS=1`).
  - Loads pre-computed 0°/±10°/±20°/±30°/POV45 tensors directly from `mmap_feature_cache.py`
    (`np.load(..., mmap_mode="r")`) when available, avoiding repeated CPU 3D rotation recomputation.

Strict Ownership & Guardrails:
  - Writes ONLY under `data/pipeline/experiments/sweep_exp_3/` (NEVER touches `public/models/` or
    `models/model_registry.json`).
  - Selects checkpoints, stream temperatures, and fusion weights STRICTLY on frozen `val`.
"""

from __future__ import annotations

import argparse
import copy
import gc
import hashlib
import json
import os
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import DataLoader, Dataset

from src.khkt_signcam.data.pov_projection import (
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    simulate_fps_drop_and_repeat,
)
from src.khkt_signcam.ml.finetune_online_vsl import _compute_metrics_from_logits
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    extract_geometry_from_observer_162,
)
from src.khkt_signcam.pipeline.s02_geometry.mmap_feature_cache import (
    DEFAULT_MULTIVIEW_NAMES,
    load_multiview_mmap_cache,
    set_low_cpu_impact,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    rotate_observer_162_camera_3d,
)
from src.khkt_signcam.pipeline.s05_train.dataset import (
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import (
    TemperatureScaler,
    softmax_np,
)
from src.khkt_signcam.pipeline.s05_train.geometry_features import (
    extract_geometry_features_np,
)
from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
    OpenVocabSignNetGeo,
    SO3RotationInvariantHandBlock,
    _focal_ce,
    _multi_view_supcon_loss,
    _update_ema,
    compute_train_neural_prototypes,
    export_open_vocab_onnx_bundle,
    load_open_vocab_dataset,
    precompute_multi_angle_train_bank,
)
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_confusion_matrix_report,
    compute_prediction_agreement,
    enrich_metrics_with_ece,
)
from src.khkt_signcam.pipeline.s06_eval_gates.multi_angle_eval import (
    build_multi_angle_stress_pack,
)

# 4 overlapping temporal phases covering 35 frames for ONNX-native banded Soft-DTW alignment
TEMPORAL_PHASES: Tuple[Tuple[int, int], ...] = (
    (0, 10),
    (8, 18),
    (17, 27),
    (25, 35),
)
TEMPORAL_PHASE_WEIGHTS: Tuple[float, ...] = (0.18, 0.32, 0.32, 0.18)


def _build_geo92_weights() -> np.ndarray:
    """Biomechanical Geometry-92 channel weights favoring SO(3)-invariant finger/inter-hand angles."""
    w = np.ones(84, dtype=np.float32)
    for base in (0, 39):
        w[base + 0 : base + 9] = 0.65    # wrist rel chest/chin/shoulder
        w[base + 9 : base + 24] = 1.65   # 15 finger flexion angles (100% SO(3) invariant!)
        w[base + 24 : base + 28] = 1.45  # 4 finger spread angles (100% SO(3) invariant!)
        w[base + 28 : base + 31] = 0.75  # unit palm normal
        w[base + 31 : base + 34] = 0.45  # wrist Euler RPY
        w[base + 34 : base + 38] = 0.55  # wrist quaternion
        w[base + 38] = 0.90              # hand presence flag
    w[78:81] = 0.70  # inter-hand delta xyz
    w[81] = 1.35     # inter-wrist distance (SO(3) invariant!)
    w[82] = 1.25     # palm normal dot product (SO(3) invariant!)
    w[83] = 1.00     # both hands present
    return w


GEO92_CHANNEL_WEIGHTS = _build_geo92_weights()


@dataclass(frozen=True)
class Exp3HybridConfig:
    """Immutable JSON-serializable configuration for Experiment exp_3 Hybrid Multi-View Fusion."""

    experiment_name: str = "exp_3_hybrid_fusion"
    train_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_train.npz"
    val_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_val.npz"
    test_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_test.npz"
    metadata_json: str = "data/pipeline/open_vocab_500/open_vocab_500_metadata.json"
    mmap_cache_dir: str = "data/pipeline/open_vocab_500/mmap_cache"
    blind_holdout_json: str = "data/pipeline/backtest_blind/blind_holdout_ids.json"
    output_dir: str = "data/pipeline/experiments/sweep_exp_3"

    # Backbone architecture
    input_dim: int = 162
    seq_len: int = 35
    hidden_dim: int = 96
    dropout: float = 0.28
    cosine_scale_init: float = 14.0
    arcface_margin: float = 0.14
    canonicalize_single_left: bool = True

    # Training schedule (Thermal-safe: BelowNormal priority, 3 threads, num_workers=0)
    epochs: int = 65
    batch_size: int = 48
    samples_per_class_per_epoch: int = 2
    benchmark36_boost: int = 8
    lr: float = 1.5e-3
    weight_decay: float = 2.5e-2
    label_smoothing: float = 0.08
    focal_gamma: float = 1.20
    seed: int = 303

    # Multi-task & cross-signer / cross-angle loss weights
    lambda_dynamic: float = 0.35
    lambda_static: float = 0.65
    lambda_coarse: float = 0.25
    lambda_bench36: float = 0.90
    lambda_view_consistency: float = 0.80
    lambda_logit_consistency: float = 0.65
    lambda_supcon: float = 0.25
    supcon_temperature: float = 0.14

    # Multi-angle & variance augmentation
    cross_signer_pair_prob: float = 0.55
    static_hold_prob: float = 0.28
    left_mirror_prob: float = 0.40
    scale_aug_range: Tuple[float, float] = (0.52, 1.92)
    noise_std_range: Tuple[float, float] = (0.015, 0.14)
    fps_drop_prob: float = 0.40

    # DTW & Hybrid Fusion settings
    dtw_steps: int = 15
    dtw_band_ratio: float = 0.25
    dtw_scale: float = 14.0
    proto_lse_beta: float = 8.0
    fusion_prior_reg: float = 12.0

    # Hardware & ONNX gates
    cpu_threads: int = 3
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    backbone_ckpt: Optional[str] = None
    tags: Tuple[str, ...] = field(
        default_factory=lambda: ("exp_3", "hybrid_fusion", "geo92", "dtw", "static_head", "multi_angle_pm10_20_30")
    )

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d["scale_aug_range"] = list(self.scale_aug_range)
        d["noise_std_range"] = list(self.noise_std_range)
        d["tags"] = list(self.tags)
        return d

    def config_hash(self) -> str:
        return hashlib.sha256(json.dumps(self.to_dict(), sort_keys=True).encode("utf-8")).hexdigest()[:12]

    def save_json(self, path: Path) -> Path:
        out = Path(path)
        out.parent.mkdir(parents=True, exist_ok=True)
        payload = self.to_dict()
        payload["config_hash"] = self.config_hash()
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return out


# =============================================================================
# 1. MULTI-VIEW 14-VIEW STRESS PACK (INCLUDING EXPLICIT ±10° & ±20°) & MMAP LOADER
# =============================================================================


def build_14view_multi_angle_stress_pack(seqs: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """
    Build deterministic 14-view stress pack extending `multi_angle_eval.py`'s 12 views with
    explicit `yaw_p10` (+10°) and `yaw_m10` (-10°) views for Section B Q1/Q2 verification.
    """
    base_pack = build_multi_angle_stress_pack(seqs, seed=seed)
    arr = np.asarray(seqs, dtype=np.float32)
    yaw_p10 = np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=10.0) for i in range(len(arr))], axis=0)
    yaw_m10 = np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-10.0) for i in range(len(arr))], axis=0)

    ordered: Dict[str, np.ndarray] = {"front_0deg": base_pack["front_0deg"], "yaw_p10": yaw_p10, "yaw_m10": yaw_m10}
    for k, v in base_pack.items():
        if k != "front_0deg":
            ordered[k] = v
    return ordered


def load_or_build_angle_bank(
    train_npz: Path,
    mmap_cache_dir: Optional[Path],
    x_tr: np.ndarray,
    tr_pov45: np.ndarray,
    cpu_threads: int = 3,
) -> Tuple[Dict[str, np.ndarray], Optional[Any], Dict[str, Any]]:
    """
    Prefer zero-CPU-cost OS memory-mapped multi-view cache (`mmap_feature_cache.py`) when present
    and SHA-256 valid for `train_npz`; otherwise build/fallback cleanly including `±10°`, `±20°`, `±30°`, `POV45`.
    """
    if mmap_cache_dir is not None and (mmap_cache_dir / "manifest.json").is_file():
        try:
            cache = load_multiview_mmap_cache(
                mmap_cache_dir,
                npz_path=train_npz,
                views=DEFAULT_MULTIVIEW_NAMES,
                auto_rebuild=False,
                verify_finite=True,
                apply_low_cpu=True,
                max_threads=cpu_threads,
            )
            bank = {v: cache[v]["sequences"] for v in cache.view_names}
            info = {
                "mmap_cache_used": True,
                "cache_dir": str(mmap_cache_dir),
                "views": list(cache.view_names),
                "total_mb": cache.manifest.get("total_mb"),
                "source_sha256": cache.manifest.get("source_sha256"),
            }
            return bank, cache, info
        except Exception as exc:
            print(f"[exp_3] mmap_cache unavailable/stale ({exc}); falling back to in-memory 3D bank...", flush=True)

    bank = precompute_multi_angle_train_bank(x_tr, tr_pov45)
    for name, deg in (("yaw_p10", 10.0), ("yaw_m10", -10.0)):
        arr = np.empty_like(x_tr, dtype=np.float32)
        for i in range(len(x_tr)):
            arr[i] = rotate_observer_162_camera_3d(x_tr[i], yaw_deg=deg)
        bank[name] = arr
    return bank, None, {"mmap_cache_used": False, "views": list(bank.keys())}


# =============================================================================
# 2. CROSS-SIGNER + CROSS-ANGLE MULTI-VIEW DATASET
# =============================================================================


class CrossSignerMultiAngleDataset(Dataset):
    """
    Class-balanced & signer-balanced dual-view dataset:
    - When a class has >=2 independent signers in `train`, pairs Signer A (View 1) with Signer B (View 2)
      with probability `cross_signer_pair_prob`, forcing cross-signer AND cross-angle invariance
      (`0° <-> ±10° / ±20° / ±30° / POV45`).
    """

    def __init__(
        self,
        angle_bank: Dict[str, np.ndarray],
        labels: np.ndarray,
        class_to_coarse: np.ndarray,
        signer_ids: np.ndarray,
        samples_per_class_per_epoch: int = 2,
        benchmark36_boost: int = 8,
        cross_signer_pair_prob: float = 0.55,
        static_hold_prob: float = 0.28,
        left_mirror_prob: float = 0.40,
        scale_aug_range: Tuple[float, float] = (0.52, 1.92),
        noise_std_range: Tuple[float, float] = (0.015, 0.14),
        fps_drop_prob: float = 0.40,
        seed: int = 303,
    ) -> None:
        self.angle_bank = angle_bank
        self.view_keys = list(angle_bank.keys())
        self.labels = labels.astype(np.int64, copy=False)
        self.class_to_coarse = class_to_coarse.astype(np.int64, copy=False)
        self.cross_signer_pair_prob = float(cross_signer_pair_prob)
        self.static_hold_prob = float(static_hold_prob)
        self.left_mirror_prob = float(left_mirror_prob)
        self.scale_aug_range = (float(scale_aug_range[0]), float(scale_aug_range[1]))
        self.noise_std_range = (float(noise_std_range[0]), float(noise_std_range[1]))
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_signer_buckets: Dict[int, List[List[int]]] = {}
        for c in self._unique_classes:
            idxs = np.where(self.labels == c)[0].tolist()
            by_s: Dict[str, List[int]] = {}
            for i in idxs:
                by_s.setdefault(str(signer_ids[i]), []).append(i)
            self._class_signer_buckets[c] = list(by_s.values())

        schedule: List[int] = []
        for c in self._unique_classes:
            reps = max(1, int(samples_per_class_per_epoch))
            if c < 36 and benchmark36_boost > 1:
                reps = max(reps, int(benchmark36_boost))
            schedule.extend([c] * reps)
        self._schedule = schedule

    def __len__(self) -> int:
        return len(self._schedule)

    def _augment_seq(self, base: np.ndarray, force_static: bool = False) -> np.ndarray:
        x = np.array(base, dtype=np.float32, copy=True)
        if force_static or (self.rng.random() < self.static_hold_prob):
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.015)
        elif self.rng.random() < 0.80:
            x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.74, 1.28), max_shift=3)

        if self.rng.random() < self.left_mirror_prob:
            x = mirror_sequence_left_right(x)

        if self.rng.random() < 0.55:
            s = float(self.rng.uniform(self.scale_aug_range[0], self.scale_aug_range[1]))
            x = scale_sequence_coords(x, s)

        if self.rng.random() < 0.88:
            std = float(self.rng.uniform(self.noise_std_range[0], self.noise_std_range[1]))
            x = apply_feature_aware_jitter(
                x,
                self.rng,
                coord_jitter_std=std,
                arm_shift_std=min(0.045, std * 0.70),
                scale_range=(0.86, 1.14),
            )

        if self.rng.random() < self.fps_drop_prob:
            x = simulate_fps_drop_and_repeat(x, self.rng)

        return np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        cls_id = self._schedule[idx]
        buckets = self._class_signer_buckets[cls_id]
        b1_idx = int(self.rng.integers(0, len(buckets))) if len(buckets) > 1 else 0
        sb1 = buckets[b1_idx]
        s_idx_1 = sb1[int(self.rng.integers(0, len(sb1)))] if len(sb1) > 1 else sb1[0]

        if len(buckets) > 1 and self.rng.random() < self.cross_signer_pair_prob:
            b2_idx = (b1_idx + int(self.rng.integers(1, len(buckets)))) % len(buckets)
            sb2 = buckets[b2_idx]
            s_idx_2 = sb2[int(self.rng.integers(0, len(sb2)))] if len(sb2) > 1 else sb2[0]
        else:
            s_idx_2 = s_idx_1

        yaw_views = [
            k for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")
            if k in self.angle_bank
        ]
        pov_views = [k for k in ("pov45", "pov35", "pov55") if k in self.angle_bank]
        r_view = self.rng.random()
        if "front_0" in self.angle_bank and pov_views and r_view < 0.42:
            # Explicit 42% Front 0° <-> OV5647 POV45 pairing so POV45 parity stays rock-solid
            v1 = self.angle_bank["front_0"][s_idx_1]
            v2 = self.angle_bank[pov_views[int(self.rng.integers(0, len(pov_views)))]][s_idx_2]
        elif "front_0" in self.angle_bank and yaw_views and r_view < 0.84:
            # 42% Front 0° <-> Yaw ±10°/±20°/±30° pairing for <=5% cross-angle disagreement
            v1 = self.angle_bank["front_0"][s_idx_1]
            v2 = self.angle_bank[yaw_views[int(self.rng.integers(0, len(yaw_views)))]][s_idx_2]
        else:
            k1 = int(self.rng.integers(0, len(self.view_keys)))
            k2 = (k1 + int(self.rng.integers(1, max(2, len(self.view_keys))))) % len(self.view_keys)
            v1 = self.angle_bank[self.view_keys[k1]][s_idx_1]
            v2 = self.angle_bank[self.view_keys[k2]][s_idx_2]

        x_pri = self._augment_seq(v1, force_static=False)
        x_comp = self._augment_seq(v2, force_static=(self.rng.random() < 0.22))
        coarse_id = int(self.class_to_coarse[cls_id])

        return (
            torch.from_numpy(x_pri).float(),
            torch.from_numpy(x_comp).float(),
            torch.tensor(cls_id, dtype=torch.long),
            torch.tensor(coarse_id, dtype=torch.long),
        )


# =============================================================================
# 3. SINGLE-PASS ONNX-NATIVE HYBRID MULTI-VIEW FUSION MODULE (4 STREAMS IN 1 GRAPH)
# =============================================================================


def _extract_onnx_bio_descriptors(
    geo_out: Dict[str, torch.Tensor],
    so3_d: torch.Tensor,
) -> Tuple[torch.Tensor, torch.Tensor]:
    """
    Build two pure non-parametric uncentered biomechanical streams (preserving exact 0.0 on absent hands!):
      1) `bio_so3_frame` (B, T, 112): 100% SO(3) rotation-, scale-, handedness-invariant handshape.
      2) `bio_spatial_frame` (B, T, 35): palm basis (12) + arm anchors/angles (18) + inter-hand (5).
    """
    sf = geo_out["static_feats"]  # (B, T, 157)
    l_inv = torch.cat([sf[:, :, 0:19], sf[:, :, 25:34]], dim=-1)    # (B, T, 28)
    r_inv = torch.cat([sf[:, :, 65:84], sf[:, :, 90:99]], dim=-1)   # (B, T, 28)
    bio_so3_frame = torch.cat([l_inv * 1.4, r_inv * 1.4, so3_d * 1.2], dim=-1)  # (B, T, 112)

    l_palm = sf[:, :, 19:25]
    r_palm = sf[:, :, 84:90]
    l_arm = torch.cat([sf[:, :, 130:131], sf[:, :, 133:141]], dim=-1)  # (B, T, 9)
    r_arm = torch.cat([sf[:, :, 141:142], sf[:, :, 144:152]], dim=-1)  # (B, T, 9)
    inter = sf[:, :, 152:157]  # (B, T, 5)
    bio_spatial_frame = torch.cat([l_palm, r_palm, l_arm, r_arm, inter], dim=-1) * 0.70  # (B, T, 35)
    return bio_so3_frame, bio_spatial_frame


def _pool_active_mean(seq: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
    denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
    return torch.sum(seq * active_mask, dim=1) / denom


def _pool_temporal_phases_so3(so3_d: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
    """Pool 56-dim SO(3) pairwise hand distances into 4 overlapping temporal phases (B, 4, 56)."""
    phases = []
    for s_idx, e_idx in TEMPORAL_PHASES:
        seg = so3_d[:, s_idx:e_idx, :]
        m = active_mask[:, s_idx:e_idx, :]
        denom = torch.clamp(torch.sum(m, dim=1), min=1.0)
        p = torch.sum(seg * m, dim=1) / denom
        phases.append(F.normalize(p, p=2.0, dim=-1, eps=1e-6))
    return torch.stack(phases, dim=1)  # (B, 4, 56)


def _smooth_lse_views(views: Sequence[torch.Tensor], beta: float = 8.0) -> torch.Tensor:
    """Smooth LogSumExp aggregation across multi-view cosine similarities (ONNX opset-14 safe)."""
    stacked = torch.stack(list(views), dim=0)  # (V, B, C)
    v_max = torch.max(stacked, dim=0).values
    b = float(beta)
    shifted = (stacked - v_max.unsqueeze(0)) * b
    lse = v_max + torch.log(torch.mean(torch.exp(shifted), dim=0) + 1e-8) / b
    return lse


class OnnxHybridMultiViewFusionModule(nn.Module):
    """
    Self-contained ONNX opset-14 Hybrid Multi-View Fusion model combining ALL 4 streams
    in a SINGLE shared `geo(x)` + `so3(x)` forward pass (zero duplicate feature extraction!):
      1) Neural Backbone Logits + Smooth LogSumExp Multi-View Neural Prototypes (`front_yaw`, `pov45`, `static`)
      2) Uncentered Non-Parametric Biomechanical SO(3) + Smooth LogSumExp Multi-View Spatial Prototypes
      3) Banded (±1 phase shift) 4-Phase SO(3) Temporal Alignment (ONNX-native Soft-DTW)
      4) Dedicated Static Pose-Only Head with motion-energy adaptive gating

    ONNX Signature:
      Input:   `landmarks` (B, 35, 162) float32
      Outputs: `logits` (B, out_classes) float32, `embedding` (B, hidden_dim) float32
    """

    def __init__(
        self,
        base_model: OpenVocabSignNetGeo,
        emb_proto_front: np.ndarray,      # (C_out, H)
        emb_proto_pov: np.ndarray,        # (C_out, H)
        emb_proto_static: np.ndarray,     # (C_out, H)
        bio_so3_proto: np.ndarray,        # (C_out, 112)
        bio_spatial_front: np.ndarray,    # (C_out, 35)
        bio_spatial_pov: np.ndarray,      # (C_out, 35)
        phase_so3_proto: np.ndarray,      # (C_out, 4, 56)
        out_classes: Optional[int] = None,
        lse_beta: float = 8.0,
    ) -> None:
        super().__init__()
        self.base = copy.deepcopy(base_model).to("cpu").eval()
        self.base.set_temperature(1.0)
        self.seq_len = int(self.base.seq_len)
        self.input_dim = int(self.base.input_dim)
        self.hidden_dim = int(self.base.hidden_dim)
        self.num_classes = int(out_classes if out_classes is not None else self.base.num_classes)
        self.lse_beta = float(lse_beta)

        c = self.num_classes
        self.register_buffer("emb_proto_front", torch.from_numpy(emb_proto_front[:c].astype(np.float32)))
        self.register_buffer("emb_proto_pov", torch.from_numpy(emb_proto_pov[:c].astype(np.float32)))
        self.register_buffer("emb_proto_static", torch.from_numpy(emb_proto_static[:c].astype(np.float32)))
        self.register_buffer("bio_so3_proto", torch.from_numpy(bio_so3_proto[:c].astype(np.float32)))
        self.register_buffer("bio_spatial_front", torch.from_numpy(bio_spatial_front[:c].astype(np.float32)))
        self.register_buffer("bio_spatial_pov", torch.from_numpy(bio_spatial_pov[:c].astype(np.float32)))
        p_t = np.transpose(phase_so3_proto[:c].astype(np.float32), (1, 2, 0)).copy()
        self.register_buffer("phase_so3_proto_t", torch.from_numpy(p_t))

        self.register_buffer("stream_temps", torch.tensor([1.0, 1.0, 1.0, 1.0, 1.0], dtype=torch.float32))
        self.register_buffer("stream_weights", torch.tensor([0.45, 0.20, 0.12, 0.10, 0.13], dtype=torch.float32))
        self.register_buffer("static_gate_boost", torch.tensor(0.15, dtype=torch.float32))
        self.register_buffer("global_temp", torch.tensor(1.0, dtype=torch.float32))
        self.register_buffer("proto_scale", torch.tensor(14.0, dtype=torch.float32))
        self.fusion_mode: str = "prob_mix"

    def set_fusion_params(
        self,
        stream_temps: Sequence[float],
        stream_weights: Sequence[float],
        static_gate_boost: float,
        global_temp: float = 1.0,
        fusion_mode: str = "prob_mix",
    ) -> None:
        self.stream_temps.copy_(torch.tensor([max(0.05, float(t)) for t in stream_temps], dtype=torch.float32))
        w = np.maximum(np.asarray(stream_weights, dtype=np.float32), 0.0)
        w = w / max(float(w.sum()), 1e-8)
        self.stream_weights.copy_(torch.from_numpy(w))
        self.static_gate_boost.fill_(float(np.clip(static_gate_boost, 0.0, 0.45)))
        self.global_temp.fill_(max(0.05, float(global_temp)))
        self.fusion_mode = str(fusion_mode)

    def _run_base_single_pass(
        self,
        g: Dict[str, torch.Tensor],
        so3_d: torch.Tensor,
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        b = self.base
        active_mask = g["active_mask"]
        motion_energy = g["motion_energy"]

        static_in = torch.cat([g["static_feats"], so3_d], dim=-1)
        dyn_in = torch.cat([g["dynamic_feats"], so3_d], dim=-1)

        hs = b.static_encoder(static_in)
        s_attn = torch.softmax(b.static_attn(hs) + (active_mask - 1.0) * 1e4, dim=1)
        static_raw_emb = torch.sum(hs * s_attn, dim=1)
        static_logits = b.static_head(static_raw_emb)

        hd = b.dyn_proj(b.dyn_in_norm(dyn_in))
        hd_t = hd.transpose(1, 2)
        for blk in b.tcn_blocks:
            hd_t = blk(hd_t)
        hd = hd_t.transpose(1, 2)

        d_attn = torch.softmax(b.dyn_attn(hd) + (active_mask - 1.0) * 1e4, dim=1)
        pooled_attn = torch.sum(hd * d_attn, dim=1)
        denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        pooled_mean = torch.sum(hd * active_mask, dim=1) / denom
        dyn_raw_emb = b.dyn_embed(b.dyn_out_norm(torch.cat([pooled_attn, pooled_mean], dim=-1)))
        dyn_logits = b.dyn_head(dyn_raw_emb)

        raw_gate = torch.sigmoid(b.gate_mlp(motion_energy))
        motion_factor = torch.clamp(motion_energy / (motion_energy + 0.015), 0.0, 1.0)
        dyn_weight = 0.15 + 0.70 * raw_gate * motion_factor

        fused_logits = (dyn_weight * dyn_logits + (1.0 - dyn_weight) * static_logits) / b.logit_temperature
        dyn_norm = F.normalize(dyn_raw_emb, p=2.0, dim=-1, eps=1e-6)
        stat_norm = F.normalize(static_raw_emb, p=2.0, dim=-1, eps=1e-6)
        fused_emb = F.normalize(dyn_weight * dyn_norm + (1.0 - dyn_weight) * stat_norm, p=2.0, dim=-1, eps=1e-6)
        return fused_logits, static_logits, fused_emb

    def compute_streams(self, x: torch.Tensor) -> Dict[str, torch.Tensor]:
        c = self.num_classes
        g = self.base.geo(x)
        so3_d = self.base.so3(x)
        active_mask = g["active_mask"]
        motion_energy = g["motion_energy"]

        base_logits, base_static_logits, emb = self._run_base_single_pass(g, so3_d)

        # Stream 1a: Neural classifier logits
        s_neural = base_logits[:, :c]

        # Stream 1b: Smooth LogSumExp Multi-View Neural Embedding Prototype (`front_yaw`, `pov45`, `static_hold`)
        cos_e_f = torch.matmul(emb, self.emb_proto_front.t())
        cos_e_p = torch.matmul(emb, self.emb_proto_pov.t())
        cos_e_s = torch.matmul(emb, self.emb_proto_static.t())
        s_emb_proto = self.proto_scale * _smooth_lse_views((cos_e_f, cos_e_p, cos_e_s), beta=self.lse_beta)

        # Stream 2: Uncentered Non-Parametric Biomechanical SO(3) + Smooth Multi-View Spatial Cosine Prototype
        bio_so3_f, bio_sp_f = _extract_onnx_bio_descriptors(g, so3_d)
        bio_so3_vec = F.normalize(_pool_active_mean(bio_so3_f, active_mask), p=2.0, dim=-1, eps=1e-6)
        bio_sp_vec = F.normalize(_pool_active_mean(bio_sp_f, active_mask), p=2.0, dim=-1, eps=1e-6)

        cos_so3 = torch.matmul(bio_so3_vec, self.bio_so3_proto.t())
        cos_sp_f = torch.matmul(bio_sp_vec, self.bio_spatial_front.t())
        cos_sp_p = torch.matmul(bio_sp_vec, self.bio_spatial_pov.t())
        s_bio_proto = self.proto_scale * (0.72 * cos_so3 + 0.28 * _smooth_lse_views((cos_sp_f, cos_sp_p), beta=self.lse_beta))

        # Stream 3: ONNX-Native Banded (±1 phase) 4-Phase SO(3) Temporal Alignment (Soft-DTW)
        q_phases = _pool_temporal_phases_so3(so3_d, active_mask)  # (B, 4, 56)
        phase_sim_total = torch.zeros_like(s_neural)
        for pq in range(4):
            qp = q_phases[:, pq, :]
            best_sim = torch.matmul(qp, self.phase_so3_proto_t[pq])
            if pq > 0:
                best_sim = torch.maximum(best_sim, torch.matmul(qp, self.phase_so3_proto_t[pq - 1]))
            if pq < 3:
                best_sim = torch.maximum(best_sim, torch.matmul(qp, self.phase_so3_proto_t[pq + 1]))
            phase_sim_total = phase_sim_total + float(TEMPORAL_PHASE_WEIGHTS[pq]) * best_sim
        s_phase_dtw = self.proto_scale * phase_sim_total

        # Stream 4: Dedicated Static Pose-Only Head
        s_static = base_static_logits[:, :c]

        return {
            "neural": s_neural,
            "emb_proto": s_emb_proto,
            "bio_proto": s_bio_proto,
            "phase_dtw": s_phase_dtw,
            "static": s_static,
            "embedding": emb,
            "motion_energy": motion_energy,
        }

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        st = self.compute_streams(x)
        me = st["motion_energy"]
        is_low_motion = 1.0 - torch.clamp(me / (me + 0.012), 0.0, 1.0)
        boost = self.static_gate_boost * is_low_motion

        # When motion energy is ~0 (static pose-only!), attenuate dynamic temporal/bio streams & route mass to Static Head
        dtw_keep = 1.0 - 0.85 * is_low_motion
        bio_keep = 1.0 - 0.75 * is_low_motion
        w_dyn_scale = 1.0 - boost
        w0 = self.stream_weights[0] * w_dyn_scale
        w1 = self.stream_weights[1] * w_dyn_scale
        w2_raw = self.stream_weights[2] * w_dyn_scale
        w2 = w2_raw * bio_keep
        w3_raw = self.stream_weights[3] * w_dyn_scale
        w3 = w3_raw * dtw_keep
        w4 = self.stream_weights[4] * w_dyn_scale + boost + (w2_raw - w2) + (w3_raw - w3)

        if self.fusion_mode == "log_linear":
            lp0 = F.log_softmax(st["neural"] / self.stream_temps[0], dim=-1)
            lp1 = F.log_softmax(st["emb_proto"] / self.stream_temps[1], dim=-1)
            lp2 = F.log_softmax(st["bio_proto"] / self.stream_temps[2], dim=-1)
            lp3 = F.log_softmax(st["phase_dtw"] / self.stream_temps[3], dim=-1)
            lp4 = F.log_softmax(st["static"] / self.stream_temps[4], dim=-1)
            fused_logits = (w0 * lp0 + w1 * lp1 + w2 * lp2 + w3 * lp3 + w4 * lp4) / self.global_temp
        else:
            p0 = torch.softmax(st["neural"] / self.stream_temps[0], dim=-1)
            p1 = torch.softmax(st["emb_proto"] / self.stream_temps[1], dim=-1)
            p2 = torch.softmax(st["bio_proto"] / self.stream_temps[2], dim=-1)
            p3 = torch.softmax(st["phase_dtw"] / self.stream_temps[3], dim=-1)
            p4 = torch.softmax(st["static"] / self.stream_temps[4], dim=-1)
            fused_prob = w0 * p0 + w1 * p1 + w2 * p2 + w3 * p3 + w4 * p4
            fused_logits = torch.log(torch.clamp(fused_prob, min=1e-4, max=1.0)) / self.global_temp
        return fused_logits, st["embedding"]


# =============================================================================
# 4. FULL PYTHON 4-STREAM HYBRID ENGINE (EXACT GEO-92 + VECTORIZED WEIGHTED DTW)
# =============================================================================


def extract_geo92_batch(seqs: np.ndarray, canonicalize_single_left: bool = True) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    arr = np.asarray(seqs, dtype=np.float32)
    n, t_len, _ = arr.shape
    geo92 = np.zeros((n, t_len, 92), dtype=np.float32)
    stat84 = np.zeros((n, 84), dtype=np.float32)
    energies = np.zeros(n, dtype=np.float32)
    for i in range(n):
        res = extract_geometry_from_observer_162(arr[i], canonicalize_single_left=canonicalize_single_left)
        geo92[i] = res["geometry"]
        stat84[i] = res["static_pose"]
        energies[i] = float(res["mean_motion_energy"])
    return geo92, stat84, energies


def _build_weighted_geo92_vectors(geo92: np.ndarray, stat84: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    w = GEO92_CHANNEL_WEIGHTS[None, None, :]
    seq_w = geo92[:, :, :84] * w
    seq_norm = seq_w / (np.linalg.norm(seq_w, axis=-1, keepdims=True) + 1e-6)
    stat_w = stat84 * GEO92_CHANNEL_WEIGHTS[None, :]
    stat_norm = stat_w / (np.linalg.norm(stat_w, axis=-1, keepdims=True) + 1e-6)
    return seq_norm.astype(np.float32), stat_norm.astype(np.float32)


def _vectorized_banded_dtw(
    query_seq: np.ndarray,
    proto_seqs: np.ndarray,
    band_ratio: float = 0.25,
) -> np.ndarray:
    m, t_len, _ = proto_seqs.shape
    band = max(2, int(round(t_len * band_ratio)))
    sim = np.einsum("td,msd->mts", query_seq, proto_seqs, optimize=True)
    cost = np.clip(1.0 - sim, 0.0, 2.0).astype(np.float32)

    pos = np.linspace(-1.0, 1.0, t_len, dtype=np.float32)
    tw = (1.20 - 0.35 * (pos * pos)).astype(np.float32)
    cost = cost * tw[None, :, None]

    inf = np.float32(1e6)
    dp = np.full((m, t_len + 1, t_len + 1), inf, dtype=np.float32)
    dp[:, 0, 0] = 0.0
    for i in range(1, t_len + 1):
        j_start = max(1, i - band)
        j_end = min(t_len, i + band)
        for j in range(j_start, j_end + 1):
            prev_min = np.minimum(np.minimum(dp[:, i - 1, j], dp[:, i, j - 1]), dp[:, i - 1, j - 1])
            dp[:, i, j] = cost[:, i - 1, j - 1] + prev_min
    return (dp[:, t_len, t_len] / float(max(1, 2 * t_len))).astype(np.float32)


class MultiViewGeo92DtwScorer:
    """
    Train-only Multi-View Uncentered Biomechanical Geometry-92 + SO(3) Cosine Prototype
    + Vectorized Weighted Banded DTW + Geometry-84 Static Pose-Only Scorer. Zero val/test leakage!
    """

    def __init__(
        self,
        num_classes: int,
        dtw_steps: int = 15,
        band_ratio: float = 0.25,
        dtw_scale: float = 14.0,
        proto_scale: float = 14.0,
        canonicalize_single_left: bool = True,
    ) -> None:
        self.num_classes = int(num_classes)
        self.dtw_steps = int(dtw_steps)
        self.band_ratio = float(band_ratio)
        self.dtw_scale = float(dtw_scale)
        self.proto_scale = float(proto_scale)
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self._so3_mod = SO3RotationInvariantHandBlock(canonicalize_single_left=canonicalize_single_left).eval()

        self._geo_proto_vecs: Optional[np.ndarray] = None
        self._geo_proto_cls: Optional[np.ndarray] = None
        self._dtw_proto_seqs: Optional[np.ndarray] = None
        self._dtw_proto_cls: Optional[np.ndarray] = None
        self._stat84_proto_vecs: Optional[np.ndarray] = None
        self._stat84_proto_cls: Optional[np.ndarray] = None

    def _extract_combined_features(self, seqs: np.ndarray) -> Dict[str, np.ndarray]:
        geo92, stat84, energies = extract_geo92_batch(seqs, canonicalize_single_left=self.canonicalize_single_left)
        g92_seq, g84_stat = _build_weighted_geo92_vectors(geo92, stat84)

        diff_g = extract_geometry_features_np(seqs, canonicalize_single_left=self.canonicalize_single_left)
        with torch.no_grad():
            so3_np = self._so3_mod(torch.from_numpy(np.asarray(seqs, dtype=np.float32))).cpu().numpy().astype(np.float32)

        mask = diff_g["active_mask"]
        denom = np.maximum(np.sum(mask, axis=1), 1.0)
        so3_mean = np.sum(so3_np * mask, axis=1) / denom
        so3_mean_norm = so3_mean / (np.linalg.norm(so3_mean, axis=-1, keepdims=True) + 1e-6)

        g92_mean = np.sum(g92_seq * mask, axis=1) / denom
        g92_mean_norm = g92_mean / (np.linalg.norm(g92_mean, axis=-1, keepdims=True) + 1e-6)
        bio_vec = np.concatenate([g92_mean_norm * 0.72, so3_mean_norm * 0.69], axis=-1)
        bio_vec = bio_vec / (np.linalg.norm(bio_vec, axis=-1, keepdims=True) + 1e-6)

        t_len = g92_seq.shape[1]
        sub_idx = np.linspace(0, t_len - 1, min(self.dtw_steps, t_len)).round().astype(np.int64)
        so3_sub = so3_np[:, sub_idx, :]
        so3_sub = so3_sub / (np.linalg.norm(so3_sub, axis=-1, keepdims=True) + 1e-6)
        dtw_seq = np.concatenate([g92_seq[:, sub_idx, :] * 0.72, so3_sub * 0.69], axis=-1)
        dtw_seq = dtw_seq / (np.linalg.norm(dtw_seq, axis=-1, keepdims=True) + 1e-6)

        stat_vec = np.concatenate([g84_stat * 0.70, so3_mean_norm * 0.71], axis=-1)
        stat_vec = stat_vec / (np.linalg.norm(stat_vec, axis=-1, keepdims=True) + 1e-6)

        return {
            "bio_vec": bio_vec.astype(np.float32),
            "dtw_seq": dtw_seq.astype(np.float32),
            "stat_vec": stat_vec.astype(np.float32),
            "motion_energy": energies.astype(np.float32),
        }

    def fit(
        self,
        angle_bank: Dict[str, np.ndarray],
        y_tr: np.ndarray,
        s_tr: np.ndarray,
        active_class_limit: Optional[int] = None,
    ) -> "MultiViewGeo92DtwScorer":
        use_views = [k for k in ("front_0", "pov45", "yaw_p20", "yaw_m20") if k in angle_bank]
        y_arr = np.asarray(y_tr, dtype=np.int64)
        keep_idx = np.where(y_arr < int(active_class_limit))[0] if active_class_limit is not None else np.arange(len(y_arr))
        y_sub = y_arr[keep_idx]
        s_sub = s_tr[keep_idx]

        bio_list, dtw_list, stat_list, cls_list, stat_cls_list = [], [], [], [], []
        for vk in use_views:
            feats = self._extract_combined_features(np.asarray(angle_bank[vk][keep_idx], dtype=np.float32))
            for c in sorted(set(int(x) for x in y_sub.tolist())):
                c_mask = np.where(y_sub == c)[0]
                signers = sorted(set(str(s_sub[i]) for i in c_mask))
                for sg in signers[:4]:
                    sg_idx = [i for i in c_mask if str(s_sub[i]) == sg]
                    bv = np.mean(feats["bio_vec"][sg_idx], axis=0)
                    bv = bv / (np.linalg.norm(bv) + 1e-6)
                    ds = np.mean(feats["dtw_seq"][sg_idx], axis=0)
                    ds = ds / (np.linalg.norm(ds, axis=-1, keepdims=True) + 1e-6)
                    sv = np.mean(feats["stat_vec"][sg_idx], axis=0)
                    sv = sv / (np.linalg.norm(sv) + 1e-6)
                    bio_list.append(bv)
                    dtw_list.append(ds)
                    stat_list.append(sv)
                    cls_list.append(c)
                    stat_cls_list.append(c)
                if len(signers) >= 2:
                    bv = np.mean(feats["bio_vec"][c_mask], axis=0)
                    bv = bv / (np.linalg.norm(bv) + 1e-6)
                    ds = np.mean(feats["dtw_seq"][c_mask], axis=0)
                    ds = ds / (np.linalg.norm(ds, axis=-1, keepdims=True) + 1e-6)
                    sv = np.mean(feats["stat_vec"][c_mask], axis=0)
                    sv = sv / (np.linalg.norm(sv) + 1e-6)
                    bio_list.append(bv)
                    dtw_list.append(ds)
                    stat_list.append(sv)
                    cls_list.append(c)
                    stat_cls_list.append(c)

        # Include train-only deterministic static-hold prototypes for static_pose_only matching!
        static_tr = np.stack([extract_peak_static_hold(np.asarray(angle_bank["front_0"][i], dtype=np.float32)) for i in keep_idx], axis=0)
        st_feats = self._extract_combined_features(static_tr)
        for c in sorted(set(int(x) for x in y_sub.tolist())):
            c_mask = np.where(y_sub == c)[0]
            sv = np.mean(st_feats["stat_vec"][c_mask], axis=0)
            sv = sv / (np.linalg.norm(sv) + 1e-6)
            stat_list.append(sv)
            stat_cls_list.append(c)

        self._geo_proto_vecs = np.asarray(bio_list, dtype=np.float32)
        self._geo_proto_cls = np.asarray(cls_list, dtype=np.int64)
        self._dtw_proto_seqs = np.asarray(dtw_list, dtype=np.float32)
        self._dtw_proto_cls = np.asarray(cls_list, dtype=np.int64)
        self._stat84_proto_vecs = np.asarray(stat_list, dtype=np.float32)
        self._stat84_proto_cls = np.asarray(stat_cls_list, dtype=np.int64)
        return self

    def score_all_streams(self, seqs: np.ndarray, out_classes: Optional[int] = None) -> Dict[str, np.ndarray]:
        assert self._geo_proto_vecs is not None and self._geo_proto_cls is not None
        assert self._dtw_proto_seqs is not None and self._dtw_proto_cls is not None
        assert self._stat84_proto_vecs is not None and self._stat84_proto_cls is not None

        c_out = int(out_classes if out_classes is not None else self.num_classes)
        feats = self._extract_combined_features(seqs)
        n = len(seqs)

        sim_bio = feats["bio_vec"] @ self._geo_proto_vecs.T
        geo92_logits = np.full((n, c_out), -2.0 * self.proto_scale, dtype=np.float32)
        for c in range(c_out):
            idx_c = np.where(self._geo_proto_cls == c)[0]
            if len(idx_c) > 0:
                geo92_logits[:, c] = self.proto_scale * np.max(sim_bio[:, idx_c], axis=1)

        dtw_logits = np.full((n, c_out), -2.0 * self.dtw_scale, dtype=np.float32)
        for i in range(n):
            dists = _vectorized_banded_dtw(feats["dtw_seq"][i], self._dtw_proto_seqs, band_ratio=self.band_ratio)
            for c in range(c_out):
                idx_c = np.where(self._dtw_proto_cls == c)[0]
                if len(idx_c) > 0:
                    dtw_logits[i, c] = -self.dtw_scale * float(np.min(dists[idx_c]))

        sim_stat = feats["stat_vec"] @ self._stat84_proto_vecs.T
        stat84_logits = np.full((n, c_out), -2.0 * self.proto_scale, dtype=np.float32)
        for c in range(c_out):
            idx_c = np.where(self._stat84_proto_cls == c)[0]
            if len(idx_c) > 0:
                stat84_logits[:, c] = self.proto_scale * np.max(sim_stat[:, idx_c], axis=1)

        return {
            "geo92_logits": geo92_logits,
            "dtw_logits": dtw_logits,
            "stat84_logits": stat84_logits,
            "motion_energy": feats["motion_energy"],
        }


# =============================================================================
# 5. STRICT FROZEN-VAL CALIBRATION & MULTI-VIEW FUSION OPTIMIZER (0 TEST LEAKAGE)
# =============================================================================


def _fuse_streams_np(
    stream_logits: Sequence[np.ndarray],
    stream_temps: Sequence[float],
    stream_weights: Sequence[float],
    motion_energy: np.ndarray,
    static_stream_idx: int,
    static_gate_boost: float,
    global_temp: float = 1.0,
    fusion_mode: str = "prob_mix",
) -> np.ndarray:
    probs = [softmax_np(lg, temperature=t) for lg, t in zip(stream_logits, stream_temps)]
    w = np.asarray(stream_weights, dtype=np.float64)
    w = np.maximum(w, 0.0)
    w = w / max(float(w.sum()), 1e-12)

    me = np.asarray(motion_energy, dtype=np.float64).reshape(-1, 1)
    is_low_motion = 1.0 - np.clip(me / (me + 0.012), 0.0, 1.0)
    boost = float(np.clip(static_gate_boost, 0.0, 0.45)) * is_low_motion
    bio_keep = 1.0 - 0.75 * is_low_motion
    dtw_keep = 1.0 - 0.85 * is_low_motion
    w_dyn_scale = 1.0 - boost
    bio_stream_idx = 2 if len(probs) >= 5 else -1
    dtw_stream_idx = 3 if len(probs) >= 5 else -1

    def _eff_weight(idx: int) -> np.ndarray:
        if idx == bio_stream_idx:
            return (w[idx] * w_dyn_scale) * bio_keep
        if idx == dtw_stream_idx:
            return (w[idx] * w_dyn_scale) * dtw_keep
        if idx == static_stream_idx:
            extra_b = (w[bio_stream_idx] * w_dyn_scale) * (1.0 - bio_keep) if bio_stream_idx >= 0 else 0.0
            extra_d = (w[dtw_stream_idx] * w_dyn_scale) * (1.0 - dtw_keep) if dtw_stream_idx >= 0 else 0.0
            return w[idx] * w_dyn_scale + boost + extra_b + extra_d
        return w[idx] * w_dyn_scale

    if fusion_mode == "log_linear":
        fused_lp = np.zeros_like(probs[0], dtype=np.float64)
        for idx, p in enumerate(probs):
            lp = np.log(np.clip(p, 1e-12, 1.0))
            fused_lp += _eff_weight(idx) * lp
        return (fused_lp / max(0.05, float(global_temp))).astype(np.float32)

    fused = np.zeros_like(probs[0], dtype=np.float64)
    for idx, p in enumerate(probs):
        fused += _eff_weight(idx) * p
    return (np.log(np.clip(fused, 1e-4, 1.0)) / max(0.05, float(global_temp))).astype(np.float32)


def fit_calibrated_fusion_strictly_on_val(
    val_stream_packs: Dict[str, List[np.ndarray]],
    val_motion_packs: Dict[str, np.ndarray],
    val_labels: np.ndarray,
    stream_names: Sequence[str],
    static_stream_idx: int,
    prior_weights: Sequence[float],
    prior_reg: float = 12.0,
) -> Dict[str, Any]:
    """
    Tune per-stream temperatures, simplex fusion weights, static motion boost, fusion mode
    (`prob_mix` vs `log_linear`), and global temperature STRICTLY on frozen `val` multi-angle pack
    (`0°`, `±10°`, `±20°`, `±30°`, `POV45`, `10-20% var`, `static`).
    Explicitly rewards BOTH multi-angle accuracy AND `±10°`/`±20°` cross-angle consistency (`>= 95%`),
    regularized toward `prior_weights` to prevent overfitting small `val`.
    """
    tune_views = [
        ("front_0deg", 1.30),
        ("yaw_p10", 0.75),
        ("yaw_m10", 0.75),
        ("yaw_p20", 0.75),
        ("yaw_m20", 0.75),
        ("yaw_p30", 0.55),
        ("yaw_m30", 0.55),
        ("ov5647_pov45", 1.30),
        ("pose_var_10pct", 0.50),
        ("pose_var_20pct", 0.50),
        ("static_pose_only", 0.90),
    ]
    tune_views = [(k, wt) for k, wt in tune_views if k in val_stream_packs]
    n_streams = len(stream_names)

    cal_views = [
        k for k in ("front_0deg", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "ov5647_pov45")
        if k in val_stream_packs
    ]
    cal_labels = np.concatenate([val_labels for _ in cal_views], axis=0)
    stream_temps: List[float] = []
    stream_val_stats: Dict[str, Any] = {}
    for s_idx, s_name in enumerate(stream_names):
        cat_logits = np.concatenate([val_stream_packs[vk][s_idx] for vk in cal_views], axis=0)
        scaler = TemperatureScaler()
        rep = scaler.fit(cat_logits, cal_labels)
        stream_temps.append(float(scaler.temperature))
        m_f0 = _compute_metrics_from_logits(val_stream_packs["front_0deg"][s_idx], val_labels)
        m_pov = _compute_metrics_from_logits(val_stream_packs["ov5647_pov45"][s_idx], val_labels)
        m_st = _compute_metrics_from_logits(val_stream_packs["static_pose_only"][s_idx], val_labels)
        stream_val_stats[s_name] = {
            "temperature": round(float(scaler.temperature), 4),
            "val_front0_top1": m_f0["top1_accuracy"],
            "val_pov45_top1": m_pov["top1_accuracy"],
            "val_static_top1": m_st["top1_accuracy"],
            "val_nll_after": rep["val_nll_after"],
        }

    cached_probs: Dict[str, List[np.ndarray]] = {}
    cached_lprobs: Dict[str, List[np.ndarray]] = {}
    cached_low_motion: Dict[str, np.ndarray] = {}
    for vk, _ in tune_views:
        ps = [softmax_np(val_stream_packs[vk][s], temperature=stream_temps[s]) for s in range(n_streams)]
        cached_probs[vk] = ps
        cached_lprobs[vk] = [np.log(np.clip(p, 1e-12, 1.0)) for p in ps]
        me = np.asarray(val_motion_packs[vk], dtype=np.float64).reshape(-1, 1)
        cached_low_motion[vk] = 1.0 - np.clip(me / (me + 0.012), 0.0, 1.0)

    prior = np.asarray(prior_weights, dtype=np.float64)
    prior = prior / max(float(prior.sum()), 1e-12)
    total_vw = sum(wt for _, wt in tune_views)
    cons_views = [k for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20") if k in cached_probs]

    def _eval_candidate(w_vec: np.ndarray, boost_val: float, fmode: str) -> float:
        w = np.maximum(w_vec, 0.0)
        s = float(w.sum())
        if s <= 1e-12:
            return -1e9
        w = w / s

        obj = 0.0
        preds_by_view: Dict[str, np.ndarray] = {}
        for vk, wt in tune_views:
            lm = cached_low_motion[vk]
            boost = boost_val * lm
            bio_keep = 1.0 - 0.75 * lm
            dtw_keep = 1.0 - 0.85 * lm
            w_dyn = 1.0 - boost
            bio_idx = 2 if n_streams >= 5 else -1
            dtw_idx = 3 if n_streams >= 5 else -1
            if fmode == "log_linear":
                fused_l = np.zeros_like(cached_lprobs[vk][0])
                for idx, lp in enumerate(cached_lprobs[vk]):
                    if idx == bio_idx:
                        ew = (w[idx] * w_dyn) * bio_keep
                    elif idx == dtw_idx:
                        ew = (w[idx] * w_dyn) * dtw_keep
                    elif idx == static_stream_idx:
                        extra_b = (w[bio_idx] * w_dyn) * (1.0 - bio_keep) if bio_idx >= 0 else 0.0
                        extra_d = (w[dtw_idx] * w_dyn) * (1.0 - dtw_keep) if dtw_idx >= 0 else 0.0
                        ew = w[idx] * w_dyn + boost + extra_b + extra_d
                    else:
                        ew = w[idx] * w_dyn
                    fused_l += ew * lp
                fused = softmax_np(fused_l, temperature=1.0)
            else:
                fused = np.zeros_like(cached_probs[vk][0])
                for idx, p in enumerate(cached_probs[vk]):
                    if idx == bio_idx:
                        ew = (w[idx] * w_dyn) * bio_keep
                    elif idx == dtw_idx:
                        ew = (w[idx] * w_dyn) * dtw_keep
                    elif idx == static_stream_idx:
                        extra_b = (w[bio_idx] * w_dyn) * (1.0 - bio_keep) if bio_idx >= 0 else 0.0
                        extra_d = (w[dtw_idx] * w_dyn) * (1.0 - dtw_keep) if dtw_idx >= 0 else 0.0
                        ew = w[idx] * w_dyn + boost + extra_b + extra_d
                    else:
                        ew = w[idx] * w_dyn
                    fused += ew * p
                fused = np.clip(fused, 1e-4, 1.0)
            preds = np.argmax(fused, axis=1)
            preds_by_view[vk] = preds
            top1 = float(np.mean(preds == val_labels) * 100.0)
            top5_idx = np.argsort(fused, axis=1)[:, ::-1][:, : min(5, fused.shape[1])]
            top5 = float(np.mean([int(val_labels[i]) in top5_idx[i] for i in range(len(val_labels))]) * 100.0)
            nll = float(-np.mean(np.log(np.clip(fused[np.arange(len(val_labels)), val_labels], 1e-12, 1.0))))
            obj += (wt / total_vw) * (top1 + 0.25 * top5 - 4.5 * nll)

        # Reward high ±10°/±20° cross-angle consistency vs front_0deg (target >= 95%!)
        if cons_views and "front_0deg" in preds_by_view:
            ref_p = preds_by_view["front_0deg"]
            mean_cons = float(np.mean([np.mean(preds_by_view[vk] == ref_p) * 100.0 for vk in cons_views]))
            obj += 0.15 * mean_cons

        reg_pen = float(prior_reg) * float(np.sum((w - prior) ** 2))
        return float(obj - reg_pen)

    rng_opt = np.random.default_rng(2026)
    candidates: List[np.ndarray] = [prior.copy()]
    for i in range(n_streams):
        e = np.zeros(n_streams, dtype=np.float64)
        e[i] = 1.0
        candidates.append(e)
        candidates.append(0.65 * prior + 0.35 * e)
    for alpha_scale in (2.0, 6.0, 14.0):
        samples = rng_opt.dirichlet(np.maximum(prior * alpha_scale, 0.35), size=100)
        candidates.extend(samples)

    best_score = -1e9
    best_w = prior.copy()
    best_boost = 0.12
    best_mode = "prob_mix"

    for fmode in ("prob_mix", "log_linear"):
        for b_cand in (0.10, 0.20, 0.30, 0.40):
            for w_cand in candidates:
                sc = _eval_candidate(w_cand, b_cand, fmode)
                if sc > best_score:
                    best_score = sc
                    best_w = w_cand / max(float(w_cand.sum()), 1e-12)
                    best_boost = float(b_cand)
                    best_mode = fmode

    for step in (0.05, 0.025, 0.01):
        improved = True
        while improved:
            improved = False
            for i in range(n_streams):
                for delta in (-step, step):
                    w_try = best_w.copy()
                    w_try[i] = max(0.0, w_try[i] + delta)
                    if float(w_try.sum()) > 1e-8:
                        w_try /= float(w_try.sum())
                        sc = _eval_candidate(w_try, best_boost, best_mode)
                        if sc > best_score + 1e-5:
                            best_score = sc
                            best_w = w_try
                            improved = True
            for b_delta in (-0.05, 0.05):
                b_try = float(np.clip(best_boost + b_delta, 0.0, 0.40))
                sc = _eval_candidate(best_w, b_try, best_mode)
                if sc > best_score + 1e-5:
                    best_score = sc
                    best_boost = b_try
                    improved = True

    fused_cal = np.concatenate(
        [
            _fuse_streams_np(
                val_stream_packs[vk],
                stream_temps,
                best_w.tolist(),
                val_motion_packs[vk],
                static_stream_idx=static_stream_idx,
                static_gate_boost=best_boost,
                global_temp=1.0,
                fusion_mode=best_mode,
            )
            for vk in cal_views
        ],
        axis=0,
    )
    global_scaler = TemperatureScaler()
    global_cal_rep = global_scaler.fit(fused_cal, cal_labels)

    return {
        "fusion_mode": best_mode,
        "stream_names": list(stream_names),
        "stream_temps": [round(float(t), 4) for t in stream_temps],
        "stream_weights": [round(float(x), 4) for x in best_w.tolist()],
        "static_stream_idx": int(static_stream_idx),
        "static_gate_boost": round(float(best_boost), 4),
        "global_temp": round(float(global_scaler.temperature), 4),
        "val_objective_score": round(float(best_score), 4),
        "per_stream_val_stats": stream_val_stats,
        "global_calibration": global_cal_rep,
    }


# =============================================================================
# 6. PROTOTYPE EXTRACTION FOR ONNX-NATIVE HYBRID FUSION MODULE (TRAIN-ONLY!)
# =============================================================================


def compute_onnx_hybrid_train_prototypes(
    model_cpu: OpenVocabSignNetGeo,
    angle_bank: Dict[str, np.ndarray],
    y_tr: np.ndarray,
    num_classes: int,
    batch_size: int = 64,
) -> Dict[str, np.ndarray]:
    """
    Compute ALL train-only uncentered multi-view prototypes baked into `OnnxHybridMultiViewFusionModule`
    (strictly preserving exact 0.0 on absent hands so 1-hand vs 2-hand cosine separation stays sharp!).
    """
    model_cpu.eval()
    h_dim = int(model_cpu.hidden_dim)

    def _run_view(seqs: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        e_list, s_list, sp_list, ph_list = [], [], [], []
        arr = np.asarray(seqs, dtype=np.float32)
        with torch.no_grad():
            for i in range(0, len(arr), batch_size):
                xb = torch.from_numpy(np.array(arr[i : i + batch_size], dtype=np.float32, copy=True))
                _, emb = model_cpu(xb)
                g = model_cpu.geo(xb)
                so3_d = model_cpu.so3(xb)
                m = g["active_mask"]
                bio_so3_f, bio_sp_f = _extract_onnx_bio_descriptors(g, so3_d)
                b_so3 = F.normalize(_pool_active_mean(bio_so3_f, m), p=2.0, dim=-1, eps=1e-6)
                b_sp = F.normalize(_pool_active_mean(bio_sp_f, m), p=2.0, dim=-1, eps=1e-6)
                ph = _pool_temporal_phases_so3(so3_d, m)
                e_list.append(emb.numpy())
                s_list.append(b_so3.numpy())
                sp_list.append(b_sp.numpy())
                ph_list.append(ph.numpy())
        return (
            np.concatenate(e_list, axis=0),
            np.concatenate(s_list, axis=0),
            np.concatenate(sp_list, axis=0),
            np.concatenate(ph_list, axis=0),
        )

    front_views = [k for k in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30") if k in angle_bank]
    pov_views = [k for k in ("pov45", "pov35", "pov55") if k in angle_bank]
    if not pov_views:
        pov_views = ["front_0"]

    def _accumulate(view_keys: Sequence[str]) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
        e_sum = np.zeros((num_classes, h_dim), dtype=np.float64)
        s_sum = np.zeros((num_classes, 112), dtype=np.float64)
        sp_sum = np.zeros((num_classes, 35), dtype=np.float64)
        ph_sum = np.zeros((num_classes, 4, 56), dtype=np.float64)
        cnt = np.zeros(num_classes, dtype=np.int64)

        for vk in view_keys:
            embs, b_so3, b_sp, ph = _run_view(angle_bank[vk])
            for i, c in enumerate(y_tr.tolist()):
                e_sum[c] += embs[i]
                s_sum[c] += b_so3[i]
                sp_sum[c] += b_sp[i]
                ph_sum[c] += ph[i]
                cnt[c] += 1

        def _norm_rows(mat: np.ndarray) -> np.ndarray:
            out = np.zeros_like(mat, dtype=np.float32)
            for c in range(num_classes):
                if cnt[c] > 0:
                    v = mat[c] / float(cnt[c])
                    out[c] = (v / (np.linalg.norm(v) + 1e-8)).astype(np.float32)
            return out

        ph_out = np.zeros((num_classes, 4, 56), dtype=np.float32)
        for c in range(num_classes):
            if cnt[c] > 0:
                v = ph_sum[c] / float(cnt[c])
                ph_out[c] = (v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-8)).astype(np.float32)
        return _norm_rows(e_sum), _norm_rows(s_sum), _norm_rows(sp_sum), ph_out

    e_front, s_front, sp_front, ph_front = _accumulate(front_views)
    e_pov, s_pov, sp_pov, ph_pov = _accumulate(pov_views)

    # Static-hold neural embedding prototype from train-only front_0 peak hold frames
    static_tr = np.stack([extract_peak_static_hold(np.asarray(angle_bank["front_0"][i], dtype=np.float32)) for i in range(len(y_tr))], axis=0)
    emb_static_raw, _, _, _ = _run_view(static_tr)
    e_stat_sum = np.zeros((num_classes, h_dim), dtype=np.float64)
    st_cnt = np.zeros(num_classes, dtype=np.int64)
    for i, c in enumerate(y_tr.tolist()):
        e_stat_sum[c] += emb_static_raw[i]
        st_cnt[c] += 1
    e_static = np.zeros((num_classes, h_dim), dtype=np.float32)
    for c in range(num_classes):
        if st_cnt[c] > 0:
            v = e_stat_sum[c] / float(st_cnt[c])
            e_static[c] = (v / (np.linalg.norm(v) + 1e-8)).astype(np.float32)

    s_comb = s_front + s_pov
    s_comb = (s_comb / (np.linalg.norm(s_comb, axis=-1, keepdims=True) + 1e-8)).astype(np.float32)
    ph_comb = ph_front + ph_pov
    ph_comb = (ph_comb / (np.linalg.norm(ph_comb, axis=-1, keepdims=True) + 1e-8)).astype(np.float32)

    return {
        "emb_proto_front": e_front,
        "emb_proto_pov": e_pov,
        "emb_proto_static": e_static,
        "bio_so3_proto": s_comb,
        "bio_spatial_front": sp_front,
        "bio_spatial_pov": sp_pov,
        "phase_so3_proto": ph_comb,
    }


# =============================================================================
# 7. 14-VIEW EVALUATION HELPERS (ALIGNED WITH `multi_angle_eval.py` + SECTION B)
# =============================================================================


def _summarize_14view_metrics(
    view_logits: Dict[str, np.ndarray],
    labels: np.ndarray,
    label_names: Optional[Sequence[str]] = None,
) -> Dict[str, Any]:
    """Compute exact 14-view summary including ±10°, ±20°, ±30°, POV45, disagreement %, ECE, and Top-5 confusions."""
    ref_logits = view_logits["front_0deg"]
    views_out: Dict[str, Any] = {}
    for vname, lg in view_logits.items():
        views_out[vname] = {
            **enrich_metrics_with_ece(lg, labels),
            **compute_prediction_agreement(ref_logits, lg),
        }

    yaw10_keys = ("yaw_p10", "yaw_m10")
    yaw20_keys = ("yaw_p20", "yaw_m20")
    yaw20_30_keys = ("yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")
    var_keys = ("pose_var_10pct", "pose_var_20pct")

    yaw10_cons = round(float(np.mean([views_out[k]["argmax_consistency_pct"] for k in yaw10_keys])), 2)
    yaw20_cons = round(float(np.mean([views_out[k]["argmax_consistency_pct"] for k in yaw20_keys])), 2)

    out: Dict[str, Any] = {
        "num_samples": int(len(labels)),
        "front_0deg_top1": views_out["front_0deg"]["top1_accuracy"],
        "front_0deg_top5": views_out["front_0deg"]["top5_accuracy"],
        "front_0deg_loss": views_out["front_0deg"]["loss"],
        "front_0deg_macro_f1": views_out["front_0deg"]["present_classes_macro_f1"],
        "front_0deg_ece": views_out["front_0deg"]["ece"],
        "yaw_pm10_mean_top1": round(float(np.mean([views_out[k]["top1_accuracy"] for k in yaw10_keys])), 2),
        "yaw_pm10_mean_consistency": yaw10_cons,
        "yaw_pm10_disagreement_pct": round(100.0 - yaw10_cons, 2),
        "yaw_pm20_mean_top1": round(float(np.mean([views_out[k]["top1_accuracy"] for k in yaw20_keys])), 2),
        "yaw_pm20_mean_consistency": yaw20_cons,
        "yaw_pm20_disagreement_pct": round(100.0 - yaw20_cons, 2),
        "yaw_pm20_30_mean_top1": round(float(np.mean([views_out[k]["top1_accuracy"] for k in yaw20_30_keys])), 2),
        "yaw_pm20_30_mean_consistency": round(float(np.mean([views_out[k]["argmax_consistency_pct"] for k in yaw20_30_keys])), 2),
        "ov5647_pov45_top1": views_out["ov5647_pov45"]["top1_accuracy"],
        "ov5647_pov45_top5": views_out["ov5647_pov45"]["top5_accuracy"],
        "ov5647_pov45_loss": views_out["ov5647_pov45"]["loss"],
        "ov5647_pov45_ece": views_out["ov5647_pov45"]["ece"],
        "pose_var_10_20pct_mean_top1": round(float(np.mean([views_out[k]["top1_accuracy"] for k in var_keys])), 2),
        "pose_var_10_20pct_mean_consistency": round(float(np.mean([views_out[k]["argmax_consistency_pct"] for k in var_keys])), 2),
        "static_pose_only_top1": views_out["static_pose_only"]["top1_accuracy"],
        "left_hand_mirrored_top1": views_out["left_hand_mirrored"]["top1_accuracy"],
        "left_hand_mirrored_consistency": views_out["left_hand_mirrored"]["argmax_consistency_pct"],
        "scale_05x_20x_mean_consistency": round(
            0.5 * (views_out["scale_0.50x"]["argmax_consistency_pct"] + views_out["scale_2.00x"]["argmax_consistency_pct"]),
            2,
        ),
        "views": views_out,
    }
    if label_names is not None and ref_logits.shape[1] <= 64:
        cm_f0 = compute_confusion_matrix_report(ref_logits, labels, label_names, top_confused_k=5)
        cm_pov = compute_confusion_matrix_report(view_logits["ov5647_pov45"], labels, label_names, top_confused_k=5)
        out["top5_confused_pairs_front0"] = cm_f0["top_confused_pairs"]
        out["top5_confused_pairs_pov45"] = cm_pov["top_confused_pairs"]
    return out


def _onnx_predict_dual_batched(onnx_path: Path, seqs: np.ndarray, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    arr = np.asarray(seqs, dtype=np.float32)
    l_list, e_list = [], []
    for i in range(0, len(arr), batch_size):
        out = sess.run(None, {"landmarks": arr[i : i + batch_size]})
        l_list.append(out[0])
        e_list.append(out[1])
    return np.concatenate(l_list, axis=0).astype(np.float32), np.concatenate(e_list, axis=0).astype(np.float32)


def _predict_backbone_streams_torch(
    module: OnnxHybridMultiViewFusionModule,
    seqs: np.ndarray,
    batch_size: int = 64,
) -> Dict[str, np.ndarray]:
    module.eval()
    arr = np.asarray(seqs, dtype=np.float32)
    buckets: Dict[str, List[np.ndarray]] = {
        "neural": [], "emb_proto": [], "bio_proto": [], "phase_dtw": [], "static": [], "motion_energy": [],
    }
    with torch.no_grad():
        for i in range(0, len(arr), batch_size):
            st = module.compute_streams(torch.from_numpy(arr[i : i + batch_size]))
            for k in buckets:
                buckets[k].append(st[k].cpu().numpy())
    return {k: np.concatenate(v, axis=0).astype(np.float32) for k, v in buckets.items()}


# =============================================================================
# 8. MAIN EXPERIMENT PIPELINE (TRAIN -> VAL-TUNE -> EXPORT ONNX -> 14-VIEW EVAL)
# =============================================================================


def train_hybrid_backbone(
    cfg: Exp3HybridConfig,
    data: Dict[str, Any],
    angle_bank: Dict[str, np.ndarray],
    val_pack: Dict[str, np.ndarray],
    device: torch.device,
) -> Tuple[OpenVocabSignNetGeo, int, Dict[str, Any]]:
    """Train the multi-view cross-signer neural backbone selecting strictly on frozen `val`."""
    num_classes = int(data["num_classes"])
    num_coarse = int(data["num_coarse_groups"])
    y_tr = data["y_tr"]
    y_va = data["y_va"]
    bench_k = min(36, num_classes)

    torch.manual_seed(cfg.seed)
    np.random.seed(cfg.seed)
    model = OpenVocabSignNetGeo(
        num_classes=num_classes,
        num_coarse_groups=num_coarse,
        input_dim=cfg.input_dim,
        seq_len=cfg.seq_len,
        hidden_dim=cfg.hidden_dim,
        dropout=cfg.dropout,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
    ).to(device)
    ema_model = copy.deepcopy(model).to(device)

    ds = CrossSignerMultiAngleDataset(
        angle_bank=angle_bank,
        labels=y_tr,
        class_to_coarse=data["class_to_coarse"],
        signer_ids=data["s_tr"],
        samples_per_class_per_epoch=cfg.samples_per_class_per_epoch,
        benchmark36_boost=cfg.benchmark36_boost,
        cross_signer_pair_prob=cfg.cross_signer_pair_prob,
        static_hold_prob=cfg.static_hold_prob,
        left_mirror_prob=cfg.left_mirror_prob,
        scale_aug_range=cfg.scale_aug_range,
        noise_std_range=cfg.noise_std_range,
        fps_drop_prob=cfg.fps_drop_prob,
        seed=cfg.seed,
    )
    loader = DataLoader(ds, batch_size=cfg.batch_size, shuffle=True, drop_last=False, num_workers=0)

    optimizer = torch.optim.AdamW(model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, cfg.epochs), eta_min=max(cfg.lr * 0.02, 1e-5)
    )

    def _pred_logits(m: OpenVocabSignNetGeo, seqs: np.ndarray) -> np.ndarray:
        m.eval()
        with torch.no_grad():
            lg, _ = m(torch.from_numpy(seqs.astype(np.float32)).to(device))
            return lg.cpu().numpy().astype(np.float32)

    best_score = -1e9
    best_state: Optional[Dict[str, torch.Tensor]] = None
    best_epoch = 0
    best_val_snap: Dict[str, Any] = {}
    min_sel_epoch = max(36, int(cfg.epochs * 0.55)) if cfg.epochs >= 55 else max(1, int(cfg.epochs * 0.45))

    print(
        f"[exp_3] Training cross-signer multi-view backbone for {cfg.epochs} epochs "
        f"(classes={num_classes}, train={len(y_tr)}, epoch_len={len(ds)}, threads={cfg.cpu_threads})...",
        flush=True,
    )
    t_start = time.perf_counter()

    for epoch in range(1, cfg.epochs + 1):
        model.train()
        cur_margin = cfg.arcface_margin * min(1.0, epoch / max(1.0, min(15.0, cfg.epochs * 0.35)))

        for x_pri, x_comp, yb, cb in loader:
            if x_pri.size(0) < 2:
                continue
            x_pri = x_pri.to(device)
            x_comp = x_comp.to(device)
            yb = yb.to(device)
            cb = cb.to(device)

            optimizer.zero_grad()
            out_p = model.forward_with_heads(x_pri, targets=yb, margin=cur_margin)
            out_c = model.forward_with_heads(x_comp, targets=yb, margin=cur_margin)

            l_fused = 0.5 * (
                _focal_ce(out_p["logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(out_c["logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_dyn = 0.5 * (
                _focal_ce(out_p["dynamic_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(out_c["dynamic_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_stat = 0.5 * (
                _focal_ce(out_p["static_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(out_c["static_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_coarse = 0.5 * (
                F.cross_entropy(out_p["coarse_logits"], cb, label_smoothing=0.05)
                + F.cross_entropy(out_c["coarse_logits"], cb, label_smoothing=0.05)
            )

            b36_mask = yb < bench_k
            if bool(b36_mask.any().item()):
                yb36 = yb[b36_mask]
                l_b36 = 0.5 * (
                    _focal_ce(out_p["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(out_c["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                )
            else:
                l_b36 = torch.tensor(0.0, device=device)

            emb_cos = (out_p["embedding"] * out_c["embedding"]).sum(dim=-1)
            stat_cos = (out_p["static_embedding"] * out_c["static_embedding"]).sum(dim=-1)
            l_view = (1.0 - emb_cos).mean() + 0.5 * (1.0 - stat_cos).mean()

            t_cons = 1.5
            lp_p = F.log_softmax(out_p["logits"] / t_cons, dim=-1)
            lp_c = F.log_softmax(out_c["logits"] / t_cons, dim=-1)
            p_p = F.softmax(out_p["logits"].detach() / t_cons, dim=-1)
            p_c = F.softmax(out_c["logits"].detach() / t_cons, dim=-1)
            l_kl = 0.5 * (
                F.kl_div(lp_p, p_c, reduction="batchmean") + F.kl_div(lp_c, p_p, reduction="batchmean")
            ) * (t_cons * t_cons)

            l_supcon = _multi_view_supcon_loss(
                out_p["embedding"], out_c["embedding"], yb, temperature=cfg.supcon_temperature
            )

            loss = (
                l_fused
                + cfg.lambda_dynamic * l_dyn
                + cfg.lambda_static * l_stat
                + cfg.lambda_coarse * l_coarse
                + cfg.lambda_bench36 * l_b36
                + cfg.lambda_view_consistency * l_view
                + cfg.lambda_logit_consistency * l_kl
                + cfg.lambda_supcon * l_supcon
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            _update_ema(ema_model, model, decay=0.95 if epoch > 5 else 0.80)

        scheduler.step()

        if epoch >= min_sel_epoch and (epoch % 2 == 0 or epoch > cfg.epochs - 8 or epoch == cfg.epochs):
            for src_name, cand_m in (("raw", model), ("ema", ema_model)):
                l_f0 = _pred_logits(cand_m, val_pack["front_0deg"])
                l_pov = _pred_logits(cand_m, val_pack["ov5647_pov45"])
                l_yp10 = _pred_logits(cand_m, val_pack["yaw_p10"])
                l_ym10 = _pred_logits(cand_m, val_pack["yaw_m10"])
                l_yp20 = _pred_logits(cand_m, val_pack["yaw_p20"])
                l_ym20 = _pred_logits(cand_m, val_pack["yaw_m20"])
                l_stat = _pred_logits(cand_m, val_pack["static_pose_only"])

                m_f0 = _compute_metrics_from_logits(l_f0, y_va)
                m_pov = _compute_metrics_from_logits(l_pov, y_va)
                m_yaw10 = float(np.mean([_compute_metrics_from_logits(lg, y_va)["top1_accuracy"] for lg in (l_yp10, l_ym10)]))
                m_yaw20 = float(np.mean([_compute_metrics_from_logits(lg, y_va)["top1_accuracy"] for lg in (l_yp20, l_ym20)]))
                m_stat = _compute_metrics_from_logits(l_stat, y_va)
                m_f0_36 = _compute_metrics_from_logits(l_f0[:, :bench_k], y_va)
                m_pov_36 = _compute_metrics_from_logits(l_pov[:, :bench_k], y_va)

                score = (
                    0.20 * m_f0["top1_accuracy"]
                    + 0.20 * m_pov["top1_accuracy"]
                    + 0.14 * m_yaw10
                    + 0.14 * m_yaw20
                    + 0.14 * m_stat["top1_accuracy"]
                    + 0.18 * (0.5 * m_f0_36["top1_accuracy"] + 0.5 * m_pov_36["top1_accuracy"])
                    - 0.65 * (0.5 * m_f0["loss"] + 0.5 * m_pov["loss"])
                )
                if score > best_score:
                    best_score = score
                    best_state = {k: v.detach().cpu().clone() for k, v in cand_m.state_dict().items()}
                    best_epoch = epoch
                    best_val_snap = {
                        "source": src_name,
                        "joint_score": round(float(score), 4),
                        "val_open_front0_top1": m_f0["top1_accuracy"],
                        "val_open_pov45_top1": m_pov["top1_accuracy"],
                        "val_open_yaw10_top1": round(m_yaw10, 2),
                        "val_open_yaw20_top1": round(m_yaw20, 2),
                        "val_open_static_top1": m_stat["top1_accuracy"],
                        "val_bench36_front0_top1": m_f0_36["top1_accuracy"],
                        "val_bench36_pov45_top1": m_pov_36["top1_accuracy"],
                    }

        if epoch % 5 == 0 or epoch == cfg.epochs:
            elapsed = time.perf_counter() - t_start
            print(
                f"  [exp_3] epoch {epoch:03d}/{cfg.epochs} ({elapsed:.1f}s) | "
                f"best_ep={best_epoch} score={best_score:.2f} val_snap={best_val_snap}",
                flush=True,
            )

    assert best_state is not None
    model_cpu = OpenVocabSignNetGeo(
        num_classes=num_classes,
        num_coarse_groups=num_coarse,
        input_dim=cfg.input_dim,
        seq_len=cfg.seq_len,
        hidden_dim=cfg.hidden_dim,
        dropout=cfg.dropout,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
    ).to("cpu")
    model_cpu.load_state_dict(best_state)
    model_cpu.eval()
    return model_cpu, best_epoch, best_val_snap


def run_exp3_hybrid_fusion(
    cfg: Exp3HybridConfig,
    project_root: Optional[Path] = None,
) -> Dict[str, Any]:
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    # Mandatory thermal-safe CPU relief (BelowNormal priority + OMP=1 + torch threads=3)
    cpu_relief = set_low_cpu_impact(max_threads=cfg.cpu_threads)
    device = torch.device("cpu")

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    meta_json = _resolve(cfg.metadata_json)
    mmap_dir = _resolve(cfg.mmap_cache_dir)
    blind_json = _resolve(cfg.blind_holdout_json)
    out_dir = _resolve(cfg.output_dir)
    assert train_npz and val_npz and test_npz and meta_json and out_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "exp3_config.json")

    data = load_open_vocab_dataset(train_npz, val_npz, test_npz, meta_json, blind_holdout_json=blind_json)
    x_tr, y_tr, s_tr = data["x_tr"], data["y_tr"], data["s_tr"]
    x_va, y_va = data["x_va"], data["y_va"]
    x_te, y_te = data["x_te"], data["y_te"]
    num_classes = int(data["num_classes"])
    bench_k = min(36, num_classes)
    labels_list = data["labels_list"]
    labels_vi_map = data["labels_vi_map"]

    print(
        f"[exp_3] Dataset loaded (0 leakage verified): classes={num_classes}, "
        f"train={len(y_tr)}, val={len(y_va)}, test={len(y_te)} | "
        f"BelowNormal={cpu_relief['below_normal_applied']} threads={cpu_relief['torch_num_threads']}",
        flush=True,
    )

    angle_bank, mmap_cache_handle, mmap_info = load_or_build_angle_bank(
        train_npz=train_npz,
        mmap_cache_dir=mmap_dir,
        x_tr=x_tr,
        tr_pov45=data["tr_pov45"],
        cpu_threads=cfg.cpu_threads,
    )
    print(f"[exp_3] Multi-view bank ready: {mmap_info}", flush=True)
    val_pack = build_14view_multi_angle_stress_pack(x_va, seed=2026)

    try:
        # Step 1: Train or load neural backbone
        backbone_ckpt_path = _resolve(cfg.backbone_ckpt)
        if backbone_ckpt_path is not None and backbone_ckpt_path.exists():
            print(f"[exp_3] Loading pretrained backbone from {backbone_ckpt_path}...", flush=True)
            ckpt_raw = torch.load(backbone_ckpt_path, map_location="cpu", weights_only=False)
            sd_key = "backbone_state_dict" if "backbone_state_dict" in ckpt_raw else "model_state_dict"
            model_cpu = OpenVocabSignNetGeo(
                num_classes=int(ckpt_raw["num_classes"]),
                num_coarse_groups=int(ckpt_raw["num_coarse_groups"]),
                input_dim=cfg.input_dim,
                seq_len=cfg.seq_len,
                hidden_dim=int(ckpt_raw["config"].get("hidden_dim", cfg.hidden_dim)),
                dropout=cfg.dropout,
                cosine_scale_init=cfg.cosine_scale_init,
                canonicalize_single_left=cfg.canonicalize_single_left,
            ).to("cpu")
            model_cpu.load_state_dict(ckpt_raw[sd_key])
            model_cpu.eval()
            best_epoch = int(ckpt_raw.get("epoch", 0))
            best_val_snap = dict(ckpt_raw.get("best_val_snapshot", {}))
        else:
            model_cpu, best_epoch, best_val_snap = train_hybrid_backbone(
                cfg=cfg, data=data, angle_bank=angle_bank, val_pack=val_pack, device=device
            )

        # Step 2: Compute train-only multi-view prototypes (strictly zero val/test leakage!)
        print("[exp_3] Computing train-only multi-view prototypes (Neural + Bio SO(3) + 4-Phase)...", flush=True)
        onnx_protos = compute_onnx_hybrid_train_prototypes(
            model_cpu=model_cpu, angle_bank=angle_bank, y_tr=y_tr, num_classes=num_classes
        )
        proto_mat, proto_list = compute_train_neural_prototypes(
            model=model_cpu,
            angle_bank=angle_bank,
            y_tr=y_tr,
            labels_list=labels_list,
            labels_vi_map=labels_vi_map,
            device=torch.device("cpu"),
            phrase_flags_map=data["phrase_flags_map"],
        )

        hybrid_open_mod = OnnxHybridMultiViewFusionModule(
            base_model=model_cpu,
            emb_proto_front=onnx_protos["emb_proto_front"],
            emb_proto_pov=onnx_protos["emb_proto_pov"],
            emb_proto_static=onnx_protos["emb_proto_static"],
            bio_so3_proto=onnx_protos["bio_so3_proto"],
            bio_spatial_front=onnx_protos["bio_spatial_front"],
            bio_spatial_pov=onnx_protos["bio_spatial_pov"],
            phase_so3_proto=onnx_protos["phase_so3_proto"],
            out_classes=num_classes,
            lse_beta=cfg.proto_lse_beta,
        ).eval()

        hybrid_pub36_mod = OnnxHybridMultiViewFusionModule(
            base_model=model_cpu,
            emb_proto_front=onnx_protos["emb_proto_front"],
            emb_proto_pov=onnx_protos["emb_proto_pov"],
            emb_proto_static=onnx_protos["emb_proto_static"],
            bio_so3_proto=onnx_protos["bio_so3_proto"],
            bio_spatial_front=onnx_protos["bio_spatial_front"],
            bio_spatial_pov=onnx_protos["bio_spatial_pov"],
            phase_so3_proto=onnx_protos["phase_so3_proto"],
            out_classes=bench_k,
            lse_beta=cfg.proto_lse_beta,
        ).eval()

        # Step 3: Tune ONNX-native fusion strictly on frozen `val` (14-view pack incl. ±10°/±20°)
        print("[exp_3] Tuning ONNX-native 4-stream hybrid fusion strictly on frozen `val`...", flush=True)
        onnx_stream_names = ("neural", "emb_proto", "bio_proto", "phase_dtw", "static")
        val_open_streams: Dict[str, List[np.ndarray]] = {}
        val_pub36_streams: Dict[str, List[np.ndarray]] = {}
        val_motions_onnx: Dict[str, np.ndarray] = {}
        for vk, vseqs in val_pack.items():
            st_open = _predict_backbone_streams_torch(hybrid_open_mod, vseqs)
            st_pub = _predict_backbone_streams_torch(hybrid_pub36_mod, vseqs)
            val_open_streams[vk] = [st_open[n] for n in onnx_stream_names]
            val_pub36_streams[vk] = [st_pub[n] for n in onnx_stream_names]
            val_motions_onnx[vk] = st_open["motion_energy"]

        onnx_open_fusion_cfg = fit_calibrated_fusion_strictly_on_val(
            val_stream_packs=val_open_streams,
            val_motion_packs=val_motions_onnx,
            val_labels=y_va,
            stream_names=onnx_stream_names,
            static_stream_idx=4,
            prior_weights=(0.48, 0.20, 0.10, 0.08, 0.14),
            prior_reg=cfg.fusion_prior_reg,
        )
        hybrid_open_mod.set_fusion_params(
            stream_temps=onnx_open_fusion_cfg["stream_temps"],
            stream_weights=onnx_open_fusion_cfg["stream_weights"],
            static_gate_boost=onnx_open_fusion_cfg["static_gate_boost"],
            global_temp=onnx_open_fusion_cfg["global_temp"],
            fusion_mode=onnx_open_fusion_cfg["fusion_mode"],
        )

        onnx_pub36_fusion_cfg = fit_calibrated_fusion_strictly_on_val(
            val_stream_packs=val_pub36_streams,
            val_motion_packs=val_motions_onnx,
            val_labels=y_va,
            stream_names=onnx_stream_names,
            static_stream_idx=4,
            prior_weights=(0.44, 0.22, 0.12, 0.08, 0.14),
            prior_reg=cfg.fusion_prior_reg,
        )
        hybrid_pub36_mod.set_fusion_params(
            stream_temps=onnx_pub36_fusion_cfg["stream_temps"],
            stream_weights=onnx_pub36_fusion_cfg["stream_weights"],
            static_gate_boost=onnx_pub36_fusion_cfg["static_gate_boost"],
            global_temp=onnx_pub36_fusion_cfg["global_temp"],
            fusion_mode=onnx_pub36_fusion_cfg["fusion_mode"],
        )

        # Step 4: Fit train-only Stage-02 Geometry-92 + Vectorized Weighted Banded DTW Scorer
        print("[exp_3] Fitting train-only Stage-02 Geometry-92 + Vectorized Weighted Banded DTW...", flush=True)
        geo92_dtw_scorer = MultiViewGeo92DtwScorer(
            num_classes=bench_k,
            dtw_steps=cfg.dtw_steps,
            band_ratio=cfg.dtw_band_ratio,
            dtw_scale=cfg.dtw_scale,
            proto_scale=14.0,
            canonicalize_single_left=cfg.canonicalize_single_left,
        ).fit(angle_bank=angle_bank, y_tr=y_tr, s_tr=s_tr, active_class_limit=bench_k)

        py_stream_names = ("onnx_neural", "onnx_emb_proto", "geo92_cos_proto", "weighted_dtw", "static_pose_head")
        val_py_streams: Dict[str, List[np.ndarray]] = {}
        val_py_motions: Dict[str, np.ndarray] = {}
        for vk, vseqs in val_pack.items():
            g_scores = geo92_dtw_scorer.score_all_streams(vseqs, out_classes=bench_k)
            stat_comb = 0.65 * val_pub36_streams[vk][4] + 0.35 * g_scores["stat84_logits"]
            val_py_streams[vk] = [
                val_pub36_streams[vk][0],
                val_pub36_streams[vk][1],
                g_scores["geo92_logits"],
                g_scores["dtw_logits"],
                stat_comb,
            ]
            val_py_motions[vk] = val_motions_onnx[vk]

        py_hybrid_fusion_cfg = fit_calibrated_fusion_strictly_on_val(
            val_stream_packs=val_py_streams,
            val_motion_packs=val_py_motions,
            val_labels=y_va,
            stream_names=py_stream_names,
            static_stream_idx=4,
            prior_weights=(0.40, 0.20, 0.14, 0.12, 0.14),
            prior_reg=cfg.fusion_prior_reg,
        )

        # Step 5: Save PyTorch Checkpoint & Export ONNX FP32 + INT8 Bundles
        ckpt_path = out_dir / "exp3_hybrid_fusion_best.pth"
        torch.save(
            {
                "epoch": best_epoch,
                "backbone_state_dict": model_cpu.state_dict(),
                "hybrid_open_state_dict": hybrid_open_mod.state_dict(),
                "hybrid_pub36_state_dict": hybrid_pub36_mod.state_dict(),
                "config": cfg.to_dict(),
                "num_classes": num_classes,
                "num_coarse_groups": int(data["num_coarse_groups"]),
                "labels": labels_list,
                "labels_vi": labels_vi_map,
                "best_val_snapshot": best_val_snap,
                "onnx_open_fusion_cfg": onnx_open_fusion_cfg,
                "onnx_pub36_fusion_cfg": onnx_pub36_fusion_cfg,
                "py_hybrid_fusion_cfg": py_hybrid_fusion_cfg,
            },
            ckpt_path,
        )

        parity_sample = np.concatenate(
            [val_pack["front_0deg"][: min(24, len(x_va))], val_pack["ov5647_pov45"][: min(24, len(x_va))]],
            axis=0,
        )

        print("[exp_3] Exporting ONNX FP32 + INT8 bundles (open-vocab & public_compatible)...", flush=True)
        open_fp32 = out_dir / "signnet_exp3_hybrid_open_fp32.onnx"
        open_int8 = out_dir / "signnet_exp3_hybrid_open_int8.onnx"
        open_manifest = out_dir / "signnet_exp3_hybrid_open_manifest.json"
        open_onnx_gate = export_open_vocab_onnx_bundle(
            model=hybrid_open_mod,
            labels=labels_list,
            labels_vi=labels_vi_map,
            prototypes_list=proto_list,
            fp32_path=open_fp32,
            int8_path=open_int8,
            manifest_path=open_manifest,
            sample_input=parity_sample,
            calibration_temperature=onnx_open_fusion_cfg["global_temp"],
            max_abs_tol=cfg.max_abs_tol,
            min_int8_cosine=cfg.min_int8_cosine,
            max_int8_size_mb=cfg.max_int8_size_mb,
            max_cpu_latency_ms=cfg.max_cpu_latency_ms,
            extra_manifest_fields={
                "version": f"6.1.0-{cfg.experiment_name}-open{num_classes}",
                "architecture": "exp3_calibrated_hybrid_multiview_fusion",
                "fusionParams": onnx_open_fusion_cfg,
                "trainedAt": datetime.now(timezone.utc).isoformat(),
            },
        )

        pub_dir = out_dir / "public_compatible"
        pub_dir.mkdir(parents=True, exist_ok=True)
        pub_fp32 = pub_dir / "signnet_vsl_fp32.onnx"
        pub_int8 = pub_dir / "signnet_vsl_int8.onnx"
        pub_manifest = pub_dir / "signnet_vsl_manifest.json"
        pub_onnx_gate = export_open_vocab_onnx_bundle(
            model=hybrid_pub36_mod,
            labels=list(labels_list[:bench_k]),
            labels_vi=dict(labels_vi_map),
            prototypes_list=proto_list,
            fp32_path=pub_fp32,
            int8_path=pub_int8,
            manifest_path=pub_manifest,
            sample_input=parity_sample,
            calibration_temperature=onnx_pub36_fusion_cfg["global_temp"],
            max_abs_tol=cfg.max_abs_tol,
            min_int8_cosine=cfg.min_int8_cosine,
            max_int8_size_mb=cfg.max_int8_size_mb,
            max_cpu_latency_ms=cfg.max_cpu_latency_ms,
            extra_manifest_fields={
                "version": f"6.1.0-{cfg.experiment_name}-public36-open{num_classes}proto",
                "architecture": "exp3_calibrated_hybrid_multiview_fusion_public36",
                "openVocabClassCount": num_classes,
                "fusionParams": onnx_pub36_fusion_cfg,
                "trainedAt": datetime.now(timezone.utc).isoformat(),
            },
        )

        # =====================================================================
        # Step 6: FROZEN POST-SELECTION EVALUATION (VAL & TEST, ALL 14 VIEWS)
        # =====================================================================
        print("[exp_3] Evaluating frozen models on ALL 14 multi-angle views (val & test)...", flush=True)
        test_pack = build_14view_multi_angle_stress_pack(x_te, seed=2026)
        bench_labels = list(labels_list[:bench_k])

        def _eval_split_all_modes(pack: Dict[str, np.ndarray], y_true: np.ndarray) -> Dict[str, Any]:
            onnx_pub36_logits: Dict[str, np.ndarray] = {}
            onnx_open_logits: Dict[str, np.ndarray] = {}
            neural_only_36_logits: Dict[str, np.ndarray] = {}
            py_hybrid_36_logits: Dict[str, np.ndarray] = {}

            for vk, vseqs in pack.items():
                lg_pub, _ = _onnx_predict_dual_batched(pub_int8, vseqs)
                onnx_pub36_logits[vk] = lg_pub

                lg_open, _ = _onnx_predict_dual_batched(open_int8, vseqs)
                onnx_open_logits[vk] = lg_open

                st_pub = _predict_backbone_streams_torch(hybrid_pub36_mod, vseqs)
                neural_only_36_logits[vk] = st_pub["neural"]

                g_scores = geo92_dtw_scorer.score_all_streams(vseqs, out_classes=bench_k)
                stat_comb = 0.65 * st_pub["static"] + 0.35 * g_scores["stat84_logits"]
                py_streams = [
                    st_pub["neural"],
                    st_pub["emb_proto"],
                    g_scores["geo92_logits"],
                    g_scores["dtw_logits"],
                    stat_comb,
                ]
                py_hybrid_36_logits[vk] = _fuse_streams_np(
                    stream_logits=py_streams,
                    stream_temps=py_hybrid_fusion_cfg["stream_temps"],
                    stream_weights=py_hybrid_fusion_cfg["stream_weights"],
                    motion_energy=st_pub["motion_energy"],
                    static_stream_idx=py_hybrid_fusion_cfg["static_stream_idx"],
                    static_gate_boost=py_hybrid_fusion_cfg["static_gate_boost"],
                    global_temp=py_hybrid_fusion_cfg["global_temp"],
                    fusion_mode=py_hybrid_fusion_cfg["fusion_mode"],
                )

            return {
                "neural_only_bench36": _summarize_14view_metrics(neural_only_36_logits, y_true, label_names=bench_labels),
                "onnx_int8_hybrid_bench36": _summarize_14view_metrics(onnx_pub36_logits, y_true, label_names=bench_labels),
                "onnx_int8_hybrid_open_vocab": _summarize_14view_metrics(onnx_open_logits, y_true),
                "python_full_4stream_geo92_dtw_bench36": _summarize_14view_metrics(py_hybrid_36_logits, y_true, label_names=bench_labels),
            }

        val_results = _eval_split_all_modes(val_pack, y_va)
        test_results = _eval_split_all_modes(test_pack, y_te)

        # Closed-set / calibrated-user multi-angle retention (0°, ±10°, ±20°, ±30°, POV45) across ALL classes & core 36
        closed_open_views: Dict[str, Any] = {}
        closed_core36_views: Dict[str, Any] = {}
        core_mask = y_tr < bench_k
        ref_open_pred: Optional[np.ndarray] = None
        ref_core_pred: Optional[np.ndarray] = None

        for vk in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45"):
            if vk in angle_bank:
                seqs_v = np.asarray(angle_bank[vk], dtype=np.float32)
                lg_o, emb_o = _onnx_predict_dual_batched(open_int8, seqs_v)
                m_o = _compute_metrics_from_logits(lg_o, y_tr)
                p_o = np.argmax(lg_o, axis=1)
                if vk == "front_0":
                    ref_open_pred = p_o
                agr_o = float(np.mean(p_o == ref_open_pred) * 100.0) if ref_open_pred is not None else 100.0
                p_cos = (emb_o / (np.linalg.norm(emb_o, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
                m_p = _compute_metrics_from_logits(p_cos * 14.0, y_tr)
                closed_open_views[vk] = {
                    "onnx_open_top1": m_o["top1_accuracy"],
                    "onnx_open_top5": m_o["top5_accuracy"],
                    "onnx_open_loss": m_o["loss"],
                    "proto_open_top1": m_p["top1_accuracy"],
                    "agreement_vs_front0_pct": round(agr_o, 2),
                }

                lg_c, _ = _onnx_predict_dual_batched(pub_int8, seqs_v[core_mask])
                m_c = enrich_metrics_with_ece(lg_c, y_tr[core_mask])
                p_c = np.argmax(lg_c, axis=1)
                if vk == "front_0":
                    ref_core_pred = p_c
                agr_c = float(np.mean(p_c == ref_core_pred) * 100.0) if ref_core_pred is not None else 100.0
                closed_core36_views[vk] = {
                    "top1_accuracy": m_c["top1_accuracy"],
                    "top5_accuracy": m_c["top5_accuracy"],
                    "loss": m_c["loss"],
                    "ece": m_c["ece"],
                    "agreement_vs_front0_pct": round(agr_c, 2),
                }

        # Generalization gap diagnostics (Section B Q4)
        tr_core_f0 = closed_core36_views["front_0"]
        va_pub_f0 = val_results["onnx_int8_hybrid_bench36"]
        te_pub_f0 = test_results["onnx_int8_hybrid_bench36"]
        generalization_diagnostics = {
            "train_core36_front0_top1": tr_core_f0["top1_accuracy"],
            "train_core36_front0_loss": tr_core_f0["loss"],
            "val_core36_front0_top1": va_pub_f0["front_0deg_top1"],
            "val_core36_front0_loss": va_pub_f0["front_0deg_loss"],
            "val_core36_front0_ece": va_pub_f0["front_0deg_ece"],
            "test_core36_front0_top1": te_pub_f0["front_0deg_top1"],
            "test_core36_front0_loss": te_pub_f0["front_0deg_loss"],
            "test_core36_front0_ece": te_pub_f0["front_0deg_ece"],
            "train_val_acc_gap": round(tr_core_f0["top1_accuracy"] - va_pub_f0["front_0deg_top1"], 2),
            "train_test_acc_gap": round(tr_core_f0["top1_accuracy"] - te_pub_f0["front_0deg_top1"], 2),
        }
    finally:
        if mmap_cache_handle is not None and hasattr(mmap_cache_handle, "close"):
            mmap_cache_handle.close()
        del angle_bank
        gc.collect()

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "experiment_name": cfg.experiment_name,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "cpu_thermal_relief": cpu_relief,
        "mmap_cache": mmap_info,
        "integrity": data["integrity"],
        "dataset_summary": {
            "num_classes": num_classes,
            "benchmark_classes": bench_k,
            "train_samples": int(len(y_tr)),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
        },
        "best_epoch": best_epoch,
        "best_val_snapshot": best_val_snap,
        "fusion_calibration_val_only": {
            "onnx_open_vocab": onnx_open_fusion_cfg,
            "onnx_public36": onnx_pub36_fusion_cfg,
            "python_4stream_geo92_dtw": py_hybrid_fusion_cfg,
        },
        "generalization_diagnostics": generalization_diagnostics,
        "artifacts": {
            "checkpoint_path": str(ckpt_path),
            "open_fp32_onnx": str(open_fp32),
            "open_int8_onnx": str(open_int8),
            "open_manifest_json": str(open_manifest),
            "public_compatible_fp32_onnx": str(pub_fp32),
            "public_compatible_int8_onnx": str(pub_int8),
            "public_compatible_manifest_json": str(pub_manifest),
        },
        "onnx_hardware_gate": {
            "open_vocab": open_onnx_gate,
            "public_compatible": pub_onnx_gate,
        },
        "frozen_val_14view": val_results,
        "frozen_test_14view": test_results,
        "closed_set_calibrated_user_all_classes": closed_open_views,
        "closed_set_calibrated_user_core36": closed_core36_views,
    }
    summary_path = out_dir / "exp3_hybrid_fusion_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def _print_compact_summary(res: Dict[str, Any]) -> None:
    print("\n================ EXP_3 HYBRID MULTI-VIEW FUSION (14-VIEW) SUMMARY ================")
    print(
        f"[SYS] BelowNormal={res['cpu_thermal_relief']['below_normal_applied']} | "
        f"threads={res['cpu_thermal_relief']['torch_num_threads']} | "
        f"mmap_cache={res['mmap_cache']['mmap_cache_used']}"
    )
    for mode_name in (
        "neural_only_bench36",
        "onnx_int8_hybrid_bench36",
        "python_full_4stream_geo92_dtw_bench36",
        "onnx_int8_hybrid_open_vocab",
    ):
        v = res["frozen_val_14view"][mode_name]
        t = res["frozen_test_14view"][mode_name]
        print(
            f"[{mode_name}]\n"
            f"  VAL : Front={v['front_0deg_top1']:.2f}% | ±10°={v['yaw_pm10_mean_top1']:.2f}% (dis={v['yaw_pm10_disagreement_pct']:.1f}%) | "
            f"±20°={v['yaw_pm20_mean_top1']:.2f}% (dis={v['yaw_pm20_disagreement_pct']:.1f}%) | "
            f"±20-30°={v['yaw_pm20_30_mean_top1']:.2f}% | POV45={v['ov5647_pov45_top1']:.2f}% | "
            f"Var10-20={v['pose_var_10_20pct_mean_top1']:.2f}% | Static={v['static_pose_only_top1']:.2f}% | "
            f"Left={v['left_hand_mirrored_top1']:.2f}% | ScaleCons={v['scale_05x_20x_mean_consistency']:.1f}%\n"
            f"  TEST: Front={t['front_0deg_top1']:.2f}% | ±10°={t['yaw_pm10_mean_top1']:.2f}% (dis={t['yaw_pm10_disagreement_pct']:.1f}%) | "
            f"±20°={t['yaw_pm20_mean_top1']:.2f}% (dis={t['yaw_pm20_disagreement_pct']:.1f}%) | "
            f"±20-30°={t['yaw_pm20_30_mean_top1']:.2f}% | POV45={t['ov5647_pov45_top1']:.2f}% | "
            f"Var10-20={t['pose_var_10_20pct_mean_top1']:.2f}% | Static={t['static_pose_only_top1']:.2f}% | "
            f"Left={t['left_hand_mirrored_top1']:.2f}% | ScaleCons={t['scale_05x_20x_mean_consistency']:.1f}%"
        )
    c36 = res["closed_set_calibrated_user_core36"]
    print(
        f"[CLOSED-SET CALIBRATED CORE36] Front={c36['front_0']['top1_accuracy']:.2f}% | "
        f"+10°={c36.get('yaw_p10',{}).get('top1_accuracy',0):.2f}% | -10°={c36.get('yaw_m10',{}).get('top1_accuracy',0):.2f}% | "
        f"+20°={c36.get('yaw_p20',{}).get('top1_accuracy',0):.2f}% | -20°={c36.get('yaw_m20',{}).get('top1_accuracy',0):.2f}% | "
        f"POV45={c36.get('pov45',{}).get('top1_accuracy',0):.2f}%"
    )
    pub_hw = res["onnx_hardware_gate"]["public_compatible"]
    open_hw = res["onnx_hardware_gate"]["open_vocab"]
    print(
        f"[ONNX INT8 HW GATE]\n"
        f"  public36: size={pub_hw['int8_size_mb']}MB | mean={pub_hw['int8_cpu_latency_mean_ms']}ms p50={pub_hw['int8_cpu_latency_p50_ms']}ms | "
        f"cos={pub_hw['int8_cosine']} | argmax={pub_hw['int8_argmax_match_pct']}% | fp32_diff={pub_hw['fp32_parity']['max_abs_diff']} | pass={pub_hw['passed']}\n"
        f"  open500 : size={open_hw['int8_size_mb']}MB | mean={open_hw['int8_cpu_latency_mean_ms']}ms p50={open_hw['int8_cpu_latency_p50_ms']}ms | "
        f"cos={open_hw['int8_cosine']} | argmax={open_hw['int8_argmax_match_pct']}% | fp32_diff={open_hw['fp32_parity']['max_abs_diff']} | pass={open_hw['passed']}"
    )
    print("==================================================================================\n", flush=True)


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Experiment exp_3: Calibrated Hybrid Multi-View Fusion")
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--experiment-name", type=str, default="exp_3_hybrid_fusion")
    parser.add_argument("--train-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_train.npz")
    parser.add_argument("--val-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_val.npz")
    parser.add_argument("--test-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_test.npz")
    parser.add_argument("--metadata-json", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_metadata.json")
    parser.add_argument("--mmap-cache-dir", type=str, default="data/pipeline/open_vocab_500/mmap_cache")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/sweep_exp_3")
    parser.add_argument("--epochs", type=int, default=65)
    parser.add_argument("--hidden-dim", type=int, default=96)
    parser.add_argument("--seed", type=int, default=303)
    parser.add_argument("--cpu-threads", type=int, default=3)
    parser.add_argument("--backbone-ckpt", type=str, default=None)
    args = parser.parse_args(argv)

    cfg = Exp3HybridConfig(
        experiment_name=args.experiment_name,
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        metadata_json=args.metadata_json,
        mmap_cache_dir=args.mmap_cache_dir,
        output_dir=args.output_dir,
        epochs=args.epochs,
        hidden_dim=args.hidden_dim,
        seed=args.seed,
        cpu_threads=args.cpu_threads,
        backbone_ckpt=args.backbone_ckpt,
    )
    res = run_exp3_hybrid_fusion(cfg, project_root=Path(args.project_root))
    _print_compact_summary(res)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
