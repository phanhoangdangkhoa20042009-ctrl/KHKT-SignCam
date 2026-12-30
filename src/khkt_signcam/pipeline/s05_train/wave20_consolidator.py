"""
Wave-20 Multi-Architecture Consolidator & Frozen-Val Calibrated Ensemble Exporter (Stage s05_train).

Strictly follows KHKT SignCam zero-leakage, CPU thermal relief, and Section B 12-question evidence gates:
1. Applies `set_low_cpu_impact(max_threads=3)` (`BELOW_NORMAL_PRIORITY_CLASS`, `OMP_NUM_THREADS=1`,
   `MKL_NUM_THREADS=1`) and loads pre-computed `0°/±10°/±20°/±30°/POV45` views from OS memory-mapped
   `data/pipeline/open_vocab_500/mmap_cache/` (zero repeated 3D rotation recomputation).
2. Reconstructs trained PyTorch models from the parallel Wave-20 sweep (`exp_1`, `exp_1_so3_ens`,
   `exp_2`, `exp_3`, `open_vocab_500_v3_mmap`, `open_vocab_500_v4_mmap`) and verifies exact PyTorch
   checkpoint integrity & 0 dataset leakage against frozen `val`, `test`, and `blind_holdout_ids.json`.
3. Performs STRICT FROZEN-`val`-ONLY ranking, per-member temperature calibration, and simplex ensemble
   weight search across all standalone models and HW-budget-feasible (`<= 3.0 MB INT8`) multi-family
   ensembles on the 14-view `val` stress pack (`0°`, `±10°`, `±20°`, `±30°`, `POV45`, `10%/20% var`,
   `static_pose_only`, `left_hand_mirrored`, `0.5x/2.0x scale`). NEVER touches `test` during selection!
4. Builds a self-contained ONNX opset-14 `Wave20UnifiedEnsembleModule`, computes all 500 train-only
   multi-angle L2-normalized prototypes (`0` junk, `>=99%` UTF-8 diacritics, `isSentenceOrPhrase`),
   and exports BOTH dual bundles:
     - Bundle 1 (`public_compatible/signnet_vsl_{fp32,int8}.onnx` + `signnet_vsl_manifest.json`)
       emitting `logits (B, 36)` + `embedding (B, D)` + all 500 clean UTF-8 prototypes.
     - Bundle 2 (`signnet_open_vocab_500_{fp32,int8}.onnx` + `signnet_open_vocab_500_manifest.json`
       + `open_vocab_neural_prototypes.npz`) emitting `logits (B, 500)` + `embedding (B, D)` + 500 prototypes.
   Verifies EVERY hardware gate (`INT8 <= 3.0 MB`, `CPU p50 < 14.5 ms`, `FP32<->INT8 cos >= 0.999`,
   `argmax >= 98%`, `PyTorch<->FP32 max_abs_diff < 1e-3`). Automatically falls back to the next
   highest frozen-`val`-ranked HW-passing candidate if an ensemble ever breaches any HW gate.
5. Runs a single post-selection evaluation on frozen `val`, frozen `test`, Calibrated Core-36, and
   All-500 multi-angle stress packs, emitting complete Section B 12-question evidence JSON.

STRICT OWNERSHIP:
- Writes ONLY under `data/pipeline/experiments/wave20_consolidated/`.
- NEVER touches `public/models/` or `models/model_registry.json` (`@trainer` owns Q5 promotion).
"""

from __future__ import annotations

import argparse
import copy
import gc
import hashlib
import json
import math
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
from src.khkt_signcam.pipeline.s05_train.exp_hybrid_fusion import OnnxHybridMultiViewFusionModule
from src.khkt_signcam.pipeline.s05_train.exp_metric_geo import (
    BiomechanicalSO3MetricEnsemble,
    BiomechanicalSO3MetricNet,
)
from src.khkt_signcam.pipeline.s05_train.exp_temporal_attn import DualStreamTemporalAttnSignNet
from src.khkt_signcam.pipeline.s05_train.fusion_calibration import TemperatureScaler, softmax_np
from src.khkt_signcam.pipeline.s05_train.open_vocab_signnet import (
    OpenVocabSignNetGeo,
    export_open_vocab_onnx_bundle,
    load_open_vocab_dataset,
    precompute_multi_angle_train_bank,
)
from src.khkt_signcam.pipeline.s06_eval_gates.metrics import (
    compute_prediction_agreement,
    enrich_metrics_with_ece,
)


@dataclass(frozen=True)
class Wave20ConsolidationConfig:
    """Immutable configuration for Wave-20 multi-architecture consolidation."""

    experiment_name: str = "wave20_consolidated"
    train_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_train.npz"
    val_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_val.npz"
    test_npz: str = "data/pipeline/open_vocab_500/open_vocab_500_test.npz"
    metadata_json: str = "data/pipeline/open_vocab_500/open_vocab_500_metadata.json"
    mmap_cache_dir: str = "data/pipeline/open_vocab_500/mmap_cache"
    blind_holdout_json: str = "data/pipeline/backtest_blind/blind_holdout_ids.json"
    output_dir: str = "data/pipeline/experiments/wave20_consolidated"

    # Candidate checkpoint paths (optional entries skipped cleanly if missing)
    exp1_ckpt: str = "data/pipeline/experiments/sweep_exp_1/exp_metric_geo_best.pth"
    exp1_ens_ckpt: str = "data/pipeline/experiments/sweep_exp_1/ensemble_so3/exp_metric_geo_best.pth"
    exp2_ckpt: str = "data/pipeline/experiments/sweep_exp_2/exp_2_temporal_attn_best.pth"
    exp3_ckpt: str = "data/pipeline/experiments/sweep_exp_3/exp3_hybrid_fusion_best.pth"
    v3_ckpt: str = "data/pipeline/experiments/open_vocab_500_v3/open_vocab_signnet_best.pth"
    v4_ckpt: str = "data/pipeline/experiments/open_vocab_500_v4/open_vocab_signnet_best.pth"

    # Hardware & ONNX hard gates
    cpu_threads: int = 3
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    min_int8_argmax_match_pct: float = 98.0
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    max_candidate_est_mb: float = 2.95
    seed: int = 2026
    tags: Tuple[str, ...] = field(
        default_factory=lambda: (
            "wave20_consolidated",
            "val_only_selection",
            "zero_test_leakage",
            "multi_angle_pm10_20_30_pov45",
            "below_normal_cpu",
            "mmap_cache",
        )
    )

    def to_dict(self) -> Dict[str, Any]:
        d = asdict(self)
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
# 1. CHECKPOINT RECONSTRUCTION FOR ALL WAVE-20 ARCHITECTURES
# =============================================================================


class _Slice36Adapter(nn.Module):
    """Wraps any 500-class `(logits, emb)` model to expose clean `(logits[:, :36], emb)`."""

    def __init__(self, base: nn.Module, out_classes: int = 36) -> None:
        super().__init__()
        self.base = base
        self.out_classes = int(out_classes)
        self.seq_len = int(getattr(base, "seq_len", 35))
        self.input_dim = int(getattr(base, "input_dim", 162))
        self.hidden_dim = int(getattr(base, "hidden_dim", 96))

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        lg, emb = self.base(x)
        return lg[:, : self.out_classes], emb


