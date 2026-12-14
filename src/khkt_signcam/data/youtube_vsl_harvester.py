"""
Bounded Polite YouTube VSL Harvester & Landmark Extractor (VSL v4 Phase 3).

Strict safety rules:
- NEVER bypass CAPTCHA or anti-bot challenges (no browser cookie extraction, no anti-bot evasion).
- Stop immediately after 3 consecutive bot/cookies/429 blocks and mark entries `BLOCKED_BOT`.
- Strictly enforce per-video timeout (default 30s) and total download wall-clock budget (default 150s <= 180s).
- Raw downloaded clips live in `data/raw/youtube_vsl_v4/` with a local `.gitignore` so videos are never committed.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

BOT_ERROR_MARKERS = (
    "sign in to confirm you’re not a bot",
    "sign in to confirm you're not a bot",
    "confirm you are not a bot",
    "cookies",
    "http error 429",
    "too many requests",
    "captcha",
    "bot detection",
)


def is_bot_block_error(stderr_text: str) -> bool:
    low = (stderr_text or "").lower()
    return any(marker in low for marker in BOT_ERROR_MARKERS)


def load_existing_video_ids(
    online_vsl_dir: Path = Path("data/raw/online_vsl"),
    local_manifest: Path = Path("data/processed/local_33_videos_manifest.json"),
) -> Set[str]:
    existing: Set[str] = set()
    if online_vsl_dir.exists():
        for p in online_vsl_dir.rglob("*"):
            if p.is_file():
                existing.add(p.stem)
    if local_manifest.exists():
        try:
            data = json.loads(local_manifest.read_text(encoding="utf-8"))
            items = data if isinstance(data, list) else data.get("videos", data.get("items", []))
            for it in items:
                if isinstance(it, dict):
                    for k in ("youtube_id", "video_id", "id"):
                        v = it.get(k)
                        if isinstance(v, str) and v.strip():
                            existing.add(v.strip())
        except Exception:
            pass
    return existing


def select_candidate_sources(
    sources: List[Dict[str, Any]],
    existing_ids: Set[str],
    max_videos: int = 22,
) -> List[Dict[str, Any]]:
    """Select high-value phrase/sentence videos not already present locally."""
    phrases_sentences = [
        s for s in sources
        if s.get("youtube_id") not in existing_ids
        and s.get("verified_status") in ("VERIFIED_OEMBED", "VERIFIED")
        and s.get("type") in ("phrase", "sentence")
        and "Existing repo" not in str(s.get("license_note", ""))
    ]
    # Diversify across channels & prioritize phrase/sentence lessons
    by_channel: Dict[str, List[Dict[str, Any]]] = {}
    for s in phrases_sentences:
        by_channel.setdefault(s.get("channel", "unknown"), []).append(s)

    selected: List[Dict[str, Any]] = []
    # Round-robin across channels so we get multi-signer diversity
    while len(selected) < max_videos:
        progressed = False
        for ch in list(by_channel.keys()):
            if by_channel[ch]:
                selected.append(by_channel[ch].pop(0))
                progressed = True
                if len(selected) >= max_videos:
                    break
        if not progressed:
            break

    # Backfill with remaining non-existing verified sources if needed
    if len(selected) < max_videos:
        sel_ids = {s["youtube_id"] for s in selected}
        for s in sources:
            yid = s.get("youtube_id")
            if yid and yid not in existing_ids and yid not in sel_ids and s.get("verified_status") in ("VERIFIED_OEMBED", "VERIFIED"):
                selected.append(s)
                sel_ids.add(yid)
                if len(selected) >= max_videos:
                    break

    return selected


def run_bounded_download(
    manifest_path: Path = Path("data/manifests/vsl_youtube_sources.json"),
    out_dir: Path = Path("data/raw/youtube_vsl_v4"),
    max_videos: int = 22,
    per_video_timeout: int = 30,
    total_budget_sec: int = 150,
    max_consecutive_bot_blocks: int = 3,
    yt_dlp_exe: Optional[str] = None,
) -> Dict[str, Any]:
    out_dir.mkdir(parents=True, exist_ok=True)
    # Ensure raw videos are never committed to git
    gitignore_path = out_dir / ".gitignore"
    if not gitignore_path.exists():
        gitignore_path.write_text("*\n!.gitignore\n", encoding="utf-8")

    if yt_dlp_exe is None:
        venv_exe = Path(".venv/Scripts/yt-dlp.exe")
        yt_dlp_exe = str(venv_exe) if venv_exe.exists() else "yt-dlp"

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    sources: List[Dict[str, Any]] = manifest["sources"]
    by_id = {s["youtube_id"]: s for s in sources}

    existing_ids = load_existing_video_ids()
    # Also detect already downloaded files in out_dir
    already_local = {p.stem for p in out_dir.glob("*.mp4")}
    candidates = select_candidate_sources(sources, existing_ids | already_local, max_videos=max_videos)

    t0 = time.monotonic()
    consecutive_bot = 0
    stopped_due_to_bot = False
    stopped_due_to_budget = False
    downloaded: List[str] = sorted(already_local)
    blocked_bot: List[str] = []
    failed: List[Dict[str, str]] = []
    attempted = 0

    for item in candidates:
        elapsed = time.monotonic() - t0
        if elapsed >= total_budget_sec:
            stopped_due_to_budget = True
            break

        yid = item["youtube_id"]
        url = item["url"]
        out_tmpl = str(out_dir / f"{yid}.%(ext)s")
        remaining = max(5, min(per_video_timeout, int(total_budget_sec - elapsed)))
        attempted += 1

        cmd = [
            yt_dlp_exe,
            "--no-playlist",
            "--no-warnings",
            "--socket-timeout", "15",
            "--retries", "1",
            "--max-filesize", "25M",
            "-f", "bv*[height<=360][ext=mp4]/b[height<=360][ext=mp4]/worst[ext=mp4]/worst",
            "-o", out_tmpl,
            url,
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=remaining,
                encoding="utf-8",
                errors="replace",
            )
            stderr = (proc.stderr or "") + "\n" + (proc.stdout or "")
            if proc.returncode == 0:
                consecutive_bot = 0
                # Locate downloaded file
                matches = list(out_dir.glob(f"{yid}.*"))
                if matches:
                    downloaded.append(yid)
                    by_id[yid]["download_status"] = "DOWNLOADED"
                    by_id[yid]["local_file"] = str(matches[0].as_posix())
                else:
                    failed.append({"youtube_id": yid, "reason": "exit_0_no_file"})
                    by_id[yid]["download_status"] = "ERROR_NO_FILE"
            elif is_bot_block_error(stderr):
                consecutive_bot += 1
                blocked_bot.append(yid)
                by_id[yid]["verified_status"] = "BLOCKED_BOT"
                by_id[yid]["download_status"] = "BLOCKED_BOT"
                by_id[yid]["download_error"] = stderr.strip().splitlines()[-1][:200] if stderr.strip() else "bot_block"
                if consecutive_bot >= max_consecutive_bot_blocks:
                    stopped_due_to_bot = True
                    break
            else:
                consecutive_bot = 0
                err_line = stderr.strip().splitlines()[-1][:200] if stderr.strip() else f"rc={proc.returncode}"
                failed.append({"youtube_id": yid, "reason": err_line})
                by_id[yid]["download_status"] = "ERROR"
                by_id[yid]["download_error"] = err_line
        except subprocess.TimeoutExpired:
            consecutive_bot = 0
            failed.append({"youtube_id": yid, "reason": f"timeout_{remaining}s"})
            by_id[yid]["download_status"] = "TIMEOUT"

        time.sleep(0.5)

    # Recompute manifest summary counts
    from collections import Counter
    manifest["counts_by_verified_status"] = dict(Counter(s["verified_status"] for s in sources))
    manifest["download_summary"] = {
        "attempted": attempted,
        "downloaded_count": len(downloaded),
        "blocked_bot_count": len(blocked_bot),
        "failed_count": len(failed),
        "stopped_due_to_bot": stopped_due_to_bot,
        "stopped_due_to_budget": stopped_due_to_budget,
        "elapsed_sec": round(time.monotonic() - t0, 2),
    }
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "attempted": attempted,
        "downloaded": downloaded,
        "blocked_bot": blocked_bot,
        "failed": failed,
        "stopped_due_to_bot": stopped_due_to_bot,
        "stopped_due_to_budget": stopped_due_to_budget,
        "elapsed_sec": round(time.monotonic() - t0, 2),
        "counts_by_verified_status": manifest["counts_by_verified_status"],
    }


def extract_downloaded_videos(
    manifest_path: Path = Path("data/manifests/vsl_youtube_sources.json"),
    raw_dir: Path = Path("data/raw/youtube_vsl_v4"),
    out_npz_dir: Path = Path("data/interim/youtube_vsl_v4"),
    report_path: Path = Path("data/processed/youtube_vsl_v4_extraction_report.json"),
    target_ids: Optional[List[str]] = None,
    max_videos: int = 5,
) -> Dict[str, Any]:
    """Run MediaPipe dual 3D landmark extraction + Gate 3 window audit on downloaded clips."""
    from src.khkt_signcam.data.video_landmark_extractor import (
        check_gate3_window_quality,
        extract_dual_from_video_file,
        save_dual_npz,
    )

    for part in raw_dir.glob("*.part"):
        part.unlink(missing_ok=True)

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    by_id = {s["youtube_id"]: s for s in manifest["sources"]}

    # Reconcile manifest download_status with complete .mp4 files on disk
    complete_mp4s = sorted(raw_dir.glob("*.mp4"))
    complete_ids = {p.stem for p in complete_mp4s}
    for yid, s in by_id.items():
        if s.get("download_status") == "DOWNLOADED" and yid not in complete_ids:
            s["download_status"] = "PARTIAL_OVER_LIMIT"
            s.pop("local_file", None)

    manifest.setdefault("download_summary", {})
    manifest["download_summary"]["downloaded_count"] = len(complete_mp4s)
    manifest["download_summary"]["downloaded_ids"] = [p.stem for p in complete_mp4s]
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    out_npz_dir.mkdir(parents=True, exist_ok=True)
    if target_ids is None:
        # Pick shortest complete mp4s first for fast extraction
        ranked = sorted(complete_mp4s, key=lambda p: p.stat().st_size)[:max_videos]
        chosen_ids = [p.stem for p in ranked]
    else:
        chosen_ids = [yid for yid in target_ids if (raw_dir / f"{yid}.mp4").exists()]

    results: List[Dict[str, Any]] = []
    for yid in chosen_ids:
        vp = raw_dir / f"{yid}.mp4"
        info = by_id.get(yid, {})
        t0 = time.monotonic()
        stride = 6 if vp.stat().st_size > 2_500_000 else 4
        res = extract_dual_from_video_file(
            video_path=vp,
            video_id=f"yt_{yid}",
            signer_id=info.get("signer_id", f"yt_signer_{yid}"),
            label=info.get("type", "phrase"),
            frame_stride=stride,
            max_width=480,
        )
        npz_path = save_dual_npz(res, out_npz_dir / f"yt_{yid}.npz")
        full_g3 = check_gate3_window_quality(res)

        t_len = len(res["frames"])
        win = 45
        step = 30
        win_total = 0
        win_passed = 0
        best_q = 0.0
        for st in range(0, max(1, t_len - win + 1), step):
            ed = min(t_len, st + win)
            if ed - st < 15:
                continue
            win_total += 1
            sub = {
                "frames": res["frames"][st:ed],
                "pose_3d": res["pose_3d"][st:ed],
                "left_hand_3d": res["left_hand_3d"][st:ed],
                "right_hand_3d": res["right_hand_3d"][st:ed],
                "pose_vis": res["pose_vis"][st:ed],
                "hand_present": res["hand_present"][st:ed],
            }
            g3 = check_gate3_window_quality(sub)
            if g3["passed"]:
                win_passed += 1
                best_q = max(best_q, g3["quality_score"])

        elapsed = round(time.monotonic() - t0, 2)
        pass_rate = round(100.0 * win_passed / max(1, win_total), 2)
        row = {
            "youtube_id": yid,
            "channel": info.get("channel", ""),
            "title": info.get("title", ""),
            "signer_id": info.get("signer_id", ""),
            "type": info.get("type", ""),
            "extracted_frames": t_len,
            "frame_stride": stride,
            "elapsed_sec": elapsed,
            "npz_path": str(npz_path.as_posix()),
            "full_video_gate3": full_g3,
            "sliding_windows_total": win_total,
            "sliding_windows_passed": win_passed,
            "sliding_window_pass_rate_pct": pass_rate,
            "best_window_quality_score": round(best_q, 4),
        }
        results.append(row)
        print(
            f"[EXTRACTED] {yid}: {t_len}f in {elapsed}s | full_g3={full_g3['passed']} "
            f"(q={full_g3['quality_score']}) | windows={win_passed}/{win_total} ({pass_rate}%)"
        )

    payload = {
        "complete_mp4_count": len(complete_mp4s),
        "extracted_count": len(results),
        "extracted_videos": results,
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Bounded polite YouTube VSL downloader & extractor")
    parser.add_argument("--manifest", default="data/manifests/vsl_youtube_sources.json")
    parser.add_argument("--out-dir", default="data/raw/youtube_vsl_v4")
    parser.add_argument("--max-videos", type=int, default=22)
    parser.add_argument("--timeout", type=int, default=30)
    parser.add_argument("--budget", type=int, default=150)
    parser.add_argument("--extract-only", action="store_true")
    parser.add_argument("--extract-max", type=int, default=5)
    args = parser.parse_args()
    if args.extract_only:
        res = extract_downloaded_videos(
            manifest_path=Path(args.manifest),
            raw_dir=Path(args.out_dir),
            max_videos=args.extract_max,
        )
    else:
        res = run_bounded_download(
            manifest_path=Path(args.manifest),
            out_dir=Path(args.out_dir),
            max_videos=args.max_videos,
            per_video_timeout=args.timeout,
            total_budget_sec=args.budget,
        )
    print(json.dumps(res, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
