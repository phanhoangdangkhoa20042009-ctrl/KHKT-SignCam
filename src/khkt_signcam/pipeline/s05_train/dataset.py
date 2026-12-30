"""
Dual-View Observer + POV (30-65 deg) + Static Pose + Invariance Augmentation Dataset.

Strictly operates on `train` sequences ONLY (never val/test). Produces paired
`(primary_view, companion_view, label, is_static_flag)` so training enforces:
1. Observer <-> POV45 view consistency on the exact same sign.
2. Left-hand mirroring invariance (both single-hand and two-hand horizontal mirror).
3. Scale 0.5x-2.0x perturbation invariance on arm lengths and hand coords.
4. Landmark noise robustness (+-1% to +-6.5% Gaussian noise) + 10-20 FPS drops.
5. Static pose-only recognition via peak-frame hold augmentation.
"""

from __future__ import annotations

from typing import Tuple

import numpy as np
import torch
from torch.utils.data import Dataset

from src.khkt_signcam.data.pov_projection import (
    apply_feature_aware_jitter,
    apply_temporal_warp_and_shift,
    convert_observer_seq_to_pov,
    simulate_fps_drop_and_repeat,
)


def mirror_sequence_left_right(seq: np.ndarray) -> np.ndarray:
    """
    Horizontally mirror an observer_162 or pov_162 sequence (T, 162):
    - Swaps Left Arm [0:10] <-> Right Arm [10:20] with x -> 1-x and dx -> -dx.
    - Swaps Left Hand [20:89] <-> Right Hand [89:158] with relative x -> -x.
    - Negates inter-hand dx [158].
    Preserves binary presence flags cleanly.
    """
    out = np.zeros_like(seq, dtype=np.float32)

    def _mirror_arm(arm: np.ndarray) -> np.ndarray:
        m = arm.copy()
        pres = m[:, 0] > 0.5
        if np.any(pres):
            m[pres, 1] = 1.0 - m[pres, 1]
            m[pres, 3] = -m[pres, 3]
            m[pres, 5] = -m[pres, 5]
        return m

    def _mirror_hand(hand: np.ndarray) -> np.ndarray:
        m = hand.copy()
        pres = m[:, 68] > 0.5
        if np.any(pres):
            m[pres, 0:63:3] = -m[pres, 0:63:3]
        return m

    out[:, 0:10] = _mirror_arm(seq[:, 10:20])
    out[:, 10:20] = _mirror_arm(seq[:, 0:10])
    out[:, 20:89] = _mirror_hand(seq[:, 89:158])
    out[:, 89:158] = _mirror_hand(seq[:, 20:89])

    both = (out[:, 88] > 0.5) & (out[:, 157] > 0.5)
    if np.any(both):
        out[both, 158] = -seq[both, 158]
        out[both, 159:162] = seq[both, 159:162]
    return out


def scale_sequence_coords(seq: np.ndarray, scale: float) -> np.ndarray:
    """
    Simulate 0.5x-2.0x camera distance / hand scale variation on a (T, 162) sequence
    while preserving binary presence flags and zeroed absent limbs.
    """
    s = float(scale)
    out = seq.copy().astype(np.float32)

    for arm_off in (0, 10):
        pres = out[:, arm_off] > 0.5
        if np.any(pres):
            # Scale anchor around center (0.5, 0.5) and scale arm total length
            out[pres, arm_off + 1] = np.clip(0.5 + (out[pres, arm_off + 1] - 0.5) * min(s, 1.4), 0.02, 0.98)
            out[pres, arm_off + 2] = np.clip(0.5 + (out[pres, arm_off + 2] - 0.5) * min(s, 1.4), 0.02, 0.98)
            out[pres, arm_off + 7] = np.maximum(0.02, out[pres, arm_off + 7] * s)

    for hand_off in (20, 89):
        pres = out[:, hand_off + 68] > 0.5
        if np.any(pres):
            out[pres, hand_off + 3 : hand_off + 63] *= s
            out[pres, hand_off + 63 : hand_off + 68] *= s

    both = (out[:, 88] > 0.5) & (out[:, 157] > 0.5)
    if np.any(both):
        out[both, 158:162] *= s

    return out


def extract_peak_static_hold(seq: np.ndarray, rng: np.random.Generator | None = None, jitter_std: float = 0.0) -> np.ndarray:
    """
    Convert a dynamic (T, 162) sequence into a pure static pose-only sequence by selecting
    the most informative active-hand nucleus frame (highest hand presence & spread in the
    central 20%-80% window) and repeating it across all T frames.
    """
    t_len = seq.shape[0]
    lh_pres = (seq[:, 88] > 0.5).astype(np.float32)
    rh_pres = (seq[:, 157] > 0.5).astype(np.float32)
    hand_count = lh_pres + rh_pres

    # Score frames by hand count + fingertip extension + central temporal prior
    tip_energy = np.sum(seq[:, 83:88], axis=1) * lh_pres + np.sum(seq[:, 152:157], axis=1) * rh_pres
    t_norm = np.linspace(-1.0, 1.0, t_len, dtype=np.float32)
    center_prior = 1.0 - 0.35 * (t_norm ** 2)
    score = (hand_count * 2.0 + 0.15 * tip_energy) * center_prior

    if np.max(hand_count) > 0:
        # Pick among top-3 frames if rng is given for training diversity, else deterministic argmax
        if rng is not None:
            top_k = np.argsort(score)[-min(5, t_len):]
            best_t = int(rng.choice(top_k))
        else:
            best_t = int(np.argmax(score))
    else:
        best_t = t_len // 2

    held = np.repeat(seq[best_t : best_t + 1], t_len, axis=0).astype(np.float32)
    if rng is not None and jitter_std > 0.0:
        held = apply_feature_aware_jitter(
            held, rng, coord_jitter_std=jitter_std, arm_shift_std=jitter_std * 0.5, scale_range=(0.97, 1.03)
        )
    return held


