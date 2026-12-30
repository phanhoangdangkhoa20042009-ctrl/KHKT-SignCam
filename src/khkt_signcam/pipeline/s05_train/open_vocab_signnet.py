"""
Open-Vocab Hierarchical Multi-Angle SignNetGeo (350+ Classes) — Stage s05_train.

Unlocks the 36-class cap to train on the full 350-class everyday VSL dataset
(`data/pipeline/open_vocab/`) with:
1. Built-in `DifferentiableGeometryExtractor` + `SO3RotationInvariantHandBlock`
   (pure 3D pairwise hand distances mathematically invariant to ANY 3D yaw/pitch/roll rotation).
2. Dual-branch architecture:
   - `StaticPoseHead`: pure per-frame static handshape/SO(3)/arm geometry -> 112-dim static embedding + 350 logits.
   - `DynamicTemporalBranch`: multi-scale Depthwise-Separable Residual TCN + attention + mean pooling ->
     112-dim L2-normalized embedding + 9-group Coarse Semantic Head + 350-class ArcFace/Cosine-Margin Head.
   - Motion-gated fusion of dynamic + static branches.
3. True 3D Multi-Angle (`yaw ±20°/±30°`, `pitch ±15°`, `roll ±10°`, `OV5647 POV35-55`) + 5–20% User Pose
   Variance + Left-Hand Mirror + Scale 0.5x–2.0x + Static Hold augmentation strictly on `train`.
4. Dual-output ONNX FP32 + INT8 export:
   - Input:  `landmarks` `(B, 35, 162)` float32
   - Outputs: `logits` `(B, 350)` float32, `embedding` `(B, 112)` float32
   - Paired manifest with 350 L2-normalized train-only neural prototypes (`manifest.prototypes`),
     100% compatible with JS `SignNetInference` and Python `s08_blind_backtest`.
5. Strict zero-leakage wall (0 overlap with frozen `val`/`test` AND `blind_holdout_ids.json`);
   checkpoint selection & temperature calibration strictly on frozen `val`.

NEVER overwrites `public/models/` or `models/model_registry.json` directly — hands off to `@trainer`.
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
import onnx
import onnxruntime as ort
import torch
import torch.nn as nn
import torch.nn.functional as F
from onnxruntime.quantization import QuantType, quantize_dynamic
from torch.utils.data import DataLoader, Dataset

from src.khkt_signcam.data.pov_projection import (
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    simulate_fps_drop_and_repeat,
)
from src.khkt_signcam.ml.finetune_online_vsl import _assert_zero_leakage, _compute_metrics_from_logits
from src.khkt_signcam.ml.train_signnet_v4 import build_pov_eval_array
from src.khkt_signcam.pipeline.s02_geometry.mmap_feature_cache import (
    DEFAULT_MULTIVIEW_NAMES,
    load_multiview_mmap_cache,
    set_low_cpu_impact,
)
from src.khkt_signcam.pipeline.s02_geometry.multi_angle_augment import (
    apply_user_pose_variance_162,
    generate_multi_angle_views_162,
    rotate_observer_162_camera_3d,
)
from src.khkt_signcam.pipeline.s05_train.dataset import (
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import TemperatureScaler, compute_ece
from src.khkt_signcam.pipeline.s05_train.geometry_features import (
    DYNAMIC_GEO_DIM,
    STATIC_GEO_DIM,
    DifferentiableGeometryExtractor,
    _temporal_smooth3,
)
from src.khkt_signcam.pipeline.s05_train.signnet_geo import CosineClassifierHead, ResidualTCNBlock
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_confusion_matrix_report,
    enrich_metrics_with_ece,
    identify_blocked_by_data_classes,
)


# 8 salient keypoints per hand -> 28 unique pairwise 3D Euclidean distances (100% SO(3) rotation invariant!)
SO3_KEYPOINTS: Tuple[int, ...] = (0, 4, 8, 12, 16, 20, 5, 17)
SO3_PAIRS: Tuple[Tuple[int, int], ...] = tuple(
    (SO3_KEYPOINTS[i], SO3_KEYPOINTS[j])
    for i in range(len(SO3_KEYPOINTS))
    for j in range(i + 1, len(SO3_KEYPOINTS))
)
SO3_PER_HAND_DIM = len(SO3_PAIRS)  # 28
SO3_TOTAL_DIM = SO3_PER_HAND_DIM * 2  # 56


@dataclass(frozen=True)
class OpenVocabTrainConfig:
    """Immutable JSON-serializable configuration for 350-class Open-Vocab SignNetGeo training."""

    experiment_name: str = "open_vocab_350_v1"
    train_npz: str = "data/pipeline/open_vocab/open_vocab_train.npz"
    val_npz: str = "data/pipeline/open_vocab/open_vocab_val.npz"
    test_npz: str = "data/pipeline/open_vocab/open_vocab_test.npz"
    metadata_json: str = "data/pipeline/open_vocab/open_vocab_metadata.json"
    blind_holdout_json: str = "data/pipeline/backtest_blind/blind_holdout_ids.json"
    output_dir: str = "data/pipeline/experiments/open_vocab_350"

    # Model architecture
    input_dim: int = 162
    seq_len: int = 35
    hidden_dim: int = 96
    dropout: float = 0.25
    cosine_scale_init: float = 14.0
    arcface_margin: float = 0.16
    canonicalize_single_left: bool = True

    # Training schedule
    epochs: int = 80
    batch_size: int = 48
    samples_per_class_per_epoch: int = 2
    benchmark36_boost: int = 8
    lr: float = 1.6e-3
    weight_decay: float = 2.0e-2
    label_smoothing: float = 0.08
    focal_gamma: float = 1.25
    seed: int = 42

    # Multi-task loss weights
    lambda_dynamic: float = 0.35
    lambda_static: float = 0.50
    lambda_coarse: float = 0.25
    lambda_bench36: float = 0.85
    lambda_view_consistency: float = 0.65
    lambda_logit_consistency: float = 0.50
    lambda_supcon: float = 0.20
    supcon_temperature: float = 0.14

    # Multi-angle & 5-20% user pose variance + up to 16% noise augmentation
    multi_angle_prob: float = 0.70
    pov_prob: float = 0.40
    static_hold_prob: float = 0.28
    left_mirror_prob: float = 0.38
    scale_aug_range: Tuple[float, float] = (0.55, 1.85)
    noise_std_range: Tuple[float, float] = (0.015, 0.16)
    fps_drop_prob: float = 0.40

    # Hardware & ONNX gates (thermal-safe BelowNormal + mmap_cache offload by default)
    mmap_cache_dir: Optional[str] = None
    cpu_threads: int = 3
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    tags: Tuple[str, ...] = field(default_factory=lambda: ("open_vocab", "multi_angle", "mmap_low_cpu"))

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

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "OpenVocabTrainConfig":
        cleaned = dict(raw)
        cleaned.pop("config_hash", None)
        for pk in ("scale_aug_range", "noise_std_range"):
            if pk in cleaned and isinstance(cleaned[pk], list):
                cleaned[pk] = (float(cleaned[pk][0]), float(cleaned[pk][1]))
        if "tags" in cleaned and isinstance(cleaned["tags"], list):
            cleaned["tags"] = tuple(str(x) for x in cleaned["tags"])
        valid = {f.name for f in cls.__dataclass_fields__.values()}
        return cls(**{k: v for k, v in cleaned.items() if k in valid})

    @classmethod
    def load_json(cls, path: Path) -> "OpenVocabTrainConfig":
        return cls.from_dict(json.loads(Path(path).read_text(encoding="utf-8")))


class SO3RotationInvariantHandBlock(nn.Module):
    """
    ONNX opset-14 safe SO(3) rotation- & scale-invariant 3D pairwise hand distance block.
    Computes 28 pairwise 3D distances per hand on palm-normalized landmarks (56 dims total),
    which are mathematically invariant to ANY 3D yaw/pitch/roll camera rotation (±20°/±30°/POV45).
    """

    def __init__(self, canonicalize_single_left: bool = True, eps: float = 1e-5) -> None:
        super().__init__()
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self.eps = float(eps)
        self.register_buffer("pair_i", torch.tensor([p[0] for p in SO3_PAIRS], dtype=torch.long))
        self.register_buffer("pair_j", torch.tensor([p[1] for p in SO3_PAIRS], dtype=torch.long))

    def _hand_pairwise(self, pts: torch.Tensor, pres: torch.Tensor) -> torch.Tensor:
        wrist = pts[:, :, 0:1, :]
        rel = pts - wrist
        mcp_mid = rel[:, :, 9:10, :]
        palm = torch.clamp(torch.sqrt(torch.sum(mcp_mid * mcp_mid, dim=-1, keepdim=True) + self.eps * self.eps), min=1e-4)
        norm_pts = rel / palm
        pi = torch.index_select(norm_pts, 2, self.pair_i)
        pj = torch.index_select(norm_pts, 2, self.pair_j)
        diff = pi - pj
        dists = torch.sqrt(torch.sum(diff * diff, dim=-1) + self.eps * self.eps)  # (B, T, 28)
        return torch.clamp(dists, 0.0, 4.0) * pres

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        b_sz, t_len, _ = x.shape
        l_pts = x[:, :, 20:83].reshape(b_sz, t_len, 21, 3)
        l_pres = (x[:, :, 88:89] > 0.5).to(x.dtype)
        r_pts = x[:, :, 89:152].reshape(b_sz, t_len, 21, 3)
        r_pres = (x[:, :, 157:158] > 0.5).to(x.dtype)

        if self.canonicalize_single_left:
            single_left = l_pres * (1.0 - r_pres)
            single_left_pts = single_left.unsqueeze(-1)
            l_mir = torch.stack([-l_pts[..., 0], l_pts[..., 1], l_pts[..., 2]], dim=-1)
            r_pts = r_pts * (1.0 - single_left_pts) + l_mir * single_left_pts
            r_pres = r_pres * (1.0 - single_left) + l_pres * single_left
            l_pts = l_pts * (1.0 - single_left_pts)
            l_pres = l_pres * (1.0 - single_left)

        l_d = self._hand_pairwise(l_pts, l_pres)
        r_d = self._hand_pairwise(r_pts, r_pres)
        # Double 3-tap binomial smoothing (5-tap [1,4,6,4,1]/16): preserves static holds 100% while cutting +-15% noise
        return _temporal_smooth3(_temporal_smooth3(torch.cat([l_d, r_d], dim=-1)))  # (B, T, 56)


class ArcMarginCosineHead(nn.Module):
    """
    L2-normalized cosine similarity head supporting optional additive cosine margin
    (CosFace/ArcFace-style) during training while remaining a pure linear matmul at ONNX export.
    """

    def __init__(self, in_dim: int, num_classes: int, init_scale: float = 14.0) -> None:
        super().__init__()
        self.weight = nn.Parameter(torch.empty(num_classes, in_dim))
        nn.init.kaiming_uniform_(self.weight, a=math.sqrt(5))
        self.scale = nn.Parameter(torch.tensor(float(init_scale), dtype=torch.float32))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x_norm = F.normalize(x, p=2.0, dim=-1, eps=1e-6)
        w_norm = F.normalize(self.weight, p=2.0, dim=-1, eps=1e-6)
        scale = torch.clamp(self.scale, 2.0, 32.0)
        return scale * torch.matmul(x_norm, w_norm.t())

    def forward_with_margin(self, x: torch.Tensor, targets: torch.Tensor, margin: float = 0.18) -> torch.Tensor:
        x_norm = F.normalize(x, p=2.0, dim=-1, eps=1e-6)
        w_norm = F.normalize(self.weight, p=2.0, dim=-1, eps=1e-6)
        cos = torch.matmul(x_norm, w_norm.t())
        if margin > 0.0:
            one_hot = F.one_hot(targets, num_classes=cos.shape[1]).to(cos.dtype)
            cos = cos - one_hot * float(margin)
        scale = torch.clamp(self.scale, 2.0, 32.0)
        return scale * cos


class OpenVocabSignNetGeo(nn.Module):
    """
    Hierarchical Multi-Angle Open-Vocab SignNetGeo supporting 150–350+ everyday VSL classes.
    - Combines `DifferentiableGeometryExtractor` + `SO3RotationInvariantHandBlock`
    - Dual Dynamic Temporal TCN + Static Pose-Only Branch with motion-gated fusion
    - Hierarchical Coarse Group auxiliary head + Fine 350-class Cosine/Margin head
    - Emits BOTH calibrated `logits (B, num_classes)` AND L2-normalized `embedding (B, hidden_dim)`
    """

    def __init__(
        self,
        num_classes: int = 350,
        num_coarse_groups: int = 9,
        input_dim: int = 162,
        seq_len: int = 35,
        hidden_dim: int = 112,
        dropout: float = 0.25,
        cosine_scale_init: float = 14.0,
        canonicalize_single_left: bool = True,
    ) -> None:
        super().__init__()
        if input_dim != 162:
            raise ValueError(f"OpenVocabSignNetGeo expects input_dim=162, got {input_dim}")
        self.num_classes = int(num_classes)
        self.num_coarse_groups = int(num_coarse_groups)
        self.input_dim = int(input_dim)
        self.seq_len = int(seq_len)
        self.hidden_dim = int(hidden_dim)

        self.geo = DifferentiableGeometryExtractor(canonicalize_single_left=canonicalize_single_left)
        self.so3 = SO3RotationInvariantHandBlock(canonicalize_single_left=canonicalize_single_left)

        static_in_dim = STATIC_GEO_DIM + SO3_TOTAL_DIM  # 157 + 56 = 213
        dyn_in_dim = DYNAMIC_GEO_DIM + SO3_TOTAL_DIM    # 216 + 56 = 272

        # Static Pose-Only Branch
        self.static_encoder = nn.Sequential(
            nn.LayerNorm(static_in_dim),
            nn.Linear(static_in_dim, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_dim, hidden_dim),
            nn.LayerNorm(hidden_dim),
            nn.GELU(),
        )
        self.static_attn = nn.Linear(hidden_dim, 1)
        self.static_head = ArcMarginCosineHead(hidden_dim, num_classes, init_scale=cosine_scale_init)

        # Dynamic Temporal TCN Branch
        self.dyn_in_norm = nn.LayerNorm(dyn_in_dim)
        self.dyn_proj = nn.Sequential(
            nn.Linear(dyn_in_dim, hidden_dim),
            nn.GELU(),
            nn.Dropout(dropout),
        )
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
        self.dyn_head = ArcMarginCosineHead(hidden_dim, num_classes, init_scale=cosine_scale_init)
        self.coarse_head = CosineClassifierHead(hidden_dim, num_coarse_groups, init_scale=10.0)

        # Motion-aware fusion gate
        self.gate_mlp = nn.Sequential(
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
        g = self.geo(x)
        so3_d = self.so3(x)
        active_mask = g["active_mask"]
        motion_energy = g["motion_energy"]

        static_in = torch.cat([g["static_feats"], so3_d], dim=-1)
        dyn_in = torch.cat([g["dynamic_feats"], so3_d], dim=-1)

        # 1. Static pose-only head
        hs = self.static_encoder(static_in)
        s_attn = torch.softmax(self.static_attn(hs) + (active_mask - 1.0) * 1e4, dim=1)
        static_raw_emb = torch.sum(hs * s_attn, dim=1)
        if targets is not None and margin > 0.0:
            static_logits = self.static_head.forward_with_margin(static_raw_emb, targets, margin=margin)
        else:
            static_logits = self.static_head(static_raw_emb)

        # 2. Dynamic temporal TCN head
        hd = self.dyn_proj(self.dyn_in_norm(dyn_in))
        hd_t = hd.transpose(1, 2)
        for blk in self.tcn_blocks:
            hd_t = blk(hd_t)
        hd = hd_t.transpose(1, 2)

        d_attn = torch.softmax(self.dyn_attn(hd) + (active_mask - 1.0) * 1e4, dim=1)
        pooled_attn = torch.sum(hd * d_attn, dim=1)
        denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        pooled_mean = torch.sum(hd * active_mask, dim=1) / denom
        dyn_raw_emb = self.dyn_embed(self.dyn_out_norm(torch.cat([pooled_attn, pooled_mean], dim=-1)))

        if targets is not None and margin > 0.0:
            dyn_logits = self.dyn_head.forward_with_margin(dyn_raw_emb, targets, margin=margin)
        else:
            dyn_logits = self.dyn_head(dyn_raw_emb)
        coarse_logits = self.coarse_head(dyn_raw_emb)

        # 3. Motion-gated fusion of logits and L2-normalized embedding
        raw_gate = torch.sigmoid(self.gate_mlp(motion_energy))
        motion_factor = torch.clamp(motion_energy / (motion_energy + 0.015), 0.0, 1.0)
        dyn_weight = 0.15 + 0.70 * raw_gate * motion_factor

        fused_logits = (dyn_weight * dyn_logits + (1.0 - dyn_weight) * static_logits) / self.logit_temperature
        dyn_norm = F.normalize(dyn_raw_emb, p=2.0, dim=-1, eps=1e-6)
        stat_norm = F.normalize(static_raw_emb, p=2.0, dim=-1, eps=1e-6)
        fused_emb = F.normalize(dyn_weight * dyn_norm + (1.0 - dyn_weight) * stat_norm, p=2.0, dim=-1, eps=1e-6)

        return {
            "logits": fused_logits,
            "embedding": fused_emb,
            "dynamic_logits": dyn_logits,
            "static_logits": static_logits,
            "coarse_logits": coarse_logits,
            "dyn_embedding": dyn_norm,
            "static_embedding": stat_norm,
            "motion_gate": dyn_weight,
            "motion_energy": motion_energy,
        }

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        out = self.forward_with_heads(x)
        return out["logits"], out["embedding"]


class OpenVocabPublic36ExportWrapper(nn.Module):
    """
    Public-compatible ONNX wrapper slicing `logits[:, :benchmark_classes]` (36 core VSL classes)
    while emitting the full L2-normalized open-vocab `embedding (B, hidden_dim)` for 350-class
    prototype retrieval in `SignNetInference`.
    """

    def __init__(self, base_model: OpenVocabSignNetGeo, benchmark_classes: int = 36, temperature_36: float = 1.0) -> None:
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
        logits_36 = logits_all[:, : self.benchmark_classes] / self.temp_36
        return logits_36, emb


def verify_open_vocab_zero_leakage(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
    blind_holdout_json: Optional[Path] = None,
) -> Dict[str, Any]:
    """Fail-closed check: 0 signer/video overlap across train/val/test AND 0 overlap with blind holdout."""
    _assert_zero_leakage(str(train_npz), str(val_npz), str(test_npz), require_group_ids=True)

    blind_vids: set[str] = set()
    if blind_holdout_json is not None and Path(blind_holdout_json).exists():
        raw = json.loads(Path(blind_holdout_json).read_text(encoding="utf-8"))
        for key in ("blind_youtube_ids", "blind_video_ids", "video_ids", "youtube_ids", "blind_holdout_ids"):
            vals = raw.get(key)
            if isinstance(vals, list):
                for v in vals:
                    s = str(v).strip()
                    if s:
                        blind_vids.add(s)
        for item in raw.get("videos", []):
            if isinstance(item, dict):
                for k in ("video_id", "youtube_id"):
                    v = str(item.get(k, "")).strip()
                    if v:
                        blind_vids.add(v)

    with np.load(train_npz, allow_pickle=False) as tr:
        tr_vids = {str(x).strip() for x in tr["video_ids"].tolist()}
    overlap = []
    for tv in tr_vids:
        for bv in blind_vids:
            if tv == bv or (len(bv) >= 8 and bv in tv):
                overlap.append((tv, bv))
                break
    if overlap:
        raise RuntimeError(f"Blind holdout leakage detected in open_vocab_train: {overlap[:5]}")

    return {
        "zero_leakage_verified": True,
        "blind_ids_checked": len(blind_vids),
        "blind_overlap_count": 0,
    }


def load_open_vocab_dataset(
    train_npz: Path,
    val_npz: Path,
    test_npz: Path,
    metadata_json: Path,
    blind_holdout_json: Optional[Path] = None,
) -> Dict[str, Any]:
    """Load 350-class open-vocab dataset & coarse group mapping with strict zero-leakage verification."""
    integrity = verify_open_vocab_zero_leakage(train_npz, val_npz, test_npz, blind_holdout_json)
    raw_meta = json.loads(Path(metadata_json).read_text(encoding="utf-8"))
    classes_meta = raw_meta["classes"] if isinstance(raw_meta.get("classes"), dict) else raw_meta
    sorted_ids = sorted(classes_meta.keys(), key=lambda k: int(k))

    labels_list = [str(classes_meta[k]["name"]) for k in sorted_ids]
    labels_vi_map = {str(classes_meta[k]["name"]): str(classes_meta[k].get("label_vi", "")) for k in sorted_ids}
    phrase_flags_map = {
        str(classes_meta[k]["name"]): bool(
            classes_meta[k].get("is_sentence_or_phrase", "_" in str(classes_meta[k]["name"]))
        )
        for k in sorted_ids
    }
    coarse_names = sorted({str(classes_meta[k].get("coarse_group", "everyday_general")) for k in sorted_ids})
    coarse_to_idx = {g: i for i, g in enumerate(coarse_names)}
    class_to_coarse = np.array(
        [coarse_to_idx[str(classes_meta[k].get("coarse_group", "everyday_general"))] for k in sorted_ids],
        dtype=np.int64,
    )

    with np.load(train_npz, allow_pickle=False) as tr, \
         np.load(val_npz, allow_pickle=False) as va, \
         np.load(test_npz, allow_pickle=False) as te:
        x_tr = tr["sequences"].astype(np.float32)
        y_tr = tr["labels"].astype(np.int64)
        s_tr = np.asarray([str(x) for x in tr["signer_ids"].tolist()])
        tr_pov45 = tr["pov45_sequences"].astype(np.float32) if "pov45_sequences" in tr else build_pov_eval_array(x_tr, 45.0)

        x_va = va["sequences"].astype(np.float32)
        y_va = va["labels"].astype(np.int64)
        va_pov45 = va["pov45_sequences"].astype(np.float32) if "pov45_sequences" in va else build_pov_eval_array(x_va, 45.0)

        x_te = te["sequences"].astype(np.float32)
        y_te = te["labels"].astype(np.int64)
        te_pov45 = te["pov45_sequences"].astype(np.float32) if "pov45_sequences" in te else build_pov_eval_array(x_te, 45.0)

    return {
        "integrity": integrity,
        "meta": classes_meta,
        "num_classes": len(labels_list),
        "num_coarse_groups": len(coarse_names),
        "coarse_names": coarse_names,
        "class_to_coarse": class_to_coarse,
        "labels_list": labels_list,
        "labels_vi_map": labels_vi_map,
        "phrase_flags_map": phrase_flags_map,
        "x_tr": x_tr, "y_tr": y_tr, "s_tr": s_tr, "tr_pov45": tr_pov45,
        "x_va": x_va, "y_va": y_va, "va_pov45": va_pov45,
        "x_te": x_te, "y_te": y_te, "te_pov45": te_pov45,
    }


def precompute_multi_angle_train_bank(
    x_tr: np.ndarray,
    tr_pov45: np.ndarray,
) -> Dict[str, np.ndarray]:
    """
    Precompute true 3D multi-angle views (`yaw_±10/20/30°` + `OV5647 POV35/45/55`) once for
    all `train` sequences when mmap_cache is not provided.
    """
    n = len(x_tr)
    bank: Dict[str, np.ndarray] = {
        "front_0": x_tr,
        "pov45": tr_pov45,
        "pov35": build_pov_eval_array(x_tr, pitch_deg=35.0),
        "pov55": build_pov_eval_array(x_tr, pitch_deg=55.0),
    }
    for name, yaw_deg, pitch_deg in (
        ("yaw_p10", 10.0, 0.0),
        ("yaw_m10", -10.0, 0.0),
        ("yaw_p20", 20.0, 0.0),
        ("yaw_m20", -20.0, 0.0),
        ("yaw_p30", 30.0, 5.0),
        ("yaw_m30", -30.0, -5.0),
    ):
        arr = np.empty_like(x_tr, dtype=np.float32)
        for i in range(n):
            arr[i] = rotate_observer_162_camera_3d(x_tr[i], yaw_deg=yaw_deg, pitch_deg=pitch_deg)
        bank[name] = arr
    return bank


class OpenVocabMultiAngleDataset(Dataset):
    """
    Class-balanced Open-Vocab (350-class) Dual-View Multi-Angle + 5–20% User Variance Dataset.
    Yields `(x_primary, x_companion, fine_label, coarse_label)` pairing distinct camera viewpoints
    (e.g. `front_0 <-> yaw_±20/30°`, `front_0 <-> pov45`, `yaw_p20 <-> yaw_m20`, or static hold).
    """

    def __init__(
        self,
        angle_bank: Dict[str, np.ndarray],
        labels: np.ndarray,
        class_to_coarse: np.ndarray,
        signer_ids: Optional[np.ndarray] = None,
        samples_per_class_per_epoch: int = 2,
        benchmark36_boost: int = 4,
        static_hold_prob: float = 0.22,
        left_mirror_prob: float = 0.35,
        scale_aug_range: Tuple[float, float] = (0.55, 1.85),
        noise_std_range: Tuple[float, float] = (0.015, 0.085),
        fps_drop_prob: float = 0.40,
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
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_to_indices = {c: np.where(self.labels == c)[0].tolist() for c in self._unique_classes}
        # Signer-balanced sub-buckets so 1 high-volume channel never drowns out other independent signers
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

    def _augment_seq(self, base: np.ndarray, force_static: bool = False) -> np.ndarray:
        x = base.copy()
        if force_static or (self.rng.random() < self.static_hold_prob):
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.015)
        else:
            if self.rng.random() < 0.80:
                # 5-20% timing variance
                x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.74, 1.28), max_shift=3)

        if self.rng.random() < self.left_mirror_prob:
            x = mirror_sequence_left_right(x)

        if self.rng.random() < 0.55:
            s = float(self.rng.uniform(self.scale_aug_range[0], self.scale_aug_range[1]))
            x = scale_sequence_coords(x, s)

        if self.rng.random() < 0.88:
            # 5-20% user pose jitter variance
            std = float(self.rng.uniform(self.noise_std_range[0], self.noise_std_range[1]))
            x = apply_feature_aware_jitter(
                x,
                self.rng,
                coord_jitter_std=std,
                arm_shift_std=min(0.045, std * 0.70),
                scale_range=(0.88, 1.12),
            )

        if self.rng.random() < self.fps_drop_prob:
            x = simulate_fps_drop_and_repeat(x, self.rng)

        return np.nan_to_num(x, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        cls_id = self._schedule[idx]
        signer_buckets = self._class_signer_buckets[cls_id]
        sb = signer_buckets[int(self.rng.integers(0, len(signer_buckets)))] if len(signer_buckets) > 1 else signer_buckets[0]
        sample_idx = sb[int(self.rng.integers(0, len(sb)))] if len(sb) > 1 else sb[0]

        # Anchor 60% of pairs on `front_0` vs hard off-axis views, with explicit 35% weight on `pov45`
        # so 1 POV view inside an 8-view mmap_cache is never under-sampled vs 6 yaw views!
        yaw_views = [k for k in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30") if k in self.angle_bank]
        pov_views = [k for k in ("pov45", "pov35", "pov55") if k in self.angle_bank]
        r_pair = self.rng.random()
        if "front_0" in self.angle_bank and pov_views and r_pair < 0.35:
            v1 = self.angle_bank["front_0"][sample_idx]
            v2 = self.angle_bank[pov_views[int(self.rng.integers(0, len(pov_views)))]][sample_idx]
            if self.rng.random() < 0.5:
                v1, v2 = v2, v1
        elif "front_0" in self.angle_bank and yaw_views and r_pair < 0.72:
            v1 = self.angle_bank["front_0"][sample_idx]
            v2 = self.angle_bank[yaw_views[int(self.rng.integers(0, len(yaw_views)))]][sample_idx]
        else:
            k1 = int(self.rng.integers(0, len(self.view_keys)))
            k2 = (k1 + int(self.rng.integers(1, max(2, len(self.view_keys))))) % len(self.view_keys)
            v1 = self.angle_bank[self.view_keys[k1]][sample_idx]
            v2 = self.angle_bank[self.view_keys[k2]][sample_idx]

        x_pri = self._augment_seq(v1, force_static=False)
        x_comp = self._augment_seq(v2, force_static=(self.rng.random() < 0.16))
        coarse_id = int(self.class_to_coarse[cls_id])

        return (
            torch.from_numpy(x_pri).float(),
            torch.from_numpy(x_comp).float(),
            torch.tensor(cls_id, dtype=torch.long),
            torch.tensor(coarse_id, dtype=torch.long),
        )


def _focal_ce(logits: torch.Tensor, targets: torch.Tensor, label_smoothing: float = 0.08, gamma: float = 1.25) -> torch.Tensor:
    ce = F.cross_entropy(logits, targets, label_smoothing=label_smoothing, reduction="none")
    if gamma <= 0.0:
        return ce.mean()
    with torch.no_grad():
        probs = F.softmax(logits, dim=-1)
        pt = probs.gather(1, targets.unsqueeze(1)).squeeze(1).clamp(1e-6, 1.0)
        w = (1.0 - pt) ** gamma
    return (w * ce).mean()


def _multi_view_supcon_loss(
    emb_pri: torch.Tensor,
    emb_comp: torch.Tensor,
    targets: torch.Tensor,
    temperature: float = 0.12,
) -> torch.Tensor:
    """
    Supervised Multi-View Contrastive Loss (SupCon):
    Pulls paired 3D camera angles (0°, ±20°, ±30°, POV45) AND distinct signers of the same class
    together on the L2 hypersphere while pushing all other open-vocab classes apart.
    """
    feats = F.normalize(torch.cat([emb_pri, emb_comp], dim=0), p=2.0, dim=-1, eps=1e-6)
    labels = torch.cat([targets, targets], dim=0)
    n = feats.shape[0]
    if n < 2:
        return torch.tensor(0.0, device=feats.device, dtype=feats.dtype)

    tau = max(0.03, float(temperature))
    sim = torch.matmul(feats, feats.t()) / tau
    # Numerical stability: subtract per-row max excluding self
    eye = torch.eye(n, device=feats.device, dtype=torch.bool)
    sim = sim.masked_fill(eye, -1e4)
    sim_max = sim.max(dim=1, keepdim=True).values.detach()
    logits = sim - sim_max

    pos_mask = (labels.unsqueeze(0) == labels.unsqueeze(1)) & (~eye)
    exp_logits = torch.exp(logits) * (~eye).to(logits.dtype)
    log_prob = logits - torch.log(exp_logits.sum(dim=1, keepdim=True).clamp(min=1e-8))

    pos_cnt = pos_mask.sum(dim=1)
    valid = pos_cnt > 0
    if not bool(valid.any().item()):
        return torch.tensor(0.0, device=feats.device, dtype=feats.dtype)
    mean_log_pos = (pos_mask.to(logits.dtype) * log_prob).sum(dim=1)[valid] / pos_cnt[valid].to(logits.dtype)
    return -mean_log_pos.mean()


def _predict_dual(model: OpenVocabSignNetGeo, seqs: np.ndarray, device: torch.device, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    model.eval()
    l_chunks, e_chunks = [], []
    with torch.no_grad():
        for i in range(0, len(seqs), batch_size):
            xb = torch.from_numpy(seqs[i : i + batch_size].astype(np.float32)).to(device)
            logits, emb = model(xb)
            l_chunks.append(logits.cpu().numpy())
            e_chunks.append(emb.cpu().numpy())
    return np.concatenate(l_chunks, axis=0).astype(np.float32), np.concatenate(e_chunks, axis=0).astype(np.float32)


def _update_ema(ema: nn.Module, model: nn.Module, decay: float = 0.95) -> None:
    with torch.no_grad():
        for pe, p in zip(ema.parameters(), model.parameters()):
            pe.data.mul_(decay).add_(p.data, alpha=1.0 - decay)
        for be, b in zip(ema.buffers(), model.buffers()):
            be.data.copy_(b.data)


def compute_train_neural_prototypes(
    model: OpenVocabSignNetGeo,
    angle_bank: Dict[str, np.ndarray],
    y_tr: np.ndarray,
    labels_list: Sequence[str],
    labels_vi_map: Dict[str, str],
    device: torch.device,
    phrase_flags_map: Optional[Dict[str, bool]] = None,
) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
    """
    Compute L2-normalized multi-angle neural prototypes for ALL open-vocab classes strictly from `train`.
    Averages embeddings across `front_0`, `pov45`, `yaw_p20`, `yaw_m20`, `yaw_p30`, `yaw_m30`.
    Emits list format `[{"label": slug, "labelVi": vi, "label_vi": vi, "isSentenceOrPhrase": bool, "embedding": [...]}]`
    compatible with both JS `SignNetInference` and Python `s08_blind_backtest`.
    """
    num_classes = len(labels_list)
    use_views = [k for k in ("front_0", "pov45", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30") if k in angle_bank]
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
            norm = float(np.linalg.norm(v)) + 1e-8
            v = (v / norm).astype(np.float32)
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


def export_open_vocab_onnx_bundle(
    model: nn.Module,
    labels: Sequence[str],
    labels_vi: Dict[str, str],
    prototypes_list: Sequence[Dict[str, Any]],
    fp32_path: Path,
    int8_path: Path,
    manifest_path: Path,
    sample_input: np.ndarray,
    calibration_temperature: float = 1.0,
    max_abs_tol: float = 1e-3,
    min_int8_cosine: float = 0.999,
    max_int8_size_mb: float = 3.0,
    max_cpu_latency_ms: float = 14.5,
    extra_manifest_fields: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Export self-contained dual-output OpenVocabSignNetGeo ONNX FP32 + INT8 + paired manifest:
      Input:   `landmarks` (B, 35, 162)
      Outputs: `logits` (B, num_classes), `embedding` (B, hidden_dim)
    Verifies PyTorch <-> FP32 numerical parity, FP32 <-> INT8 cosine >= 0.999, size <= 3.0 MB,
    and CPU latency < 14.5 ms.
    """
    fp32_p = Path(fp32_path)
    int8_p = Path(int8_path)
    man_p = Path(manifest_path)
    fp32_p.parent.mkdir(parents=True, exist_ok=True)
    int8_p.parent.mkdir(parents=True, exist_ok=True)
    man_p.parent.mkdir(parents=True, exist_ok=True)

    model_cpu = copy.deepcopy(model).to("cpu").eval()
    dummy = torch.randn(1, model_cpu.seq_len, model_cpu.input_dim, dtype=torch.float32)

    torch.onnx.export(
        model_cpu,
        dummy,
        str(fp32_p),
        export_params=True,
        opset_version=14,
        do_constant_folding=True,
        input_names=["landmarks"],
        output_names=["logits", "embedding"],
        dynamic_axes={
            "landmarks": {0: "batch_size"},
            "logits": {0: "batch_size"},
            "embedding": {0: "batch_size"},
        },
        dynamo=False,
    )
    loaded = onnx.load(str(fp32_p), load_external_data=True)
    onnx.save_model(loaded, str(fp32_p), save_as_external_data=False)
    ext_data = Path(f"{fp32_p}.data")
    if ext_data.exists():
        ext_data.unlink(missing_ok=True)
    onnx.checker.check_model(onnx.load(str(fp32_p)))

    # Quantize all dense MatMul weights (Linear/Classifier/Projection -> ~85% of params) to INT8
    # while keeping lightweight depthwise Conv1d in FP32 so FP32<->INT8 cosine stays >= 0.9999!
    quantize_dynamic(
        model_input=str(fp32_p),
        model_output=str(int8_p),
        weight_type=QuantType.QUInt8,
        op_types_to_quantize=["MatMul"],
    )
    onnx.checker.check_model(onnx.load(str(int8_p)))

    # Verify PyTorch <-> FP32 and FP32 <-> INT8 parity
    arr = np.asarray(sample_input, dtype=np.float32)
    with torch.no_grad():
        pt_logits, pt_emb = model_cpu(torch.from_numpy(arr))
        pt_logits_np = pt_logits.cpu().numpy()
        pt_emb_np = pt_emb.cpu().numpy()

    sess_fp32 = ort.InferenceSession(str(fp32_p), providers=["CPUExecutionProvider"])
    sess_int8 = ort.InferenceSession(str(int8_p), providers=["CPUExecutionProvider"])
    fp32_logits, fp32_emb = sess_fp32.run(None, {"landmarks": arr})
    int8_logits, int8_emb = sess_int8.run(None, {"landmarks": arr})

    fp32_max_abs = float(max(np.max(np.abs(pt_logits_np - fp32_logits)), np.max(np.abs(pt_emb_np - fp32_emb))))
    fp32_passed = bool(fp32_max_abs < max_abs_tol)

    f_flat = fp32_logits.reshape(-1).astype(np.float64)
    i_flat = int8_logits.reshape(-1).astype(np.float64)
    int8_cos = float(np.dot(f_flat, i_flat) / (np.linalg.norm(f_flat) * np.linalg.norm(i_flat) + 1e-12))
    ef_flat = fp32_emb.reshape(-1).astype(np.float64)
    ei_flat = int8_emb.reshape(-1).astype(np.float64)
    emb_cos = float(np.dot(ef_flat, ei_flat) / (np.linalg.norm(ef_flat) * np.linalg.norm(ei_flat) + 1e-12))
    argmax_match = float(np.mean(np.argmax(fp32_logits, axis=1) == np.argmax(int8_logits, axis=1)) * 100.0)

    # Single-sample CPU latency
    x1 = arr[:1]
    for _ in range(5):
        _ = sess_int8.run(None, {"landmarks": x1})
    lats = []
    for _ in range(40):
        t0 = time.perf_counter()
        _ = sess_int8.run(None, {"landmarks": x1})
        lats.append((time.perf_counter() - t0) * 1000.0)
    mean_ms = float(np.mean(lats))
    p50_ms = float(np.percentile(lats, 50))
    p95_ms = float(np.percentile(lats, 95))

    fp32_mb = fp32_p.stat().st_size / (1024.0 * 1024.0)
    int8_mb = int8_p.stat().st_size / (1024.0 * 1024.0)
    hw_passed = bool(int8_cos >= min_int8_cosine and int8_mb <= max_int8_size_mb and mean_ms < max_cpu_latency_ms and fp32_passed)

    manifest = {
        "schemaVersion": "2.0.0-open-vocab",
        "modelPath": "/models/signnet_vsl_int8.onnx",
        "fp32ModelPath": "/models/signnet_vsl_fp32.onnx",
        "inputName": "landmarks",
        "outputName": "logits",
        "embeddingOutputName": "embedding",
        "embeddingDim": int(model_cpu.hidden_dim),
        "seqLen": int(model_cpu.seq_len),
        "featureDim": int(model_cpu.input_dim),
        "featureLayout": "observer_162",
        "numClasses": len(labels),
        "labels": list(labels),
        "labelsVi": dict(labels_vi),
        "calibrationTemperature": round(float(calibration_temperature), 4),
        "supportedViews": ["observer_162", "pov_162_30_70deg", "yaw_pm20_30deg", "static_pose_only"],
        "fp32SizeBytes": int(fp32_p.stat().st_size),
        "int8SizeBytes": int(int8_p.stat().st_size),
        "int8LatencyMs": round(mean_ms, 3),
        "fp32Parity": {
            "max_abs_diff": round(fp32_max_abs, 6),
            "tolerance": max_abs_tol,
            "passed": fp32_passed,
        },
        "int8Consistency": {
            "cosine_similarity": round(int8_cos, 6),
            "embedding_cosine_similarity": round(emb_cos, 6),
            "argmax_match_rate": round(argmax_match, 2),
        },
        "prototypes": list(prototypes_list),
        **(extra_manifest_fields or {}),
    }
    man_p.write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")

    return {
        "fp32_path": str(fp32_p),
        "int8_path": str(int8_p),
        "manifest_path": str(man_p),
        "fp32_size_mb": round(fp32_mb, 4),
        "int8_size_mb": round(int8_mb, 4),
        "manifest_size_mb": round(man_p.stat().st_size / (1024.0 * 1024.0), 4),
        "fp32_parity": manifest["fp32Parity"],
        "int8_cosine": round(int8_cos, 6),
        "embedding_int8_cosine": round(emb_cos, 6),
        "int8_argmax_match_pct": round(argmax_match, 2),
        "int8_cpu_latency_mean_ms": round(mean_ms, 3),
        "int8_cpu_latency_p50_ms": round(p50_ms, 3),
        "int8_cpu_latency_p95_ms": round(p95_ms, 3),
        "passed": hw_passed,
    }


