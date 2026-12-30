"""
Confidence Calibration (Temperature Scaling) & Weighted Geometry-DTW + ONNX Fusion.

Strict anti-leakage protocol:
- All DTW prototypes come STRICTLY from `train` split (never val/test).
- All calibration temperatures and fusion weights `(w_onnx, dtw_temp, onnx_temp)` are fitted
  STRICTLY on `val` split and frozen before touching `test`.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from .geometry_features import extract_geometry_features_np


def softmax_np(logits: np.ndarray, temperature: float = 1.0) -> np.ndarray:
    t = max(1e-3, float(temperature))
    scaled = np.asarray(logits, dtype=np.float64) / t
    shifted = scaled - np.max(scaled, axis=-1, keepdims=True)
    exp_v = np.exp(shifted)
    return (exp_v / np.maximum(np.sum(exp_v, axis=-1, keepdims=True), 1e-12)).astype(np.float64)


def compute_ece(logits: np.ndarray, labels: np.ndarray, temperature: float = 1.0, n_bins: int = 10) -> float:
    """Expected Calibration Error (lower is better; 0.0 is perfectly calibrated)."""
    probs = softmax_np(logits, temperature=temperature)
    confs = np.max(probs, axis=1)
    preds = np.argmax(probs, axis=1)
    accs = (preds == labels).astype(np.float64)
    n = max(1, len(labels))
    ece = 0.0
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        mask = (confs >= lo) & (confs <= hi if i == n_bins - 1 else confs < hi)
        if np.any(mask):
            ece += (float(np.sum(mask)) / n) * abs(float(np.mean(accs[mask])) - float(np.mean(confs[mask])))
    return round(float(ece), 5)


def cross_entropy_np(logits: np.ndarray, labels: np.ndarray, temperature: float = 1.0) -> float:
    probs = softmax_np(logits, temperature=temperature)
    idx = np.arange(len(labels))
    nll = -np.log(np.clip(probs[idx, labels], 1e-12, 1.0))
    return float(np.mean(nll))


class TemperatureScaler:
    """Scalar temperature calibration fitted strictly on validation logits."""

    def __init__(self, temperature: float = 1.0) -> None:
        self.temperature = max(0.05, float(temperature))

    def fit(self, val_logits: np.ndarray, val_labels: np.ndarray) -> Dict[str, float]:
        before_nll = cross_entropy_np(val_logits, val_labels, temperature=1.0)
        before_ece = compute_ece(val_logits, val_labels, temperature=1.0)

        # Coarse-to-fine deterministic log-grid search (fast, convex in 1D, zero optimizer flakiness)
        coarse_grid = np.geomspace(0.20, 6.0, 80)
        best_t = 1.0
        best_nll = before_nll
        for t in coarse_grid:
            nll = cross_entropy_np(val_logits, val_labels, temperature=float(t))
            if nll < best_nll:
                best_nll = nll
                best_t = float(t)

        fine_grid = np.linspace(max(0.10, best_t * 0.75), best_t * 1.25, 60)
        for t in fine_grid:
            nll = cross_entropy_np(val_logits, val_labels, temperature=float(t))
            if nll < best_nll:
                best_nll = nll
                best_t = float(t)

        self.temperature = float(best_t)
        after_ece = compute_ece(val_logits, val_labels, temperature=self.temperature)
        return {
            "temperature": round(self.temperature, 4),
            "val_nll_before": round(before_nll, 4),
            "val_nll_after": round(best_nll, 4),
            "val_ece_before": before_ece,
            "val_ece_after": after_ece,
        }

    def transform_logits(self, logits: np.ndarray) -> np.ndarray:
        return (np.asarray(logits, dtype=np.float32) / float(self.temperature)).astype(np.float32)

    def predict_proba(self, logits: np.ndarray) -> np.ndarray:
        return softmax_np(logits, temperature=self.temperature).astype(np.float32)


def _banded_dtw_distance(seq_a: np.ndarray, seq_b: np.ndarray, band_ratio: float = 0.25) -> float:
    """
    Sakoe-Chiba banded DTW distance between two L2-normalized feature sequences (T1, D) and (T2, D)
    using cosine distance `1 - dot(a_i, b_j)` per frame.
    """
    t1, t2 = seq_a.shape[0], seq_b.shape[0]
    band = max(2, int(round(max(t1, t2) * band_ratio)))
    # Frame-to-frame cosine distance matrix in [0, 2]
    sim = np.clip(seq_a @ seq_b.T, -1.0, 1.0)
    cost = 1.0 - sim

    inf = 1e9
    dp = np.full((t1 + 1, t2 + 1), inf, dtype=np.float64)
    dp[0, 0] = 0.0
    for i in range(1, t1 + 1):
        j_start = max(1, i - band)
        j_end = min(t2, i + band)
        for j in range(j_start, j_end + 1):
            c = float(cost[i - 1, j - 1])
            dp[i, j] = c + min(dp[i - 1, j], dp[i, j - 1], dp[i - 1, j - 1])
    return float(dp[t1, t2] / max(1, t1 + t2))


def _subsample_and_normalize_geo(seqs: np.ndarray, target_steps: int = 18, canonicalize_single_left: bool = True) -> Tuple[np.ndarray, np.ndarray]:
    """
    Extract geometry features from (N, T, 162), subsample to `target_steps` for fast DTW,
    and return L2-normalized (dynamic_seq, static_summary) arrays.
    """
    g = extract_geometry_features_np(seqs, canonicalize_single_left=canonicalize_single_left)
    dyn = g["dynamic_feats"]    # (N, T, 212)
    stat = g["static_feats"]    # (N, T, 153)
    mask = g["active_mask"]     # (N, T, 1)

    t_len = dyn.shape[1]
    idx = np.linspace(0, t_len - 1, min(target_steps, t_len)).round().astype(np.int64)
    dyn_sub = dyn[:, idx, :].astype(np.float32)
    norms = np.linalg.norm(dyn_sub, axis=-1, keepdims=True) + 1e-6
    dyn_norm = dyn_sub / norms

    # Active-frame mean static signature per sequence for fast static pose cosine matching
    denom = np.maximum(np.sum(mask, axis=1), 1.0)
    stat_mean = np.sum(stat * mask, axis=1) / denom  # (N, 153)
    stat_norm = stat_mean / (np.linalg.norm(stat_mean, axis=-1, keepdims=True) + 1e-6)
    return dyn_norm.astype(np.float32), stat_norm.astype(np.float32)


class GeometryDtwMatcher:
    """
    Train-only geometry-invariant DTW + static cosine prototype matcher.
    Produces per-class similarity logits `(N, num_classes)` without ever touching val/test labels.
    """

    def __init__(
        self,
        num_classes: int,
        target_steps: int = 18,
        band_ratio: float = 0.25,
        static_weight: float = 0.30,
        canonicalize_single_left: bool = True,
    ) -> None:
        self.num_classes = int(num_classes)
        self.target_steps = int(target_steps)
        self.band_ratio = float(band_ratio)
        self.static_weight = float(static_weight)
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self._proto_dyn: Optional[np.ndarray] = None
        self._proto_stat: Optional[np.ndarray] = None
        self._proto_labels: Optional[np.ndarray] = None

    def fit(self, train_seqs: np.ndarray, train_labels: np.ndarray) -> "GeometryDtwMatcher":
        dyn, stat = _subsample_and_normalize_geo(
            train_seqs,
            target_steps=self.target_steps,
            canonicalize_single_left=self.canonicalize_single_left,
        )
        self._proto_dyn = dyn
        self._proto_stat = stat
        self._proto_labels = np.asarray(train_labels, dtype=np.int64)
        return self

    def score_logits(self, seqs: np.ndarray, dtw_scale: float = 12.0) -> np.ndarray:
        """
        Compute negative minimum DTW + static cosine distance per class, scaled into logit space.
        Missing classes in train receive a large negative logit.
        """
        if self._proto_dyn is None or self._proto_stat is None or self._proto_labels is None:
            raise RuntimeError("GeometryDtwMatcher must be fitted on train split before scoring.")

        q_dyn, q_stat = _subsample_and_normalize_geo(
            seqs,
            target_steps=self.target_steps,
            canonicalize_single_left=self.canonicalize_single_left,
        )
        n = len(q_dyn)
        n_proto = len(self._proto_labels)
        class_dists = np.full((n, self.num_classes), 2.0, dtype=np.float64)

        # Static cosine distance matrix: (N, N_proto) in [0, 2]
        stat_dists = 1.0 - np.clip(q_stat @ self._proto_stat.T, -1.0, 1.0)

        for i in range(n):
            for j in range(n_proto):
                c = int(self._proto_labels[j])
                d_dyn = _banded_dtw_distance(q_dyn[i], self._proto_dyn[j], band_ratio=self.band_ratio)
                d_stat = float(stat_dists[i, j])
                d_comb = (1.0 - self.static_weight) * d_dyn + self.static_weight * d_stat
                if d_comb < class_dists[i, c]:
                    class_dists[i, c] = d_comb

        # Convert distance -> similarity logits (higher is closer)
        logits = -float(dtw_scale) * class_dists
        return logits.astype(np.float32)


@dataclass
class FusionParams:
    onnx_weight: float = 0.65
    onnx_temperature: float = 1.0
    dtw_temperature: float = 0.35
    val_top1_before: float = 0.0
    val_top1_after: float = 0.0
    val_top5_before: float = 0.0
    val_top5_after: float = 0.0

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class WeightedDtwOnnxFusion:
    """
    Weighted probability/log-probability fusion of calibrated SignNet ONNX and Geometry-DTW.
    All weights & temperatures are tuned strictly on `val` split.
    """

    def __init__(self, params: Optional[FusionParams] = None) -> None:
        self.params = params or FusionParams()

    def fuse_logits(self, onnx_logits: np.ndarray, dtw_logits: np.ndarray) -> np.ndarray:
        p_onnx = softmax_np(onnx_logits, temperature=self.params.onnx_temperature)
        p_dtw = softmax_np(dtw_logits, temperature=self.params.dtw_temperature)
        w = float(np.clip(self.params.onnx_weight, 0.0, 1.0))
        fused_prob = np.clip(w * p_onnx + (1.0 - w) * p_dtw, 1e-12, 1.0)
        return np.log(fused_prob).astype(np.float32)

    def fit(
        self,
        val_onnx_logits: np.ndarray,
        val_dtw_logits: np.ndarray,
        val_labels: np.ndarray,
    ) -> FusionParams:
        """Grid-search `(onnx_weight, onnx_temperature, dtw_temperature)` strictly on `val`."""
        def _acc_topk(logits: np.ndarray, k: int) -> float:
            k_eff = min(k, logits.shape[1])
            topk = np.argsort(logits, axis=1)[:, ::-1][:, :k_eff]
            hits = sum(1 for i, y in enumerate(val_labels) if int(y) in topk[i])
            return float(hits / max(1, len(val_labels)) * 100.0)

        base_top1 = _acc_topk(val_onnx_logits, 1)
        base_top5 = _acc_topk(val_onnx_logits, 5)

        best_score = -1e9
        best_cfg = (0.7, 1.0, 0.5)
        best_top1 = base_top1
        best_top5 = base_top5

        for w in np.linspace(0.20, 1.0, 17):
            for t_onnx in (0.6, 0.85, 1.0, 1.3, 1.8, 2.5):
                p_onnx = softmax_np(val_onnx_logits, temperature=t_onnx)
                for t_dtw in (0.15, 0.25, 0.4, 0.65, 1.0, 1.5):
                    p_dtw = softmax_np(val_dtw_logits, temperature=t_dtw)
                    fused_p = np.clip(w * p_onnx + (1.0 - w) * p_dtw, 1e-12, 1.0)
                    fused_l = np.log(fused_p)
                    top1 = _acc_topk(fused_l, 1)
                    top5 = _acc_topk(fused_l, 5)
                    nll = float(-np.mean(np.log(fused_p[np.arange(len(val_labels)), val_labels])))
                    # Balance Top-1, Top-5, and well-calibrated NLL strictly on val
                    score = top1 + 0.25 * top5 - 3.0 * nll
                    if score > best_score:
                        best_score = score
                        best_cfg = (float(w), float(t_onnx), float(t_dtw))
                        best_top1 = top1
                        best_top5 = top5

        self.params = FusionParams(
            onnx_weight=round(best_cfg[0], 4),
            onnx_temperature=round(best_cfg[1], 4),
            dtw_temperature=round(best_cfg[2], 4),
            val_top1_before=round(base_top1, 2),
            val_top1_after=round(best_top1, 2),
            val_top5_before=round(base_top5, 2),
            val_top5_after=round(best_top5, 2),
        )
        return self.params