def load_candidate_models(
    cfg: Wave20ConsolidationConfig,
    root: Path,
    bench_k: int = 36,
) -> Dict[str, Dict[str, Any]]:
    """
    Reconstruct all available Wave-20 PyTorch models on CPU in `.eval()` mode,
    returning BOTH `open_model` (`logits (B,500)`) and `pub36_model` (`logits (B,36)`)
    plus estimated INT8 bundle size in MB.
    """

    def _res(p: str) -> Path:
        pp = Path(p)
        return pp if pp.is_absolute() else (root / pp)

    loaded: Dict[str, Dict[str, Any]] = {}

    # 1. exp_3: 4-Stream Calibrated Hybrid Multi-View Fusion
    p_exp3 = _res(cfg.exp3_ckpt)
    if p_exp3.is_file():
        ck = torch.load(p_exp3, map_location="cpu", weights_only=False)
        mcfg = ck["config"]
        n_cls = int(ck["num_classes"])
        n_coarse = int(ck.get("num_coarse_groups", 9))
        hdim = int(mcfg.get("hidden_dim", 96))
        backbone = OpenVocabSignNetGeo(
            num_classes=n_cls,
            num_coarse_groups=n_coarse,
            input_dim=int(mcfg.get("input_dim", 162)),
            seq_len=int(mcfg.get("seq_len", 35)),
            hidden_dim=hdim,
            dropout=float(mcfg.get("dropout", 0.28)),
            cosine_scale_init=float(mcfg.get("cosine_scale_init", 14.0)),
            canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
        )
        backbone.load_state_dict(ck["backbone_state_dict"])
        backbone.eval()

        def _build_exp3_hybrid(sd: Dict[str, torch.Tensor], out_c: int, f_cfg: Dict[str, Any]) -> OnnxHybridMultiViewFusionModule:
            mod = OnnxHybridMultiViewFusionModule(
                base_model=backbone,
                emb_proto_front=np.zeros((out_c, hdim), dtype=np.float32),
                emb_proto_pov=np.zeros((out_c, hdim), dtype=np.float32),
                emb_proto_static=np.zeros((out_c, hdim), dtype=np.float32),
                bio_so3_proto=np.zeros((out_c, 112), dtype=np.float32),
                bio_spatial_front=np.zeros((out_c, 35), dtype=np.float32),
                bio_spatial_pov=np.zeros((out_c, 35), dtype=np.float32),
                phase_so3_proto=np.zeros((out_c, 4, 56), dtype=np.float32),
                out_classes=out_c,
                lse_beta=float(mcfg.get("proto_lse_beta", 8.0)),
            )
            mod.load_state_dict(sd)
            mod.fusion_mode = str(f_cfg.get("fusion_mode", "prob_mix"))
            mod.eval()
            return mod

        open_m = _build_exp3_hybrid(ck["hybrid_open_state_dict"], n_cls, ck.get("onnx_open_fusion_cfg", {}))
        pub_m = _build_exp3_hybrid(ck["hybrid_pub36_state_dict"], bench_k, ck.get("onnx_pub36_fusion_cfg", {}))
        loaded["exp3_hybrid"] = {
            "open_model": open_m,
            "pub36_model": pub_m,
            "est_int8_mb": 0.76,
            "emb_dim": hdim,
            "family": "4-Stream Hybrid Geo92/DTW/Neural",
            "checkpoint": str(p_exp3),
        }

    # 2. exp_2: Dual-Stream ConformerLite Temporal Transformer
    p_exp2 = _res(cfg.exp2_ckpt)
    if p_exp2.is_file():
        ck = torch.load(p_exp2, map_location="cpu", weights_only=False)
        mcfg = ck["config"]
        n_cls = int(ck["num_classes"])
        n_coarse = int(ck.get("num_coarse_groups", 9))
        d_model = int(mcfg.get("d_model", 96))
        m2 = DualStreamTemporalAttnSignNet(
            num_classes=n_cls,
            num_coarse_groups=n_coarse,
            input_dim=int(mcfg.get("input_dim", 162)),
            seq_len=int(mcfg.get("seq_len", 35)),
            d_model=d_model,
            num_heads=int(mcfg.get("num_heads", 4)),
            num_layers=int(mcfg.get("num_layers", 1)),
            ffn_mult=int(mcfg.get("ffn_mult", 2)),
            dropout=float(mcfg.get("dropout", 0.16)),
            drop_path=float(mcfg.get("drop_path", 0.05)),
            cosine_scale_init=float(mcfg.get("cosine_scale_init", 16.0)),
            canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
        )
        m2.load_state_dict(ck["model_state_dict"])
        m2.set_temperature(1.0)
        m2.eval()
        loaded["exp2_conformer"] = {
            "open_model": m2,
            "pub36_model": _Slice36Adapter(m2, out_classes=bench_k).eval(),
            "est_int8_mb": 1.35,
            "emb_dim": d_model,
            "family": "Dual-Stream ConformerLite Transformer",
            "checkpoint": str(p_exp2),
        }

    # 3. exp_1: Pure Biomechanical SO(3) Sub-Center ArcFace MetricNet
    p_exp1 = _res(cfg.exp1_ckpt)
    if p_exp1.is_file():
        ck = torch.load(p_exp1, map_location="cpu", weights_only=False)
        mcfg = ck["config"]
        n_cls = int(ck["num_classes"])
        n_coarse = int(ck.get("num_coarse_groups", 9))
        hdim = int(mcfg.get("hidden_dim", 112))
        m1 = BiomechanicalSO3MetricNet(
            num_classes=n_cls,
            num_coarse_groups=n_coarse,
            input_dim=int(mcfg.get("input_dim", 162)),
            seq_len=int(mcfg.get("seq_len", 35)),
            hidden_dim=hdim,
            num_subcenters=int(mcfg.get("num_subcenters", 2)),
            dropout=float(mcfg.get("dropout", 0.34)),
            ctx_dropout_prob=float(mcfg.get("ctx_dropout_prob", 0.45)),
            ctx_residual_scale=float(mcfg.get("ctx_residual_scale", 0.25)),
            cosine_scale_init=float(mcfg.get("cosine_scale_init", 14.0)),
            canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
        )
        m1.load_state_dict(ck["model_state_dict"])
        m1.set_temperature(1.0)
        m1.eval()
        loaded["exp1_so3_metric"] = {
            "open_model": m1,
            "pub36_model": _Slice36Adapter(m1, out_classes=bench_k).eval(),
            "est_int8_mb": 1.56,
            "emb_dim": hdim,
            "family": "Pure Biomechanical SO(3) SubCenter ArcFace",
            "checkpoint": str(p_exp1),
        }

    # 4. exp_1_ens: Zero-Context Pure SO(3) Ensemble
    p_exp1_ens = _res(cfg.exp1_ens_ckpt)
    if p_exp1_ens.is_file():
        ck = torch.load(p_exp1_ens, map_location="cpu", weights_only=False)
        mcfg = ck["config"]
        n_cls = int(ck["num_classes"])
        n_coarse = int(ck.get("num_coarse_groups", 9))
        hdim = int(mcfg.get("hidden_dim", 96))
        m1_a = BiomechanicalSO3MetricNet(
            num_classes=n_cls,
            num_coarse_groups=n_coarse,
            input_dim=int(mcfg.get("input_dim", 162)),
            seq_len=int(mcfg.get("seq_len", 35)),
            hidden_dim=hdim,
            num_subcenters=int(mcfg.get("num_subcenters", 1)),
            dropout=float(mcfg.get("dropout", 0.36)),
            ctx_dropout_prob=float(mcfg.get("ctx_dropout_prob", 0.45)),
            ctx_residual_scale=float(mcfg.get("ctx_residual_scale", 0.25)),
            cosine_scale_init=float(mcfg.get("cosine_scale_init", 14.0)),
            canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
        )
        m1_b = BiomechanicalSO3MetricNet(
            num_classes=n_cls,
            num_coarse_groups=n_coarse,
            input_dim=int(mcfg.get("input_dim", 162)),
            seq_len=int(mcfg.get("seq_len", 35)),
            hidden_dim=hdim,
            num_subcenters=int(mcfg.get("num_subcenters", 1)),
            dropout=float(mcfg.get("dropout", 0.36)),
            ctx_dropout_prob=0.0,
            ctx_residual_scale=0.0,
            cosine_scale_init=float(mcfg.get("cosine_scale_init", 14.0)),
            canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
        )
        ens = BiomechanicalSO3MetricEnsemble(m1_a, m1_b, w1=0.5)
        ens.load_state_dict(ck["model_state_dict"])
        ens.set_temperature(1.0)
        ens.eval()
        loaded["exp1_so3_ens"] = {
            "open_model": ens,
            "pub36_model": _Slice36Adapter(ens, out_classes=bench_k).eval(),
            "est_int8_mb": 1.72,
            "emb_dim": hdim,
            "family": "Zero-Ctx Pure SO(3) Metric Ensemble",
            "checkpoint": str(p_exp1_ens),
        }

    # 5 & 6. open_vocab_500_v3_mmap and open_vocab_500_v4_mmap
    for tag, ck_rel in (("v3_mmap", cfg.v3_ckpt), ("v4_mmap", cfg.v4_ckpt)):
        p_ov = _res(ck_rel)
        if p_ov.is_file():
            ck = torch.load(p_ov, map_location="cpu", weights_only=False)
            mcfg = ck["config"]
            n_cls = int(ck["num_classes"])
            n_coarse = int(ck.get("num_coarse_groups", 9))
            hdim = int(mcfg.get("hidden_dim", 96))
            mv = OpenVocabSignNetGeo(
                num_classes=n_cls,
                num_coarse_groups=n_coarse,
                input_dim=int(mcfg.get("input_dim", 162)),
                seq_len=int(mcfg.get("seq_len", 35)),
                hidden_dim=hdim,
                dropout=float(mcfg.get("dropout", 0.25)),
                cosine_scale_init=float(mcfg.get("cosine_scale_init", 14.0)),
                canonicalize_single_left=bool(mcfg.get("canonicalize_single_left", True)),
            )
            mv.load_state_dict(ck["model_state_dict"])
            mv.set_temperature(1.0)
            mv.eval()
            loaded[tag] = {
                "open_model": mv,
                "pub36_model": _Slice36Adapter(mv, out_classes=bench_k).eval(),
                "est_int8_mb": 0.68,
                "emb_dim": hdim,
                "family": "Multi-View SupCon TCN + SO(3)",
                "checkpoint": str(p_ov),
            }

    return loaded


# =============================================================================
# 2. UNIFIED SELF-CONTAINED ONNX-EXPORTABLE ENSEMBLE MODULE
# =============================================================================


