"""
Experiment exp_2 — Dual-Stream Temporal Attention/Transformer + Multi-View SupCon + Cross-Angle Symmetric KL.

Stage s05_train experimental architecture (`sweep_exp_2`) optimizing specifically for:
1. Continuous temporal dynamics (multi-scale velocity dt=1/dt=3, 2nd-order acceleration,
   Dual-Scale Conformer-lite depthwise Conv1D k=3/k=5 + Pre-LN Multi-Head Temporal Self-Attention,
   multi-query onset/peak/offset attentive pooling).
2. OV5647 POV45 parity & ±10°/±20°/±30° multi-angle invariance:
   - Stream A (View-Invariant Intrinsic SO(3) Stream): chirality-aligned intrinsic local-frame
     handshape coordinates (projected onto each hand's anatomical palm-outward basis), SO(3) 3D
     pairwise hand distances, flexion/spread/tip/pinch geometry, view-sign-aligned signing height,
     and intrinsic multi-scale kinematics — mathematically invariant to 3D camera rotations.
   - Stream B (Spatial-Temporal Trajectory & Context Stream): full wrist trajectory, signing height,
     palm orientation, inter-hand geometry, and multi-scale spatial kinematics.
   - Dedicated Static Pose-Only Branch operating purely on view-invariant per-frame features.
   - Cross-Angle Symmetric KL (Front 0° <-> POV45 / ±10° / ±20° / ±30°) + Cross-Stream Mutual
     Sym-KL + Multi-View Supervised Contrastive (SupCon) loss.
   - Optional `val`-selected Train-Only Prototype-Blended Classifier Calibration (0 extra params/latency,
     0 test leakage) to sharpen 1-shot/few-shot open-vocab decision boundaries.
3. Strict zero-leakage & CPU/RAM thermal relief discipline:
   - Calls `set_low_cpu_impact(max_threads=3)` (`BELOW_NORMAL_PRIORITY_CLASS`, `OMP_NUM_THREADS=1`,
     `MKL_NUM_THREADS=1`, `torch.set_num_threads(3)`) & `num_workers=0`.
   - Loads pre-computed `0°/±10°/±20°/±30°/POV45` views from OS memory-mapped `mmap_feature_cache`
     (`RAM + Windows pagefile`) so 3D rotations are never recomputed every epoch.
   - Checkpoint selection, prototype blend alpha, & temperature calibration STRICTLY on frozen `val`.
   - Writes ONLY under `data/pipeline/experiments/sweep_exp_2/`; NEVER touches `public/models/`
     or `models/model_registry.json`.
"""

from __future__ import annotations

import argparse
import copy
import gc
import hashlib
import json
import math
import time
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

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
from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.pipeline.s02_geometry.mmap_feature_cache import (
    DEFAULT_MULTIVIEW_NAMES,
    load_multiview_mmap_cache,
    set_low_cpu_impact,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    apply_user_pose_variance_162,
    rotate_observer_162_camera_3d,
)
from src.khkt_signcam.pipeline.s05_train.dataset import (
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import TemperatureScaler
from src.khkt_signcam.pipeline.s05_train.geometry_features import (
    DYNAMIC_GEO_DIM,
    SALIENT_HAND_INDICES,
    DifferentiableGeometryExtractor,
    _cross3,
    _safe_normalize,
    _temporal_smooth3,
)
from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
    SO3_TOTAL_DIM,
    ArcMarginCosineHead,
    SO3RotationInvariantHandBlock,
    _focal_ce,
    _multi_view_supcon_loss,
    _predict_dual,
    _update_ema,
    compute_train_neural_prototypes,
    export_open_vocab_onnx_bundle,
    load_open_vocab_dataset,
)
from src.khkt_signcam.pipeline.s05_train.signnet_geo import CosineClassifierHead
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_prediction_agreement,
    enrich_metrics_with_ece,
)
from src.khkt_signcam.pipeline.s06_eval_gates.multi_angle_eval import evaluate_onnx_multi_angle


# View-invariant indices inside `static_feats` (157 dims):
# Hand block (65 dims each):
#   [0:15] flexion, [15:19] spread, [19:25] palm_basis (world-rot), [25:30] tip_dists,
#   [30:34] pinch_dists, [34:64] salient_world_xyz (world-rot), [64:65] pres
# Arm block (11 dims each, offsets 130 & 141):
#   [0] pres, [1:3] centered_wxy, [3:5] wrist_rel_shoulder (view-sign-aligned!), [5:7] upper_unit, [7:9] lower_unit, [9:11] elbow+elev angles
# Inter-hand block (5 dims, offset 152):
#   [0] both_pres, [1:4] inter_unit (world-rot), [4] inter_ratio
_L_INV_IDX = list(range(0, 19)) + list(range(25, 34)) + [64]                          # 29 dims
_R_INV_IDX = [65 + i for i in _L_INV_IDX]                                              # 29 dims
_ARM_INTER_INV_IDX = [130, 133, 134, 139, 140, 141, 144, 145, 150, 151, 152, 156]      # 12 dims (incl. view-aligned signing height)
INTRINSIC_STATIC_SLICE_IDX: Tuple[int, ...] = tuple(_L_INV_IDX + _R_INV_IDX + _ARM_INTER_INV_IDX)  # 70 dims

LOCAL_FRAME_HAND_DIM = len(SALIENT_HAND_INDICES) * 3 * 2  # 60 dims (10 pts * 3 * 2 hands)
INTRINSIC_STATIC_DIM = len(INTRINSIC_STATIC_SLICE_IDX) + LOCAL_FRAME_HAND_DIM + SO3_TOTAL_DIM  # 70 + 60 + 56 = 186
INTRINSIC_DYN_DIM = INTRINSIC_STATIC_DIM + SO3_TOTAL_DIM * 3  # 186 + 168 (v1, v3, acc on SO3) = 354
SPATIAL_DYN_DIM = DYNAMIC_GEO_DIM + SO3_TOTAL_DIM + 59 + 59  # 216 + 56 + 59 (vel_dt3) + 59 (acc) = 390


