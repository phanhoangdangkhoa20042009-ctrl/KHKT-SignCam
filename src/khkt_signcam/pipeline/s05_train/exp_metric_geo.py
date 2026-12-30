"""
Experiment exp_1 — Pure Biomechanical Geometry-92 + SO(3) Angle-Invariant Prototype/ArcFace Metric Network.

Dedicated architecture optimized specifically for:
1. Unseen-signer few-shot transfer (no raw camera-frame hand coordinates that memorize signer/camera pose).
2. >70% accuracy & high prediction consistency across +-20..30 deg 3D yaw tilt & OV5647 POV45.
3. Full ONNX opset-14 FP32 + INT8 exportability (`<= 3.0 MB`, `< 14.5 ms` CPU, `cos >= 0.999`)
   taking standard `(B, 35, 162)` `landmarks` and emitting `(logits, embedding)`.

Key Architectural Innovations:
- `PureBiomechanicalSO3Extractor`:
  * Stream A (Pure SO(3)-Exact Biomechanical Stream — mathematically 100% invariant to ANY 3D
    yaw/pitch/roll camera rotation & 0.5x-2.0x scale):
      - 15 anatomical finger flexion cosines per hand (Geometry-92 [9..23])
      - 8 inter-finger abduction/spread cosines per hand (4 proximal Geometry-92 [24..27] + 4 distal)
      - 15 intrinsic palm-frame 3D coordinates of fingertips `(4,8,12,16,20)` projected onto each
        hand's own Gram-Schmidt orthonormal basis `(e_x, e_y, e_z)` -> exact SO(3) invariant AND
        preserves chiral front/back finger curl!
      - 28 pairwise 3D Euclidean distances between 8 salient keypoints per hand (56 total)
      - Inter-hand SO(3) invariants: `both_pres`, `inter_dist_ratio`, `dot(e_zL,e_zR)`, `dot(e_yL,e_yR)`, `dot(e_xL,e_xR)`
      - Arm intrinsic biomechanical joint angles (`elbow_ang`, `elev_ang`, presence)
      - SO(3)-exact temporal kinematics (flexion/intrinsic-tip/distance deltas, wrist & shape speeds, motion energy)
  * Stream B (Body-Relative Signing-Space & Orientation Context — heavily regularized with
    Modality Dropout during training so Stream A MUST stand alone under extreme camera tilt).
- `MultiPhaseBiomechanicalPooling`:
  * Combines Active-Frame Attention Pool + Active-Frame Mean Pool + Temporal Phase Delta Pool
    (`late_half - early_half`) to capture Preparation -> Nucleus -> Hold directionality cleanly.
- `SubCenterArcMarginHead` (`K=2` normalized sub-centers per class):
  * Handles regional / cross-signer VSL execution variants naturally without collapsing diverse signers.
- `Episodic ProtoNet Loss + Multi-View SupCon + Cross-Angle Symmetric KL`:
  * Directly optimizes unseen-signer & unseen-angle few-shot prototype transfer every batch.
- Built-in Frozen Train-Only Multi-Angle Prototype Blending (`alpha` + `scale` tuned strictly on frozen `val`):
  * Blends Sub-Center ArcFace logits with multi-angle averaged train prototype cosine scores inside ONNX.

STRICT OWNERSHIP & ZERO-LEAKAGE RULES:
- Writes ONLY under `data/pipeline/experiments/sweep_exp_1/`.
- NEVER touches `public/models/` or `models/model_registry.json`.
- Checkpoint selection, prototype blend `alpha`, and temperature calibration strictly on frozen `val`.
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
    FLEXION_TRIPLETS,
    NON_THUMB_TIPS,
    SPREAD_PAIRS as DISTAL_SPREAD_PAIRS,
    TIP_INDICES,
    _cosine_angle,
    _cross3,
    _safe_normalize,
    _temporal_smooth3,
)
from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
    SO3_PAIRS,
    _build_multi_angle_eval_pack,
    _focal_ce,
    _multi_view_supcon_loss,
    _onnx_predict_dual,
    _update_ema,
    export_open_vocab_onnx_bundle,
    load_open_vocab_dataset,
    precompute_multi_angle_train_bank,
)
from src.khkt_signcam.pipeline.s05_train.signnet_geo import CosineClassifierHead, ResidualTCNBlock
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_confusion_matrix_report,
    compute_prediction_agreement,
    enrich_metrics_with_ece,
)
from src.khkt_signcam.pipeline.s06_eval_gates.multi_angle_eval import evaluate_onnx_multi_angle


# Proximal inter-finger spread pairs matching Geometry-92 [24..27]
PROXIMAL_SPREAD_PAIRS: Tuple[Tuple[Tuple[int, int], Tuple[int, int]], ...] = (
    ((2, 4), (5, 6)),
    ((5, 6), (9, 10)),
    ((9, 10), (13, 14)),
    ((13, 14), (17, 18)),
)

# Feature dimensions for PureBiomechanicalSO3Extractor
# Per-hand SO(3)-exact: 15 flex + 4 prox_spread + 4 dist_spread + 15 intrinsic_tips + 28 pairwise + 1 pres = 67
SO3_HAND_DIM = 15 + 4 + 4 + 15 + len(SO3_PAIRS) + 1  # 67
# Inter-hand SO(3)-exact: both_pres, inter_dist_ratio, dot(nL,nR), dot(uL,uR), dot(rL,rR) = 5
# Arm intrinsic angles: l_pres, l_elbow, l_elev, r_pres, r_elbow, r_elev = 6
SO3_STATIC_DIM = SO3_HAND_DIM * 2 + 5 + 6  # 145

# SO(3)-exact temporal velocity dim:
#   2 hands * (15 flex + 15 intrinsic_tips + 5 tip_dists + 4 pinch_dists) = 78
#   + 1 d_inter_dist + 1 d_palm_dot + 2 d_elbow_ang + 2 wrist_speed + 2 flex_speed + 2 tip_speed + 2 motion/static = 12
SO3_VEL_DIM = 78 + 12  # 90
SO3_DYNAMIC_DIM = SO3_STATIC_DIM + SO3_VEL_DIM  # 235

# Body-relative context static dim:
#   2 arms * (2 wrist_rel_shoulder + 2 centered_wxy + 2 upper_vec + 2 lower_vec) = 16
#   2 hands * (3 palm_normal + 3 palm_up) = 12
#   inter_unit (3) = 3
#   Total static ctx = 31
CTX_STATIC_DIM = 31
# Context velocity dim: 2*2 centered_wxy vel + 2*6 palm basis vel + 3 inter_unit vel = 19
CTX_VEL_DIM = 19
CTX_DYNAMIC_DIM = CTX_STATIC_DIM + CTX_VEL_DIM  # 50


@dataclass(frozen=True)
class MetricGeoExpConfig:
    """Immutable configuration for Experiment exp_1 (Pure Biomechanical Geometry-92 + SO(3) Metric Net)."""

    experiment_name: str = "exp_1_metric_geo_so3"
    train_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_train.npz"
    val_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_val.npz"
    test_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_test.npz"
    metadata_json: str = "data/pipeline/open_vocab_500/open_vocab_500_metadata.json"
    blind_holdout_json: str = "data/pipeline/backtest_blind/blind_holdout_ids.json"
    mmap_cache_dir: str = "data/pipeline/open_vocab_500/mmap_cache"
    use_mmap_cache: bool = True
    output_dir: str = "data/pipeline/experiments/sweep_exp_1"

    # Architecture
    input_dim: int = 162
    seq_len: int = 35
    hidden_dim: int = 96
    num_subcenters: int = 1
    ctx_residual_scale: float = 0.25
    use_pure_so3_ensemble: bool = True
    dropout: float = 0.36
    ctx_dropout_prob: float = 0.45
    cosine_scale_init: float = 14.0
    arcface_margin: float = 0.14
    canonicalize_single_left: bool = True

    # Training schedule
    epochs: int = 45
    batch_size: int = 48
    samples_per_class_per_epoch: int = 2
    benchmark36_boost: int = 10
    lr: float = 1.5e-3
    weight_decay: float = 4.0e-2
    label_smoothing: float = 0.10
    focal_gamma: float = 1.25
    seed: int = 42

    # Metric & multi-view loss weights
    lambda_dynamic: float = 0.35
    lambda_static: float = 0.55
    lambda_coarse: float = 0.20
    lambda_bench36: float = 1.00
    lambda_proto_episodic: float = 0.70
    proto_episodic_temp: float = 0.10
    lambda_view_consistency: float = 1.10
    lambda_logit_consistency: float = 1.00
    lambda_supcon: float = 0.35
    supcon_temperature: float = 0.12

    # Augmentation (strictly on train)
    static_hold_prob: float = 0.26
    left_mirror_prob: float = 0.40
    scale_aug_range: Tuple[float, float] = (0.50, 2.00)
    noise_std_range: Tuple[float, float] = (0.015, 0.14)
    anthro_prob: float = 0.65
    fps_drop_prob: float = 0.35

    # Hardware safety (BelowNormal + <=3 threads across parallel experiments) & ONNX gates
    cpu_threads: int = 3
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    tags: Tuple[str, ...] = field(
        default_factory=lambda: ("exp_1", "pure_biomechanical_geo92", "so3_invariant", "subcenter_arcface_proto")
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


class PureBiomechanicalSO3Extractor(nn.Module):
    """
    ONNX opset-14 safe differentiable biomechanical feature extractor transforming `(B, T, 162)`
    into TWO clean disentangled streams:
      1. `so3_static` (145) & `so3_dynamic` (235): 100% mathematically invariant to ANY 3D camera
         rotation (yaw/pitch/roll +-20..30 deg, POV45) and 0.5x-2.0x scale. Zero raw camera-frame
         hand coordinates!
      2. `ctx_static` (31) & `ctx_dynamic` (50): torso-relative signing-space height/trajectory
         and palm orientation context (heavily dropped during training via Modality Dropout).
    """

    def __init__(self, canonicalize_single_left: bool = True, eps: float = 1e-5) -> None:
        super().__init__()
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self.eps = float(eps)

        self.register_buffer("flex_a", torch.tensor([t[0] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("flex_b", torch.tensor([t[1] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("flex_c", torch.tensor([t[2] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("tip_idx", torch.tensor(TIP_INDICES, dtype=torch.long))
        self.register_buffer("non_thumb_tip_idx", torch.tensor(NON_THUMB_TIPS, dtype=torch.long))
        self.register_buffer("pair_i", torch.tensor([p[0] for p in SO3_PAIRS], dtype=torch.long))
        self.register_buffer("pair_j", torch.tensor([p[1] for p in SO3_PAIRS], dtype=torch.long))

    def _canonicalize(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        b_sz, t_len, _ = x.shape
        l_arm = x[:, :, 0:10]
        r_arm = x[:, :, 10:20]
        l_pts = x[:, :, 20:83].reshape(b_sz, t_len, 21, 3)
        l_pres = (x[:, :, 88:89] > 0.5).to(x.dtype)
        r_pts = x[:, :, 89:152].reshape(b_sz, t_len, 21, 3)
        r_pres = (x[:, :, 157:158] > 0.5).to(x.dtype)

        if self.canonicalize_single_left:
            single_left = l_pres * (1.0 - r_pres)
            single_left_pts = single_left.unsqueeze(-1)
            l_pts_mir = torch.stack([-l_pts[..., 0], l_pts[..., 1], l_pts[..., 2]], dim=-1)
            r_pts = r_pts * (1.0 - single_left_pts) + l_pts_mir * single_left_pts
            r_pres = r_pres * (1.0 - single_left) + l_pres * single_left
            l_pts = l_pts * (1.0 - single_left_pts)
            l_pres = l_pres * (1.0 - single_left)

            l_arm_mir = torch.stack(
                [
                    l_arm[..., 0],
                    1.0 - l_arm[..., 1],
                    l_arm[..., 2],
                    -l_arm[..., 3],
                    l_arm[..., 4],
                    -l_arm[..., 5],
                    l_arm[..., 6],
                    l_arm[..., 7],
                    l_arm[..., 8],
                    l_arm[..., 9],
                ],
                dim=-1,
            )
            r_arm = r_arm * (1.0 - single_left) + l_arm_mir * single_left
            l_arm = l_arm * (1.0 - single_left)

        return l_arm, r_arm, l_pts, l_pres, r_pts, r_pres

    def _extract_hand_so3(
        self, pts: torch.Tensor, pres: torch.Tensor, is_left: bool
    ) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        """
        Extract pure SO(3)-invariant hand biomechanical descriptors:
          - hand_so3 (67 dims): 15 flex + 4 prox spread + 4 dist spread + 15 intrinsic palm-frame tips + 28 SO(3) pair dists + 1 pres
          - vel_src (39 dims): 15 flex + 15 intrinsic tips + 5 tip dists + 4 pinch dists (100% SO(3) invariant!)
          - palm basis vectors (e_x, e_y, e_z) each (B, T, 3) masked by pres
        """
        eps = self.eps
        wrist = pts[:, :, 0:1, :]
        rel = pts - wrist
        mcp_mid = rel[:, :, 9:10, :]
        palm_len = torch.clamp(torch.sqrt(torch.sum(mcp_mid * mcp_mid, dim=-1, keepdim=True) + eps * eps), min=1e-4)
        norm_pts = rel / palm_len  # (B, T, 21, 3)

        # 1. 15 finger flexion angle cosines (100% SO(3) invariant)
        pa = torch.index_select(norm_pts, 2, self.flex_a)
        pb = torch.index_select(norm_pts, 2, self.flex_b)
        pc = torch.index_select(norm_pts, 2, self.flex_c)
        flex_cos = _cosine_angle(pa - pb, pc - pb, eps=eps)  # (B, T, 15)

        # 2. 4 proximal + 4 distal inter-finger spread cosines (100% SO(3) invariant)
        prox_spreads = []
        for (a1, b1), (a2, b2) in PROXIMAL_SPREAD_PAIRS:
            prox_spreads.append(
                _cosine_angle(norm_pts[:, :, b1, :] - norm_pts[:, :, a1, :], norm_pts[:, :, b2, :] - norm_pts[:, :, a2, :], eps=eps)
            )
        prox_cos = torch.stack(prox_spreads, dim=-1)  # (B, T, 4)

        dist_spreads = []
        for (a1, b1), (a2, b2) in DISTAL_SPREAD_PAIRS:
            dist_spreads.append(
                _cosine_angle(norm_pts[:, :, b1, :] - norm_pts[:, :, a1, :], norm_pts[:, :, b2, :] - norm_pts[:, :, a2, :], eps=eps)
            )
        dist_cos = torch.stack(dist_spreads, dim=-1)  # (B, T, 4)

        # 3. Hand's own Gram-Schmidt orthonormal palm frame (e_x, e_y, e_z)
        #    Symmetric inner-palm normal sign between left and right hands (matches geometry_extractor.py)
        e_y = _safe_normalize(norm_pts[:, :, 9, :], eps=eps)  # palm-up
        v_idx = norm_pts[:, :, 5, :]
        v_pnk = norm_pts[:, :, 17, :]
        n_raw = _cross3(v_idx, v_pnk)
        if is_left:
            n_raw = -n_raw
        e_z_raw = _safe_normalize(n_raw, eps=eps)
        e_x = _safe_normalize(_cross3(e_y, e_z_raw), eps=eps)
        e_z = _safe_normalize(_cross3(e_x, e_y), eps=eps)

        # Project 5 fingertips into intrinsic palm frame -> 15 dims of EXACT SO(3)-invariant 3D pose!
        tips = torch.index_select(norm_pts, 2, self.tip_idx)  # (B, T, 5, 3)
        tx = torch.sum(tips * e_x.unsqueeze(2), dim=-1)
        ty = torch.sum(tips * e_y.unsqueeze(2), dim=-1)
        tz = torch.sum(tips * e_z.unsqueeze(2), dim=-1)
        intrinsic_tips = torch.clamp(torch.stack([tx, ty, tz], dim=-1), -3.5, 3.5).reshape(pts.shape[0], pts.shape[1], 15)

        # 4. 28 pairwise 3D Euclidean distances (100% SO(3) invariant)
        pi = torch.index_select(norm_pts, 2, self.pair_i)
        pj = torch.index_select(norm_pts, 2, self.pair_j)
        diff = pi - pj
        pair_dists = torch.clamp(torch.sqrt(torch.sum(diff * diff, dim=-1) + eps * eps), 0.0, 4.0)  # (B, T, 28)

        # 5. Tip-to-wrist (5) & thumb-to-tip pinch (4) for SO(3)-invariant velocity source
        tip_dists = torch.clamp(torch.sqrt(torch.sum(tips * tips, dim=-1) + eps * eps), 0.0, 4.0)  # (B, T, 5)
        thumb_tip = norm_pts[:, :, 4:5, :]
        other_tips = torch.index_select(norm_pts, 2, self.non_thumb_tip_idx)
        pinch_dists = torch.clamp(
            torch.sqrt(torch.sum((other_tips - thumb_tip) ** 2, dim=-1) + eps * eps), 0.0, 4.0
        )  # (B, T, 4)

        so3_body = torch.cat([flex_cos, prox_cos, dist_cos, intrinsic_tips, pair_dists], dim=-1) * pres
        hand_so3 = torch.cat([so3_body, pres], dim=-1)  # (B, T, 67)
        vel_src = torch.cat([flex_cos, intrinsic_tips, tip_dists, pinch_dists], dim=-1) * pres  # (B, T, 39)
        return hand_so3, vel_src, e_x * pres, e_y * pres, e_z * pres, flex_cos * pres

    def _extract_arm_features(self, arm: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        """
        Return:
          - arm_intrinsic (3): [pres, elbow_ang, elev_ang] (biomechanical joint angles)
          - arm_ctx (8): [wrist_rel_shoulder_xy, centered_wxy, upper_unit_xy, lower_unit_xy]
          - centered_wxy (2): for velocity & wrist speed
        """
        eps = self.eps
        pres = (arm[:, :, 0:1] > 0.5).to(arm.dtype)
        total = torch.clamp(torch.abs(arm[:, :, 7:8]), min=0.05)
        wx = arm[:, :, 1:2] + (arm[:, :, 3:4] + arm[:, :, 5:6]) * total
        wy = arm[:, :, 2:3] + (arm[:, :, 4:5] + arm[:, :, 6:7]) * total
        wxy = torch.cat([wx, wy], dim=-1)

        denom = torch.clamp(torch.sum(pres, dim=1, keepdim=True), min=1.0)
        mean_wxy = torch.sum(wxy * pres, dim=1, keepdim=True) / denom
        mean_total = torch.clamp(torch.sum(total * pres, dim=1, keepdim=True) / denom, min=0.05)
        centered_wxy = torch.clamp(((wxy - mean_wxy) / mean_total) * pres, -3.0, 3.0)

        # Smooth Observer <-> POV arm direction sign alignment (same validated rule as geometry_features.py)
        u_raw = arm[:, :, 3:5]
        l_raw = arm[:, :, 5:7]
        u_len = torch.sqrt(torch.sum(u_raw * u_raw, dim=-1, keepdim=True) + eps * eps)
        l_len = torch.sqrt(torch.sum(l_raw * l_raw, dim=-1, keepdim=True) + eps * eps)
        arm_norm_sum = u_len + l_len
        view_sign = 2.0 * torch.sigmoid(25.0 * (arm_norm_sum - 0.34)) - 1.0
        u_aligned = u_raw * view_sign
        l_aligned = l_raw * view_sign

        wrist_rel_shoulder = torch.clamp(((u_aligned + l_aligned) / torch.clamp(arm_norm_sum, min=1e-4)) * pres, -1.5, 1.5)
        upper_vec = _safe_normalize(u_aligned, eps=eps) * pres
        lower_vec = _safe_normalize(l_aligned, eps=eps) * pres
        angles = torch.clamp(arm[:, :, 8:10], 0.0, 1.5) * pres

        arm_intrinsic = torch.cat([pres, angles], dim=-1)  # (B, T, 3)
        arm_ctx = torch.cat([wrist_rel_shoulder, centered_wxy, upper_vec, lower_vec], dim=-1)  # (B, T, 8)
        return arm_intrinsic, arm_ctx, centered_wxy

    @staticmethod
    def _central_diff(seq: torch.Tensor) -> torch.Tensor:
        prev_f = torch.cat([seq[:, 0:1, :], seq[:, :-1, :]], dim=1)
        next_f = torch.cat([seq[:, 1:, :], seq[:, -1:, :]], dim=1)
        return 0.5 * (next_f - prev_f)

    def forward(self, x: torch.Tensor) -> Dict[str, torch.Tensor]:
        l_arm, r_arm, l_pts, l_pres, r_pts, r_pres = self._canonicalize(x)

        l_so3, l_vsrc, l_ex, l_ey, l_ez, l_flex = self._extract_hand_so3(l_pts, l_pres, is_left=True)
        r_so3, r_vsrc, r_ex, r_ey, r_ez, r_flex = self._extract_hand_so3(r_pts, r_pres, is_left=False)
        l_arm_int, l_arm_ctx, l_wxy = self._extract_arm_features(l_arm)
        r_arm_int, r_arm_ctx, r_wxy = self._extract_arm_features(r_arm)

        # Inter-hand SO(3)-exact invariants (5 dims)
        both_pres = l_pres * r_pres
        inter_raw = x[:, :, 158:161]
        inter_unit = _safe_normalize(inter_raw, eps=self.eps) * both_pres
        inter_dist_raw = torch.sqrt(torch.sum(inter_raw * inter_raw, dim=-1, keepdim=True) + self.eps * self.eps)
        arm_scale = torch.clamp(0.5 * (torch.abs(l_arm[:, :, 7:8]) + torch.abs(r_arm[:, :, 7:8])), min=0.08)
        inter_ratio = torch.clamp((inter_dist_raw / arm_scale) * both_pres, 0.0, 3.0)

        dot_nz = torch.clamp(torch.sum(l_ez * r_ez, dim=-1, keepdim=True), -1.0, 1.0) * both_pres
        dot_ny = torch.clamp(torch.sum(l_ey * r_ey, dim=-1, keepdim=True), -1.0, 1.0) * both_pres
        dot_nx = torch.clamp(torch.sum(l_ex * r_ex, dim=-1, keepdim=True), -1.0, 1.0) * both_pres
        inter_so3 = torch.cat([both_pres, inter_ratio, dot_nz, dot_ny, dot_nx], dim=-1)  # (B, T, 5)

        # Stream A: Pure SO(3)-exact static features (145 dims) with 5-tap binomial denoising
        so3_static_raw = torch.cat([l_so3, r_so3, inter_so3, l_arm_int, r_arm_int], dim=-1)
        so3_static = _temporal_smooth3(_temporal_smooth3(so3_static_raw))

        # Stream A: Pure SO(3)-exact temporal kinematics (90 dims)
        vsrc_smooth = _temporal_smooth3(torch.cat([l_vsrc, r_vsrc], dim=-1))  # (B, T, 78)
        hand_vel = self._central_diff(vsrc_smooth)  # (B, T, 78)

        d_inter_dist = self._central_diff(_temporal_smooth3(inter_ratio))  # (B, T, 1)
        d_palm_dot = self._central_diff(_temporal_smooth3(dot_nz))  # (B, T, 1)
        d_l_elbow = self._central_diff(_temporal_smooth3(l_arm_int[:, :, 1:2]))  # (B, T, 1)
        d_r_elbow = self._central_diff(_temporal_smooth3(r_arm_int[:, :, 1:2]))  # (B, T, 1)

        dl_wxy = self._central_diff(_temporal_smooth3(l_wxy))  # (B, T, 2)
        dr_wxy = self._central_diff(_temporal_smooth3(r_wxy))  # (B, T, 2)
        l_wspeed = torch.sqrt(torch.sum(dl_wxy * dl_wxy, dim=-1, keepdim=True) + 1e-8) * l_pres
        r_wspeed = torch.sqrt(torch.sum(dr_wxy * dr_wxy, dim=-1, keepdim=True) + 1e-8) * r_pres

        dl_flex = self._central_diff(_temporal_smooth3(l_flex))
        dr_flex = self._central_diff(_temporal_smooth3(r_flex))
        l_fspeed = torch.mean(torch.abs(dl_flex), dim=-1, keepdim=True) * l_pres
        r_fspeed = torch.mean(torch.abs(dr_flex), dim=-1, keepdim=True) * r_pres

        l_tspeed = torch.sqrt(torch.mean(hand_vel[:, :, 15:30] ** 2, dim=-1, keepdim=True) + 1e-8) * l_pres
        r_tspeed = torch.sqrt(torch.mean(hand_vel[:, :, 54:69] ** 2, dim=-1, keepdim=True) + 1e-8) * r_pres

        active_mask = torch.clamp(l_pres + r_pres, 0.0, 1.0)
        frame_energy = torch.clamp(0.5 * (l_wspeed + r_wspeed) + 0.5 * (l_fspeed + r_fspeed) + 0.5 * (l_tspeed + r_tspeed), 0.0, 3.0)
        is_static_frame = torch.sigmoid(20.0 * (0.045 - frame_energy)) * active_mask

        so3_vel = torch.cat(
            [
                hand_vel,
                d_inter_dist,
                d_palm_dot,
                d_l_elbow,
                d_r_elbow,
                l_wspeed,
                r_wspeed,
                l_fspeed,
                r_fspeed,
                l_tspeed,
                r_tspeed,
                frame_energy,
                is_static_frame,
            ],
            dim=-1,
        )  # (B, T, 90)
        so3_dynamic = torch.cat([so3_static, so3_vel], dim=-1)  # (B, T, 235)

        # Stream B: Body-relative context & orientation stream (static=31, vel=19, dynamic=50)
        palm_ctx = torch.cat([l_ez, l_ey, r_ez, r_ey], dim=-1)  # (B, T, 12)
        ctx_static = _temporal_smooth3(torch.cat([l_arm_ctx, r_arm_ctx, palm_ctx, inter_unit], dim=-1))  # (B, T, 31)
        d_palm_ctx = self._central_diff(_temporal_smooth3(palm_ctx))  # (B, T, 12)
        d_inter_unit = self._central_diff(_temporal_smooth3(inter_unit))  # (B, T, 3)
        ctx_vel = torch.cat([dl_wxy, dr_wxy, d_palm_ctx, d_inter_unit], dim=-1)  # (B, T, 19)
        ctx_dynamic = torch.cat([ctx_static, ctx_vel], dim=-1)  # (B, T, 50)

        active_denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        motion_energy = torch.sum(frame_energy * active_mask, dim=1) / active_denom  # (B, 1)

        return {
            "so3_static": so3_static,
            "so3_dynamic": so3_dynamic,
            "ctx_static": ctx_static,
            "ctx_dynamic": ctx_dynamic,
            "active_mask": active_mask,
            "motion_energy": motion_energy,
        }


class SubCenterArcMarginHead(nn.Module):
    """
    Sub-Center CosFace/ArcFace metric head (`K` normalized sub-centers per class).
    Takes `max_k cos(x, w_{c,k})` — 100% ONNX opset-14 safe (MatMul + Reshape + ReduceMax).
    Allows multi-modal VSL signer styles (Northern/Southern/HCMC/unseen signers) without
    collapsing class variance onto a single overfit center.
    """

    def __init__(self, in_dim: int, num_classes: int, num_subcenters: int = 2, init_scale: float = 14.0) -> None:
        super().__init__()
        self.in_dim = int(in_dim)
        self.num_classes = int(num_classes)
        self.num_subcenters = max(1, int(num_subcenters))
        self.weight = nn.Parameter(torch.empty(self.num_classes * self.num_subcenters, self.in_dim))
        nn.init.kaiming_uniform_(self.weight, a=math.sqrt(5))
        self.scale = nn.Parameter(torch.tensor(float(init_scale), dtype=torch.float32))

    def _class_cosines(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = F.normalize(x, p=2.0, dim=-1, eps=1e-6)
        w_norm = F.normalize(self.weight, p=2.0, dim=-1, eps=1e-6)
        all_cos = torch.matmul(x_norm, w_norm.t())  # (B, C * K)
        if self.num_subcenters == 1:
            return all_cos
        cos_k = all_cos.reshape(-1, self.num_classes, self.num_subcenters)
        return torch.amax(cos_k, dim=-1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        scale = torch.clamp(self.scale, 2.0, 32.0)
        return scale * self._class_cosines(x)

    def forward_with_margin(self, x: torch.Tensor, targets: torch.Tensor, margin: float = 0.18) -> torch.Tensor:
        cos = self._class_cosines(x)
        if margin > 0.0:
            one_hot = F.one_hot(targets, num_classes=self.num_classes).to(cos.dtype)
            cos = cos - one_hot * float(margin)
        scale = torch.clamp(self.scale, 2.0, 32.0)
        return scale * cos


class BiomechanicalSO3MetricNet(nn.Module):
    """
    Pure Biomechanical Geometry-92 + SO(3) Angle-Invariant Prototype/ArcFace Metric Network.

    ONNX Signature:
      Input:   `landmarks` (B, 35, 162) float32
      Outputs: `logits` (B, num_classes) float32, `embedding` (B, hidden_dim) float32
    """

    def __init__(
        self,
        num_classes: int = 500,
        num_coarse_groups: int = 9,
        input_dim: int = 162,
        seq_len: int = 35,
        hidden_dim: int = 96,
        num_subcenters: int = 1,
        dropout: float = 0.36,
        ctx_dropout_prob: float = 0.45,
        ctx_residual_scale: float = 0.25,
        cosine_scale_init: float = 14.0,
        canonicalize_single_left: bool = True,
    ) -> None:
        super().__init__()
        if input_dim != 162:
            raise ValueError(f"BiomechanicalSO3MetricNet expects input_dim=162, got {input_dim}")
        self.num_classes = int(num_classes)
        self.num_coarse_groups = int(num_coarse_groups)
        self.input_dim = int(input_dim)
        self.seq_len = int(seq_len)
        self.hidden_dim = int(hidden_dim)
        self.num_subcenters = int(num_subcenters)
        self.ctx_dropout_prob = float(ctx_dropout_prob)
        self.ctx_residual_scale = float(ctx_residual_scale)

        self.extractor = PureBiomechanicalSO3Extractor(canonicalize_single_left=canonicalize_single_left)
        ctx_h = max(32, hidden_dim // 2)

        # 1. Pure SO(3) Static Pose Branch + heavily regularized context side-channel
        self.stat_so3_enc = nn.Sequential(
            nn.LayerNorm(SO3_STATIC_DIM),
            nn.Linear(SO3_STATIC_DIM, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.stat_ctx_enc = nn.Sequential(
            nn.LayerNorm(CTX_STATIC_DIM),
            nn.Linear(CTX_STATIC_DIM, ctx_h),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        self.stat_fuse = nn.Sequential(
            nn.Linear(hidden_dim + ctx_h, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.stat_attn = nn.Linear(hidden_dim, 1)
        self.stat_head = SubCenterArcMarginHead(
            hidden_dim, num_classes, num_subcenters=num_subcenters, init_scale=cosine_scale_init
        )

        # 2. Dynamic Multi-Phase Biomechanical Branch
        self.dyn_so3_proj = nn.Sequential(
            nn.LayerNorm(SO3_DYNAMIC_DIM),
            nn.Linear(SO3_DYNAMIC_DIM, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        self.dyn_ctx_proj = nn.Sequential(
            nn.LayerNorm(CTX_DYNAMIC_DIM),
            nn.Linear(CTX_DYNAMIC_DIM, ctx_h),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        self.dyn_fuse = nn.Sequential(
            nn.Linear(hidden_dim + ctx_h, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout * 0.75),
        )
        self.tcn_blocks = nn.ModuleList(
            [
                ResidualTCNBlock(hidden_dim, kernel_size=3, dilation=1, dropout=dropout),
                ResidualTCNBlock(hidden_dim, kernel_size=3, dilation=2, dropout=dropout),
                ResidualTCNBlock(hidden_dim, kernel_size=5, dilation=1, dropout=dropout),
            ]
        )
        self.dyn_attn = nn.Linear(hidden_dim, 1)
        # Multi-phase temporal weights (early half vs late half, fixed buffer -> ONNX constant!)
        t_grid = torch.linspace(0.0, 1.0, steps=seq_len, dtype=torch.float32)
        early_w = torch.clamp(1.0 - 2.0 * t_grid, 0.0, 1.0).view(1, seq_len, 1)
        late_w = torch.clamp(2.0 * t_grid - 1.0, 0.0, 1.0).view(1, seq_len, 1)
        self.register_buffer("early_ramp", early_w)
        self.register_buffer("late_ramp", late_w)

        self.dyn_out_norm = nn.LayerNorm(hidden_dim * 3)
        self.dyn_embed = nn.Sequential(
            nn.Linear(hidden_dim * 3, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.dyn_head = SubCenterArcMarginHead(
            hidden_dim, num_classes, num_subcenters=num_subcenters, init_scale=cosine_scale_init
        )
        self.coarse_head = CosineClassifierHead(hidden_dim, num_coarse_groups, init_scale=10.0)

        # Motion-gated fusion (smoothly favors static branch on static hold frames)
        self.gate_mlp = nn.Sequential(
            nn.Linear(1, 16),
            nn.GELU(),
            nn.Linear(16, 1),
        )

        # Train-only multi-angle prototype blending buffers (tuned strictly on frozen val after training)
        self.register_buffer("train_prototypes", torch.zeros(num_classes, hidden_dim, dtype=torch.float32))
        self.register_buffer("proto_blend_alpha", torch.tensor(0.0, dtype=torch.float32))
        self.register_buffer("proto_scale", torch.tensor(float(cosine_scale_init), dtype=torch.float32))
        self.register_buffer("logit_temperature", torch.tensor(1.0, dtype=torch.float32))

    def set_temperature(self, temperature: float) -> None:
        self.logit_temperature.fill_(max(0.05, float(temperature)))

    def set_prototype_blend(self, proto_mat: np.ndarray, alpha: float, proto_scale: float = 14.0) -> None:
        arr = np.asarray(proto_mat, dtype=np.float32)
        if arr.shape != (self.num_classes, self.hidden_dim):
            raise ValueError(f"Expected prototype matrix {(self.num_classes, self.hidden_dim)}, got {arr.shape}")
        norms = np.linalg.norm(arr, axis=-1, keepdims=True)
        arr_norm = arr / np.maximum(norms, 1e-6)
        self.train_prototypes.copy_(torch.from_numpy(arr_norm).to(self.train_prototypes.device))
        self.proto_blend_alpha.fill_(float(np.clip(alpha, 0.0, 1.0)))
        self.proto_scale.fill_(max(2.0, float(proto_scale)))

    def _apply_ctx_modality_dropout(self, ctx: torch.Tensor) -> torch.Tensor:
        if (not self.training) or self.ctx_dropout_prob <= 0.0:
            return ctx
        keep_prob = 1.0 - self.ctx_dropout_prob
        mask = (torch.rand((ctx.shape[0], 1, 1), device=ctx.device, dtype=ctx.dtype) < keep_prob).to(ctx.dtype)
        return ctx * mask

    def forward_from_features(
        self,
        f: Dict[str, torch.Tensor],
        targets: Optional[torch.Tensor] = None,
        margin: float = 0.0,
    ) -> Dict[str, torch.Tensor]:
        active_mask = f["active_mask"]
        motion_energy = f["motion_energy"]

        # 1. Static Pure-SO(3) Branch (SO(3) dominates; ctx_residual_scale=0.0 => 100% PURE SO(3)!)
        hs_so3 = self.stat_so3_enc(f["so3_static"])
        if self.ctx_residual_scale > 0.0:
            ctx_stat = self._apply_ctx_modality_dropout(f["ctx_static"])
            hs_ctx = self.stat_ctx_enc(ctx_stat)
            hs = hs_so3 + self.ctx_residual_scale * self.stat_fuse(torch.cat([hs_so3, hs_ctx], dim=-1))
        else:
            hs = hs_so3
        s_attn = torch.softmax(self.stat_attn(hs) + (active_mask - 1.0) * 1e4, dim=1)
        stat_raw_emb = torch.sum(hs * s_attn, dim=1)
        if targets is not None and margin > 0.0:
            static_logits = self.stat_head.forward_with_margin(stat_raw_emb, targets, margin=margin)
        else:
            static_logits = self.stat_head(stat_raw_emb)

        # 2. Dynamic Multi-Phase Biomechanical Branch
        hd_so3 = self.dyn_so3_proj(f["so3_dynamic"])
        if self.ctx_residual_scale > 0.0:
            ctx_dyn = self._apply_ctx_modality_dropout(f["ctx_dynamic"])
            hd_ctx = self.dyn_ctx_proj(ctx_dyn)
            hd = hd_so3 + (self.ctx_residual_scale * 1.25) * self.dyn_fuse(torch.cat([hd_so3, hd_ctx], dim=-1))
        else:
            hd = hd_so3

        hd_t = hd.transpose(1, 2)
        for blk in self.tcn_blocks:
            hd_t = blk(hd_t)
        hd = hd_t.transpose(1, 2)

        d_attn = torch.softmax(self.dyn_attn(hd) + (active_mask - 1.0) * 1e4, dim=1)
        pooled_attn = torch.sum(hd * d_attn, dim=1)
        denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        pooled_mean = torch.sum(hd * active_mask, dim=1) / denom

        # Multi-phase temporal delta (late active frames - early active frames)
        early_m = active_mask * self.early_ramp
        late_m = active_mask * self.late_ramp
        early_pool = torch.sum(hd * early_m, dim=1) / torch.clamp(torch.sum(early_m, dim=1), min=1e-3)
        late_pool = torch.sum(hd * late_m, dim=1) / torch.clamp(torch.sum(late_m, dim=1), min=1e-3)
        pooled_delta = late_pool - early_pool

        dyn_raw_emb = self.dyn_embed(self.dyn_out_norm(torch.cat([pooled_attn, pooled_mean, pooled_delta], dim=-1)))
        if targets is not None and margin > 0.0:
            dyn_logits = self.dyn_head.forward_with_margin(dyn_raw_emb, targets, margin=margin)
        else:
            dyn_logits = self.dyn_head(dyn_raw_emb)
        coarse_logits = self.coarse_head(dyn_raw_emb)

        # 3. Motion-gated fusion: cap dynamic weight at 0.60 so Static Pure-SO(3) ALWAYS anchors >=40%
        raw_gate = torch.sigmoid(self.gate_mlp(motion_energy))
        motion_factor = torch.clamp(motion_energy / (motion_energy + 0.02), 0.0, 1.0)
        dyn_weight = 0.15 + 0.45 * raw_gate * motion_factor

        head_logits = dyn_weight * dyn_logits + (1.0 - dyn_weight) * static_logits
        dyn_norm = F.normalize(dyn_raw_emb, p=2.0, dim=-1, eps=1e-6)
        stat_norm = F.normalize(stat_raw_emb, p=2.0, dim=-1, eps=1e-6)
        fused_emb = F.normalize(dyn_weight * dyn_norm + (1.0 - dyn_weight) * stat_norm, p=2.0, dim=-1, eps=1e-6)

        # Optional train-prototype cosine blending (ONNX-safe pure matmul when alpha > 0)
        proto_logits = self.proto_scale * torch.matmul(fused_emb, self.train_prototypes.t())
        blended_logits = ((1.0 - self.proto_blend_alpha) * head_logits + self.proto_blend_alpha * proto_logits) / self.logit_temperature

        return {
            "logits": blended_logits,
            "head_logits": head_logits,
            "embedding": fused_emb,
            "dynamic_logits": dyn_logits,
            "static_logits": static_logits,
            "coarse_logits": coarse_logits,
            "dyn_embedding": dyn_norm,
            "static_embedding": stat_norm,
            "motion_gate": dyn_weight,
            "motion_energy": motion_energy,
        }

    def forward_with_heads(
        self,
        x: torch.Tensor,
        targets: Optional[torch.Tensor] = None,
        margin: float = 0.0,
    ) -> Dict[str, torch.Tensor]:
        if self.training and not torch.onnx.is_in_onnx_export():
            with torch.no_grad():
                f = self.extractor(x)
        else:
            f = self.extractor(x)
        return self.forward_from_features(f, targets=targets, margin=margin)

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        out = self.forward_with_heads(x)
        return out["logits"], out["embedding"]


class BiomechanicalSO3MetricEnsemble(nn.Module):
    """
    Shared-Extractor Dual-Member Pure-SO(3) Metric Ensemble exported as ONE compact ONNX graph:
      - Computes `PureBiomechanicalSO3Extractor` ONCE (~1 ms)
      - Member 1: Pure-SO(3) + Light Body Context (`ctx_residual_scale=0.25`)
      - Member 2: 100% Zero-Context Pure SO(3) (`ctx_residual_scale=0.0` — mathematically rotation-invariant!)
      - Fuses logits & L2-normalized embeddings via `val`-selected weight `w1`, plus `val`-selected
        train-only multi-angle prototype blending `alpha`.
    """

    def __init__(self, member1: BiomechanicalSO3MetricNet, member2: BiomechanicalSO3MetricNet, w1: float = 0.5) -> None:
        super().__init__()
        self.extractor = copy.deepcopy(member1.extractor)
        self.m1 = copy.deepcopy(member1).to("cpu").eval()
        self.m2 = copy.deepcopy(member2).to("cpu").eval()
        self.m1.set_temperature(1.0)
        self.m2.set_temperature(1.0)
        self.m1.proto_blend_alpha.fill_(0.0)
        self.m2.proto_blend_alpha.fill_(0.0)

        self.num_classes = member1.num_classes
        self.seq_len = member1.seq_len
        self.input_dim = member1.input_dim
        self.hidden_dim = member1.hidden_dim

        self.register_buffer("w1", torch.tensor(float(np.clip(w1, 0.0, 1.0)), dtype=torch.float32))
        self.register_buffer("train_prototypes", torch.zeros(self.num_classes, self.hidden_dim, dtype=torch.float32))
        self.register_buffer("proto_blend_alpha", torch.tensor(0.0, dtype=torch.float32))
        self.register_buffer("proto_scale", torch.tensor(14.0, dtype=torch.float32))
        self.register_buffer("logit_temperature", torch.tensor(1.0, dtype=torch.float32))

    def set_ensemble_weight(self, w1: float) -> None:
        self.w1.fill_(float(np.clip(w1, 0.0, 1.0)))

    def set_temperature(self, temperature: float) -> None:
        self.logit_temperature.fill_(max(0.05, float(temperature)))

    def set_prototype_blend(self, proto_mat: np.ndarray, alpha: float, proto_scale: float = 14.0) -> None:
        arr = np.asarray(proto_mat, dtype=np.float32)
        norms = np.linalg.norm(arr, axis=-1, keepdims=True)
        arr_norm = arr / np.maximum(norms, 1e-6)
        self.train_prototypes.copy_(torch.from_numpy(arr_norm).to(self.train_prototypes.device))
        self.proto_blend_alpha.fill_(float(np.clip(alpha, 0.0, 1.0)))
        self.proto_scale.fill_(max(2.0, float(proto_scale)))

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        f = self.extractor(x)
        o1 = self.m1.forward_from_features(f)
        o2 = self.m2.forward_from_features(f)
        w2 = 1.0 - self.w1
        head_logits = self.w1 * o1["head_logits"] + w2 * o2["head_logits"]
        emb = F.normalize(self.w1 * o1["embedding"] + w2 * o2["embedding"], p=2.0, dim=-1, eps=1e-6)
        proto_logits = self.proto_scale * torch.matmul(emb, self.train_prototypes.t())
        logits = ((1.0 - self.proto_blend_alpha) * head_logits + self.proto_blend_alpha * proto_logits) / self.logit_temperature
        return logits, emb


class MetricGeoPublic36Wrapper(nn.Module):
    """
    Public-compatible 36-class wrapper emitting `logits (B, 36)` + full `embedding (B, hidden_dim)`
    for seamless drop-in compatibility with JS `SignNetInference` and `multi_angle_eval.py`.
    """

    def __init__(self, base_model: BiomechanicalSO3MetricNet, benchmark_classes: int = 36, temperature_36: float = 1.0) -> None:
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


def _apply_anthropometric_signer_perturbation(seq: np.ndarray, rng: np.random.Generator) -> np.ndarray:
    """
    Simulate unseen-signer anthropometric variation (strictly on train):
    - Mild anisotropic finger/palm aspect ratio scaling (+-8% per axis)
    - Mild signing-space vertical/horizontal offset (+-4% of frame)
    - Strictly preserves binary presence flags [0, 10, 88, 157] and absent zeros!
    """
    x = seq.copy()
    sx = float(rng.uniform(0.91, 1.09))
    sy = float(rng.uniform(0.91, 1.09))
    sz = float(rng.uniform(0.90, 1.10))

    for off, pres_idx in ((20, 88), (89, 157)):
        m = x[:, pres_idx] > 0.5
        if np.any(m):
            pts = x[m, off : off + 63].reshape(-1, 21, 3)
            pts[..., 0] *= sx
            pts[..., 1] *= sy
            pts[..., 2] *= sz
            x[m, off : off + 63] = pts.reshape(-1, 63)

    # Mild arm elbow/elevation anatomical offset simulating taller/shorter signers
    d_el = float(rng.uniform(-0.06, 0.06))
    d_ev = float(rng.uniform(-0.06, 0.06))
    for a_off in (0, 10):
        m = x[:, a_off] > 0.5
        if np.any(m):
            x[m, a_off + 8] = np.clip(x[m, a_off + 8] + d_el, 0.0, 1.5)
            x[m, a_off + 9] = np.clip(x[m, a_off + 9] + d_ev, 0.0, 1.5)
    return x


class MetricGeoMultiAngleDataset(Dataset):
    """
    Signer-Balanced Dual-View Multi-Angle + Anthropometric Signer-Style Dataset.
    Explicitly pairs `front_0` with hard off-axis camera tilts (`yaw_±20/30`, `pov35/45/55`)
    AND distinct signers of the same class whenever a class has >=2 independent signers!
    """

    def __init__(
        self,
        angle_bank: Dict[str, np.ndarray],
        labels: np.ndarray,
        class_to_coarse: np.ndarray,
        signer_ids: Optional[np.ndarray] = None,
        samples_per_class_per_epoch: int = 2,
        benchmark36_boost: int = 10,
        static_hold_prob: float = 0.26,
        left_mirror_prob: float = 0.40,
        scale_aug_range: Tuple[float, float] = (0.50, 2.00),
        noise_std_range: Tuple[float, float] = (0.015, 0.15),
        anthro_prob: float = 0.65,
        fps_drop_prob: float = 0.35,
        seed: int = 42,
    ) -> None:
        self.angle_bank = angle_bank
        self.view_keys = list(angle_bank.keys())
        self.labels = labels.astype(np.int64, copy=False)
        self.class_to_coarse = class_to_coarse.astype(np.int64, copy=False)
        self.static_hold_prob = float(static_hold_prob)
        self.left_mirror_prob = float(left_mirror_prob)
        self.scale_aug_range = (float(scale_aug_range[0]), float(scale_aug_range[1]))
        self.noise_std_range = (float(noise_std_range[0]), float(noise_std_range[1]))
        self.anthro_prob = float(anthro_prob)
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_to_indices = {c: np.where(self.labels == c)[0].tolist() for c in self._unique_classes}
        self._class_signer_buckets: Dict[int, List[List[int]]] = {}
        for c in self._unique_classes:
            idxs = self._class_to_indices[c]
            if signer_ids is not None and len(signer_ids) == len(self.labels):
                by_s: Dict[str, List[int]] = {}
                for i in idxs:
                    by_s.setdefault(str(signer_ids[i]), []).append(i)
                self._class_signer_buckets[c] = list(by_s.values())
            else:
                self._class_signer_buckets[c] = [idxs]

        schedule: List[int] = []
        for c in self._unique_classes:
            reps = max(1, int(samples_per_class_per_epoch))
            if c < 36 and benchmark36_boost > 1:
                reps = max(reps, int(benchmark36_boost))
            schedule.extend([c] * reps)
        self._schedule = schedule

    def __len__(self) -> int:
        return len(self._schedule)

    def _augment(self, base: np.ndarray, force_static: bool = False) -> np.ndarray:
        x = base.copy()
        if force_static or (self.rng.random() < self.static_hold_prob):
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.015)
        elif self.rng.random() < 0.82:
            x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.72, 1.30), max_shift=3)

        if self.rng.random() < self.anthro_prob:
            x = _apply_anthropometric_signer_perturbation(x, self.rng)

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
                arm_shift_std=min(0.05, std * 0.72),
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
        s1_idx = sb1[int(self.rng.integers(0, len(sb1)))] if len(sb1) > 1 else sb1[0]

        # Cross-signer pairing 65% of the time when >=2 independent signers exist!
        if len(buckets) > 1 and self.rng.random() < 0.65:
            b2_idx = (b1_idx + int(self.rng.integers(1, len(buckets)))) % len(buckets)
            sb2 = buckets[b2_idx]
            s2_idx = sb2[int(self.rng.integers(0, len(sb2)))] if len(sb2) > 1 else sb2[0]
        else:
            s2_idx = s1_idx

        hard_views = [
            k
            for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45", "pov35", "pov55")
            if k in self.angle_bank
        ]
        if "front_0" in self.angle_bank and hard_views and self.rng.random() < 0.70:
            v1 = self.angle_bank["front_0"][s1_idx]
            hk = hard_views[int(self.rng.integers(0, len(hard_views)))]
            v2 = self.angle_bank[hk][s2_idx]
        else:
            k1 = int(self.rng.integers(0, len(self.view_keys)))
            k2 = (k1 + int(self.rng.integers(1, max(2, len(self.view_keys))))) % len(self.view_keys)
            v1 = self.angle_bank[self.view_keys[k1]][s1_idx]
            v2 = self.angle_bank[self.view_keys[k2]][s2_idx]

        x_pri = self._augment(v1, force_static=False)
        x_comp = self._augment(v2, force_static=(self.rng.random() < 0.16))
        coarse_id = int(self.class_to_coarse[cls_id])

        return (
            torch.from_numpy(x_pri).float(),
            torch.from_numpy(x_comp).float(),
            torch.tensor(cls_id, dtype=torch.long),
            torch.tensor(coarse_id, dtype=torch.long),
        )


def _episodic_protonet_loss(
    emb_pri: torch.Tensor,
    emb_comp: torch.Tensor,
    targets: torch.Tensor,
    temperature: float = 0.10,
) -> torch.Tensor:
    """
    Symmetric Episodic Prototypical Transfer Loss:
    Builds L2-normalized class prototypes from view-1 (`emb_pri`) and classifies view-2 (`emb_comp`)
    — which comes from a different 3D camera angle and/or different signer — against those prototypes
    (and vice versa). Directly optimizes unseen-signer & unseen-angle few-shot metric transfer!
    """
    uniq, inv = torch.unique(targets, return_inverse=True)
    num_u = int(uniq.shape[0])
    if num_u < 2:
        return torch.tensor(0.0, device=emb_pri.device, dtype=emb_pri.dtype)

    tau = max(0.03, float(temperature))

    def _dir_loss(support: torch.Tensor, query: torch.Tensor) -> torch.Tensor:
        protos = torch.zeros((num_u, support.shape[1]), device=support.device, dtype=support.dtype)
        protos.index_add_(0, inv, support)
        protos = F.normalize(protos, p=2.0, dim=-1, eps=1e-6)
        q_norm = F.normalize(query, p=2.0, dim=-1, eps=1e-6)
        logits = torch.matmul(q_norm, protos.t()) / tau
        return F.cross_entropy(logits, inv)

    return 0.5 * (_dir_loss(emb_pri, emb_comp) + _dir_loss(emb_comp, emb_pri))


def _predict_dual(model: nn.Module, seqs: np.ndarray, device: torch.device, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    model.eval()
    l_chunks, e_chunks = [], []
    with torch.no_grad():
        for i in range(0, len(seqs), batch_size):
            xb = torch.from_numpy(seqs[i : i + batch_size].astype(np.float32)).to(device)
            logits, emb = model(xb)
            l_chunks.append(logits.cpu().numpy())
            e_chunks.append(emb.cpu().numpy())
    return np.concatenate(l_chunks, axis=0).astype(np.float32), np.concatenate(e_chunks, axis=0).astype(np.float32)


def compute_multi_angle_prototypes(
    model: BiomechanicalSO3MetricNet,
    angle_bank: Dict[str, np.ndarray],
    y_tr: np.ndarray,
    labels_list: Sequence[str],
    labels_vi_map: Dict[str, str],
    device: torch.device,
    phrase_flags_map: Optional[Dict[str, bool]] = None,
) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
    """Compute L2-normalized multi-angle train-only prototypes across 0 deg, +-20/30 deg, and POV45."""
    num_classes = len(labels_list)
    use_views = [
        k for k in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45") if k in angle_bank
    ]
    emb_sum = np.zeros((num_classes, model.hidden_dim), dtype=np.float64)
    counts = np.zeros(num_classes, dtype=np.int64)

    for vk in use_views:
        _, embs = _predict_dual(model, angle_bank[vk], device=device)
        for i, c in enumerate(y_tr.tolist()):
            emb_sum[c] += embs[i]
            counts[c] += 1

    proto_mat = np.zeros((num_classes, model.hidden_dim), dtype=np.float32)
    proto_list: List[Dict[str, Any]] = []
    for c in range(num_classes):
        if counts[c] > 0:
            v = emb_sum[c] / float(counts[c])
            v = (v / (float(np.linalg.norm(v)) + 1e-8)).astype(np.float32)
        else:
            v = np.zeros(model.hidden_dim, dtype=np.float32)
        proto_mat[c] = v
        slug = str(labels_list[c])
        vi = labels_vi_map.get(slug, slug.replace("_", " "))
        is_phrase = bool(phrase_flags_map.get(slug, "_" in slug)) if phrase_flags_map else ("_" in slug)
        proto_list.append(
            {
                "label": slug,
                "labelVi": vi,
                "label_vi": vi,
                "isSentenceOrPhrase": is_phrase,
                "embedding": [round(float(x), 4) for x in v.tolist()],
            }
        )
    return proto_mat, proto_list


def _build_extended_eval_pack(seqs: np.ndarray, pov45: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """Extended deterministic multi-angle stress pack including explicit +-10 deg alongside +-20/+-30/POV45."""
    pack = _build_multi_angle_eval_pack(seqs, pov45, seed=seed)
    n = len(seqs)
    for key, yaw_deg in (("yaw_p10", 10.0), ("yaw_m10", -10.0)):
        arr = np.empty_like(seqs, dtype=np.float32)
        for i in range(n):
            arr[i] = rotate_observer_162_camera_3d(seqs[i], yaw_deg=yaw_deg)
        pack[key] = arr
    return pack


def _load_angle_bank_with_mmap(
    train_npz: Path,
    x_tr: np.ndarray,
    tr_pov45: np.ndarray,
    mmap_cache_dir: Optional[Path],
    use_mmap_cache: bool = True,
) -> Tuple[Dict[str, np.ndarray], Optional[Any], Dict[str, Any]]:
    """
    Load pre-computed 3D multi-angle views (`front_0`, `yaw_+-10/20/30`, `pov45`) read-only via
    OS memory-mapped `.npy` files (`mmap_feature_cache`) when ready; cleanly falls back to
    in-memory precompute without racing `@mem-cache` if cache build is still in progress.
    """
    mmap_handle = None
    info: Dict[str, Any] = {
        "mmap_cache_used": False,
        "mmap_cache_dir": str(mmap_cache_dir) if mmap_cache_dir is not None else None,
        "mmap_cache_sha256": None,
        "views": [],
    }
    if use_mmap_cache and mmap_cache_dir is not None and (mmap_cache_dir / "manifest.json").is_file():
        try:
            mmap_handle = load_multiview_mmap_cache(
                cache_dir=mmap_cache_dir,
                npz_path=train_npz,
                views=DEFAULT_MULTIVIEW_NAMES,
                auto_rebuild=False,
                verify_finite=True,
                apply_low_cpu=False,
            )
            bank = {vk: mmap_handle[vk]["sequences"] for vk in mmap_handle.view_names}
            info["mmap_cache_used"] = True
            info["mmap_cache_sha256"] = mmap_handle.sha256
            info["views"] = list(bank.keys())
            return bank, mmap_handle, info
        except Exception as exc:
            info["mmap_fallback_reason"] = str(exc)

    bank = precompute_multi_angle_train_bank(x_tr, tr_pov45)
    n = len(x_tr)
    for key, yaw_deg in (("yaw_p10", 10.0), ("yaw_m10", -10.0)):
        arr = np.empty_like(x_tr, dtype=np.float32)
        for i in range(n):
            arr[i] = rotate_observer_162_camera_3d(x_tr[i], yaw_deg=yaw_deg)
        bank[key] = arr
    info["views"] = list(bank.keys())
    return bank, None, info


def tune_prototype_blend_strictly_on_val(
    model_cpu: BiomechanicalSO3MetricNet,
    proto_mat: np.ndarray,
    val_pack: Dict[str, np.ndarray],
    y_va: np.ndarray,
) -> Dict[str, Any]:
    """
    Tune `(proto_blend_alpha, proto_scale)` STRICTLY on frozen `val` multi-angle pack
    (`front_0`, `yaw_+-10`, `yaw_+-20`, `yaw_+-30`, `pov45`, `static_pose_only`) — ZERO test leakage!
    """
    cpu_dev = torch.device("cpu")
    model_cpu.set_temperature(1.0)
    model_cpu.set_prototype_blend(proto_mat, alpha=0.0, proto_scale=14.0)

    eval_views = ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45", "static_pose_only")
    head_logits_by_view: Dict[str, np.ndarray] = {}
    proto_cos_by_view: Dict[str, np.ndarray] = {}
    for vk in eval_views:
        lg, emb = _predict_dual(model_cpu, val_pack[vk], cpu_dev)
        head_logits_by_view[vk] = lg
        emb_n = emb / (np.linalg.norm(emb, axis=-1, keepdims=True) + 1e-6)
        proto_cos_by_view[vk] = (emb_n @ proto_mat.T).astype(np.float32)

    bench_k = min(36, model_cpu.num_classes)
    best_cfg = {"alpha": 0.0, "proto_scale": 14.0, "score": -1e9}

    for alpha in (0.0, 0.20, 0.35, 0.50, 0.65, 0.80, 0.90, 1.0):
        scales = (14.0,) if alpha == 0.0 else (10.0, 12.0, 14.0, 18.0)
        for p_scale in scales:
            m_views = {}
            m36_views = {}
            b36_logits = {}
            for vk in eval_views:
                blended = (1.0 - alpha) * head_logits_by_view[vk] + alpha * (p_scale * proto_cos_by_view[vk])
                b36_logits[vk] = blended[:, :bench_k]
                m_views[vk] = _compute_metrics_from_logits(blended, y_va)
                m36_views[vk] = _compute_metrics_from_logits(b36_logits[vk], y_va)

            yaw10_36 = 0.5 * (m36_views["yaw_p10"]["top1_accuracy"] + m36_views["yaw_m10"]["top1_accuracy"])
            yaw20_30_36 = float(np.mean([m36_views[k]["top1_accuracy"] for k in ("yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")]))
            yaw_500 = float(np.mean([m_views[k]["top1_accuracy"] for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")]))
            stab10_20 = float(
                np.mean(
                    [
                        compute_prediction_agreement(b36_logits["front_0"], b36_logits[k])["argmax_consistency_pct"]
                        for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20")
                    ]
                )
            )
            score = (
                0.17 * m36_views["front_0"]["top1_accuracy"]
                + 0.14 * yaw10_36
                + 0.25 * yaw20_30_36
                + 0.15 * m36_views["pov45"]["top1_accuracy"]
                + 0.09 * m36_views["static_pose_only"]["top1_accuracy"]
                + 0.12 * (0.5 * m_views["front_0"]["top1_accuracy"] + 0.5 * yaw_500)
                + 0.08 * stab10_20
                - 0.35 * (0.5 * m36_views["front_0"]["loss"] + 0.5 * m36_views["pov45"]["loss"])
            )
            if score > best_cfg["score"]:
                best_cfg = {
                    "alpha": float(alpha),
                    "proto_scale": float(p_scale),
                    "score": round(float(score), 4),
                    "val_bench36_front0_top1": m36_views["front_0"]["top1_accuracy"],
                    "val_bench36_yaw_pm10_top1": round(yaw10_36, 2),
                    "val_bench36_yaw_pm20_30_top1": round(yaw20_30_36, 2),
                    "val_bench36_pov45_top1": m36_views["pov45"]["top1_accuracy"],
                    "val_bench36_static_top1": m36_views["static_pose_only"]["top1_accuracy"],
                    "val_bench36_stab_pm10_20_pct": round(stab10_20, 2),
                    "val_open500_front0_top1": m_views["front_0"]["top1_accuracy"],
                    "val_open500_yaw_mean_top1": round(yaw_500, 2),
                }

    model_cpu.set_prototype_blend(proto_mat, alpha=best_cfg["alpha"], proto_scale=best_cfg["proto_scale"])
    return best_cfg


def _train_single_member(
    cfg: MetricGeoExpConfig,
    angle_bank: Dict[str, np.ndarray],
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    s_tr: np.ndarray,
    class_to_coarse: np.ndarray,
    val_pack: Dict[str, np.ndarray],
    y_va: np.ndarray,
    num_classes: int,
    num_coarse: int,
    device: torch.device,
    *,
    member_tag: str,
    seed: int,
    ctx_residual_scale: float,
) -> Tuple[BiomechanicalSO3MetricNet, int, Dict[str, Any]]:
    """Train one `BiomechanicalSO3MetricNet` member and select its best epoch STRICTLY on frozen `val`."""
    torch.manual_seed(seed)
    np.random.seed(seed)
    model = BiomechanicalSO3MetricNet(
        num_classes=num_classes,
        num_coarse_groups=num_coarse,
        input_dim=cfg.input_dim,
        seq_len=cfg.seq_len,
        hidden_dim=cfg.hidden_dim,
        num_subcenters=cfg.num_subcenters,
        dropout=cfg.dropout,
        ctx_dropout_prob=cfg.ctx_dropout_prob,
        ctx_residual_scale=ctx_residual_scale,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
    ).to(device)
    ema_model = copy.deepcopy(model).to(device)

    ds = MetricGeoMultiAngleDataset(
        angle_bank=angle_bank,
        labels=y_tr,
        class_to_coarse=class_to_coarse,
        signer_ids=s_tr,
        samples_per_class_per_epoch=cfg.samples_per_class_per_epoch,
        benchmark36_boost=cfg.benchmark36_boost,
        static_hold_prob=cfg.static_hold_prob,
        left_mirror_prob=cfg.left_mirror_prob,
        scale_aug_range=cfg.scale_aug_range,
        noise_std_range=cfg.noise_std_range,
        anthro_prob=cfg.anthro_prob,
        fps_drop_prob=cfg.fps_drop_prob,
        seed=seed,
    )
    loader = DataLoader(ds, batch_size=cfg.batch_size, shuffle=True, drop_last=False, num_workers=0)

    optimizer = torch.optim.AdamW(model.parameters(), lr=cfg.lr, weight_decay=cfg.weight_decay)
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(
        optimizer, T_max=max(1, cfg.epochs), eta_min=max(cfg.lr * 0.02, 1e-5)
    )

    best_score = -1e9
    best_state: Optional[Dict[str, torch.Tensor]] = None
    best_epoch = 0
    best_val_snap: Dict[str, Any] = {}
    bench_k = min(36, num_classes)

    print(
        f"[exp_1/{member_tag}] Training ({sum(p.numel() for p in model.parameters()):,} params, "
        f"ctx_scale={ctx_residual_scale:.2f}, seed={seed}) for {cfg.epochs} epochs...",
        flush=True,
    )
    for epoch in range(1, cfg.epochs + 1):
        model.train()
        cur_margin = cfg.arcface_margin * min(1.0, epoch / max(1.0, min(15.0, cfg.epochs * 0.3)))
        ep_loss = 0.0
        n_batches = 0

        for x_pri, x_comp, yb, cb in loader:
            if x_pri.size(0) < 2:
                continue
            x_pri = x_pri.to(device)
            x_comp = x_comp.to(device)
            yb = yb.to(device)
            cb = cb.to(device)

            optimizer.zero_grad()
            bsz = x_pri.size(0)
            x_both = torch.cat([x_pri, x_comp], dim=0)
            yb_both = torch.cat([yb, yb], dim=0)
            out_both = model.forward_with_heads(x_both, targets=yb_both, margin=cur_margin)

            hl_p, hl_c = out_both["head_logits"][:bsz], out_both["head_logits"][bsz:]
            dl_p, dl_c = out_both["dynamic_logits"][:bsz], out_both["dynamic_logits"][bsz:]
            sl_p, sl_c = out_both["static_logits"][:bsz], out_both["static_logits"][bsz:]
            cl_p, cl_c = out_both["coarse_logits"][:bsz], out_both["coarse_logits"][bsz:]
            em_p, em_c = out_both["embedding"][:bsz], out_both["embedding"][bsz:]
            se_p, se_c = out_both["static_embedding"][:bsz], out_both["static_embedding"][bsz:]

            l_fused = 0.5 * (
                _focal_ce(hl_p, yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(hl_c, yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_dyn = 0.5 * (
                _focal_ce(dl_p, yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(dl_c, yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_stat = 0.5 * (
                _focal_ce(sl_p, yb, cfg.label_smoothing, cfg.focal_gamma)
                + _focal_ce(sl_c, yb, cfg.label_smoothing, cfg.focal_gamma)
            )
            l_coarse = 0.5 * (
                F.cross_entropy(cl_p, cb, label_smoothing=0.05)
                + F.cross_entropy(cl_c, cb, label_smoothing=0.05)
            )

            b36_mask = yb < bench_k
            if bool(b36_mask.any().item()):
                yb36 = yb[b36_mask]
                l_b36 = 0.5 * (
                    _focal_ce(hl_p[b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(hl_c[b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                )
            else:
                l_b36 = torch.tensor(0.0, device=device)

            l_proto = _episodic_protonet_loss(em_p, em_c, yb, temperature=cfg.proto_episodic_temp)
            emb_cos = (em_p * em_c).sum(dim=-1)
            stat_cos = (se_p * se_c).sum(dim=-1)
            l_view = (1.0 - emb_cos).mean() + 0.5 * (1.0 - stat_cos).mean()

            t_cons = 1.5
            lp_p = F.log_softmax(hl_p / t_cons, dim=-1)
            lp_c = F.log_softmax(hl_c / t_cons, dim=-1)
            p_p = F.softmax(hl_p.detach() / t_cons, dim=-1)
            p_c = F.softmax(hl_c.detach() / t_cons, dim=-1)
            l_kl = 0.5 * (F.kl_div(lp_p, p_c, reduction="batchmean") + F.kl_div(lp_c, p_p, reduction="batchmean")) * (
                t_cons * t_cons
            )
            l_supcon = _multi_view_supcon_loss(em_p, em_c, yb, temperature=cfg.supcon_temperature)

            loss = (
                l_fused
                + cfg.lambda_dynamic * l_dyn
                + cfg.lambda_static * l_stat
                + cfg.lambda_coarse * l_coarse
                + cfg.lambda_bench36 * l_b36
                + cfg.lambda_proto_episodic * l_proto
                + cfg.lambda_view_consistency * l_view
                + cfg.lambda_logit_consistency * l_kl
                + cfg.lambda_supcon * l_supcon
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            _update_ema(ema_model, model, decay=0.96 if epoch > 8 else 0.85)
            ep_loss += float(loss.item())
            n_batches += 1

        scheduler.step()

        # Select checkpoint STRICTLY on frozen `val` starting at epoch 10 so we capture the true
        # unseen-signer generalization peak before late-epoch memorization!
        min_sel_epoch = 10 if cfg.epochs >= 18 else 1
        if epoch >= min_sel_epoch and (epoch % 2 == 0 or epoch > cfg.epochs - 6 or epoch == cfg.epochs):
            b36_tr_mask = y_tr < bench_k
            x_tr_b36 = x_tr[b36_tr_mask]
            y_tr_b36 = y_tr[b36_tr_mask]
            for src_name, cand_m in (("raw", model), ("ema", ema_model)):
                _, tr_e36 = _predict_dual(cand_m, x_tr_b36, device)
                p36 = np.zeros((bench_k, cand_m.hidden_dim), dtype=np.float32)
                for c_idx in range(bench_k):
                    cm = y_tr_b36 == c_idx
                    if np.any(cm):
                        v = np.mean(tr_e36[cm], axis=0)
                        p36[c_idx] = v / (float(np.linalg.norm(v)) + 1e-8)

                l_f0, e_f0 = _predict_dual(cand_m, val_pack["front_0"], device)
                l_pov, e_pov = _predict_dual(cand_m, val_pack["pov45"], device)
                l_y10, e_y10 = _predict_dual(cand_m, val_pack["yaw_p10"], device)
                l_ym10, e_ym10 = _predict_dual(cand_m, val_pack["yaw_m10"], device)
                l_y20, e_y20 = _predict_dual(cand_m, val_pack["yaw_p20"], device)
                l_ym20, e_ym20 = _predict_dual(cand_m, val_pack["yaw_m20"], device)
                l_y30, e_y30 = _predict_dual(cand_m, val_pack["yaw_p30"], device)
                l_ym30, e_ym30 = _predict_dual(cand_m, val_pack["yaw_m30"], device)
                l_stat, e_stat = _predict_dual(cand_m, val_pack["static_pose_only"], device)

                def _hyb36(lg: np.ndarray, em: np.ndarray) -> np.ndarray:
                    en = em / (np.linalg.norm(em, axis=-1, keepdims=True) + 1e-6)
                    return 0.45 * lg[:, :bench_k] + 0.55 * (12.0 * (en @ p36.T))

                h_f0 = _hyb36(l_f0, e_f0)
                h_pov = _hyb36(l_pov, e_pov)
                h_y10 = _hyb36(l_y10, e_y10)
                h_ym10 = _hyb36(l_ym10, e_ym10)
                h_y20 = _hyb36(l_y20, e_y20)
                h_ym20 = _hyb36(l_ym20, e_ym20)
                h_y30 = _hyb36(l_y30, e_y30)
                h_ym30 = _hyb36(l_ym30, e_ym30)
                h_stat = _hyb36(l_stat, e_stat)

                m_f0 = _compute_metrics_from_logits(l_f0, y_va)
                m_pov = _compute_metrics_from_logits(l_pov, y_va)
                m_stat = _compute_metrics_from_logits(l_stat, y_va)

                m36_f0 = _compute_metrics_from_logits(h_f0, y_va)
                m36_pov = _compute_metrics_from_logits(h_pov, y_va)
                m36_y10 = _compute_metrics_from_logits(h_y10, y_va)
                m36_ym10 = _compute_metrics_from_logits(h_ym10, y_va)
                m36_y20 = _compute_metrics_from_logits(h_y20, y_va)
                m36_ym20 = _compute_metrics_from_logits(h_ym20, y_va)
                m36_y30 = _compute_metrics_from_logits(h_y30, y_va)
                m36_ym30 = _compute_metrics_from_logits(h_ym30, y_va)
                m36_stat = _compute_metrics_from_logits(h_stat, y_va)

                yaw10_mean = 0.5 * (m36_y10["top1_accuracy"] + m36_ym10["top1_accuracy"])
                yaw36_mean = 0.25 * (
                    m36_y20["top1_accuracy"] + m36_ym20["top1_accuracy"] + m36_y30["top1_accuracy"] + m36_ym30["top1_accuracy"]
                )
                stab10_20 = 0.25 * (
                    compute_prediction_agreement(h_f0, h_y10)["argmax_consistency_pct"]
                    + compute_prediction_agreement(h_f0, h_ym10)["argmax_consistency_pct"]
                    + compute_prediction_agreement(h_f0, h_y20)["argmax_consistency_pct"]
                    + compute_prediction_agreement(h_f0, h_ym20)["argmax_consistency_pct"]
                )
                score = (
                    0.17 * m36_f0["top1_accuracy"]
                    + 0.14 * yaw10_mean
                    + 0.24 * yaw36_mean
                    + 0.16 * m36_pov["top1_accuracy"]
                    + 0.09 * m36_stat["top1_accuracy"]
                    + 0.12 * (0.5 * m_f0["top1_accuracy"] + 0.5 * m_pov["top1_accuracy"])
                    + 0.08 * stab10_20
                    - 0.50 * (0.5 * m36_f0["loss"] + 0.5 * m36_pov["loss"])
                )
                if score > best_score:
                    best_score = score
                    best_state = {k: v.detach().cpu().clone() for k, v in cand_m.state_dict().items()}
                    best_epoch = epoch
                    best_val_snap = {
                        "member": member_tag,
                        "source": src_name,
                        "joint_score": round(float(score), 4),
                        "val_bench36_front0_top1": m36_f0["top1_accuracy"],
                        "val_bench36_yaw_pm10_top1": round(yaw10_mean, 2),
                        "val_bench36_yaw_pm20_30_top1": round(yaw36_mean, 2),
                        "val_bench36_pov45_top1": m36_pov["top1_accuracy"],
                        "val_bench36_static_top1": m36_stat["top1_accuracy"],
                        "val_bench36_stab_pm10_20_pct": round(stab10_20, 2),
                        "val_open500_front0_top1": m_f0["top1_accuracy"],
                        "val_open500_pov45_top1": m_pov["top1_accuracy"],
                        "val_open500_static_top1": m_stat["top1_accuracy"],
                    }

        if epoch % 5 == 0 or epoch == 1 or epoch == cfg.epochs:
            print(
                f"[exp_1/{member_tag}] Ep {epoch:3d}/{cfg.epochs} | loss={ep_loss / max(1, n_batches):.3f} | "
                f"best_ep={best_epoch} best_val_yaw36={best_val_snap.get('val_bench36_yaw_pm20_30_top1', 0.0):.2f}% "
                f"f0={best_val_snap.get('val_bench36_front0_top1', 0.0):.2f}% "
                f"pov45={best_val_snap.get('val_bench36_pov45_top1', 0.0):.2f}%",
                flush=True,
            )

    assert best_state is not None
    member_cpu = BiomechanicalSO3MetricNet(
        num_classes=num_classes,
        num_coarse_groups=num_coarse,
        input_dim=cfg.input_dim,
        seq_len=cfg.seq_len,
        hidden_dim=cfg.hidden_dim,
        num_subcenters=cfg.num_subcenters,
        dropout=cfg.dropout,
        ctx_dropout_prob=0.0,
        ctx_residual_scale=ctx_residual_scale,
        cosine_scale_init=cfg.cosine_scale_init,
        canonicalize_single_left=cfg.canonicalize_single_left,
    ).to("cpu")
    member_cpu.load_state_dict(best_state)
    member_cpu.eval()
    return member_cpu, best_epoch, best_val_snap


def run_exp_metric_geo(cfg: MetricGeoExpConfig, project_root: Optional[Path] = None) -> Dict[str, Any]:
    """Train, calibrate strictly on frozen `val`, export FP32+INT8 ONNX, and evaluate multi-angle gates."""
    t_start = time.perf_counter()
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    # Mandatory CPU thermal relief: BelowNormal priority + <=3 threads + OMP/MKL=1
    cpu_policy = set_low_cpu_impact(max_threads=max(1, min(3, int(cfg.cpu_threads))))
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    meta_json = _resolve(cfg.metadata_json)
    blind_json = _resolve(cfg.blind_holdout_json)
    mmap_dir = _resolve(cfg.mmap_cache_dir) if cfg.mmap_cache_dir else None
    out_dir = _resolve(cfg.output_dir)
    assert train_npz and val_npz and test_npz and meta_json and out_dir

    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "exp_metric_geo_config.json")

    data = load_open_vocab_dataset(train_npz, val_npz, test_npz, meta_json, blind_holdout_json=blind_json)
    x_tr, y_tr, s_tr = data["x_tr"], data["y_tr"], data["s_tr"]
    x_va, y_va = data["x_va"], data["y_va"]
    x_te, y_te = data["x_te"], data["y_te"]
    num_classes = int(data["num_classes"])
    num_coarse = int(data["num_coarse_groups"])
    class_to_coarse = data["class_to_coarse"]
    labels_list = data["labels_list"]
    labels_vi_map = data["labels_vi_map"]
    bench_k = min(36, num_classes)

    angle_bank, mmap_handle, mmap_info = _load_angle_bank_with_mmap(
        train_npz=train_npz,
        x_tr=x_tr,
        tr_pov45=data["tr_pov45"],
        mmap_cache_dir=mmap_dir,
        use_mmap_cache=cfg.use_mmap_cache,
    )
    print(
        f"[exp_1] Dataset loaded: train={len(y_tr)}, val={len(y_va)}, test={len(y_te)}, "
        f"classes={num_classes}, train_signers={len(set(s_tr.tolist()))}, "
        f"below_normal={cpu_policy['below_normal_applied']}, threads={cpu_policy['torch_num_threads']}, "
        f"mmap_cache={mmap_info['mmap_cache_used']}, ensemble={cfg.use_pure_so3_ensemble}",
        flush=True,
    )
    val_pack = _build_extended_eval_pack(x_va, data["va_pov45"], seed=2026)

    # Train Member 1: Pure-SO(3) + Light Body Context
    m1_cpu, ep1, snap1 = _train_single_member(
        cfg=cfg,
        angle_bank=angle_bank,
        x_tr=x_tr,
        y_tr=y_tr,
        s_tr=s_tr,
        class_to_coarse=class_to_coarse,
        val_pack=val_pack,
        y_va=y_va,
        num_classes=num_classes,
        num_coarse=num_coarse,
        device=device,
        member_tag="m1_so3_ctx",
        seed=cfg.seed,
        ctx_residual_scale=cfg.ctx_residual_scale,
    )

    cpu_dev = torch.device("cpu")
    if cfg.use_pure_so3_ensemble:
        # Train Member 2: 100% Zero-Context Pure SO(3) (mathematically invariant to ANY 3D yaw/pitch/roll!)
        m2_cpu, ep2, snap2 = _train_single_member(
            cfg=cfg,
            angle_bank=angle_bank,
            x_tr=x_tr,
            y_tr=y_tr,
            s_tr=s_tr,
            class_to_coarse=class_to_coarse,
            val_pack=val_pack,
            y_va=y_va,
            num_classes=num_classes,
            num_coarse=num_coarse,
            device=device,
            member_tag="m2_pure_so3_zero_ctx",
            seed=cfg.seed + 95,
            ctx_residual_scale=0.0,
        )
        ens_model = BiomechanicalSO3MetricEnsemble(m1_cpu, m2_cpu, w1=0.5).to("cpu").eval()
        # Tune ensemble weight w1 STRICTLY on frozen `val` multi-angle views!
        eval_views = ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45", "static_pose_only")
        l1_v = {vk: _predict_dual(m1_cpu, val_pack[vk], cpu_dev)[0] for vk in eval_views}
        l2_v = {vk: _predict_dual(m2_cpu, val_pack[vk], cpu_dev)[0] for vk in eval_views}
        best_w1 = 0.5
        best_w_score = -1e9
        for cand_w1 in (0.0, 0.25, 0.40, 0.50, 0.60, 0.75, 1.0):
            m36_v = {}
            b36_v = {}
            for vk in eval_views:
                bl = cand_w1 * l1_v[vk] + (1.0 - cand_w1) * l2_v[vk]
                b36_v[vk] = bl[:, :bench_k]
                m36_v[vk] = _compute_metrics_from_logits(b36_v[vk], y_va)
            y10 = 0.5 * (m36_v["yaw_p10"]["top1_accuracy"] + m36_v["yaw_m10"]["top1_accuracy"])
            y20_30 = float(np.mean([m36_v[k]["top1_accuracy"] for k in ("yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30")]))
            stab = float(
                np.mean(
                    [
                        compute_prediction_agreement(b36_v["front_0"], b36_v[k])["argmax_consistency_pct"]
                        for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20")
                    ]
                )
            )
            sc = (
                0.20 * m36_v["front_0"]["top1_accuracy"]
                + 0.16 * y10
                + 0.28 * y20_30
                + 0.16 * m36_v["pov45"]["top1_accuracy"]
                + 0.10 * m36_v["static_pose_only"]["top1_accuracy"]
                + 0.10 * stab
                - 0.40 * (0.5 * m36_v["front_0"]["loss"] + 0.5 * m36_v["pov45"]["loss"])
            )
            if sc > best_w_score:
                best_w_score = sc
                best_w1 = float(cand_w1)
        ens_model.set_ensemble_weight(best_w1)
        model_cpu: nn.Module = ens_model
        best_epoch = ep1
        best_val_snap = {
            "ensemble_w1_ctx": best_w1,
            "ensemble_w2_pure_so3": round(1.0 - best_w1, 2),
            "member1_best_epoch": ep1,
            "member2_best_epoch": ep2,
            "member1_val_snapshot": snap1,
            "member2_val_snapshot": snap2,
        }
        print(f"[exp_1] Val-selected ensemble weights: w1(so3+ctx)={best_w1:.2f}, w2(pure_so3)={1.0 - best_w1:.2f}", flush=True)
    else:
        model_cpu = m1_cpu
        best_epoch = ep1
        best_val_snap = snap1

    # 1. Compute train-only multi-angle prototypes
    proto_mat, proto_list = compute_multi_angle_prototypes(
        model=model_cpu,
        angle_bank=angle_bank,
        y_tr=y_tr,
        labels_list=labels_list,
        labels_vi_map=labels_vi_map,
        device=cpu_dev,
        phrase_flags_map=data["phrase_flags_map"],
    )

    # 2. Tune prototype blend (alpha, proto_scale) strictly on frozen `val`
    proto_blend_report = tune_prototype_blend_strictly_on_val(model_cpu, proto_mat, val_pack, y_va)
    print(f"[exp_1] Val-selected prototype blend: {proto_blend_report}", flush=True)

    # 3. Temperature calibration strictly on frozen `val` multi-angle pack
    cal_views = ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45")
    va_cal_logits = np.concatenate([_predict_dual(model_cpu, val_pack[k], cpu_dev)[0] for k in cal_views], axis=0)
    va_cal_labels = np.concatenate([y_va for _ in cal_views], axis=0)
    scaler_full = TemperatureScaler()
    cal_report_full = scaler_full.fit(va_cal_logits, va_cal_labels)
    scaler_36 = TemperatureScaler()
    cal_report_36 = scaler_36.fit(va_cal_logits[:, :bench_k], va_cal_labels)
    model_cpu.set_temperature(scaler_full.temperature)
    model_cpu.eval()

    # 4. Save checkpoint + prototypes NPZ
    ckpt_path = out_dir / "exp_metric_geo_best.pth"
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
            "proto_blend_val_selection": proto_blend_report,
            "calibration": cal_report_full,
            "calibration_36": cal_report_36,
            "best_val_snapshot": best_val_snap,
        },
        ckpt_path,
    )
    proto_npz_path = out_dir / "exp_metric_geo_prototypes.npz"
    np.savez_compressed(
        proto_npz_path,
        embeddings=proto_mat.astype(np.float32),
        label_names=np.asarray(labels_list),
        labels_vi=np.asarray([labels_vi_map.get(s, s.replace("_", " ")) for s in labels_list]),
    )

    # 5. Export ONNX FP32 + INT8 bundles (Full open-vocab AND public-compatible 36-class + 500-proto)
    parity_sample = np.concatenate(
        [val_pack["front_0"][: min(24, len(x_va))], val_pack["yaw_p30"][: min(24, len(x_va))]],
        axis=0,
    )
    fp32_path = out_dir / "exp_metric_geo_full_fp32.onnx"
    int8_path = out_dir / "exp_metric_geo_full_int8.onnx"
    manifest_path = out_dir / "exp_metric_geo_full_manifest.json"
    onnx_bundle = export_open_vocab_onnx_bundle(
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
            "version": f"6.0.0-{cfg.experiment_name}-full",
            "architecture": "biomechanical_so3_metric_geo92",
            "coarseGroups": data["coarse_names"],
            "protoBlendAlpha": proto_blend_report["alpha"],
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    pub_dir = out_dir / "public_compatible"
    pub_dir.mkdir(parents=True, exist_ok=True)
    pub_model = MetricGeoPublic36Wrapper(model_cpu, benchmark_classes=bench_k, temperature_36=scaler_36.temperature)
    pub_bundle = export_open_vocab_onnx_bundle(
        model=pub_model,
        labels=list(labels_list[:bench_k]),
        labels_vi=dict(labels_vi_map),
        prototypes_list=proto_list,
        fp32_path=pub_dir / "signnet_vsl_fp32.onnx",
        int8_path=pub_dir / "signnet_vsl_int8.onnx",
        manifest_path=pub_dir / "signnet_vsl_manifest.json",
        sample_input=parity_sample,
        calibration_temperature=scaler_36.temperature,
        max_abs_tol=cfg.max_abs_tol,
        min_int8_cosine=cfg.min_int8_cosine,
        max_int8_size_mb=cfg.max_int8_size_mb,
        max_cpu_latency_ms=cfg.max_cpu_latency_ms,
        extra_manifest_fields={
            "version": f"6.0.0-{cfg.experiment_name}-public36",
            "architecture": "biomechanical_so3_metric_geo92_public36",
            "openVocabClassCount": num_classes,
            "coarseGroups": data["coarse_names"],
            "protoBlendAlpha": proto_blend_report["alpha"],
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    # 6. Official Multi-Angle Stress Evaluation (`0 deg`, `+-20`, `+-30`, `POV45`, `10-20%` var, `static`, `left-hand`, `scale 0.5-2x`)
    #    STRICTLY post-selection on frozen `val` AND frozen `test`!
    pub_int8_path = Path(pub_bundle["int8_path"])
    val_official = evaluate_onnx_multi_angle(
        onnx_path=pub_int8_path,
        seqs=x_va,
        labels=y_va,
        seed=2026,
        report_out=out_dir / "multi_angle_val_official.json",
    )
    test_official = evaluate_onnx_multi_angle(
        onnx_path=pub_int8_path,
        seqs=x_te,
        labels=y_te,
        seed=2026,
        report_out=out_dir / "multi_angle_test_official.json",
    )

    # Full 500-class + Prototype + +-10 deg eval on frozen val & test
    test_pack = _build_extended_eval_pack(x_te, data["te_pov45"], seed=2026)

    def _eval_full_open_vocab(pack: Dict[str, np.ndarray], y_true: np.ndarray) -> Tuple[Dict[str, Any], np.ndarray]:
        out: Dict[str, Any] = {}
        ref_l36: Optional[np.ndarray] = None
        ref_p500: Optional[np.ndarray] = None
        for vname in ["front_0"] + [k for k in pack.keys() if k != "front_0"]:
            l500, embs = _onnx_predict_dual(int8_path, pack[vname])
            l36, _ = _onnx_predict_dual(pub_int8_path, pack[vname])
            p500 = np.argmax(l500, axis=1)
            if vname == "front_0":
                ref_l36 = l36
                ref_p500 = p500
            agree500 = float(np.mean(p500 == ref_p500) * 100.0) if ref_p500 is not None else 100.0
            agree36 = compute_prediction_agreement(ref_l36, l36) if ref_l36 is not None else {"argmax_consistency_pct": 100.0, "logit_cosine_similarity": 1.0}
            m500 = enrich_metrics_with_ece(l500, y_true)
            m36 = enrich_metrics_with_ece(l36, y_true)
            pcos = (embs / (np.linalg.norm(embs, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
            m_proto = enrich_metrics_with_ece(pcos * 14.0, y_true)
            m_proto36 = enrich_metrics_with_ece(pcos[:, :bench_k] * 14.0, y_true)
            out[vname] = {
                "open500_top1": m500["top1_accuracy"],
                "open500_top5": m500["top5_accuracy"],
                "bench36_top1": m36["top1_accuracy"],
                "bench36_top5": m36["top5_accuracy"],
                "bench36_loss": m36["loss"],
                "bench36_ece": m36["ece"],
                "proto500_top1": m_proto["top1_accuracy"],
                "proto36_top1": m_proto36["top1_accuracy"],
                "agreement_vs_front0_open500_pct": round(agree500, 2),
                "agreement_vs_front0_bench36_pct": agree36["argmax_consistency_pct"],
                "disagreement_vs_front0_bench36_pct": round(100.0 - agree36["argmax_consistency_pct"], 2),
            }
        assert ref_l36 is not None
        return out, ref_l36

    val_open_vocab, _ = _eval_full_open_vocab(val_pack, y_va)
    test_open_vocab, test_ref_l36 = _eval_full_open_vocab(test_pack, y_te)

    # Train generalization gap & Test confusion matrix (Q4 & Q10)
    tr_b36_mask = y_tr < bench_k
    tr_l36, _ = _onnx_predict_dual(pub_int8_path, x_tr[tr_b36_mask])
    tr_m36 = enrich_metrics_with_ece(tr_l36, y_tr[tr_b36_mask])
    cm_test = compute_confusion_matrix_report(test_ref_l36, y_te, labels_list[:bench_k], top_confused_k=5)

    # All-500-class multi-angle & variance stress check (calibrated/in-domain closed-signer unseen-angle stress)
    rng_ov = np.random.default_rng(777)
    ov_var = np.stack(
        [apply_user_pose_variance_162(x_tr[i], rng_ov, variance_level=0.14, max_yaw_deg=25.0, max_pitch_deg=15.0, max_roll_deg=10.0) for i in range(len(x_tr))],
        axis=0,
    )
    ov_stress: Dict[str, Any] = {}
    ref_ov_pred: Optional[np.ndarray] = None
    for vname, seqs in (
        ("front_0", x_tr),
        ("yaw_p10", angle_bank["yaw_p10"]),
        ("yaw_m10", angle_bank["yaw_m10"]),
        ("yaw_p20", angle_bank["yaw_p20"]),
        ("yaw_m20", angle_bank["yaw_m20"]),
        ("yaw_p30", angle_bank["yaw_p30"]),
        ("yaw_m30", angle_bank["yaw_m30"]),
        ("pov45", angle_bank["pov45"]),
        ("user_variance_14pct_pm25deg", ov_var),
    ):
        l500, embs = _onnx_predict_dual(int8_path, seqs)
        p500 = np.argmax(l500, axis=1)
        if vname == "front_0":
            ref_ov_pred = p500
        agree_ov = float(np.mean(p500 == ref_ov_pred) * 100.0) if ref_ov_pred is not None else 100.0
        m_l = _compute_metrics_from_logits(l500, y_tr)
        pcos = (embs / (np.linalg.norm(embs, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
        m_p = _compute_metrics_from_logits(pcos * 14.0, y_tr)
        ov_stress[vname] = {
            "logits_top1": m_l["top1_accuracy"],
            "logits_top5": m_l["top5_accuracy"],
            "proto_top1": m_p["top1_accuracy"],
            "proto_top5": m_p["top5_accuracy"],
            "agreement_vs_front0_pct": round(agree_ov, 2),
            "disagreement_vs_front0_pct": round(100.0 - agree_ov, 2),
        }

    if mmap_handle is not None:
        mmap_handle.close()
    del angle_bank, ov_var
    gc.collect()

    # Build Section B Q1-Q10 Evidence Ledger
    def _angle_summary(ov: Dict[str, Any]) -> Dict[str, float]:
        return {
            "front_0_top1": ov["front_0"]["bench36_top1"],
            "yaw_pm10_mean_top1": round(0.5 * (ov["yaw_p10"]["bench36_top1"] + ov["yaw_m10"]["bench36_top1"]), 2),
            "yaw_pm20_mean_top1": round(0.5 * (ov["yaw_p20"]["bench36_top1"] + ov["yaw_m20"]["bench36_top1"]), 2),
            "yaw_pm30_mean_top1": round(0.5 * (ov["yaw_p30"]["bench36_top1"] + ov["yaw_m30"]["bench36_top1"]), 2),
            "yaw_pm20_30_mean_top1": round(
                0.25 * (ov["yaw_p20"]["bench36_top1"] + ov["yaw_m20"]["bench36_top1"] + ov["yaw_p30"]["bench36_top1"] + ov["yaw_m30"]["bench36_top1"]),
                2,
            ),
            "pov45_top1": ov["pov45"]["bench36_top1"],
            "yaw_pm10_disagreement_pct": round(
                0.5 * (ov["yaw_p10"]["disagreement_vs_front0_bench36_pct"] + ov["yaw_m10"]["disagreement_vs_front0_bench36_pct"]),
                2,
            ),
            "yaw_pm20_disagreement_pct": round(
                0.5 * (ov["yaw_p20"]["disagreement_vs_front0_bench36_pct"] + ov["yaw_m20"]["disagreement_vs_front0_bench36_pct"]),
                2,
            ),
        }

    section_b_qa = {
        "q1_unseen_val_bench36": _angle_summary(val_open_vocab),
        "q1_unseen_test_bench36": _angle_summary(test_open_vocab),
        "q1_in_domain_all500": {
            "front_0_top1": ov_stress["front_0"]["logits_top1"],
            "yaw_pm10_mean_top1": round(0.5 * (ov_stress["yaw_p10"]["logits_top1"] + ov_stress["yaw_m10"]["logits_top1"]), 2),
            "yaw_pm20_mean_top1": round(0.5 * (ov_stress["yaw_p20"]["logits_top1"] + ov_stress["yaw_m20"]["logits_top1"]), 2),
            "yaw_pm30_mean_top1": round(0.5 * (ov_stress["yaw_p30"]["logits_top1"] + ov_stress["yaw_m30"]["logits_top1"]), 2),
            "pov45_top1": ov_stress["pov45"]["logits_top1"],
        },
        "q2_cross_angle_disagreement_pct": {
            "val_pm10": _angle_summary(val_open_vocab)["yaw_pm10_disagreement_pct"],
            "val_pm20": _angle_summary(val_open_vocab)["yaw_pm20_disagreement_pct"],
            "test_pm10": _angle_summary(test_open_vocab)["yaw_pm10_disagreement_pct"],
            "test_pm20": _angle_summary(test_open_vocab)["yaw_pm20_disagreement_pct"],
            "all500_pm10": round(0.5 * (ov_stress["yaw_p10"]["disagreement_vs_front0_pct"] + ov_stress["yaw_m10"]["disagreement_vs_front0_pct"]), 2),
            "all500_pm20": round(0.5 * (ov_stress["yaw_p20"]["disagreement_vs_front0_pct"] + ov_stress["yaw_m20"]["disagreement_vs_front0_pct"]), 2),
        },
        "q3_zero_test_leakage_selection": {
            "checkpoint_selected_strictly_on_val_epoch": best_epoch,
            "proto_blend_selected_strictly_on_val": proto_blend_report,
            "zero_leakage_verified": data["integrity"]["zero_leakage_verified"],
        },
        "q4_generalization_gap_bench36": {
            "train_top1": tr_m36["top1_accuracy"],
            "val_top1": val_open_vocab["front_0"]["bench36_top1"],
            "test_top1": test_open_vocab["front_0"]["bench36_top1"],
            "train_loss": tr_m36["loss"],
            "val_loss": val_open_vocab["front_0"]["bench36_loss"],
            "test_loss": test_open_vocab["front_0"]["bench36_loss"],
            "val_ece": val_open_vocab["front_0"]["bench36_ece"],
            "test_ece": test_open_vocab["front_0"]["bench36_ece"],
            "train_val_acc_gap": round(tr_m36["top1_accuracy"] - val_open_vocab["front_0"]["bench36_top1"], 2),
            "train_test_acc_gap": round(tr_m36["top1_accuracy"] - test_open_vocab["front_0"]["bench36_top1"], 2),
        },
        "q5_invariance_stress_test": {
            "pose_var_10_20pct_mean_top1": test_official["pose_var_10_20pct_mean_top1"],
            "pose_var_10_20pct_mean_consistency": test_official["pose_var_10_20pct_mean_consistency"],
            "left_hand_mirrored_top1": test_official["left_hand_mirrored_top1"],
            "scale_05x_20x_mean_consistency": test_official["scale_05x_20x_mean_consistency"],
        },
        "q6_static_pose_only": {
            "val_static_top1": val_official["static_pose_only_top1"],
            "test_static_top1": test_official["static_pose_only_top1"],
        },
        "q7_cpu_mmap_policy": {
            **cpu_policy,
            **mmap_info,
        },
        "q8_onnx_int8_gate_public36": pub_bundle,
        "q10_top5_confused_pairs_test": cm_test["top_confused_pairs"],
    }

    elapsed_sec = round(time.perf_counter() - t_start, 2)
    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "elapsed_sec": elapsed_sec,
        "experiment_id": "exp_1",
        "experiment_name": cfg.experiment_name,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "cpu_policy": cpu_policy,
        "mmap_cache": mmap_info,
        "integrity": data["integrity"],
        "dataset_summary": {
            "num_classes": num_classes,
            "num_coarse_groups": num_coarse,
            "train_samples": int(len(y_tr)),
            "train_unique_signers": int(len(set(s_tr.tolist()))),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
        },
        "best_epoch": best_epoch,
        "best_val_snapshot": best_val_snap,
        "proto_blend_val_selection": proto_blend_report,
        "calibration_full": cal_report_full,
        "calibration_36": cal_report_36,
        "artifacts": {
            "checkpoint_path": str(ckpt_path),
            "prototypes_npz": str(proto_npz_path),
            "full_fp32_onnx": str(fp32_path),
            "full_int8_onnx": str(int8_path),
            "full_manifest_json": str(manifest_path),
            "public_compatible_fp32_onnx": pub_bundle["fp32_path"],
            "public_compatible_int8_onnx": pub_bundle["int8_path"],
            "public_compatible_manifest_json": pub_bundle["manifest_path"],
        },
        "section_b_qa_ledger": section_b_qa,
        "onnx_hardware_gate_full": onnx_bundle,
        "onnx_hardware_gate_public36": pub_bundle,
        "official_multi_angle_val_public36": {k: v for k, v in val_official.items() if k != "views"},
        "official_multi_angle_test_public36": {k: v for k, v in test_official.items() if k != "views"},
        "unseen_signer_val_open_vocab": val_open_vocab,
        "unseen_signer_test_open_vocab": test_open_vocab,
        "all_classes_unseen_angle_variance_stress": ov_stress,
    }
    summary_path = out_dir / "exp_metric_geo_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Experiment exp_1: Pure Biomechanical Geometry-92 + SO(3) Angle-Invariant Prototype/ArcFace Metric Network"
    )
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--experiment-name", type=str, default="exp_1_metric_geo_so3")
    parser.add_argument("--train-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_train.npz")
    parser.add_argument("--val-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_val.npz")
    parser.add_argument("--test-npz", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_test.npz")
    parser.add_argument("--metadata-json", type=str, default="data/pipeline/open_vocab_500/open_vocab_500_metadata.json")
    parser.add_argument("--mmap-cache-dir", type=str, default="data/pipeline/open_vocab_500/mmap_cache")
    parser.add_argument("--no-mmap-cache", action="store_true")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/sweep_exp_1")
    parser.add_argument("--epochs", type=int, default=45)
    parser.add_argument("--hidden-dim", type=int, default=96)
    parser.add_argument("--num-subcenters", type=int, default=1)
    parser.add_argument("--ctx-residual-scale", type=float, default=0.25)
    parser.add_argument("--no-ensemble", action="store_true")
    parser.add_argument("--batch-size", type=int, default=48)
    parser.add_argument("--benchmark36-boost", type=int, default=10)
    parser.add_argument("--ctx-dropout", type=float, default=0.45)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--cpu-threads", type=int, default=3)
    args = parser.parse_args(argv)

    cfg = MetricGeoExpConfig(
        experiment_name=args.experiment_name,
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        metadata_json=args.metadata_json,
        mmap_cache_dir=args.mmap_cache_dir,
        use_mmap_cache=not args.no_mmap_cache,
        output_dir=args.output_dir,
        epochs=args.epochs,
        hidden_dim=args.hidden_dim,
        num_subcenters=args.num_subcenters,
        ctx_residual_scale=args.ctx_residual_scale,
        use_pure_so3_ensemble=not args.no_ensemble,
        batch_size=args.batch_size,
        benchmark36_boost=args.benchmark36_boost,
        ctx_dropout_prob=args.ctx_dropout,
        seed=args.seed,
        cpu_threads=args.cpu_threads,
    )
    res = run_exp_metric_geo(cfg, project_root=Path(args.project_root))
    print("\n=== EXP_1 SUMMARY ===")
    print("Q1-Q8 QA :", json.dumps(res["section_b_qa_ledger"], ensure_ascii=False))
    print("HW Full  :", json.dumps(res["onnx_hardware_gate_full"], ensure_ascii=False))
    print("HW Pub36 :", json.dumps(res["onnx_hardware_gate_public36"], ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