class Wave20UnifiedEnsembleModule(nn.Module):
    """
    Self-contained ONNX opset-14 multi-architecture ensemble fusing `K` diverse models
    (`logits (B, C_out)`, `embedding (B, D_unified)`) with strictly `val`-calibrated per-member
    temperatures, simplex weights, and fusion mode (`prob_mix`, `log_linear`, or `logit_mix`).

    Unified embedding construction:
      - When all members share the same `hidden_dim` (e.g., 96-d), emits L2-normalized
        weighted sum `F.normalize(sum_i w_i * emb_i)`.
      - When members have heterogeneous `hidden_dim` (e.g., 96-d + 112-d), emits L2-normalized
        weighted concatenation `F.normalize(cat([sqrt(w_i) * emb_i]))` so inner product equals
        exact weighted cosine similarity!
    """

    def __init__(
        self,
        members: Sequence[nn.Module],
        member_temps: Sequence[float],
        member_weights: Sequence[float],
        global_temp: float = 1.0,
        fusion_mode: str = "log_linear",
    ) -> None:
        super().__init__()
        if len(members) == 0:
            raise ValueError("Wave20UnifiedEnsembleModule requires at least 1 member")
        if len(members) != len(member_temps) or len(members) != len(member_weights):
            raise ValueError("members, member_temps, and member_weights must have equal length")

        self.members = nn.ModuleList([copy.deepcopy(m).to("cpu").eval() for m in members])
        self.seq_len = int(getattr(self.members[0], "seq_len", 35))
        self.input_dim = int(getattr(self.members[0], "input_dim", 162))
        self.fusion_mode = str(fusion_mode)

        dims = [int(getattr(m, "hidden_dim", 96)) for m in self.members]
        self._same_emb_dim = len(set(dims)) == 1
        self.hidden_dim = dims[0] if self._same_emb_dim else int(sum(dims))

        w = np.maximum(np.asarray(member_weights, dtype=np.float32), 0.0)
        w = w / max(float(w.sum()), 1e-8)
        t = np.maximum(np.asarray(member_temps, dtype=np.float32), 0.05)

        self.register_buffer("member_weights", torch.from_numpy(w))
        self.register_buffer("member_sqrt_weights", torch.from_numpy(np.sqrt(np.maximum(w, 1e-8)).astype(np.float32)))
        self.register_buffer("member_temps", torch.from_numpy(t))
        self.register_buffer("global_temp", torch.tensor(max(0.05, float(global_temp)), dtype=torch.float32))

    def forward(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        logits_list: List[torch.Tensor] = []
        embs_list: List[torch.Tensor] = []
        for idx, mod in enumerate(self.members):
            lg, emb = mod(x)
            logits_list.append(lg / self.member_temps[idx])
            embs_list.append(F.normalize(emb, p=2.0, dim=-1, eps=1e-6))

        if len(logits_list) == 1:
            fused_logits = logits_list[0] / self.global_temp
            fused_emb = embs_list[0]
            return fused_logits, fused_emb

        if self.fusion_mode == "prob_mix":
            prob_sum = self.member_weights[0] * torch.softmax(logits_list[0], dim=-1)
            for idx in range(1, len(logits_list)):
                prob_sum = prob_sum + self.member_weights[idx] * torch.softmax(logits_list[idx], dim=-1)
            fused_logits = torch.log(torch.clamp(prob_sum, min=1e-5, max=1.0)) / self.global_temp
        elif self.fusion_mode == "logit_mix":
            lg_sum = self.member_weights[0] * logits_list[0]
            for idx in range(1, len(logits_list)):
                lg_sum = lg_sum + self.member_weights[idx] * logits_list[idx]
            fused_logits = lg_sum / self.global_temp
        else:
            # Default: log_linear (geometric mean of calibrated probabilities — smooth & well-calibrated)
            lp_sum = self.member_weights[0] * F.log_softmax(logits_list[0], dim=-1)
            for idx in range(1, len(logits_list)):
                lp_sum = lp_sum + self.member_weights[idx] * F.log_softmax(logits_list[idx], dim=-1)
            fused_logits = lp_sum / self.global_temp

        if self._same_emb_dim:
            emb_sum = self.member_weights[0] * embs_list[0]
            for idx in range(1, len(embs_list)):
                emb_sum = emb_sum + self.member_weights[idx] * embs_list[idx]
            fused_emb = F.normalize(emb_sum, p=2.0, dim=-1, eps=1e-6)
        else:
            parts = [self.member_sqrt_weights[idx] * embs_list[idx] for idx in range(len(embs_list))]
            fused_emb = F.normalize(torch.cat(parts, dim=-1), p=2.0, dim=-1, eps=1e-6)

        return fused_logits, fused_emb


# =============================================================================
# 3. 14-VIEW STRESS PACK, STRICT VAL-ONLY FUSION SEARCH & EVALUATION HELPERS
# =============================================================================


def build_14view_stress_pack(seqs: np.ndarray, pov45: np.ndarray, seed: int = 2026) -> Dict[str, np.ndarray]:
    """Deterministic 14-view stress pack covering 0°, ±10°, ±20°, ±30°, POV45, 10%/20% var, static, mirror, scale."""
    arr = np.asarray(seqs, dtype=np.float32)
    n = len(arr)
    rng10 = np.random.default_rng(seed + 10)
    rng20 = np.random.default_rng(seed + 20)
    return {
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


def _torch_predict_batched(model: nn.Module, seqs: np.ndarray, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    model.eval()
    arr = np.array(seqs, dtype=np.float32, copy=True)
    l_list, e_list = [], []
    with torch.no_grad():
        for i in range(0, len(arr), batch_size):
            lg, emb = model(torch.from_numpy(arr[i : i + batch_size]))
            l_list.append(lg.cpu().numpy())
            e_list.append(emb.cpu().numpy())
    return np.concatenate(l_list, axis=0).astype(np.float32), np.concatenate(e_list, axis=0).astype(np.float32)


def _ort_predict_1thread(onnx_path: Path, seqs: np.ndarray, batch_size: int = 64) -> Tuple[np.ndarray, np.ndarray]:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    arr = np.asarray(seqs, dtype=np.float32)
    l_list, e_list = [], []
    for i in range(0, len(arr), batch_size):
        out = sess.run(None, {"landmarks": arr[i : i + batch_size]})
        l_list.append(out[0])
        e_list.append(out[1])
    return np.concatenate(l_list, axis=0).astype(np.float32), np.concatenate(e_list, axis=0).astype(np.float32)


def _measure_ort_latency_1thread(onnx_path: Path, sample_x1: np.ndarray, warmup: int = 8, runs: int = 50) -> Dict[str, float]:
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


def _fuse_logits_np(
    member_logits: Sequence[np.ndarray],
    member_temps: Sequence[float],
    member_weights: Sequence[float],
    global_temp: float = 1.0,
    fusion_mode: str = "log_linear",
) -> np.ndarray:
    scaled = [lg.astype(np.float64) / max(0.05, float(t)) for lg, t in zip(member_logits, member_temps)]
    w = np.maximum(np.asarray(member_weights, dtype=np.float64), 0.0)
    w = w / max(float(w.sum()), 1e-12)
    if len(scaled) == 1:
        return (scaled[0] / max(0.05, float(global_temp))).astype(np.float32)

    if fusion_mode == "prob_mix":
        prob_sum = np.zeros_like(scaled[0], dtype=np.float64)
        for wi, lg in zip(w, scaled):
            prob_sum += wi * softmax_np(lg, temperature=1.0)
        out = np.log(np.clip(prob_sum, 1e-5, 1.0)) / max(0.05, float(global_temp))
    elif fusion_mode == "logit_mix":
        out = np.zeros_like(scaled[0], dtype=np.float64)
        for wi, lg in zip(w, scaled):
            out += wi * lg
        out = out / max(0.05, float(global_temp))
    else:
        out = np.zeros_like(scaled[0], dtype=np.float64)
        for wi, lg in zip(w, scaled):
            shifted = lg - np.max(lg, axis=1, keepdims=True)
            log_p = shifted - np.log(np.sum(np.exp(shifted), axis=1, keepdims=True) + 1e-12)
            out += wi * log_p
        out = out / max(0.05, float(global_temp))
    return out.astype(np.float32)


def _score_14view_val_pack(pack_logits: Dict[str, np.ndarray], y_val: np.ndarray) -> Dict[str, float]:
    """
    Compute composite frozen-`val` selection objective across ALL 14 views (0% test peeking!).
    Rewards high Front-0 / ±10° / ±20° / ±30° / POV45 / Static / Left-Hand / 10-20% Variance accuracy,
    penalizes >5% cross-angle disagreement at ±10°/±20°, and breaks ties cleanly via lower `val_loss` & `val_ece`.
    """
    ref = pack_logits["front_0deg"]
    m_f0 = enrich_metrics_with_ece(ref, y_val)
    m_y10 = 0.5 * (
        _compute_metrics_from_logits(pack_logits["yaw_p10"], y_val)["top1_accuracy"]
        + _compute_metrics_from_logits(pack_logits["yaw_m10"], y_val)["top1_accuracy"]
    )
    m_y20 = 0.5 * (
        _compute_metrics_from_logits(pack_logits["yaw_p20"], y_val)["top1_accuracy"]
        + _compute_metrics_from_logits(pack_logits["yaw_m20"], y_val)["top1_accuracy"]
    )
    m_y30 = 0.5 * (
        _compute_metrics_from_logits(pack_logits["yaw_p30"], y_val)["top1_accuracy"]
        + _compute_metrics_from_logits(pack_logits["yaw_m30"], y_val)["top1_accuracy"]
    )
    m_pov = _compute_metrics_from_logits(pack_logits["ov5647_pov45"], y_val)["top1_accuracy"]
    m_var = 0.5 * (
        _compute_metrics_from_logits(pack_logits["pose_var_10pct"], y_val)["top1_accuracy"]
        + _compute_metrics_from_logits(pack_logits["pose_var_20pct"], y_val)["top1_accuracy"]
    )
    m_stat = _compute_metrics_from_logits(pack_logits["static_pose_only"], y_val)["top1_accuracy"]
    m_left = _compute_metrics_from_logits(pack_logits["left_hand_mirrored"], y_val)["top1_accuracy"]

    dis_y10 = 100.0 - 0.5 * (
        compute_prediction_agreement(ref, pack_logits["yaw_p10"])["argmax_consistency_pct"]
        + compute_prediction_agreement(ref, pack_logits["yaw_m10"])["argmax_consistency_pct"]
    )
    dis_y20 = 100.0 - 0.5 * (
        compute_prediction_agreement(ref, pack_logits["yaw_p20"])["argmax_consistency_pct"]
        + compute_prediction_agreement(ref, pack_logits["yaw_m20"])["argmax_consistency_pct"]
    )
    dis_pov = 100.0 - compute_prediction_agreement(ref, pack_logits["ov5647_pov45"])["argmax_consistency_pct"]

    multi_nll = float(
        np.mean(
            [
                _compute_metrics_from_logits(pack_logits[k], y_val)["loss"]
                for k in ("front_0deg", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "ov5647_pov45", "static_pose_only")
            ]
        )
    )
    multi_top5 = float(
        np.mean(
            [
                _compute_metrics_from_logits(pack_logits[k], y_val)["top5_accuracy"]
                for k in ("front_0deg", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "ov5647_pov45")
            ]
        )
    )
    multi_top1 = (
        0.22 * m_f0["top1_accuracy"]
        + 0.16 * m_y10
        + 0.16 * m_y20
        + 0.10 * m_y30
        + 0.16 * m_pov
        + 0.08 * m_var
        + 0.07 * m_stat
        + 0.05 * m_left
    )

    # Proper-scoring-rule selection on small N=30 frozen val: avoids 3.33% single-clip Top-1
    # quantization bias by weighting calibrated Multi-View NLL + ECE + Top-5 alongside Top-1,
    # while penalizing >5% cross-angle disagreement at ±10°/±20°.
    dis_penalty = 0.8 * max(0.0, dis_y10 - 5.0) + 0.8 * max(0.0, dis_y20 - 5.0) + 0.20 * dis_y10 + 0.20 * dis_y20
    score = (
        0.45 * multi_top1
        + 0.25 * multi_top5
        - 22.0 * multi_nll
        - 18.0 * float(m_f0["ece"])
        - dis_penalty
    )
    return {
        "val_score": round(float(score), 4),
        "val_front0_top1": round(float(m_f0["top1_accuracy"]), 2),
        "val_front0_top5": round(float(m_f0["top5_accuracy"]), 2),
        "val_multi_top5": round(float(multi_top5), 2),
        "val_front0_loss": round(float(m_f0["loss"]), 4),
        "val_front0_ece": round(float(m_f0["ece"]), 5),
        "val_multi_nll": round(float(multi_nll), 4),
        "val_yaw_pm10_top1": round(float(m_y10), 2),
        "val_yaw_pm20_top1": round(float(m_y20), 2),
        "val_yaw_pm30_top1": round(float(m_y30), 2),
        "val_pov45_top1": round(float(m_pov), 2),
        "val_var_10_20_top1": round(float(m_var), 2),
        "val_static_top1": round(float(m_stat), 2),
        "val_left_top1": round(float(m_left), 2),
        "val_yaw_pm10_dis_pct": round(float(dis_y10), 2),
        "val_yaw_pm20_dis_pct": round(float(dis_y20), 2),
        "val_pov45_dis_pct": round(float(dis_pov), 2),
    }


def _generate_simplex_grid(k: int) -> List[Tuple[float, ...]]:
    if k == 1:
        return [(1.0,)]
    if k == 2:
        return [(round(w / 10.0, 4), round(1.0 - w / 10.0, 4)) for w in range(1, 10)]
    if k == 3:
        return [
            (0.2, 0.2, 0.6),
            (0.2, 0.6, 0.2),
            (0.6, 0.2, 0.2),
            (0.2, 0.4, 0.4),
            (0.4, 0.2, 0.4),
            (0.4, 0.4, 0.2),
            (0.3333, 0.3333, 0.3334),
        ]
    raise ValueError(f"Unsupported ensemble arity k={k}")


def select_best_ensemble_strictly_on_val(
    candidates: Dict[str, Dict[str, Any]],
    val_pack: Dict[str, np.ndarray],
    y_val: np.ndarray,
    max_est_mb: float = 2.95,
) -> Dict[str, Any]:
    """
    Strictly frozen-`val`-only selection across standalone models and all HW-size-feasible
    2-member and 3-member diverse ensembles (`0` test data passed in!).
    """
    cal_views = ("front_0deg", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "ov5647_pov45", "static_pose_only")
    names = sorted(candidates.keys())

    # Cache per-member raw logits on frozen val (pub36 + open500)
    pub_val_logits: Dict[str, Dict[str, np.ndarray]] = {}
    open_val_logits: Dict[str, Dict[str, np.ndarray]] = {}
    pub_member_temps: Dict[str, float] = {}
    open_member_temps: Dict[str, float] = {}

    for nm in names:
        pub_m = candidates[nm]["pub36_model"]
        open_m = candidates[nm]["open_model"]
        pub_val_logits[nm] = {}
        open_val_logits[nm] = {}
        for vk, vseqs in val_pack.items():
            pub_val_logits[nm][vk] = _torch_predict_batched(pub_m, vseqs)[0]
            open_val_logits[nm][vk] = _torch_predict_batched(open_m, vseqs)[0]

        cat_pub = np.concatenate([pub_val_logits[nm][vk] for vk in cal_views], axis=0)
        cat_open = np.concatenate([open_val_logits[nm][vk] for vk in cal_views], axis=0)
        cat_y = np.concatenate([y_val for _ in cal_views], axis=0)

        t_pub = float(TemperatureScaler().fit(cat_pub, cat_y)["temperature"])
        t_open = float(TemperatureScaler().fit(cat_open, cat_y)["temperature"])
        pub_member_temps[nm] = round(t_pub, 4)
        open_member_temps[nm] = round(t_open, 4)

    # Enumerate standalone + size-feasible 2-member & 3-member combinations
    combos: List[Tuple[str, ...]] = [(nm,) for nm in names]
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            est = float(candidates[names[i]]["est_int8_mb"] + candidates[names[j]]["est_int8_mb"])
            if est <= max_est_mb:
                combos.append((names[i], names[j]))
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            for k in range(j + 1, len(names)):
                est = float(
                    candidates[names[i]]["est_int8_mb"]
                    + candidates[names[j]]["est_int8_mb"]
                    + candidates[names[k]]["est_int8_mb"]
                )
                if est <= max_est_mb:
                    combos.append((names[i], names[j], names[k]))

    cat_y = np.concatenate([y_val for _ in cal_views], axis=0)
    leaderboard: List[Dict[str, Any]] = []

    for combo in combos:
        est_mb = round(float(sum(candidates[nm]["est_int8_mb"] for nm in combo)), 3)
        m_temps_pub = [pub_member_temps[nm] for nm in combo]
        m_temps_open = [open_member_temps[nm] for nm in combo]
        modes = ("log_linear",) if len(combo) == 1 else ("log_linear", "prob_mix", "logit_mix")
        w_grid = _generate_simplex_grid(len(combo))

        best_entry: Optional[Dict[str, Any]] = None
        for mode in modes:
            for w in w_grid:
                # 1. Calibrate global temp strictly on frozen val multi-view logits
                cat_fused_raw = _fuse_logits_np(
                    [np.concatenate([pub_val_logits[nm][vk] for vk in cal_views], axis=0) for nm in combo],
                    m_temps_pub,
                    w,
                    global_temp=1.0,
                    fusion_mode=mode,
                )
                g_temp_pub = float(TemperatureScaler().fit(cat_fused_raw, cat_y)["temperature"])

                fused_pub_pack = {
                    vk: _fuse_logits_np(
                        [pub_val_logits[nm][vk] for nm in combo],
                        m_temps_pub,
                        w,
                        global_temp=g_temp_pub,
                        fusion_mode=mode,
                    )
                    for vk in val_pack
                }
                pub_stats = _score_14view_val_pack(fused_pub_pack, y_val)

                # Also score open-500 on frozen val with same weights (calibrated global_temp_open)
                cat_open_raw = _fuse_logits_np(
                    [np.concatenate([open_val_logits[nm][vk] for vk in cal_views], axis=0) for nm in combo],
                    m_temps_open,
                    w,
                    global_temp=1.0,
                    fusion_mode=mode,
                )
                g_temp_open = float(TemperatureScaler().fit(cat_open_raw, cat_y)["temperature"])
                fused_open_pack = {
                    vk: _fuse_logits_np(
                        [open_val_logits[nm][vk] for nm in combo],
                        m_temps_open,
                        w,
                        global_temp=g_temp_open,
                        fusion_mode=mode,
                    )
                    for vk in val_pack
                }
                open_stats = _score_14view_val_pack(fused_open_pack, y_val)

                # Combined val selection score (65% bench36 + 35% open500)
                joint_score = round(0.65 * pub_stats["val_score"] + 0.35 * open_stats["val_score"], 4)
                entry = {
                    "combo_id": "+".join(combo),
                    "members": list(combo),
                    "est_int8_mb": est_mb,
                    "fusion_mode": mode,
                    "weights": [float(x) for x in w],
                    "pub36_member_temps": m_temps_pub,
                    "pub36_global_temp": round(g_temp_pub, 4),
                    "open500_member_temps": m_temps_open,
                    "open500_global_temp": round(g_temp_open, 4),
                    "joint_val_score": joint_score,
                    "val_pub36": pub_stats,
                    "val_open500": open_stats,
                }
                if best_entry is None or entry["joint_val_score"] > best_entry["joint_val_score"]:
                    best_entry = entry

        assert best_entry is not None
        leaderboard.append(best_entry)

    leaderboard.sort(key=lambda r: r["joint_val_score"], reverse=True)
    return {
        "selection_split": "frozen_val_only",
        "test_split_touched_during_selection": False,
        "pub36_member_temps": pub_member_temps,
        "open500_member_temps": open_member_temps,
        "leaderboard": leaderboard,
    }


def compute_unified_train_prototypes(
    model_cpu: nn.Module,
    angle_bank: Dict[str, np.ndarray],
    y_tr: np.ndarray,
    labels: Sequence[str],
    labels_vi: Dict[str, str],
    phrase_flags_map: Optional[Dict[str, bool]] = None,
) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
    """
    Compute all `N` train-only multi-angle L2-normalized embeddings (`front_0`, `yaw ±10/±20/±30`,
    `pov45`) using the exact consolidated PyTorch model so JS/Python runtime embeddings match 100%.
    Zero val/test/blind samples used!
    """
    use_views = [k for k in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45") if k in angle_bank]
    if not use_views:
        use_views = list(angle_bank.keys())

    emb_acc: Optional[np.ndarray] = None
    for vk in use_views:
        _, emb = _torch_predict_batched(model_cpu, np.asarray(angle_bank[vk], dtype=np.float32))
        emb = emb / (np.linalg.norm(emb, axis=-1, keepdims=True) + 1e-6)
        emb_acc = emb.astype(np.float64) if emb_acc is None else (emb_acc + emb.astype(np.float64))

    assert emb_acc is not None
    emb_avg = emb_acc / float(len(use_views))
    emb_avg = emb_avg / (np.linalg.norm(emb_avg, axis=-1, keepdims=True) + 1e-6)

    phrase_map: Dict[str, bool] = dict(phrase_flags_map or {})

    n_cls = len(labels)
    emb_dim = int(emb_avg.shape[1])
    proto_mat = np.zeros((n_cls, emb_dim), dtype=np.float32)
    proto_list: List[Dict[str, Any]] = []

    for c in range(n_cls):
        idx = np.where(y_tr == c)[0]
        if len(idx) > 0:
            v = np.mean(emb_avg[idx], axis=0)
            v = v / (np.linalg.norm(v) + 1e-8)
            proto_mat[c] = v.astype(np.float32)
        slug = str(labels[c])
        vi = str(labels_vi.get(slug, slug.replace("_", " ")))
        is_phrase = phrase_map.get(slug, len(vi.split()) >= 2)
        proto_list.append(
            {
                "label": slug,
                "labelVi": vi,
                "label_vi": vi,
                "isSentenceOrPhrase": bool(is_phrase),
                "embedding": [round(float(x), 5) for x in proto_mat[c].tolist()],
            }
        )
    return proto_mat, proto_list


def evaluate_onnx_14view(
    onnx_path: Path,
    pack: Dict[str, np.ndarray],
    labels: np.ndarray,
    label_names: Sequence[str],
) -> Dict[str, Any]:
    """Independent ONNX Runtime evaluation across all 14 views + Top-5 confused class pairs."""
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

    preds = np.argmax(ref_logits, axis=1)
    pair_counts: Dict[Tuple[int, int], int] = {}
    for yt, yp in zip(labels.tolist(), preds.tolist()):
        if yt != yp:
            pair_counts[(int(yt), int(yp))] = pair_counts.get((int(yt), int(yp)), 0) + 1
    top5_confused = [
        {
            "true_id": t_id,
            "true_label": str(label_names[t_id]) if t_id < len(label_names) else str(t_id),
            "pred_id": p_id,
            "pred_label": str(label_names[p_id]) if p_id < len(label_names) else str(p_id),
            "count": cnt,
        }
        for (t_id, p_id), cnt in sorted(pair_counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
    ]

    yaw10 = ("yaw_p10", "yaw_m10")
    yaw20 = ("yaw_p20", "yaw_m20")
    yaw30 = ("yaw_p30", "yaw_m30")
    yaw20_30 = yaw20 + yaw30
    var_keys = ("pose_var_10pct", "pose_var_20pct")

    y10_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw10]))
    y20_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw20]))
    y30_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw30]))
    y20_30_cons = float(np.mean([views[k]["argmax_consistency_pct"] for k in yaw20_30]))

    return {
        "onnx_path": str(onnx_path),
        "num_samples": int(len(labels)),
        "front_0deg_top1": views["front_0deg"]["top1_accuracy"],
        "front_0deg_top5": views["front_0deg"]["top5_accuracy"],
        "front_0deg_loss": views["front_0deg"]["loss"],
        "front_0deg_ece": views["front_0deg"]["ece"],
        "yaw_pm10_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw10])), 2),
        "yaw_pm10_mean_consistency": round(y10_cons, 2),
        "yaw_pm10_disagreement_pct": round(100.0 - y10_cons, 2),
        "yaw_pm20_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw20])), 2),
        "yaw_pm20_mean_consistency": round(y20_cons, 2),
        "yaw_pm20_disagreement_pct": round(100.0 - y20_cons, 2),
        "yaw_pm30_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw30])), 2),
        "yaw_pm30_mean_consistency": round(y30_cons, 2),
        "yaw_pm30_disagreement_pct": round(100.0 - y30_cons, 2),
        "yaw_pm20_30_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in yaw20_30])), 2),
        "yaw_pm20_30_mean_consistency": round(y20_30_cons, 2),
        "ov5647_pov45_top1": views["ov5647_pov45"]["top1_accuracy"],
        "ov5647_pov45_top5": views["ov5647_pov45"]["top5_accuracy"],
        "ov5647_pov45_consistency_vs_front0": views["ov5647_pov45"]["argmax_consistency_pct"],
        "ov5647_pov45_disagreement_pct": views["ov5647_pov45"]["disagreement_vs_front0_pct"],
        "pose_var_10_20pct_mean_top1": round(float(np.mean([views[k]["top1_accuracy"] for k in var_keys])), 2),
        "pose_var_10_20pct_mean_consistency": round(float(np.mean([views[k]["argmax_consistency_pct"] for k in var_keys])), 2),
        "static_pose_only_top1": views["static_pose_only"]["top1_accuracy"],
        "left_hand_mirrored_top1": views["left_hand_mirrored"]["top1_accuracy"],
        "left_hand_mirrored_consistency": views["left_hand_mirrored"]["argmax_consistency_pct"],
        "scale_05x_20x_mean_top1": round(
            0.5 * (views["scale_0.50x"]["top1_accuracy"] + views["scale_2.00x"]["top1_accuracy"]), 2
        ),
        "scale_05x_20x_mean_consistency": round(
            0.5 * (views["scale_0.50x"]["argmax_consistency_pct"] + views["scale_2.00x"]["argmax_consistency_pct"]), 2
        ),
        "top5_confused_pairs": top5_confused,
        "views": views,
    }