@dataclass(frozen=True)
class TemporalAttnExpConfig:
    """Immutable configuration for exp_2 Dual-Stream Temporal Transformer sweep."""

    experiment_name: str = "exp_2_dual_temporal_attn"
    train_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_train.npz"
    val_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_val.npz"
    test_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_test.npz"
    metadata_json: str = "data/pipeline/open_vocab_500/open_vocab_500_metadata.json"
    mmap_cache_dir: str = "data/pipeline/open_vocab_500/mmap_cache"
    blind_holdout_json: str = "data/pipeline/backtest_blind/blind_holdout_ids.json"
    output_dir: str = "data/pipeline/experiments/sweep_exp_2"

    # Architecture (compact 1-layer dual-scale ConformerLite per stream: ~2.3ms INT8 CPU, ~1.1MB INT8)
    input_dim: int = 162
    seq_len: int = 35
    d_model: int = 96
    num_heads: int = 4
    num_layers: int = 1
    ffn_mult: int = 2
    dropout: float = 0.16
    drop_path: float = 0.05
    cosine_scale_init: float = 16.0
    arcface_margin: float = 0.12
    canonicalize_single_left: bool = True

    # Training schedule
    epochs: int = 70
    batch_size: int = 48
    samples_per_class_per_epoch: int = 1
    benchmark36_boost: int = 12
    lr: float = 2.2e-3
    weight_decay: float = 1.2e-2
    label_smoothing: float = 0.05
    focal_gamma: float = 1.10
    ema_decay: float = 0.95
    seed: int = 2026

    # Multi-view / Dual-stream / Cross-angle loss weights
    lambda_stream_a: float = 0.45
    lambda_stream_b: float = 0.35
    lambda_static: float = 0.55
    lambda_coarse: float = 0.20
    lambda_bench36: float = 0.80
    lambda_supcon: float = 0.35
    supcon_temperature: float = 0.12
    lambda_cross_angle_kl: float = 0.85
    lambda_cross_stream_kl: float = 0.35
    kl_temperature: float = 1.5
    lambda_view_emb_cos: float = 0.60

    # Augmentation (POV45 parity + ±10°/±20°/±30° + continuous temporal dynamics + 5-20% variance)
    pov_pair_prob: float = 0.42
    yaw_pair_prob: float = 0.40
    static_hold_prob: float = 0.28
    left_mirror_prob: float = 0.38
    scale_aug_range: Tuple[float, float] = (0.52, 1.92)
    noise_std_range: Tuple[float, float] = (0.012, 0.14)
    fps_drop_prob: float = 0.42
    temporal_mask_prob: float = 0.30
    max_temporal_mask_frames: int = 4

    # Hardware & ONNX gates (STRICT BelowNormal + max_threads=3 + num_workers=0)
    cpu_threads: int = 3
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    tags: Tuple[str, ...] = field(
        default_factory=lambda: (
            "exp_2",
            "dual_stream_transformer",
            "multi_view_supcon",
            "cross_angle_sym_kl",
            "pov45_parity",
            "mmap_cache",
            "below_normal_cpu",
        )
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


class POVCanonicalKinematicsBlock(nn.Module):
    """
    ONNX opset-14 safe dual-stream geometric + continuous temporal kinematics extractor.

    Produces:
    - `intrinsic_static` (B, T, 186): chirality-aligned SO(3) camera-rotation, scale, and
      handedness invariant handshape + view-sign-aligned signing height representation.
    - `intrinsic_dyn` (B, T, 354): `intrinsic_static` + multi-scale intrinsic kinematics
      (dt=1 velocity, dt=3 continuous stroke velocity, 2nd-order acceleration).
    - `spatial_dyn` (B, T, 390): full observer/POV spatial trajectory + SO(3) + multi-scale
      dt=1/dt=3 velocity and acceleration.
    - `active_mask` (B, T, 1) and `motion_energy` (B, 1).
    """

    def __init__(self, canonicalize_single_left: bool = True, eps: float = 1e-5) -> None:
        super().__init__()
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self.eps = float(eps)
        self.geo = DifferentiableGeometryExtractor(canonicalize_single_left=canonicalize_single_left, eps=eps)
        self.so3 = SO3RotationInvariantHandBlock(canonicalize_single_left=canonicalize_single_left, eps=eps)
        self.register_buffer("salient_idx", torch.tensor(SALIENT_HAND_INDICES, dtype=torch.long))
        self.register_buffer("intrinsic_slice_idx", torch.tensor(INTRINSIC_STATIC_SLICE_IDX, dtype=torch.long))

    def _local_hand_frame_coords(self, pts: torch.Tensor, pres: torch.Tensor, is_left: bool = False) -> torch.Tensor:
        """
        Project 10 salient palm-normalized landmarks onto each hand's anatomical palm-outward
        orthonormal basis (e1: wrist->index_mcp, e3: palm outward normal, e2: e3 x e1).
        Mathematically invariant to ANY 3D yaw/pitch/roll camera rotation (Front 0° == POV45 == Yaw ±10/20/30°)
        and chirality-aligned across left/right hands.
        """
        wrist = pts[:, :, 0:1, :]
        rel = pts - wrist
        mcp_mid = rel[:, :, 9:10, :]
        palm = torch.clamp(torch.sqrt(torch.sum(mcp_mid * mcp_mid, dim=-1, keepdim=True) + self.eps * self.eps), min=1e-4)
        norm_pts = rel / palm

        v_idx = norm_pts[:, :, 5, :]
        v_pnk = norm_pts[:, :, 17, :]
        e1 = _safe_normalize(v_idx, eps=self.eps)
        e3 = _safe_normalize(_cross3(v_idx, v_pnk), eps=self.eps)
        if is_left:
            e3 = -e3
        e2 = _safe_normalize(_cross3(e3, e1), eps=self.eps)

        sal = torch.index_select(norm_pts, 2, self.salient_idx)
        c1 = torch.sum(sal * e1.unsqueeze(2), dim=-1)
        c2 = torch.sum(sal * e2.unsqueeze(2), dim=-1)
        c3 = torch.sum(sal * e3.unsqueeze(2), dim=-1)
        local_xyz = torch.clamp(torch.stack([c1, c2, c3], dim=-1), -3.5, 3.5)
        return local_xyz.reshape(pts.shape[0], pts.shape[1], -1) * pres

    @staticmethod
    def _central_diff_k(seq: torch.Tensor, step: int) -> torch.Tensor:
        """Multi-scale central finite difference with edge clamping (ONNX opset-14 safe)."""
        k = int(step)
        pad_l = seq[:, 0:1, :].repeat(1, k, 1)
        pad_r = seq[:, -1:, :].repeat(1, k, 1)
        prev_s = torch.cat([pad_l, seq[:, :-k, :]], dim=1)
        next_s = torch.cat([seq[:, k:, :], pad_r], dim=1)
        return 0.5 * (next_s - prev_s)

    def forward(self, x: torch.Tensor) -> Dict[str, torch.Tensor]:
        g = self.geo(x)
        so3_d = self.so3(x)

        _, _, l_pts, l_pres, r_pts, r_pres = self.geo._canonicalize_hands(x)
        l_local = self._local_hand_frame_coords(l_pts, l_pres, is_left=True)
        r_local = self._local_hand_frame_coords(r_pts, r_pres, is_left=False)
        local_coords = _temporal_smooth3(torch.cat([l_local, r_local], dim=-1))

        inv_geo = torch.index_select(g["static_feats"], 2, self.intrinsic_slice_idx)
        intrinsic_static = torch.cat([inv_geo, local_coords, so3_d], dim=-1)

        so3_v1 = self._central_diff_k(so3_d, step=1)
        so3_v3 = self._central_diff_k(so3_d, step=3)
        so3_acc = self._central_diff_k(so3_v1, step=1)
        intrinsic_dyn = torch.cat([intrinsic_static, so3_v1, so3_v3, so3_acc], dim=-1)

        vel_feats = g["vel_feats"]
        vel_dt3 = _temporal_smooth3(self._central_diff_k(vel_feats, step=2))
        vel_acc = self._central_diff_k(vel_feats, step=1)
        spatial_dyn = torch.cat([g["dynamic_feats"], so3_d, vel_dt3, vel_acc], dim=-1)

        return {
            "intrinsic_static": intrinsic_static,
            "intrinsic_dyn": intrinsic_dyn,
            "spatial_dyn": spatial_dyn,
            "active_mask": g["active_mask"],
            "motion_energy": g["motion_energy"],
        }


class DropPath(nn.Module):
    """Per-sample stochastic depth regularization (identity during eval/ONNX export)."""

    def __init__(self, drop_prob: float = 0.0) -> None:
        super().__init__()
        self.drop_prob = float(drop_prob)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        if self.drop_prob <= 0.0 or not self.training:
            return x
        keep_prob = 1.0 - self.drop_prob
        shape = (x.shape[0],) + (1,) * (x.ndim - 1)
        rand = keep_prob + torch.rand(shape, dtype=x.dtype, device=x.device)
        mask = torch.floor(rand)
        return x * (mask / keep_prob)


class ExplicitTemporalMHA(nn.Module):
    """Pure ONNX opset-14 safe Multi-Head Temporal Self-Attention with explicit key-padding masking."""

    def __init__(self, d_model: int, num_heads: int = 4, dropout: float = 0.18) -> None:
        super().__init__()
        if d_model % num_heads != 0:
            raise ValueError(f"d_model={d_model} must be divisible by num_heads={num_heads}")
        self.d_model = int(d_model)
        self.num_heads = int(num_heads)
        self.d_head = self.d_model // self.num_heads
        self.scale = 1.0 / math.sqrt(float(self.d_head))

        self.qkv = nn.Linear(d_model, d_model * 3, bias=True)
        self.proj = nn.Linear(d_model, d_model, bias=True)
        self.attn_drop = nn.Dropout(dropout)
        self.proj_drop = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
        b_sz, t_len, c = x.shape
        qkv = self.qkv(x).reshape(b_sz, t_len, 3, self.num_heads, self.d_head)
        q = qkv[:, :, 0, :, :].transpose(1, 2)
        k = qkv[:, :, 1, :, :].transpose(1, 2)
        v = qkv[:, :, 2, :, :].transpose(1, 2)

        attn_logits = torch.matmul(q, k.transpose(-2, -1)) * self.scale
        key_bias = (active_mask.squeeze(-1) - 1.0) * 1e4
        attn_logits = attn_logits + key_bias.unsqueeze(1).unsqueeze(2)

        attn_weights = self.attn_drop(torch.softmax(attn_logits, dim=-1))
        out = torch.matmul(attn_weights, v)
        out = out.transpose(1, 2).reshape(b_sz, t_len, c)
        return self.proj_drop(self.proj(out))


class DualScaleConformerLiteBlock(nn.Module):
    """
    Lightweight Dual-Scale Conformer Temporal Transformer Block:
      1. Multi-scale Depthwise-Separable Conv1D (parallel k=3 + k=5) for fast & slow stroke continuity.
      2. Pre-LN Explicit Multi-Head Temporal Self-Attention for global phrase/sentence dynamics.
      3. Pre-LN GELU FFN with DropPath regularization.
    """

    def __init__(
        self,
        d_model: int,
        num_heads: int = 4,
        ffn_mult: int = 2,
        dropout: float = 0.18,
        drop_path: float = 0.06,
    ) -> None:
        super().__init__()
        self.norm_conv = nn.LayerNorm(d_model)
        self.dw_conv3 = nn.Conv1d(d_model, d_model, kernel_size=3, padding=1, groups=d_model)
        self.dw_conv5 = nn.Conv1d(d_model, d_model, kernel_size=5, padding=2, groups=d_model)
        self.pw_conv = nn.Conv1d(d_model, d_model, kernel_size=1)
        self.conv_drop = nn.Dropout(dropout)

        self.norm_attn = nn.LayerNorm(d_model)
        self.attn = ExplicitTemporalMHA(d_model, num_heads=num_heads, dropout=dropout)

        self.norm_ffn = nn.LayerNorm(d_model)
        ffn_dim = d_model * int(ffn_mult)
        self.ffn = nn.Sequential(
            nn.Linear(d_model, ffn_dim),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(ffn_dim, d_model),
            nn.Dropout(dropout),
        )
        self.drop_path = DropPath(drop_path)

    def forward(self, x: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
        hc = self.norm_conv(x).transpose(1, 2)
        hc = 0.5 * (self.dw_conv3(hc) + self.dw_conv5(hc))
        hc = self.pw_conv(F.gelu(hc)).transpose(1, 2)
        x = x + self.drop_path(self.conv_drop(hc))

        x = x + self.drop_path(self.attn(self.norm_attn(x), active_mask))
        x = x + self.drop_path(self.ffn(self.norm_ffn(x)))
        return x


class MultiQueryTemporalPool(nn.Module):
    """2-query attentive pooling (onset/peak + offset/hold) + masked temporal mean pool."""

    def __init__(self, d_model: int, dropout: float = 0.18) -> None:
        super().__init__()
        self.attn_scores = nn.Linear(d_model, 2)
        self.out_norm = nn.LayerNorm(d_model * 3)
        self.out_proj = nn.Sequential(
            nn.Dropout(dropout),
            nn.Linear(d_model * 3, d_model),
            nn.LayerNorm(d_model),
            nn.GELU(),
        )

    def forward(self, h: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
        mask_bias = (active_mask - 1.0) * 1e4
        weights = torch.softmax(self.attn_scores(h) + mask_bias, dim=1)
        q1 = torch.sum(h * weights[:, :, 0:1], dim=1)
        q2 = torch.sum(h * weights[:, :, 1:2], dim=1)
        denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        mean_p = torch.sum(h * active_mask, dim=1) / denom
        return self.out_proj(self.out_norm(torch.cat([q1, q2, mean_p], dim=-1)))


def _build_sinusoidal_pe(seq_len: int, d_model: int) -> torch.Tensor:
    pos = torch.arange(seq_len, dtype=torch.float32).unsqueeze(1)
    div = torch.exp(torch.arange(0, d_model, 2, dtype=torch.float32) * (-math.log(10000.0) / float(d_model)))
    pe = torch.zeros(1, seq_len, d_model, dtype=torch.float32)
    pe[0, :, 0::2] = torch.sin(pos * div)
    pe[0, :, 1::2] = torch.cos(pos * div)
    return pe * 0.15


class TemporalTransformerStream(nn.Module):
    """Single Temporal Transformer stream: InputNorm -> LinearStem + SinusoidalPE -> ConformerLite -> MultiQueryPool."""

    def __init__(
        self,
        in_dim: int,
        seq_len: int,
        d_model: int,
        num_heads: int = 4,
        num_layers: int = 1,
        ffn_mult: int = 2,
        dropout: float = 0.18,
        drop_path: float = 0.06,
    ) -> None:
        super().__init__()
        self.in_norm = nn.LayerNorm(in_dim)
        self.in_proj = nn.Sequential(
            nn.Linear(in_dim, d_model),
            nn.LayerNorm(d_model),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        self.register_buffer("pos_enc", _build_sinusoidal_pe(seq_len, d_model))
        self.blocks = nn.ModuleList(
            [
                DualScaleConformerLiteBlock(
                    d_model=d_model,
                    num_heads=num_heads,
                    ffn_mult=ffn_mult,
                    dropout=dropout,
                    drop_path=drop_path * float(i + 1) / max(1, num_layers),
                )
                for i in range(num_layers)
            ]
        )
        self.final_norm = nn.LayerNorm(d_model)
        self.pool = MultiQueryTemporalPool(d_model, dropout=dropout)

    def forward(self, feats: torch.Tensor, active_mask: torch.Tensor) -> torch.Tensor:
        h = self.in_proj(self.in_norm(feats)) + self.pos_enc
        for blk in self.blocks:
            h = blk(h, active_mask)
        h = self.final_norm(h)
        return self.pool(h, active_mask)


class DualStreamTemporalAttnSignNet(nn.Module):
    """
    exp_2 Dual-Stream Temporal Attention/Transformer SignNet:
    - Stream A: View-Invariant Intrinsic SO(3) + Local-Frame Handshape Temporal Transformer
    - Stream B: Spatial-Temporal Trajectory & Context Temporal Transformer
    - Static Path: View-Invariant Static Pose-Only Head
    - Motion- & Confidence-Gated Fusion producing calibrated `logits (B, C)` & L2 `embedding (B, D)`.
    """

    def __init__(
        self,
        num_classes: int = 500,
        num_coarse_groups: int = 9,
        input_dim: int = 162,
        seq_len: int = 35,
        d_model: int = 96,
        num_heads: int = 4,
        num_layers: int = 1,
        ffn_mult: int = 2,
        dropout: float = 0.18,
        drop_path: float = 0.06,
        cosine_scale_init: float = 16.0,
        canonicalize_single_left: bool = True,
    ) -> None:
        super().__init__()
        if input_dim != 162:
            raise ValueError(f"DualStreamTemporalAttnSignNet expects input_dim=162, got {input_dim}")
        self.num_classes = int(num_classes)
        self.num_coarse_groups = int(num_coarse_groups)
        self.input_dim = int(input_dim)
        self.seq_len = int(seq_len)
        self.hidden_dim = int(d_model)

        self.kinematics = POVCanonicalKinematicsBlock(canonicalize_single_left=canonicalize_single_left)

        self.stream_a = TemporalTransformerStream(
            in_dim=INTRINSIC_DYN_DIM,
            seq_len=seq_len,
            d_model=d_model,
            num_heads=num_heads,
            num_layers=num_layers,
            ffn_mult=ffn_mult,
            dropout=dropout,
            drop_path=drop_path,
        )
        self.head_a = ArcMarginCosineHead(d_model, num_classes, init_scale=cosine_scale_init)
        self.coarse_head_a = CosineClassifierHead(d_model, num_coarse_groups, init_scale=10.0)

        self.stream_b = TemporalTransformerStream(
            in_dim=SPATIAL_DYN_DIM,
            seq_len=seq_len,
            d_model=d_model,
            num_heads=num_heads,
            num_layers=num_layers,
            ffn_mult=ffn_mult,
            dropout=dropout,
            drop_path=drop_path,
        )
        self.head_b = ArcMarginCosineHead(d_model, num_classes, init_scale=cosine_scale_init)
        self.coarse_head_b = CosineClassifierHead(d_model, num_coarse_groups, init_scale=10.0)

        self.static_encoder = nn.Sequential(
            nn.LayerNorm(INTRINSIC_STATIC_DIM),
            nn.Linear(INTRINSIC_STATIC_DIM, d_model),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(d_model, d_model),
            nn.LayerNorm(d_model),
            nn.GELU(),
        )
        self.static_attn = nn.Linear(d_model, 1)
        self.static_head = ArcMarginCosineHead(d_model, num_classes, init_scale=cosine_scale_init)

        self.stream_gate_mlp = nn.Sequential(
            nn.Linear(d_model * 2 + 1, 32),
            nn.GELU(),
            nn.Linear(32, 1),
        )
        self.motion_gate_mlp = nn.Sequential(
            nn.Linear(1, 16),
            nn.GELU(),
            nn.Linear(16, 1),
        )
        self.register_buffer("logit_temperature", torch.tensor(1.0, dtype=torch.float32))

    def set_temperature(self, temperature: float) -> None:
        self.logit_temperature.fill_(max(0.05, float(temperature)))

    def forward_with_heads(
        self,
        x: torch.Tensor,
        targets: Optional[torch.Tensor] = None,
        margin: float = 0.0,
    ) -> Dict[str, torch.Tensor]:
        k = self.kinematics(x)
        active_mask = k["active_mask"]
        motion_energy = k["motion_energy"]

        raw_a = self.stream_a(k["intrinsic_dyn"], active_mask)
        logits_a = (
            self.head_a.forward_with_margin(raw_a, targets, margin=margin)
            if (targets is not None and margin > 0.0)
            else self.head_a(raw_a)
        )
        coarse_a = self.coarse_head_a(raw_a)

        raw_b = self.stream_b(k["spatial_dyn"], active_mask)
        logits_b = (
            self.head_b.forward_with_margin(raw_b, targets, margin=margin)
            if (targets is not None and margin > 0.0)
            else self.head_b(raw_b)
        )
        coarse_b = self.coarse_head_b(raw_b)

        hs = self.static_encoder(k["intrinsic_static"])
        s_attn = torch.softmax(self.static_attn(hs) + (active_mask - 1.0) * 1e4, dim=1)
        raw_static = torch.sum(hs * s_attn, dim=1)
        logits_static = (
            self.static_head.forward_with_margin(raw_static, targets, margin=margin)
            if (targets is not None and margin > 0.0)
            else self.static_head(raw_static)
        )

        emb_a = F.normalize(raw_a, p=2.0, dim=-1, eps=1e-6)
        emb_b = F.normalize(raw_b, p=2.0, dim=-1, eps=1e-6)
        emb_s = F.normalize(raw_static, p=2.0, dim=-1, eps=1e-6)

        stream_gate = torch.sigmoid(self.stream_gate_mlp(torch.cat([emb_a, emb_b, motion_energy], dim=-1)))
        w_a = 0.48 + 0.37 * stream_gate  # Stream A >= 0.48 for strong POV45 & ±10/20/30° stability
        w_b = 1.0 - w_a
        dyn_logits = w_a * logits_a + w_b * logits_b
        dyn_emb = F.normalize(w_a * emb_a + w_b * emb_b, p=2.0, dim=-1, eps=1e-6)
        coarse_logits = 0.55 * coarse_a + 0.45 * coarse_b

        raw_m_gate = torch.sigmoid(self.motion_gate_mlp(motion_energy))
        motion_factor = torch.clamp(motion_energy / (motion_energy + 0.015), 0.0, 1.0)
        dyn_weight = 0.15 + 0.73 * raw_m_gate * motion_factor

        fused_logits = (dyn_weight * dyn_logits + (1.0 - dyn_weight) * logits_static) / self.logit_temperature
        fused_emb = F.normalize(dyn_weight * dyn_emb + (1.0 - dyn_weight) * emb_s, p=2.0, dim=-1, eps=1e-6)

        return {
            "logits": fused_logits,
            "embedding": fused_emb,
            "stream_a_logits": logits_a,
            "stream_b_logits": logits_b,
            "static_logits": logits_static,
            "coarse_logits": coarse_logits,
            "emb_a": emb_a,
            "emb_b": emb_b,
            "static_embedding": emb_s,
            "stream_a_weight": w_a,
            "motion_gate": dyn_weight,
            "motion_energy": motion_energy,
        }

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        out = self.forward_with_heads(x)
        return out["logits"], out["embedding"]


class DualViewMmapDataset(Dataset):
    """
    Class- & Signer-balanced Multi-Angle + POV45-Parity Dual-View Dataset backed by
    read-only OS memory-mapped `.npy` arrays (`mmap_feature_cache`, 0 repeated 3D rotations!).
    Covers `front_0`, `yaw_p10`, `yaw_m10`, `yaw_p20`, `yaw_m20`, `yaw_p30`, `yaw_m30`, `pov45`.
    """

    def __init__(
        self,
        angle_bank: Dict[str, np.ndarray],
        labels: np.ndarray,
        class_to_coarse: np.ndarray,
        signer_ids: Optional[np.ndarray] = None,
        cfg: Optional[TemporalAttnExpConfig] = None,
    ) -> None:
        self.cfg = cfg or TemporalAttnExpConfig()
        self.angle_bank = angle_bank
        self.view_keys = list(angle_bank.keys())
        self.labels = labels.astype(np.int64, copy=False)
        self.class_to_coarse = class_to_coarse.astype(np.int64, copy=False)
        self.rng = np.random.default_rng(self.cfg.seed)

        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_signer_buckets: Dict[int, List[List[int]]] = {}
        for c in self._unique_classes:
            idxs = np.where(self.labels == c)[0].tolist()
            if signer_ids is not None and len(signer_ids) == len(self.labels):
                by_s: Dict[str, List[int]] = {}
                for i in idxs:
                    by_s.setdefault(str(signer_ids[i]), []).append(i)
                self._class_signer_buckets[c] = list(by_s.values())
            else:
                self._class_signer_buckets[c] = [idxs]

        schedule: List[int] = []
        for c in self._unique_classes:
            reps = max(1, int(self.cfg.samples_per_class_per_epoch))
            if c < 36 and self.cfg.benchmark36_boost > 1:
                reps = max(reps, int(self.cfg.benchmark36_boost))
            schedule.extend([c] * reps)
        self._schedule = schedule

        self._pov_keys = [k for k in ("pov45", "pov35", "pov55") if k in angle_bank]
        self._yaw_keys = [k for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30") if k in angle_bank]

    def __len__(self) -> int:
        return len(self._schedule)

    def _apply_temporal_mask(self, x: np.ndarray) -> np.ndarray:
        t_len = x.shape[0]
        max_w = min(int(self.cfg.max_temporal_mask_frames), max(1, t_len // 6))
        w = int(self.rng.integers(1, max_w + 1))
        start = int(self.rng.integers(0, max(1, t_len - w)))
        fill_idx = start - 1 if start > 0 else min(t_len - 1, start + w)
        x[start : start + w] = x[fill_idx : fill_idx + 1]
        return x

    def _augment_seq(self, base: np.ndarray, force_static: bool = False) -> np.ndarray:
        # Explicit copy from read-only mmap view before in-place augmentation
        x = np.array(base, dtype=np.float32, copy=True)
        if force_static or (self.rng.random() < self.cfg.static_hold_prob):
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.012)
        else:
            if self.rng.random() < 0.82:
                x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.74, 1.28), max_shift=3)
            if self.rng.random() < self.cfg.temporal_mask_prob:
                x = self._apply_temporal_mask(x)

        if self.rng.random() < self.cfg.left_mirror_prob:
            x = mirror_sequence_left_right(x)

        if self.rng.random() < 0.55:
            s = float(self.rng.uniform(self.cfg.scale_aug_range[0], self.cfg.scale_aug_range[1]))
            x = scale_sequence_coords(x, s)

        if self.rng.random() < 0.88:
            std = float(self.rng.uniform(self.cfg.noise_std_range[0], self.cfg.noise_std_range[1]))
            x = apply_feature_aware_jitter(
                x,
                self.rng,
                coord_jitter_std=std,
                arm_shift_std=min(0.04, std * 0.65),
                scale_range=(0.88, 1.12),
            )

        if self.rng.random() < self.cfg.fps_drop_prob:
            x = simulate_fps_drop_and_repeat(x, self.rng)

        return np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

    def _pick_sample_idx(self, cls_id: int) -> int:
        buckets = self._class_signer_buckets[cls_id]
        sb = buckets[int(self.rng.integers(0, len(buckets)))] if len(buckets) > 1 else buckets[0]
        return sb[int(self.rng.integers(0, len(sb)))] if len(sb) > 1 else sb[0]

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        cls_id = self._schedule[idx]
        s_idx_1 = self._pick_sample_idx(cls_id)
        buckets = self._class_signer_buckets[cls_id]
        s_idx_2 = self._pick_sample_idx(cls_id) if (len(buckets) > 1 and self.rng.random() < 0.40) else s_idx_1

        u = float(self.rng.random())
        if "front_0" in self.angle_bank and self._pov_keys and u < self.cfg.pov_pair_prob:
            k1 = "front_0"
            k2 = self._pov_keys[int(self.rng.integers(0, len(self._pov_keys)))]
        elif "front_0" in self.angle_bank and self._yaw_keys and u < (self.cfg.pov_pair_prob + self.cfg.yaw_pair_prob):
            k1 = "front_0"
            k2 = self._yaw_keys[int(self.rng.integers(0, len(self._yaw_keys)))]
        else:
            i1 = int(self.rng.integers(0, len(self.view_keys)))
            i2 = (i1 + int(self.rng.integers(1, max(2, len(self.view_keys))))) % len(self.view_keys)
            k1, k2 = self.view_keys[i1], self.view_keys[i2]

        x_pri = self._augment_seq(self.angle_bank[k1][s_idx_1], force_static=False)
        x_comp = self._augment_seq(self.angle_bank[k2][s_idx_2], force_static=(self.rng.random() < 0.16))
        coarse_id = int(self.class_to_coarse[cls_id])

        return (
            torch.from_numpy(x_pri).float(),
            torch.from_numpy(x_comp).float(),
            torch.tensor(cls_id, dtype=torch.long),
            torch.tensor(coarse_id, dtype=torch.long),
        )


def _symmetric_kl_loss(logits_p: torch.Tensor, logits_q: torch.Tensor, temperature: float = 1.5) -> torch.Tensor:
    t = max(0.5, float(temperature))
    log_p = F.log_softmax(logits_p / t, dim=-1)
    log_q = F.log_softmax(logits_q / t, dim=-1)
    prob_p = F.softmax(logits_p.detach() / t, dim=-1)
    prob_q = F.softmax(logits_q.detach() / t, dim=-1)
    kl = 0.5 * (F.kl_div(log_p, prob_q, reduction="batchmean") + F.kl_div(log_q, prob_p, reduction="batchmean"))
    return kl * (t * t)


class Exp2Public36Wrapper(nn.Module):
    """Public-compatible 36-logit + full N-class embedding ONNX export wrapper for exp_2."""

    def __init__(self, base_model: DualStreamTemporalAttnSignNet, benchmark_classes: int = 36, temperature_36: float = 1.0) -> None:
        super().__init__()
        self.base = copy.deepcopy(base_model).to("cpu").eval()
        self.base.set_temperature(1.0)
        self.benchmark_classes = int(min(benchmark_classes, base_model.num_classes))
        self.seq_len = base_model.seq_len
        self.input_dim = base_model.input_dim
        self.hidden_dim = base_model.hidden_dim
        self.register_buffer("temp_36", torch.tensor(max(0.05, float(temperature_36)), dtype=torch.float32))

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        logits_all, emb = self.base(x)
        return logits_all[:, : self.benchmark_classes] / self.temp_36, emb


def _build_extended_eval_pack(seqs: np.ndarray, pov45: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """Deterministic multi-angle pack explicitly including 0°, ±10°, ±20°, ±30°, POV45, 10%/20% var, static, left, scale."""
    arr = np.asarray(seqs, dtype=np.float32)
    n = len(arr)
    rng10 = np.random.default_rng(seed + 10)
    rng20 = np.random.default_rng(seed + 20)
    pack: Dict[str, np.ndarray] = {
        "front_0deg": arr,
        "yaw_p10": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=10.0) for i in range(n)], axis=0),
        "yaw_m10": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-10.0) for i in range(n)], axis=0),
        "yaw_p20": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=20.0) for i in range(n)], axis=0),
        "yaw_m20": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-20.0) for i in range(n)], axis=0),
        "yaw_p30": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=30.0) for i in range(n)], axis=0),
        "yaw_m30": np.stack([rotate_observer_162_camera_3d(arr[i], yaw_deg=-30.0) for i in range(n)], axis=0),
        "ov5647_pov45": np.asarray(pov45, dtype=np.float32),
        "pose_var_10pct": np.stack([apply_user_pose_variance_162(arr[i], rng=rng10, variance_level=0.10) for i in range(n)], axis=0),
        "pose_var_20pct": np.stack([apply_user_pose_variance_162(arr[i], rng=rng20, variance_level=0.20) for i in range(n)], axis=0),
        "static_pose_only": np.stack([extract_peak_static_hold(arr[i]) for i in range(n)], axis=0),
        "left_hand_mirrored": np.stack([mirror_sequence_left_right(arr[i]) for i in range(n)], axis=0),
        "scale_0.50x": np.stack([scale_sequence_coords(arr[i], 0.5) for i in range(n)], axis=0),
        "scale_2.00x": np.stack([scale_sequence_coords(arr[i], 2.0) for i in range(n)], axis=0),
    }
    return pack