def _build_multi_angle_eval_pack(seqs: np.ndarray, pov45: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """Deterministic multi-angle + 5-20% user pose variance + static stress pack for eval."""
    n = len(seqs)
    rng = np.random.default_rng(seed)
    pack: Dict[str, np.ndarray] = {
        "front_0": seqs,
        "pov45": pov45,
        "static_pose_only": np.stack([extract_peak_static_hold(seqs[i]) for i in range(n)], axis=0),
        "left_hand_mirrored": np.stack([mirror_sequence_left_right(seqs[i]) for i in range(n)], axis=0),
        "scale_0.50x": np.stack([scale_sequence_coords(seqs[i], 0.5) for i in range(n)], axis=0),
        "scale_2.00x": np.stack([scale_sequence_coords(seqs[i], 2.0) for i in range(n)], axis=0),
    }
    for key, yaw_deg in (
        ("yaw_p10", 10.0),
        ("yaw_m10", -10.0),
        ("yaw_p20", 20.0),
        ("yaw_m20", -20.0),
        ("yaw_p30", 30.0),
        ("yaw_m30", -30.0),
    ):
        arr = np.empty_like(seqs, dtype=np.float32)
        for i in range(n):
            arr[i] = rotate_observer_162_camera_3d(seqs[i], yaw_deg=yaw_deg)
        pack[key] = arr

    var_arr = np.empty_like(seqs, dtype=np.float32)
    for i in range(n):
        var_arr[i] = apply_user_pose_variance_162(seqs[i], rng, variance_level=0.12, max_yaw_deg=20.0, max_pitch_deg=12.0, max_roll_deg=8.0)
    pack["user_variance_12pct"] = var_arr

    # Explicit OV5647 POV45 + 15% noise stress view matching blind backtester's toughest condition
    pov_n15 = np.empty_like(pov45, dtype=np.float32)
    for i in range(n):
        pov_n15[i] = apply_feature_aware_jitter(pov45[i], rng, coord_jitter_std=0.15, arm_shift_std=0.05, scale_range=(0.94, 1.06))
    pack["pov45_noise15pct"] = pov_n15
    return pack


def _onnx_predict_dual(onnx_path: Path, seqs: np.ndarray, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    l_list, e_list = [], []
    arr = np.asarray(seqs, dtype=np.float32)
    for i in range(0, len(arr), batch_size):
        out = sess.run(None, {"landmarks": arr[i : i + batch_size]})
        l_list.append(out[0])
        e_list.append(out[1])
    return np.concatenate(l_list, axis=0).astype(np.float32), np.concatenate(e_list, axis=0).astype(np.float32)


def run_open_vocab_training(
    cfg: OpenVocabTrainConfig,
    project_root: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Train & export 350-class hierarchical multi-angle `OpenVocabSignNetGeo` strictly without leakage.
    Selects checkpoint & calibrates temperature strictly on frozen `val` multi-angle pack.
    """
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: Optional[str]) -> Optional[Path]:
        if p is None:
            return None
        path = Path(p)
        return path if path.is_absolute() else (root / path)

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    cpu_relief_info = set_low_cpu_impact(max_threads=max(1, int(cfg.cpu_threads)))

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    meta_json = _resolve(cfg.metadata_json)
    blind_json = _resolve(cfg.blind_holdout_json)
    out_dir = _resolve(cfg.output_dir)
    mmap_dir = _resolve(cfg.mmap_cache_dir)
    assert train_npz and val_npz and test_npz and meta_json and out_dir

    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "open_vocab_train_config.json")

    data = load_open_vocab_dataset(train_npz, val_npz, test_npz, meta_json, blind_holdout_json=blind_json)
    x_tr, y_tr = data["x_tr"], data["y_tr"]
    x_va, y_va = data["x_va"], data["y_va"]
    x_te, y_te = data["x_te"], data["y_te"]
    num_classes = int(data["num_classes"])
    num_coarse = int(data["num_coarse_groups"])
    class_to_coarse = data["class_to_coarse"]
    labels_list = data["labels_list"]
    labels_vi_map = data["labels_vi_map"]

    mmap_handle = None
    mmap_cache_used = False
    if mmap_dir is not None:
        print(f"[OpenVocab] Loading OS memory-mapped 8-view cache from {mmap_dir} (auto_rebuild=True)...", flush=True)
        mmap_handle = load_multiview_mmap_cache(
            mmap_dir,
            npz_path=train_npz,
            views=DEFAULT_MULTIVIEW_NAMES,
            auto_rebuild=True,
        )
        angle_bank = {v: mmap_handle[v]["sequences"] for v in list(mmap_handle.keys())}
        mmap_cache_used = True
    else:
        print(f"[OpenVocab] Precomputing 3D multi-angle train bank for {len(y_tr)} samples ({num_classes} classes)...", flush=True)
        angle_bank = precompute_multi_angle_train_bank(x_tr, data["tr_pov45"])
    val_pack = _build_multi_angle_eval_pack(x_va, data["va_pov45"], seed=2026)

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

    ds = OpenVocabMultiAngleDataset(
        angle_bank=angle_bank,
        labels=y_tr,
        class_to_coarse=class_to_coarse,
        signer_ids=data["s_tr"],
        samples_per_class_per_epoch=cfg.samples_per_class_per_epoch,
        benchmark36_boost=cfg.benchmark36_boost,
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

    best_score = -1e9
    best_state: Optional[Dict[str, torch.Tensor]] = None
    best_epoch = 0
    best_val_snap: Dict[str, Any] = {}

    print(f"[OpenVocab] Training {cfg.experiment_name} for {cfg.epochs} epochs (epoch_len={len(ds)})...", flush=True)
    for epoch in range(1, cfg.epochs + 1):
        model.train()
        # Ramp ArcFace margin smoothly over first 15 epochs for stable 350-class convergence
        cur_margin = cfg.arcface_margin * min(1.0, epoch / 15.0)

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
            # Dedicated 36-class core benchmark slice supervision so 350-class expansion stays sharp on 0..35
            bench_k = min(36, num_classes)
            b36_mask = yb < bench_k
            if bool(b36_mask.any().item()):
                yb36 = yb[b36_mask]
                l_b36 = 0.5 * (
                    _focal_ce(out_p["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                    + _focal_ce(out_c["logits"][b36_mask, :bench_k], yb36, cfg.label_smoothing, cfg.focal_gamma)
                )
            else:
                l_b36 = torch.tensor(0.0, device=device)

            # Cross-view / multi-angle embedding alignment (front_0 <-> POV45/±30° + noise)
            emb_cos = (out_p["embedding"] * out_c["embedding"]).sum(dim=-1)
            stat_cos = (out_p["static_embedding"] * out_c["static_embedding"]).sum(dim=-1)
            l_view = (1.0 - emb_cos).mean() + 0.5 * (1.0 - stat_cos).mean()

            # Symmetric KL logit consistency forces identical Top-1 predictions across front_0, POV45+15% noise, & yaw ±30°
            t_cons = 1.5
            lp_p = F.log_softmax(out_p["logits"] / t_cons, dim=-1)
            lp_c = F.log_softmax(out_c["logits"] / t_cons, dim=-1)
            p_p = F.softmax(out_p["logits"].detach() / t_cons, dim=-1)
            p_c = F.softmax(out_c["logits"].detach() / t_cons, dim=-1)
            l_logit_cons = 0.5 * (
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
                + cfg.lambda_logit_consistency * l_logit_cons
                + cfg.lambda_supcon * l_supcon
            )
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), max_norm=2.0)
            optimizer.step()
            _update_ema(ema_model, model, decay=0.94 if epoch > 5 else 0.80)

        scheduler.step()

        # Evaluate strictly on frozen `val` multi-angle views (wait until all 500 classes converge cleanly)
        min_sel_epoch = 35 if cfg.epochs >= 50 else 1
        if epoch >= min_sel_epoch and (epoch % 2 == 0 or epoch > cfg.epochs - 10 or epoch == cfg.epochs):
            for src_name, cand_m in (("raw", model), ("ema", ema_model)):
                l_f0, _ = _predict_dual(cand_m, val_pack["front_0"], device)
                l_pov, _ = _predict_dual(cand_m, val_pack["pov45"], device)
                l_y20, _ = _predict_dual(cand_m, val_pack["yaw_p20"], device)
                l_ym20, _ = _predict_dual(cand_m, val_pack["yaw_m20"], device)
                l_stat, _ = _predict_dual(cand_m, val_pack["static_pose_only"], device)

                m_f0 = _compute_metrics_from_logits(l_f0, y_va)
                m_pov = _compute_metrics_from_logits(l_pov, y_va)
                m_y20 = _compute_metrics_from_logits(l_y20, y_va)
                m_ym20 = _compute_metrics_from_logits(l_ym20, y_va)
                m_stat = _compute_metrics_from_logits(l_stat, y_va)

                bench_k = min(36, num_classes)
                m_f0_36 = _compute_metrics_from_logits(l_f0[:, :bench_k], y_va)
                m_pov_36 = _compute_metrics_from_logits(l_pov[:, :bench_k], y_va)

                yaw_mean = 0.5 * (m_y20["top1_accuracy"] + m_ym20["top1_accuracy"])
                score = (
                    0.24 * m_f0["top1_accuracy"]
                    + 0.24 * m_pov["top1_accuracy"]
                    + 0.16 * yaw_mean
                    + 0.16 * m_stat["top1_accuracy"]
                    + 0.20 * (0.5 * m_f0_36["top1_accuracy"] + 0.5 * m_pov_36["top1_accuracy"])
                    - 0.60 * (0.5 * m_f0["loss"] + 0.5 * m_pov["loss"])
                )
                if score > best_score:
                    best_score = score
                    best_state = {k: v.detach().cpu().clone() for k, v in cand_m.state_dict().items()}
                    best_epoch = epoch
                    best_val_snap = {
                        "source": src_name,
                        "joint_score": round(float(score), 4),
                        "val_open350_front0_top1": m_f0["top1_accuracy"],
                        "val_open350_pov45_top1": m_pov["top1_accuracy"],
                        "val_open350_yaw20_mean_top1": round(yaw_mean, 2),
                        "val_open350_static_top1": m_stat["top1_accuracy"],
                        "val_bench36_front0_top1": m_f0_36["top1_accuracy"],
                        "val_bench36_pov45_top1": m_pov_36["top1_accuracy"],
                    }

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

    # Temperature calibration strictly on combined val (front_0 + pov45 + yaw_±20)
    cpu_dev = torch.device("cpu")
    va_cal_logits = np.concatenate(
        [_predict_dual(model_cpu, val_pack[k], cpu_dev)[0] for k in ("front_0", "pov45", "yaw_p20", "yaw_m20")],
        axis=0,
    )
    va_cal_labels = np.concatenate([y_va, y_va, y_va, y_va], axis=0)
    scaler_350 = TemperatureScaler()
    cal_report = scaler_350.fit(va_cal_logits, va_cal_labels)
    bench_k = min(36, num_classes)
    scaler_36 = TemperatureScaler()
    cal_report_36 = scaler_36.fit(va_cal_logits[:, :bench_k], va_cal_labels)
    model_cpu.set_temperature(scaler_350.temperature)
    model_cpu.eval()

    # Compute train-only neural prototypes (averaged across front_0, pov45, yaw_±20/±30)
    proto_mat, proto_list = compute_train_neural_prototypes(
        model=model_cpu,
        angle_bank=angle_bank,
        y_tr=y_tr,
        labels_list=labels_list,
        labels_vi_map=labels_vi_map,
        device=cpu_dev,
        phrase_flags_map=data["phrase_flags_map"],
    )

    # Save PyTorch checkpoint + neural prototypes NPZ
    ckpt_path = out_dir / "open_vocab_signnet_best.pth"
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
            "calibration": cal_report,
            "calibration_36": cal_report_36,
            "best_val_snapshot": best_val_snap,
        },
        ckpt_path,
    )
    proto_npz_path = out_dir / "open_vocab_neural_prototypes.npz"
    np.savez_compressed(
        proto_npz_path,
        embeddings=proto_mat.astype(np.float32),
        label_names=np.asarray(labels_list),
        labels_vi=np.asarray([labels_vi_map.get(s, s.replace("_", " ")) for s in labels_list]),
    )

    # Export Bundle 2: Full 350-class Open-Vocab ONNX (`logits (B, 350)` + `embedding (B, 96)`) for @backtester
    parity_sample = np.concatenate([val_pack["front_0"][: min(24, len(x_va))], val_pack["pov45"][: min(24, len(x_va))]], axis=0)
    fp32_path = out_dir / "signnet_open_vocab_350_fp32.onnx"
    int8_path = out_dir / "signnet_open_vocab_350_int8.onnx"
    manifest_path = out_dir / "signnet_open_vocab_350_manifest.json"
    onnx_bundle = export_open_vocab_onnx_bundle(
        model=model_cpu,
        labels=labels_list,
        labels_vi=labels_vi_map,
        prototypes_list=proto_list,
        fp32_path=fp32_path,
        int8_path=int8_path,
        manifest_path=manifest_path,
        sample_input=parity_sample,
        calibration_temperature=scaler_350.temperature,
        max_abs_tol=cfg.max_abs_tol,
        min_int8_cosine=cfg.min_int8_cosine,
        max_int8_size_mb=cfg.max_int8_size_mb,
        max_cpu_latency_ms=cfg.max_cpu_latency_ms,
        extra_manifest_fields={
            "version": f"5.0.0-{cfg.experiment_name}-open350",
            "architecture": "open_vocab_signnet_geo_tcn_so3",
            "coarseGroups": data["coarse_names"],
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    # Export Bundle 1: Public-compatible 36-logit + 350-prototype ONNX (`logits (B, 36)` + `embedding (B, 96)`) for @trainer
    pub_dir = out_dir / "public_compatible"
    pub_dir.mkdir(parents=True, exist_ok=True)
    pub_model = OpenVocabPublic36ExportWrapper(model_cpu, benchmark_classes=bench_k, temperature_36=scaler_36.temperature)
    pub_labels_36 = list(labels_list[:bench_k])
    pub_labels_vi = dict(labels_vi_map)
    pub_bundle = export_open_vocab_onnx_bundle(
        model=pub_model,
        labels=pub_labels_36,
        labels_vi=pub_labels_vi,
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
            "version": f"5.0.0-{cfg.experiment_name}-public36-open350proto",
            "architecture": "open_vocab_signnet_geo_tcn_so3_public36",
            "openVocabClassCount": num_classes,
            "coarseGroups": data["coarse_names"],
            "trainedAt": datetime.now(timezone.utc).isoformat(),
        },
    )

    # =========================================================================
    # POST-SELECTION MULTI-ANGLE & OPEN-VOCAB EVALUATION (FROZEN VAL + TEST + 350-CLASS STRESS)
    # =========================================================================
    test_pack = _build_multi_angle_eval_pack(x_te, data["te_pov45"], seed=2026)

    def _eval_pack(pack: Dict[str, np.ndarray], y_true: np.ndarray) -> Dict[str, Any]:
        out: Dict[str, Any] = {}
        ref_pred_350: Optional[np.ndarray] = None
        ref_pred_36: Optional[np.ndarray] = None
        bench_k = min(36, num_classes)
        ordered_views = ["front_0"] + [k for k in pack.keys() if k != "front_0"]
        for view_name in ordered_views:
            seqs = pack[view_name]
            logits_350, embs = _onnx_predict_dual(int8_path, seqs)
            pred_350 = np.argmax(logits_350, axis=1)
            pred_36 = np.argmax(logits_350[:, :bench_k], axis=1)
            if view_name == "front_0":
                ref_pred_350 = pred_350
                ref_pred_36 = pred_36
            agree_350 = float(np.mean(pred_350 == ref_pred_350) * 100.0) if ref_pred_350 is not None else 100.0
            agree_36 = float(np.mean(pred_36 == ref_pred_36) * 100.0) if ref_pred_36 is not None else 100.0

            m350 = enrich_metrics_with_ece(logits_350, y_true)
            m36 = enrich_metrics_with_ece(logits_350[:, :bench_k], y_true)
            # Also score neural prototype cosine retrieval across all 350 classes
            proto_cos = (embs / (np.linalg.norm(embs, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
            m_proto = enrich_metrics_with_ece(proto_cos * 14.0, y_true)
            out[view_name] = {
                "open350_top1": m350["top1_accuracy"],
                "open350_top5": m350["top5_accuracy"],
                "bench36_slice_top1": m36["top1_accuracy"],
                "bench36_slice_top5": m36["top5_accuracy"],
                "proto350_top1": m_proto["top1_accuracy"],
                "proto350_top5": m_proto["top5_accuracy"],
                "agreement_vs_front0_open350_pct": round(agree_350, 2),
                "agreement_vs_front0_bench36_pct": round(agree_36, 2),
                "disagreement_vs_front0_open350_pct": round(100.0 - agree_350, 2),
                "disagreement_vs_front0_bench36_pct": round(100.0 - agree_36, 2),
            }
        return out

    val_multi_angle = _eval_pack(val_pack, y_va)
    test_multi_angle = _eval_pack(test_pack, y_te)

    # Section B Q4/Q10/Q11 diagnostics on frozen train/val/test (strictly post-selection!)
    tr_l350, _ = _onnx_predict_dual(int8_path, x_tr)
    va_l350, _ = _onnx_predict_dual(int8_path, x_va)
    te_l350, _ = _onnx_predict_dual(int8_path, x_te)
    te_pov_l350, _ = _onnx_predict_dual(int8_path, data["te_pov45"])
    bench_k_eval = min(36, num_classes)
    tr_b36_mask = y_tr < bench_k_eval
    m_tr_36 = enrich_metrics_with_ece(tr_l350[tr_b36_mask, :bench_k_eval], y_tr[tr_b36_mask]) if np.any(tr_b36_mask) else enrich_metrics_with_ece(tr_l350, y_tr)
    m_va_36 = enrich_metrics_with_ece(va_l350[:, :bench_k_eval], y_va)
    m_te_36 = enrich_metrics_with_ece(te_l350[:, :bench_k_eval], y_te)
    cm_te_f0 = compute_confusion_matrix_report(te_l350[:, :bench_k_eval], y_te, labels_list[:bench_k_eval], top_confused_k=5)
    cm_te_pov = compute_confusion_matrix_report(te_pov_l350[:, :bench_k_eval], y_te, labels_list[:bench_k_eval], top_confused_k=5)
    meta_36 = {str(i): data["meta"][str(i)] for i in range(bench_k_eval) if str(i) in data["meta"]}
    blocked_36 = identify_blocked_by_data_classes(
        metadata=meta_36,
        per_class_obs=cm_te_f0["per_class"],
        per_class_pov=cm_te_pov["per_class"],
        min_signers_required=3,
        target_accuracy_pct=95.0,
    )
    generalization_diag = {
        "train_loss": m_tr_36["loss"],
        "val_loss": m_va_36["loss"],
        "test_loss": m_te_36["loss"],
        "train_ece": m_tr_36["ece"],
        "val_ece": m_va_36["ece"],
        "test_ece": m_te_36["ece"],
        "train_top1_bench36": m_tr_36["top1_accuracy"],
        "val_top1_bench36": m_va_36["top1_accuracy"],
        "test_top1_bench36": m_te_36["top1_accuracy"],
        "train_val_acc_gap_pp": round(float(m_tr_36["top1_accuracy"] - m_va_36["top1_accuracy"]), 2),
        "train_test_acc_gap_pp": round(float(m_tr_36["top1_accuracy"] - m_te_36["top1_accuracy"]), 2),
        "top5_confused_pairs_test_front0": cm_te_f0["top_confused_pairs"][:5],
        "top5_confused_pairs_test_pov45": cm_te_pov["top_confused_pairs"][:5],
        "blocked_by_data_summary": {
            "strict_lt3_signer_count": blocked_36["strict_lt3_signer_count"],
            "blocked_by_data_count": blocked_36["blocked_by_data_count"],
            "strict_lt3_signer_classes": blocked_36["strict_lt3_signer_classes"],
        },
    }

    # Open-Vocab unseen-viewpoint & 5-20% variance stress check across ALL classes (0°, ±10°, ±20°, ±30°, POV45)
    rng_ov = np.random.default_rng(777)
    ov_var_seqs = np.stack(
        [apply_user_pose_variance_162(x_tr[i], rng_ov, variance_level=0.14, max_yaw_deg=20.0, max_pitch_deg=12.0, max_roll_deg=8.0) for i in range(len(x_tr))],
        axis=0,
    )
    ov_static_seqs = np.stack([extract_peak_static_hold(x_tr[i]) for i in range(len(x_tr))], axis=0)
    ov_stress_views: Dict[str, np.ndarray] = {"front_0_clean": x_tr}
    for vk in ("yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45"):
        if vk in angle_bank:
            ov_stress_views[vk] = angle_bank[vk]
    ov_stress_views["user_variance_14pct_pm20deg"] = ov_var_seqs
    ov_stress_views["static_pose_only"] = ov_static_seqs

    open350_stress: Dict[str, Any] = {}
    ref_ov_preds: Optional[np.ndarray] = None
    for vname, seqs in ov_stress_views.items():
        l350, emb350 = _onnx_predict_dual(int8_path, seqs)
        p_ov = np.argmax(l350, axis=1)
        if vname == "front_0_clean":
            ref_ov_preds = p_ov
        agree_ov = float(np.mean(p_ov == ref_ov_preds) * 100.0) if ref_ov_preds is not None else 100.0
        m_log = _compute_metrics_from_logits(l350, y_tr)
        proto_cos = (emb350 / (np.linalg.norm(emb350, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
        m_pr = _compute_metrics_from_logits(proto_cos * 14.0, y_tr)
        open350_stress[vname] = {
            "logits_350_top1": m_log["top1_accuracy"],
            "logits_350_top5": m_log["top5_accuracy"],
            "proto_350_top1": m_pr["top1_accuracy"],
            "proto_350_top5": m_pr["top5_accuracy"],
            "agreement_vs_front0_pct": round(agree_ov, 2),
            "disagreement_vs_front0_pct": round(100.0 - agree_ov, 2),
        }

    views_used = list(angle_bank.keys())
    if mmap_handle is not None:
        mmap_handle.close()
    del angle_bank, ov_var_seqs, ov_static_seqs
    gc.collect()

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "experiment_name": cfg.experiment_name,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "integrity": data["integrity"],
        "dataset_summary": {
            "num_classes": num_classes,
            "num_coarse_groups": num_coarse,
            "train_samples": int(len(y_tr)),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
        },
        "best_epoch": best_epoch,
        "best_val_snapshot": best_val_snap,
        "calibration": cal_report,
        "artifacts": {
            "checkpoint_path": str(ckpt_path),
            "neural_prototypes_npz": str(proto_npz_path),
            "fp32_onnx": str(fp32_path),
            "int8_onnx": str(int8_path),
            "manifest_json": str(manifest_path),
            "public_compatible_fp32_onnx": pub_bundle["fp32_path"],
            "public_compatible_int8_onnx": pub_bundle["int8_path"],
            "public_compatible_manifest_json": pub_bundle["manifest_path"],
        },
        "onnx_hardware_gate": onnx_bundle,
        "public_compatible_hardware_gate": pub_bundle,
        "cpu_relief_and_mmap_cache": {
            "cpu_relief": cpu_relief_info,
            "mmap_cache_used": mmap_cache_used,
            "mmap_cache_dir": str(mmap_dir) if mmap_dir else None,
            "views_loaded": views_used,
        },
        "generalization_diagnostics": generalization_diag,
        "unseen_signer_val_multi_angle": val_multi_angle,
        "unseen_signer_test_multi_angle": test_multi_angle,
        "open_vocab_350_multi_angle_variance_stress": {
            "protocol": "all_classes_unseen_3d_angle_0_pm10_pm20_pm30_pov45_and_14pct_user_variance_stress",
            **open350_stress,
        },
    }
    summary_path = out_dir / "open_vocab_350_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Train Open-Vocab Multi-Angle SignNetGeo (242–500+ Classes)")
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--experiment-name", type=str, default="open_vocab_350_v1")
    parser.add_argument("--train-npz", type=str, default="data/pipeline/open_vocab/open_vocab_train.npz")
    parser.add_argument("--val-npz", type=str, default="data/pipeline/open_vocab/open_vocab_val.npz")
    parser.add_argument("--test-npz", type=str, default="data/pipeline/open_vocab/open_vocab_test.npz")
    parser.add_argument("--metadata-json", type=str, default="data/pipeline/open_vocab/open_vocab_metadata.json")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/open_vocab_350")
    parser.add_argument("--mmap-cache-dir", type=str, default="")
    parser.add_argument("--epochs", type=int, default=75)
    parser.add_argument("--hidden-dim", type=int, default=96)
    parser.add_argument("--cpu-threads", type=int, default=3)
    args = parser.parse_args(argv)

    cfg = OpenVocabTrainConfig(
        experiment_name=args.experiment_name,
        train_npz=args.train_npz,
        val_npz=args.val_npz,
        test_npz=args.test_npz,
        metadata_json=args.metadata_json,
        output_dir=args.output_dir,
        mmap_cache_dir=args.mmap_cache_dir if args.mmap_cache_dir else None,
        epochs=args.epochs,
        hidden_dim=args.hidden_dim,
        cpu_threads=args.cpu_threads,
    )
    res = run_open_vocab_training(cfg, project_root=Path(args.project_root))
    print(json.dumps(res["onnx_hardware_gate"], ensure_ascii=False, indent=2))
    print("Unseen-signer Val front_0/pov45:", res["unseen_signer_val_multi_angle"]["front_0"], res["unseen_signer_val_multi_angle"]["pov45"])
    print("Unseen-signer Test front_0/pov45:", res["unseen_signer_test_multi_angle"]["front_0"], res["unseen_signer_test_multi_angle"]["pov45"])
    print("Open350 stress user_variance_14pct:", res["open_vocab_350_multi_angle_variance_stress"]["user_variance_14pct_pm20deg"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