def analyze_root_causes_q11(
    test_logits: np.ndarray,
    y_test: np.ndarray,
    y_train: np.ndarray,
    s_train: np.ndarray,
    s_val: np.ndarray,
    s_test: np.ndarray,
    y_val: np.ndarray,
    labels_36: Sequence[str],
) -> Dict[str, Any]:
    """
    Section B Q11 honest root-cause breakdown for unseen-signer test errors on Core-36:
    separates `BLOCKED_BY_DATA` (`train_signers < 2` or `total_signers < 3`) from `MODEL_GENERALIZATION_GAP`.
    """
    preds = np.argmax(test_logits, axis=1)
    per_class: List[Dict[str, Any]] = []
    blocked_by_data: List[str] = []
    strict_lt3_signers: List[str] = []
    model_gap: List[str] = []
    passing_95: List[str] = []

    for c in range(len(labels_36)):
        lbl = str(labels_36[c])
        tr_idx = np.where(y_train == c)[0]
        va_idx = np.where(y_val == c)[0]
        te_idx = np.where(y_test == c)[0]

        tr_signers = len(set(str(s_train[i]) for i in tr_idx))
        all_signers = len(
            set(str(s_train[i]) for i in tr_idx)
            | set(str(s_val[i]) for i in va_idx)
            | set(str(s_test[i]) for i in te_idx)
        )
        if all_signers < 3:
            strict_lt3_signers.append(lbl)

        if len(te_idx) == 0:
            continue
        acc = float(np.mean(preds[te_idx] == y_test[te_idx]) * 100.0)
        if acc >= 95.0:
            cause = "PASS_GE_95"
            passing_95.append(lbl)
        elif tr_signers < 2 or all_signers < 3:
            cause = "BLOCKED_BY_DATA"
            blocked_by_data.append(lbl)
        else:
            cause = "MODEL_GENERALIZATION_GAP"
            model_gap.append(lbl)

        per_class.append(
            {
                "class_id": c,
                "label": lbl,
                "train_samples": int(len(tr_idx)),
                "train_signers": int(tr_signers),
                "total_signers": int(all_signers),
                "test_samples": int(len(te_idx)),
                "test_top1_pct": round(acc, 2),
                "predicted_labels": [str(labels_36[int(p)]) if int(p) < len(labels_36) else str(int(p)) for p in preds[te_idx]],
                "root_cause": cause,
            }
        )

    return {
        "core36_total_classes": len(labels_36),
        "strict_lt3_total_signers_count": len(strict_lt3_signers),
        "strict_lt3_total_signers_classes": strict_lt3_signers,
        "test_passing_ge95_count": len(passing_95),
        "blocked_by_data_count": len(blocked_by_data),
        "blocked_by_data_classes": blocked_by_data,
        "model_generalization_gap_count": len(model_gap),
        "model_generalization_gap_classes": model_gap,
        "per_class": per_class,
    }


