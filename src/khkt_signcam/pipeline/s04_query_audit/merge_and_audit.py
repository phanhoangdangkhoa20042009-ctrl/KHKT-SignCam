"""
Stage 04 — Shard + Existing Verified NPZ Merger, Quarantine Writer & Clean Template Updater.

Merges:
  1. Existing verified benchmark splits:
     - `data/processed/online_vsl_train.npz`
     - `data/processed/online_vsl_val.npz` (STRICTLY FROZEN holdout)
     - `data/processed/online_vsl_test.npz` (STRICTLY FROZEN holdout)
     - `data/processed/online_vsl_gallery.npz`
     - `data/processed/web_lecture_extra_train.npz` (disjoint train-only additions)
  2. Completed parallel shard outputs in `data/pipeline/shards/shard_*/`

Outputs (under strict ownership):
  - `data/pipeline/verified/verified_{train,val,test,gallery,shard_pool}.npz`
  - `data/pipeline/verified/verified_metadata.json`
  - `data/pipeline/quarantine/quarantined_windows.npz` & `quarantine_manifest.json`
  - `data/pipeline/reports/query_audit_q1_q4.json`
  - `public/models/vsl_clean_templates.json` (<= 4.0 MB, train-only, 0 leakage)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np

from src.khkt_signcam.data.build_clean_templates import _round_seq, verify_train_only_disjoint
from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.data.pov_projection import convert_observer_seq_to_pov
from src.khkt_signcam.pipeline import (
    GEOMETRY_DIM,
    NMM_DIM,
    OBSERVER_DIM,
    OV5647_CANONICAL_PITCH_DEG,
    OV5647_POV_PITCHES_DEG,
    PIPELINE_VERSION,
    QUARANTINE_DIR,
    QUERY_AUDIT_REPORT_JSON,
    SHARDS_DIR,
    STATIC_POSE_DIM,
    TIME_STEPS,
    VERIFIED_DIR,
)
from src.khkt_signcam.pipeline.s01_ingest.contracts import (
    discover_shard_artifacts,
    list_leftover_media_files,
)
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    GEOMETRY_FEATURE_SCHEMA,
    extract_geometry_from_observer_162,
)
from src.khkt_signcam.pipeline.s04_query_audit.query_auditor import (
    audit_q1_window,
    audit_q2_window,
    run_full_q1_q4_audit,
)

# Synonym mapping from normalized Vietnamese subtitle/label text -> canonical 36-class slug
_VI_SYNONYM_TO_BENCHMARK: Dict[str, str] = {
    "chao": "chao_moi_nguoi",
    "xin_chao": "chao_moi_nguoi",
    "chao_ban": "chao_moi_nguoi",
    "chao_cac_ban": "chao_moi_nguoi",
    "xin_chao_cac_ban": "chao_moi_nguoi",
    "xin_chao_moi_nguoi": "chao_moi_nguoi",
    "chao_moi_nguoi": "chao_moi_nguoi",
    "tam_biet": "tam_biet",
    "chao_tam_biet": "tam_biet",
    "hen_gap_lai": "tam_biet",
    "giup_do": "giup_do",
    "giup_toi": "giup_do",
    "giup": "giup_do",
    "toi_yeu_ban": "toi_yeu_ban",
    "yeu_ban": "toi_yeu_ban",
    "yeu_thuong": "thuong_yeu",
    "thuong_yeu": "thuong_yeu",
    "ban_hang": "ban_hang",
    "banh_mi": "banh_mi",
    "banh_my": "banh_mi",
    "buoi_trua": "buoi_trua",
    "trua": "buoi_trua",
    "can_khong": "can_khong",
    "cham_soc_suc_khoe": "cham_soc_suc_khoe",
    "suc_khoe": "cham_soc_suc_khoe",
    "con_ga": "con_ga",
    "ga": "con_ga",
    "con_gau": "con_gau",
    "gau": "con_gau",
    "con_heo": "con_heo",
    "con_lon": "con_heo",
    "heo": "con_heo",
    "con_rua": "con_rua",
    "rua": "con_rua",
    "con_su_tu": "con_su_tu",
    "su_tu": "con_su_tu",
    "con_vit": "con_vit",
    "vit": "con_vit",
    "dia_chi": "dia_chi",
    "dung_khong": "dung_khong",
    "ghen_ti": "ghen_ti",
    "ghen_ty": "ghen_ti",
    "hoi": "hoi",
    "cau_hoi": "hoi",
    "huou_cao_co": "huou_cao_co",
    "con_huou_cao_co": "huou_cao_co",
    "khoi_benh": "khoi_benh",
    "het_benh": "khoi_benh",
    "khong_cho": "khong_cho",
    "khong_nen": "khong_nen",
    "khong_nghe_loi": "khong_nghe_loi",
    "khong_quen": "khong_quen",
    "ki_ten": "ki_ten",
    "ky_ten": "ki_ten",
    "mua_dong": "mua_dong",
    "my_tom": "my_tom",
    "mi_tom": "my_tom",
    "nham": "nham",
    "nham_lan": "nham",
    "phai_khong": "phai_khong",
    "thich_thu": "thich_thu",
    "thoi_quen": "thoi_quen",
    "tre_con": "tre_con_con_nit",
    "con_nit": "tre_con_con_nit",
    "tre_em": "tre_con_con_nit",
    "tre_con_con_nit": "tre_con_con_nit",
    "tu_choi": "tu_choi",
    "vui_mung": "vui_mung",
    "vui_ve": "vui_mung",
}

# High-precision multi-word phrases eligible for token-boundary matching inside short cues (<= 5 tokens)
_MULTIWORD_PHRASE_PATTERNS: Tuple[Tuple[str, str], ...] = tuple(
    sorted(
        ((k, v) for k, v in _VI_SYNONYM_TO_BENCHMARK.items() if "_" in k),
        key=lambda kv: len(kv[0]),
        reverse=True,
    )
)


def match_benchmark_class(
    slug: str,
    name_to_idx: Dict[str, int],
    raw_label_vi: str = "",
) -> Tuple[str, int]:
    """
    High-precision mapping from a normalized gloss slug / Vietnamese caption into the
    36 benchmark classes. Avoids noisy matches on long sentences (> 5 tokens).
    """
    s = normalize_vsl_slug(slug)
    mapped = _VI_SYNONYM_TO_BENCHMARK.get(s, s)
    if mapped in name_to_idx:
        return mapped, name_to_idx[mapped]

    alt = normalize_vsl_slug(raw_label_vi) if raw_label_vi else ""
    if alt:
        mapped_alt = _VI_SYNONYM_TO_BENCHMARK.get(alt, alt)
        if mapped_alt in name_to_idx:
            return mapped_alt, name_to_idx[mapped_alt]

    # Token-boundary match for multi-word benchmark phrases inside short cues (<= 5 words)
    for cand_slug in (s, alt):
        if not cand_slug:
            continue
        tokens = cand_slug.split("_")
        if 2 <= len(tokens) <= 5:
            padded = f"_{cand_slug}_"
            for phrase, target_cls in _MULTIWORD_PHRASE_PATTERNS:
                if f"_{phrase}_" in padded and target_cls in name_to_idx:
                    return target_cls, name_to_idx[target_cls]
    return s, -1


def normalize_vsl_slug(text: str) -> str:
    """Normalize Vietnamese text or gloss into ASCII snake_case slug."""
    s = str(text or "").strip().lower()
    s = s.replace("đ", "d").replace("Đ", "d")
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    s = re.sub(r"[^a-z0-9]+", "_", s).strip("_")
    return s


def _enrich_split_arrays(
    sequences: np.ndarray,
    nmm_sequences: np.ndarray,
    labels: np.ndarray,
    label_names: Sequence[str],
    video_ids: Sequence[str],
    signer_ids: Sequence[str],
    include_multiview_pov: bool = False,
) -> Dict[str, Any]:
    """Compute POV45 (and optional POV35/55), 92-D geometry, 84-D static pose, and Q2 fidelity scores."""
    N = int(len(sequences))
    seqs = np.nan_to_num(np.asarray(sequences, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if N == 0:
        out: Dict[str, Any] = {
            "sequences": np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32),
            "pov45_sequences": np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32),
            "geometry_sequences": np.zeros((0, TIME_STEPS, GEOMETRY_DIM), dtype=np.float32),
            "static_pose_features": np.zeros((0, STATIC_POSE_DIM), dtype=np.float32),
            "is_static_pose": np.zeros((0,), dtype=np.bool_),
            "nmm_sequences": np.zeros((0, TIME_STEPS, NMM_DIM), dtype=np.float32),
            "labels": np.zeros((0,), dtype=np.int64),
            "label_names": np.array([], dtype="<U32"),
            "video_ids": np.array([], dtype="<U64"),
            "signer_ids": np.array([], dtype="<U32"),
            "hand_fidelity_scores": np.zeros((0,), dtype=np.float32),
        }
        if include_multiview_pov:
            out["pov35_sequences"] = np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
            out["pov55_sequences"] = np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
        return out

    pov45 = np.zeros((N, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    pov35 = np.zeros((N, TIME_STEPS, OBSERVER_DIM), dtype=np.float32) if include_multiview_pov else None
    pov55 = np.zeros((N, TIME_STEPS, OBSERVER_DIM), dtype=np.float32) if include_multiview_pov else None
    geom = np.zeros((N, TIME_STEPS, GEOMETRY_DIM), dtype=np.float32)
    static_feats = np.zeros((N, STATIC_POSE_DIM), dtype=np.float32)
    is_static = np.zeros(N, dtype=np.bool_)
    fidelity_scores = np.zeros(N, dtype=np.float32)

    for i in range(N):
        s_i = seqs[i]
        pov45[i] = convert_observer_seq_to_pov(s_i, pitch_deg=OV5647_CANONICAL_PITCH_DEG)
        if include_multiview_pov and pov35 is not None and pov55 is not None:
            pov35[i] = convert_observer_seq_to_pov(s_i, pitch_deg=35.0)
            pov55[i] = convert_observer_seq_to_pov(s_i, pitch_deg=55.0)
        g_res = extract_geometry_from_observer_162(s_i)
        geom[i] = g_res["geometry"]
        static_feats[i] = g_res["static_pose"]
        is_static[i] = bool(g_res["is_static_pose"])
        q2_res = audit_q2_window(s_i, geom_92=geom[i])
        fidelity_scores[i] = float(q2_res.fidelity_pct / 100.0)

    nmm = np.nan_to_num(np.asarray(nmm_sequences, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    out = {
        "sequences": seqs,
        "pov45_sequences": np.nan_to_num(pov45, nan=0.0, posinf=0.0, neginf=0.0),
        "geometry_sequences": np.nan_to_num(geom, nan=0.0, posinf=0.0, neginf=0.0),
        "static_pose_features": np.nan_to_num(static_feats, nan=0.0, posinf=0.0, neginf=0.0),
        "is_static_pose": is_static,
        "nmm_sequences": nmm,
        "labels": np.asarray(labels, dtype=np.int64),
        "label_names": np.asarray([str(x) for x in label_names]),
        "video_ids": np.asarray([str(x) for x in video_ids]),
        "signer_ids": np.asarray([str(x) for x in signer_ids]),
        "hand_fidelity_scores": fidelity_scores,
    }
    if include_multiview_pov and pov35 is not None and pov55 is not None:
        out["pov35_sequences"] = np.nan_to_num(pov35, nan=0.0, posinf=0.0, neginf=0.0)
        out["pov55_sequences"] = np.nan_to_num(pov55, nan=0.0, posinf=0.0, neginf=0.0)
    return out


def _trim_idle_edges_162(seq_162: np.ndarray, min_frames: int = 6) -> np.ndarray:
    """Trim leading/trailing no-hand frames from a window and resample cleanly to (35, 162)."""
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] != OBSERVER_DIM or arr.shape[0] == 0:
        return arr
    pres = (arr[:, 88] > 0.5) | (arr[:, 157] > 0.5)
    idxs = np.flatnonzero(pres)
    if len(idxs) >= min_frames:
        s, e = int(idxs[0]), int(idxs[-1]) + 1
        if (e - s) >= min_frames:
            return resample_sequence(arr[s:e], target_len=TIME_STEPS)
    return resample_sequence(arr, target_len=TIME_STEPS)


def _load_youtube_source_lookup(
    manifest_path: Path = Path("data/manifests/vsl_youtube_sources.json"),
) -> Dict[str, Dict[str, Any]]:
    if not manifest_path.exists():
        return {}
    try:
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        return {
            str(s["youtube_id"]).strip(): s
            for s in data.get("sources", [])
            if isinstance(s, dict) and s.get("youtube_id")
        }
    except Exception:
        return {}


def _extract_shard_windows(
    shards_dirs: Sequence[Path],
    benchmark_name_to_idx: Dict[str, int],
    yt_source_lookup: Optional[Dict[str, Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """
    Read all completed shard `*_windows.npz` artifacts across one or more shard roots
    (e.g. Round 1 `data/pipeline/shards` + Round 2 `data/pipeline/shards_168`).
    Returns `(shard_summaries_dicts, candidate_windows)`.
    """
    yt_lookup = yt_source_lookup or {}
    summary_dicts: List[Dict[str, Any]] = []
    candidates: List[Dict[str, Any]] = []
    seen_yt_window_paths: Set[str] = set()

    for root_dir in shards_dirs:
        root_path = Path(root_dir)
        if not root_path.exists():
            continue
        root_tag = root_path.name
        summaries = discover_shard_artifacts(root_path)

        for sm in summaries:
            vid_meta: Dict[str, Dict[str, Any]] = {}
            for v in sm.videos:
                yid = str(v.get("youtube_id", v.get("video_id", ""))).strip()
                if yid:
                    vid_meta[yid] = v

            summary_dicts.append({
                "shard_root": root_tag,
                "shard_id": f"{root_tag}/{sm.shard_id}" if root_tag != "shards" else sm.shard_id,
                "manifest_path": sm.manifest_path,
                "videos_in_manifest": len(sm.videos),
                "ok_count": sm.ok_count,
                "bot_blocked_count": sm.bot_blocked_count,
                "window_npz_count": len(sm.window_npz_files),
                "frame_npz_count": len(sm.frame_npz_files),
                "raw_bytes_freed": sm.raw_bytes_freed,
            })

            for w_path_str in sm.window_npz_files:
                w_path = Path(w_path_str)
                yt_id = w_path.name.replace("_windows.npz", "")
                dedup_token = str(w_path.resolve()) if root_tag == "shards_targeted" else yt_id
                if dedup_token in seen_yt_window_paths:
                    continue
                seen_yt_window_paths.add(dedup_token)

                meta_row = vid_meta.get(yt_id, {})
                yt_src = yt_lookup.get(yt_id, {})
                canonical_signer = str(
                    meta_row.get("signer_id")
                    or yt_src.get("signer_id")
                    or f"yt_signer_{yt_id}"
                ).strip()
                default_signer = canonical_signer or f"yt_signer_{yt_id}"
                default_vid = f"yt_{yt_id}"
                sub_source = str(meta_row.get("subtitle_source") or "shard_window")

                try:
                    with np.load(w_path, allow_pickle=False) as d:
                        keys = set(d.files)
                        seq_key = next(
                            (
                                k
                                for k in ("sequences", "sequences_162", "windows_162", "observer_162", "windows")
                                if k in keys
                            ),
                            None,
                        )
                        if seq_key is None:
                            continue
                        seqs = np.asarray(d[seq_key], dtype=np.float32)
                        if seqs.ndim == 2 and seqs.shape[1] == OBSERVER_DIM:
                            seqs = seqs[None, ...]
                        if seqs.ndim != 3 or seqs.shape[2] != OBSERVER_DIM or seqs.shape[0] == 0:
                            continue

                        n_w = seqs.shape[0]
                        raw_labels = None
                        for lk in (
                            "label_slugs",
                            "label_slug",
                            "labels_vi",
                            "label_names",
                            "labels",
                            "canonical_vi",
                            "text_vi",
                            "captions_vi",
                            "caption_vi",
                            "label_vi",
                            "texts",
                            "glosses",
                            "cue_texts",
                        ):
                            if lk in keys and d[lk].ndim >= 1 and len(d[lk]) == n_w:
                                raw_labels = [str(x) for x in d[lk].tolist()]
                                break
                        if raw_labels is None:
                            raw_labels = [f"yt_phrase_{yt_id}_{i:03d}" for i in range(n_w)]

                        nmm_arr = None
                        for nk in ("nmm_sequences", "nmm_16", "nmm_frames"):
                            if (
                                nk in keys
                                and d[nk].ndim == 3
                                and d[nk].shape[0] == n_w
                                and d[nk].shape[2] == NMM_DIM
                            ):
                                nmm_arr = np.asarray(d[nk], dtype=np.float32)
                                break

                        hand_conf_arr = (
                            np.asarray(d["hand_conf"], dtype=np.float32)
                            if "hand_conf" in keys and d["hand_conf"].ndim == 2 and d["hand_conf"].shape[0] == n_w
                            else None
                        )
                        berrs = [0.0] * n_w
                        for bk in ("boundary_errors_sec", "boundary_error_sec"):
                            if bk in keys and d[bk].ndim >= 1 and len(d[bk]) == n_w:
                                berrs = [float(x) for x in d[bk].tolist()]
                                break

                        def _extract_str_per_window(plural_k: str, singular_k: str, fallback: str) -> List[str]:
                            if plural_k in keys and d[plural_k].ndim >= 1 and len(d[plural_k]) == n_w:
                                return [str(x) for x in d[plural_k].tolist()]
                            if singular_k in keys:
                                arr_s = d[singular_k]
                                if arr_s.ndim == 0:
                                    val = str(arr_s.item()) or fallback
                                    return [val] * n_w
                                if len(arr_s) == n_w:
                                    return [str(x) for x in arr_s.tolist()]
                            return [fallback] * n_w

                        sids = _extract_str_per_window("signer_ids", "signer_id", default_signer)
                        vids = _extract_str_per_window("video_ids", "video_id", default_vid)
                        sub_srcs = _extract_str_per_window("subtitle_sources", "subtitle_source", sub_source)

                        raw_labels_vi = raw_labels
                        for lvk in ("labels_vi", "canonical_vi", "text_vi", "captions_vi", "caption_vi", "label_vi"):
                            if lvk in keys and d[lvk].ndim >= 1 and len(d[lvk]) == n_w:
                                raw_labels_vi = [str(x) for x in d[lvk].tolist()]
                                break

                        raw_cue_texts = [""] * n_w
                        for ck in ("cue_texts", "vtt_cue_text", "vtt_cue_texts", "captions_vi", "text_vi", "caption_vi"):
                            if ck in keys and d[ck].ndim >= 1 and len(d[ck]) == n_w:
                                raw_cue_texts = [str(x) for x in d[ck].tolist()]
                                break
                        video_title = str(meta_row.get("title") or yt_src.get("title") or "").strip()

                        intro_flags = (
                            [bool(x) for x in d["is_intro_banner"].tolist()]
                            if "is_intro_banner" in keys
                            and d["is_intro_banner"].ndim >= 1
                            and len(d["is_intro_banner"]) == n_w
                            else [False] * n_w
                        )
                        pose3d_arr = (
                            np.asarray(d["pose_3d"], dtype=np.float32)
                            if "pose_3d" in keys and d["pose_3d"].ndim == 4 and d["pose_3d"].shape[0] == n_w
                            else None
                        )
                        pose_up_arr = (
                            np.asarray(d["pose_upper_3d"], dtype=np.float32)
                            if "pose_upper_3d" in keys
                            and d["pose_upper_3d"].ndim == 4
                            and d["pose_upper_3d"].shape[0] == n_w
                            else None
                        )
                        lh3d_arr = (
                            np.asarray(d["left_hand_3d"], dtype=np.float32)
                            if "left_hand_3d" in keys and d["left_hand_3d"].ndim == 4 and d["left_hand_3d"].shape[0] == n_w
                            else None
                        )
                        rh3d_arr = (
                            np.asarray(d["right_hand_3d"], dtype=np.float32)
                            if "right_hand_3d" in keys and d["right_hand_3d"].ndim == 4 and d["right_hand_3d"].shape[0] == n_w
                            else None
                        )
                        hp_arr = (
                            np.asarray(d["hand_present"], dtype=np.bool_)
                            if "hand_present" in keys and d["hand_present"].ndim == 3 and d["hand_present"].shape[0] == n_w
                            else None
                        )
                        start_secs = (
                            [float(x) for x in d["start_sec"].tolist()]
                            if "start_sec" in keys and d["start_sec"].ndim >= 1 and len(d["start_sec"]) == n_w
                            else [0.0] * n_w
                        )
                        end_secs = (
                            [float(x) for x in d["end_sec"].tolist()]
                            if "end_sec" in keys and d["end_sec"].ndim >= 1 and len(d["end_sec"]) == n_w
                            else [2.0] * n_w
                        )

                        for i in range(n_w):
                            seq_i = seqs[i]
                            if seq_i.shape[0] != TIME_STEPS:
                                seq_i = resample_sequence(seq_i, target_len=TIME_STEPS)
                            nmm_i = (
                                resample_sequence(nmm_arr[i], target_len=TIME_STEPS)
                                if nmm_arr is not None
                                else np.zeros((TIME_STEPS, NMM_DIM), dtype=np.float32)
                            )
                            hc_i = (
                                hand_conf_arr[i]
                                if hand_conf_arr is not None and hand_conf_arr.shape[1] == TIME_STEPS
                                else None
                            )
                            raw_lbl = raw_labels[i]
                            mapped_slug, bench_idx = match_benchmark_class(
                                raw_lbl, benchmark_name_to_idx, raw_label_vi=raw_labels_vi[i]
                            )
                            slug = normalize_vsl_slug(raw_lbl)
                            sid_eff = sids[i].strip() if sids[i].strip() else default_signer
                            if sid_eff.startswith("yt_signer_") and yt_src.get("signer_id"):
                                sid_eff = str(yt_src["signer_id"]).strip()
                            vid_eff = vids[i].strip() if vids[i].strip() else default_vid

                            cand_3d: Optional[Dict[str, Any]] = None
                            if (
                                (pose3d_arr is not None or pose_up_arr is not None)
                                and lh3d_arr is not None
                                and rh3d_arr is not None
                            ):
                                p_i = pose3d_arr[i] if pose3d_arr is not None else None
                                pu_i = pose_up_arr[i] if pose_up_arr is not None else None
                                lh_i = lh3d_arr[i]
                                rh_i = rh3d_arr[i]
                                if (
                                    (p_i is None or np.isfinite(p_i).all())
                                    and (pu_i is None or np.isfinite(pu_i).all())
                                    and np.isfinite(lh_i).all()
                                    and np.isfinite(rh_i).all()
                                ):
                                    dur = max(0.8, min(6.0, float(end_secs[i] - start_secs[i])))
                                    cand_3d = {
                                        "pose_3d": p_i,
                                        "pose_upper_3d": pu_i,
                                        "left_hand_3d": lh_i,
                                        "right_hand_3d": rh_i,
                                        "hand_present": hp_arr[i] if hp_arr is not None else None,
                                        "nmm_frames": nmm_i,
                                        "timestamps_sec": np.linspace(0.0, dur, lh_i.shape[0], dtype=np.float32),
                                        "youtube_id": yt_id,
                                    }
                            candidates.append({
                                "sequence": seq_i.astype(np.float32),
                                "nmm_sequence": nmm_i.astype(np.float32),
                                "hand_conf": hc_i,
                                "raw_label": raw_lbl,
                                "label_vi": raw_labels_vi[i],
                                "cue_text": raw_cue_texts[i],
                                "video_title": video_title,
                                "video_window_count": n_w,
                                "subtitle_source": sub_srcs[i],
                                "youtube_id": yt_id,
                                "label_name": mapped_slug if bench_idx >= 0 else (slug or f"yt_{yt_id}_{i:03d}"),
                                "benchmark_class_index": bench_idx,
                                "video_id": vid_eff,
                                "signer_id": sid_eff,
                                "boundary_error_sec": float(berrs[i]),
                                "source": f"{root_tag}/{sm.shard_id}:{sub_srcs[i]}",
                                "npz_file": str(w_path.as_posix()),
                                "landmarks_3d": cand_3d,
                                "is_intro_banner": bool(intro_flags[i]),
                            })
                except Exception:
                    continue

    return summary_dicts, candidates


def _save_npz_atomic(out_path: Path, payload: Dict[str, Any]) -> Path:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_name(f"{out_path.stem}.tmp.npz")
    np.savez_compressed(tmp_path, **payload)
    tmp_path.replace(out_path)
    return out_path


def update_clean_templates_bounded(
    verified_train: Dict[str, Any],
    holdout_signers: Set[str],
    holdout_videos: Set[str],
    metadata_json: Path = Path("data/processed/online_vsl_metadata.json"),
    output_json: Path = Path("public/models/vsl_clean_templates.json"),
    max_size_mb: float = 3.85,
    decimals: int = 4,
    pov_pitches_deg: Sequence[float] = (45.0,),
) -> Dict[str, Any]:
    """
    Build `public/models/vsl_clean_templates.json` strictly from verified train-only data
    (0 holdout signer/video leakage), guaranteed <= `max_size_mb` (hard cap 4.0 MB) and
    compatible with all `test_vsl_v4_phase3.py` assertions.
    """
    meta = json.loads(metadata_json.read_text(encoding="utf-8"))
    sorted_ids = sorted(meta.keys(), key=lambda k: int(k))
    class_list = [
        {
            "class_index": int(k),
            "name": str(meta[k]["name"]),
            "label_vi": str(meta[k].get("label_vi", meta[k]["name"])),
        }
        for k in sorted_ids
    ]
    name_to_vi = {c["name"]: c["label_vi"] for c in class_list}

    seqs = verified_train["sequences"]
    pov45 = verified_train["pov45_sequences"]
    labels = verified_train["labels"]
    label_names = [str(x) for x in verified_train["label_names"].tolist()]
    video_ids = [str(x) for x in verified_train["video_ids"].tolist()]
    signer_ids = [str(x) for x in verified_train["signer_ids"].tolist()]
    fidelities = verified_train["hand_fidelity_scores"]

    # Hard leakage assertion before constructing any template
    for sid, vid in zip(signer_ids, video_ids):
        if sid in holdout_signers:
            raise RuntimeError(f"Refusing clean template with holdout signer_id: {sid}")
        if vid in holdout_videos:
            raise RuntimeError(f"Refusing clean template with holdout video_id: {vid}")

    # Guarantee >= 1 template per class, then prioritize diverse independent signers per class
    by_class: Dict[int, List[int]] = {}
    for i, c_idx in enumerate(labels.tolist()):
        by_class.setdefault(int(c_idx), []).append(i)

    primary_idxs: List[int] = []
    diverse_signer_extras: List[int] = []
    same_signer_extras: List[int] = []
    for c_idx in sorted(by_class.keys()):
        ranked = sorted(by_class[c_idx], key=lambda idx: float(fidelities[idx]), reverse=True)
        primary_idxs.append(ranked[0])
        seen_signers = {signer_ids[ranked[0]]}
        for idx in ranked[1:]:
            if signer_ids[idx] not in seen_signers:
                diverse_signer_extras.append(idx)
                seen_signers.add(signer_ids[idx])
            else:
                same_signer_extras.append(idx)

    diverse_signer_extras.sort(key=lambda idx: float(fidelities[idx]), reverse=True)
    same_signer_extras.sort(key=lambda idx: float(fidelities[idx]), reverse=True)
    extra_idxs = diverse_signer_extras + same_signer_extras
    max_pairs = 64
    selected_idxs = primary_idxs + extra_idxs[: max(0, max_pairs - len(primary_idxs))]

    def _build_payload(idxs: List[int], dec: int) -> Dict[str, Any]:
        obs_list: List[Dict[str, Any]] = []
        pov_list: List[Dict[str, Any]] = []
        for out_i, src_i in enumerate(idxs):
            lbl = label_names[src_i]
            cls_idx = int(labels[src_i])
            vid = video_ids[src_i]
            sid = signer_ids[src_i]
            label_vi = name_to_vi.get(lbl, lbl)
            obs_list.append({
                "id": f"obs_clean_{lbl}_{out_i:03d}",
                "class_index": cls_idx,
                "label": lbl,
                "label_vi": label_vi,
                "split": "train_only",
                "camera_view": "observer",
                "featureLayout": "observer_162",
                "signer_id": sid,
                "video_id": vid,
                "fidelity_score": round(float(fidelities[src_i]), 4),
                "sequence": _round_seq(seqs[src_i], decimals=dec),
            })
            for pitch in pov_pitches_deg:
                p_seq = (
                    pov45[src_i]
                    if abs(float(pitch) - 45.0) < 1e-3
                    else convert_observer_seq_to_pov(seqs[src_i], pitch_deg=float(pitch))
                )
                pov_list.append({
                    "id": f"pov{int(round(float(pitch)))}_clean_{lbl}_{out_i:03d}",
                    "class_index": cls_idx,
                    "label": lbl,
                    "label_vi": label_vi,
                    "split": "train_only",
                    "camera_view": "pov",
                    "pov_pitch_deg": float(pitch),
                    "featureLayout": "pov_162",
                    "signer_id": sid,
                    "video_id": vid,
                    "fidelity_score": round(float(fidelities[src_i]), 4),
                    "sequence": _round_seq(p_seq, decimals=dec),
                })

        return {
            "metadata": {
                "version": f"2.0.0-verified-q1q4",
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "split": "train_only",
                "signer_disjoint": True,
                "video_disjoint": True,
                "featureLayout": {"observer": "observer_162", "pov": "pov_162"},
                "seqLen": TIME_STEPS,
                "featureDim": OBSERVER_DIM,
                "precisionDecimals": dec,
                "numClasses": len(class_list),
                "observerTemplateCount": len(obs_list),
                "povTemplateCount": len(pov_list),
                "povPitchAnglesDeg": [float(p) for p in pov_pitches_deg],
                "trainSigners": sorted(set(signer_ids[i] for i in idxs)),
                "excludedHoldoutSigners": sorted(holdout_signers),
                "source": "data/pipeline/verified/verified_train.npz (Q1-Q4 verified train-only MediaPipe)",
                "replaces": "public/models/real_vsl_templates.json (kept on disk for backward compat; known M3 hand corruption)",
                "classes": class_list,
            },
            "observer": obs_list,
            "pov": pov_list,
        }

    # Shrink gracefully if JSON exceeds max_size_mb
    chosen_dec = decimals
    chosen_idxs = list(selected_idxs)
    raw_text = ""
    max_bytes = int(max_size_mb * 1024 * 1024)
    while True:
        payload = _build_payload(chosen_idxs, chosen_dec)
        raw_text = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        if len(raw_text.encode("utf-8")) <= max_bytes:
            break
        if len(chosen_idxs) > len(primary_idxs):
            chosen_idxs = chosen_idxs[: max(len(primary_idxs), len(chosen_idxs) - 4)]
        elif chosen_dec > 3:
            chosen_dec = 3
        else:
            break

    output_json.parent.mkdir(parents=True, exist_ok=True)
    output_json.write_text(raw_text, encoding="utf-8")
    size_bytes = output_json.stat().st_size
    if size_bytes > int(4.0 * 1024 * 1024):
        raise RuntimeError(f"vsl_clean_templates.json exceeded 4.0 MB cap: {size_bytes} bytes")

    return {
        "output_path": str(output_json.as_posix()),
        "size_bytes": size_bytes,
        "size_mb": round(size_bytes / (1024 * 1024), 3),
        "precision_decimals": chosen_dec,
        "observer_templates": len(payload["observer"]),
        "pov_templates": len(payload["pov"]),
        "num_classes": len(class_list),
        "split": "train_only",
        "signer_disjoint": True,
        "video_disjoint": True,
    }


def merge_shards_and_run_audit(
    processed_dir: Path = Path("data/processed"),
    shards_dir: Path = SHARDS_DIR,
    extra_shards_dirs: Sequence[Path] = (),
    verified_dir: Path = VERIFIED_DIR,
    quarantine_dir: Path = QUARANTINE_DIR,
    report_path: Path = QUERY_AUDIT_REPORT_JSON,
    clean_templates_path: Path = Path("public/models/vsl_clean_templates.json"),
    raw_youtube_dir: Path = Path("data/raw/youtube_vsl_v4"),
    youtube_manifest_path: Path = Path("data/manifests/vsl_youtube_sources.json"),
    update_templates: bool = True,
) -> Dict[str, Any]:
    """
    End-to-end Phase 2 merge & Q1..Q4 adversarial audit:
    1. Verify existing benchmark train/val/test disjointness.
    2. Load existing verified splits + `web_lecture_extra_train.npz` + `online_vsl_gallery.npz`.
    3. Load all completed shard windows from `shards_dir`; trim idle edges, run Q1/Q2/Q4 gates,
       quarantine failing or holdout-overlapping windows into `quarantine_dir`.
    4. Enrich all verified splits with POV45 (and POV35/55 for train), 92-D geometry tensors,
       and 84-D static pose descriptors.
    5. Run full Q1..Q4 audit, write `query_audit_q1_q4.json` & `verified_metadata.json`,
       and optionally update `public/models/vsl_clean_templates.json` (<= 4.0 MB, 0 leakage).
    """
    train_npz = processed_dir / "online_vsl_train.npz"
    val_npz = processed_dir / "online_vsl_val.npz"
    test_npz = processed_dir / "online_vsl_test.npz"
    gallery_npz = processed_dir / "online_vsl_gallery.npz"
    extra_train_npz = processed_dir / "web_lecture_extra_train.npz"
    metadata_json = processed_dir / "online_vsl_metadata.json"

    disjoint_proof = verify_train_only_disjoint(train_npz, val_npz, test_npz)
    meta = json.loads(metadata_json.read_text(encoding="utf-8"))
    idx_to_name = {int(k): str(v["name"]) for k, v in meta.items()}
    name_to_idx = {str(v["name"]): int(k) for k, v in meta.items()}

    def _load_split_npz(path: Path) -> Dict[str, Any]:
        with np.load(path, allow_pickle=False) as d:
            seqs = d["sequences"].astype(np.float32)
            n = len(seqs)
            nmm = (
                d["nmm_sequences"].astype(np.float32)
                if "nmm_sequences" in d.files
                else np.zeros((n, TIME_STEPS, NMM_DIM), dtype=np.float32)
            )
            labels = d["labels"].astype(np.int64)
            label_names = (
                [str(x) for x in d["label_names"].tolist()]
                if "label_names" in d.files
                else [idx_to_name.get(int(c), f"class_{int(c)}") for c in labels.tolist()]
            )
            video_ids = [str(x) for x in d["video_ids"].tolist()]
            signer_ids = [str(x) for x in d["signer_ids"].tolist()]
        return {
            "sequences": seqs,
            "nmm_sequences": nmm,
            "labels": labels,
            "label_names": label_names,
            "video_ids": video_ids,
            "signer_ids": signer_ids,
        }

    base_train = _load_split_npz(train_npz)
    base_val = _load_split_npz(val_npz)
    base_test = _load_split_npz(test_npz)
    base_gallery = _load_split_npz(gallery_npz) if gallery_npz.exists() else None

    holdout_signers = set(base_val["signer_ids"]) | set(base_test["signer_ids"])
    holdout_videos = set(base_val["video_ids"]) | set(base_test["video_ids"])

    # Track provenance for Q1 audit
    train_berrs: List[float] = [0.0] * len(base_train["sequences"])
    train_srcs: List[str] = ["benchmark_online_vsl_train"] * len(base_train["sequences"])

    # Merge existing web_lecture_extra_train.npz safely (train-only, zero holdout overlap)
    extra_train_added = 0
    quarantined_records: List[Dict[str, Any]] = []
    quarantined_seqs: List[np.ndarray] = []

    if extra_train_npz.exists():
        ex = _load_split_npz(extra_train_npz)
        for i in range(len(ex["sequences"])):
            sid = ex["signer_ids"][i]
            vid = ex["video_ids"][i]
            seq_i = ex["sequences"][i]
            if sid in holdout_signers or vid in holdout_videos:
                quarantined_seqs.append(seq_i)
                quarantined_records.append({
                    "source": "web_lecture_extra_train",
                    "video_id": vid,
                    "signer_id": sid,
                    "label_name": ex["label_names"][i],
                    "reasons": ["Q4_holdout_leakage_guard"],
                })
                continue
            q2 = audit_q2_window(seq_i)
            if not q2.passed:
                quarantined_seqs.append(seq_i)
                quarantined_records.append({
                    "source": "web_lecture_extra_train",
                    "video_id": vid,
                    "signer_id": sid,
                    "label_name": ex["label_names"][i],
                    "reasons": [f"Q2:{r}" for r in q2.reasons],
                })
                continue
            base_train["sequences"] = np.concatenate([base_train["sequences"], seq_i[None, ...]], axis=0)
            base_train["nmm_sequences"] = np.concatenate(
                [base_train["nmm_sequences"], ex["nmm_sequences"][i : i + 1]], axis=0
            )
            base_train["labels"] = np.concatenate([base_train["labels"], ex["labels"][i : i + 1]], axis=0)
            base_train["label_names"].append(ex["label_names"][i])
            base_train["video_ids"].append(vid)
            base_train["signer_ids"].append(sid)
            train_berrs.append(0.0)
            train_srcs.append("web_lecture_extra_train")
            extra_train_added += 1

    # Merge completed shard windows across all shard roots with Q1/Q2/Q4 quarantine gating
    all_shards_dirs: List[Path] = [Path(shards_dir)] + [Path(d) for d in extra_shards_dirs]
    yt_lookup = _load_youtube_source_lookup(youtube_manifest_path)
    shard_summaries, shard_candidates = _extract_shard_windows(
        all_shards_dirs, name_to_idx, yt_source_lookup=yt_lookup
    )
    shard_added_to_train = 0
    shard_pool_seqs: List[np.ndarray] = []
    shard_pool_nmm: List[np.ndarray] = []
    shard_pool_labels: List[int] = []
    shard_pool_names: List[str] = []
    shard_pool_vids: List[str] = []
    shard_pool_sids: List[str] = []
    best_robot_3d_by_slug: Dict[str, Dict[str, Any]] = {}

    # Track already-seen (video_id, label_name, seq_digest) to prevent duplicates across sources
    seen_train_digests: Set[Tuple[str, str, bytes]] = set()
    for i in range(len(base_train["sequences"])):
        digest = np.round(base_train["sequences"][i], 3).tobytes()
        seen_train_digests.add((base_train["video_ids"][i], base_train["label_names"][i], digest))

    for cand in shard_candidates:
        sid = cand["signer_id"]
        vid = cand["video_id"]
        raw_seq = cand["sequence"]
        nmm_seq = cand.get("nmm_sequence", np.zeros((TIME_STEPS, NMM_DIM), dtype=np.float32))
        trimmed_seq = _trim_idle_edges_162(raw_seq)

        if cand.get("is_intro_banner"):
            quarantined_seqs.append(trimmed_seq)
            quarantined_records.append({
                "source": cand["source"],
                "video_id": vid,
                "signer_id": sid,
                "label_name": cand["label_name"],
                "reasons": ["Q1:intro_banner_excluded"],
            })
            continue

        # Q4 leakage guard against holdout splits (strict on benchmark train; also guard shard pool)
        is_holdout = (sid in holdout_signers) or (vid in holdout_videos)
        if is_holdout and cand["benchmark_class_index"] >= 0:
            quarantined_seqs.append(trimmed_seq)
            quarantined_records.append({
                "source": cand["source"],
                "video_id": vid,
                "signer_id": sid,
                "label_name": cand["label_name"],
                "reasons": ["Q4_holdout_leakage_guard"],
            })
            continue

        q1 = audit_q1_window(
            trimmed_seq,
            boundary_error_sec=cand["boundary_error_sec"],
            alignment_source=cand["source"],
            min_hand_presence=0.85,
            max_boundary_error_sec=0.30,
        )
        q2 = audit_q2_window(trimmed_seq, min_confidence=0.70, min_fidelity_pct=90.0)

        if not q1.passed or not q2.passed:
            reasons = [f"Q1:{r}" for r in q1.reasons] + [f"Q2:{r}" for r in q2.reasons]
            quarantined_seqs.append(trimmed_seq)
            quarantined_records.append({
                "source": cand["source"],
                "video_id": vid,
                "signer_id": sid,
                "label_name": cand["label_name"],
                "hand_presence_ratio": q1.hand_presence_ratio,
                "fidelity_pct": q2.fidelity_pct,
                "reasons": reasons,
            })
            continue

        # Record best Q1+Q2-verified holdout-free 3D window per semantic slug for @robot
        lm3d = cand.get("landmarks_3d")
        slug_name = cand["label_name"]
        if (
            not is_holdout
            and lm3d is not None
            and slug_name
            and not slug_name.startswith("active_window_")
            and not slug_name.startswith("yt_phrase_")
        ):
            q_score = round(float(q2.fidelity_pct / 100.0), 4)
            prev = best_robot_3d_by_slug.get(slug_name)
            if prev is None or q_score > prev["quality_score"]:
                best_robot_3d_by_slug[slug_name] = {
                    "slug": slug_name,
                    "pose_key": slug_name,
                    "label_vi": str(cand.get("label_vi") or slug_name.replace("_", " ")),
                    "source_video_id": vid,
                    "signer_id": sid,
                    "quality_score": q_score,
                    "landmarks_3d": lm3d,
                }

        if cand["benchmark_class_index"] >= 0:
            digest = np.round(trimmed_seq, 3).tobytes()
            dedup_key = (vid, cand["label_name"], digest)
            if dedup_key in seen_train_digests:
                continue
            seen_train_digests.add(dedup_key)
            base_train["sequences"] = np.concatenate([base_train["sequences"], trimmed_seq[None, ...]], axis=0)
            base_train["nmm_sequences"] = np.concatenate(
                [base_train["nmm_sequences"], nmm_seq[None, ...]], axis=0
            )
            base_train["labels"] = np.concatenate(
                [base_train["labels"], np.array([cand["benchmark_class_index"]], dtype=np.int64)], axis=0
            )
            base_train["label_names"].append(cand["label_name"])
            base_train["video_ids"].append(vid)
            base_train["signer_ids"].append(sid)
            train_berrs.append(cand["boundary_error_sec"])
            train_srcs.append(cand["source"])
            shard_added_to_train += 1
        else:
            # Non-benchmark vocabulary window: quarantine holdout signers too so shard_pool stays 100% holdout-free
            if is_holdout:
                quarantined_seqs.append(trimmed_seq)
                quarantined_records.append({
                    "source": cand["source"],
                    "video_id": vid,
                    "signer_id": sid,
                    "label_name": cand["label_name"],
                    "reasons": ["Q4_holdout_signer_excluded_from_pool"],
                })
                continue
            shard_pool_seqs.append(trimmed_seq)
            shard_pool_nmm.append(nmm_seq)
            shard_pool_labels.append(-1)
            shard_pool_names.append(cand["label_name"])
            shard_pool_vids.append(vid)
            shard_pool_sids.append(sid)

    # Enrich verified splits with POV45, 92-D geometry, and 84-D static pose
    verified_train = _enrich_split_arrays(
        base_train["sequences"],
        base_train["nmm_sequences"],
        base_train["labels"],
        base_train["label_names"],
        base_train["video_ids"],
        base_train["signer_ids"],
        include_multiview_pov=True,
    )
    verified_val = _enrich_split_arrays(
        base_val["sequences"],
        base_val["nmm_sequences"],
        base_val["labels"],
        base_val["label_names"],
        base_val["video_ids"],
        base_val["signer_ids"],
        include_multiview_pov=False,
    )
    verified_test = _enrich_split_arrays(
        base_test["sequences"],
        base_test["nmm_sequences"],
        base_test["labels"],
        base_test["label_names"],
        base_test["video_ids"],
        base_test["signer_ids"],
        include_multiview_pov=False,
    )

    verified_gallery = None
    if base_gallery is not None:
        verified_gallery = _enrich_split_arrays(
            base_gallery["sequences"],
            base_gallery["nmm_sequences"],
            base_gallery["labels"],
            base_gallery["label_names"],
            base_gallery["video_ids"],
            base_gallery["signer_ids"],
            include_multiview_pov=False,
        )

    verified_shard_pool = _enrich_split_arrays(
        np.stack(shard_pool_seqs, axis=0) if shard_pool_seqs else np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32),
        np.stack(shard_pool_nmm, axis=0) if shard_pool_nmm else np.zeros((0, TIME_STEPS, NMM_DIM), dtype=np.float32),
        np.asarray(shard_pool_labels, dtype=np.int64),
        shard_pool_names,
        shard_pool_vids,
        shard_pool_sids,
        include_multiview_pov=False,
    )

    # Run full Q1..Q4 adversarial verification suite (strict_raise_q4=True enforces 0 leakage)
    audit_results = run_full_q1_q4_audit(
        splits={"train": verified_train, "val": verified_val, "test": verified_test},
        boundary_errors_by_split={
            "train": train_berrs,
            "val": [0.0] * len(verified_val["sequences"]),
            "test": [0.0] * len(verified_test["sequences"]),
        },
        alignment_sources_by_split={
            "train": train_srcs,
            "val": ["benchmark_online_vsl_val"] * len(verified_val["sequences"]),
            "test": ["benchmark_online_vsl_test"] * len(verified_test["sequences"]),
        },
        strict_raise_q4=True,
    )

    # Save verified datasets atomically
    saved_paths: Dict[str, str] = {}
    saved_paths["train"] = str(_save_npz_atomic(verified_dir / "verified_train.npz", verified_train).as_posix())
    saved_paths["val"] = str(_save_npz_atomic(verified_dir / "verified_val.npz", verified_val).as_posix())
    saved_paths["test"] = str(_save_npz_atomic(verified_dir / "verified_test.npz", verified_test).as_posix())
    if verified_gallery is not None:
        saved_paths["gallery"] = str(
            _save_npz_atomic(verified_dir / "verified_gallery.npz", verified_gallery).as_posix()
        )
    saved_paths["shard_pool"] = str(
        _save_npz_atomic(verified_dir / "verified_shard_pool.npz", verified_shard_pool).as_posix()
    )

    # Export Q1+Q2 verified 3D robot windows + verified_3d_manifest.json aligned with @robot's s07_robot_compile
    robot_3d_dir = verified_dir / "robot_3d_windows"
    robot_3d_dir.mkdir(parents=True, exist_ok=True)
    for stale_npz in robot_3d_dir.glob("*.npz"):
        stale_npz.unlink()
    robot_3d_manifest_entries: List[Dict[str, Any]] = []
    for slug_key in sorted(best_robot_3d_by_slug.keys()):
        item = best_robot_3d_by_slug[slug_key]
        lm3d = item["landmarks_3d"]
        if len(slug_key) <= 52:
            safe_fname = f"{slug_key}.npz"
        else:
            slug_hash = hashlib.sha1(slug_key.encode("utf-8")).hexdigest()[:8]
            safe_fname = f"{slug_key[:48]}_{slug_hash}.npz"
        npz_payload: Dict[str, Any] = {
            "left_hand_3d": np.asarray(lm3d["left_hand_3d"], dtype=np.float32),
            "right_hand_3d": np.asarray(lm3d["right_hand_3d"], dtype=np.float32),
            "nmm_frames": np.asarray(lm3d["nmm_frames"], dtype=np.float32),
            "timestamps_sec": np.asarray(lm3d["timestamps_sec"], dtype=np.float32),
            "label": np.asarray(slug_key),
            "youtube_id": np.asarray(str(lm3d["youtube_id"])),
        }
        if lm3d.get("pose_3d") is not None:
            npz_payload["pose_3d"] = np.asarray(lm3d["pose_3d"], dtype=np.float32)
        if lm3d.get("pose_upper_3d") is not None:
            npz_payload["pose_upper_3d"] = np.asarray(lm3d["pose_upper_3d"], dtype=np.float32)
        if lm3d.get("hand_present") is not None:
            npz_payload["hand_present"] = np.asarray(lm3d["hand_present"], dtype=np.bool_)
        _save_npz_atomic(robot_3d_dir / safe_fname, npz_payload)
        robot_3d_manifest_entries.append({
            "file": safe_fname,
            "slug": item["slug"],
            "pose_key": item["pose_key"],
            "label_vi": item["label_vi"],
            "source_video_id": item["source_video_id"],
            "signer_id": item["signer_id"],
            "quality_score": item["quality_score"],
        })
    robot_3d_manifest_path = verified_dir / "verified_3d_manifest.json"
    robot_3d_manifest_path.write_text(
        json.dumps(
            {
                "version": PIPELINE_VERSION,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "zero_holdout_leakage": True,
                "window_count": len(robot_3d_manifest_entries),
                "windows": robot_3d_manifest_entries,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    saved_paths["robot_3d_manifest"] = str(robot_3d_manifest_path.as_posix())
    saved_paths["robot_3d_windows_dir"] = str(robot_3d_dir.as_posix())

    # Write quarantine artifacts
    quarantine_dir.mkdir(parents=True, exist_ok=True)
    q_arr = (
        np.stack(quarantined_seqs, axis=0).astype(np.float32)
        if quarantined_seqs
        else np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    )
    q_npz_path = _save_npz_atomic(
        quarantine_dir / "quarantined_windows.npz",
        {
            "sequences": q_arr,
            "video_ids": np.asarray([r["video_id"] for r in quarantined_records]),
            "signer_ids": np.asarray([r["signer_id"] for r in quarantined_records]),
            "label_names": np.asarray([r["label_name"] for r in quarantined_records]),
        },
    )
    q_manifest_path = quarantine_dir / "quarantine_manifest.json"
    q_manifest_path.write_text(
        json.dumps(
            {
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "quarantined_count": len(quarantined_records),
                "quarantined_npz": str(q_npz_path.as_posix()),
                "entries": quarantined_records,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    # Update public/models/vsl_clean_templates.json if requested
    templates_summary: Optional[Dict[str, Any]] = None
    if update_templates:
        templates_summary = update_clean_templates_bounded(
            verified_train=verified_train,
            holdout_signers=holdout_signers,
            holdout_videos=holdout_videos,
            metadata_json=metadata_json,
            output_json=clean_templates_path,
        )

    # Check leftover raw videos
    leftover_raw = list_leftover_media_files(raw_youtube_dir)
    gitignore_exists = (raw_youtube_dir / ".gitignore").exists()

    # Write verified_metadata.json contract for @trainer and @robot
    verified_metadata = {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "paths": saved_paths,
        "quarantine": {
            "count": len(quarantined_records),
            "npz": str(q_npz_path.as_posix()),
            "manifest": str(q_manifest_path.as_posix()),
        },
        "feature_contract": {
            "time_steps": TIME_STEPS,
            "observer_dim": OBSERVER_DIM,
            "pov_dim": OBSERVER_DIM,
            "pov_pitches_deg": list(OV5647_POV_PITCHES_DEG),
            "nmm_dim": NMM_DIM,
            "geometry_dim": GEOMETRY_DIM,
            "static_pose_dim": STATIC_POSE_DIM,
            "geometry_schema": GEOMETRY_FEATURE_SCHEMA,
            "npz_keys": {
                "train": sorted(verified_train.keys()),
                "val": sorted(verified_val.keys()),
                "test": sorted(verified_test.keys()),
            },
        },
        "split_counts": {
            "train": int(len(verified_train["sequences"])),
            "val": int(len(verified_val["sequences"])),
            "test": int(len(verified_test["sequences"])),
            "gallery": int(len(verified_gallery["sequences"])) if verified_gallery is not None else 0,
            "shard_pool": int(len(verified_shard_pool["sequences"])),
            "extra_web_lecture_added_to_train": extra_train_added,
            "shard_windows_added_to_train": shard_added_to_train,
        },
        "num_benchmark_classes": len(meta),
        "classes": meta,
        "zero_leakage_verified": True,
        "base_disjoint_proof": disjoint_proof,
    }
    verified_meta_path = verified_dir / "verified_metadata.json"
    verified_meta_path.write_text(json.dumps(verified_metadata, ensure_ascii=False, indent=2), encoding="utf-8")

    # Assemble & write query_audit_q1_q4.json
    full_report = {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "verified_dataset_paths": saved_paths,
        "verified_metadata_path": str(verified_meta_path.as_posix()),
        "shards_discovered": shard_summaries,
        "shard_candidates_total": len(shard_candidates),
        "shard_windows_added_to_train": shard_added_to_train,
        "shard_windows_added_to_pool": int(len(verified_shard_pool["sequences"])),
        "extra_web_lecture_added_to_train": extra_train_added,
        "quarantined_count": len(quarantined_records),
        "quarantine_manifest_path": str(q_manifest_path.as_posix()),
        "raw_youtube_cleanup_check": {
            "raw_dir": str(raw_youtube_dir.as_posix()),
            "leftover_video_files": [str(p.as_posix()) for p in leftover_raw],
            "leftover_video_count": len(leftover_raw),
            "gitignore_preserved": gitignore_exists,
        },
        "clean_templates_summary": templates_summary,
        "audit": audit_results,
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(full_report, ensure_ascii=False, indent=2), encoding="utf-8")
    return full_report


def main() -> None:
    parser = argparse.ArgumentParser(description="Merge VSL shards & run Q1..Q4 adversarial audit")
    parser.add_argument("--no-templates", action="store_true", help="Skip updating vsl_clean_templates.json")
    parser.add_argument(
        "--extra-shards-dir",
        action="append",
        default=[],
        help="Additional shard root directories (e.g. data/pipeline/shards_168)",
    )
    parser.add_argument(
        "--report",
        default=str(QUERY_AUDIT_REPORT_JSON.as_posix()),
        help="Output JSON report path",
    )
    args = parser.parse_args()
    extra_dirs = [Path(p) for p in args.extra_shards_dir]
    report = merge_shards_and_run_audit(
        extra_shards_dirs=extra_dirs,
        report_path=Path(args.report),
        update_templates=not args.no_templates,
    )
    summary = {
        "overall_gate_pass": report["audit"]["overall_gate_pass"],
        "split_counts": {
            "train_q1_windows": report["audit"]["Q1"]["by_split"]["train"]["total_windows"],
            "val_q1_windows": report["audit"]["Q1"]["by_split"]["val"]["total_windows"],
            "test_q1_windows": report["audit"]["Q1"]["by_split"]["test"]["total_windows"],
            "shard_pool": report["shard_windows_added_to_pool"],
            "quarantined": report["quarantined_count"],
        },
        "Q1_mean_hand_presence_pct": report["audit"]["Q1"]["mean_hand_presence_pct"],
        "Q2_mean_fidelity_pct": report["audit"]["Q2"]["mean_fidelity_pct"],
        "Q3_confusable_pairs": report["audit"]["Q3"]["confusable_pairs_count"],
        "Q4_zero_leakage_passed": report["audit"]["Q4"]["zero_leakage_passed"],
        "Q4_needs_more_signers_count": report["audit"]["Q4"]["needs_more_signers_count"],
        "clean_templates": report["clean_templates_summary"],
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
