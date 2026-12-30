"""
Stage 04 — Adversarial Query Verification Engine (Q1..Q4).

Executes programmatic verification with numeric evidence and PASS/REJECT quarantine:
- Q1: Subtitle <-> frame alignment (hand presence >= 85%, boundary error <= 0.30s, idle trim)
- Q2: Hand extraction & anatomical angle/position fidelity >= 90%
      (0 NaN/Inf, confidence >= 0.70, anatomical ROM bounds, jump/jitter check)
- Q3: Intra-class geometric consistency & inter-class separability
      (flags confusable sign pairs such as xin_chao vs tam_biet, cam_on vs xin_loi)
- Q4: Strict Zero-Leakage (signer_id & video_id disjoint across train/val/test;
      0 overlap HARD FAIL) + honest NEEDS_MORE_SIGNERS flagging for classes with < 3 signers.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np

from src.khkt_signcam.pipeline import GEOMETRY_DIM, OBSERVER_DIM, STATIC_POSE_DIM
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    extract_geometry_from_observer_162,
)

# Canonical confusable VSL sign pairs explicitly monitored in Q3
KNOWN_CONFUSABLE_PAIRS: Tuple[Tuple[str, str], ...] = (
    ("xin_chao", "tam_biet"),
    ("chao_moi_nguoi", "tam_biet"),
    ("cam_on", "xin_loi"),
    ("khong_cho", "khong_nen"),
    ("dung_khong", "phai_khong"),
    ("con_ga", "con_vit"),
    ("con_gau", "con_heo"),
    ("thuong_yeu", "toi_yeu_ban"),
    ("khong_quen", "thoi_quen"),
)

# Anatomical ROM bounds (radians) with MediaPipe 3D estimation margin
FLEXION_MIN_RAD = 0.0
FLEXION_MAX_RAD = 2.75  # ~157.5 deg max anatomical flexion + landmark margin
SPREAD_MIN_RAD = 0.0
SPREAD_MAX_RAD = 2.05   # ~117 deg max inter-finger spread (thumb-index abduction)


@dataclass
class Q1AlignmentResult:
    passed: bool
    hand_presence_ratio: float
    boundary_error_sec: float
    leading_idle_frames: int
    trailing_idle_frames: int
    alignment_source: str
    reasons: List[str] = field(default_factory=list)


@dataclass
class Q2FidelityResult:
    passed: bool
    fidelity_pct: float
    nan_count: int
    inf_count: int
    mean_confidence: float
    rom_compliance_pct: float
    orientation_compliance_pct: float
    jitter_outlier_ratio: float
    max_wrist_jump: float
    reasons: List[str] = field(default_factory=list)


def audit_q1_window(
    seq_162: np.ndarray,
    boundary_error_sec: float = 0.0,
    alignment_source: str = "presegmented_benchmark",
    min_hand_presence: float = 0.85,
    max_boundary_error_sec: float = 0.30,
    max_edge_idle_ratio: float = 0.25,
) -> Q1AlignmentResult:
    """Audit Q1 (subtitle <-> frame alignment & idle talking frame check) on a single window."""
    arr = np.asarray(seq_162, dtype=np.float32)
    reasons: List[str] = []
    if arr.ndim != 2 or arr.shape[0] == 0 or arr.shape[1] != OBSERVER_DIM:
        return Q1AlignmentResult(
            passed=False,
            hand_presence_ratio=0.0,
            boundary_error_sec=float(boundary_error_sec),
            leading_idle_frames=0,
            trailing_idle_frames=0,
            alignment_source=alignment_source,
            reasons=["invalid_shape"],
        )

    T = arr.shape[0]
    hand_present = (arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)
    hand_ratio = float(np.mean(hand_present))

    pres_idxs = np.flatnonzero(hand_present)
    if len(pres_idxs) == 0:
        lead_idle = T
        trail_idle = T
    else:
        lead_idle = int(pres_idxs[0])
        trail_idle = int(T - 1 - pres_idxs[-1])

    if hand_ratio < min_hand_presence:
        reasons.append(f"hand_presence:{hand_ratio:.3f}<{min_hand_presence:.2f}")
    if not math.isfinite(boundary_error_sec) or boundary_error_sec > max_boundary_error_sec:
        reasons.append(f"boundary_error:{boundary_error_sec:.3f}s>{max_boundary_error_sec:.2f}s")
    if (lead_idle / max(1, T)) > max_edge_idle_ratio:
        reasons.append(f"untrimmed_leading_idle:{lead_idle}/{T}")
    if (trail_idle / max(1, T)) > max_edge_idle_ratio:
        reasons.append(f"untrimmed_trailing_idle:{trail_idle}/{T}")

    return Q1AlignmentResult(
        passed=len(reasons) == 0,
        hand_presence_ratio=round(hand_ratio, 4),
        boundary_error_sec=round(float(boundary_error_sec), 4),
        leading_idle_frames=lead_idle,
        trailing_idle_frames=trail_idle,
        alignment_source=alignment_source,
        reasons=reasons,
    )


def audit_q1_alignment_batch(
    sequences_162: np.ndarray,
    boundary_errors_sec: Optional[Sequence[float]] = None,
    alignment_sources: Optional[Sequence[str]] = None,
    min_hand_presence: float = 0.85,
    max_boundary_error_sec: float = 0.30,
) -> Dict[str, Any]:
    """Run Q1 alignment audit across a batch of `(N, T, 162)` sequences."""
    N = int(len(sequences_162))
    results: List[Q1AlignmentResult] = []
    for i in range(N):
        berr = float(boundary_errors_sec[i]) if boundary_errors_sec is not None else 0.0
        src = str(alignment_sources[i]) if alignment_sources is not None else "presegmented_benchmark"
        results.append(
            audit_q1_window(
                sequences_162[i],
                boundary_error_sec=berr,
                alignment_source=src,
                min_hand_presence=min_hand_presence,
                max_boundary_error_sec=max_boundary_error_sec,
            )
        )

    passed_mask = [r.passed for r in results]
    pass_count = sum(1 for p in passed_mask if p)
    hand_ratios = [r.hand_presence_ratio for r in results]
    berrs = [r.boundary_error_sec for r in results]
    reason_counts: Dict[str, int] = defaultdict(int)
    for r in results:
        for rsn in r.reasons:
            reason_counts[rsn.split(":")[0]] += 1

    return {
        "query": "Q1_subtitle_frame_alignment",
        "total_windows": N,
        "passed_windows": pass_count,
        "rejected_windows": N - pass_count,
        "pass_rate_pct": round(100.0 * pass_count / max(1, N), 2),
        "mean_hand_presence_pct": round(float(np.mean(hand_ratios) * 100.0) if hand_ratios else 0.0, 2),
        "min_hand_presence_pct": round(float(np.min(hand_ratios) * 100.0) if hand_ratios else 0.0, 2),
        "max_boundary_error_sec": round(float(np.max(berrs)) if berrs else 0.0, 4),
        "p95_boundary_error_sec": round(float(np.percentile(berrs, 95)) if berrs else 0.0, 4),
        "thresholds": {
            "min_hand_presence_pct": round(min_hand_presence * 100.0, 2),
            "max_boundary_error_sec": max_boundary_error_sec,
        },
        "failure_reason_counts": dict(sorted(reason_counts.items())),
        "per_window_passed": passed_mask,
        "per_window_reasons": [r.reasons for r in results],
    }


def audit_q2_window(
    seq_162: np.ndarray,
    geom_92: Optional[np.ndarray] = None,
    min_confidence: float = 0.70,
    min_fidelity_pct: float = 90.0,
    max_wrist_jump_thresh: float = 1.80,
    max_flexion_jump_rad: float = 2.00,
    max_jitter_outlier_ratio: float = 0.15,
) -> Q2FidelityResult:
    """
    Audit Q2 (hand extraction & anatomical angle/position fidelity >= 90%) on one window.
    Verifies:
      - 0 NaN and 0 Inf
      - Mean active hand confidence >= 0.70
      - 15 finger flexion angles & 4 spread angles within anatomical ROM
      - Unit quaternion & unit palm normal invariants
      - Bounded frame-to-frame wrist & flexion jumps (jitter check)
    """
    arr = np.asarray(seq_162, dtype=np.float32)
    nan_count = int(np.isnan(arr).sum())
    inf_count = int(np.isinf(arr).sum())
    reasons: List[str] = []

    if geom_92 is None:
        g = extract_geometry_from_observer_162(np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0))["geometry"]
    else:
        g = np.asarray(geom_92, dtype=np.float32)
        nan_count += int(np.isnan(g).sum())
        inf_count += int(np.isinf(g).sum())

    if nan_count > 0:
        reasons.append(f"nan_detected:{nan_count}")
    if inf_count > 0:
        reasons.append(f"inf_detected:{inf_count}")

    if g.ndim != 2 or g.shape[0] == 0 or g.shape[1] != GEOMETRY_DIM:
        return Q2FidelityResult(
            passed=False,
            fidelity_pct=0.0,
            nan_count=nan_count,
            inf_count=inf_count,
            mean_confidence=0.0,
            rom_compliance_pct=0.0,
            orientation_compliance_pct=0.0,
            jitter_outlier_ratio=1.0,
            max_wrist_jump=0.0,
            reasons=reasons + ["invalid_geometry_shape"],
        )

    g_clean = np.nan_to_num(g, nan=0.0, posinf=0.0, neginf=0.0)
    l_pres = g_clean[:, 38] > 0.5
    r_pres = g_clean[:, 77] > 0.5
    any_pres = l_pres | r_pres

    if not np.any(any_pres):
        return Q2FidelityResult(
            passed=False,
            fidelity_pct=0.0,
            nan_count=nan_count,
            inf_count=inf_count,
            mean_confidence=0.0,
            rom_compliance_pct=0.0,
            orientation_compliance_pct=0.0,
            jitter_outlier_ratio=1.0,
            max_wrist_jump=0.0,
            reasons=reasons + ["no_hands_detected"],
        )

    mean_conf = float(np.mean(g_clean[any_pres, 91]))
    if mean_conf < min_confidence:
        reasons.append(f"low_hand_confidence:{mean_conf:.3f}<{min_confidence:.2f}")

    # ROM compliance on active hand blocks
    rom_checks: List[float] = []
    orient_checks: List[float] = []
    wrist_jumps: List[float] = []
    flex_jumps: List[float] = []

    for base, mask in ((0, l_pres), (39, r_pres)):
        if not np.any(mask):
            continue
        flex = g_clean[mask, base + 9 : base + 24]
        spread = g_clean[mask, base + 24 : base + 28]
        palm_n = g_clean[mask, base + 28 : base + 31]
        quat = g_clean[mask, base + 34 : base + 38]

        flex_ok = (flex >= FLEXION_MIN_RAD - 1e-4) & (flex <= FLEXION_MAX_RAD + 1e-4)
        spread_ok = (spread >= SPREAD_MIN_RAD - 1e-4) & (spread <= SPREAD_MAX_RAD + 1e-4)
        rom_checks.append(float(np.mean(np.concatenate([flex_ok, spread_ok], axis=1))))

        p_norm = np.linalg.norm(palm_n, axis=1)
        q_norm = np.linalg.norm(quat, axis=1)
        orient_ok = (np.abs(p_norm - 1.0) <= 1e-2) & (np.abs(q_norm - 1.0) <= 1e-2)
        orient_checks.append(float(np.mean(orient_ok)))

        # Frame-to-frame wrist & finger flexion jump checks
        if len(g_clean) >= 2:
            both = mask[1:] & mask[:-1]
            if np.any(both):
                w_d = np.linalg.norm(g_clean[1:, base : base + 3] - g_clean[:-1, base : base + 3], axis=1)[both]
                f_d = np.max(np.abs(g_clean[1:, base + 9 : base + 24] - g_clean[:-1, base + 9 : base + 24]), axis=1)[both]
                wrist_jumps.extend(w_d.tolist())
                flex_jumps.extend(f_d.tolist())

    rom_comp = float(np.mean(rom_checks)) if rom_checks else 0.0
    orient_comp = float(np.mean(orient_checks)) if orient_checks else 0.0

    max_wrist_jump = float(np.max(wrist_jumps)) if wrist_jumps else 0.0
    w_outliers = [1.0 if j > max_wrist_jump_thresh else 0.0 for j in wrist_jumps]
    f_outliers = [1.0 if j > max_flexion_jump_rad else 0.0 for j in flex_jumps]
    combined_outliers = [max(a, b) for a, b in zip(w_outliers, f_outliers)]
    jitter_ratio = float(np.mean(combined_outliers)) if combined_outliers else 0.0

    if rom_comp < 0.90:
        reasons.append(f"rom_violation:{rom_comp * 100.0:.2f}%<90%")
    if orient_comp < 0.98:
        reasons.append(f"orientation_norm_violation:{orient_comp * 100.0:.2f}%")
    if jitter_ratio > max_jitter_outlier_ratio:
        reasons.append(f"jitter_outlier_ratio:{jitter_ratio:.3f}>{max_jitter_outlier_ratio:.2f}")

    finite_score = 1.0 if (nan_count == 0 and inf_count == 0) else 0.0
    conf_score = min(1.0, mean_conf / max(min_confidence, 1e-4))
    smooth_score = max(0.0, 1.0 - min(1.0, jitter_ratio * 2.0))
    fidelity = (
        0.20 * finite_score
        + 0.30 * rom_comp
        + 0.15 * orient_comp
        + 0.20 * conf_score
        + 0.15 * smooth_score
    )
    if nan_count > 0 or inf_count > 0:
        fidelity = 0.0
    fidelity_pct = round(float(fidelity * 100.0), 2)

    if fidelity_pct < min_fidelity_pct:
        reasons.append(f"low_fidelity:{fidelity_pct:.2f}%<{min_fidelity_pct:.2f}%")

    return Q2FidelityResult(
        passed=len(reasons) == 0,
        fidelity_pct=fidelity_pct,
        nan_count=nan_count,
        inf_count=inf_count,
        mean_confidence=round(mean_conf, 4),
        rom_compliance_pct=round(rom_comp * 100.0, 2),
        orientation_compliance_pct=round(orient_comp * 100.0, 2),
        jitter_outlier_ratio=round(jitter_ratio, 4),
        max_wrist_jump=round(max_wrist_jump, 4),
        reasons=reasons,
    )


def audit_q2_fidelity_batch(
    sequences_162: np.ndarray,
    geometry_92: Optional[np.ndarray] = None,
    min_confidence: float = 0.70,
    min_fidelity_pct: float = 90.0,
) -> Dict[str, Any]:
    """Run Q2 hand extraction & anatomical angle/position fidelity audit across a batch."""
    N = int(len(sequences_162))
    results: List[Q2FidelityResult] = []
    for i in range(N):
        g_i = geometry_92[i] if geometry_92 is not None else None
        results.append(
            audit_q2_window(
                sequences_162[i],
                geom_92=g_i,
                min_confidence=min_confidence,
                min_fidelity_pct=min_fidelity_pct,
            )
        )

    pass_count = sum(1 for r in results if r.passed)
    fidelities = [r.fidelity_pct for r in results]
    confs = [r.mean_confidence for r in results]
    roms = [r.rom_compliance_pct for r in results]
    orients = [r.orientation_compliance_pct for r in results]
    jitters = [r.jitter_outlier_ratio for r in results]
    total_nan = sum(r.nan_count for r in results)
    total_inf = sum(r.inf_count for r in results)

    reason_counts: Dict[str, int] = defaultdict(int)
    for r in results:
        for rsn in r.reasons:
            reason_counts[rsn.split(":")[0]] += 1

    mean_fidelity = round(float(np.mean(fidelities)) if fidelities else 0.0, 2)
    return {
        "query": "Q2_hand_angle_position_fidelity",
        "total_windows": N,
        "passed_windows": pass_count,
        "rejected_windows": N - pass_count,
        "pass_rate_pct": round(100.0 * pass_count / max(1, N), 2),
        "mean_fidelity_pct": mean_fidelity,
        "meets_90pct_target": bool(mean_fidelity >= min_fidelity_pct and total_nan == 0 and total_inf == 0),
        "total_nan": total_nan,
        "total_inf": total_inf,
        "mean_hand_confidence": round(float(np.mean(confs)) if confs else 0.0, 4),
        "mean_rom_compliance_pct": round(float(np.mean(roms)) if roms else 0.0, 2),
        "mean_orientation_compliance_pct": round(float(np.mean(orients)) if orients else 0.0, 2),
        "mean_jitter_outlier_ratio": round(float(np.mean(jitters)) if jitters else 0.0, 4),
        "failure_reason_counts": dict(sorted(reason_counts.items())),
        "per_window_passed": [r.passed for r in results],
        "per_window_fidelity_pct": fidelities,
        "per_window_reasons": [r.reasons for r in results],
    }


def _cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    na = float(np.linalg.norm(a))
    nb = float(np.linalg.norm(b))
    if na < 1e-8 or nb < 1e-8:
        return 0.0
    return float(np.clip(np.dot(a, b) / (na * nb), -1.0, 1.0))


def _sample_embedding(geom_92: np.ndarray, static_84: Optional[np.ndarray] = None) -> np.ndarray:
    """Compact deterministic descriptor combining static handshape + temporal geometry mean/std."""
    g = np.nan_to_num(np.asarray(geom_92, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    mean_g = np.mean(g[:, :STATIC_POSE_DIM], axis=0)
    std_g = np.std(g[:, :STATIC_POSE_DIM], axis=0)
    if static_84 is not None:
        st = np.nan_to_num(np.asarray(static_84, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
        return np.concatenate([st, mean_g, std_g], axis=0).astype(np.float32)
    return np.concatenate([mean_g, std_g], axis=0).astype(np.float32)


def audit_q3_class_geometry(
    geometry_92: np.ndarray,
    label_names: Sequence[str],
    static_pose_84: Optional[np.ndarray] = None,
    confusable_cos_threshold: float = 0.85,
    intra_outlier_cos_threshold: float = 0.45,
) -> Dict[str, Any]:
    """
    Audit Q3: Intra-class geometric consistency & inter-class separability.
    Flags confusable sign pairs (both known pairs like xin_chao vs tam_biet / cam_on vs xin_loi
    and automatically discovered top-10 closest pairs) plus intra-class outlier indices.
    """
    N = int(len(geometry_92))
    by_class: Dict[str, List[int]] = defaultdict(list)
    embeddings: List[np.ndarray] = []

    for i in range(N):
        lbl = str(label_names[i])
        by_class[lbl].append(i)
        st_i = static_pose_84[i] if static_pose_84 is not None else None
        embeddings.append(_sample_embedding(geometry_92[i], st_i))

    emb_mat = np.stack(embeddings, axis=0) if embeddings else np.zeros((0, STATIC_POSE_DIM * 2), dtype=np.float32)

    prototypes: Dict[str, np.ndarray] = {}
    intra_cos_by_class: Dict[str, float] = {}
    intra_l2_by_class: Dict[str, float] = {}
    intra_outliers: List[Dict[str, Any]] = []

    for lbl, idxs in sorted(by_class.items()):
        sub = emb_mat[idxs]
        proto = np.mean(sub, axis=0)
        prototypes[lbl] = proto
        if len(idxs) >= 2:
            cos_vals = [_cosine_sim(emb_mat[i], proto) for i in idxs]
            l2_vals = [float(np.linalg.norm(emb_mat[i] - proto)) for i in idxs]
            intra_cos_by_class[lbl] = round(float(np.mean(cos_vals)), 4)
            intra_l2_by_class[lbl] = round(float(np.mean(l2_vals)), 4)
            if len(idxs) >= 3:
                for idx_i, c_val in zip(idxs, cos_vals):
                    if c_val < intra_outlier_cos_threshold:
                        intra_outliers.append({
                            "sample_index": int(idx_i),
                            "label": lbl,
                            "cosine_to_prototype": round(c_val, 4),
                        })

    # Pairwise inter-class similarities (vectorized for fast O(C^2) on 350+ open-vocab classes)
    classes = sorted(prototypes.keys())
    C = len(classes)
    pair_records: List[Dict[str, Any]] = []
    mean_inter_cos = 0.0
    mean_inter_l2 = 0.0
    flagged_count = 0
    if C >= 2:
        p_mat = np.stack([prototypes[c] for c in classes], axis=0).astype(np.float64)
        p_norms = np.linalg.norm(p_mat, axis=1, keepdims=True)
        p_unit = p_mat / np.maximum(p_norms, 1e-8)
        cos_mat = np.clip(p_unit @ p_unit.T, -1.0, 1.0)
        sq_norms = np.sum(p_mat * p_mat, axis=1, keepdims=True)
        l2_mat = np.sqrt(np.maximum(0.0, sq_norms + sq_norms.T - 2.0 * (p_mat @ p_mat.T)))
        iu, ju = np.triu_indices(C, k=1)
        cos_vals = cos_mat[iu, ju]
        l2_vals = l2_mat[iu, ju]
        mean_inter_cos = round(float(np.mean(cos_vals)), 4)
        mean_inter_l2 = round(float(np.mean(l2_vals)), 4)
        flagged_mask = cos_vals >= confusable_cos_threshold
        flagged_count = int(np.sum(flagged_mask))
        top_k = min(10, len(cos_vals))
        top_order = np.argpartition(cos_vals, -top_k)[-top_k:]
        top_order = top_order[np.argsort(cos_vals[top_order])[::-1]]
        for idx_p in top_order.tolist():
            i, j = int(iu[idx_p]), int(ju[idx_p])
            c_v = float(cos_vals[idx_p])
            pair_records.append({
                "class_a": classes[i],
                "class_b": classes[j],
                "cosine_similarity": round(c_v, 4),
                "l2_distance": round(float(l2_vals[idx_p]), 4),
                "confusable_flag": bool(c_v >= confusable_cos_threshold),
            })

    # Explicitly report known confusable pairs if present
    known_pair_checks: List[Dict[str, Any]] = []
    for a, b in KNOWN_CONFUSABLE_PAIRS:
        if a in prototypes and b in prototypes:
            cos_ab = _cosine_sim(prototypes[a], prototypes[b])
            l2_ab = float(np.linalg.norm(prototypes[a] - prototypes[b]))
            known_pair_checks.append({
                "pair": [a, b],
                "present": True,
                "cosine_similarity": round(cos_ab, 4),
                "l2_distance": round(l2_ab, 4),
                "confusable_flag": bool(cos_ab >= confusable_cos_threshold),
            })
        else:
            known_pair_checks.append({
                "pair": [a, b],
                "present": False,
                "missing_classes": [c for c in (a, b) if c not in prototypes],
            })

    mean_intra_cos = round(float(np.mean(list(intra_cos_by_class.values()))) if intra_cos_by_class else 0.0, 4)
    mean_intra_l2 = round(float(np.mean(list(intra_l2_by_class.values()))) if intra_l2_by_class else 0.0, 4)
    separability_ratio = round(mean_inter_l2 / max(mean_intra_l2, 1e-4), 4) if intra_l2_by_class else 0.0

    return {
        "query": "Q3_intra_class_consistency_and_inter_class_separability",
        "num_classes": len(classes),
        "multi_sample_classes": len(intra_cos_by_class),
        "mean_intra_class_cosine": mean_intra_cos,
        "mean_inter_class_cosine": mean_inter_cos,
        "mean_intra_class_l2": mean_intra_l2,
        "mean_inter_class_l2": mean_inter_l2,
        "separability_ratio_inter_over_intra": separability_ratio,
        "confusable_cos_threshold": confusable_cos_threshold,
        "confusable_pairs_count": flagged_count,
        "top_10_closest_pairs": pair_records[:10],
        "known_confusable_pair_checks": known_pair_checks,
        "intra_class_outliers": intra_outliers,
        "per_class_intra_cosine": intra_cos_by_class,
    }


def audit_q4_zero_leakage_and_signers(
    splits: Dict[str, Dict[str, Any]],
    min_independent_signers: int = 3,
    near_dup_l2_threshold: float = 0.001,
    strict_raise: bool = False,
) -> Dict[str, Any]:
    """
    Audit Q4: Strict Zero-Leakage across train/val/test by BOTH `signer_id` and `video_id`,
    plus nearest-neighbor near-duplicate check and honest `NEEDS_MORE_SIGNERS` flagging
    for every class with `< min_independent_signers` independent signers.
    """
    split_names = ("train", "val", "test")
    signers_by_split: Dict[str, Set[str]] = {}
    videos_by_split: Dict[str, Set[str]] = {}

    for sp in split_names:
        d = splits.get(sp, {})
        signers_by_split[sp] = {str(x) for x in d.get("signer_ids", [])}
        videos_by_split[sp] = {str(x) for x in d.get("video_ids", [])}

    signer_overlaps: Dict[str, List[str]] = {}
    video_overlaps: Dict[str, List[str]] = {}
    for a, b in (("train", "val"), ("train", "test"), ("val", "test")):
        s_ov = sorted(signers_by_split[a] & signers_by_split[b])
        v_ov = sorted(videos_by_split[a] & videos_by_split[b])
        signer_overlaps[f"{a}_vs_{b}"] = s_ov
        video_overlaps[f"{a}_vs_{b}"] = v_ov

    total_signer_overlap = sum(len(v) for v in signer_overlaps.values())
    total_video_overlap = sum(len(v) for v in video_overlaps.values())

    # Near-duplicate L2 check between train and holdout (val/test) using low-RAM matrix formula
    near_dup_counts: Dict[str, int] = {}
    min_l2_to_train: Dict[str, float] = {}
    tr_seqs = splits.get("train", {}).get("sequences")
    if tr_seqs is not None and len(tr_seqs) > 0:
        tr_flat = np.asarray(tr_seqs, dtype=np.float32).reshape(len(tr_seqs), -1)
        tr_sq = np.sum(tr_flat.astype(np.float64) ** 2, axis=1)[None, :]
        for sp in ("val", "test"):
            sp_seqs = splits.get(sp, {}).get("sequences")
            if sp_seqs is not None and len(sp_seqs) > 0:
                sp_flat = np.asarray(sp_seqs, dtype=np.float32).reshape(len(sp_seqs), -1)
                sp_sq = np.sum(sp_flat.astype(np.float64) ** 2, axis=1, keepdims=True)
                d2 = np.maximum(0.0, sp_sq + tr_sq - 2.0 * (sp_flat.astype(np.float64) @ tr_flat.astype(np.float64).T))
                mins = np.sqrt(np.min(d2, axis=1))
                min_l2_to_train[sp] = round(float(np.min(mins)), 6)
                near_dup_counts[sp] = int(np.sum(mins < near_dup_l2_threshold))
            else:
                min_l2_to_train[sp] = 0.0
                near_dup_counts[sp] = 0

    # Signer diversity per class across all benchmark splits (train + val + test)
    class_signers: Dict[str, Set[str]] = defaultdict(set)
    class_samples_by_split: Dict[str, Dict[str, int]] = defaultdict(lambda: {"train": 0, "val": 0, "test": 0})
    for sp in split_names:
        d = splits.get(sp, {})
        lbls = d.get("label_names", [])
        sids = d.get("signer_ids", [])
        for lbl, sid in zip(lbls, sids):
            lbl_s = str(lbl)
            class_signers[lbl_s].add(str(sid))
            class_samples_by_split[lbl_s][sp] += 1

    needs_more_signers: List[Dict[str, Any]] = []
    sufficient_signers: List[str] = []
    for lbl in sorted(class_signers.keys()):
        s_list = sorted(class_signers[lbl])
        if len(s_list) < min_independent_signers:
            needs_more_signers.append({
                "class": lbl,
                "status": "NEEDS_MORE_SIGNERS",
                "independent_signers": len(s_list),
                "required_signers": min_independent_signers,
                "additional_signers_needed": min_independent_signers - len(s_list),
                "signers": s_list,
                "samples_by_split": class_samples_by_split[lbl],
            })
        else:
            sufficient_signers.append(lbl)

    zero_leakage_passed = (
        total_signer_overlap == 0
        and total_video_overlap == 0
        and sum(near_dup_counts.values()) == 0
    )

    report = {
        "query": "Q4_zero_leakage_and_signer_diversity",
        "zero_leakage_passed": zero_leakage_passed,
        "signer_disjoint": total_signer_overlap == 0,
        "video_disjoint": total_video_overlap == 0,
        "total_signer_overlap": total_signer_overlap,
        "total_video_overlap": total_video_overlap,
        "signer_overlaps": signer_overlaps,
        "video_overlaps": video_overlaps,
        "signers_by_split": {k: sorted(v) for k, v in signers_by_split.items()},
        "video_counts_by_split": {k: len(v) for k, v in videos_by_split.items()},
        "near_duplicate_check": {
            "threshold_l2": near_dup_l2_threshold,
            "near_duplicate_counts": near_dup_counts,
            "min_l2_to_train": min_l2_to_train,
        },
        "min_independent_signers_required": min_independent_signers,
        "total_classes_audited": len(class_signers),
        "classes_meeting_signer_target": len(sufficient_signers),
        "needs_more_signers_count": len(needs_more_signers),
        "needs_more_signers": needs_more_signers,
    }

    if strict_raise and not zero_leakage_passed:
        raise RuntimeError(
            f"Q4 HARD FAIL: Data leakage detected! signer_overlaps={signer_overlaps}, "
            f"video_overlaps={video_overlaps}, near_dups={near_dup_counts}"
        )
    return report


def run_full_q1_q4_audit(
    splits: Dict[str, Dict[str, Any]],
    boundary_errors_by_split: Optional[Dict[str, Sequence[float]]] = None,
    alignment_sources_by_split: Optional[Dict[str, Sequence[str]]] = None,
    strict_raise_q4: bool = True,
) -> Dict[str, Any]:
    """Execute full Q1..Q4 adversarial verification suite across train/val/test splits."""
    all_seqs: List[np.ndarray] = []
    all_geom: List[np.ndarray] = []
    all_static: List[np.ndarray] = []
    all_labels: List[str] = []
    all_berrs: List[float] = []
    all_srcs: List[str] = []

    per_split_q1: Dict[str, Any] = {}
    per_split_q2: Dict[str, Any] = {}

    for sp in ("train", "val", "test"):
        d = splits.get(sp)
        if not d or len(d.get("sequences", [])) == 0:
            continue
        seqs = np.asarray(d["sequences"], dtype=np.float32)
        geom = np.asarray(d["geometry_sequences"], dtype=np.float32)
        st = np.asarray(d["static_pose_features"], dtype=np.float32)
        lbls = [str(x) for x in d["label_names"]]
        berrs = (
            list(boundary_errors_by_split.get(sp, [0.0] * len(seqs)))
            if boundary_errors_by_split
            else [0.0] * len(seqs)
        )
        srcs = (
            list(alignment_sources_by_split.get(sp, [f"benchmark_{sp}"] * len(seqs)))
            if alignment_sources_by_split
            else [f"benchmark_{sp}"] * len(seqs)
        )

        q1_sp = audit_q1_alignment_batch(seqs, berrs, srcs)
        q2_sp = audit_q2_fidelity_batch(seqs, geom)
        # Strip verbose per-window arrays from summary report
        per_split_q1[sp] = {k: v for k, v in q1_sp.items() if not k.startswith("per_window_")}
        per_split_q2[sp] = {k: v for k, v in q2_sp.items() if not k.startswith("per_window_")}

        all_seqs.append(seqs)
        all_geom.append(geom)
        all_static.append(st)
        all_labels.extend(lbls)
        all_berrs.extend(berrs)
        all_srcs.extend(srcs)

    cat_seqs = np.concatenate(all_seqs, axis=0) if all_seqs else np.zeros((0, 35, OBSERVER_DIM), dtype=np.float32)
    cat_geom = np.concatenate(all_geom, axis=0) if all_geom else np.zeros((0, 35, GEOMETRY_DIM), dtype=np.float32)
    cat_static = np.concatenate(all_static, axis=0) if all_static else np.zeros((0, STATIC_POSE_DIM), dtype=np.float32)

    q1_all = audit_q1_alignment_batch(cat_seqs, all_berrs, all_srcs)
    q2_all = audit_q2_fidelity_batch(cat_seqs, cat_geom)
    q3_all = audit_q3_class_geometry(cat_geom, all_labels, static_pose_84=cat_static)
    q4_all = audit_q4_zero_leakage_and_signers(splits, strict_raise=strict_raise_q4)

    q1_summary = {k: v for k, v in q1_all.items() if not k.startswith("per_window_")}
    q1_summary["by_split"] = per_split_q1
    q2_summary = {k: v for k, v in q2_all.items() if not k.startswith("per_window_")}
    q2_summary["by_split"] = per_split_q2

    return {
        "Q1": q1_summary,
        "Q2": q2_summary,
        "Q3": q3_all,
        "Q4": q4_all,
        "overall_gate_pass": bool(
            q4_all["zero_leakage_passed"]
            and q2_summary["meets_90pct_target"]
            and q2_summary["total_nan"] == 0
            and q2_summary["total_inf"] == 0
        ),
    }


__all__ = [
    "FLEXION_MAX_RAD",
    "FLEXION_MIN_RAD",
    "KNOWN_CONFUSABLE_PAIRS",
    "Q1AlignmentResult",
    "Q2FidelityResult",
    "SPREAD_MAX_RAD",
    "SPREAD_MIN_RAD",
    "audit_q1_alignment_batch",
    "audit_q1_window",
    "audit_q2_fidelity_batch",
    "audit_q2_window",
    "audit_q3_class_geometry",
    "audit_q4_zero_leakage_and_signers",
    "run_full_q1_q4_audit",
]
