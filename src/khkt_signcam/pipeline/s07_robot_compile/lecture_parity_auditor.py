"""
Track B — 1-to-1 Robot Lecture Parity Auditor, Whole-Sentence Motion Library Builder,
and Distinct Inter-Sign Motion Variance Verifier.

Ensures:
  1. Every one of the 24 core curriculum lectures in `web_curriculum_db_seed.json` matches
     its exact side-by-side lecture video 3D landmarks 1-to-1 (Gate 4 = 0 errors, Q6 >= 90%).
  2. `vsl_robot_motion_library.json["sentences"]` + multi-word `signs` carry clean UTF-8
     `sentenceVi` / `phrases` for instant whole-sentence 3D Robot playback (`findWholeSentenceMotionClip`).
  3. Inter-sign kinematic variance audit verifies distinct hand/arm motions (not generic clones).
"""

from __future__ import annotations

import json
import logging
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np

from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (
    compile_lesson_template_entry,
)
from src.khkt_signcam.data.motion_builder.video_window_extractor import (
    _slice_window_by_time,
    _trim_active_subwindow,
)
from src.khkt_signcam.data.video_landmark_extractor import check_gate3_window_quality
from src.khkt_signcam.pipeline.s07_robot_compile.forward_kinematics import quat_to_euler_xyz

logger = logging.getLogger(__name__)

# Curated everyday Vietnamese sentence/phrase aliases for multi-word clips already in `signs`
CURATED_SENTENCE_PHRASES: Dict[str, List[str]] = {
    "bun_dau": ["bún đậu", "bún đậu mắm tôm"],
    "ten_ky_hieu_cua_toi_la": ["tên ký hiệu của tôi là", "tôi tên là"],
    "1_ly_ca_phe_gia_bao_nhieu_tien": ["1 ly cà phê giá bao nhiêu tiền", "một ly cà phê giá bao nhiêu tiền", "ly cà phê bao nhiêu tiền"],
    "gia_ca_phe_bao_nhieu_tien": ["giá cà phê bao nhiêu tiền", "cà phê bao nhiêu tiền"],
    "ban_an_com_roi_chua": ["bạn ăn cơm rồi chưa", "bạn ăn cơm chưa"],
    "ban_bao_nhieu_tuoi": ["bạn bao nhiêu tuổi", "bạn mấy tuổi"],
    "ban_dang_lam_gi": ["bạn đang làm gì"],
    "ban_di_dau_vay": ["bạn đi đâu vậy", "bạn đi đâu"],
    "bay_gio_ban_co_ban_khong": ["bây giờ bạn có bận không", "bạn có bận không"],
    "nha_ban_o_dau": ["nhà bạn ở đâu"],
    "toi_yeu_ban": ["tôi yêu bạn", "anh yêu em", "em yêu anh"],
    "chao_moi_nguoi": ["chào mọi người", "xin chào mọi người"],
    "co_chuyen_gi_xay_ra": ["có chuyện gì xảy ra", "có chuyện gì vậy"],
    "nguoi_do_la_ai": ["người đó là ai"],
    "tai_sao_ban_cuoi": ["tại sao bạn cười"],
    "co_may_con_chim_dang_bay": ["có mấy con chim đang bay"],
    "cham_soc_suc_khoe": ["chăm sóc sức khỏe"],
    "tai_nan_tai_nan_giao_thong": ["tai nạn giao thông", "tai nạn"],
    "gian_cach_xa_hoi": ["giãn cách xã hội"],
    "khu_vuc_cach_ly": ["khu vực cách ly"],
    "ban_do_the_gioi": ["bản đồ thế giới"],
    "banh_trung_thu": ["bánh trung thu"],
    "banh_bot_loc": ["bánh bột lọc"],
    "my_tom": ["mỳ tôm", "mì tôm"],
    "banh_mi": ["bánh mì", "bánh mỳ"],
    "tra_sua": ["trà sữa"],
}


def find_lecture_3d_npz(
    youtube_id: str,
    yt_3d_dir: Path,
    shards_dir: Path = Path("data/pipeline/shards"),
    shards_168_dir: Path = Path("data/pipeline/shards_168"),
) -> Optional[Path]:
    """Locate the verified 3D landmarks `.npz` file for a specific YouTube lecture ID."""
    if not youtube_id:
        return None
    direct = yt_3d_dir / f"yt_{youtube_id}.npz"
    if direct.exists():
        return direct
    for base in (shards_dir, shards_168_dir):
        if base.exists():
            matches = sorted(base.rglob(f"{youtube_id}_frames.npz"))
            if matches:
                return matches[0]
    return None


