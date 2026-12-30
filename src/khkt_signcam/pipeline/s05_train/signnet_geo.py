"""
SignNetGeo: Geometry/Angle-Aware Dual-Branch Sign Language Classifier with Static Pose-Only Head.

Key design choices for few-shot signer-independent generalization & edge deployment:
1. Built-in `DifferentiableGeometryExtractor` -> ONNX input stays strictly `(B, 35, 162)` (`landmarks`)
   and output stays `(B, num_classes)` (`logits`), 100% compatible with JS `SignNetInference`.
2. Dual-branch architecture:
   - `StaticPoseHead`: operates strictly on per-frame invariant handshape/angle/arm geometry (no velocity),
     pooled via active-hand attention -> recognizes static hold poses & single-frame gestures.
   - `DynamicTemporalBranch`: multi-scale Depthwise-Separable Residual TCN (or BiGRU) + temporal attention
     pooling over geometry + 1st-order velocities -> captures Preparation -> Nucleus -> Hold trajectories.
3. L2-normalized Cosine Classifier Heads with learnable temperature -> reduces weight-norm overfitting
   on few-shot signer-independent classes while keeping INT8 size < 0.8 MB & CPU latency < 3 ms.
4. Motion-gated logit fusion: automatically shifts weight toward `StaticPoseHead` when motion energy is near zero.
"""

from __future__ import annotations

import math
from typing import Dict

import torch
import torch.nn as nn
import torch.nn.functional as F

from .geometry_features import (
    DYNAMIC_GEO_DIM,
    STATIC_GEO_DIM,
    DifferentiableGeometryExtractor,
)


class CosineClassifierHead(nn.Module):
    """L2-normalized cosine similarity classifier with learnable temperature scale."""

    def __init__(self, in_dim: int, num_classes: int, init_scale: float = 12.0) -> None:
        super().__init__()
        self.weight = nn.Parameter(torch.empty(num_classes, in_dim))
        nn.init.kaiming_uniform_(self.weight, a=math.sqrt(5))
        self.scale = nn.Parameter(torch.tensor(float(init_scale), dtype=torch.float32))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = F.normalize(x, p=2.0, dim=-1, eps=1e-6)
        w_norm = F.normalize(self.weight, p=2.0, dim=-1, eps=1e-6)
        scale = torch.clamp(self.scale, 1.0, 32.0)
        return scale * torch.matmul(x_norm, w_norm.t())


