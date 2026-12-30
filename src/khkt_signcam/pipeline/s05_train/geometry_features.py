"""
Differentiable Geometry & Angle-Aware Feature Extractor for SignNetGeo (ONNX opset 14 safe).

Consumes standard (B, T, 162) observer_162 / pov_162 tensors and extracts:
1. Single-left-hand -> mirrored right-hand canonicalization (handedness invariance).
2. Per-hand palm-scale re-normalization (strict 0.5x-2.0x scale invariance).
3. 15 finger flexion angle cosines per hand (30 total) + 4 finger spread cosines per hand (8).
4. Palm normal unit vector + palm-up orientation vector per hand (12).
5. Recomputed scale-invariant fingertip-to-wrist (10) & thumb-to-tip pinch distances (8).
6. Translation-invariant mean-centered wrist trajectories, arm directions, elbow/elevation angles (18),
   and scale-normalized inter-hand unit direction + ratio (5).
7. Compact normalized handshape coordinates (10 key landmarks x 3 x 2 hands = 60).
8. First-order temporal velocity features + scalar motion energy for Static vs Dynamic gating.

All operations use pure standard tensor ops (no data-dependent control flow) so PyTorch <-> ONNX FP32
parity is exact (<1e-5) and INT8 dynamic quantization preserves cosine similarity >= 0.999.
"""

from __future__ import annotations

from typing import Dict, Tuple

import numpy as np
import torch
import torch.nn as nn

# Joint triplets (a, b, c) for 15 finger flexion angles per hand (angle at vertex b)
FLEXION_TRIPLETS: Tuple[Tuple[int, int, int], ...] = (
    # Thumb
    (0, 1, 2), (1, 2, 3), (2, 3, 4),
    # Index
    (0, 5, 6), (5, 6, 7), (6, 7, 8),
    # Middle
    (0, 9, 10), (9, 10, 11), (10, 11, 12),
    # Ring
    (0, 13, 14), (13, 14, 15), (14, 15, 16),
    # Pinky
    (0, 17, 18), (17, 18, 19), (18, 19, 20),
)

# Adjacent finger vector pairs ((a1, b1), (a2, b2)) for 4 inter-finger spread cosines
SPREAD_PAIRS: Tuple[Tuple[Tuple[int, int], Tuple[int, int]], ...] = (
    ((1, 4), (5, 8)),    # thumb vs index
    ((5, 8), (9, 12)),   # index vs middle
    ((9, 12), (13, 16)), # middle vs ring
    ((13, 16), (17, 20)),# ring vs pinky
)

# 10 salient landmarks per hand (thumb/index/middle/ring/pinky MCP + TIP)
SALIENT_HAND_INDICES: Tuple[int, ...] = (2, 4, 5, 8, 9, 12, 13, 16, 17, 20)
TIP_INDICES: Tuple[int, ...] = (4, 8, 12, 16, 20)
NON_THUMB_TIPS: Tuple[int, ...] = (8, 12, 16, 20)

# Per-hand geometric feature count:
#   15 flexion + 4 spread + 6 palm basis + 5 tip dists + 4 pinch dists + 30 salient coords + 1 presence = 65
HAND_GEO_DIM = 65
# Arm + inter-hand geometric count:
#   2 arms * 11 (pres, centered_wx, centered_wy, wrist_rel_shoulder_xy, upper_unit_xy, lower_unit_xy, elbow_ang, elev_ang) = 22
#   inter-hand (both_pres, unit_dx, unit_dy, unit_dz, norm_dist) = 5
ARM_INTER_DIM = 27
# Static pose-only feature dim per frame: 65 * 2 + 27 = 157
STATIC_GEO_DIM = HAND_GEO_DIM * 2 + ARM_INTER_DIM
# Velocity subset dim:
#   2 arms * 2 (d_wx, d_wy) + 2 hands * (6 palm + 5 tips + 15 flexion) + 3 inter_unit = 59
VELOCITY_GEO_DIM = 59
DYNAMIC_GEO_DIM = STATIC_GEO_DIM + VELOCITY_GEO_DIM  # 216


def _temporal_smooth3(seq: torch.Tensor) -> torch.Tensor:
    """3-tap binomial temporal smoothing [0.25, 0.50, 0.25] (ONNX opset 14 safe, suppresses jitter)."""
    prev_f = torch.cat([seq[:, 0:1, :], seq[:, :-1, :]], dim=1)
    next_f = torch.cat([seq[:, 1:, :], seq[:, -1:, :]], dim=1)
    return 0.25 * prev_f + 0.50 * seq + 0.25 * next_f


def _safe_normalize(v: torch.Tensor, eps: float = 1e-5) -> torch.Tensor:
    norm = torch.sqrt(torch.sum(v * v, dim=-1, keepdim=True) + eps * eps)
    return v / norm