def _ort_predict_1thread(onnx_path: Path, seqs: np.ndarray, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    """Run ONNX Runtime cleanly with 1 intra-op thread (no Windows multi-worker contention spikes)."""
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    l_list, e_list = [], []
    arr = np.asarray(seqs, dtype=np.float32)
    for i in range(0, len(arr), batch_size):
        out = sess.run(None, {"landmarks": arr[i : i + batch_size]})
        l_list.append(out[0])
        e_list.append(out[1])
    return np.concatenate(l_list, axis=0).astype(np.float32), np.concatenate(e_list, axis=0).astype(np.float32)


def _measure_single_thread_latency(onnx_path: Path, sample_x1: np.ndarray, warmup: int = 8, runs: int = 50) -> Dict[str, float]:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    x1 = np.asarray(sample_x1[:1], dtype=np.float32)
    for _ in range(warmup):
        _ = sess.run(None, {"landmarks": x1})
    lats = []
    for _ in range(runs):
        t0 = time.perf_counter()
        _ = sess.run(None, {"landmarks": x1})
        lats.append((time.perf_counter() - t0) * 1000.0)
    return {
        "mean_ms": round(float(np.mean(lats)), 3),
        "p50_ms": round(float(np.percentile(lats, 50)), 3),
        "p95_ms": round(float(np.percentile(lats, 95)), 3),
    }


def _evaluate_extended_onnx(
    onnx_path: Path,
    pack: Dict[str, np.ndarray],
    labels: np.ndarray,
    labels_list: Sequence[str],
    report_out: Optional[Path] = None,
) -> Dict[str, Any]:
    """Evaluate ONNX INT8 across 0°, ±10°, ±20°, ±30°, POV45, 10-20% variance, static, left-hand, scale + Top-5 confusions."""
    ref_logits, _ = _ort_predict_1thread(onnx_path, pack["front_0deg"])
    views: Dict[str, Any] = {}
    for vname, vseqs in pack.items():
        logits = ref_logits if vname == "front_0deg" else _ort_predict_1thread(onnx_path, vseqs)[0]
        m = enrich_metrics_with_ece(logits, labels)
        ag = compute_prediction_agreement(ref_logits, logits)
        views[vname] = {
            **m,
            **ag,
            "disagreement_vs_front0_pct": round(100.0 - float(ag["argmax_consistency_pct"]), 2),
        }

    # Top-5 confused class pairs on front_0deg
    preds = np.argmax(ref_logits, axis=1)
    pair_counts: Dict[Tuple[int, int], int] = {}
    for yt, yp in zip(labels.tolist(), preds.tolist()):
        if yt != yp:
            pair_counts[(int(yt), int(yp))] = pair_counts.get((int(yt), int(yp)), 0) + 1
    top5_confused = [
        {
            "true_id": t_id,
            "true_label": str(labels_list[t_id]) if t_id < len(labels_list) else str(t_id),
            "pred_id": p_id,
            "pred_label": str(labels_list[p_id]) if p_id < len(labels_list) else str(p_id),
            "count": cnt,
        }
        for (t_id, p_id), cnt in sorted(pair_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
    ]

    yaw10 = ("yaw_p10", "yaw_m10")
    yaw20 = ("yaw_p20", "yaw_m20")
    yaw30 = ("yaw_p30", "yaw_m30")
    yaw20_30 = yaw20 + yaw30
    var_keys = ("pose_var_10pct", "pose_var_20pct")

    yaw10_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw10]))
    yaw20_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw20]))
    yaw20_30_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw20_30]))

    summary = {
        "onnx_path": str(onnx_path),
        "num_samples": int(len(labels)),
        "front_0deg_top1": views["front_0deg"]["top1_accuracy"],
        "front_0deg_top5": views["front_0deg"]["top5_accuracy"],
        "front_0deg_loss": views["front_0deg"]["loss"],
        "front_0deg_ece": views["front_0deg"]["ece"],
        "yaw_pm10_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw10])), 2),
        "yaw_pm10_mean_consistency": round(yaw10_cons, 2),
        "yaw_pm10_disagreement_pct": round(100.0 - yaw10_cons, 2),
        "yaw_pm20_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw20])), 2),
        "yaw_pm20_mean_consistency": round(yaw20_cons, 2),
        "yaw_pm20_disagreement_pct": round(100.0 - yaw20_cons, 2),
        "yaw_pm20_30_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw20_30])), 2),
        "yaw_pm20_30_mean_consistency": round(yaw20_30_cons, 2),
        "ov5647_pov45_top1": views["ov5647_pov45"]["top1_accuracy"],
        "ov5647_pov45_top5": views["ov5647_pov45"]["top5_accuracy"],
        "ov5647_pov45_consistency_vs_front0": views["ov5647_pov45"]["argmax_consistency_pct"],
        "ov5647_pov45_disagreement_pct": views["ov5647_pov45"]["disagreement_vs_front0_pct"],
        "pose_var_10_20pct_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in var_keys])), 2),
        "pose_var_10_20pct_mean_consistency": round(float(np.mean([views[k]["argmax_consistency_pct"] for k in var_keys])), 2),
        "static_pose_only_top1": views["static_pose_only"]["top1_accuracy"],
        "left_hand_mirrored_top1": views["left_hand_mirrored"]["top1_accuracy"],
        "left_hand_mirrored_consistency": views["left_hand_mirrored"]["argmax_consistency_pct"],
        "scale_05x_20x_mean_consistency": round(
            0.5 * (views["scale_0.50x"]["argmax_consistency_pct"] + views["scale_2.00x"]["argmax_consistency_pct"]), 2
        ),
        "top5_confused_pairs": top5_confused,
        "views": views,
    }
    if report_out is not None:
        report_out.parent.mkdir(parents=True, exist_ok=True)
        report_out.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def _calibrate_train_prototype_head_blend(
    model_cpu: DualStreamTemporalAttnSignNet,
    angle_bank: Dict[str, np.ndarray],
    y_tr: np.ndarray,
    val_pack: Dict[str, np.ndarray],
    y_va: np.ndarray,
    bench_k: int,
) -> Dict[str, Any]:
    """
    Strictly zero-leakage train-only prototype head blending:
    Computes multi-angle class-mean L2 embeddings for Stream A, Stream B, and Static heads
    strictly on `train`, and tests `alpha in (0.0, 0.15, 0.30, 0.45)` strictly on frozen `val`.
    Keeps the best `alpha` on frozen `val` (0 extra ONNX ops, 0 extra latency!).
    """
    model_cpu.eval()
    num_classes = model_cpu.num_classes
    d_model = model_cpu.hidden_dim
    use_views = [k for k in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "pov45") if k in angle_bank]

    sums = {
        "a": np.zeros((num_classes, d_model), dtype=np.float64),
        "b": np.zeros((num_classes, d_model), dtype=np.float64),
        "s": np.zeros((num_classes, d_model), dtype=np.float64),
    }
    counts = np.zeros(num_classes, dtype=np.int64)

    with torch.no_grad():
        for vk in use_views:
            arr = angle_bank[vk]
            for i in range(0, len(arr), 64):
                xb = torch.from_numpy(np.array(arr[i : i + 64], dtype=np.float32, copy=True))
                out = model_cpu.forward_with_heads(xb)
                ea = out["emb_a"].cpu().numpy()
                eb = out["emb_b"].cpu().numpy()
                es = out["static_embedding"].cpu().numpy()
                ys = y_tr[i : i + 64].tolist()
                for j, c in enumerate(ys):
                    sums["a"][c] += ea[j]
                    sums["b"][c] += eb[j]
                    sums["s"][c] += es[j]
                    counts[c] += 1

    proto_t: Dict[str, torch.Tensor] = {}
    for key in ("a", "b", "s"):
        mat = np.zeros((num_classes, d_model), dtype=np.float32)
        for c in range(num_classes):
            if counts[c] > 0:
                v = sums[key][c] / float(counts[c])
                mat[c] = (v / (np.linalg.norm(v) + 1e-8)).astype(np.float32)
        proto_t[key] = torch.from_numpy(mat)

    orig_w = {
        "a": model_cpu.head_a.weight.detach().clone(),
        "b": model_cpu.head_b.weight.detach().clone(),
        "s": model_cpu.static_head.weight.detach().clone(),
    }
    valid_mask = torch.from_numpy((counts > 0).astype(np.float32)).unsqueeze(-1)
    cpu_dev = torch.device("cpu")

    def _score_val(m: DualStreamTemporalAttnSignNet) -> Tuple[float, Dict[str, float]]:
        lf0, _ = _predict_dual(m, val_pack["front_0deg"], cpu_dev)
        lpov, _ = _predict_dual(m, val_pack["ov5647_pov45"], cpu_dev)
        ly10, _ = _predict_dual(m, val_pack["yaw_p10"], cpu_dev)
        ly20, _ = _predict_dual(m, val_pack["yaw_p20"], cpu_dev)
        lstat, _ = _predict_dual(m, val_pack["static_pose_only"], cpu_dev)
        mf0 = _compute_metrics_from_logits(lf0[:, :bench_k], y_va)
        mpov = _compute_metrics_from_logits(lpov[:, :bench_k], y_va)
        my10 = _compute_metrics_from_logits(ly10[:, :bench_k], y_va)
        my20 = _compute_metrics_from_logits(ly20[:, :bench_k], y_va)
        mstat = _compute_metrics_from_logits(lstat[:, :bench_k], y_va)
        mopen = _compute_metrics_from_logits(lf0, y_va)
        sc = (
            0.25 * mf0["top1_accuracy"]
            + 0.25 * mpov["top1_accuracy"]
            + 0.15 * my10["top1_accuracy"]
            + 0.15 * my20["top1_accuracy"]
            + 0.10 * mstat["top1_accuracy"]
            + 0.10 * mopen["top1_accuracy"]
            - 1.0 * (0.5 * mf0["loss"] + 0.5 * mpov["loss"])
        )
        return float(sc), {
            "val_b36_f0": mf0["top1_accuracy"],
            "val_b36_pov45": mpov["top1_accuracy"],
            "val_b36_y10": my10["top1_accuracy"],
            "val_b36_y20": my20["top1_accuracy"],
            "val_open_f0": mopen["top1_accuracy"],
        }

    best_alpha = 0.0
    best_sc = -1e9
    trials: List[Dict[str, Any]] = []
    for alpha in (0.0, 0.15, 0.30, 0.45):
        with torch.no_grad():
            for head, key in ((model_cpu.head_a, "a"), (model_cpu.head_b, "b"), (model_cpu.static_head, "s")):
                wn = F.normalize(orig_w[key], p=2.0, dim=-1, eps=1e-6)
                blended = F.normalize((1.0 - alpha) * wn + alpha * proto_t[key], p=2.0, dim=-1, eps=1e-6)
                head.weight.copy_(valid_mask * blended + (1.0 - valid_mask) * wn)
        sc, detail = _score_val(model_cpu)
        trials.append({"alpha": alpha, "val_score": round(sc, 4), **detail})
        if sc > best_sc:
            best_sc = sc
            best_alpha = alpha

    with torch.no_grad():
        for head, key in ((model_cpu.head_a, "a"), (model_cpu.head_b, "b"), (model_cpu.static_head, "s")):
            wn = F.normalize(orig_w[key], p=2.0, dim=-1, eps=1e-6)
            blended = F.normalize((1.0 - best_alpha) * wn + best_alpha * proto_t[key], p=2.0, dim=-1, eps=1e-6)
            head.weight.copy_(valid_mask * blended + (1.0 - valid_mask) * wn)

    return {"selected_alpha": best_alpha, "trials": trials}


