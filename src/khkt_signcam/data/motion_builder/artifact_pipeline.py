"""End-to-end Phase 2 batch extraction and JSON artifact compiler."""

from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from src.khkt_signcam.data.motion_builder.constants import (
    COORD_SYSTEM,
    DEFAULT_CAPTIONS_JSON,
    DEFAULT_CORPUS_LESSONS_JS,
    DEFAULT_INTERIM_3D_DIR,
    DEFAULT_LOCAL_VIDEO_DIR,
    DEFAULT_MODELS_DIR,
    DEFAULT_MOTION_LIB_OUT,
    DEFAULT_QIPEDC_DIR,
    DEFAULT_REPORT_OUT,
    DEFAULT_TEMPLATES_OUT,
    MOTION_LIBRARY_VERSION,
    QIPEDC_LABEL_VI,
    QIPEDC_SLUG_TO_POSE_KEY,
)
from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (
    compile_lesson_template_entry,
    compile_sign_motion_entry,
    parse_corpus_lessons_mapping,
)
from src.khkt_signcam.data.motion_builder.video_window_extractor import (
    _extract_single_video_worker,
    _slice_window_by_time,
    _trim_active_subwindow,
)
from src.khkt_signcam.data.video_landmark_extractor import check_gate3_window_quality


def build_phase2_3d_artifacts(
    video_dir: Path = DEFAULT_LOCAL_VIDEO_DIR,
    captions_json: Path = DEFAULT_CAPTIONS_JSON,
    corpus_lessons_js: Path = DEFAULT_CORPUS_LESSONS_JS,
    qipedc_dir: Optional[Path] = DEFAULT_QIPEDC_DIR,
    interim_3d_dir: Path = DEFAULT_INTERIM_3D_DIR,
    models_dir: Path = DEFAULT_MODELS_DIR,
    motion_lib_out: Path = DEFAULT_MOTION_LIB_OUT,
    templates_out: Path = DEFAULT_TEMPLATES_OUT,
    report_out: Path = DEFAULT_REPORT_OUT,
    frame_stride: int = 4,
    max_width: int = 640,
    max_workers: int = 6,
    num_keyframes: int = 12,
    resample_len: int = 20,
    force_refresh: bool = False,
) -> Dict[str, Any]:
    """
    Pipeline toàn trình Phase 2 Extractor + Motion Library + Lesson Templates:
    1. Trích xuất kép 3D cho 33 video cục bộ -> `data/interim/vid33_3d/*.npz`
    2. Cắt theo cửa sổ chú thích (`local_33_videos_captions.json` + `vslCorpusLessons.js`)
       và tùy chọn clip QIPEDC (`data/raw/online_vsl/`), kiểm lọc bằng Offline Gate 3.
    3. Biên dịch `public/models/vsl_robot_motion_library.json` (< 2 MB) và
       `public/models/lesson_templates.json`.
    4. Xuất báo cáo minh bạch `data/processed/phase2_extraction_report.json`.
    """
    caps_payload = json.loads(captions_json.read_text(encoding="utf-8"))
    windows_meta: List[Dict[str, Any]] = list(caps_payload.get("windows", []))
    corpus_lessons = parse_corpus_lessons_mapping(corpus_lessons_js)

    # Bảng tra cứu nhanh windowId -> corpus lesson & canonical_slug -> poseKey
    lesson_by_wid: Dict[str, Dict[str, Any]] = {l["windowId"]: l for l in corpus_lessons}
    pose_key_by_slug: Dict[str, str] = {l["slug"]: l["poseKey"] for l in corpus_lessons}

    # Danh sách 33 video duy nhất
    video_entries: Dict[str, Dict[str, Any]] = {}
    for w in windows_meta:
        vid = w["video_id"]
        if vid not in video_entries:
            video_entries[vid] = {
                "video_id": vid,
                "video_num": int(w["video_num"]),
                "filename": w["filename"],
                "signer_id": w["signer_id"],
            }

    interim_3d_dir.mkdir(parents=True, exist_ok=True)
    tasks: List[Tuple[str, str, str, str, str, str, int, int, bool]] = []
    for vid, info in sorted(video_entries.items(), key=lambda kv: kv[1]["video_num"]):
        vpath = video_dir / info["filename"]
        cpath = interim_3d_dir / f"{vid}.npz"
        tasks.append((
            str(vpath),
            vid,
            info["signer_id"],
            str(cpath),
            str(models_dir),
            vid,
            int(frame_stride),
            int(max_width),
            bool(force_refresh),
        ))

    video_results: List[Dict[str, Any]] = []
    if max_workers <= 1:
        for t in tasks:
            video_results.append(_extract_single_video_worker(t))
    else:
        with ProcessPoolExecutor(max_workers=max_workers) as pool:
            futs = [pool.submit(_extract_single_video_worker, t) for t in tasks]
            for fut in as_completed(futs):
                video_results.append(fut.result())

    video_results.sort(key=lambda r: r["video_id"])
    succeeded_videos = [r for r in video_results if r["status"] == "succeeded"]
    failed_videos = [r for r in video_results if r["status"] != "succeeded"]

    # Tải cache .npz vừa trích xuất cho từng video thành công
    npz_cache: Dict[str, Dict[str, np.ndarray]] = {}
    for r in succeeded_videos:
        with np.load(Path(r["cache_path"])) as data:
            npz_cache[r["video_id"]] = {k: data[k].copy() for k in data.files}

    # Đánh giá Gate 3 trên từng cửa sổ từ vựng (bỏ qua intro banner)
    candidates_by_slug: Dict[str, List[Dict[str, Any]]] = {}
    candidates_by_pose_key: Dict[str, List[Dict[str, Any]]] = {}
    rejected_windows: List[Dict[str, Any]] = []
    passed_windows_count = 0
    skipped_intro_count = 0

    for w in windows_meta:
        if w.get("is_intro_banner", False):
            skipped_intro_count += 1
            continue
        vid = w["video_id"]
        wid = w["global_id"]
        slug = str(w["canonical_slug"])
        label_vi = str(w.get("canonical_vi") or w.get("caption_vi") or slug)

        lesson_match = lesson_by_wid.get(wid)
        pose_key = lesson_match["poseKey"] if lesson_match else pose_key_by_slug.get(slug, slug)
        if lesson_match:
            slug = lesson_match["slug"]
            label_vi = lesson_match["labelVi"]

        if vid not in npz_cache:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": ["video_extraction_failed"],
            })
            continue

        raw_win = _slice_window_by_time(npz_cache[vid], float(w["start_sec"]), float(w["end_sec"]))
        if raw_win is None:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": ["empty_time_slice"],
            })
            continue

        trimmed = _trim_active_subwindow(raw_win)
        g3 = check_gate3_window_quality(trimmed)
        if not g3["passed"]:
            rejected_windows.append({
                "window_id": wid,
                "video_id": vid,
                "slug": slug,
                "reasons": g3["reasons"],
                "metrics": g3["metrics"],
            })
            continue

        passed_windows_count += 1
        cand = {
            "window_id": wid,
            "video_id": vid,
            "slug": slug,
            "pose_key": pose_key,
            "label_vi": label_vi,
            "quality_score": float(g3["quality_score"]),
            "window_data": trimmed,
            "source": "vid33",
        }
        candidates_by_slug.setdefault(slug, []).append(cand)
        candidates_by_pose_key.setdefault(pose_key, []).append(cand)

    # Trích xuất thêm QIPEDC (25 từ lõi vùng miền B/N/T) để phủ các poseKey lõi như giup_do, yeu_thuong, rat_vui...
    qipedc_stats = {"processed_clips": 0, "passed_clips": 0, "rejected_clips": 0}
    if qipedc_dir is not None and qipedc_dir.exists():
        qipedc_cache_dir = interim_3d_dir / "_qipedc"
        qipedc_cache_dir.mkdir(parents=True, exist_ok=True)
        q_tasks: List[Tuple[str, str, str, str, str, str, int, int, bool]] = []
        q_meta_by_id: Dict[str, Tuple[str, str]] = {}
        for word_dir in sorted(p for p in qipedc_dir.iterdir() if p.is_dir()):
            slug = word_dir.name
            clips = sorted(word_dir.glob("*.mp4"))
            if not clips:
                continue
            # Lấy tối đa 2 clip đầu mỗi từ để chọn mẫu chất lượng nhất (nhanh gọn)
            for clip in clips[:2]:
                qid = f"qipedc_{slug}_{clip.stem}"
                q_meta_by_id[qid] = (slug, clip.stem)
                q_tasks.append((
                    str(clip),
                    qid,
                    f"qipedc_{clip.stem[-1]}",
                    str(qipedc_cache_dir / f"{qid}.npz"),
                    str(models_dir),
                    slug,
                    max(2, frame_stride // 2),
                    max_width,
                    bool(force_refresh),
                ))

        q_results: List[Dict[str, Any]] = []
        if max_workers <= 1 or len(q_tasks) <= 2:
            for t in q_tasks:
                q_results.append(_extract_single_video_worker(t))
        else:
            with ProcessPoolExecutor(max_workers=min(max_workers, 6)) as pool:
                futs = [pool.submit(_extract_single_video_worker, t) for t in q_tasks]
                for fut in as_completed(futs):
                    q_results.append(fut.result())

        for qr in q_results:
            qipedc_stats["processed_clips"] += 1
            qid = qr["video_id"]
            slug, _stem = q_meta_by_id[qid]
            pose_key = QIPEDC_SLUG_TO_POSE_KEY.get(slug, slug)
            label_vi = QIPEDC_LABEL_VI.get(slug, slug.replace("_", " "))
            if qr["status"] != "succeeded":
                qipedc_stats["rejected_clips"] += 1
                rejected_windows.append({"window_id": qid, "video_id": qid, "slug": slug, "reasons": [qr.get("reason", "failed")]})
                continue
            with np.load(Path(qr["cache_path"])) as data:
                win_d = {
                    "frames": data["frames"].copy(),
                    "nmm_frames": data["nmm_frames"].copy(),
                    "pose_3d": data["pose_3d"].copy(),
                    "left_hand_3d": data["left_hand_3d"].copy(),
                    "right_hand_3d": data["right_hand_3d"].copy(),
                    "pose_vis": data["pose_vis"].copy(),
                    "hand_present": data["hand_present"].copy(),
                    "duration_sec": max(0.8, float(data["timestamps_sec"][-1]) if len(data["timestamps_sec"]) else 1.5),
                }
            trimmed = _trim_active_subwindow(win_d)
            g3 = check_gate3_window_quality(trimmed)
            if not g3["passed"]:
                qipedc_stats["rejected_clips"] += 1
                rejected_windows.append({"window_id": qid, "video_id": qid, "slug": slug, "reasons": g3["reasons"], "metrics": g3["metrics"]})
                continue
            qipedc_stats["passed_clips"] += 1
            cand = {
                "window_id": qid,
                "video_id": qid,
                "slug": slug,
                "pose_key": pose_key,
                "label_vi": label_vi,
                "quality_score": float(g3["quality_score"]),
                "window_data": trimmed,
                "source": "qipedc",
            }
            candidates_by_slug.setdefault(slug, []).append(cand)
            candidates_by_pose_key.setdefault(pose_key, []).append(cand)

    # Biên dịch 2 JSON đầu ra (chọn cửa sổ đạt quality_score cao nhất cho mỗi slug & poseKey)
    def _build_jsons_for_keyframes(k_frames: int) -> Tuple[Dict[str, Any], Dict[str, Any]]:
        signs_map: Dict[str, Dict[str, Any]] = {}
        templates_map: Dict[str, Dict[str, Any]] = {}

        # 1. Trước hết biên dịch tất cả slug đạt Gate 3
        for slug, cands in sorted(candidates_by_slug.items()):
            best = max(cands, key=lambda c: c["quality_score"])
            motion_entry = compile_sign_motion_entry(
                pose_key=best["pose_key"],
                slug=best["slug"],
                label_vi=best["label_vi"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                quality_score=best["quality_score"],
                num_keyframes=k_frames,
            )
            tmpl_entry = compile_lesson_template_entry(
                pose_key=best["pose_key"],
                slug=best["slug"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                resample_len=resample_len,
            )
            signs_map[slug] = motion_entry
            templates_map[slug] = tmpl_entry

        # 2. Đảm bảo mọi poseKey ánh xạ từ vslCorpusLessons.js / vslPoseCatalog.js đều có khóa trực tiếp
        for pkey, cands in sorted(candidates_by_pose_key.items()):
            if pkey in signs_map:
                continue
            best = max(cands, key=lambda c: c["quality_score"])
            signs_map[pkey] = compile_sign_motion_entry(
                pose_key=pkey,
                slug=best["slug"],
                label_vi=best["label_vi"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                quality_score=best["quality_score"],
                num_keyframes=k_frames,
            )
            templates_map[pkey] = compile_lesson_template_entry(
                pose_key=pkey,
                slug=best["slug"],
                source_video_id=best["video_id"],
                window_data=best["window_data"],
                resample_len=resample_len,
            )

        motion_lib = {
            "version": MOTION_LIBRARY_VERSION,
            "coordSystem": COORD_SYSTEM,
            "restBoneAxis": [0, -1, 0],
            "signs": signs_map,
        }
        lesson_templates = {
            "version": MOTION_LIBRARY_VERSION,
            "resampleLen": int(resample_len),
            "templates": templates_map,
        }
        return motion_lib, lesson_templates

    # Tự động giữ vsl_robot_motion_library.json < 2.0 MB
    chosen_k = int(num_keyframes)
    motion_lib, lesson_templates = _build_jsons_for_keyframes(chosen_k)
    motion_json_str = json.dumps(motion_lib, ensure_ascii=False, separators=(",", ":"))
    while len(motion_json_str.encode("utf-8")) >= 1_950_000 and chosen_k > 8:
        chosen_k -= 2
        motion_lib, lesson_templates = _build_jsons_for_keyframes(chosen_k)
        motion_json_str = json.dumps(motion_lib, ensure_ascii=False, separators=(",", ":"))

    templates_json_str = json.dumps(lesson_templates, ensure_ascii=False, separators=(",", ":"))

    motion_lib_out.parent.mkdir(parents=True, exist_ok=True)
    templates_out.parent.mkdir(parents=True, exist_ok=True)
    report_out.parent.mkdir(parents=True, exist_ok=True)

    motion_lib_out.write_text(motion_json_str, encoding="utf-8")
    templates_out.write_text(templates_json_str, encoding="utf-8")

    motion_size_bytes = motion_lib_out.stat().st_size
    templates_size_bytes = templates_out.stat().st_size

    report = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "coordSystem": COORD_SYSTEM,
        "restBoneAxis": [0, -1, 0],
        "frameStride": int(frame_stride),
        "keyframesPerSign": chosen_k,
        "resampleLen": int(resample_len),
        "videos": {
            "total": len(video_results),
            "succeeded": len(succeeded_videos),
            "failed": len(failed_videos),
            "failedDetails": failed_videos,
            "perVideo": video_results,
        },
        "windows": {
            "totalCaptionWindows": len(windows_meta),
            "skippedIntroBanners": skipped_intro_count,
            "evaluatedVocabWindows": len(windows_meta) - skipped_intro_count,
            "passedGate3": passed_windows_count,
            "rejectedGate3": len([r for r in rejected_windows if not str(r["window_id"]).startswith("qipedc_")]),
            "qipedc": qipedc_stats,
            "rejectedDetails": rejected_windows,
        },
        "outputs": {
            "interim3dDir": str(interim_3d_dir),
            "interim3dNpzCount": len(succeeded_videos),
            "motionLibraryPath": str(motion_lib_out),
            "motionLibrarySignCount": len(motion_lib["signs"]),
            "motionLibrarySizeBytes": motion_size_bytes,
            "lessonTemplatesPath": str(templates_out),
            "lessonTemplatesCount": len(lesson_templates["templates"]),
            "lessonTemplatesSizeBytes": templates_size_bytes,
        },
    }
    report_out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report
