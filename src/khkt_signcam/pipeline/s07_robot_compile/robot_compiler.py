"""
s07_robot_compile — End-to-End 3D Robot Motion Library, Lesson Templates & Q6 Compiler.

Responsibilities:
  1. Load verified 3D sign landmark windows from `data/pipeline/verified/`, `data/interim/vid33_3d/`,
     and `data/interim/youtube_vsl_v4/` (supporting both full 33-joint `pose_3d` and 11-joint `pose_upper_3d`).
  2. Compile unit-quaternion SLERP keyframes with shortest-arc hemisphere continuity.
  3. Update `public/models/vsl_robot_motion_library.json` (preserving all 379+ signs, exact
     321 valid + 58 legacy alias schema invariants, < 2.0 MB size budget, and Gate 4 = 0 violations),
     `public/models/lesson_templates.json`, and `data/processed/web_curriculum_db_seed.json` (24/24 lessons).
  4. Execute Gate 4 biomechanical audit + Q6 round-trip kinematics verification (>= 90% fidelity)
     and write `data/pipeline/reports/q6_robot_kinematics_report.json`.
"""

from __future__ import annotations

import argparse
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.landmark_extractor.spatial_normalization import (
    normalize_3d_landmarks_chest_frame,
)
from src.khkt_signcam.data.motion_builder.constants import (
    DEFAULT_CAPTIONS_JSON,
    DEFAULT_CORPUS_LESSONS_JS,
    DEFAULT_INTERIM_3D_DIR,
    DEFAULT_MOTION_LIB_OUT,
    DEFAULT_TEMPLATES_OUT,
)
from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (
    compile_lesson_template_entry,
    compile_sign_motion_entry,
    parse_corpus_lessons_mapping,
)
from src.khkt_signcam.data.motion_builder.video_window_extractor import (
    _slice_window_by_time,
    _trim_active_subwindow,
)
from src.khkt_signcam.data.pov_projection import reconstruct_observer_landmarks_from_162
from src.khkt_signcam.data.video_landmark_extractor import check_gate3_window_quality
from src.khkt_signcam.pipeline.s07_robot_compile.gate4_validator import (
    validate_motion_clip_gate4,
    validate_motion_library_gate4,
)
from src.khkt_signcam.pipeline.s07_robot_compile.lecture_parity_auditor import (
    audit_and_upgrade_core_lectures,
    audit_distinct_inter_sign_motion_variance,
    enrich_and_populate_sentences,
)
from src.khkt_signcam.pipeline.s07_robot_compile.q6_roundtrip_verifier import (
    enforce_quaternion_hemisphere_continuity,
    evaluate_clip_roundtrip_q6,
    summarize_q6_results,
)

logger = logging.getLogger(__name__)

DEFAULT_VERIFIED_DIR = Path("data/pipeline/verified")
DEFAULT_SHARDS_DIR = Path("data/pipeline/shards")
DEFAULT_YT_3D_DIR = Path("data/interim/youtube_vsl_v4")
DEFAULT_WEB_SEED_PATH = Path("data/processed/web_curriculum_db_seed.json")
DEFAULT_Q6_REPORT_OUT = Path("data/pipeline/reports/q6_robot_kinematics_report.json")
DEFAULT_BLIND_HOLDOUT_IDS = Path("data/pipeline/backtest_blind/blind_holdout_ids.json")


def _load_blind_holdout_id_set(path: Path = DEFAULT_BLIND_HOLDOUT_IDS) -> set[str]:
    """Load all blind holdout YouTube & video IDs so zero blind videos ever enter robot artifacts."""
    if not path.exists():
        return set()
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        logger.warning("Failed to read blind holdout manifest %s: %s", path, exc)
        return set()
    out: set[str] = set()
    for key in ("blind_youtube_ids", "blind_video_ids", "youtube_ids", "video_ids", "blind_holdout_ids"):
        for val in payload.get(key, []) or []:
            if val:
                s = str(val).strip()
                out.add(s)
                if s.startswith("blind_"):
                    out.add(s[6:])
                if s.startswith("yt_"):
                    out.add(s[3:])
    for item in payload.get("videos", []) or []:
        if isinstance(item, dict):
            for k in ("youtube_id", "video_id"):
                val = item.get(k)
                if val:
                    s = str(val).strip()
                    out.add(s)
                    if s.startswith("blind_"):
                        out.add(s[6:])
                    if s.startswith("yt_"):
                        out.add(s[3:])
    return out


def _is_blind_holdout_source(source_video_id: str, blind_ids: set[str]) -> bool:
    if not source_video_id or not blind_ids:
        return False
    s = str(source_video_id).strip()
    candidates = {s}
    if s.startswith("yt_"):
        candidates.add(s[3:])
    if s.startswith("blind_"):
        candidates.add(s[6:])
    return bool(candidates & blind_ids)


