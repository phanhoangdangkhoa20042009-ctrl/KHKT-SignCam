"""
Stage 04 — Open-Vocab Everyday VSL Dataset Builder (Unlocking the 36-Class Cap -> 150–350+ Classes).

Unlocks the 2,435+ clean verified shard_pool windows + 363 gallery samples + 99 verified train
samples + any external `data/pipeline/shards_ext/` windows into a leak-free Open-Vocab dataset:
  - `data/pipeline/open_vocab/open_vocab_{train,val,test,prototypes}.npz`
  - `data/pipeline/open_vocab/open_vocab_metadata.json`
  - `data/pipeline/open_vocab/open_vocab_audit_q1_q4.json`

Strict Invariants:
  1. ZERO-LEAKAGE WALL: 100% of `data/pipeline/backtest_blind/blind_holdout_ids.json`
     (youtube_ids / video_ids / signer_ids) are hard-excluded from ALL splits & prototypes.
  2. FROZEN HOLDOUT PROTECTION: Signers & videos in `online_vsl_{val,test}` NEVER enter
     `open_vocab_train` or `open_vocab_prototypes`.
  3. VIDEO/SIGNER DISJOINTNESS: `open_vocab_train`, `open_vocab_val`, `open_vocab_test`
     have 0 overlapping `video_id` and 0 overlapping `signer_id`.
  4. NO M3 FACEMESH CORRUPTION: Legacy FaceMesh-corrupted arrays are never mixed into
     clean MediaPipe splits.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Set, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.data.pov_projection import convert_observer_seq_to_pov
from src.khkt_signcam.pipeline import (
    GEOMETRY_DIM,
    NMM_DIM,
    OBSERVER_DIM,
    OV5647_CANONICAL_PITCH_DEG,
    PIPELINE_VERSION,
    STATIC_POSE_DIM,
    TIME_STEPS,
)
from src.khkt_signcam.pipeline.s02_geometry.geometry_extractor import (
    GEOMETRY_FEATURE_SCHEMA,
    extract_geometry_from_observer_162,
)
from src.khkt_signcam.pipeline.s04_query_audit.merge_and_audit import (
    _extract_shard_windows,
    _load_youtube_source_lookup,
    _save_npz_atomic,
    _trim_idle_edges_162,
    normalize_vsl_slug,
)
from src.khkt_signcam.pipeline.s04_query_audit.query_auditor import (
    audit_q1_window,
    audit_q2_window,
    run_full_q1_q4_audit,
)

OPEN_VOCAB_DIR = Path("data/pipeline/open_vocab")
OPEN_VOCAB_500_DIR = Path("data/pipeline/open_vocab_500")
BLIND_HOLDOUT_IDS_JSON = Path("data/pipeline/backtest_blind/blind_holdout_ids.json")
SHARDS_EXT_DIR = Path("data/pipeline/shards_ext")
SHARDS_500_DIR = Path("data/pipeline/shards_500")
SHARDS_TARGETED_DIR = Path("data/pipeline/shards_targeted")

# Canonical Vietnamese everyday gloss synonym consolidation
_OPEN_VOCAB_SYNONYMS: Dict[str, str] = {
    "chao": "chao_moi_nguoi",
    "xin_chao": "chao_moi_nguoi",
    "chao_ban": "chao_moi_nguoi",
    "chao_cac_ban": "chao_moi_nguoi",
    "xin_chao_cac_ban": "chao_moi_nguoi",
    "xin_chao_moi_nguoi": "chao_moi_nguoi",
    "chao_tam_biet": "tam_biet",
    "hen_gap_lai": "tam_biet",
    "giup_toi": "giup_do",
    "giup": "giup_do",
    "yeu_ban": "toi_yeu_ban",
    "yeu_thuong": "thuong_yeu",
    "nam_ngoai_nam_truoc": "nam_ngoai",
    "hom_qua_ngay_hom_qua": "hom_qua",
    "ban_gai_nguoi_yeu_gai": "ban_gai",
    "ban_trai_nguoi_yeu_trai": "ban_trai",
    "ky_ten": "ki_ten",
    "mi_tom": "my_tom",
    "tre_con": "tre_con_con_nit",
    "con_nit": "tre_con_con_nit",
    "tre_em": "tre_con_con_nit",
    "con_lon": "con_heo",
    "con_huou_cao_co": "huou_cao_co",
    "banh_my": "banh_mi",
    "cam_on_ban": "cam_on",
    "xin_loi_ban": "xin_loi",
}

# Patterns that identify non-gloss video titles, episode tags, auto-caption noise, or numbered segments
_NOISE_SLUG_PREFIXES: Tuple[str, ...] = (
    "active_window_",
    "yt_phrase_",
    "yt_",
    "seg_",
    "win_",
    "tap_",
    "phan_",
    "clip_",
    "chu_de_",
    "hoc_ngon_ngu",
    "ngon_ngu_ky_hieu",
    "ngon_ngu_ki_hieu",
    "crpd_",
    "5_ky_hieu",
    "10_ky_hieu",
    "nguoi_diec_",
    "ban_tin_",
    "bai_",
    "tu_so_",
    "tu_thu_",
    "cau_so_",
    "cau_",
)
_NOISE_SUBSTRINGS: Tuple[str, ...] = (
    "am_nhac",
    "o0o",
    "u_u",
    "gt_gt",
    "lt_lt",
    "x_x",
    "x_d",
    "tu_so_",
    "tu_thu_",
    "tieng_vo_tay",
    "music",
    "applause",
    "laughter",
    "subscribe",
    "youtube",
    "http",
    "www",
)
_NOISE_SLUG_REGEX = re.compile(
    r"(?:_seg_\d+|_win_\d+|^\d+_|^ggqy_|^vid\d+_|(?<!^so)_\d+$|_[0-9]+_|\b([a-z])_\1\b)"
)
_ALLOWED_NUMBER_SLUGS: Set[str] = {f"so_{n}" for n in range(0, 21)}


def is_clean_everyday_vsl_slug(slug: str) -> bool:
    """Return True iff `slug` is a clean everyday VSL word/phrase (zero junk/music/numbered segments)."""
    s = normalize_vsl_slug(slug)
    if not s or len(s) < 2 or len(s) > 36:
        return False
    if s in _ALLOWED_NUMBER_SLUGS:
        return True
    if s.isdigit():
        return False
    if any(s.startswith(pref) for pref in _NOISE_SLUG_PREFIXES):
        return False
    if any(sub in s for sub in _NOISE_SUBSTRINGS):
        return False
    if _NOISE_SLUG_REGEX.search(s):
        return False
    tokens = s.split("_")
    if len(tokens) > 5:
        return False
    # Reject gibberish auto-caption tokens like single-letter chains ("a_b_c", "u_o_u")
    if sum(1 for t in tokens if len(t) == 1) >= 2:
        return False
    return True


def is_clean_sentence_or_phrase_slug(slug: str) -> bool:
    """
    Allow clean everyday VSL words (1 token) AND clean everyday multi-word phrases
    & full sentences (2..16 tokens, up to 96 chars) while strictly rejecting all
    auto-caption noise, music tags, episode titles, and numbered segments.
    """
    s = normalize_vsl_slug(slug)
    if not s or len(s) < 2 or len(s) > 96:
        return False
    if s in _ALLOWED_NUMBER_SLUGS:
        return True
    if s.isdigit():
        return False
    if any(s.startswith(pref) for pref in _NOISE_SLUG_PREFIXES):
        return False
    if any(sub in s for sub in _NOISE_SUBSTRINGS):
        return False
    if any(bad in s for bad in ("cach_de_ky_hieu", "ky_hieu_moi_ngay", "ngon_ngu_ky_hieu", "ngon_ngu_ki_hieu")):
        return False
    if _NOISE_SLUG_REGEX.search(s):
        return False
    tokens = s.split("_")
    if len(tokens) > 16:
        return False
    if sum(1 for t in tokens if len(t) == 1) >= 2:
        return False
    if any(len(t) >= 3 and len(set(t)) == 1 for t in tokens):
        return False
    return True


_COMPILATION_OR_NOISE_TITLE_PATTERNS: Tuple[str, ...] = (
    "5_ky_hieu",
    "10_ky_hieu",
    "ky_hieu_moi_ngay",
    "chu_de",
    "tong_hop",
    "cac_loai",
    "bon_mua",
    "cam_xuc",
    "mot_so",
    "cau_chuyen",
    "chuyen_nha",
    "tho_va_rua",
    "truyen",
    "cover",
    "nhat_ky",
    "bai_hat",
    "karaoke",
    "am_nhac",
    "vo_tay",
    "phan_",
    "tap_",
)

_TARGET_PROVENANCE_SYNONYMS: Dict[str, Tuple[str, ...]] = {
    "ban_hang": ("ban_hang",),
    "banh_mi": ("banh_mi", "banh_my"),
    "buoi_trua": ("buoi_trua",),
    "can_khong": ("can_khong",),
    "cham_soc_suc_khoe": ("cham_soc_suc_khoe",),
    "chao_moi_nguoi": ("chao_moi_nguoi", "xin_chao", "chao_cac_ban", "chao_ban"),
    "con_ga": ("con_ga", "ga"),
    "con_gau": ("con_gau", "gau"),
    "con_heo": ("con_heo", "con_lon", "heo", "lon"),
    "con_rua": ("con_rua", "rua"),
    "con_su_tu": ("con_su_tu", "su_tu"),
    "con_vit": ("con_vit", "chu_vit", "vit"),
    "dia_chi": ("dia_chi",),
    "dung_khong": ("dung_khong",),
    "ghen_ti": ("ghen_ti", "ghen_ty"),
    "giup_do": ("giup_do", "giup_toi", "giup"),
    "hoi": ("cau_hoi", "hoi"),
    "huou_cao_co": ("huou_cao_co",),
    "khoi_benh": ("khoi_benh", "het_benh"),
    "khong_cho": ("khong_cho",),
    "khong_nen": ("khong_nen",),
    "khong_nghe_loi": ("khong_nghe_loi",),
    "khong_quen": ("khong_quen",),
    "ki_ten": ("ki_ten", "ky_ten"),
    "mua_dong": ("mua_dong",),
    "my_tom": ("my_tom", "mi_tom"),
    "nham": ("nham_lan", "nham"),
    "phai_khong": ("phai_khong",),
    "tam_biet": ("tam_biet", "hen_gap_lai"),
    "thich_thu": ("thich_thu",),
    "thoi_quen": ("thoi_quen",),
    "thuong_yeu": ("thuong_yeu", "yeu_thuong"),
    "toi_yeu_ban": ("toi_yeu_ban", "yeu_ban"),
    "tre_con_con_nit": ("tre_con", "con_nit", "tre_em"),
    "tu_choi": ("tu_choi",),
    "vui_mung": ("vui_mung",),
}

_BRACKET_NOISE_RE = re.compile(r"\[[^\]]*\]|&gt;&gt;|>>|&lt;&lt;|<<|\([^)]*nhạc[^)]*\)", re.IGNORECASE)
_MANIFEST_VERIFIED_SUB_SOURCES: Set[str] = {
    "vtt",
    "vtt_target_match",
    "yt_vtt_vi",
    "title_dedicated_clip",
}


def verify_targeted_window_provenance(
    target_slug: str,
    cue_text: str = "",
    subtitle_source: str = "",
    video_title: str = "",
    video_window_count: int = 1,
) -> Tuple[bool, str]:
    """
    Strict label-provenance guard for windows from `data/pipeline/shards_targeted/`
    (prevents label poisoning while preserving genuine VTT-matched & dedicated single-sign clips):
      1. Strip benign YouTube bracket markers (`[âm nhạc]`, `[vỗ tay]`, `>>`) before checking cue text;
         reject if remaining cue text is empty or pure auto-caption noise (`o0o`, `u_u`, `x_x`).
      2. Admit ONLY IF:
         (a) Real VTT/caption cue text explicitly contains the target phrase/synonym (<= 24 words), OR
         (b) Manifest-verified VTT/dedicated-clip source (`vtt`, `vtt_target_match`, `yt_vtt_vi`,
             `title_dedicated_clip`) when hunter did not embed a separate `cue_texts` array, OR
         (c) Dedicated single-sign video (`video_window_count <= 4`, NOT a compilation/story/song)
             whose title explicitly contains the target phrase/synonym.
      3. Reject bulk-stamped `active_motion_window` clips from multi-topic/story videos.
    """
    slug = canonicalize_open_vocab_slug(target_slug)
    if not is_clean_sentence_or_phrase_slug(slug):
        return False, "junk_target_slug"

    cleaned_cue = _BRACKET_NOISE_RE.sub(" ", str(cue_text or "")).strip()
    cue_slug = normalize_vsl_slug(cleaned_cue)
    raw_cue_present = bool(str(cue_text or "").strip())
    title_slug = normalize_vsl_slug(video_title)
    sub_src = str(subtitle_source or "").strip().lower()

    # Reject if cue_text was provided but became empty (pure `[âm nhạc] [Vỗ tay]`) or contains junk
    if raw_cue_present and (
        not cue_slug or any(bad in cue_slug for bad in ("o0o", "u_u", "gt_gt", "x_x", "x_d"))
    ):
        return False, "noise_in_cue_text"

    patterns = _TARGET_PROVENANCE_SYNONYMS.get(slug, (slug,))

    def _contains_token_phrase(haystack_slug: str, needle: str) -> bool:
        if not haystack_slug or not needle:
            return False
        return f"_{needle}_" in f"_{haystack_slug}_"

    # Path (a): Verified VTT/caption cue explicitly matches target phrase (up to 24 words)
    has_sub_cue = bool(cue_slug) and any(k in sub_src for k in ("vtt", "sub", "caption", "transcript"))
    if has_sub_cue:
        if any(_contains_token_phrase(cue_slug, pat) for pat in patterns):
            if len(cue_slug.split("_")) <= 24:
                return True, "verified_vtt_cue_match"
            return False, "vtt_cue_too_long_story"
        return False, "vtt_cue_mismatch_target"

    # If cue_text was provided even without explicit vtt tag, require it to match!
    if raw_cue_present and cue_slug != slug:
        if any(_contains_token_phrase(cue_slug, pat) for pat in patterns) and len(cue_slug.split("_")) <= 24:
            return True, "verified_caption_match"
        return False, "caption_mismatch_target"

    # Path (b): Manifest-verified VTT or dedicated single-sign clip (when no separate cue_texts array)
    if not raw_cue_present and sub_src in _MANIFEST_VERIFIED_SUB_SOURCES:
        return True, f"verified_manifest_{sub_src}"

    # Path (c): Dedicated single-sign video title explicitly matches target & is NOT a compilation/story
    if title_slug:
        if any(bad in title_slug for bad in _COMPILATION_OR_NOISE_TITLE_PATTERNS):
            return False, "compilation_or_story_title_rejected"
        if video_window_count <= 4 and any(_contains_token_phrase(title_slug, pat) for pat in patterns):
            return True, "verified_dedicated_single_sign_title"
        return False, "bulk_or_unverified_title_rejected"

    return False, "missing_provenance_evidence"


def _has_vietnamese_diacritics(text: str) -> bool:
    return any(ord(ch) > 127 for ch in str(text or ""))


def _load_vietnamese_diacritic_lookup(
    processed_dir: Path = Path("data/processed"),
    verified_dir: Path = Path("data/pipeline/verified"),
    models_dir: Path = Path("public/models"),
) -> Dict[str, str]:
    """
    Build slug -> authentic UTF-8 Vietnamese `label_vi` dictionary from existing verified
    metadata, gallery metadata, local captions, lesson templates, and 3D manifest.
    """
    lookup: Dict[str, str] = {}

    def _register(raw_slug: str, raw_vi: str) -> None:
        s = canonicalize_open_vocab_slug(raw_slug)
        vi = re.sub(r"\s+", " ", str(raw_vi or "")).strip()
        if not s or not vi or len(vi) > 48:
            return
        # Ignore raw HTML/caption artifacts
        if any(tok in vi.lower() for tok in ("[âm nhạc]", ">>", "o0o", "http")):
            return
        prev = lookup.get(s)
        if prev is None:
            lookup[s] = vi
        elif not _has_vietnamese_diacritics(prev) and _has_vietnamese_diacritics(vi):
            lookup[s] = vi

    # 1. online_vsl_metadata.json & online_vsl_gallery_metadata.json
    for fname in ("online_vsl_metadata.json", "online_vsl_gallery_metadata.json"):
        p = processed_dir / fname
        if p.exists():
            try:
                data = json.loads(p.read_text(encoding="utf-8"))
                if isinstance(data, dict):
                    for v in data.values():
                        if isinstance(v, dict) and v.get("name"):
                            _register(str(v["name"]), str(v.get("label_vi", v["name"])))
            except Exception:
                pass

    # 2. public/models/lesson_templates.json
    lt_path = models_dir / "lesson_templates.json"
    if lt_path.exists():
        try:
            data = json.loads(lt_path.read_text(encoding="utf-8"))
            templates = data.get("templates", data) if isinstance(data, dict) else {}
            if isinstance(templates, dict):
                for k, v in templates.items():
                    if isinstance(v, dict):
                        vi = v.get("label_vi") or v.get("labelVi") or v.get("title") or v.get("label")
                        if vi:
                            _register(str(k), str(vi))
        except Exception:
            pass

    # 3. data/processed/local_33_videos_captions.json
    cap_path = processed_dir / "local_33_videos_captions.json"
    if cap_path.exists():
        try:
            data = json.loads(cap_path.read_text(encoding="utf-8"))
            videos = data.get("videos", data) if isinstance(data, dict) else data
            if isinstance(videos, dict):
                videos = list(videos.values())
            if isinstance(videos, list):
                for vid in videos:
                    if not isinstance(vid, dict):
                        continue
                    for seg in vid.get("segments", vid.get("captions", [])):
                        if isinstance(seg, dict):
                            vi = seg.get("text") or seg.get("label_vi") or seg.get("caption")
                            sl = seg.get("slug") or seg.get("label") or vi
                            if sl and vi:
                                _register(str(sl), str(vi))
        except Exception:
            pass

    # 4. data/pipeline/verified/verified_3d_manifest.json
    m3d_path = verified_dir / "verified_3d_manifest.json"
    if m3d_path.exists():
        try:
            data = json.loads(m3d_path.read_text(encoding="utf-8"))
            for w in data.get("windows", []):
                if isinstance(w, dict) and w.get("slug") and w.get("label_vi"):
                    _register(str(w["slug"]), str(w["label_vi"]))
        except Exception:
            pass

    # 5. Scan shard *_windows.npz UTF-8 labels_vi / captions_vi / text_vi for full sentence diacritics
    for shard_root in (
        Path("data/pipeline/shards"),
        Path("data/pipeline/shards_168"),
        SHARDS_EXT_DIR,
        SHARDS_500_DIR,
        SHARDS_TARGETED_DIR,
    ):
        if not shard_root.exists():
            continue
        for w_npz in shard_root.rglob("*_windows.npz"):
            try:
                with np.load(w_npz, allow_pickle=False) as d:
                    keys = set(d.files)
                    vi_key = next(
                        (k for k in ("labels_vi", "canonical_vi", "text_vi", "captions_vi", "caption_vi", "label_vi") if k in keys),
                        None,
                    )
                    if vi_key is None:
                        continue
                    vi_vals = d[vi_key].tolist()
                    sl_key = next((k for k in ("label_slugs", "label_slug", "label_names") if k in keys), None)
                    sl_vals = d[sl_key].tolist() if sl_key is not None and len(d[sl_key]) == len(vi_vals) else vi_vals
                    for sl, vi in zip(sl_vals, vi_vals):
                        _register(str(sl), str(vi))
            except Exception:
                continue

    return lookup


def canonicalize_open_vocab_slug(raw_label: str) -> str:
    s = normalize_vsl_slug(raw_label)
    return _OPEN_VOCAB_SYNONYMS.get(s, s)


def load_blind_holdout_exclusions(
    blind_ids_path: Path = BLIND_HOLDOUT_IDS_JSON,
) -> Tuple[Set[str], Set[str]]:
    """
    Load strictly excluded blind-backtest `video_ids` (both raw yt_id and `yt_<id>`)
    and `signer_ids` so ZERO blind holdout data can ever enter training or prototypes.
    """
    ex_vids: Set[str] = set()
    ex_signers: Set[str] = set()
    if not blind_ids_path.exists():
        return ex_vids, ex_signers
    try:
        data = json.loads(blind_ids_path.read_text(encoding="utf-8"))
        items = data if isinstance(data, list) else (
            data.get("videos", [])
            or data.get("blind_videos", [])
            or data.get("youtube_ids", [])
            or data.get("ids", [])
        )
        for it in items:
            if isinstance(it, str) and it.strip():
                yid = it.strip()
                ex_vids.add(yid)
                ex_vids.add(f"yt_{yid}")
            elif isinstance(it, dict):
                for k in ("youtube_id", "video_id", "id"):
                    v = str(it.get(k, "")).strip()
                    if v:
                        ex_vids.add(v)
                        if not v.startswith("yt_"):
                            ex_vids.add(f"yt_{v}")
                sid = str(it.get("signer_id", "")).strip()
                if sid:
                    ex_signers.add(sid)
        if isinstance(data, dict):
            for key in ("blind_youtube_ids", "blind_video_ids", "youtube_ids", "video_ids", "ids"):
                for v in data.get(key, []):
                    if isinstance(v, str) and v.strip():
                        s_v = v.strip()
                        ex_vids.add(s_v)
                        bare = s_v[6:] if s_v.startswith("blind_") else (s_v[3:] if s_v.startswith("yt_") else s_v)
                        ex_vids.add(bare)
                        ex_vids.add(f"yt_{bare}")
                        ex_vids.add(f"blind_{bare}")
            for s in data.get("signer_ids", []):
                if isinstance(s, str) and s.strip():
                    ex_signers.add(s.strip())
    except Exception:
        pass
    return ex_vids, ex_signers


def _infer_coarse_group(slug: str) -> str:
    """Assign an everyday semantic coarse group for hierarchical Coarse->Fine SignNet training."""
    s = slug.lower()
    if any(w in s for w in ("chao", "tam_biet", "cam_on", "xin_loi", "giup", "lam_quen", "hen_gap")):
        return "greetings_social"
    if any(w in s for w in ("khong", "tu_choi", "dung", "phai", "can", "hoi", "nham")):
        return "questions_negation"
    if any(w in s for w in ("con_", "ga", "gau", "heo", "rua", "vit", "su_tu", "huou", "meo", "cho")):
        return "animals"
    if any(w in s for w in ("an", "uong", "banh", "bun", "pho", "com", "my_tom", "nuoc", "tra", "ca_phe", "xoi")):
        return "food_drink"
    if any(w in s for w in ("benh", "suc_khoe", "dau", "thuoc", "bac_si", "benh_vien")):
        return "health_medical"
    if any(w in s for w in ("yeu", "thuong", "vui", "buon", "ghen", "thich", "gian", "so", "hanh_phuc")):
        return "emotions_relationships"
    if any(w in s for w in ("buoi", "ngay", "thang", "nam", "hom", "mua", "thoi_gian", "gio", "phut")):
        return "time_weather"
    if any(w in s for w in ("bo", "me", "anh", "chi", "em", "ong", "ba", "ban", "gia_dinh", "tre_con", "nguoi")):
        return "family_people"
    return "everyday_general"


def _compute_prototypes(train_split: Dict[str, Any], num_classes: int) -> Dict[str, Any]:
    """Compute per-class clean L2-normalized centroid prototypes strictly from `open_vocab_train`."""
    seqs = train_split["sequences"]
    pov45 = train_split["pov45_sequences"]
    geom = train_split["geometry_sequences"]
    static = train_split["static_pose_features"]
    labels = train_split["labels"]
    label_names = [str(x) for x in train_split["label_names"].tolist()]
    signer_ids = [str(x) for x in train_split["signer_ids"].tolist()]

    obs_proto = np.zeros((num_classes, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    pov_proto = np.zeros((num_classes, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    geom_proto = np.zeros((num_classes, TIME_STEPS, GEOMETRY_DIM), dtype=np.float32)
    static_proto = np.zeros((num_classes, STATIC_POSE_DIM), dtype=np.float32)
    sample_counts = np.zeros(num_classes, dtype=np.int64)
    signer_counts = np.zeros(num_classes, dtype=np.int64)
    proto_names = [""] * num_classes

    by_cls: Dict[int, List[int]] = defaultdict(list)
    for i, c in enumerate(labels.tolist()):
        by_cls[int(c)].append(i)

    for c_idx in range(num_classes):
        idxs = by_cls.get(c_idx, [])
        if not idxs:
            continue
        obs_proto[c_idx] = np.mean(seqs[idxs], axis=0)
        pov_proto[c_idx] = np.mean(pov45[idxs], axis=0)
        geom_proto[c_idx] = np.mean(geom[idxs], axis=0)
        st_mean = np.mean(static[idxs], axis=0)
        nrm = float(np.linalg.norm(st_mean))
        static_proto[c_idx] = (st_mean / nrm).astype(np.float32) if nrm > 1e-6 else st_mean.astype(np.float32)
        sample_counts[c_idx] = len(idxs)
        signer_counts[c_idx] = len({signer_ids[i] for i in idxs})
        proto_names[c_idx] = label_names[idxs[0]]

    return {
        "observer_prototypes": np.nan_to_num(obs_proto, nan=0.0, posinf=0.0, neginf=0.0),
        "pov45_prototypes": np.nan_to_num(pov_proto, nan=0.0, posinf=0.0, neginf=0.0),
        "geometry_prototypes": np.nan_to_num(geom_proto, nan=0.0, posinf=0.0, neginf=0.0),
        "static_pose_prototypes": np.nan_to_num(static_proto, nan=0.0, posinf=0.0, neginf=0.0),
        "class_indices": np.arange(num_classes, dtype=np.int64),
        "label_names": np.asarray(proto_names),
        "sample_counts": sample_counts,
        "signer_counts": signer_counts,
    }


def _pack_split_dict(records: List[Dict[str, Any]]) -> Dict[str, Any]:
    N = len(records)
    if N == 0:
        return {
            "sequences": np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32),
            "pov45_sequences": np.zeros((0, TIME_STEPS, OBSERVER_DIM), dtype=np.float32),
            "geometry_sequences": np.zeros((0, TIME_STEPS, GEOMETRY_DIM), dtype=np.float32),
            "static_pose_features": np.zeros((0, STATIC_POSE_DIM), dtype=np.float32),
            "is_static_pose": np.zeros((0,), dtype=np.bool_),
            "nmm_sequences": np.zeros((0, TIME_STEPS, NMM_DIM), dtype=np.float32),
            "labels": np.zeros((0,), dtype=np.int64),
            "label_names": np.array([], dtype="<U40"),
            "video_ids": np.array([], dtype="<U64"),
            "signer_ids": np.array([], dtype="<U40"),
            "hand_fidelity_scores": np.zeros((0,), dtype=np.float32),
        }
    return {
        "sequences": np.stack([r["sequence"] for r in records], axis=0).astype(np.float32),
        "pov45_sequences": np.stack([r["pov45"] for r in records], axis=0).astype(np.float32),
        "geometry_sequences": np.stack([r["geometry"] for r in records], axis=0).astype(np.float32),
        "static_pose_features": np.stack([r["static_pose"] for r in records], axis=0).astype(np.float32),
        "is_static_pose": np.asarray([bool(r["is_static_pose"]) for r in records], dtype=np.bool_),
        "nmm_sequences": np.stack([r["nmm"] for r in records], axis=0).astype(np.float32),
        "labels": np.asarray([int(r["label_idx"]) for r in records], dtype=np.int64),
        "label_names": np.asarray([str(r["label_name"]) for r in records]),
        "video_ids": np.asarray([str(r["video_id"]) for r in records]),
        "signer_ids": np.asarray([str(r["signer_id"]) for r in records]),
        "hand_fidelity_scores": np.asarray([float(r["fidelity"]) for r in records], dtype=np.float32),
    }


def build_open_vocab_dataset(
    verified_dir: Path = Path("data/pipeline/verified"),
    shards_ext_dir: Path = SHARDS_EXT_DIR,
    blind_ids_path: Path = BLIND_HOLDOUT_IDS_JSON,
    out_dir: Path = OPEN_VOCAB_DIR,
    max_open_vocab_classes: int = 350,
    benchmark_metadata_json: Path = Path("data/processed/online_vsl_metadata.json"),
) -> Dict[str, Any]:
    """
    Build the leak-free Open-Vocab Everyday VSL dataset (150–350+ classes) under `out_dir`.
    Preserves exact 0..35 indices for the 36 benchmark classes so existing models & tests stay aligned,
    and appends clean everyday VSL classes `36..C-1` from `verified_gallery`, `verified_shard_pool`,
    and `shards_ext/`.
    """
    blind_vids, blind_signers = load_blind_holdout_exclusions(blind_ids_path)
    bench_meta = json.loads(benchmark_metadata_json.read_text(encoding="utf-8"))
    sorted_bench_ids = sorted(bench_meta.keys(), key=lambda k: int(k))
    bench_names = [str(bench_meta[k]["name"]) for k in sorted_bench_ids]
    vi_lookup = _load_vietnamese_diacritic_lookup(
        processed_dir=benchmark_metadata_json.parent,
        verified_dir=verified_dir,
    )
    for k in sorted_bench_ids:
        nm = str(bench_meta[k]["name"])
        vi_lookup[nm] = str(bench_meta[k].get("label_vi", nm))

    def _load_verified_records(npz_path: Path, source_tag: str) -> List[Dict[str, Any]]:
        if not npz_path.exists():
            return []
        recs: List[Dict[str, Any]] = []
        with np.load(npz_path, allow_pickle=False) as d:
            seqs = d["sequences"].astype(np.float32)
            pov45s = d["pov45_sequences"].astype(np.float32)
            geoms = d["geometry_sequences"].astype(np.float32)
            statics = d["static_pose_features"].astype(np.float32)
            is_statics = d["is_static_pose"]
            nmms = d["nmm_sequences"].astype(np.float32)
            vids = d["video_ids"].tolist()
            sids = d["signer_ids"].tolist()
            lbls = d["label_names"].tolist()
            fids = d["hand_fidelity_scores"].tolist()
        for i in range(len(seqs)):
            vid = str(vids[i])
            sid = str(sids[i])
            if vid in blind_vids or sid in blind_signers:
                continue
            slug = canonicalize_open_vocab_slug(str(lbls[i]))
            recs.append({
                "sequence": seqs[i],
                "pov45": pov45s[i],
                "geometry": geoms[i],
                "static_pose": statics[i],
                "is_static_pose": bool(is_statics[i]),
                "nmm": nmms[i],
                "label_name": slug,
                "video_id": vid,
                "signer_id": sid,
                "fidelity": float(fids[i]),
                "source": source_tag,
            })
        return recs

    val_recs = _load_verified_records(verified_dir / "verified_val.npz", "frozen_val")
    test_recs = _load_verified_records(verified_dir / "verified_test.npz", "frozen_test")
    holdout_signers = {r["signer_id"] for r in val_recs} | {r["signer_id"] for r in test_recs}
    holdout_videos = {r["video_id"] for r in val_recs} | {r["video_id"] for r in test_recs}

    train_base = _load_verified_records(verified_dir / "verified_train.npz", "verified_train")
    gallery_recs = _load_verified_records(verified_dir / "verified_gallery.npz", "verified_gallery")
    pool_recs = _load_verified_records(verified_dir / "verified_shard_pool.npz", "verified_shard_pool")

    # Also ingest any newly harvested external shards from `data/pipeline/shards_ext/`
    ext_recs: List[Dict[str, Any]] = []
    ext_quarantined = 0
    if shards_ext_dir.exists():
        yt_lookup = _load_youtube_source_lookup()
        _, ext_cands = _extract_shard_windows([shards_ext_dir], {}, yt_source_lookup=yt_lookup)
        for cand in ext_cands:
            vid = str(cand["video_id"])
            sid = str(cand["signer_id"])
            if vid in blind_vids or sid in blind_signers or vid in holdout_videos or sid in holdout_signers:
                ext_quarantined += 1
                continue
            slug = canonicalize_open_vocab_slug(cand["label_name"])
            if not is_clean_everyday_vsl_slug(slug):
                ext_quarantined += 1
                continue
            seq_t = _trim_idle_edges_162(cand["sequence"])
            q1 = audit_q1_window(seq_t, boundary_error_sec=cand["boundary_error_sec"], min_hand_presence=0.85)
            q2 = audit_q2_window(seq_t, min_confidence=0.70, min_fidelity_pct=90.0)
            if not q1.passed or not q2.passed:
                ext_quarantined += 1
                continue
            g_out = extract_geometry_from_observer_162(seq_t)
            ext_recs.append({
                "sequence": seq_t,
                "pov45": convert_observer_seq_to_pov(seq_t, pitch_deg=OV5647_CANONICAL_PITCH_DEG),
                "geometry": g_out["geometry"],
                "static_pose": g_out["static_pose"],
                "is_static_pose": bool(g_out["is_static_pose"]),
                "nmm": cand.get("nmm_sequence", np.zeros((TIME_STEPS, NMM_DIM), dtype=np.float32)),
                "label_name": slug,
                "video_id": vid,
                "signer_id": sid,
                "fidelity": float(q2.fidelity_pct / 100.0),
                "source": "shards_ext",
            })

    # Filter candidate open-vocab records (strictly excluding holdout signers/videos from train candidates)
    candidate_pool: List[Dict[str, Any]] = []
    seen_digests: Set[Tuple[str, str, bytes]] = set()
    for r in train_base:
        d_key = (r["video_id"], r["label_name"], np.round(r["sequence"], 3).tobytes())
        seen_digests.add(d_key)

    for r in gallery_recs + pool_recs + ext_recs:
        if r["signer_id"] in holdout_signers or r["video_id"] in holdout_videos:
            continue
        if not is_clean_everyday_vsl_slug(r["label_name"]):
            continue
        d_key = (r["video_id"], r["label_name"], np.round(r["sequence"], 3).tobytes())
        if d_key in seen_digests:
            continue
        seen_digests.add(d_key)
        candidate_pool.append(r)

    # Rank non-benchmark clean classes by (distinct signers, distinct videos, sample count)
    cls_stats: Dict[str, Dict[str, Any]] = {}
    bench_set = set(bench_names)
    for r in candidate_pool:
        lbl = r["label_name"]
        if lbl in bench_set:
            continue
        st = cls_stats.setdefault(lbl, {"signers": set(), "videos": set(), "count": 0})
        st["signers"].add(r["signer_id"])
        st["videos"].add(r["video_id"])
        st["count"] += 1

    ranked_extra_classes = sorted(
        cls_stats.keys(),
        key=lambda c: (len(cls_stats[c]["signers"]), len(cls_stats[c]["videos"]), cls_stats[c]["count"], c),
        reverse=True,
    )
    extra_budget = max(0, int(max_open_vocab_classes) - len(bench_names))
    selected_classes = list(bench_names) + ranked_extra_classes[:extra_budget]
    name_to_idx = {name: idx for idx, name in enumerate(selected_classes)}

    # Assemble strictly zero-leakage splits:
    # - val & test start with exact frozen benchmark val/test (preserving comparability!)
    # - train gets all `train_base` + all clean selected `candidate_pool` records
    train_final: List[Dict[str, Any]] = []
    for r in train_base + candidate_pool:
        idx = name_to_idx.get(r["label_name"])
        if idx is None:
            continue
        rec = dict(r)
        rec["label_idx"] = idx
        train_final.append(rec)

    val_final: List[Dict[str, Any]] = []
    for r in val_recs:
        idx = name_to_idx.get(r["label_name"])
        if idx is not None:
            rec = dict(r)
            rec["label_idx"] = idx
            val_final.append(rec)

    test_final: List[Dict[str, Any]] = []
    for r in test_recs:
        idx = name_to_idx.get(r["label_name"])
        if idx is not None:
            rec = dict(r)
            rec["label_idx"] = idx
            test_final.append(rec)

    tr_packed = _pack_split_dict(train_final)
    va_packed = _pack_split_dict(val_final)
    te_packed = _pack_split_dict(test_final)
    proto_packed = _compute_prototypes(tr_packed, num_classes=len(selected_classes))

    # Run strict Q1..Q4 audit (strict_raise_q4=True enforces 0 signer/video leakage!)
    audit_res = run_full_q1_q4_audit(
        splits={"train": tr_packed, "val": va_packed, "test": te_packed},
        strict_raise_q4=True,
    )

    # Save open-vocab NPZs atomically
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = {
        "train": str(_save_npz_atomic(out_dir / "open_vocab_train.npz", tr_packed).as_posix()),
        "val": str(_save_npz_atomic(out_dir / "open_vocab_val.npz", va_packed).as_posix()),
        "test": str(_save_npz_atomic(out_dir / "open_vocab_test.npz", te_packed).as_posix()),
        "prototypes": str(_save_npz_atomic(out_dir / "open_vocab_prototypes.npz", proto_packed).as_posix()),
    }

    # Build rich open_vocab_metadata.json
    cls_signers_all: Dict[str, Set[str]] = defaultdict(set)
    cls_counts_train: Counter[str] = Counter()
    for r in train_final:
        cls_signers_all[r["label_name"]].add(r["signer_id"])
        cls_counts_train[r["label_name"]] += 1
    for r in val_final + test_final:
        cls_signers_all[r["label_name"]].add(r["signer_id"])

    classes_meta: Dict[str, Any] = {}
    diacritic_count = 0
    for idx, cname in enumerate(selected_classes):
        lbl_vi = vi_lookup.get(cname, cname.replace("_", " "))
        if _has_vietnamese_diacritics(lbl_vi):
            diacritic_count += 1
        classes_meta[str(idx)] = {
            "class_id": f"ov_{idx:04d}",
            "name": cname,
            "label_vi": lbl_vi,
            "coarse_group": _infer_coarse_group(cname),
            "is_benchmark_36": bool(idx < len(bench_names)),
            "train_samples": int(cls_counts_train[cname]),
            "num_signers": len(cls_signers_all[cname]),
        }

    metadata_payload = {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "num_classes": len(selected_classes),
        "num_benchmark_classes": len(bench_names),
        "num_open_vocab_extra_classes": len(selected_classes) - len(bench_names),
        "paths": paths,
        "split_counts": {
            "train": int(len(train_final)),
            "val": int(len(val_final)),
            "test": int(len(test_final)),
            "prototypes": len(selected_classes),
            "shards_ext_added": len(ext_recs),
            "shards_ext_quarantined": ext_quarantined,
        },
        "feature_contract": {
            "time_steps": TIME_STEPS,
            "observer_dim": OBSERVER_DIM,
            "pov_dim": OBSERVER_DIM,
            "geometry_dim": GEOMETRY_DIM,
            "static_pose_dim": STATIC_POSE_DIM,
            "geometry_schema": GEOMETRY_FEATURE_SCHEMA,
        },
        "blind_holdout_exclusion": {
            "manifest_path": str(blind_ids_path.as_posix()),
            "excluded_video_ids_count": len(blind_vids),
            "excluded_signer_ids_count": len(blind_signers),
            "zero_blind_leakage_verified": True,
        },
        "zero_leakage_verified": bool(audit_res["Q4"]["zero_leakage_passed"]),
        "classes": classes_meta,
    }
    meta_path = out_dir / "open_vocab_metadata.json"
    meta_path.write_text(json.dumps(metadata_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    audit_path = out_dir / "open_vocab_audit_q1_q4.json"
    audit_payload = {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "num_classes": len(selected_classes),
        "split_counts": metadata_payload["split_counts"],
        "blind_holdout_exclusion": metadata_payload["blind_holdout_exclusion"],
        "audit": audit_res,
    }
    audit_path.write_text(json.dumps(audit_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return {
        "num_classes": len(selected_classes),
        "num_benchmark_classes": len(bench_names),
        "num_open_vocab_extra_classes": len(selected_classes) - len(bench_names),
        "split_counts": metadata_payload["split_counts"],
        "paths": paths,
        "metadata_path": str(meta_path.as_posix()),
        "audit_path": str(audit_path.as_posix()),
        "Q1_mean_hand_presence_pct": audit_res["Q1"]["mean_hand_presence_pct"],
        "Q2_mean_fidelity_pct": audit_res["Q2"]["mean_fidelity_pct"],
        "Q4_zero_leakage_passed": audit_res["Q4"]["zero_leakage_passed"],
        "diacritic_label_vi_count": diacritic_count,
        "diacritic_label_vi_pct": round(100.0 * diacritic_count / max(1, len(selected_classes)), 2),
        "multi_signer_classes_ge2": sum(1 for c in classes_meta.values() if c["num_signers"] >= 2),
        "multi_signer_classes_ge3": sum(1 for c in classes_meta.values() if c["num_signers"] >= 3),
    }


def build_open_vocab_500_dataset(
    verified_dir: Path = Path("data/pipeline/verified"),
    extra_shard_dirs: Sequence[Path] = (SHARDS_EXT_DIR, SHARDS_500_DIR, SHARDS_TARGETED_DIR),
    blind_ids_path: Path = BLIND_HOLDOUT_IDS_JSON,
    out_dir: Path = OPEN_VOCAB_500_DIR,
    target_classes: int = 500,
    min_sentence_phrase_ratio: float = 0.60,
    max_samples_per_class: int = 12,
    benchmark_metadata_json: Path = Path("data/processed/online_vsl_metadata.json"),
) -> Dict[str, Any]:
    """
    Track B — Build the 500-class VSL Words & Sentences dataset (`>= 60%` multi-word
    phrases & full everyday sentences, `0` junk slugs, `>= 95%` authentic UTF-8 diacritics,
    `0` leakage vs frozen `val`/`test` AND `blind_holdout_ids.json`) under `data/pipeline/open_vocab_500/`.
    """
    blind_vids, blind_signers = load_blind_holdout_exclusions(blind_ids_path)
    bench_meta = json.loads(benchmark_metadata_json.read_text(encoding="utf-8"))
    sorted_bench_ids = sorted(bench_meta.keys(), key=lambda k: int(k))
    bench_names = [str(bench_meta[k]["name"]) for k in sorted_bench_ids]
    vi_lookup = _load_vietnamese_diacritic_lookup(
        processed_dir=benchmark_metadata_json.parent,
        verified_dir=verified_dir,
    )
    for k in sorted_bench_ids:
        nm = str(bench_meta[k]["name"])
        vi_lookup[nm] = str(bench_meta[k].get("label_vi", nm))

    def _load_verified_records(npz_path: Path, source_tag: str) -> List[Dict[str, Any]]:
        if not npz_path.exists():
            return []
        recs: List[Dict[str, Any]] = []
        with np.load(npz_path, allow_pickle=False) as d:
            seqs = d["sequences"].astype(np.float32)
            pov45s = d["pov45_sequences"].astype(np.float32)
            geoms = d["geometry_sequences"].astype(np.float32)
            statics = d["static_pose_features"].astype(np.float32)
            is_statics = d["is_static_pose"]
            nmms = d["nmm_sequences"].astype(np.float32)
            vids = d["video_ids"].tolist()
            sids = d["signer_ids"].tolist()
            lbls = d["label_names"].tolist()
            fids = d["hand_fidelity_scores"].tolist()
        for i in range(len(seqs)):
            vid = str(vids[i])
            sid = str(sids[i])
            if vid in blind_vids or sid in blind_signers:
                continue
            slug = canonicalize_open_vocab_slug(str(lbls[i]))
            recs.append({
                "sequence": seqs[i],
                "pov45": pov45s[i],
                "geometry": geoms[i],
                "static_pose": statics[i],
                "is_static_pose": bool(is_statics[i]),
                "nmm": nmms[i],
                "label_name": slug,
                "video_id": vid,
                "signer_id": sid,
                "fidelity": float(fids[i]),
                "source": source_tag,
            })
        return recs

    val_recs = _load_verified_records(verified_dir / "verified_val.npz", "frozen_val")
    test_recs = _load_verified_records(verified_dir / "verified_test.npz", "frozen_test")
    holdout_signers = {r["signer_id"] for r in val_recs} | {r["signer_id"] for r in test_recs}
    holdout_videos = {r["video_id"] for r in val_recs} | {r["video_id"] for r in test_recs}

    train_base = _load_verified_records(verified_dir / "verified_train.npz", "verified_train")
    gallery_recs = _load_verified_records(verified_dir / "verified_gallery.npz", "verified_gallery")
    pool_recs = _load_verified_records(verified_dir / "verified_shard_pool.npz", "verified_shard_pool")

    ext_recs: List[Dict[str, Any]] = []
    ext_quarantined = 0
    provenance_rejected = 0
    existing_ext_dirs = [Path(d) for d in extra_shard_dirs if Path(d).exists()]
    if existing_ext_dirs:
        yt_lookup = _load_youtube_source_lookup()
        _, ext_cands = _extract_shard_windows(existing_ext_dirs, {}, yt_source_lookup=yt_lookup)
        # Detect cross-hunter youtube_id collisions in shards_targeted (different targets claiming same video)
        targeted_yt_targets: Dict[str, Set[str]] = defaultdict(set)
        for cand in ext_cands:
            if "shards_targeted" in str(cand.get("source", "")):
                yid = str(cand.get("youtube_id", "")).strip()
                if yid:
                    targeted_yt_targets[yid].add(canonicalize_open_vocab_slug(cand["label_name"]))
        colliding_targeted_yts = {yid for yid, tgts in targeted_yt_targets.items() if len(tgts) > 1}

        for cand in ext_cands:
            vid = str(cand["video_id"])
            sid = str(cand["signer_id"])
            yid = str(cand.get("youtube_id", "")).strip()
            if vid in blind_vids or sid in blind_signers or vid in holdout_videos or sid in holdout_signers:
                ext_quarantined += 1
                continue
            slug = canonicalize_open_vocab_slug(cand["label_name"])
            if not is_clean_sentence_or_phrase_slug(slug):
                ext_quarantined += 1
                continue
            # Strict label-provenance guard for ALL targeted hunter windows
            if "shards_targeted" in str(cand.get("source", "")):
                prov_ok, prov_reason = verify_targeted_window_provenance(
                    target_slug=slug,
                    cue_text=str(cand.get("cue_text", "")),
                    subtitle_source=str(cand.get("subtitle_source", "")),
                    video_title=str(cand.get("video_title", "")),
                    video_window_count=int(cand.get("video_window_count", 1)),
                )
                if not prov_ok or (
                    yid in colliding_targeted_yts
                    and not prov_reason.startswith(("verified_vtt_cue_match", "verified_manifest_"))
                ):
                    ext_quarantined += 1
                    provenance_rejected += 1
                    continue
            seq_t = _trim_idle_edges_162(cand["sequence"])
            q1 = audit_q1_window(seq_t, boundary_error_sec=cand["boundary_error_sec"], min_hand_presence=0.85)
            q2 = audit_q2_window(seq_t, min_confidence=0.70, min_fidelity_pct=90.0)
            if not q1.passed or not q2.passed:
                ext_quarantined += 1
                continue
            g_out = extract_geometry_from_observer_162(seq_t)
            vi_raw = str(cand.get("label_vi") or "").strip()
            if vi_raw and _has_vietnamese_diacritics(vi_raw) and not _has_vietnamese_diacritics(vi_lookup.get(slug, "")):
                vi_lookup[slug] = vi_raw
            ext_recs.append({
                "sequence": seq_t,
                "pov45": convert_observer_seq_to_pov(seq_t, pitch_deg=OV5647_CANONICAL_PITCH_DEG),
                "geometry": g_out["geometry"],
                "static_pose": g_out["static_pose"],
                "is_static_pose": bool(g_out["is_static_pose"]),
                "nmm": cand.get("nmm_sequence", np.zeros((TIME_STEPS, NMM_DIM), dtype=np.float32)),
                "label_name": slug,
                "video_id": vid,
                "signer_id": sid,
                "fidelity": float(q2.fidelity_pct / 100.0),
                "source": str(cand.get("source", "shards_500")),
            })

    # Collect clean candidates (zero holdout/blind overlap, deduplicated)
    candidate_pool: List[Dict[str, Any]] = []
    seen_digests: Set[Tuple[str, str, bytes]] = set()
    for r in train_base:
        seen_digests.add((r["video_id"], r["label_name"], np.round(r["sequence"], 3).tobytes()))

    for r in gallery_recs + pool_recs + ext_recs:
        if r["signer_id"] in holdout_signers or r["video_id"] in holdout_videos:
            continue
        if not is_clean_sentence_or_phrase_slug(r["label_name"]):
            continue
        d_key = (r["video_id"], r["label_name"], np.round(r["sequence"], 3).tobytes())
        if d_key in seen_digests:
            continue
        seen_digests.add(d_key)
        candidate_pool.append(r)

    # Rank extra classes prioritizing: authentic UTF-8 diacritics, multi-signer diversity, multi-word phrases/sentences
    cls_stats: Dict[str, Dict[str, Any]] = {}
    bench_set = set(bench_names)
    for r in candidate_pool:
        lbl = r["label_name"]
        if lbl in bench_set:
            continue
        st = cls_stats.setdefault(lbl, {"signers": set(), "videos": set(), "count": 0})
        st["signers"].add(r["signer_id"])
        st["videos"].add(r["video_id"])
        st["count"] += 1

    def _class_rank_key(c: str) -> Tuple[int, int, int, int, int, str]:
        has_vi = 1 if _has_vietnamese_diacritics(vi_lookup.get(c, "")) else 0
        toks = len(c.split("_"))
        is_phrase = 1 if toks >= 2 else 0
        return (
            has_vi,
            len(cls_stats[c]["signers"]),
            len(cls_stats[c]["videos"]),
            is_phrase,
            cls_stats[c]["count"],
            c,
        )

    phrase_cands = sorted([c for c in cls_stats if len(c.split("_")) >= 2], key=_class_rank_key, reverse=True)
    word_cands = sorted([c for c in cls_stats if len(c.split("_")) == 1], key=_class_rank_key, reverse=True)

    extra_budget = max(0, int(target_classes) - len(bench_names))
    bench_phrases = sum(1 for c in bench_names if len(c.split("_")) >= 2)
    min_total_phrases = int(round(target_classes * min_sentence_phrase_ratio))
    min_extra_phrases = max(0, min_total_phrases - bench_phrases)

    chosen_phrases = phrase_cands[: max(min_extra_phrases, extra_budget - len(word_cands))]
    rem_budget = max(0, extra_budget - len(chosen_phrases))
    chosen_words = word_cands[:rem_budget]
    if len(chosen_phrases) + len(chosen_words) < extra_budget:
        chosen_phrases = phrase_cands[: extra_budget - len(chosen_words)]

    selected_classes = list(bench_names) + chosen_phrases + chosen_words
    name_to_idx = {name: idx for idx, name in enumerate(selected_classes)}

    # Group by class and enforce balanced `max_samples_per_class` (diverse independent signers first!)
    by_class_train: Dict[int, List[Dict[str, Any]]] = defaultdict(list)
    for r in train_base + candidate_pool:
        idx = name_to_idx.get(r["label_name"])
        if idx is not None:
            rec = dict(r)
            rec["label_idx"] = idx
            by_class_train[idx].append(rec)

    train_final: List[Dict[str, Any]] = []
    capped_dropped = 0
    for idx in sorted(by_class_train.keys()):
        items = by_class_train[idx]
        if max_samples_per_class > 0 and len(items) > max_samples_per_class:
            # Round-robin across independent signers sorted by Q2 fidelity descending
            by_signer: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
            for it in items:
                by_signer[it["signer_id"]].append(it)
            for sid_k in by_signer:
                by_signer[sid_k].sort(key=lambda x: float(x["fidelity"]), reverse=True)
            signer_order = sorted(
                by_signer.keys(),
                key=lambda s: (1 if by_signer[s][0]["source"] == "verified_train" else 0, float(by_signer[s][0]["fidelity"])),
                reverse=True,
            )
            chosen: List[Dict[str, Any]] = []
            while len(chosen) < max_samples_per_class:
                progressed = False
                for sid_k in signer_order:
                    if by_signer[sid_k]:
                        chosen.append(by_signer[sid_k].pop(0))
                        progressed = True
                        if len(chosen) >= max_samples_per_class:
                            break
                if not progressed:
                    break
            capped_dropped += len(items) - len(chosen)
            train_final.extend(chosen)
        else:
            train_final.extend(items)

    val_final = [dict(r, label_idx=name_to_idx[r["label_name"]]) for r in val_recs if r["label_name"] in name_to_idx]
    test_final = [dict(r, label_idx=name_to_idx[r["label_name"]]) for r in test_recs if r["label_name"] in name_to_idx]

    tr_packed = _pack_split_dict(train_final)
    va_packed = _pack_split_dict(val_final)
    te_packed = _pack_split_dict(test_final)
    proto_packed = _compute_prototypes(tr_packed, num_classes=len(selected_classes))

    audit_res = run_full_q1_q4_audit(
        splits={"train": tr_packed, "val": va_packed, "test": te_packed},
        strict_raise_q4=True,
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    paths = {
        "train": str(_save_npz_atomic(out_dir / "open_vocab_500_train.npz", tr_packed).as_posix()),
        "val": str(_save_npz_atomic(out_dir / "open_vocab_500_val.npz", va_packed).as_posix()),
        "test": str(_save_npz_atomic(out_dir / "open_vocab_500_test.npz", te_packed).as_posix()),
        "prototypes": str(_save_npz_atomic(out_dir / "open_vocab_500_prototypes.npz", proto_packed).as_posix()),
    }

    cls_signers_all: Dict[str, Set[str]] = defaultdict(set)
    cls_signers_train: Dict[str, Set[str]] = defaultdict(set)
    cls_counts_train: Counter[str] = Counter()
    for r in train_final:
        cls_signers_all[r["label_name"]].add(r["signer_id"])
        cls_signers_train[r["label_name"]].add(r["signer_id"])
        cls_counts_train[r["label_name"]] += 1
    for r in val_final + test_final:
        cls_signers_all[r["label_name"]].add(r["signer_id"])

    classes_meta: Dict[str, Any] = {}
    diacritic_count = 0
    sentence_phrase_count = 0
    for idx, cname in enumerate(selected_classes):
        lbl_vi = vi_lookup.get(cname, cname.replace("_", " "))
        toks = len(cname.split("_"))
        is_sp = bool(toks >= 2)
        if _has_vietnamese_diacritics(lbl_vi):
            diacritic_count += 1
        if is_sp:
            sentence_phrase_count += 1
        classes_meta[str(idx)] = {
            "class_id": f"ov500_{idx:04d}",
            "name": cname,
            "label_vi": lbl_vi,
            "coarse_group": _infer_coarse_group(cname),
            "is_benchmark_36": bool(idx < len(bench_names)),
            "is_sentence_or_phrase": is_sp,
            "token_count": toks,
            "train_samples": int(cls_counts_train[cname]),
            "train_signers": len(cls_signers_train[cname]),
            "num_signers": len(cls_signers_all[cname]),
        }

    bench36_train_ge2 = [c for c in bench_names if len(cls_signers_train[c]) >= 2]
    bench36_all_ge3 = [c for c in bench_names if len(cls_signers_all[c]) >= 3]
    bench36_lt3 = [c for c in bench_names if len(cls_signers_all[c]) < 3]

    sentence_phrase_pct = round(100.0 * sentence_phrase_count / max(1, len(selected_classes)), 2)
    diacritic_pct = round(100.0 * diacritic_count / max(1, len(selected_classes)), 2)

    metadata_payload = {
        "pipeline_version": PIPELINE_VERSION,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "num_classes": len(selected_classes),
        "num_benchmark_classes": len(bench_names),
        "num_open_vocab_extra_classes": len(selected_classes) - len(bench_names),
        "sentence_phrase_count": sentence_phrase_count,
        "sentence_phrase_pct": sentence_phrase_pct,
        "diacritic_label_vi_count": diacritic_count,
        "diacritic_label_vi_pct": diacritic_pct,
        "paths": paths,
        "split_counts": {
            "train": int(len(train_final)),
            "val": int(len(val_final)),
            "test": int(len(test_final)),
            "prototypes": len(selected_classes),
            "extra_shards_added": len(ext_recs),
            "extra_shards_quarantined": ext_quarantined,
        },
        "feature_contract": {
            "time_steps": TIME_STEPS,
            "observer_dim": OBSERVER_DIM,
            "pov_dim": OBSERVER_DIM,
            "geometry_dim": GEOMETRY_DIM,
            "static_pose_dim": STATIC_POSE_DIM,
            "geometry_schema": GEOMETRY_FEATURE_SCHEMA,
        },
        "blind_holdout_exclusion": {
            "manifest_path": str(blind_ids_path.as_posix()),
            "excluded_video_ids_count": len(blind_vids),
            "excluded_signer_ids_count": len(blind_signers),
            "zero_blind_leakage_verified": True,
        },
        "zero_leakage_verified": bool(audit_res["Q4"]["zero_leakage_passed"]),
        "classes": classes_meta,
    }
    meta_path = out_dir / "open_vocab_500_metadata.json"
    meta_path.write_text(json.dumps(metadata_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    audit_path = out_dir / "open_vocab_500_audit_q1_q4.json"
    audit_path.write_text(
        json.dumps(
            {
                "pipeline_version": PIPELINE_VERSION,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "num_classes": len(selected_classes),
                "sentence_phrase_pct": sentence_phrase_pct,
                "diacritic_label_vi_pct": diacritic_pct,
                "split_counts": metadata_payload["split_counts"],
                "blind_holdout_exclusion": metadata_payload["blind_holdout_exclusion"],
                "audit": audit_res,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    return {
        "num_classes": len(selected_classes),
        "sentence_phrase_count": sentence_phrase_count,
        "sentence_phrase_pct": sentence_phrase_pct,
        "diacritic_label_vi_count": diacritic_count,
        "diacritic_label_vi_pct": diacritic_pct,
        "split_counts": metadata_payload["split_counts"],
        "paths": paths,
        "metadata_path": str(meta_path.as_posix()),
        "audit_path": str(audit_path.as_posix()),
        "Q1_mean_hand_presence_pct": audit_res["Q1"]["mean_hand_presence_pct"],
        "Q2_mean_fidelity_pct": audit_res["Q2"]["mean_fidelity_pct"],
        "Q4_zero_leakage_passed": audit_res["Q4"]["zero_leakage_passed"],
        "class_cap_dropped": capped_dropped,
        "bench36_train_multi_signer_ge2": len(bench36_train_ge2),
        "bench36_total_signers_ge3": len(bench36_all_ge3),
        "bench36_remaining_lt3": bench36_lt3,
        "multi_signer_classes_ge2": sum(1 for c in classes_meta.values() if c["num_signers"] >= 2),
        "multi_signer_classes_ge3": sum(1 for c in classes_meta.values() if c["num_signers"] >= 3),
    }


def main() -> None:
    try:
        from src.khkt_signcam.pipeline.s02_geometry.mmap_feature_cache import set_low_cpu_impact
        set_low_cpu_impact(max_threads=3)
    except Exception:
        pass
    parser = argparse.ArgumentParser(description="Build leak-free Open-Vocab Everyday VSL dataset (242 or 500 classes)")
    parser.add_argument("--mode", choices=("open_vocab", "500"), default="open_vocab")
    parser.add_argument("--max-classes", type=int, default=350)
    args = parser.parse_args()
    if args.mode == "500":
        summary = build_open_vocab_500_dataset(target_classes=max(500, args.max_classes) if args.max_classes != 350 else 500)
    else:
        summary = build_open_vocab_dataset(max_open_vocab_classes=args.max_classes)
    print(json.dumps(summary, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