def _cross3(a: torch.Tensor, b: torch.Tensor) -> torch.Tensor:
    """Explicit 3D cross product (100% ONNX opset 14 safe without aten::linalg_cross quirks)."""
    ax, ay, az = a[..., 0], a[..., 1], a[..., 2]
    bx, by, bz = b[..., 0], b[..., 1], b[..., 2]
    cx = ay * bz - az * by
    cy = az * bx - ax * bz
    cz = ax * by - ay * bx
    return torch.stack([cx, cy, cz], dim=-1)


def _cosine_angle(v1: torch.Tensor, v2: torch.Tensor, eps: float = 1e-5) -> torch.Tensor:
    u1 = _safe_normalize(v1, eps=eps)
    u2 = _safe_normalize(v2, eps=eps)
    return torch.clamp(torch.sum(u1 * u2, dim=-1), -1.0, 1.0)


class DifferentiableGeometryExtractor(nn.Module):
    """
    ONNX-exportable module transforming raw (B, T, 162) observer/pov vectors into
    invariant geometric static + dynamic feature streams.
    """

    def __init__(self, canonicalize_single_left: bool = True, eps: float = 1e-5) -> None:
        super().__init__()
        self.canonicalize_single_left = bool(canonicalize_single_left)
        self.eps = float(eps)

        # Pre-register index tensors as buffers so ONNX export is clean & constant-folded
        self.register_buffer("flex_a", torch.tensor([t[0] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("flex_b", torch.tensor([t[1] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("flex_c", torch.tensor([t[2] for t in FLEXION_TRIPLETS], dtype=torch.long))
        self.register_buffer("salient_idx", torch.tensor(SALIENT_HAND_INDICES, dtype=torch.long))
        self.register_buffer("tip_idx", torch.tensor(TIP_INDICES, dtype=torch.long))
        self.register_buffer("non_thumb_tip_idx", torch.tensor(NON_THUMB_TIPS, dtype=torch.long))

    def _canonicalize_hands(self, x: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor, torch.Tensor]:
        """
        Parse arms, hands, and presence flags; optionally mirror single-left-hand frames
        into the canonical right-hand channel so left-handed signers match right-handed templates.
        """
        b_sz, t_len, _ = x.shape
        l_arm = x[:, :, 0:10]
        r_arm = x[:, :, 10:20]
        l_pts = x[:, :, 20:83].reshape(b_sz, t_len, 21, 3)
        l_pres = (x[:, :, 88:89] > 0.5).to(x.dtype)
        r_pts = x[:, :, 89:152].reshape(b_sz, t_len, 21, 3)
        r_pres = (x[:, :, 157:158] > 0.5).to(x.dtype)

        if self.canonicalize_single_left:
            # Frame-level single-left-only mask: shape (B, T, 1)
            single_left = l_pres * (1.0 - r_pres)
            single_left_pts = single_left.unsqueeze(-1)  # (B, T, 1, 1)

            # Mirror left hand X -> -X into right hand slot
            l_pts_mirrored = torch.stack([-l_pts[..., 0], l_pts[..., 1], l_pts[..., 2]], dim=-1)
            r_pts = r_pts * (1.0 - single_left_pts) + l_pts_mirrored * single_left_pts
            r_pres = r_pres * (1.0 - single_left) + l_pres * single_left
            l_pts = l_pts * (1.0 - single_left_pts)
            l_pres = l_pres * (1.0 - single_left)

            # Mirror left arm into right arm slot: x -> 1 - x, dx -> -dx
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

    def _extract_single_hand_geo(self, pts: torch.Tensor, pres: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        """
        Compute scale-invariant hand geometry (65 dims) and compact velocity subset (26 dims:
        6 palm + 5 tips + 15 flexions).
        """
        eps = self.eps
        wrist = pts[:, :, 0:1, :]
        rel = pts - wrist  # (B, T, 21, 3)

        # Re-normalize by palm scale ||p9 - p0|| -> exact 0.5x-2.0x scale invariance
        mcp_mid = rel[:, :, 9:10, :]
        palm_len = torch.sqrt(torch.sum(mcp_mid * mcp_mid, dim=-1, keepdim=True) + eps * eps)
        palm_len = torch.clamp(palm_len, min=1e-4)
        norm_pts = rel / palm_len  # (B, T, 21, 3)

        # 1. 15 Finger flexion angle cosines
        pa = torch.index_select(norm_pts, 2, self.flex_a)
        pb = torch.index_select(norm_pts, 2, self.flex_b)
        pc = torch.index_select(norm_pts, 2, self.flex_c)
        flex_cos = _cosine_angle(pa - pb, pc - pb, eps=eps)  # (B, T, 15)

        # 2. 4 Inter-finger spread cosines
        spreads = []
        for (a1, b1), (a2, b2) in SPREAD_PAIRS:
            v1 = norm_pts[:, :, b1, :] - norm_pts[:, :, a1, :]
            v2 = norm_pts[:, :, b2, :] - norm_pts[:, :, a2, :]
            spreads.append(_cosine_angle(v1, v2, eps=eps))
        spread_cos = torch.stack(spreads, dim=-1)  # (B, T, 4)

        # 3. Palm orientation basis: unit palm normal + unit palm-up (6 dims)
        v_idx = norm_pts[:, :, 5, :]
        v_pnk = norm_pts[:, :, 17, :]
        palm_normal = _safe_normalize(_cross3(v_idx, v_pnk), eps=eps)  # (B, T, 3)
        palm_up = _safe_normalize(norm_pts[:, :, 9, :], eps=eps)        # (B, T, 3)
        palm_basis = torch.cat([palm_normal, palm_up], dim=-1)          # (B, T, 6)

        # 4. Recomputed scale-invariant fingertip-to-wrist distances (5 dims)
        tips = torch.index_select(norm_pts, 2, self.tip_idx)  # (B, T, 5, 3)
        tip_dists = torch.sqrt(torch.sum(tips * tips, dim=-1) + eps * eps)  # (B, T, 5)

        # 5. Thumb-to-fingertip pinch distances (4 dims)
        thumb_tip = norm_pts[:, :, 4:5, :]
        other_tips = torch.index_select(norm_pts, 2, self.non_thumb_tip_idx)
        pinch_diff = other_tips - thumb_tip
        pinch_dists = torch.sqrt(torch.sum(pinch_diff * pinch_diff, dim=-1) + eps * eps)  # (B, T, 4)

        # 6. Salient normalized 3D coordinates (10 * 3 = 30 dims), clamped for stability
        salient = torch.clamp(torch.index_select(norm_pts, 2, self.salient_idx), -3.5, 3.5)
        salient_flat = salient.reshape(pts.shape[0], pts.shape[1], -1)  # (B, T, 30)

        # Mask absent frames cleanly to 0
        geo_body = torch.cat([flex_cos, spread_cos, palm_basis, tip_dists, pinch_dists, salient_flat], dim=-1) * pres
        geo = torch.cat([geo_body, pres], dim=-1)  # (B, T, 65)
        vel_subset = torch.cat([palm_basis, tip_dists, flex_cos], dim=-1) * pres  # (B, T, 26)
        return geo, vel_subset

    def _extract_arm_geo(self, arm: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        """
        Compute scale- & translation-invariant arm features (9 dims) and centered wrist xy (2 dims).
        arm layout: [pres, anchor_x, anchor_y, dx1, dy1, dx2, dy2, total_len, elbow_ang, elev_ang]
        """
        eps = self.eps
        pres = (arm[:, :, 0:1] > 0.5).to(arm.dtype)
        # Reconstruct approximate wrist xy normalized by total arm length for scale invariance
        total = torch.clamp(torch.abs(arm[:, :, 7:8]), min=0.05)
        wx = arm[:, :, 1:2] + (arm[:, :, 3:4] + arm[:, :, 5:6]) * total
        wy = arm[:, :, 2:3] + (arm[:, :, 4:5] + arm[:, :, 6:7]) * total
        wxy = torch.cat([wx, wy], dim=-1)  # (B, T, 2)

        # Mean-center wrist trajectory over active frames, normalized by active arm scale
        denom = torch.clamp(torch.sum(pres, dim=1, keepdim=True), min=1.0)
        mean_wxy = torch.sum(wxy * pres, dim=1, keepdim=True) / denom
        mean_total = torch.clamp(torch.sum(total * pres, dim=1, keepdim=True) / denom, min=0.05)
        centered_wxy = torch.clamp(((wxy - mean_wxy) / mean_total) * pres, -3.0, 3.0)

        # Scale-invariant wrist position relative to shoulder (head vs chin vs chest vs waist signing space)
        # Observer arm vectors satisfy ||u||+||l|| ~ 0.75 (shoulder->elbow->wrist), while POV arm vectors
        # satisfy ||u||+||l|| ~ 0.16 with reversed sign (wrist->elbow->shoulder). Align sign smoothly!
        u_raw = arm[:, :, 3:5]
        l_raw = arm[:, :, 5:7]
        u_len = torch.sqrt(torch.sum(u_raw * u_raw, dim=-1, keepdim=True) + eps * eps)
        l_len = torch.sqrt(torch.sum(l_raw * l_raw, dim=-1, keepdim=True) + eps * eps)
        arm_norm_sum = u_len + l_len
        view_sign = 2.0 * torch.sigmoid(25.0 * (arm_norm_sum - 0.34)) - 1.0
        u_aligned = u_raw * view_sign
        l_aligned = l_raw * view_sign
        wrist_rel_shoulder = torch.clamp(((u_aligned + l_aligned) / torch.clamp(arm_norm_sum, min=1e-4)) * pres, -1.5, 1.5)

        # Unit upper-arm & forearm 2D direction vectors (scale- & view-sign-invariant!)
        upper_vec = _safe_normalize(u_aligned, eps=eps) * pres
        lower_vec = _safe_normalize(l_aligned, eps=eps) * pres
        angles = torch.clamp(arm[:, :, 8:10], 0.0, 1.5) * pres

        arm_geo = torch.cat([pres, centered_wxy, wrist_rel_shoulder, upper_vec, lower_vec, angles], dim=-1)  # (B, T, 11)
        return arm_geo, centered_wxy

    def forward(self, x: torch.Tensor) -> Dict[str, torch.Tensor]:
        l_arm, r_arm, l_pts, l_pres, r_pts, r_pres = self._canonicalize_hands(x)

        l_geo, l_vel_src = self._extract_single_hand_geo(l_pts, l_pres)
        r_geo, r_vel_src = self._extract_single_hand_geo(r_pts, r_pres)
        l_arm_geo, l_wxy = self._extract_arm_geo(l_arm)
        r_arm_geo, r_wxy = self._extract_arm_geo(r_arm)

        # Scale-invariant inter-hand relative geometry (5 dims)
        both_pres = l_pres * r_pres
        inter_raw = x[:, :, 158:161]
        inter_unit = _safe_normalize(inter_raw, eps=self.eps) * both_pres
        inter_dist_raw = torch.sqrt(torch.sum(inter_raw * inter_raw, dim=-1, keepdim=True) + self.eps * self.eps)
        arm_scale = torch.clamp(0.5 * (torch.abs(l_arm[:, :, 7:8]) + torch.abs(r_arm[:, :, 7:8])), min=0.08)
        inter_ratio = torch.clamp((inter_dist_raw / arm_scale) * both_pres, 0.0, 3.0)
        inter_geo = torch.cat([both_pres, inter_unit, inter_ratio], dim=-1)  # (B, T, 5)

        static_raw = torch.cat([l_geo, r_geo, l_arm_geo, r_arm_geo, inter_geo], dim=-1)  # (B, T, 157)
        # Mild temporal denoising preserves static hold frames identically while cutting +-8% jitter variance ~2.7x
        static_feats = _temporal_smooth3(static_raw)

        # Smooth central-difference temporal velocity (59 dims)
        vel_src = _temporal_smooth3(torch.cat([l_wxy, r_wxy, l_vel_src, r_vel_src, inter_unit], dim=-1))  # (B, T, 59)
        vel_prev = torch.cat([vel_src[:, 0:1, :], vel_src[:, :-1, :]], dim=1)
        vel_next = torch.cat([vel_src[:, 1:, :], vel_src[:, -1:, :]], dim=1)
        vel_feats = 0.5 * (vel_next - vel_prev)  # (B, T, 59), exact 0 on static hold sequences!

        dynamic_feats = torch.cat([static_feats, vel_feats], dim=-1)  # (B, T, 216)

        active_mask = torch.clamp(l_pres + r_pres, 0.0, 1.0)  # (B, T, 1)

        # Scalar motion energy per sequence (0.0 for static hold frames, >0 for dynamic signs)
        frame_speed = torch.sqrt(torch.mean(vel_feats * vel_feats, dim=-1, keepdim=True) + 1e-8)
        active_denom = torch.clamp(torch.sum(active_mask, dim=1), min=1.0)
        motion_energy = torch.sum(frame_speed * active_mask, dim=1) / active_denom  # (B, 1)

        return {
            "static_feats": static_feats,
            "dynamic_feats": dynamic_feats,
            "vel_feats": vel_feats,
            "active_mask": active_mask,
            "motion_energy": motion_energy,
        }


def extract_geometry_features_np(
    seqs: np.ndarray,
    canonicalize_single_left: bool = True,
) -> Dict[str, np.ndarray]:
    """Deterministic NumPy wrapper sharing the exact DifferentiableGeometryExtractor math."""
    extractor = DifferentiableGeometryExtractor(canonicalize_single_left=canonicalize_single_left)
    extractor.eval()
    arr = np.asarray(seqs, dtype=np.float32)
    single = arr.ndim == 2
    if single:
        arr = arr[None, :, :]
    with torch.no_grad():
        out = extractor(torch.from_numpy(arr))
    result = {k: v.cpu().numpy().astype(np.float32) for k, v in out.items()}
    if single:
        result = {k: v[0] for k, v in result.items()}
    return result