def _expand_pose_upper_to_pose33(pose_upper: np.ndarray) -> np.ndarray:
    """
    Expand an 11-joint upper-body pose tensor (T, 11, 3) into MediaPipe 33-joint layout (T, 33, 3).
    Upper-body index convention:
      0=nose(0), 1=l_ear(7), 2=r_ear(8), 3=l_sh(11), 4=r_sh(12),
      5=l_el(13), 6=r_el(14), 7=l_wr(15), 8=r_wr(16), 9=l_hip(23), 10=r_hip(24).
    """
    arr = np.nan_to_num(np.asarray(pose_upper, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim == 3 and arr.shape[1] == 33 and arr.shape[2] == 3:
        return arr
    T = int(arr.shape[0])
    out = np.zeros((T, 33, 3), dtype=np.float32)
    if arr.ndim != 3 or arr.shape[2] != 3:
        return out
    mapping = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24]
    for src_i, dst_i in enumerate(mapping):
        if src_i < arr.shape[1]:
            out[:, dst_i, :] = arr[:, src_i, :]
    return out


def _normalize_nmm_to_16(nmm_arr: Optional[np.ndarray], T: int) -> np.ndarray:
    out = np.zeros((T, 16), dtype=np.float32)
    if nmm_arr is None:
        return out
    arr = np.nan_to_num(np.asarray(nmm_arr, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim == 2 and arr.shape[0] == T:
        cols = min(16, arr.shape[1])
        out[:, :cols] = arr[:, :cols]
    return out


def compile_verified_window_to_robot_clip(
    pose_key: str,
    slug: str,
    label_vi: str,
    source_video_id: str,
    window_data: Dict[str, Any],
    quality_score: float = 1.0,
    num_keyframes: int = 8,
) -> Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any]]:
    """
    Compile a verified 3D window into a Gate-4-clean, hemisphere-continuous SLERP robot clip
    and immediately run both Gate 4 and Q6 round-trip kinematics verification.
    Returns (clip, gate4_result, q6_result).
    """
    # Normalize input window schema (supports pose_3d or pose_upper_3d)
    norm_win = dict(window_data)
    if "pose_3d" not in norm_win and "pose_upper_3d" in norm_win:
        norm_win["pose_3d"] = _expand_pose_upper_to_pose33(norm_win["pose_upper_3d"])
    T = int(np.asarray(norm_win["pose_3d"]).shape[0])
    if "nmm_frames" not in norm_win:
        norm_win["nmm_frames"] = _normalize_nmm_to_16(norm_win.get("face_nmm"), T)
    if "hand_present" not in norm_win:
        lh = np.asarray(norm_win["left_hand_3d"])
        rh = np.asarray(norm_win["right_hand_3d"])
        norm_win["hand_present"] = np.stack(
            [
                np.any(np.abs(lh) > 1e-6, axis=(1, 2)),
                np.any(np.abs(rh) > 1e-6, axis=(1, 2)),
            ],
            axis=1,
        )

    clip = compile_sign_motion_entry(
        pose_key=pose_key,
        slug=slug,
        label_vi=label_vi,
        source_video_id=source_video_id,
        window_data=norm_win,
        quality_score=quality_score,
        num_keyframes=num_keyframes,
    )
    clip, _ = enforce_quaternion_hemisphere_continuity(clip)
    gate4 = validate_motion_clip_gate4(slug, clip)
    q6 = evaluate_clip_roundtrip_q6(slug, clip, norm_win)
    return clip, gate4, q6


def _load_qipedc_verified_windows(interim_3d_dir: Path) -> Dict[str, Dict[str, Any]]:
    """Load Gate-3-passing QIPEDC 3D clips from `data/interim/vid33_3d/_qipedc/*.npz` keyed by clip video_id."""
    qdir = interim_3d_dir / "_qipedc"
    if not qdir.exists():
        return {}
    out: Dict[str, Dict[str, Any]] = {}
    for npz_path in sorted(qdir.glob("qipedc_*.npz")):
        try:
            with np.load(npz_path, allow_pickle=False) as data:
                ts = data["timestamps_sec"]
                win_d = {
                    "frames": data["frames"].copy(),
                    "nmm_frames": data["nmm_frames"].copy(),
                    "pose_3d": data["pose_3d"].copy(),
                    "left_hand_3d": data["left_hand_3d"].copy(),
                    "right_hand_3d": data["right_hand_3d"].copy(),
                    "pose_vis": data["pose_vis"].copy(),
                    "hand_present": data["hand_present"].copy(),
                    "duration_sec": max(0.8, float(ts[-1]) if len(ts) else 1.5),
                }
            trimmed = _trim_active_subwindow(win_d)
            g3 = check_gate3_window_quality(trimmed)
            if not g3["passed"]:
                continue
            vid = npz_path.stem
            out[vid] = {
                "slug": vid,
                "pose_key": vid,
                "label_vi": vid,
                "source_video_id": vid,
                "quality_score": float(g3["quality_score"]),
                "window_data": trimmed,
                "source": "qipedc_3d",
            }
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Skipping unreadable 3D npz %s: %s", npz_path, exc)
            continue
    return out


def _load_vid33_verified_windows(
    interim_3d_dir: Path,
    captions_json: Path,
    corpus_lessons_js: Path,
) -> Dict[str, Dict[str, Any]]:
    """Load Gate-3-passing 3D landmark windows from vid33_3d cache keyed by sign slug."""
    if not interim_3d_dir.exists() or not captions_json.exists():
        return {}

    caps_payload = json.loads(captions_json.read_text(encoding="utf-8"))
    windows_meta: List[Dict[str, Any]] = list(caps_payload.get("windows", []))
    corpus_lessons = parse_corpus_lessons_mapping(corpus_lessons_js)
    lesson_by_wid = {item["windowId"]: item for item in corpus_lessons}
    pose_key_by_slug = {item["slug"]: item["poseKey"] for item in corpus_lessons}

    npz_cache: Dict[str, Dict[str, np.ndarray]] = {}
    for npz_path in sorted(interim_3d_dir.glob("vid33_*.npz")):
        try:
            with np.load(npz_path, allow_pickle=False) as data:
                vid = npz_path.stem
                npz_cache[vid] = {k: data[k].copy() for k in data.files}
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Skipping unreadable 3D npz %s: %s", npz_path, exc)
            continue

    best_by_slug: Dict[str, Dict[str, Any]] = {}
    for w in windows_meta:
        if w.get("is_intro_banner", False):
            continue
        vid = w["video_id"]
        if vid not in npz_cache:
            continue
        wid = w["global_id"]
        slug = str(w["canonical_slug"])
        label_vi = str(w.get("canonical_vi") or w.get("caption_vi") or slug)
        lesson_match = lesson_by_wid.get(wid)
        pose_key = lesson_match["poseKey"] if lesson_match else pose_key_by_slug.get(slug, slug)
        if lesson_match:
            slug = lesson_match["slug"]
            label_vi = lesson_match["labelVi"]

        raw_win = _slice_window_by_time(npz_cache[vid], float(w["start_sec"]), float(w["end_sec"]))
        if raw_win is None:
            continue
        trimmed = _trim_active_subwindow(raw_win)
        g3 = check_gate3_window_quality(trimmed)
        if not g3["passed"]:
            continue
        q_score = float(g3["quality_score"])
        prev = best_by_slug.get(slug)
        if prev is None or q_score > prev["quality_score"]:
            best_by_slug[slug] = {
                "slug": slug,
                "pose_key": pose_key,
                "label_vi": label_vi,
                "source_video_id": vid,
                "quality_score": q_score,
                "window_data": trimmed,
                "source": "vid33_3d",
            }
    return best_by_slug


def _load_youtube_curriculum_windows(
    yt_3d_dir: Path,
    web_seed_path: Path,
) -> Dict[str, Dict[str, Any]]:
    """Load verified 3D windows for the 24 core Web curriculum lessons from youtube_vsl_v4."""
    if not yt_3d_dir.exists() or not web_seed_path.exists():
        return {}
    seed = json.loads(web_seed_path.read_text(encoding="utf-8"))
    lessons = seed.get("lessons", [])
    out: Dict[str, Dict[str, Any]] = {}

    npz_cache: Dict[str, Dict[str, np.ndarray]] = {}
    for lesson in lessons:
        yt_id = lesson.get("youtube_id")
        if not yt_id:
            continue
        npz_path = yt_3d_dir / f"yt_{yt_id}.npz"
        if not npz_path.exists():
            continue
        if yt_id not in npz_cache:
            try:
                with np.load(npz_path, allow_pickle=False) as data:
                    npz_cache[yt_id] = {k: data[k].copy() for k in data.files}
            except Exception:
                continue

        d = npz_cache[yt_id]
        start_sec = lesson.get("start_sec")
        end_sec = lesson.get("end_sec")
        if start_sec is not None and end_sec is not None:
            raw_win = _slice_window_by_time(d, float(start_sec), float(end_sec))
        else:
            ts = d["timestamps_sec"]
            dur = float(ts[-1]) if len(ts) else 2.0
            raw_win = {
                "frames": d["frames"],
                "nmm_frames": d["nmm_frames"],
                "pose_3d": d["pose_3d"],
                "left_hand_3d": d["left_hand_3d"],
                "right_hand_3d": d["right_hand_3d"],
                "pose_vis": d["pose_vis"],
                "hand_present": d["hand_present"],
                "duration_sec": max(0.8, dur),
            }
        if raw_win is None:
            continue
        trimmed = _trim_active_subwindow(raw_win)
        g3 = check_gate3_window_quality(trimmed)
        if not g3["passed"]:
            continue
        lesson_id = str(lesson["id"])
        sign_key = str(lesson["sign_key"])
        out[lesson_id] = {
            "lesson_id": lesson_id,
            "slug": sign_key,
            "pose_key": sign_key,
            "label_vi": str(lesson.get("title_vi", sign_key)),
            "source_video_id": f"yt_{yt_id}",
            "quality_score": float(g3["quality_score"]),
            "window_data": trimmed,
            "source": "youtube_vsl_v4",
        }
    return out


def reconstruct_3d_window_from_observer_162(
    seq_162: np.ndarray,
    nmm_16: Optional[np.ndarray] = None,
    duration_sec: float = 1.6,
) -> Dict[str, Any]:
    """
    Reconstruct chest-normalized 3D landmarks (`pose_3d`, `left_hand_3d`, `right_hand_3d`,
    `hand_present`, `nmm_frames`) from `@auditor`'s verified Observer-162 sequence `(T, 162)`.
    """
    arr = np.nan_to_num(np.asarray(seq_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[1] < 162:
        raise ValueError(f"Expected (T, 162) observer sequence, got {arr.shape}")
    T = int(arr.shape[0])
    pose_raw = np.zeros((T, 33, 3), dtype=np.float32)
    lh_raw = np.zeros((T, 21, 3), dtype=np.float32)
    rh_raw = np.zeros((T, 21, 3), dtype=np.float32)
    hp = np.zeros((T, 2), dtype=bool)

    for t in range(T):
        v = arr[t]
        has_l_arm = float(v[0]) > 0.5
        has_r_arm = float(v[10]) > 0.5
        # Canonical MediaPipe image coordinates (x right, y down, z toward cam negative)
        l_sh = np.array([float(v[1]), float(v[2]), 0.0], dtype=np.float32) if has_l_arm else np.array([0.62, 0.35, 0.0], dtype=np.float32)
        r_sh = np.array([float(v[11]), float(v[12]), 0.0], dtype=np.float32) if has_r_arm else np.array([0.38, 0.35, 0.0], dtype=np.float32)
        sh_mid = 0.5 * (l_sh + r_sh)
        sh_span = max(float(np.linalg.norm(l_sh - r_sh)), 0.18)

        if has_l_arm:
            l_tot = max(0.08, float(v[7]) if float(v[7]) > 1e-4 else 0.45)
            l_el = np.array([l_sh[0] + float(v[3]) * l_tot, l_sh[1] + float(v[4]) * l_tot, -0.08 * sh_span], dtype=np.float32)
            l_wr = np.array([l_el[0] + float(v[5]) * l_tot, l_el[1] + float(v[6]) * l_tot, -0.22 * sh_span], dtype=np.float32)
        else:
            l_el = l_sh + np.array([0.04, 0.18, -0.05], dtype=np.float32)
            l_wr = l_el + np.array([-0.02, 0.15, -0.10], dtype=np.float32)

        if has_r_arm:
            r_tot = max(0.08, float(v[17]) if float(v[17]) > 1e-4 else 0.45)
            r_el = np.array([r_sh[0] + float(v[13]) * r_tot, r_sh[1] + float(v[14]) * r_tot, -0.08 * sh_span], dtype=np.float32)
            r_wr = np.array([r_el[0] + float(v[15]) * r_tot, r_el[1] + float(v[16]) * r_tot, -0.22 * sh_span], dtype=np.float32)
        else:
            r_el = r_sh + np.array([-0.04, 0.18, -0.05], dtype=np.float32)
            r_wr = r_el + np.array([0.02, 0.15, -0.10], dtype=np.float32)

        pose_raw[t, 0] = [sh_mid[0], sh_mid[1] - 0.65 * sh_span, -0.05 * sh_span]
        pose_raw[t, 7] = [sh_mid[0] + 0.22 * sh_span, sh_mid[1] - 0.63 * sh_span, 0.0]
        pose_raw[t, 8] = [sh_mid[0] - 0.22 * sh_span, sh_mid[1] - 0.63 * sh_span, 0.0]
        pose_raw[t, 11] = l_sh
        pose_raw[t, 12] = r_sh
        pose_raw[t, 13] = l_el
        pose_raw[t, 14] = r_el
        pose_raw[t, 15] = l_wr
        pose_raw[t, 16] = r_wr

        lh_pts, rh_pts = reconstruct_observer_landmarks_from_162(v)
        if lh_pts is not None:
            lh_raw[t] = lh_pts.astype(np.float32)
            hp[t, 0] = True
        if rh_pts is not None:
            rh_raw[t] = rh_pts.astype(np.float32)
            hp[t, 1] = True

    pose_3d, lh_3d, rh_3d = normalize_3d_landmarks_chest_frame(pose_raw, lh_raw, rh_raw, hand_present=hp)
    return {
        "pose_3d": pose_3d,
        "left_hand_3d": lh_3d,
        "right_hand_3d": rh_3d,
        "nmm_frames": _normalize_nmm_to_16(nmm_16, T),
        "hand_present": hp,
        "duration_sec": float(duration_sec),
    }


def _load_pipeline_verified_dir_windows(
    verified_dir: Path,
    shards_dir: Path = DEFAULT_SHARDS_DIR,
) -> Dict[str, Dict[str, Any]]:
    """
    Load verified 3D landmark windows exported by `@auditor` into `data/pipeline/verified/`.
    Supports BOTH:
      1. Direct 3D `.npz` windows (`pose_3d`/`pose_upper_3d`, `left_hand_3d`, `right_hand_3d`)
         plus optional `verified_3d_manifest.json`.
      2. `@auditor` Phase 2 contract (`verified_metadata.json` + `verified_{train,gallery,shard_pool}.npz`
         containing `sequences (N,35,162)`, `nmm_sequences (N,35,16)`, `label_names`, `video_ids`,
         `hand_fidelity_scores`), choosing the highest-fidelity sample per unique `label_name`
         and reconstructing chest-normalized 3D landmarks deterministically.
    """
    if not verified_dir.exists():
        return {}
    out: Dict[str, Dict[str, Any]] = {}
    manifest_meta: Dict[str, Dict[str, Any]] = {}
    manifest_path = verified_dir / "verified_3d_manifest.json"
    if manifest_path.exists():
        try:
            payload = json.loads(manifest_path.read_text(encoding="utf-8"))
            for item in payload.get("windows", []):
                if item.get("file"):
                    manifest_meta[str(item["file"])] = item
        except (OSError, json.JSONDecodeError, TypeError) as exc:
            logger.warning("Failed to parse %s: %s", manifest_path, exc)

    # 1. Direct 3D .npz windows (if present under verified_dir)
    for npz_path in sorted(verified_dir.rglob("*.npz")):
        try:
            with np.load(npz_path, allow_pickle=False) as data:
                keys = set(data.files)
                has_pose = "pose_3d" in keys or "pose_upper_3d" in keys
                if not (has_pose and "left_hand_3d" in keys and "right_hand_3d" in keys):
                    continue
                pose_3d = (
                    data["pose_3d"].copy()
                    if "pose_3d" in keys
                    else _expand_pose_upper_to_pose33(data["pose_upper_3d"])
                )
                lh_3d = data["left_hand_3d"].copy()
                rh_3d = data["right_hand_3d"].copy()
                if pose_3d.ndim != 3 or lh_3d.ndim != 3 or rh_3d.ndim != 3:
                    continue
                T = int(pose_3d.shape[0])
                if T < 4:
                    continue
                hp = (
                    data["hand_present"].copy()
                    if "hand_present" in keys
                    else np.stack(
                        [
                            np.any(np.abs(lh_3d) > 1e-6, axis=(1, 2)),
                            np.any(np.abs(rh_3d) > 1e-6, axis=(1, 2)),
                        ],
                        axis=1,
                    )
                )
                nmm = _normalize_nmm_to_16(
                    data["nmm_frames"] if "nmm_frames" in keys else (data["face_nmm"] if "face_nmm" in keys else None),
                    T,
                )
                ts = data["timestamps_sec"] if "timestamps_sec" in keys else None
                dur = float(ts[-1] - ts[0]) if ts is not None and len(ts) >= 2 else max(0.8, T / 15.0)
                meta = manifest_meta.get(npz_path.name, {})
                slug = str(meta.get("slug") or (str(data["label"]) if "label" in keys else npz_path.stem))
                pose_key = str(meta.get("pose_key") or slug)
                label_vi = str(meta.get("label_vi") or slug.replace("_", " "))
                source_vid = str(meta.get("source_video_id") or (str(data["youtube_id"]) if "youtube_id" in keys else npz_path.stem))
                q_score = float(meta.get("quality_score", 0.95))

                win_data = {
                    "pose_3d": pose_3d,
                    "left_hand_3d": lh_3d,
                    "right_hand_3d": rh_3d,
                    "nmm_frames": nmm,
                    "hand_present": hp,
                    "duration_sec": max(0.8, min(6.0, dur)),
                }
                prev = out.get(slug)
                if prev is None or q_score > prev["quality_score"]:
                    out[slug] = {
                        "slug": slug,
                        "pose_key": pose_key,
                        "label_vi": label_vi,
                        "source_video_id": source_vid,
                        "quality_score": q_score,
                        "window_data": win_data,
                        "source": "pipeline_verified_3d",
                    }
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Skipping unreadable verified 3D npz %s: %s", npz_path, exc)

    # 2. Auditor Phase 2 contract: verified_{train,gallery,shard_pool}.npz (Observer-162 + geometry_sequences)
    auditor_splits = [
        verified_dir / "verified_train.npz",
        verified_dir / "verified_gallery.npz",
        verified_dir / "verified_shard_pool.npz",
    ]
    for split_path in auditor_splits:
        if not split_path.exists():
            continue
        try:
            with np.load(split_path, allow_pickle=False) as data:
                keys = set(data.files)
                if "sequences" not in keys or "label_names" not in keys:
                    continue
                seqs = data["sequences"]
                if seqs.ndim != 3 or seqs.shape[0] == 0 or seqs.shape[2] < 162:
                    continue
                names = data["label_names"]
                vids = data["video_ids"] if "video_ids" in keys else np.array([split_path.stem] * len(seqs))
                nmms = data["nmm_sequences"] if "nmm_sequences" in keys else None
                fids = data["hand_fidelity_scores"] if "hand_fidelity_scores" in keys else np.ones(len(seqs), dtype=np.float32)

                # Pick highest-fidelity sample per distinct label_name
                best_idx_by_slug: Dict[str, Tuple[int, float]] = {}
                for i in range(len(seqs)):
                    slug = str(names[i]).strip().lower()
                    if not slug or slug in ("unknown", "unlabeled", "-1"):
                        continue
                    score = float(fids[i]) if i < len(fids) else 0.9
                    if score < 0.85:
                        continue
                    prev_pair = best_idx_by_slug.get(slug)
                    if prev_pair is None or score > prev_pair[1]:
                        best_idx_by_slug[slug] = (i, score)

                for slug, (idx, score) in best_idx_by_slug.items():
                    if slug in out and out[slug]["quality_score"] >= score:
                        continue
                    nmm_i = nmms[idx] if nmms is not None and idx < len(nmms) else None
                    win_data = reconstruct_3d_window_from_observer_162(seqs[idx], nmm_i, duration_sec=1.6)
                    if not np.any(win_data["hand_present"]):
                        continue
                    out[slug] = {
                        "slug": slug,
                        "pose_key": slug,
                        "label_vi": slug.replace("_", " "),
                        "source_video_id": str(vids[idx]),
                        "quality_score": round(score, 4),
                        "window_data": win_data,
                        "source": "pipeline_verified_obs162",
                    }
        except (OSError, ValueError, KeyError) as exc:
            logger.warning("Skipping unreadable auditor verified split %s: %s", split_path, exc)

    return out


def load_verified_3d_windows(
    verified_dir: Path = DEFAULT_VERIFIED_DIR,
    interim_3d_dir: Path = DEFAULT_INTERIM_3D_DIR,
    captions_json: Path = DEFAULT_CAPTIONS_JSON,
    corpus_lessons_js: Path = DEFAULT_CORPUS_LESSONS_JS,
    yt_3d_dir: Path = DEFAULT_YT_3D_DIR,
    web_seed_path: Path = DEFAULT_WEB_SEED_PATH,
) -> Dict[str, Dict[str, Any]]:
    """Aggregate all available verified 3D windows with precedence: pipeline_verified > vid33_3d > youtube_vsl_v4."""
    windows = _load_vid33_verified_windows(interim_3d_dir, captions_json, corpus_lessons_js)
    yt_wins = _load_youtube_curriculum_windows(yt_3d_dir, web_seed_path)
    for lid, item in yt_wins.items():
        windows[lid] = item
        if item["slug"] not in windows:
            windows[item["slug"]] = item
    verified_wins = _load_pipeline_verified_dir_windows(verified_dir)
    for slug, item in verified_wins.items():
        windows[slug] = item
    return windows


def run_s07_robot_compile_pipeline(
    motion_lib_path: Path = DEFAULT_MOTION_LIB_OUT,
    templates_path: Path = DEFAULT_TEMPLATES_OUT,
    web_seed_path: Path = DEFAULT_WEB_SEED_PATH,
    verified_dir: Path = DEFAULT_VERIFIED_DIR,
    interim_3d_dir: Path = DEFAULT_INTERIM_3D_DIR,
    captions_json: Path = DEFAULT_CAPTIONS_JSON,
    corpus_lessons_js: Path = DEFAULT_CORPUS_LESSONS_JS,
    yt_3d_dir: Path = DEFAULT_YT_3D_DIR,
    report_out: Path = DEFAULT_Q6_REPORT_OUT,
    write_artifacts: bool = True,
) -> Dict[str, Any]:
    """
    Execute s07_robot_compile end-to-end:
      - Preserves all 379+ motion library signs and 24/24 core curriculum lessons.
      - Enforces shortest-arc quaternion hemisphere continuity on 100% of clips.
      - Upgrades existing motion clips & lesson templates from verified 3D windows when Q6 & Gate 4 pass.
      - Runs full Gate 4 audit over all 379+ signs and Q6 round-trip fidelity verification over all matched 3D windows.
      - Writes `q6_robot_kinematics_report.json` (and updated artifacts when `write_artifacts=True`).
    """
    motion_lib = json.loads(motion_lib_path.read_text(encoding="utf-8"))
    lesson_templates = json.loads(templates_path.read_text(encoding="utf-8"))
    web_seed = json.loads(web_seed_path.read_text(encoding="utf-8"))

    signs_map: Dict[str, Dict[str, Any]] = motion_lib["signs"]
    motion_lib["sentences"] = {}
    sentences_map: Dict[str, Dict[str, Any]] = motion_lib["sentences"]
    templates_map: Dict[str, Dict[str, Any]] = lesson_templates["templates"]

    # 1. Load blind holdout exclusion set (strict zero-leakage wall) + all available verified 3D windows
    blind_ids = _load_blind_holdout_id_set()
    qipedc_by_vid = _load_qipedc_verified_windows(interim_3d_dir)
    vid33_by_slug = _load_vid33_verified_windows(interim_3d_dir, captions_json, corpus_lessons_js)
    yt_by_lesson = _load_youtube_curriculum_windows(yt_3d_dir, web_seed_path)
    pipeline_verified_by_slug = {
        k: v
        for k, v in _load_pipeline_verified_dir_windows(verified_dir).items()
        if not _is_blind_holdout_source(v.get("source_video_id", ""), blind_ids)
    }

    # 2. Enforce hemisphere continuity on every existing clip in motion library
    hemisphere_flips_fixed_total = 0
    for key, clip in signs_map.items():
        _, fixed = enforce_quaternion_hemisphere_continuity(clip)
        hemisphere_flips_fixed_total += fixed

    # 3. Evaluate Q6 Round-Trip Fidelity on:
    #    (a) Existing motion library clips matched strictly to their EXACT source video window
    #        (vid33_3d or qipedc_3d), upgrading in-place from pipeline_verified when Gate 4 passes & Q6 improves.
    #    (b) Freshly compiled verified 3D windows from youtube_vsl_v4 (24 core lessons) & data/pipeline/verified/.
    q6_per_sign: List[Dict[str, Any]] = []
    upgraded_clips = 0
    upgraded_templates = 0

    for ml_key, existing_clip in sorted(signs_map.items()):
        slug = str(existing_clip.get("slug") or ml_key)
        src_vid = str(existing_clip.get("sourceVideoId") or "")
        matched_win: Optional[Dict[str, Any]] = None
        if src_vid in qipedc_by_vid:
            matched_win = qipedc_by_vid[src_vid]
        elif slug in vid33_by_slug and vid33_by_slug[slug]["source_video_id"] == src_vid:
            matched_win = vid33_by_slug[slug]
        elif ml_key in vid33_by_slug and vid33_by_slug[ml_key]["source_video_id"] == src_vid:
            matched_win = vid33_by_slug[ml_key]

        matched_q6: Optional[Dict[str, Any]] = None
        if matched_win is not None:
            matched_q6 = evaluate_clip_roundtrip_q6(ml_key, existing_clip, matched_win["window_data"])
            q6_per_sign.append(
                {
                    **matched_q6,
                    "source": matched_win["source"],
                    "source_video_id": src_vid,
                }
            )

        # If `@auditor` provided a verified 3D window for this exact slug, test upgrade
        ver_win = pipeline_verified_by_slug.get(slug) or pipeline_verified_by_slug.get(ml_key)
        is_direct_3d = ver_win is not None and ver_win["source"] == "pipeline_verified_3d"
        allow_obs162_upgrade = ver_win is not None and ver_win["source"] == "pipeline_verified_obs162" and matched_q6 is None
        if ver_win is not None and ml_key == slug and (is_direct_3d or allow_obs162_upgrade):
            k_count = max(8, len(existing_clip.get("keyframes", [])))
            cand_clip, cand_g4, cand_q6 = compile_verified_window_to_robot_clip(
                pose_key=existing_clip.get("poseKey", ver_win["pose_key"]),
                slug=slug,
                label_vi=existing_clip.get("labelVi", ver_win["label_vi"]),
                source_video_id=ver_win["source_video_id"],
                window_data=ver_win["window_data"],
                quality_score=ver_win["quality_score"],
                num_keyframes=k_count,
            )
            improves_or_matches = matched_q6 is None or cand_q6["overall_fidelity_pct"] >= matched_q6["overall_fidelity_pct"]
            if cand_g4["passed"] and cand_q6["passed_q6_90pct"] and improves_or_matches:
                signs_map[ml_key] = cand_clip
                upgraded_clips += 1
                q6_per_sign.append(
                    {
                        **cand_q6,
                        "source": ver_win["source"],
                        "source_video_id": ver_win["source_video_id"],
                    }
                )

    # Evaluate round-trip compilation fidelity on all 24 YouTube curriculum windows + true-3D pipeline_verified windows
    for win_key, win_info in sorted(list(yt_by_lesson.items()) + list(pipeline_verified_by_slug.items())):
        if win_info["source"] == "pipeline_verified_obs162" and win_key in signs_map:
            # Already handled above when matched_q6 is None; avoid inflating Q6 with synthetic-Z approximations
            if any(r["sign_key"] == win_key for r in q6_per_sign):
                continue
        if win_info["source"] == "pipeline_verified_obs162" and not (win_key in signs_map or win_key in templates_map):
            continue
        cand_clip, cand_g4, cand_q6 = compile_verified_window_to_robot_clip(
            pose_key=win_info["pose_key"],
            slug=win_info["slug"],
            label_vi=win_info["label_vi"],
            source_video_id=win_info["source_video_id"],
            window_data=win_info["window_data"],
            quality_score=win_info["quality_score"],
            num_keyframes=8,
        )
        q6_per_sign.append(
            {
                **cand_q6,
                "sign_key": win_key,
                "source": win_info["source"],
                "source_video_id": win_info["source_video_id"],
                "gate4_passed": cand_g4["passed"],
            }
        )
        # Only update lesson_templates.json for canonical slugs (avoid raw `_seg_NN` video-title slugs)
        is_canonical_slug = "_seg_" not in win_key and len(win_key) <= 48
        if win_info["source"] == "pipeline_verified_3d" and is_canonical_slug and cand_g4["passed"] and cand_q6["passed_q6_90pct"]:
            tmpl_entry = compile_lesson_template_entry(
                pose_key=win_info["pose_key"],
                slug=win_info["slug"],
                source_video_id=win_info["source_video_id"],
                window_data=win_info["window_data"],
                resample_len=int(lesson_templates.get("resampleLen", 20)),
            )
            templates_map[win_key] = tmpl_entry
            upgraded_templates += 1

    # 3b. Track B: 1-to-1 Core Lecture Parity Upgrade (24/24 core lectures) + Whole-Sentence Library + Distinct Variance Audit
    lecture_parity_summary = audit_and_upgrade_core_lectures(
        signs_map=signs_map,
        sentences_map=sentences_map,
        templates_map=templates_map,
        web_seed=web_seed,
        blind_ids=blind_ids,
        yt_3d_dir=yt_3d_dir,
        compile_fn=compile_verified_window_to_robot_clip,
        expand_upper_fn=_expand_pose_upper_to_pose33,
        norm_nmm_fn=_normalize_nmm_to_16,
        is_blind_fn=_is_blind_holdout_source,
        resample_len=int(lesson_templates.get("resampleLen", 20)),
    )
    sentences_summary = enrich_and_populate_sentences(
        signs_map=signs_map,
        sentences_map=sentences_map,
        pipeline_verified_by_slug=pipeline_verified_by_slug,
        compile_fn=compile_verified_window_to_robot_clip,
        max_total_bytes=1_960_000,
        base_lib_shell={k: v for k, v in motion_lib.items() if k not in ("signs", "sentences")},
    )
    distinct_motion_audit = audit_distinct_inter_sign_motion_variance(signs_map, sentences_map)

    # Deduplicate Q6 entries by sign_key (keep highest overall_fidelity_pct if a sign appears in multiple sources)
    dedup_q6: Dict[str, Dict[str, Any]] = {}
    for entry in q6_per_sign:
        sk = entry["sign_key"]
        if sk not in dedup_q6 or entry["overall_fidelity_pct"] > dedup_q6[sk]["overall_fidelity_pct"]:
            dedup_q6[sk] = entry
    q6_final_list = [dedup_q6[k] for k in sorted(dedup_q6.keys())]
    q6_summary = summarize_q6_results(q6_final_list)

    # 4. Run full Gate 4 audit across ALL 379+ signs AND all sentences_map entries
    gate4_summary = validate_motion_library_gate4(
        {"signs": {**signs_map, **{f"sentence:{k}": v for k, v in sentences_map.items()}}}
    )

    # 5. Verify 24/24 web curriculum seed integrity
    lessons_list = web_seed.get("lessons", [])
    core_lessons_with_templates = 0
    for lesson in lessons_list:
        lid = lesson.get("id")
        skey = lesson.get("sign_key")
        has_tpl = bool((lid and lid in templates_map) or (skey and skey in templates_map))
        if has_tpl:
            lesson["has_template"] = True
            core_lessons_with_templates += 1

    motion_json_str = json.dumps(motion_lib, ensure_ascii=False, separators=(",", ":"))
    motion_size_bytes = len(motion_json_str.encode("utf-8"))
    if motion_size_bytes >= 2_000_000:
        raise ValueError(f"Motion library exceeded 2.0 MB budget: {motion_size_bytes} bytes")

    if write_artifacts:
        motion_lib_path.write_text(motion_json_str, encoding="utf-8")
        if upgraded_templates > 0 or lecture_parity_summary["parity_1to1_verified_count"] > 0:
            templates_path.write_text(
                json.dumps(lesson_templates, ensure_ascii=False, separators=(",", ":")),
                encoding="utf-8",
            )
        web_seed_path.write_text(json.dumps(web_seed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Sort worst-5 & best-5 signs for transparent auditability
    sorted_by_fid = sorted(q6_final_list, key=lambda r: r["overall_fidelity_pct"])
    valid_slug_count = sum(1 for k, v in signs_map.items() if k == v.get("slug"))
    alias_count = len(signs_map) - valid_slug_count

    # Verify 0 overlap between motion library / sentences / templates and blind holdout videos
    blind_ml_overlap = sum(
        1 for clip in signs_map.values() if _is_blind_holdout_source(str(clip.get("sourceVideoId") or ""), blind_ids)
    ) + sum(
        1 for clip in sentences_map.values() if _is_blind_holdout_source(str(clip.get("sourceVideoId") or ""), blind_ids)
    )
    blind_tpl_overlap = sum(
        1 for tpl in templates_map.values() if _is_blind_holdout_source(str(tpl.get("sourceVideoId") or ""), blind_ids)
    )

    report: Dict[str, Any] = {
        "schema_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "pipeline_stage": "s07_robot_compile",
        "blind_holdout_zero_leakage": {
            "blind_ids_checked": len(blind_ids),
            "motion_library_overlap": blind_ml_overlap,
            "lesson_templates_overlap": blind_tpl_overlap,
            "passed": bool(blind_ml_overlap == 0 and blind_tpl_overlap == 0),
        },
        "lecture_parity_1to1": lecture_parity_summary,
        "whole_sentence_library": sentences_summary,
        "distinct_motion_variance": distinct_motion_audit,
        "artifacts": {
            "motion_library_path": str(motion_lib_path),
            "motion_library_signs_total": len(signs_map),
            "motion_library_valid_slugs": valid_slug_count,
            "motion_library_legacy_aliases": alias_count,
            "motion_library_size_bytes": motion_size_bytes,
            "lesson_templates_count": len(templates_map),
            "web_curriculum_core_lessons": len(lessons_list),
            "web_curriculum_with_templates": core_lessons_with_templates,
            "hemisphere_flips_fixed": hemisphere_flips_fixed_total,
            "upgraded_clips_from_verified": upgraded_clips,
            "upgraded_templates_from_verified": upgraded_templates,
        },
        "gate4": gate4_summary,
        "q6_roundtrip": {
            "summary": q6_summary,
            "lowest_5_signs": sorted_by_fid[:5],
            "highest_5_signs": sorted_by_fid[-5:][::-1],
            "per_sign": q6_final_list,
        },
        "overall_passed": bool(
            gate4_summary["passed"]
            and q6_summary["passed"]
            and len(signs_map) >= 379
            and core_lessons_with_templates == len(lessons_list)
            and motion_size_bytes < 2_000_000
        ),
    }

    report_out.parent.mkdir(parents=True, exist_ok=True)
    report_out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="s07_robot_compile — 3D Robot Kinematics Compiler & Q6 Verifier")
    parser.add_argument("--verified-dir", type=Path, default=DEFAULT_VERIFIED_DIR)
    parser.add_argument("--report-out", type=Path, default=DEFAULT_Q6_REPORT_OUT)
    parser.add_argument("--dry-run", action="store_true", help="Run Gate 4 + Q6 audit without overwriting public/models/")
    args = parser.parse_args()

    report = run_s07_robot_compile_pipeline(
        verified_dir=args.verified_dir,
        report_out=args.report_out,
        write_artifacts=not args.dry_run,
    )
    print(
        json.dumps(
            {
                "overall_passed": report["overall_passed"],
                "artifacts": report["artifacts"],
                "gate4": {k: v for k, v in report["gate4"].items() if k != "failed_sign_samples"},
                "q6_summary": report["q6_roundtrip"]["summary"],
                "lecture_parity_1to1": {k: v for k, v in report["lecture_parity_1to1"].items() if k != "per_lesson"},
                "whole_sentence_library": report["whole_sentence_library"],
                "distinct_motion_variance": {k: v for k, v in report["distinct_motion_variance"].items() if k != "near_identical_samples"},
            },
            ensure_ascii=False,
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