class DualViewGeoDataset(Dataset):
    """
    Reproducible Dual-View + Invariance training dataset strictly built from train sequences.
    Pre-generates a diverse 30-65 deg POV pool once, then yields paired (primary, companion)
    views each epoch for multi-task dynamic + static + view-consistency learning.
    """

    def __init__(
        self,
        sequences: np.ndarray,
        labels: np.ndarray,
        repeats_per_epoch: int = 10,
        pov_prob: float = 0.45,
        static_hold_prob: float = 0.18,
        left_mirror_prob: float = 0.30,
        scale_aug_range: Tuple[float, float] = (0.55, 1.85),
        noise_std_range: Tuple[float, float] = (0.01, 0.065),
        fps_drop_prob: float = 0.45,
        pitch_range: Tuple[float, float] = (30.0, 65.0),
        pov_pool_per_sample: int = 12,
        seed: int = 42,
    ) -> None:
        self.sequences = sequences.astype(np.float32)
        self.labels = labels.astype(np.int64)
        self.repeats = max(1, int(repeats_per_epoch))
        self.pov_prob = float(pov_prob)
        self.static_hold_prob = float(static_hold_prob)
        self.left_mirror_prob = float(left_mirror_prob)
        self.scale_aug_range = (float(scale_aug_range[0]), float(scale_aug_range[1]))
        self.noise_std_range = (float(noise_std_range[0]), float(noise_std_range[1]))
        self.fps_drop_prob = float(fps_drop_prob)
        self.rng = np.random.default_rng(seed)

        # Class-balanced index buckets so heavily represented shard classes (e.g. n=26)
        # never drown out 1-sample classes during epoch iteration.
        self._unique_classes = sorted(set(int(c) for c in self.labels.tolist()))
        self._class_to_indices = {
            c: np.where(self.labels == c)[0].tolist() for c in self._unique_classes
        }
        self._epoch_len = max(len(self.labels), len(self._unique_classes) * self.repeats)

        n = len(self.labels)
        pool_k = max(2, int(pov_pool_per_sample))
        # Emphasize OV5647 POV45 (35/45/55 deg) within pitch_range
        pitches = np.linspace(pitch_range[0], pitch_range[1], pool_k)
        self.pov_pool = np.empty((n, pool_k, self.sequences.shape[1], self.sequences.shape[2]), dtype=np.float32)
        for i in range(n):
            for k in range(pool_k):
                pitch = float(np.clip(pitches[k] + self.rng.uniform(-2.5, 2.5), pitch_range[0], pitch_range[1]))
                yaw = float(self.rng.uniform(-10.0, 10.0))
                roll = float(self.rng.uniform(-7.0, 7.0))
                cam = (
                    float(self.rng.uniform(0.46, 0.54)),
                    float(self.rng.uniform(0.15, 0.21)),
                    float(self.rng.uniform(-0.15, -0.09)),
                )
                focal = float(self.rng.uniform(1.05, 1.25))
                palm_scale = float(self.rng.uniform(0.078, 0.105))
                self.pov_pool[i, k] = convert_observer_seq_to_pov(
                    self.sequences[i],
                    pitch_deg=pitch,
                    yaw_deg=yaw,
                    roll_deg=roll,
                    cam=cam,
                    focal=focal,
                    palm_scale=palm_scale,
                    ego_mirror=True,
                    auto_mirror_single_left=True,
                )

    def __len__(self) -> int:
        return self._epoch_len

    def _augment_one(self, base_seq: np.ndarray, is_pov: bool) -> np.ndarray:
        x = base_seq.copy()
        if self.rng.random() < self.static_hold_prob:
            x = extract_peak_static_hold(x, rng=self.rng, jitter_std=0.015)
        else:
            if self.rng.random() < 0.75:
                x = apply_temporal_warp_and_shift(x, self.rng, speed_range=(0.75, 1.28), max_shift=3)

        if self.rng.random() < self.left_mirror_prob:
            x = mirror_sequence_left_right(x)

        if self.rng.random() < 0.45:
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
                arm_shift_std=min(0.04, std * 0.7),
                scale_range=(0.92, 1.08),
            )

        if self.rng.random() < self.fps_drop_prob:
            x = simulate_fps_drop_and_repeat(x, self.rng)

        return x.astype(np.float32)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
        # Class-balanced sampling: cycle evenly across all classes, picking randomly within class
        cls_id = self._unique_classes[idx % len(self._unique_classes)]
        rep_idx = idx // len(self._unique_classes)
        bucket = self._class_to_indices[cls_id]
        base_idx = bucket[int(self.rng.integers(0, len(bucket)))] if len(bucket) > 1 else bucket[0]
        lbl = int(self.labels[base_idx])

        obs_base = self.sequences[base_idx]
        pov_k = int(self.rng.integers(0, self.pov_pool.shape[1]))
        pov_base = self.pov_pool[base_idx, pov_k]

        use_pov_primary = (rep_idx % 2 == 1) or (self.rng.random() < self.pov_prob)
        if use_pov_primary:
            x_primary = self._augment_one(pov_base, is_pov=True)
            x_companion = self._augment_one(obs_base, is_pov=False)
        else:
            x_primary = self._augment_one(obs_base, is_pov=False)
            x_companion = self._augment_one(pov_base, is_pov=True)

        return (
            torch.from_numpy(x_primary).float(),
            torch.from_numpy(x_companion).float(),
            torch.tensor(lbl, dtype=torch.long),
        )
