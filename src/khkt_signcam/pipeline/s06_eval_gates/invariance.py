"""
Deterministic adversarial & invariance perturbation generators for Q5 Evaluation:
- Static Pose-Only (peak active hold frame, zero velocity)
- Left-Hand Mirror Invariance
- Scale 0.5x - 2.0x Invariance
- Landmark Noise +-5% and +-8% Robustness
"""

from __future__ import annotations

from typing import Dict, Sequence

import numpy as np

from src.khkt_signcam.data.pov_projection import apply_feature_aware_jitter
from src.khkt_signcam.pipeline.s05_train.dataset import (
    extract_peak_static_hold,
    mirror_sequence_left_right,
    scale_sequence_coords,
)


def make_static_pose_sequences(seqs: np.ndarray) -> np.ndarray:
    """Deterministic peak active-hand hold sequences (zero dynamic velocity)."""
    arr = np.asarray(seqs, dtype=np.float32)
    return np.stack([extract_peak_static_hold(arr[i], rng=None, jitter_std=0.0) for i in range(len(arr))], axis=0)


def make_left_hand_mirrored_sequences(seqs: np.ndarray) -> np.ndarray:
    """Deterministic horizontal left<->right mirror of all sequences."""
    arr = np.asarray(seqs, dtype=np.float32)
    return np.stack([mirror_sequence_left_right(arr[i]) for i in range(len(arr))], axis=0)


def make_scaled_sequences(seqs: np.ndarray, scale: float) -> np.ndarray:
    """Deterministic scale perturbation across 0.5x-2.0x."""
    arr = np.asarray(seqs, dtype=np.float32)
    return np.stack([scale_sequence_coords(arr[i], scale=scale) for i in range(len(arr))], axis=0)


def make_noisy_sequences(seqs: np.ndarray, noise_std: float = 0.05, seed: int = 2026) -> np.ndarray:
    """Deterministic Gaussian landmark noise perturbation (+-5% = 0.05, +-8% = 0.08)."""
    arr = np.asarray(seqs, dtype=np.float32)
    rng = np.random.default_rng(seed)
    out = np.empty_like(arr, dtype=np.float32)
    for i in range(len(arr)):
        out[i] = apply_feature_aware_jitter(
            arr[i],
            rng,
            coord_jitter_std=float(noise_std),
            arm_shift_std=float(noise_std) * 0.5,
            scale_range=(1.0, 1.0),
        )
    return out


def build_q5_perturbation_suite(
    seqs: np.ndarray,
    scales: Sequence[float] = (0.5, 0.75, 1.5, 2.0),
    noise_stds: Sequence[float] = (0.05, 0.08),
    seed: int = 2026,
) -> Dict[str, np.ndarray]:
    """Build the full deterministic Q5 adversarial perturbation suite."""
    suite: Dict[str, np.ndarray] = {
        "static_pose_only": make_static_pose_sequences(seqs),
        "left_hand_mirrored": make_left_hand_mirrored_sequences(seqs),
    }
    for s in scales:
        suite[f"scale_{s:.2f}x"] = make_scaled_sequences(seqs, scale=s)
    for idx, std in enumerate(noise_stds):
        pct = int(round(std * 100))
        suite[f"noise_pm{pct}pct"] = make_noisy_sequences(seqs, noise_std=std, seed=seed + idx * 17)
    return suite