def run_exp2_temporal_attn(
    cfg: TemporalAttnExpConfig,
    project_root: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Train, calibrate, export ONNX FP32/INT8, and benchmark `exp_2` Dual-Stream Temporal Transformer.
    Strictly uses `set_low_cpu_impact(max_threads=3)` + `mmap_feature_cache`, selects checkpoints
    strictly on frozen `val`, and evaluates frozen `test` once at end.
    """
    t_start = time.perf_counter()
    cpu_policy = set_low_cpu_impact(max_threads=min(3, max(1, int(cfg.cpu_threads))))
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    meta_json = _resolve(cfg.metadata_json)
    mmap_dir = _resolve(cfg.mmap_cache_dir)
    blind_json = _resolve(cfg.blind_holdout_json)
    out_dir = _resolve(cfg.output_dir)
    assert train_npz and val_npz and test_npz and meta_json and mmap_dir and out_dir

    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "exp_2_config.json")

    data = load_open_vocab_dataset(train_npz, val_npz, test_npz, meta_json, blind_holdout_json=blind_json)
    x_tr, y_tr = data["x_tr"], data["y_tr"]
    x_va, y_va = data["x_va"], data["y_va"]
    x_te, y_te = data["x_te"], data["y_te"]
    num_classes = int(data["num_classes"])
    num_coarse = int(data["num_coarse_groups"])
    bench_k = min(36, num_classes)
    labels_list = data["labels_list"]
    labels_vi_map = data["labels_vi_map"]

    print(
        f"[exp_2] Loaded dataset: classes={num_classes}, train={len(y_tr)}, val={len(y_va)}, test={len(y_te)} "
        f"(zero_leakage={data['integrity']['zero_leakage_verified']}, below_normal={cpu_policy['below_normal_applied']}, "
        f"threads={cpu_policy['torch_num_threads']})",
        flush=True,
    )

    with load_multiview_mmap_cache(
        mmap_dir,
        npz_path=train_npz,
        views=DEFAULT_MULTIVIEW_NAMES,
        auto_rebuild=True,
        verify_finite=True,
        apply_low_cpu=False,
    ) as mm_cache:
        print(
            f"[exp_2] Opened mmap_feature_cache ({mm_cache.cache_dir.name}): views={list(mm_cache.view_names)}, "
            f"sha256={mm_cache.sha256[:12]}, total_mb={mm_cache.manifest.get('total_mb')}",
            flush=True,
        )
        angle_bank: Dict[str, np.ndarray] = {v: mm_cache[v]["sequences"] for v in mm_cache.view_names}
        val_pack = _build_extended_eval_pack(x_va, data["va_pov45"], seed=2026)

        torch.manual_seed(cfg.seed)
        np.random.seed(cfg.seed)
        model = DualStreamTemporalAttnSignNet(
            num_classes=num_classes,
            num_coarse_groups=num_coarse,
            input_dim=cfg.input_dim,
            seq_len=cfg.seq_len,
            d_model=cfg.d_model,
            num_heads=cfg.num_heads,
            num_layers=cfg.num_layers,
            ffn_mult=cfg.ffn_mult,
            dropout=cfg.dropout,
            drop_path=cfg.drop_path,
            cosine_scale_init=cfg.cosine_scale_init,
            canonicalize_single_left=cfg.canonicalize_single_left,
        ).to(device)
        ema_model = copy.deepcopy(model).to(device)
        param_count = sum(p.numel() for p in model.parameters())
        print(
            f"[exp_2] DualStreamTemporalAttnSignNet initialized: {param_count:,} params "
            f"(d_model={cfg.d_model}, layers={cfg.num_layers}, heads={cfg.num_heads})",
            flush=True,
        )

        ds = DualViewMmapDataset(
            angle_bank=angle_bank,
            labels=y_tr,
            class_to_coarse=data["class_to_coarse"],
            signer_ids=data["s_tr"],
            cfg=cfg,
        )
        loader = DataLoader(ds, batch_size=cfg.batch_size, shuffle=True, drop_last=False, num_workers=0)

        optimizer = torch.optim.AdamW(model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay)
        warmup_epochs = min(5, max(1, cfg.epochs // 12))

        def _lr_lambda(ep: int) -> float:
            if ep < warmup_epochs:
                return float(ep + 1) / float(warmup_epochs)
            progress = float(ep - warmup_epochs) / float(max(1, cfg.epochs - warmup_epochs))
            return 0.04 + 0.96 * 0.5 * (1.0 + math.cos(math.pi * progress))

        scheduler = torch.optim.lr_scheduler.LambdaLR(optimizer, lr_lambda=_lr_lambda)

        best_score = -1e9
        best_state: Optional[Dict[str, torch.Tensor]] = None
        best_epoch = 0
        best_val_snap: Dict[str, Any] = {}

        min_sel_epoch = max(1, min(18, cfg.epochs // 3))
        eval_every = 2 if cfg.epochs >= 20 else 1

        print(f"[exp_2] Training for {cfg.epochs} epochs (epoch_len={len(ds)}, batch_size={cfg.batch_size})...", flush=True)
        for epoch in range(1, cfg.epochs + 1):
            model.train()
            cur_margin = cfg.arcface_margin * min(1.0, epoch / max(1.0, min(15.0, cfg.epochs * 0.30)))
            ep_loss_sum = 0.0
            ep_steps = 0

            for x_pri, x_comp, yb, cb in loader:
                if x_pri.size(0) < 2:
                    continue
                x_pri = x_pri.to(device)
                x_comp = x_comp.to(device)
                yb = yb.to(device)
                cb = cb.to(device)

                optimizer.zero_grad()
                op = model.forward_with_heads(x_pri, targets=yb, margin=cur_margin)
                oc = model.forward_with_heads(x_comp, targets=yb, margin=cur_margin)

                l_fused = 0.5 * (
                    _focal_ce(op["logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(oc["logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                )
                l_sa = 0.5 * (
                    _focal_ce(op["stream_a_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(oc["stream_a_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                )
                l_sb = 0.5 * (
                    _focal_ce(op["stream_b_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(oc["stream_b_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                )
                l_stat = 0.5 * (
                    _focal_ce(op["static_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(oc["static_logits"], yb, cfg.label_smoothing, cfg.focal_gamma)
                )
                l_coarse = 0.5 * (
                    F.cross_entropy(op["coarse_logits"], cb, label_smoothing=0.05)
                    + F.cross_entropy(oc["coarse_logits"], cb, label_smoothing=0.05)
                )

                b36_mask = yb < bench_k
                if bool(b36_mask.any().item()):
                    yb36 = yb[b36_mask]
                    l_b36 = 0.5 * (
                        _focal_ce(op["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                        + _focal_ce(oc["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                    )
                else:
                    l_b36 = torch.tensor(0.0, device=device)

                l_supcon = (
                    _multi_view_supcon_loss(op["embedding"], oc["embedding"], yb, temperature=cfg.supcon_temperature)
                    + 0.45 * _multi_view_supcon_loss(op["emb_a"], oc["emb_a"], yb, temperature=cfg.supcon_temperature)
                    + 0.30 * _multi_view_supcon_loss(op["emb_b"], oc["emb_b"], yb, temperature=cfg.supcon_temperature)
                )

                l_angle_kl = (
                    _symmetric_kl_loss(op["logits"], oc["logits"], temperature=cfg.kl_temperature)
                    + 0.45 * _symmetric_kl_loss(op["stream_a_logits"], oc["stream_a_logits"], temperature=cfg.kl_temperature)
                    + 0.45 * _symmetric_kl_loss(op["stream_b_logits"], oc["stream_b_logits"], temperature=cfg.kl_temperature)
                )

                l_stream_kl = 0.5 * (
                    _symmetric_kl_loss(op["stream_a_logits"], op["stream_b_logits"], temperature=cfg.kl_temperature)
                    + _symmetric_kl_loss(oc["stream_a_logits"], oc["stream_b_logits"], temperature=cfg.kl_temperature)
                )

                l_view_cos = (
                    (1.0 - (op["embedding"] * oc["embedding"]).sum(dim=-1)).mean()
                    + 0.5 * (1.0 - (op["emb_a"] * oc["emb_a"]).sum(dim=-1)).mean()
                    + 0.4 * (1.0 - (op["static_embedding"] * oc["static_embedding"]).sum(dim=-1)).mean()
                )

                loss = (
                    l_fused
                    + cfg.lambda_stream_a * l_sa
                    + cfg.lambda_stream_b * l_sb
                    + cfg.lambda_static * l_stat
                    + cfg.lambda_coarse * l_coarse
                    + cfg.lambda_bench36 * l_b36
                    + cfg.lambda_supcon * l_supcon
                    + cfg.lambda_cross_angle_kl * l_angle_kl
                    + cfg.lambda_cross_stream_kl * l_stream_kl
                    + cfg.lambda_view_emb_cos * l_view_cos
                )

                loss.backward()
                nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
                optimizer.step()
                _update_ema(ema_model, model, decay=cfg.ema_decay if epoch > 5 else 0.80)
                ep_loss_sum += float(loss.item())
                ep_steps += 1

            scheduler.step()

            # STRICT `val`-only checkpoint selection (optimizing 0°, ±10°, ±20°, ±30°, POV45 parity & static!)
            if epoch >= min_sel_epoch and (epoch % eval_every == 0 or epoch > cfg.epochs - 6 or epoch == cfg.epochs):
                for src_name, cand_m in (("raw", model), ("ema", ema_model)):
                    l_f0, _ = _predict_dual(cand_m, val_pack["front_0deg"], device)
                    l_pov, _ = _predict_dual(cand_m, val_pack["ov5647_pov45"], device)
                    l_yp10, _ = _predict_dual(cand_m, val_pack["yaw_p10"], device)
                    l_ym10, _ = _predict_dual(cand_m, val_pack["yaw_m10"], device)
                    l_yp20, _ = _predict_dual(cand_m, val_pack["yaw_p20"], device)
                    l_ym20, _ = _predict_dual(cand_m, val_pack["yaw_m20"], device)
                    l_yp30, _ = _predict_dual(cand_m, val_pack["yaw_p30"], device)
                    l_ym30, _ = _predict_dual(cand_m, val_pack["yaw_m30"], device)
                    l_stat, _ = _predict_dual(cand_m, val_pack["static_pose_only"], device)

                    m_f0 = _compute_metrics_from_logits(l_f0, y_va)
                    m_pov = _compute_metrics_from_logits(l_pov, y_va)
                    m_y10 = 0.5 * (
                        _compute_metrics_from_logits(l_yp10, y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym10, y_va)["top1_accuracy"]
                    )
                    m_y20_30 = 0.25 * (
                        _compute_metrics_from_logits(l_yp20, y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym20, y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_yp30, y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym30, y_va)["top1_accuracy"]
                    )
                    m_stat = _compute_metrics_from_logits(l_stat, y_va)

                    m_f0_36 = _compute_metrics_from_logits(l_f0[:, :bench_k], y_va)
                    m_pov_36 = _compute_metrics_from_logits(l_pov[:, :bench_k], y_va)
                    m_y10_36 = 0.5 * (
                        _compute_metrics_from_logits(l_yp10[:, :bench_k], y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym10[:, :bench_k], y_va)["top1_accuracy"]
                    )
                    m_y20_30_36 = 0.25 * (
                        _compute_metrics_from_logits(l_yp20[:, :bench_k], y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym20[:, :bench_k], y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_yp30[:, :bench_k], y_va)["top1_accuracy"]
                        + _compute_metrics_from_logits(l_ym30[:, :bench_k], y_va)["top1_accuracy"]
                    )

                    p_f0_36 = np.argmax(l_f0[:, :bench_k], axis=1)
                    pov_agree_36 = float(np.mean(p_f0_36 == np.argmax(l_pov[:, :bench_k], axis=1)) * 100.0)
                    y10_20_agree_36 = 25.0 * (
                        float(np.mean(p_f0_36 == np.argmax(l_yp10[:, :bench_k], axis=1)))
                        + float(np.mean(p_f0_36 == np.argmax(l_ym10[:, :bench_k], axis=1)))
                        + float(np.mean(p_f0_36 == np.argmax(l_yp20[:, :bench_k], axis=1)))
                        + float(np.mean(p_f0_36 == np.argmax(l_ym20[:, :bench_k], axis=1)))
                    )
                    pov_gap_36 = abs(float(m_f0_36["top1_accuracy"]) - float(m_pov_36["top1_accuracy"]))

                    score = (
                        0.15 * m_f0["top1_accuracy"]
                        + 0.17 * m_pov["top1_accuracy"]
                        + 0.10 * m_y10
                        + 0.10 * m_y20_30
                        + 0.08 * m_stat["top1_accuracy"]
                        + 0.14 * m_f0_36["top1_accuracy"]
                        + 0.14 * m_pov_36["top1_accuracy"]
                        + 0.06 * m_y10_36
                        + 0.06 * m_y20_30_36
                        + 0.04 * pov_agree_36
                        + 0.04 * y10_20_agree_36
                        - 0.15 * pov_gap_36
                        - 1.30 * (0.5 * m_f0_36["loss"] + 0.5 * m_pov_36["loss"])
                        - 0.45 * (0.5 * m_f0["loss"] + 0.5 * m_pov["loss"])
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
                            "val_open_yaw10_top1": round(float(m_y10), 2),
                            "val_open_yaw20_30_top1": round(float(m_y20_30), 2),
                            "val_open_static_top1": m_stat["top1_accuracy"],
                            "val_b36_front0_top1": m_f0_36["top1_accuracy"],
                            "val_b36_pov45_top1": m_pov_36["top1_accuracy"],
                            "val_b36_yaw10_top1": round(float(m_y10_36), 2),
                            "val_b36_yaw20_30_top1": round(float(m_y20_30_36), 2),
                            "val_b36_pov45_agreement_pct": round(pov_agree_36, 2),
                            "val_b36_yaw10_20_agreement_pct": round(y10_20_agree_36, 2),
                            "val_b36_loss_front0": m_f0_36["loss"],
                            "val_b36_loss_pov45": m_pov_36["loss"],
                        }

            if epoch == 1 or epoch % 5 == 0 or epoch == cfg.epochs:
                avg_l = ep_loss_sum / max(1, ep_steps)
                print(
                    f"[exp_2] ep={epoch:03d}/{cfg.epochs} train_loss={avg_l:.3f} best_ep={best_epoch} "
                    f"val_b36(f0/pov45/y10/y20-30)={best_val_snap.get('val_b36_front0_top1', 0):.1f}/"
                    f"{best_val_snap.get('val_b36_pov45_top1', 0):.1f}/"
                    f"{best_val_snap.get('val_b36_yaw10_top1', 0):.1f}/"
                    f"{best_val_snap.get('val_b36_yaw20_30_top1', 0):.1f} "
                    f"pov_agree={best_val_snap.get('val_b36_pov45_agreement_pct', 0):.1f}%",
                    flush=True,
                )

        assert best_state is not None
        model_cpu = DualStreamTemporalAttnSignNet(
            num_classes=num_classes,
            num_coarse_groups=num_coarse,
            input_dim=cfg.input_dim,
            seq_len=cfg.seq_len,
            d_model=cfg.d_model,
            num_heads=cfg.num_heads,
            num_layers=cfg.num_layers,
            ffn_mult=cfg.ffn_mult,
            dropout=cfg.dropout,
            drop_path=cfg.drop_path,
            cosine_scale_init=cfg.cosine_scale_init,
            canonicalize_single_left=cfg.canonicalize_single_left,
        ).to("cpu")
        model_cpu.load_state_dict(best_state)
        model_cpu.eval()

        # Optional Train-Only Prototype-Blended Classifier Calibration (selected strictly on frozen `val`!)
        proto_blend_report = _calibrate_train_prototype_head_blend(
            model_cpu=model_cpu,
            angle_bank=angle_bank,
            y_tr=y_tr,
            val_pack=val_pack,
            y_va=y_va,
            bench_k=bench_k,
        )
        print(f"[exp_2] Train-only prototype blend selected alpha={proto_blend_report['selected_alpha']}", flush=True)

        # Temperature calibration strictly on frozen `val` multi-angle pack
        cpu_dev = torch.device("cpu")
        va_cal_logits = np.concatenate(
            [
                _predict_dual(model_cpu, val_pack[k], cpu_dev)[0]
                for k in ("front_0deg", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "ov5647_pov45")
            ],
            axis=0,
        )
        va_cal_labels = np.concatenate([y_va] * 6, axis=0)
        scaler_full = TemperatureScaler()
        cal_full = scaler_full.fit(va_cal_logits, va_cal_labels)
        scaler_36 = TemperatureScaler()
        cal_36 = scaler_36.fit(va_cal_logits[:, :bench_k], va_cal_labels)
        model_cpu.set_temperature(scaler_full.temperature)
        model_cpu.eval()

        # Compute train-only multi-angle neural prototypes across all open-vocab classes
        proto_mat, proto_list = compute_train_neural_prototypes(
            model=model_cpu,
            angle_bank=angle_bank,
            y_tr=y_tr,
            labels_list=labels_list,
            labels_vi_map=labels_vi_map,
            device=cpu_dev,
            phrase_flags_map=data["phrase_flags_map"],
        )

        ckpt_path = out_dir / "exp_2_temporal_attn_best.pth"
        torch.save(
            {
                "epoch": best_epoch,
                "model_state_dict": model_cpu.state_dict(),
                "config": cfg.to_dict(),
                "num_classes": num_classes,
                "num_coarse_groups": num_coarse,
                "coarse_names": data["coarse_names"],
                "labels": labels_list,
                "labels_vi": labels_vi_map,
                "calibration": cal_full,
                "calibration_36": cal_36,
                "proto_blend": proto_blend_report,
                "best_val_snapshot": best_val_snap,
            },
            ckpt_path,
        )

        proto_npz_path = out_dir / "exp_2_neural_prototypes.npz"
        np.savez_compressed(
            proto_npz_path,
            embeddings=proto_mat.astype(np.float32),
            label_names=np.asarray(labels_list),
            labels_vi=np.asarray([labels_vi_map.get(s, s.replace("_", " ")) for s in labels_list]),
        )

        # Export Full Open-Vocab ONNX FP32 + INT8
        parity_sample = np.concatenate(
            [val_pack["front_0deg"][: min(24, len(x_va))], val_pack["ov5647_pov45"][: min(24, len(x_va))]],
            axis=0,
        )
        fp32_path = out_dir / "exp_2_open_vocab_fp32.onnx"
        int8_path = out_dir / "exp_2_open_vocab_int8.onnx"
        manifest_path = out_dir / "exp_2_open_vocab_manifest.json"
        full_onnx_gate = export_open_vocab_onnx_bundle(
            model=model_cpu,
            labels=labels_list,
            labels_vi=labels_vi_map,
            prototypes_list=proto_list,
            fp32_path=fp32_path,
            int8_path=int8_path,
            manifest_path=manifest_path,
            sample_input=parity_sample,
            calibration_temperature=scaler_full.temperature,
            max_abs_tol=cfg.max_abs_tol,
            min_int8_cosine=cfg.min_int8_cosine,
            max_int8_size_mb=cfg.max_int8_size_mb,
            max_cpu_latency_ms=cfg.max_cpu_latency_ms,
            extra_manifest_fields={
                "version": f"6.1.0-{cfg.experiment_name}-open{num_classes}",
                "architecture": "dual_stream_temporal_attn_so3_conformer",
                "coarseGroups": data["coarse_names"],
                "trainedAt": datetime.now(timezone.utc).isoformat(),
            },
        )
        lat_open_1t = _measure_single_thread_latency(int8_path, parity_sample)
        full_onnx_gate["int8_cpu_latency_1thread"] = lat_open_1t
        full_onnx_gate["passed_1thread"] = bool(
            full_onnx_gate["fp32_parity"]["passed"]
            and full_onnx_gate["int8_cosine"] >= cfg.min_int8_cosine
            and full_onnx_gate["int8_size_mb"] <= cfg.max_int8_size_mb
            and lat_open_1t["p50_ms"] < cfg.max_cpu_latency_ms
        )

        # Export Public-Compatible 36-logit + N-prototype ONNX FP32 + INT8
        pub_dir = out_dir / "public_compatible"
        pub_dir.mkdir(parents=True, exist_ok=True)
        pub_model = Exp2Public36Wrapper(model_cpu, benchmark_classes=bench_k, temperature_36=scaler_36.temperature)
        pub_fp32 = pub_dir / "signnet_vsl_fp32.onnx"
        pub_int8 = pub_dir / "signnet_vsl_int8.onnx"
        pub_manifest = pub_dir / "signnet_vsl_manifest.json"
        pub_onnx_gate = export_open_vocab_onnx_bundle(
            model=pub_model,
            labels=list(labels_list[:bench_k]),
            labels_vi=dict(labels_vi_map),
            prototypes_list=proto_list,
            fp32_path=pub_fp32,
            int8_path=pub_int8,
            manifest_path=pub_manifest,
            sample_input=parity_sample,
            calibration_temperature=scaler_36.temperature,
            max_abs_tol=cfg.max_abs_tol,
            min_int8_cosine=cfg.min_int8_cosine,
            max_int8_size_mb=cfg.max_int8_size_mb,
            max_cpu_latency_ms=cfg.max_cpu_latency_ms,
            extra_manifest_fields={
                "version": f"6.1.0-{cfg.experiment_name}-public36-open{num_classes}proto",
                "architecture": "dual_stream_temporal_attn_so3_conformer_public36",
                "openVocabClassCount": num_classes,
                "coarseGroups": data["coarse_names"],
                "trainedAt": datetime.now(timezone.utc).isoformat(),
            },
        )
        lat_pub_1t = _measure_single_thread_latency(pub_int8, parity_sample)
        pub_onnx_gate["int8_cpu_latency_1thread"] = lat_pub_1t
        pub_onnx_gate["passed_1thread"] = bool(
            pub_onnx_gate["fp32_parity"]["passed"]
            and pub_onnx_gate["int8_cosine"] >= cfg.min_int8_cosine
            and pub_onnx_gate["int8_size_mb"] <= cfg.max_int8_size_mb
            and lat_pub_1t["p50_ms"] < cfg.max_cpu_latency_ms
        )

        # =====================================================================
        # POST-SELECTION EXTENDED MULTI-ANGLE EVAL (0°, ±10°, ±20°, ±30°, POV45, VAR, STATIC, LEFT, SCALE)
        # =====================================================================
        test_pack = _build_extended_eval_pack(x_te, data["te_pov45"], seed=2026)

        val_ext_36 = _evaluate_extended_onnx(
            pub_int8, val_pack, y_va, labels_list[:bench_k], report_out=out_dir / "val_extended_public36.json"
        )
        test_ext_36 = _evaluate_extended_onnx(
            pub_int8, test_pack, y_te, labels_list[:bench_k], report_out=out_dir / "test_extended_public36.json"
        )
        val_ext_open = _evaluate_extended_onnx(
            int8_path, val_pack, y_va, labels_list, report_out=out_dir / "val_extended_open.json"
        )
        test_ext_open = _evaluate_extended_onnx(
            int8_path, test_pack, y_te, labels_list, report_out=out_dir / "test_extended_open.json"
        )

        # Official `multi_angle_eval.py` reports (for strict parity with Q5 / @trainer)
        _ = evaluate_onnx_multi_angle(
            onnx_path=pub_int8, seqs=x_va, labels=y_va, seed=2026, report_out=out_dir / "val_multi_angle_eval_public36.json"
        )
        _ = evaluate_onnx_multi_angle(
            onnx_path=pub_int8, seqs=x_te, labels=y_te, seed=2026, report_out=out_dir / "test_multi_angle_eval_public36.json"
        )

        # Calibrated / In-Domain Closed-Set Evaluation across ALL mmap views (0°, ±10°, ±20°, ±30°, POV45)
        closed_set_open: Dict[str, Any] = {}
        closed_set_b36: Dict[str, Any] = {}
        b36_tr_mask = y_tr < bench_k
        ref_tr_open_l = None
        ref_tr_b36_l = None
        for vname in DEFAULT_MULTIVIEW_NAMES:
            arr_v = np.array(angle_bank[vname], dtype=np.float32, copy=False)
            l_all, e_all = _ort_predict_1thread(int8_path, arr_v)
            l_b36, _ = _ort_predict_1thread(pub_int8, arr_v[b36_tr_mask])
            if vname == "front_0":
                ref_tr_open_l = l_all
                ref_tr_b36_l = l_b36
            m_log = _compute_metrics_from_logits(l_all, y_tr)
            proto_cos = (e_all / (np.linalg.norm(e_all, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
            m_pr = _compute_metrics_from_logits(proto_cos * 16.0, y_tr)
            ag_open = compute_prediction_agreement(ref_tr_open_l, l_all) if ref_tr_open_l is not None else {"argmax_consistency_pct": 100.0}
            closed_set_open[vname] = {
                "logits_top1": m_log["top1_accuracy"],
                "logits_top5": m_log["top5_accuracy"],
                "proto_top1": m_pr["top1_accuracy"],
                "proto_top5": m_pr["top5_accuracy"],
                "consistency_vs_front0_pct": ag_open["argmax_consistency_pct"],
            }
            m_b36 = enrich_metrics_with_ece(l_b36, y_tr[b36_tr_mask])
            ag_b36 = compute_prediction_agreement(ref_tr_b36_l, l_b36) if ref_tr_b36_l is not None else {"argmax_consistency_pct": 100.0}
            closed_set_b36[vname] = {
                "top1": m_b36["top1_accuracy"],
                "top5": m_b36["top5_accuracy"],
                "loss": m_b36["loss"],
                "ece": m_b36["ece"],
                "consistency_vs_front0_pct": ag_b36["argmax_consistency_pct"],
            }

        mmap_meta_snap = {
            "cache_dir": str(mm_cache.cache_dir),
            "source_sha256": mm_cache.sha256,
            "views": list(mm_cache.view_names),
            "total_mb": mm_cache.manifest.get("total_mb"),
        }

    gc.collect()
    elapsed_sec = round(time.perf_counter() - t_start, 2)

    def _compact(e: Dict[str, Any]) -> Dict[str, Any]:
        return {
            "front_0deg_top1": e["front_0deg_top1"],
            "front_0deg_top5": e["front_0deg_top5"],
            "front_0deg_loss": e["front_0deg_loss"],
            "front_0deg_ece": e["front_0deg_ece"],
            "yaw_pm10_mean_top1": e["yaw_pm10_mean_top1"],
            "yaw_pm10_mean_consistency": e["yaw_pm10_mean_consistency"],
            "yaw_pm10_disagreement_pct": e["yaw_pm10_disagreement_pct"],
            "yaw_pm20_mean_top1": e["yaw_pm20_mean_top1"],
            "yaw_pm20_mean_consistency": e["yaw_pm20_mean_consistency"],
            "yaw_pm20_disagreement_pct": e["yaw_pm20_disagreement_pct"],
            "yaw_pm20_30_mean_top1": e["yaw_pm20_30_mean_top1"],
            "yaw_pm20_30_mean_consistency": e["yaw_pm20_30_mean_consistency"],
            "ov5647_pov45_top1": e["ov5647_pov45_top1"],
            "ov5647_pov45_top5": e["ov5647_pov45_top5"],
            "ov5647_pov45_consistency_vs_front0": e["ov5647_pov45_consistency_vs_front0"],
            "pose_var_10_20pct_mean_top1": e["pose_var_10_20pct_mean_top1"],
            "pose_var_10_20pct_mean_consistency": e["pose_var_10_20pct_mean_consistency"],
            "static_pose_only_top1": e["static_pose_only_top1"],
            "left_hand_mirrored_top1": e["left_hand_mirrored_top1"],
            "left_hand_mirrored_consistency": e["left_hand_mirrored_consistency"],
            "scale_05x_20x_mean_consistency": e["scale_05x_20x_mean_consistency"],
            "top5_confused_pairs": e["top5_confused_pairs"],
        }

    train_b36_top1 = float(closed_set_b36["front_0"]["top1"])
    val_b36_top1 = float(val_ext_36["front_0deg_top1"])
    test_b36_top1 = float(test_ext_36["front_0deg_top1"])

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "experiment_id": "exp_2",
        "experiment_name": cfg.experiment_name,
        "elapsed_sec": elapsed_sec,
        "param_count": param_count,
        "cpu_policy": cpu_policy,
        "mmap_cache": mmap_meta_snap,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "integrity": data["integrity"],
        "dataset_summary": {
            "num_classes": num_classes,
            "num_coarse_groups": num_coarse,
            "train_samples": int(len(y_tr)),
            "train_b36_samples": int(b36_tr_mask.sum()),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
        },
        "best_epoch": best_epoch,
        "selection_protocol": "strict_frozen_val_only_zero_test_leakage",
        "best_val_snapshot": best_val_snap,
        "proto_blend": proto_blend_report,
        "calibration_full": cal_full,
        "calibration_36": cal_36,
        "generalization_gap_b36": {
            "train_loss": closed_set_b36["front_0"]["loss"],
            "val_loss": val_ext_36["front_0deg_loss"],
            "test_loss": test_ext_36["front_0deg_loss"],
            "val_ece": val_ext_36["front_0deg_ece"],
            "test_ece": test_ext_36["front_0deg_ece"],
            "train_top1": train_b36_top1,
            "val_top1": val_b36_top1,
            "test_top1": test_b36_top1,
            "train_val_acc_gap": round(train_b36_top1 - val_b36_top1, 2),
            "train_test_acc_gap": round(train_b36_top1 - test_b36_top1, 2),
        },
        "artifacts": {
            "checkpoint_path": str(ckpt_path),
            "neural_prototypes_npz": str(proto_npz_path),
            "open_fp32_onnx": str(fp32_path),
            "open_int8_onnx": str(int8_path),
            "open_manifest_json": str(manifest_path),
            "public_compatible_fp32_onnx": str(pub_fp32),
            "public_compatible_int8_onnx": str(pub_int8),
            "public_compatible_manifest_json": str(pub_manifest),
        },
        "onnx_hardware_gate_open": full_onnx_gate,
        "onnx_hardware_gate_public36": pub_onnx_gate,
        "val_public36_multi_angle": _compact(val_ext_36),
        "test_public36_multi_angle": _compact(test_ext_36),
        "val_open_multi_angle": _compact(val_ext_open),
        "test_open_multi_angle": _compact(test_ext_open),
        "closed_set_calibrated_b36": closed_set_b36,
        "closed_set_calibrated_open": closed_set_open,
    }
    summary_path = out_dir / "exp_2_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="exp_2: Dual-Stream Temporal Transformer + Multi-View SupCon + Cross-Angle Sym-KL")
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--experiment-name", type=str, default="exp_2_dual_temporal_attn")
    parser.add_argument("--train-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_train.npz")
    parser.add_argument("--val-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_val.npz")
    parser.add_argument("--test-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_test.npz")
    parser.add_argument("--metadata-json", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_metadata.json")
    parser.add_argument("--mmap-cache-dir", type=str, default="data/pipeline/open_vocab_500/mmap_cache")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/sweep_exp_2")
    parser.add_argument("--epochs", type=int, default=55)
    parser.add_argument("--d-model", type=int, default=96)
    parser.add_argument("--num-layers", type=int, default=1)
    parser.add_argument("--num-heads", type=int, default=4)
    parser.add_argument("--batch-size", type=int, default=48)
    parser.add_argument("--samples-per-class", type=int, default=2)
    parser.add_argument("--benchmark36-boost", type=int, default=8)
    parser.add_argument("--lr", type=float, default=2.0e-3)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--cpu-threads", type=int, default=3)
    args = parser.parse_args(argv)

    cfg = TemporalAttnExpConfig(
        experiment_name=args.experiment_name,
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        metadata_json=args.metadata_json,
        mmap_cache_dir=args.mmap_cache_dir,
        output_dir=args.output_dir,
        epochs=args.epochs,
        d_model=args.d_model,
        num_layers=args.num_layers,
        num_heads=args.num_heads,
        batch_size=args.batch_size,
        samples_per_class_per_epoch=args.samples_per_class,
        benchmark36_boost=args.benchmark36_boost,
        lr=args.lr,
        seed=args.seed,
        cpu_threads=min(3, max(1, int(args.cpu_threads))),
    )
    res = run_exp2_temporal_attn(cfg, project_root=Path(args.project_root))
    print("\n=== EXP_2 SUMMARY ===", flush=True)
    print("CPU Policy:", json.dumps(res["cpu_policy"], ensure_ascii=False), flush=True)
    print("ONNX Public36 Gate:", json.dumps(res["onnx_hardware_gate_public36"], ensure_ascii=False), flush=True)
    print("Gen Gap (b36):", json.dumps(res["generalization_gap_b36"], ensure_ascii=False), flush=True)
    print("Val  Public36 Multi-Angle:", json.dumps(res["val_public36_multi_angle"], ensure_ascii=False), flush=True)
    print("Test Public36 Multi-Angle:", json.dumps(res["test_public36_multi_angle"], ensure_ascii=False), flush=True)
    print("Closed-Set b36 (0/±10/±20/POV45):", json.dumps({k: res["closed_set_calibrated_b36"][k]["top1"] for k in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "pov45")}, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