def _slice_subwindow(win: Dict[str, Any], s: int, e: int) -> Dict[str, Any]:
    T_total = max(1, len(win["pose_3d"]))
    orig_dur = float(win.get("duration_sec", max(0.8, T_total / 10.0)))
    sub_dur = float(np.clip(orig_dur * ((e - s) / float(T_total)), 0.9, 4.5))
    return {
        "frames": win["frames"][s:e],
        "nmm_frames": win["nmm_frames"][s:e],
        "pose_3d": win["pose_3d"][s:e],
        "left_hand_3d": win["left_hand_3d"][s:e],
        "right_hand_3d": win["right_hand_3d"][s:e],
        "pose_vis": win["pose_vis"][s:e],
        "hand_present": win["hand_present"][s:e],
        "duration_sec": sub_dur,
    }


def _select_best_q6_subwindow(
    raw_win: Dict[str, Any],
    sign_key: str,
    preserved_slug: str,
    title_vi: str,
    src_vid: str,
    k_frames: int,
    compile_fn: Any,
) -> Optional[Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any], Dict[str, Any], float]]:
    """
    Scan candidate Gate-3-passing active subwindows inside the exact lecture video slice
    to select the cleanest active signing segment with highest Gate-4-clean Q6 round-trip fidelity.
    Returns (best_window, best_clip, best_g4, best_q6, best_g3_score) or None.
    """
    T = len(raw_win["pose_3d"])
    candidates: List[Dict[str, Any]] = []

    trimmed = _trim_active_subwindow(raw_win)
    candidates.append(trimmed)

    # Generate clean active subwindows (length 14..28 frames) where hands are actively signing
    hp = np.asarray(raw_win["hand_present"], dtype=bool)
    any_h = np.any(hp, axis=1)
    active_idxs = np.flatnonzero(any_h)
    if len(active_idxs) >= 12:
        a_start = int(active_idxs[0])
        a_end = int(active_idxs[-1]) + 1
        for span in (16, 24, 32):
            if a_end - a_start < span:
                continue
            step = max(4, (a_end - a_start - span) // 8)
            for s in range(a_start, a_end - span + 1, step):
                if float(np.mean(any_h[s : s + span])) >= 0.70:
                    candidates.append(_slice_subwindow(raw_win, s, s + span))

    best_tuple: Optional[Tuple[Dict[str, Any], Dict[str, Any], Dict[str, Any], Dict[str, Any], float]] = None
    best_fid = -1.0

    for cand_win in candidates:
        g3 = check_gate3_window_quality(cand_win)
        if not g3["passed"]:
            continue
        clip, g4, q6 = compile_fn(
            pose_key=sign_key,
            slug=preserved_slug,
            label_vi=title_vi,
            source_video_id=src_vid,
            window_data=cand_win,
            quality_score=float(g3["quality_score"]),
            num_keyframes=k_frames,
        )
        if not g4["passed"]:
            continue
        fid = float(q6["overall_fidelity_pct"])
        if fid > best_fid:
            best_fid = fid
            best_tuple = (cand_win, clip, g4, q6, float(g3["quality_score"]))
            if fid >= 97.5:
                break
    return best_tuple


def _load_raw_3d_slice_from_npz(
    npz_path: Path,
    start_sec: Optional[float],
    end_sec: Optional[float],
    expand_upper_fn: Any,
    norm_nmm_fn: Any,
) -> Optional[Dict[str, Any]]:
    try:
        with np.load(npz_path, allow_pickle=False) as data:
            keys = set(data.files)
            if "pose_3d" in keys:
                pose_3d = data["pose_3d"].copy()
            elif "pose_upper_3d" in keys:
                pose_3d = expand_upper_fn(data["pose_upper_3d"])
            else:
                return None
            if "left_hand_3d" not in keys or "right_hand_3d" not in keys:
                return None
            lh_3d = data["left_hand_3d"].copy()
            rh_3d = data["right_hand_3d"].copy()
            T = int(pose_3d.shape[0])
            if T < 4:
                return None
            hp = (
                data["hand_present"].copy()
                if "hand_present" in keys
                else np.stack(
                    [np.any(np.abs(lh_3d) > 1e-6, axis=(1, 2)), np.any(np.abs(rh_3d) > 1e-6, axis=(1, 2))],
                    axis=1,
                )
            )
            nmm = norm_nmm_fn(data["nmm_frames"] if "nmm_frames" in keys else data.get("face_nmm"), T)
            frames = data["frames"].copy() if "frames" in keys else (
                data["observer_162"].copy() if "observer_162" in keys else np.zeros((T, 162), dtype=np.float32)
            )
            pose_vis = data["pose_vis"].copy() if "pose_vis" in keys else np.ones((T, 33), dtype=np.float32)
            ts = data["timestamps_sec"].copy() if "timestamps_sec" in keys else np.linspace(0.0, max(1.0, T / 12.0), T, dtype=np.float32)
    except (OSError, ValueError, KeyError) as exc:
        logger.warning("Failed reading lecture 3D npz %s: %s", npz_path, exc)
        return None

    full_d = {
        "frames": frames,
        "nmm_frames": nmm,
        "pose_3d": pose_3d,
        "left_hand_3d": lh_3d,
        "right_hand_3d": rh_3d,
        "pose_vis": pose_vis,
        "hand_present": hp,
        "timestamps_sec": ts,
    }
    if start_sec is not None and end_sec is not None:
        raw_win = _slice_window_by_time(full_d, float(start_sec), float(end_sec))
    else:
        dur = float(ts[-1]) if len(ts) else 2.0
        raw_win = {**full_d, "duration_sec": max(0.8, dur)}
    return raw_win


def audit_and_upgrade_core_lectures(
    signs_map: Dict[str, Dict[str, Any]],
    sentences_map: Dict[str, Dict[str, Any]],
    templates_map: Dict[str, Dict[str, Any]],
    web_seed: Dict[str, Any],
    blind_ids: Set[str],
    yt_3d_dir: Path,
    compile_fn: Any,
    expand_upper_fn: Any,
    norm_nmm_fn: Any,
    is_blind_fn: Any,
    resample_len: int = 20,
) -> Dict[str, Any]:
    """
    Audit all 24 core curriculum lectures against their exact side-by-side lecture videos
    and upgrade clips directly from verified 3D human signer landmarks (1-to-1 parity).
    """
    lessons = web_seed.get("lessons", [])
    per_lesson: List[Dict[str, Any]] = []
    upgraded_in_signs = 0
    added_in_sentences = 0
    q6_scores: List[float] = []

    for lesson in lessons:
        lid = str(lesson["id"])
        sign_key = str(lesson["sign_key"])
        title_vi = str(lesson.get("title_vi") or sign_key)
        yt_id = str(lesson.get("youtube_id") or "")
        if not yt_id or is_blind_fn(yt_id, blind_ids):
            per_lesson.append({"lesson_id": lid, "sign_key": sign_key, "status": "skipped_blind_or_missing_id"})
            continue

        npz_path = find_lecture_3d_npz(yt_id, yt_3d_dir)
        if npz_path is None:
            per_lesson.append({"lesson_id": lid, "sign_key": sign_key, "youtube_id": yt_id, "status": "npz_not_found"})
            continue

        raw_win = _load_raw_3d_slice_from_npz(
            npz_path,
            lesson.get("start_sec"),
            lesson.get("end_sec"),
            expand_upper_fn=expand_upper_fn,
            norm_nmm_fn=norm_nmm_fn,
        )
        if raw_win is None:
            per_lesson.append({"lesson_id": lid, "sign_key": sign_key, "youtube_id": yt_id, "status": "empty_slice"})
            continue

        src_vid = f"yt_{yt_id}"
        existing = signs_map.get(sign_key)
        preserved_slug = str(existing["slug"]) if existing and "slug" in existing else sign_key
        k_frames = max(10, len(existing.get("keyframes", []))) if existing else 10

        selected = _select_best_q6_subwindow(
            raw_win=raw_win,
            sign_key=sign_key,
            preserved_slug=preserved_slug,
            title_vi=title_vi,
            src_vid=src_vid,
            k_frames=k_frames,
            compile_fn=compile_fn,
        )
        if selected is None:
            per_lesson.append({"lesson_id": lid, "sign_key": sign_key, "youtube_id": yt_id, "status": "gate3_rejected"})
            continue

        best_win, clip, g4, q6, _g3_score = selected

        # Ensure Gate 4 PASS and Q6 >= 90% before applying 1-to-1 lecture parity upgrade
        if g4["passed"] and q6["overall_fidelity_pct"] >= 90.0:
            q6_scores.append(float(q6["overall_fidelity_pct"]))
            if sign_key in signs_map:
                # Preserve existing key===slug / key!==slug schema invariants & never set verifiedCanonical on core keys
                signs_map[sign_key] = clip
                upgraded_in_signs += 1
                placement = "signs_upgraded_1to1"
            else:
                clip["sentenceVi"] = title_vi
                clip["lessonId"] = lid
                clip["phrases"] = [title_vi.lower()]
                sentences_map[sign_key] = clip
                added_in_sentences += 1
                placement = "sentences_added_1to1"

            # Sync exact lecture template for GestureEvaluator
            templates_map[lid] = compile_lesson_template_entry(
                pose_key=sign_key,
                slug=sign_key,
                source_video_id=src_vid,
                window_data=best_win,
                resample_len=resample_len,
            )
            lesson["has_template"] = True
            per_lesson.append(
                {
                    "lesson_id": lid,
                    "sign_key": sign_key,
                    "youtube_id": yt_id,
                    "placement": placement,
                    "gate4_passed": True,
                    "q6_overall_pct": q6["overall_fidelity_pct"],
                    "q6_angle_pct": q6["angle_fidelity_pct"],
                    "q6_position_pct": q6["position_fidelity_pct"],
                }
            )
        else:
            per_lesson.append(
                {
                    "lesson_id": lid,
                    "sign_key": sign_key,
                    "youtube_id": yt_id,
                    "placement": "kept_existing",
                    "gate4_passed": g4["passed"],
                    "q6_overall_pct": q6["overall_fidelity_pct"],
                }
            )

    parity_count = upgraded_in_signs + added_in_sentences
    return {
        "total_core_lessons": len(lessons),
        "parity_1to1_verified_count": parity_count,
        "upgraded_in_signs": upgraded_in_signs,
        "added_in_sentences": added_in_sentences,
        "mean_core_lecture_q6_pct": round(float(np.mean(q6_scores)), 2) if q6_scores else 0.0,
        "per_lesson": per_lesson,
    }


def enrich_and_populate_sentences(
    signs_map: Dict[str, Dict[str, Any]],
    sentences_map: Dict[str, Dict[str, Any]],
    pipeline_verified_by_slug: Dict[str, Dict[str, Any]],
    compile_fn: Any,
    max_total_bytes: int = 1_960_000,
    base_lib_shell: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    1. Attach compact `sentenceVi` + `phrases` onto multi-word everyday sentences already in `signs_map`.
    2. Populate `sentences_map` with additional verified multi-word everyday sentences from
       `robot_3d_windows/` (strictly Gate 4 PASS, Q6 >= 90%, 0 junk `_seg_`, within 2.0 MB budget).
    """
    enriched_in_signs = 0
    for key, clip in signs_map.items():
        if key != clip.get("slug"):
            continue
        label_vi = str(clip.get("labelVi") or "").strip()
        is_multi = ("_" in key and len(key.split("_")) >= 3) or (key in CURATED_SENTENCE_PHRASES)
        if not is_multi:
            continue
        phrases: List[str] = []
        if key in CURATED_SENTENCE_PHRASES:
            phrases.extend(CURATED_SENTENCE_PHRASES[key])
        if label_vi:
            clean_lbl = label_vi.replace("?", "").strip().lower()
            if clean_lbl and clean_lbl not in phrases:
                phrases.append(clean_lbl)
            clip["sentenceVi"] = label_vi
        if phrases:
            clip["phrases"] = list(dict.fromkeys(phrases))
            enriched_in_signs += 1

    # Add new verified whole-sentence clips (not already in signs_map) into sentences_map under strict byte budget
    added_new_sentences = 0
    current_bytes = len(
        json.dumps(
            {**(base_lib_shell or {}), "signs": signs_map, "sentences": sentences_map},
            ensure_ascii=False,
            separators=(",", ":"),
        ).encode("utf-8")
    )

    candidates: List[Tuple[float, str, Dict[str, Any]]] = []
    for slug, info in pipeline_verified_by_slug.items():
        if info.get("source") != "pipeline_verified_3d":
            continue
        if slug in signs_map or slug in sentences_map:
            continue
        if "_seg_" in slug or len(slug) > 48:
            continue
        tokens = [tok for tok in slug.split("_") if tok]
        if len(tokens) < 2:
            continue
        # Reject numeric/auto-caption noise slugs
        if any(tok.isdigit() for tok in tokens) and not slug.startswith("so_"):
            continue
        candidates.append((float(info.get("quality_score", 0.0)), slug, info))

    candidates.sort(key=lambda item: (-item[0], -len(item[1].split("_")), item[1]))

    for _q, slug, info in candidates:
        if current_bytes >= max_total_bytes - 5_000:
            break
        clip, g4, q6 = compile_fn(
            pose_key=slug,
            slug=slug,
            label_vi=info["label_vi"],
            source_video_id=info["source_video_id"],
            window_data=info["window_data"],
            quality_score=info["quality_score"],
            num_keyframes=8,
        )
        if not (g4["passed"] and q6["passed_q6_90pct"]):
            continue
        lbl = str(info["label_vi"]).strip()
        clip["sentenceVi"] = lbl
        clip["phrases"] = [lbl.lower()]
        clip_bytes = len(json.dumps({slug: clip}, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        if current_bytes + clip_bytes >= max_total_bytes:
            break
        sentences_map[slug] = clip
        current_bytes += clip_bytes
        added_new_sentences += 1

    return {
        "enriched_multiword_in_signs": enriched_in_signs,
        "sentences_map_count": len(sentences_map),
        "added_new_sentences_from_verified": added_new_sentences,
        "total_whole_sentence_entries": enriched_in_signs + len(sentences_map),
    }


def _clip_kinematic_signature(clip: Dict[str, Any]) -> np.ndarray:
    """Extract compact 18-D kinematic signature [mean_sh(3), std_sh(3), mean_el(1), std_el(1), mean_tw(1), mean_f(5), std_f(4)]."""
    kfs = clip.get("keyframes", [])
    if not kfs:
        return np.zeros(18, dtype=np.float64)
    sh_eulers = []
    el_xs = []
    twists = []
    fingers = []
    for kf in kfs:
        ra = kf.get("rightArm")
        if not ra:
            continue
        sh_eulers.append(quat_to_euler_xyz(ra["shoulderQ"]))
        ex, _, _ = quat_to_euler_xyz(ra["elbowQ"])
        el_xs.append(ex)
        twists.append(float(ra.get("forearmTwistY", 0.0)))
        fingers.append([float(c) for c in ra.get("fingers", [0.25] * 5)])
    if not sh_eulers:
        return np.zeros(18, dtype=np.float64)
    sh_arr = np.asarray(sh_eulers, dtype=np.float64)
    el_arr = np.asarray(el_xs, dtype=np.float64)
    tw_arr = np.asarray(twists, dtype=np.float64)
    f_arr = np.asarray(fingers, dtype=np.float64)
    return np.concatenate(
        [
            np.mean(sh_arr, axis=0),
            np.std(sh_arr, axis=0),
            [float(np.mean(el_arr)), float(np.std(el_arr)), float(np.mean(tw_arr))],
            np.mean(f_arr, axis=0),
            np.std(f_arr[:, 1:], axis=0),
        ]
    )


def audit_distinct_inter_sign_motion_variance(
    signs_map: Dict[str, Dict[str, Any]],
    sentences_map: Dict[str, Dict[str, Any]],
) -> Dict[str, Any]:
    """
    Verify that compiled robot clips have distinct inter-sign hand/arm trajectories
    (not generic/cloned gestures).
    """
    entries: List[Tuple[str, str, np.ndarray]] = []
    for key, clip in sorted(signs_map.items()):
        if key != clip.get("slug"):
            continue
        entries.append((key, str(clip.get("sourceVideoId") or ""), _clip_kinematic_signature(clip)))
    for key, clip in sorted(sentences_map.items()):
        entries.append((f"sentence:{key}", str(clip.get("sourceVideoId") or ""), _clip_kinematic_signature(clip)))

    n = len(entries)
    if n < 2:
        return {
            "clips_checked": n,
            "mean_pairwise_l2": 0.0,
            "near_identical_pairs_count": 0,
            "distinct_motion_rate_pct": 100.0,
            "passed": True,
        }

    sigs = np.stack([e[2] for e in entries], axis=0)
    near_identical: List[Dict[str, Any]] = []
    min_dists: List[float] = []
    pair_sum = 0.0
    pair_cnt = 0

    for i in range(n):
        diffs = sigs - sigs[i]
        dists = np.linalg.norm(diffs, axis=1)
        dists[i] = float("inf")
        j_min = int(np.argmin(dists))
        d_min = float(dists[j_min])
        min_dists.append(d_min)
        pair_sum += float(np.sum(dists[i + 1 :]))
        pair_cnt += n - i - 1
        if j_min > i and d_min < 0.03:
            near_identical.append({"a": entries[i][0], "b": entries[j_min][0], "l2": round(d_min, 5)})

    distinct_count = sum(1 for d in min_dists if d >= 0.03)
    distinct_rate = distinct_count / float(n) * 100.0
    return {
        "clips_checked": n,
        "mean_pairwise_l2": round(pair_sum / max(1, pair_cnt), 4),
        "mean_nearest_neighbor_l2": round(float(np.mean(min_dists)), 4),
        "near_identical_pairs_count": len(near_identical),
        "near_identical_samples": near_identical[:10],
        "distinct_motion_rate_pct": round(distinct_rate, 2),
        "passed": bool(distinct_rate >= 95.0),
    }