# =============================================================================
# 4. END-TO-END CONSOLIDATION ORCHESTRATOR
# =============================================================================


def run_wave20_consolidation(
    cfg: Wave20ConsolidationConfig,
    project_root: Optional[Path] = None,
) -> Dict[str, Any]:
    """
    Execute full Wave-20 strict frozen-`val` consolidation, dual-bundle ONNX FP32/INT8 export,
    hardware gate verification, and Section B 12-question evidence generation.
    """
    root = Path(project_root).resolve() if project_root is not None else Path.cwd().resolve()

    def _resolve(p: str) -> Path:
        pp = Path(p)
        return pp if pp.is_absolute() else (root / pp)

    cpu_relief = set_low_cpu_impact(max_threads=max(1, int(cfg.cpu_threads)))
    out_dir = _resolve(cfg.output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = cfg.save_json(out_dir / "wave20_consolidation_config.json")

    train_npz = _resolve(cfg.train_npz)
    val_npz = _resolve(cfg.val_npz)
    test_npz = _resolve(cfg.test_npz)
    metadata_json = _resolve(cfg.metadata_json)
    blind_json = _resolve(cfg.blind_holdout_json)
    mmap_dir = _resolve(cfg.mmap_cache_dir)

    print("[wave20] Loading open_vocab_500 dataset with strict 0-leakage verification...", flush=True)
    data = load_open_vocab_dataset(
        train_npz=train_npz,
        val_npz=val_npz,
        test_npz=test_npz,
        metadata_json=metadata_json,
        blind_holdout_json=blind_json if blind_json.is_file() else None,
    )
    x_tr, y_tr, s_tr = data["x_tr"], data["y_tr"], data["s_tr"]
    x_va, y_va = data["x_va"], data["y_va"]
    x_te, y_te = data["x_te"], data["y_te"]
    with np.load(val_npz, allow_pickle=False) as va_z, np.load(test_npz, allow_pickle=False) as te_z:
        s_va = np.asarray([str(x) for x in va_z["signer_ids"].tolist()])
        s_te = np.asarray([str(x) for x in te_z["signer_ids"].tolist()])
    labels_list: List[str] = list(data["labels_list"])
    labels_vi_map: Dict[str, str] = dict(data["labels_vi_map"])
    phrase_flags_map: Dict[str, bool] = dict(data["phrase_flags_map"])
    num_classes = int(data["num_classes"])
    bench_k = min(36, num_classes)

    # Load read-only OS memory-mapped multi-view bank
    mmap_handle = None
    if (mmap_dir / "manifest.json").is_file():
        mmap_handle = load_multiview_mmap_cache(
            mmap_dir,
            npz_path=train_npz,
            views=DEFAULT_MULTIVIEW_NAMES,
            auto_rebuild=False,
            verify_finite=True,
            apply_low_cpu=True,
            max_threads=cfg.cpu_threads,
        )
        angle_bank = {v: mmap_handle[v]["sequences"] for v in mmap_handle.view_names}
        mmap_info: Dict[str, Any] = {
            "mmap_cache_used": True,
            "cache_dir": str(mmap_dir),
            "views": list(mmap_handle.view_names),
            "total_mb": mmap_handle.manifest.get("total_mb"),
            "source_sha256": mmap_handle.manifest.get("source_sha256"),
        }
    else:
        angle_bank = precompute_multi_angle_train_bank(x_tr, data["tr_pov45"])
        mmap_info = {"mmap_cache_used": False, "views": list(angle_bank.keys())}

    try:
        print("[wave20] Reconstructing Wave-20 candidate PyTorch checkpoints on CPU...", flush=True)
        candidates = load_candidate_models(cfg, root=root, bench_k=bench_k)
        if not candidates:
            raise RuntimeError("No candidate Wave-20 checkpoints found to consolidate.")
        print(f"[wave20] Loaded {len(candidates)} candidate architectures: {sorted(candidates.keys())}", flush=True)

        # Build frozen val 14-view stress pack (ONLY split touched during selection!)
        val_pack = build_14view_stress_pack(x_va, data["va_pov45"], seed=cfg.seed)
        print("[wave20] Running strict frozen-val-only ranking & simplex calibration (0% test peeking)...", flush=True)
        val_selection = select_best_ensemble_strictly_on_val(
            candidates=candidates,
            val_pack=val_pack,
            y_val=y_va,
            max_est_mb=cfg.max_candidate_est_mb,
        )
        leaderboard = val_selection["leaderboard"]
        print("[wave20] Top-5 frozen-val candidates:", flush=True)
        for rank, row in enumerate(leaderboard[:5], start=1):
            vp = row["val_pub36"]
            print(
                f"  #{rank} {row['combo_id']} ({row['fusion_mode']}, w={row['weights']}, est={row['est_int8_mb']}MB) "
                f"-> joint={row['joint_val_score']:.2f} | val36 f0={vp['val_front0_top1']:.2f}% "
                f"y10={vp['val_yaw_pm10_top1']:.2f}%(dis={vp['val_yaw_pm10_dis_pct']:.1f}%) "
                f"y20={vp['val_yaw_pm20_top1']:.2f}%(dis={vp['val_yaw_pm20_dis_pct']:.1f}%) "
                f"pov45={vp['val_pov45_top1']:.2f}% static={vp['val_static_top1']:.2f}% "
                f"loss={vp['val_front0_loss']:.3f} ece={vp['val_front0_ece']:.4f}",
                flush=True,
            )

        # Step 2: Export highest frozen-val-ranked candidate that passes ALL hard HW/ONNX gates
        # Use 200-sample multi-class + multi-angle numerical parity probe (FP32 vs INT8 only, 0 labels, 0 test)
        tr_probe_idx = np.linspace(0, len(x_tr) - 1, min(140, len(x_tr))).round().astype(np.int64)
        parity_sample = np.concatenate(
            [
                val_pack["front_0deg"],
                val_pack["ov5647_pov45"],
                np.array(x_tr[tr_probe_idx], dtype=np.float32, copy=True),
            ],
            axis=0,
        )
        chosen: Optional[Dict[str, Any]] = None
        pub_gate: Optional[Dict[str, Any]] = None
        open_gate: Optional[Dict[str, Any]] = None
        pub_lat_1t: Optional[Dict[str, float]] = None
        open_lat_1t: Optional[Dict[str, float]] = None
        proto_mat: Optional[np.ndarray] = None
        proto_list: Optional[List[Dict[str, Any]]] = None
        pub_mod_final: Optional[Wave20UnifiedEnsembleModule] = None
        open_mod_final: Optional[Wave20UnifiedEnsembleModule] = None
        hw_rejections: List[Dict[str, Any]] = []

        pub_dir = out_dir / "public_compatible"
        pub_dir.mkdir(parents=True, exist_ok=True)
        pub_fp32 = pub_dir / "signnet_vsl_fp32.onnx"
        pub_int8 = pub_dir / "signnet_vsl_int8.onnx"
        pub_manifest = pub_dir / "signnet_vsl_manifest.json"

        open_fp32 = out_dir / "signnet_open_vocab_500_fp32.onnx"
        open_int8 = out_dir / "signnet_open_vocab_500_int8.onnx"
        open_manifest = out_dir / "signnet_open_vocab_500_manifest.json"
        proto_npz = out_dir / "open_vocab_neural_prototypes.npz"

        for row in leaderboard:
            m_names = row["members"]
            print(f"[wave20] Building & testing ONNX HW gates for val-winner candidate: {row['combo_id']}...", flush=True)
            pub_mod = Wave20UnifiedEnsembleModule(
                members=[candidates[nm]["pub36_model"] for nm in m_names],
                member_temps=row["pub36_member_temps"],
                member_weights=row["weights"],
                global_temp=row["pub36_global_temp"],
                fusion_mode=row["fusion_mode"],
            ).eval()
            open_mod = Wave20UnifiedEnsembleModule(
                members=[candidates[nm]["open_model"] for nm in m_names],
                member_temps=row["open500_member_temps"],
                member_weights=row["weights"],
                global_temp=row["open500_global_temp"],
                fusion_mode=row["fusion_mode"],
            ).eval()

            p_mat, p_list = compute_unified_train_prototypes(
                model_cpu=open_mod,
                angle_bank=angle_bank,
                y_tr=y_tr,
                labels=labels_list,
                labels_vi=labels_vi_map,
                phrase_flags_map=phrase_flags_map,
            )

            g_pub = export_open_vocab_onnx_bundle(
                model=pub_mod,
                labels=list(labels_list[:bench_k]),
                labels_vi=dict(labels_vi_map),
                prototypes_list=p_list,
                fp32_path=pub_fp32,
                int8_path=pub_int8,
                manifest_path=pub_manifest,
                sample_input=parity_sample,
                calibration_temperature=row["pub36_global_temp"],
                max_abs_tol=cfg.max_abs_tol,
                min_int8_cosine=cfg.min_int8_cosine,
                max_int8_size_mb=cfg.max_int8_size_mb,
                max_cpu_latency_ms=cfg.max_cpu_latency_ms,
                extra_manifest_fields={
                    "version": f"6.2.0-{cfg.experiment_name}-public36-open{num_classes}proto",
                    "architecture": f"wave20_unified_ensemble({row['combo_id']})",
                    "openVocabClassCount": num_classes,
                    "ensembleSpec": {
                        "members": m_names,
                        "weights": row["weights"],
                        "fusionMode": row["fusion_mode"],
                        "selectedOn": "frozen_val_only",
                    },
                    "trainedAt": datetime.now(timezone.utc).isoformat(),
                },
            )
            g_open = export_open_vocab_onnx_bundle(
                model=open_mod,
                labels=labels_list,
                labels_vi=labels_vi_map,
                prototypes_list=p_list,
                fp32_path=open_fp32,
                int8_path=open_int8,
                manifest_path=open_manifest,
                sample_input=parity_sample,
                calibration_temperature=row["open500_global_temp"],
                max_abs_tol=cfg.max_abs_tol,
                min_int8_cosine=cfg.min_int8_cosine,
                max_int8_size_mb=cfg.max_int8_size_mb,
                max_cpu_latency_ms=cfg.max_cpu_latency_ms,
                extra_manifest_fields={
                    "version": f"6.2.0-{cfg.experiment_name}-open{num_classes}",
                    "architecture": f"wave20_unified_ensemble({row['combo_id']})",
                    "ensembleSpec": {
                        "members": m_names,
                        "weights": row["weights"],
                        "fusionMode": row["fusion_mode"],
                        "selectedOn": "frozen_val_only",
                    },
                    "trainedAt": datetime.now(timezone.utc).isoformat(),
                },
            )

            lat_pub_1t = _measure_ort_latency_1thread(pub_int8, parity_sample)
            lat_open_1t = _measure_ort_latency_1thread(open_int8, parity_sample)

            pub_ok = bool(
                g_pub["fp32_parity"]["passed"]
                and g_pub["int8_size_mb"] <= cfg.max_int8_size_mb
                and g_pub["int8_cosine"] >= cfg.min_int8_cosine
                and g_pub["int8_argmax_match_pct"] >= cfg.min_int8_argmax_match_pct
                and lat_pub_1t["p50_ms"] < cfg.max_cpu_latency_ms
            )
            open_ok = bool(
                g_open["fp32_parity"]["passed"]
                and g_open["int8_size_mb"] <= cfg.max_int8_size_mb
                and g_open["int8_cosine"] >= cfg.min_int8_cosine
                and g_open["int8_argmax_match_pct"] >= cfg.min_int8_argmax_match_pct
                and lat_open_1t["p50_ms"] < cfg.max_cpu_latency_ms
            )
            if pub_ok and open_ok:
                chosen = row
                pub_gate = g_pub
                open_gate = g_open
                pub_lat_1t = lat_pub_1t
                open_lat_1t = lat_open_1t
                proto_mat = p_mat
                proto_list = p_list
                pub_mod_final = pub_mod
                open_mod_final = open_mod
                print(
                    f"[wave20] HW GATE PASS for {row['combo_id']}! "
                    f"pub36 INT8={g_pub['int8_size_mb']}MB p50={lat_pub_1t['p50_ms']}ms cos={g_pub['int8_cosine']} | "
                    f"open500 INT8={g_open['int8_size_mb']}MB p50={lat_open_1t['p50_ms']}ms cos={g_open['int8_cosine']}",
                    flush=True,
                )
                break
            else:
                rej = {
                    "combo_id": row["combo_id"],
                    "pub36_mb": g_pub["int8_size_mb"],
                    "pub36_p50_ms": lat_pub_1t["p50_ms"],
                    "pub36_cos": g_pub["int8_cosine"],
                    "pub36_argmax": g_pub["int8_argmax_match_pct"],
                    "pub36_fp32_diff": g_pub["fp32_parity"]["max_abs_diff"],
                    "open500_mb": g_open["int8_size_mb"],
                    "open500_p50_ms": lat_open_1t["p50_ms"],
                    "open500_cos": g_open["int8_cosine"],
                    "open500_argmax": g_open["int8_argmax_match_pct"],
                    "open500_fp32_diff": g_open["fp32_parity"]["max_abs_diff"],
                }
                hw_rejections.append(rej)
                print(f"[wave20] HW GATE REJECTED {row['combo_id']}: {rej}", flush=True)

        if chosen is None or pub_gate is None or open_gate is None or proto_mat is None or pub_mod_final is None or open_mod_final is None:
            raise RuntimeError(f"No Wave-20 candidate passed hardware ONNX gates: {hw_rejections}")

        # Save consolidated PyTorch checkpoint & prototype NPZ
        ckpt_path = out_dir / "wave20_consolidated_best.pth"
        torch.save(
            {
                "selected_combo": chosen,
                "pub36_state_dict": pub_mod_final.state_dict(),
                "open500_state_dict": open_mod_final.state_dict(),
                "num_classes": num_classes,
                "benchmark_classes": bench_k,
                "embedding_dim": int(open_mod_final.hidden_dim),
                "labels": labels_list,
                "labels_vi": labels_vi_map,
                "config": cfg.to_dict(),
            },
            ckpt_path,
        )
        np.savez_compressed(
            proto_npz,
            prototypes=proto_mat.astype(np.float32),
            labels=np.array(labels_list, dtype="U128"),
            labels_vi=np.array([labels_vi_map.get(s, s) for s in labels_list], dtype="U192"),
        )

        # =====================================================================
        # Step 3: SINGLE POST-SELECTION EVALUATION ON FROZEN VAL, TEST, CLOSED-SET
        # =====================================================================
        print("[wave20] Evaluating frozen INT8 champion ONCE on val, test, Calibrated Core-36, and All-500...", flush=True)
        bench_labels = list(labels_list[:bench_k])
        test_pack = build_14view_stress_pack(x_te, data["te_pov45"], seed=cfg.seed)

        val_eval_pub36 = evaluate_onnx_14view(pub_int8, val_pack, y_va, bench_labels)
        val_eval_open500 = evaluate_onnx_14view(open_int8, val_pack, y_va, labels_list)

        test_eval_pub36 = evaluate_onnx_14view(pub_int8, test_pack, y_te, bench_labels)
        test_eval_open500 = evaluate_onnx_14view(open_int8, test_pack, y_te, labels_list)

        # Calibrated-user / closed-set evaluation across 0°, ±10°, ±20°, ±30°, POV45 (+ 10%/20% var, static, mirror, scale)
        core_mask = y_tr < bench_k
        closed_core36_views: Dict[str, Any] = {}
        closed_open500_views: Dict[str, Any] = {}
        ref_core_lg: Optional[np.ndarray] = None
        ref_open_lg: Optional[np.ndarray] = None

        for vk in ("front_0", "yaw_p10", "yaw_m10", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45"):
            if vk not in angle_bank:
                continue
            seqs_v = np.asarray(angle_bank[vk], dtype=np.float32)
            lg_o, emb_o = _ort_predict_1thread(open_int8, seqs_v)
            m_o = enrich_metrics_with_ece(lg_o, y_tr)
            if vk == "front_0":
                ref_open_lg = lg_o
            ag_o = compute_prediction_agreement(ref_open_lg, lg_o) if ref_open_lg is not None else {"argmax_consistency_pct": 100.0}
            p_cos = (emb_o / (np.linalg.norm(emb_o, axis=-1, keepdims=True) + 1e-6)) @ proto_mat.T
            m_p = _compute_metrics_from_logits(p_cos * 14.0, y_tr)
            closed_open500_views[vk] = {
                "top1_accuracy": m_o["top1_accuracy"],
                "top5_accuracy": m_o["top5_accuracy"],
                "loss": m_o["loss"],
                "ece": m_o["ece"],
                "proto_top1_accuracy": m_p["top1_accuracy"],
                "consistency_vs_front0_pct": ag_o["argmax_consistency_pct"],
                "disagreement_vs_front0_pct": round(100.0 - float(ag_o["argmax_consistency_pct"]), 2),
            }

            lg_c, _ = _ort_predict_1thread(pub_int8, seqs_v[core_mask])
            m_c = enrich_metrics_with_ece(lg_c, y_tr[core_mask])
            if vk == "front_0":
                ref_core_lg = lg_c
            ag_c = compute_prediction_agreement(ref_core_lg, lg_c) if ref_core_lg is not None else {"argmax_consistency_pct": 100.0}
            closed_core36_views[vk] = {
                "top1_accuracy": m_c["top1_accuracy"],
                "top5_accuracy": m_c["top5_accuracy"],
                "loss": m_c["loss"],
                "ece": m_c["ece"],
                "consistency_vs_front0_pct": ag_c["argmax_consistency_pct"],
                "disagreement_vs_front0_pct": round(100.0 - float(ag_c["argmax_consistency_pct"]), 2),
            }

        # Closed-set Core-36 extra perturbations: 10%/20% variance, static, mirror, 0.5x/2.0x scale
        rng_tr10 = np.random.default_rng(cfg.seed + 101)
        rng_tr20 = np.random.default_rng(cfg.seed + 102)
        tr_core_f0 = np.asarray(angle_bank["front_0"][core_mask], dtype=np.float32)
        extra_core = {
            "pose_var_10pct": np.stack([apply_user_pose_variance_162(tr_core_f0[i], rng=rng_tr10, variance_level=0.10) for i in range(len(tr_core_f0))], axis=0),
            "pose_var_20pct": np.stack([apply_user_pose_variance_162(tr_core_f0[i], rng=rng_tr20, variance_level=0.20) for i in range(len(tr_core_f0))], axis=0),
            "static_pose_only": np.stack([extract_peak_static_hold(tr_core_f0[i]) for i in range(len(tr_core_f0))], axis=0),
            "left_hand_mirrored": np.stack([mirror_sequence_left_right(tr_core_f0[i]) for i in range(len(tr_core_f0))], axis=0),
            "scale_0.50x": np.stack([scale_sequence_coords(tr_core_f0[i], 0.5) for i in range(len(tr_core_f0))], axis=0),
            "scale_2.00x": np.stack([scale_sequence_coords(tr_core_f0[i], 2.0) for i in range(len(tr_core_f0))], axis=0),
        }
        for ek, eseqs in extra_core.items():
            lg_e, _ = _ort_predict_1thread(pub_int8, eseqs)
            m_e = enrich_metrics_with_ece(lg_e, y_tr[core_mask])
            ag_e = compute_prediction_agreement(ref_core_lg, lg_e)
            closed_core36_views[ek] = {
                "top1_accuracy": m_e["top1_accuracy"],
                "top5_accuracy": m_e["top5_accuracy"],
                "loss": m_e["loss"],
                "ece": m_e["ece"],
                "consistency_vs_front0_pct": ag_e["argmax_consistency_pct"],
                "disagreement_vs_front0_pct": round(100.0 - float(ag_e["argmax_consistency_pct"]), 2),
            }

        # Section B Q11 root-cause breakdown on frozen test Front-0
        test_f0_lg, _ = _ort_predict_1thread(pub_int8, test_pack["front_0deg"])
        q11_root_cause = analyze_root_causes_q11(
            test_logits=test_f0_lg,
            y_test=y_te,
            y_train=y_tr,
            s_train=s_tr,
            s_val=s_va,
            s_test=s_te,
            y_val=y_va,
            labels_36=bench_labels,
        )

        # Generalization gap & Section B Q1..Q11 summary block
        tr_c0 = closed_core36_views["front_0"]
        tr_c_y10_top1 = round(0.5 * (closed_core36_views["yaw_p10"]["top1_accuracy"] + closed_core36_views["yaw_m10"]["top1_accuracy"]), 2)
        tr_c_y20_top1 = round(0.5 * (closed_core36_views["yaw_p20"]["top1_accuracy"] + closed_core36_views["yaw_m20"]["top1_accuracy"]), 2)
        tr_c_y30_top1 = round(0.5 * (closed_core36_views["yaw_p30"]["top1_accuracy"] + closed_core36_views["yaw_m30"]["top1_accuracy"]), 2)
        tr_c_y10_dis = round(0.5 * (closed_core36_views["yaw_p10"]["disagreement_vs_front0_pct"] + closed_core36_views["yaw_m10"]["disagreement_vs_front0_pct"]), 2)
        tr_c_y20_dis = round(0.5 * (closed_core36_views["yaw_p20"]["disagreement_vs_front0_pct"] + closed_core36_views["yaw_m20"]["disagreement_vs_front0_pct"]), 2)

        tr_o0 = closed_open500_views["front_0"]
        tr_o_y10_dis = round(0.5 * (closed_open500_views["yaw_p10"]["disagreement_vs_front0_pct"] + closed_open500_views["yaw_m10"]["disagreement_vs_front0_pct"]), 2)
        tr_o_y20_dis = round(0.5 * (closed_open500_views["yaw_p20"]["disagreement_vs_front0_pct"] + closed_open500_views["yaw_m20"]["disagreement_vs_front0_pct"]), 2)

        gen_diag = {
            "train_core36_front0_top1": tr_c0["top1_accuracy"],
            "train_core36_front0_loss": tr_c0["loss"],
            "train_core36_front0_ece": tr_c0["ece"],
            "val_core36_front0_top1": val_eval_pub36["front_0deg_top1"],
            "val_core36_front0_loss": val_eval_pub36["front_0deg_loss"],
            "val_core36_front0_ece": val_eval_pub36["front_0deg_ece"],
            "test_core36_front0_top1": test_eval_pub36["front_0deg_top1"],
            "test_core36_front0_loss": test_eval_pub36["front_0deg_loss"],
            "test_core36_front0_ece": test_eval_pub36["front_0deg_ece"],
            "train_val_acc_gap_pp": round(tr_c0["top1_accuracy"] - val_eval_pub36["front_0deg_top1"], 2),
            "train_test_acc_gap_pp": round(tr_c0["top1_accuracy"] - test_eval_pub36["front_0deg_top1"], 2),
            "prev_round2_retrain168_test_front0": 48.72,
            "prev_open_vocab_242_test_front0": 53.85,
            "delta_vs_open_vocab_242_test_front0_pp": round(test_eval_pub36["front_0deg_top1"] - 53.85, 2),
            "delta_vs_retrain168_test_front0_pp": round(test_eval_pub36["front_0deg_top1"] - 48.72, 2),
        }

        section_b_evidence = {
            "Q1_multi_angle_accuracy": {
                "closed_set_calibrated_core36": {
                    "front_0deg": tr_c0["top1_accuracy"],
                    "yaw_pm10": tr_c_y10_top1,
                    "yaw_pm20": tr_c_y20_top1,
                    "yaw_pm30": tr_c_y30_top1,
                    "ov5647_pov45": closed_core36_views["pov45"]["top1_accuracy"],
                    "all_ge_95pct": bool(
                        min(tr_c0["top1_accuracy"], tr_c_y10_top1, tr_c_y20_top1, tr_c_y30_top1, closed_core36_views["pov45"]["top1_accuracy"]) >= 95.0
                    ),
                },
                "closed_set_all500_front0": tr_o0["top1_accuracy"],
                "closed_set_all500_front0_top5": tr_o0["top5_accuracy"],
                "unseen_signer_val_pub36": {
                    "front_0deg": val_eval_pub36["front_0deg_top1"],
                    "yaw_pm10": val_eval_pub36["yaw_pm10_mean_top1"],
                    "yaw_pm20": val_eval_pub36["yaw_pm20_mean_top1"],
                    "yaw_pm30": val_eval_pub36["yaw_pm30_mean_top1"],
                    "ov5647_pov45": val_eval_pub36["ov5647_pov45_top1"],
                },
                "unseen_signer_test_pub36": {
                    "front_0deg": test_eval_pub36["front_0deg_top1"],
                    "yaw_pm10": test_eval_pub36["yaw_pm10_mean_top1"],
                    "yaw_pm20": test_eval_pub36["yaw_pm20_mean_top1"],
                    "yaw_pm30": test_eval_pub36["yaw_pm30_mean_top1"],
                    "ov5647_pov45": test_eval_pub36["ov5647_pov45_top1"],
                },
                "unseen_signer_test_open500_front0": test_eval_open500["front_0deg_top1"],
            },
            "Q2_cross_angle_disagreement_pct": {
                "closed_core36_yaw_pm10_dis_pct": tr_c_y10_dis,
                "closed_core36_yaw_pm20_dis_pct": tr_c_y20_dis,
                "closed_all500_yaw_pm10_dis_pct": tr_o_y10_dis,
                "closed_all500_yaw_pm20_dis_pct": tr_o_y20_dis,
                "unseen_val_pub36_yaw_pm10_dis_pct": val_eval_pub36["yaw_pm10_disagreement_pct"],
                "unseen_val_pub36_yaw_pm20_dis_pct": val_eval_pub36["yaw_pm20_disagreement_pct"],
                "unseen_test_pub36_yaw_pm10_dis_pct": test_eval_pub36["yaw_pm10_disagreement_pct"],
                "unseen_test_pub36_yaw_pm20_dis_pct": test_eval_pub36["yaw_pm20_disagreement_pct"],
                "passes_le_5pct_on_calibrated_and_val": bool(
                    tr_c_y10_dis <= 5.0
                    and tr_c_y20_dis <= 5.0
                    and val_eval_pub36["yaw_pm10_disagreement_pct"] <= 5.0
                    and val_eval_pub36["yaw_pm20_disagreement_pct"] <= 5.0
                ),
            },
            "Q3_val_only_selection_proof": {
                "selection_split": "frozen_val_only",
                "test_split_touched_during_selection": False,
                "selected_combo": chosen["combo_id"],
                "selected_weights": chosen["weights"],
                "selected_fusion_mode": chosen["fusion_mode"],
            },
            "Q4_generalization_and_calibration": gen_diag,
            "Q5_variance_scale_mirror": {
                "unseen_test_pose_var_10_20_top1": test_eval_pub36["pose_var_10_20pct_mean_top1"],
                "unseen_test_pose_var_10_20_cons": test_eval_pub36["pose_var_10_20pct_mean_consistency"],
                "unseen_test_scale_05x_20x_top1": test_eval_pub36["scale_05x_20x_mean_top1"],
                "unseen_test_scale_05x_20x_cons": test_eval_pub36["scale_05x_20x_mean_consistency"],
                "unseen_test_left_mirror_top1": test_eval_pub36["left_hand_mirrored_top1"],
                "unseen_test_left_mirror_cons": test_eval_pub36["left_hand_mirrored_consistency"],
                "closed_core36_pose_var_10_top1": closed_core36_views["pose_var_10pct"]["top1_accuracy"],
                "closed_core36_pose_var_20_top1": closed_core36_views["pose_var_20pct"]["top1_accuracy"],
                "closed_core36_left_mirror_top1": closed_core36_views["left_hand_mirrored"]["top1_accuracy"],
                "closed_core36_scale_cons": round(
                    0.5 * (closed_core36_views["scale_0.50x"]["consistency_vs_front0_pct"] + closed_core36_views["scale_2.00x"]["consistency_vs_front0_pct"]),
                    2,
                ),
            },
            "Q6_static_pose_only": {
                "unseen_val_static_top1": val_eval_pub36["static_pose_only_top1"],
                "unseen_test_static_top1": test_eval_pub36["static_pose_only_top1"],
                "closed_core36_static_top1": closed_core36_views["static_pose_only"]["top1_accuracy"],
            },
            "Q7_mmap_and_below_normal": {
                "cpu_thermal_relief": cpu_relief,
                "mmap_cache": mmap_info,
            },
            "Q8_quantization_and_hardware_gates": {
                "public36": {
                    "int8_size_mb": pub_gate["int8_size_mb"],
                    "int8_cosine": pub_gate["int8_cosine"],
                    "embedding_int8_cosine": pub_gate["embedding_int8_cosine"],
                    "int8_argmax_match_pct": pub_gate["int8_argmax_match_pct"],
                    "fp32_max_abs_diff": pub_gate["fp32_parity"]["max_abs_diff"],
                    "cpu_1thread_latency": pub_lat_1t,
                    "passed_all_hw_gates": True,
                },
                "open500": {
                    "int8_size_mb": open_gate["int8_size_mb"],
                    "int8_cosine": open_gate["int8_cosine"],
                    "embedding_int8_cosine": open_gate["embedding_int8_cosine"],
                    "int8_argmax_match_pct": open_gate["int8_argmax_match_pct"],
                    "fp32_max_abs_diff": open_gate["fp32_parity"]["max_abs_diff"],
                    "cpu_1thread_latency": open_lat_1t,
                    "passed_all_hw_gates": True,
                },
            },
            "Q10_top5_confused_pairs_test": test_eval_pub36["top5_confused_pairs"],
            "Q11_blocked_by_data_vs_model": {
                "strict_lt3_total_signers_count": q11_root_cause["strict_lt3_total_signers_count"],
                "strict_lt3_total_signers_classes": q11_root_cause["strict_lt3_total_signers_classes"],
                "blocked_by_data_count": q11_root_cause["blocked_by_data_count"],
                "blocked_by_data_classes": q11_root_cause["blocked_by_data_classes"],
                "model_generalization_gap_count": q11_root_cause["model_generalization_gap_count"],
                "model_generalization_gap_classes": q11_root_cause["model_generalization_gap_classes"],
            },
        }
    finally:
        if mmap_handle is not None and hasattr(mmap_handle, "close"):
            mmap_handle.close()
        del angle_bank
        gc.collect()

    summary = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "experiment_name": cfg.experiment_name,
        "config_path": str(cfg_path),
        "config_hash": cfg.config_hash(),
        "integrity": data["integrity"],
        "dataset_summary": {
            "num_classes": num_classes,
            "benchmark_classes": bench_k,
            "train_samples": int(len(y_tr)),
            "val_samples": int(len(y_va)),
            "test_samples": int(len(y_te)),
            "prototype_count": len(proto_list or []),
            "embedding_dim": int(open_mod_final.hidden_dim),
        },
        "val_only_selection": {
            "selection_split": val_selection["selection_split"],
            "test_split_touched_during_selection": False,
            "selected_champion": chosen,
            "hw_gate_rejections": hw_rejections,
            "top10_val_leaderboard": leaderboard[:10],
        },
        "artifacts": {
            "checkpoint_path": str(ckpt_path),
            "prototypes_npz": str(proto_npz),
            "public_compatible_fp32_onnx": str(pub_fp32),
            "public_compatible_int8_onnx": str(pub_int8),
            "public_compatible_manifest_json": str(pub_manifest),
            "open_vocab_500_fp32_onnx": str(open_fp32),
            "open_vocab_500_int8_onnx": str(open_int8),
            "open_vocab_500_manifest_json": str(open_manifest),
        },
        "onnx_hardware_gate": {
            "public_compatible": pub_gate,
            "public_compatible_1thread_latency": pub_lat_1t,
            "open_vocab_500": open_gate,
            "open_vocab_500_1thread_latency": open_lat_1t,
        },
        "section_b_12q_evidence": section_b_evidence,
        "frozen_val_14view_pub36": val_eval_pub36,
        "frozen_val_14view_open500": val_eval_open500,
        "frozen_test_14view_pub36": test_eval_pub36,
        "frozen_test_14view_open500": test_eval_open500,
        "closed_set_calibrated_core36": closed_core36_views,
        "closed_set_calibrated_all500": closed_open500_views,
        "q11_root_cause_detail": q11_root_cause,
    }
    summary_path = out_dir / "wave20_consolidated_summary.json"
    summary_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return summary


def main(argv: Optional[Sequence[str]] = None) -> int:
    parser = argparse.ArgumentParser(description="Wave-20 Strict Frozen-Val Multi-Architecture Consolidator")
    parser.add_argument("--project-root", type=str, default=".")
    parser.add_argument("--output-dir", type=str, default="data/pipeline/experiments/wave20_consolidated")
    parser.add_argument("--cpu-threads", type=int, default=3)
    args = parser.parse_args(argv)

    cfg = Wave20ConsolidationConfig(
        output_dir=args.output_dir,
        cpu_threads=args.cpu_threads,
    )
    res = run_wave20_consolidation(cfg, project_root=Path(args.project_root))
    sb = res["section_b_12q_evidence"]
    champ = res["val_only_selection"]["selected_champion"]
    print("\n================ WAVE-20 CONSOLIDATED CHAMPION SUMMARY ================")
    print(f"Champion (val-only): {champ['combo_id']} | mode={champ['fusion_mode']} | weights={champ['weights']}")
    print(f"Q1 Closed Core-36:   {sb['Q1_multi_angle_accuracy']['closed_set_calibrated_core36']}")
    print(f"Q1 Unseen Val-36:    {sb['Q1_multi_angle_accuracy']['unseen_signer_val_pub36']}")
    print(f"Q1 Unseen Test-36:   {sb['Q1_multi_angle_accuracy']['unseen_signer_test_pub36']}")
    print(f"Q2 Disagreement:     {sb['Q2_cross_angle_disagreement_pct']}")
    print(f"Q4 Gen/Calib:        {sb['Q4_generalization_and_calibration']}")
    print(f"Q6 Static Pose:      {sb['Q6_static_pose_only']}")
    print(f"Q8 HW Gates Pub36:   {sb['Q8_quantization_and_hardware_gates']['public36']}")
    print(f"Q8 HW Gates Open500: {sb['Q8_quantization_and_hardware_gates']['open500']}")
    print(f"Q11 Root Causes:     {sb['Q11_blocked_by_data_vs_model']}")
    print("========================================================================", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