class StaticPoseClassifierHead(nn.Module):
    """
    Pose-only classifier head operating strictly on static per-frame invariant geometry
    (15 finger flexions, 4 spreads, palm normal/up, tip/pinch dists, arm angles, inter-hand).
    Completely independent of temporal velocity -> excels at static pose-only signs & hold frames.
    """

    def __init__(
        self,
        static_dim: int = STATIC_GEO_DIM,
        hidden_dim: int = 96,
        num_classes: int = 36,
        dropout: float = 0.25,
        cosine_scale_init: float = 12.0,
    ) -> None:
        super().__init__()
        self.frame_encoder = nn.Sequential(
            nn.LayerNorm(static_dim),
            nn.Linear(static_dim, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.frame_attn = nn.Linear(hidden_dim, 1)
        self.head = CosineClassifierHead(hidden_dim, num_classes, init_scale=cosine_scale_init)

    def forward(self, static_feats: torch.Tensor, active_mask: torch.Tensor) -> Tuple_Tensor:
        h = self.frame_encoder(static_feats)  # (B, T, H)
        attn_logits = self.frame_attn(h)      # (B, T, 1)
        # Mask inactive frames with large negative bias (ONNX safe)
        masked_logits = attn_logits + (active_mask - 1.0) * 1e4
        weights = torch.softmax(masked_logits, dim=1)
        emb = torch.sum(h * weights, dim=1)   # (B, H)
        logits = self.head(emb)
        return logits, emb


Tuple_Tensor = tuple[torch.Tensor, torch.Tensor]


class ResidualTCNBlock(nn.Module):
    """Multi-scale residual depthwise-separable temporal Conv1D block."""

    def __init__(self, channels: int, kernel_size: int = 3, dilation: int = 1, dropout: float = 0.25) -> None:
        super().__init__()
        padding = ((kernel_size - 1) * dilation) // 2
        self.dw = nn.Conv1d(
            channels,
            channels,
            kernel_size=kernel_size,
            padding=padding,
            dilation=dilation,
            groups=channels,
        )
        self.pw = nn.Conv1d(channels, channels, kernel_size=1)
        self.norm = nn.GroupNorm(num_groups=8, num_channels=channels)
        self.act = nn.GELU()
        self.drop = nn.Dropout(dropout)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        residual = x
        out = self.dw(x)
        out = self.pw(out)
        out = self.norm(out)
        out = self.act(out)
        out = self.drop(out)
        return residual + out


class SignNetGeo(nn.Module):
    """
    Geometry/Angle-Aware SignNet with dual Dynamic + Static Pose-Only heads and motion-gated fusion.

    ONNX signature:
      Input:  landmarks (B, 35, 162) float32
      Output: logits    (B, num_classes) float32
    """

    def __init__(
        self,
        num_classes: int = 36,
        input_dim: int = 162,
        seq_len: int = 35,
        hidden_dim: int = 96,
        dropout: float = 0.25,
        cosine_scale_init: float = 12.0,
        architecture: str = "signnet_geo_tcn",
        canonicalize_single_left: bool = True,
    ) -> None:
        super().__init__()
        if input_dim != 162:
            raise ValueError(f"SignNetGeo expects input_dim=162, got {input_dim}")
        self.num_classes = int(num_classes)
        self.input_dim = int(input_dim)
        self.seq_len = int(seq_len)
        self.hidden_dim = int(hidden_dim)
        self.architecture = str(architecture)

        self.geo = DifferentiableGeometryExtractor(canonicalize_single_left=canonicalize_single_left)

        # Static Pose-Only Head
        self.static_branch = StaticPoseClassifierHead(
            static_dim=STATIC_GEO_DIM,
            hidden_dim=hidden_dim,
            num_classes=num_classes,
            dropout=dropout,
            cosine_scale_init=cosine_scale_init,
        )

        # Dynamic Temporal Branch
        self.dyn_in_norm = nn.LayerNorm(DYNAMIC_GEO_DIM)
        self.dyn_proj = nn.Sequential(
            nn.Linear(DYNAMIC_GEO_DIM, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
        )
        if self.architecture == "signnet_geo_bigru":
            self.temporal_net = nn.GRU(
                input_size=hidden_dim,
                hidden_size=hidden_dim // 2,
                num_layers=2,
                batch_first=True,
                bidirectional=True,
                dropout=dropout,
            )
            self.tcn_blocks = nn.ModuleList()
        else:
            self.temporal_net = None
            self.tcn_blocks = nn.ModuleList(
                [
                    ResidualTCNBlock(hidden_dim, kernel_size=3, dilation=1, dropout=dropout),
                    ResidualTCNBlock(hidden_dim, kernel_size=3, dilation=2, dropout=dropout),
                    ResidualTCNBlock(hidden_dim, kernel_size=5, dilation=1, dropout=dropout),
                ]
            )

        self.dyn_attn = nn.Linear(hidden_dim, 1)
        self.dyn_out_norm = nn.LayerNorm(hidden_dim * 2)
        self.dyn_embed = nn.Sequential(
            nn.Linear(hidden_dim * 2, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.dyn_head = CosineClassifierHead(hidden_dim, num_classes, init_scale=cosine_scale_init)

        # Motion-aware fusion gate: maps scalar motion_energy -> dynamic weight in [0.15, 0.85]
        self.gate_mlp = nn.Sequential(
            nn.Linear(1, 16),
            nn.GELU(),
            nn.Linear(16, 1),
        )
        # Learnable calibration temperature applied during inference (initialized to 1.0)
        self.register_buffer("logit_temperature", torch.tensor(1.0, dtype=torch.float32))

    def set_temperature(self, temperature: float) -> None:
        t_val = max(0.05, float(temperature))
        self.logit_temperature.fill_(t_val)

    def forward_with_heads(self, x: torch.Tensor) -> Dict[str, torch.Tensor]:
        g = self.geo(x)
        static_feats = g["static_feats"]
        dynamic_feats = g["dynamic_feats"]
        active_mask = g["active_mask"]
        motion_energy = g["motion_energy"]

        # 1. Static pose-only prediction
        static_logits, static_emb = self.static_branch(static_feats, active_mask)

        # 2. Dynamic temporal prediction
        h = self.dyn_proj(self.dyn_in_norm(dynamic_feats))  # (B, T, H)
        if self.temporal_net is not None:
            h, _ = self.temporal_net(h)
        else:
            h_t = h.transpose(1, 2)  # (B, H, T)
            for block in self.tcn_blocks:
                h_t = block(h_t)
            h = h_t.transpose(1, 2)  # (B, T, H)

        # Dual pooling: attention pool + active-frame mean pool
        attn_logits = self.dyn_attn(h) + (active_mask - 1.0) * 1e4
        attn_w = torch.softmax(attn_logits, dim=1)
        pooled_attn = torch.sum(h * attn_w, dim=1)
        denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        pooled_mean = torch.sum(h * active_mask, dim=1) / denom

        dyn_emb = self.dyn_embed(self.dyn_out_norm(torch.cat([pooled_attn, pooled_mean], dim=-1)))
        dyn_logits = self.dyn_head(dyn_emb)

        # 3. Motion-gated fusion (when motion_energy ~ 0, smoothly favors static head)
        raw_gate = torch.sigmoid(self.gate_mlp(motion_energy))  # (B, 1)
        # Scale dynamic weight smoothly by motion presence factor in [0, 1]
        motion_factor = torch.clamp(motion_energy / (motion_energy + 0.015), 0.0, 1.0)
        dyn_weight = 0.15 + 0.70 * raw_gate * motion_factor
        fused_logits = (dyn_weight * dyn_logits + (1.0 - dyn_weight) * static_logits) / self.logit_temperature

        return {
            "logits": fused_logits,
            "dynamic_logits": dyn_logits,
            "static_logits": static_logits,
            "embedding": F.normalize(dyn_emb, p=2.0, dim=-1, eps=1e-6),
            "static_embedding": F.normalize(static_emb, p=2.0, dim=-1, eps=1e-6),
            "motion_gate": dyn_weight,
            "motion_energy": motion_energy,
        }

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.forward_with_heads(x)["logits"]


class SignNetGeoEnsemble(nn.Module):
    """
    Single-ONNX-exportable ensemble of diverse SignNetGeo models (e.g., TCN + BiGRU + multi-seed).
    Computes shared DifferentiableGeometryExtractor ONCE or averages calibrated member logits
    while preserving exact ONNX signature: landmarks (B, 35, 162) -> logits (B, num_classes).
    """

    def __init__(self, models: list[SignNetGeo], weights: list[float] | None = None) -> None:
        super().__init__()
        if not models:
            raise ValueError("SignNetGeoEnsemble requires at least one model")
        self.models = nn.ModuleList(models)
        if weights is None:
            w = [1.0 / len(models)] * len(models)
        else:
            s = sum(float(v) for v in weights)
            w = [float(v) / max(s, 1e-8) for v in weights]
        self.register_buffer("weights", torch.tensor(w, dtype=torch.float32))
        self.register_buffer("logit_temperature", torch.tensor(1.0, dtype=torch.float32))

    def set_temperature(self, temperature: float) -> None:
        self.logit_temperature.fill_(max(0.05, float(temperature)))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        logits_sum = self.models[0](x) * self.weights[0]
        for idx in range(1, len(self.models)):
            logits_sum = logits_sum + self.models[idx](x) * self.weights[idx]
        return logits_sum / self.logit_temperature

