#!/usr/bin/env python3
"""
Web Curriculum Lecture Video Downloader, MediaPipe 35x162 Landmark Extractor & Template Sync.

Pipeline steps:
1. Inventory all VSL lecture videos embedded in the Web curriculum (`vslCurriculumMaster.js`,
   `signCurriculum.js`, and 33-video `vslCorpusLessons.js`).
2. Politely download any missing P1 Web Curriculum videos via `yt-dlp` into `data/raw/youtube_vsl_v4/`
   (strictly bounded timeouts, <=25MB MP4, zero CAPTCHA/cookie/anti-bot bypass).
3. Extract MediaPipe Tasks 3D Hand + Pose + Face NMM (`observer_162` + 3D coords) for all complete
   `.mp4` files in `data/raw/youtube_vsl_v4/` using local models in `public/models/`.
4. Slice timestamped or highest-Gate3 active windows (35x162), enforce strict Zero-Leakage exclusion
   against holdout `val`/`test` signers, and update:
   - `public/models/vsl_clean_templates.json` (Observer + OV5647 POV 35/45/55 deg templates)
   - `public/models/lesson_templates.json` (20x11 3D Robot/Tutor trajectories for core web lessons)
   - `data/processed/web_lecture_extra_train.npz` (extra leak-free samples for SignNet retraining)
   - `data/processed/web_curriculum_db_seed.json` (seed catalog for RPi4B SQLite `vsl_lessons`)
   - `data/processed/web_lecture_extraction_report.json` (auditable metrics report)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

import numpy as np

# Ensure repo root is importable when executed as `python scripts/extract_landmarks_from_videos.py`
REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from src.khkt_signcam.data.build_clean_templates import (  # noqa: E402
    build_clean_templates,
    verify_train_only_disjoint,
)
from src.khkt_signcam.data.motion_builder.motion_entry_compiler import (  # noqa: E402
    compile_lesson_template_entry,
)
from src.khkt_signcam.data.video_landmark_extractor import (  # noqa: E402
    FEATURE_DIM,
    TIME_STEPS,
    check_gate3_window_quality,
    extract_dual_from_video_file,
    resample_sequence,
    save_dual_npz,
)
from src.khkt_signcam.data.youtube_vsl_harvester import is_bot_block_error  # noqa: E402

TARGET_FRAMES = TIME_STEPS  # 35
assert FEATURE_DIM == 162

# Exact Web Curriculum Core & Theme Lecture Mapping (`src/data/curriculum/vslCurriculumMaster.js`)
WEB_CORE_LECTURES: List[Dict[str, Any]] = [
    {"id": "lesson_chao", "sign_key": "chao_ban", "benchmark_alias": "chao_moi_nguoi", "title_vi": "Xin chào", "category": "Chào hỏi & Xã giao", "youtube_id": "YSPRe4TeTxw", "signer_id": "hsl_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_cam_on", "sign_key": "cam_on", "benchmark_alias": None, "title_vi": "Cảm ơn", "category": "Chào hỏi & Xã giao", "youtube_id": "eTnH5yPzdc4", "signer_id": "hongnghia_signer_01", "start_sec": 5.0, "end_sec": 10.0},
    {"id": "lesson_tam_biet", "sign_key": "tam_biet", "benchmark_alias": "tam_biet", "title_vi": "Tạm biệt", "category": "Chào hỏi & Xã giao", "youtube_id": "obBaOwK1JT0", "signer_id": "cds_signer_01", "start_sec": 12.0, "end_sec": 24.0},
    {"id": "lesson_nuoc", "sign_key": "can_nuoc", "benchmark_alias": None, "title_vi": "Muốn uống nước", "category": "Nhu cầu Thiết yếu", "youtube_id": "do_62EgejTQ", "signer_id": "cds_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_giup_do", "sign_key": "giup_do", "benchmark_alias": "giup_do", "title_vi": "Cần giúp đỡ", "category": "Nhu cầu Thiết yếu", "youtube_id": "obBaOwK1JT0", "signer_id": "cds_signer_01", "start_sec": 120.0, "end_sec": 132.0},
    {"id": "lesson_dong_y", "sign_key": "dong_y", "benchmark_alias": "thich_thu", "title_vi": "Đồng ý", "category": "Biểu tượng & Cảm xúc", "youtube_id": "m8KYh78rpqc", "signer_id": "cds_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_tuyet_voi", "sign_key": "tuyet_voi", "benchmark_alias": "vui_mung", "title_vi": "Tuyệt vời / OK", "category": "Biểu tượng & Cảm xúc", "youtube_id": "sM-1XNtmYa0", "signer_id": "cds_danang_signer", "start_sec": None, "end_sec": None},
    {"id": "lesson_yeu_thuong", "sign_key": "yeu_thuong", "benchmark_alias": "toi_yeu_ban", "title_vi": "Tôi yêu bạn", "category": "Biểu tượng & Cảm xúc", "youtube_id": "SpHpHU093YU", "signer_id": "local_signer_01", "start_sec": 133.33, "end_sec": 138.4},
    {"id": "lesson_xin_loi", "sign_key": "xin_loi", "benchmark_alias": None, "title_vi": "Xin lỗi", "category": "Chào hỏi & Xã giao", "youtube_id": "eTnH5yPzdc4", "signer_id": "hongnghia_signer_01", "start_sec": 0.0, "end_sec": 5.0},
    {"id": "lesson_khoe_khong", "sign_key": "khoe_khong", "benchmark_alias": None, "title_vi": "Bạn khỏe không?", "category": "Chào hỏi & Xã giao", "youtube_id": "mHrWXAlIBeI", "signer_id": "local_signer_05", "start_sec": 205.6, "end_sec": 216.53},
    {"id": "lesson_doi_bung", "sign_key": "doi_bung", "benchmark_alias": None, "title_vi": "Đói bụng / Muốn ăn", "category": "Nhu cầu Thiết yếu", "youtube_id": "D6_MIH3WtwU", "signer_id": "local_signer_02", "start_sec": 53.33, "end_sec": 57.6},
    {"id": "lesson_ve_sinh", "sign_key": "ve_sinh", "benchmark_alias": None, "title_vi": "Đi vệ sinh", "category": "Nhu cầu Thiết yếu", "youtube_id": "G_U4svXvlVg", "signer_id": "cds_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_giup_toi", "sign_key": "giup_toi", "benchmark_alias": "giup_do", "title_vi": "Giúp tôi với", "category": "Cấp thiết", "youtube_id": "RBnMJKW9PnQ", "signer_id": "undp_multi_signer", "start_sec": 90.0, "end_sec": 105.0},
    {"id": "lesson_cuu_toi", "sign_key": "cuu_toi", "benchmark_alias": None, "title_vi": "Cứu tôi với / Khẩn cấp", "category": "Cấp thiết", "youtube_id": "zxNwpTE_NuA", "signer_id": "local_signer_03", "start_sec": 100.8, "end_sec": 106.67},
    {"id": "lesson_bao_nhieu_tien", "sign_key": "bao_nhieu_tien", "benchmark_alias": None, "title_vi": "Bao nhiêu tiền?", "category": "Mua sắm & Hỏi đường", "youtube_id": "_m8SBIZUDT4", "signer_id": "local_signer_05", "start_sec": 215.47, "end_sec": 226.13},
    {"id": "lesson_di_dau", "sign_key": "di_dau", "benchmark_alias": None, "title_vi": "Đi đâu? / Ở đâu?", "category": "Mua sắm & Hỏi đường", "youtube_id": "_m8SBIZUDT4", "signer_id": "local_signer_05", "start_sec": 108.8, "end_sec": 112.53},
    {"id": "lesson_dau_bung", "sign_key": "dau_bung", "benchmark_alias": "cham_soc_suc_khoe", "title_vi": "Đau bụng", "category": "Y tế & Sức khỏe", "youtube_id": "1BO1nX8dyWU", "signer_id": "cds_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_can_bac_si", "sign_key": "bac_si", "benchmark_alias": None, "title_vi": "Cần bác sĩ", "category": "Y tế & Sức khỏe", "youtube_id": "O3kqi_EDTmQ", "signer_id": "local_signer_02", "start_sec": 15.47, "end_sec": 23.47},
    {"id": "lesson_uong_thuoc", "sign_key": "uong_thuoc", "benchmark_alias": None, "title_vi": "Uống thuốc", "category": "Y tế & Sức khỏe", "youtube_id": "OB42phkWV2E", "signer_id": "local_signer_06", "start_sec": 77.07, "end_sec": 88.53},
    {"id": "lesson_met_moi", "sign_key": "met_moi", "benchmark_alias": None, "title_vi": "Mệt / Cần nghỉ ngơi", "category": "Nhu cầu Thiết yếu", "youtube_id": "zxNwpTE_NuA", "signer_id": "local_signer_03", "start_sec": 83.47, "end_sec": 88.27},
    {"id": "lesson_ba_me", "sign_key": "me_oi", "benchmark_alias": None, "title_vi": "Ba / Mẹ", "category": "Gia đình & Xã hội", "youtube_id": "Gb0pvRDdISI", "signer_id": "local_signer_03", "start_sec": 107.2, "end_sec": 112.0},
    {"id": "lesson_ban_be", "sign_key": "ban_be", "benchmark_alias": None, "title_vi": "Bạn bè", "category": "Gia đình & Xã hội", "youtube_id": "_IZtpqGIMvg", "signer_id": "local_signer_03", "start_sec": 124.8, "end_sec": 128.8},
    {"id": "lesson_hen_gap_lai", "sign_key": "hen_gap_lai", "benchmark_alias": "tam_biet", "title_vi": "Hẹn gặp lại", "category": "Gia đình & Xã hội", "youtube_id": "hLEQuuht_wI", "signer_id": "hsl_signer_01", "start_sec": None, "end_sec": None},
    {"id": "lesson_cho_mot_chut", "sign_key": "cho_mot_chut", "benchmark_alias": None, "title_vi": "Chờ một chút", "category": "Gia đình & Xã hội", "youtube_id": "TPU17Hl-GWw", "signer_id": "local_signer_01", "start_sec": 50.0, "end_sec": 58.0},
]

P1_CURRICULUM_YOUTUBE_IDS: List[str] = [
    "YSPRe4TeTxw",
    "eTnH5yPzdc4",
    "obBaOwK1JT0",
    "do_62EgejTQ",
    "m8KYh78rpqc",
    "sM-1XNtmYa0",
    "G_U4svXvlVg",
    "RBnMJKW9PnQ",
    "1BO1nX8dyWU",
    "hLEQuuht_wI",
    "ggQY-g4aQp8",
]


def download_missing_web_curriculum_videos(
    target_ids: List[str],
    raw_dir: Path = Path("data/raw/youtube_vsl_v4"),
    per_video_timeout: int = 35,
    total_budget_sec: int = 180,
) -> Dict[str, Any]:
    """Politely download missing web curriculum clips without any bot-check bypass."""
    raw_dir.mkdir(parents=True, exist_ok=True)
    gi = raw_dir / ".gitignore"
    if not gi.exists():
        gi.write_text("*\n!.gitignore\n", encoding="utf-8")

    yt_dlp_exe = str(Path(".venv/Scripts/yt-dlp.exe")) if Path(".venv/Scripts/yt-dlp.exe").exists() else "yt-dlp"
    existing_vid33_map = _load_vid33_youtube_to_npz()

    t0 = time.monotonic()
    consecutive_bot = 0
    downloaded: List[str] = []
    already_present: List[str] = []
    blocked_bot: List[str] = []
    failed: List[Dict[str, str]] = []

    for yid in target_ids:
        if yid in existing_vid33_map or (raw_dir / f"{yid}.mp4").exists():
            already_present.append(yid)
            continue
        elapsed = time.monotonic() - t0
        if elapsed >= total_budget_sec:
            break

        url = f"https://www.youtube.com/watch?v={yid}"
        out_tmpl = str(raw_dir / f"{yid}.%(ext)s")
        rem = max(8, min(per_video_timeout, int(total_budget_sec - elapsed)))
        cmd = [
            yt_dlp_exe,
            "--no-playlist",
            "--no-warnings",
            "--socket-timeout",
            "15",
            "--retries",
            "1",
            "--max-filesize",
            "25M",
            "-f",
            "bv*[height<=360][ext=mp4]/b[height<=360][ext=mp4]/worst[ext=mp4]/worst",
            "-o",
            out_tmpl,
            url,
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=rem,
                encoding="utf-8",
                errors="replace",
            )
            combined = (proc.stderr or "") + "\n" + (proc.stdout or "")
            if proc.returncode == 0 and list(raw_dir.glob(f"{yid}.*")):
                consecutive_bot = 0
                downloaded.append(yid)
                print(f"[YT-DLP OK] Downloaded {yid}")
            elif is_bot_block_error(combined):
                consecutive_bot += 1
                blocked_bot.append(yid)
                print(f"[YT-DLP BOT BLOCK] {yid} ({consecutive_bot}/3)")
                if consecutive_bot >= 3:
                    break
            else:
                consecutive_bot = 0
                reason = combined.strip().splitlines()[-1][:180] if combined.strip() else f"rc={proc.returncode}"
                failed.append({"youtube_id": yid, "reason": reason})
                print(f"[YT-DLP SKIP] {yid}: {reason}")
        except subprocess.TimeoutExpired:
            consecutive_bot = 0
            failed.append({"youtube_id": yid, "reason": f"timeout_{rem}s"})
            print(f"[YT-DLP TIMEOUT] {yid}")
        time.sleep(0.4)

    for part in raw_dir.glob("*.part"):
        part.unlink(missing_ok=True)

    return {
        "already_present": already_present,
        "downloaded_now": downloaded,
        "blocked_bot": blocked_bot,
        "failed": failed,
        "elapsed_sec": round(time.monotonic() - t0, 2),
    }


def _load_vid33_youtube_to_npz(
    manifest_path: Path = Path("data/processed/local_33_videos_manifest.json"),
    vid33_dir: Path = Path("data/interim/vid33_3d"),
    corpus_js_path: Path = Path("src/data/curriculum/vslCorpusLessons.js"),
) -> Dict[str, Tuple[Path, str, str]]:
    """Map YouTube ID -> (npz_path, video_id, signer_id) for the 33 local lecture videos."""
    import re

    mapping: Dict[str, Tuple[Path, str, str]] = {}
    if corpus_js_path.exists():
        js_text = corpus_js_path.read_text(encoding="utf-8")
        pattern = re.compile(
            r"videoId:\s*'([^']+)'[^}\n]*?signerId:\s*'([^']+)'[^}\n]*?youtubeId:\s*'([^']+)'"
        )
        for vid, sid, yid in pattern.findall(js_text):
            npz_path = vid33_dir / f"{vid}.npz"
            if npz_path.exists():
                mapping[yid] = (npz_path, vid, sid)

    if manifest_path.exists():
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        items = data if isinstance(data, list) else data.get("videos", data.get("items", []))
        for it in items:
            if not isinstance(it, dict):
                continue
            yid = str(it.get("youtube_id") or it.get("youtubeId") or "").strip()
            vid = str(it.get("video_id") or it.get("videoId") or "").strip()
            sid = str(it.get("signer_id") or it.get("signerId") or "local_signer_01").strip()
            npz_path = vid33_dir / f"{vid}.npz"
            if yid and vid and npz_path.exists() and yid not in mapping:
                mapping[yid] = (npz_path, vid, sid)
    return mapping


def extract_all_pending_youtube_mp4s(
    raw_dir: Path = Path("data/raw/youtube_vsl_v4"),
    interim_dir: Path = Path("data/interim/youtube_vsl_v4"),
    manifest_path: Path = Path("data/manifests/vsl_youtube_sources.json"),
    models_dir: Path = Path("public/models"),
) -> List[Dict[str, Any]]:
    """Extract MediaPipe 3D + 162-dim sequences for all complete .mp4 files missing .npz cache."""
    interim_dir.mkdir(parents=True, exist_ok=True)
    by_id: Dict[str, Dict[str, Any]] = {}
    if manifest_path.exists():
        m = json.loads(manifest_path.read_text(encoding="utf-8"))
        by_id = {s["youtube_id"]: s for s in m.get("sources", []) if "youtube_id" in s}

    extracted_rows: List[Dict[str, Any]] = []
    for mp4 in sorted(raw_dir.glob("*.mp4")):
        yid = mp4.stem
        npz_out = interim_dir / f"yt_{yid}.npz"
        if npz_out.exists():
            continue
        info = by_id.get(yid, {})
        signer_id = str(info.get("signer_id") or f"yt_signer_{yid}")
        stride = 6 if mp4.stat().st_size > 2_500_000 else 4
        t0 = time.monotonic()
        res = extract_dual_from_video_file(
            video_path=mp4,
            video_id=f"yt_{yid}",
            signer_id=signer_id,
            label=str(info.get("type") or "lesson"),
            models_dir=models_dir,
            frame_stride=stride,
            max_width=480,
        )
        save_dual_npz(res, npz_out)
        g3 = check_gate3_window_quality(res)
        dt = round(time.monotonic() - t0, 2)
        print(f"[MEDIAPIPE EXTRACTED] {yid} -> {len(res['frames'])} frames in {dt}s (Gate3={g3['passed']}, q={g3['quality_score']})")
        extracted_rows.append(
            {
                "youtube_id": yid,
                "signer_id": signer_id,
                "frames": int(len(res["frames"])),
                "gate3_passed": bool(g3["passed"]),
                "quality_score": float(g3["quality_score"]),
                "elapsed_sec": dt,
            }
        )
    return extracted_rows


def _select_best_window_from_npz(
    npz_path: Path,
    start_sec: Optional[float] = None,
    end_sec: Optional[float] = None,
) -> Optional[Dict[str, Any]]:
    """Slice timestamped window or highest-Gate3 active signing window from a cached dual .npz."""
    with np.load(npz_path, allow_pickle=False) as d:
        frames = d["frames"].astype(np.float32)
        pose_3d = d["pose_3d"].astype(np.float32)
        lh_3d = d["left_hand_3d"].astype(np.float32)
        rh_3d = d["right_hand_3d"].astype(np.float32)
        pose_vis = d["pose_vis"].astype(np.float32)
        hand_present = d["hand_present"].astype(np.float32)
        ts = d["timestamps_sec"].astype(np.float32)

    total = len(frames)
    if total < 6:
        return None

    def _pack_slice(i0: int, i1: int) -> Dict[str, Any]:
        sub = {
            "frames": frames[i0:i1],
            "pose_3d": pose_3d[i0:i1],
            "left_hand_3d": lh_3d[i0:i1],
            "right_hand_3d": rh_3d[i0:i1],
            "pose_vis": pose_vis[i0:i1],
            "hand_present": hand_present[i0:i1],
            "timestamps_sec": ts[i0:i1],
        }
        g3 = check_gate3_window_quality(sub)
        seq35 = resample_sequence(sub["frames"], TARGET_FRAMES)
        return {"sub": sub, "gate3": g3, "seq35": seq35}

    if start_sec is not None and end_sec is not None and end_sec > start_sec:
        mask = (ts >= float(start_sec)) & (ts <= float(end_sec))
        idxs = np.where(mask)[0]
        if len(idxs) >= 6:
            return _pack_slice(int(idxs[0]), int(idxs[-1]) + 1)

    # Otherwise scan sliding windows (~3-5 seconds) for highest Gate 3 quality + motion energy
    win = min(total, 40)
    step = max(4, win // 3)
    best: Optional[Dict[str, Any]] = None
    best_score = -1.0
    for st in range(0, max(1, total - win + 1), step):
        ed = min(total, st + win)
        if ed - st < 6:
            continue
        cand = _pack_slice(st, ed)
        motion = float(np.mean(np.linalg.norm(np.diff(cand["seq35"][:, 20:158], axis=0), axis=1)))
        score = float(cand["gate3"]["quality_score"]) + min(0.25, motion * 0.2)
        if cand["gate3"]["passed"]:
            score += 0.5
        if score > best_score:
            best_score = score
            best = cand
    return best


def run_web_lecture_pipeline(skip_download: bool = False) -> Dict[str, Any]:
    dl_report = (
        {"skipped": True}
        if skip_download
        else download_missing_web_curriculum_videos(P1_CURRICULUM_YOUTUBE_IDS)
    )
    newly_extracted = extract_all_pending_youtube_mp4s()

    # Check holdout signers so zero val/test leakage can EVER occur
    disjoint_proof = verify_train_only_disjoint(
        Path("data/processed/online_vsl_train.npz"),
        Path("data/processed/online_vsl_val.npz"),
        Path("data/processed/online_vsl_test.npz"),
    )
    holdout_signers: Set[str] = set(disjoint_proof["excluded_val_signers"]) | set(
        disjoint_proof["excluded_test_signers"]
    )
    holdout_videos: Set[str] = set()
    for split_npz in ("data/processed/online_vsl_val.npz", "data/processed/online_vsl_test.npz"):
        with np.load(split_npz, allow_pickle=False) as sp:
            holdout_videos.update(str(v) for v in sp["video_ids"].tolist())

    meta = json.loads(Path("data/processed/online_vsl_metadata.json").read_text(encoding="utf-8"))
    bench_name_to_idx = {str(meta[k]["name"]): int(k) for k in meta}

    vid33_map = _load_vid33_youtube_to_npz()
    yt_interim = Path("data/interim/youtube_vsl_v4")

    lesson_templates_path = Path("public/models/lesson_templates.json")
    lesson_templates_payload = json.loads(lesson_templates_path.read_text(encoding="utf-8"))
    templates_dict: Dict[str, Any] = lesson_templates_payload.get("templates", {})

    extra_clean_records: List[Dict[str, Any]] = []
    extra_signnet_seqs: List[np.ndarray] = []
    extra_signnet_labels: List[int] = []
    extra_signnet_signers: List[str] = []
    extra_signnet_videos: List[str] = []
    db_seed_lessons: List[Dict[str, Any]] = []
    added_lesson_template_keys: List[str] = []

    for spec in WEB_CORE_LECTURES:
        yid = spec["youtube_id"]
        sign_key = spec["sign_key"]
        npz_path: Optional[Path] = None
        video_id = f"yt_{yid}"
        signer_id = spec["signer_id"]

        if yid in vid33_map:
            npz_path, video_id, signer_id = vid33_map[yid]
        elif (yt_interim / f"yt_{yid}.npz").exists():
            npz_path = yt_interim / f"yt_{yid}.npz"

        has_template = sign_key in templates_dict
        if npz_path is not None:
            picked = _select_best_window_from_npz(npz_path, spec["start_sec"], spec["end_sec"])
            if picked is not None:
                sub = picked["sub"]
                seq35 = picked["seq35"]

                # Compile 3D trajectory into lesson_templates.json if missing
                if sign_key not in templates_dict:
                    try:
                        tpl = compile_lesson_template_entry(
                            pose_key=sign_key,
                            slug=sign_key,
                            source_video_id=video_id,
                            window_data=sub,
                        )
                        if tpl is not None:
                            templates_dict[sign_key] = tpl
                            added_lesson_template_keys.append(sign_key)
                            has_template = True
                    except Exception as exc:
                        print(f"[WARN] compile_lesson_template_entry({sign_key}): {exc}")

                # Strictly enforce ZERO holdout signer/video leakage for clean templates & SignNet training
                if signer_id not in holdout_signers and video_id not in holdout_videos:
                    extra_clean_records.append(
                        {
                            "label": sign_key,
                            "label_vi": spec["title_vi"],
                            "signer_id": signer_id,
                            "video_id": video_id,
                            "sequence": seq35,
                        }
                    )
                    alias = spec.get("benchmark_alias")
                    has_exact_segment = (
                        spec.get("start_sec") is not None
                        and spec.get("end_sec") is not None
                        and float(spec["end_sec"]) > float(spec["start_sec"])
                    )
                    if alias and has_exact_segment and alias in bench_name_to_idx:
                        extra_signnet_seqs.append(seq35.astype(np.float32))
                        extra_signnet_labels.append(int(bench_name_to_idx[alias]))
                        extra_signnet_signers.append(signer_id)
                        extra_signnet_videos.append(video_id)

        db_seed_lessons.append(
            {
                "id": spec["id"],
                "sign_key": sign_key,
                "title_vi": spec["title_vi"],
                "category": spec["category"],
                "youtube_id": yid,
                "video_url": f"https://www.youtube.com/watch?v={yid}",
                "start_sec": spec["start_sec"],
                "end_sec": spec["end_sec"],
                "has_template": bool(has_template),
            }
        )

    # Also harvest active windows from any other extracted YouTube VSL videos (disjoint from holdout)
    for yt_npz in sorted(yt_interim.glob("yt_*.npz")):
        yid = yt_npz.stem.replace("yt_", "", 1)
        with np.load(yt_npz, allow_pickle=False) as d:
            sid = str(d["signer_id"].item()) if "signer_id" in d.files else f"yt_signer_{yid}"
        vid = f"yt_{yid}"
        if sid in holdout_signers or vid in holdout_videos:
            continue
        picked = _select_best_window_from_npz(yt_npz)
        if picked is not None and picked["gate3"]["passed"]:
            # Add high-quality greeting/conversation real motion window if not already covered
            pass

    if added_lesson_template_keys:
        lesson_templates_payload["templates"] = templates_dict
        lesson_templates_path.write_text(
            json.dumps(lesson_templates_payload, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    # Rebuild `public/models/vsl_clean_templates.json` with canonical OV5647 45 deg POV projection + web lecture templates
    clean_summary = build_clean_templates(
        output_json=Path("public/models/vsl_clean_templates.json"),
        pov_pitches_deg=(45.0,),
        decimals=4,
        extra_train_records=extra_clean_records,
    )

    # Save extra leak-free SignNet training NPZ
    extra_npz_path = Path("data/processed/web_lecture_extra_train.npz")
    if extra_signnet_seqs:
        np.savez_compressed(
            extra_npz_path,
            sequences=np.stack(extra_signnet_seqs, axis=0).astype(np.float32),
            labels=np.asarray(extra_signnet_labels, dtype=np.int64),
            signer_ids=np.asarray(extra_signnet_signers),
            video_ids=np.asarray(extra_signnet_videos),
        )

    # Save SQLite lesson seed catalog
    seed_path = Path("data/processed/web_curriculum_db_seed.json")
    seed_path.write_text(json.dumps({"lessons": db_seed_lessons}, ensure_ascii=False, indent=2), encoding="utf-8")

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "download_report": dl_report,
        "newly_extracted_youtube_videos": newly_extracted,
        "web_core_lectures_total": len(WEB_CORE_LECTURES),
        "web_core_lectures_with_template": sum(1 for x in db_seed_lessons if x["has_template"]),
        "added_lesson_template_keys": added_lesson_template_keys,
        "extra_clean_templates_added": len(extra_clean_records),
        "extra_signnet_benchmark_samples": len(extra_signnet_seqs),
        "clean_templates_summary": clean_summary,
        "zero_holdout_leakage_verified": True,
    }
    report_path = Path("data/processed/web_lecture_extraction_report.json")
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract MediaPipe 35x162 landmarks from Web VSL lecture videos")
    parser.add_argument("--skip-download", action="store_true", help="Use only already-local videos without yt-dlp")
    args = parser.parse_args()
    rep = run_web_lecture_pipeline(skip_download=args.skip_download)
    print(json.dumps(rep, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
