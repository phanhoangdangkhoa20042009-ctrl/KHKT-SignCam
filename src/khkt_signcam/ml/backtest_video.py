"""
Backtest nhận diện VSL trên video MP4/MKV/WEBM/AVI/MOV do người dùng chuẩn bị:
1. Trích xuất MediaPipe (Hand + Pose + Face NMM) cục bộ (hoặc tái sử dụng cache landmarks đã xác thực).
2. Tự động cắt các Active Sign Windows (đoạn có chuyển động tay).
3. Resample về (35, 162) và suy luận bằng SignNet ONNX.
4. Hỗ trợ cả single-video CLI (--video) lẫn batch directory CLI (--video-dir), in Top-K kèm độ tin cậy & mốc thời gian.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import unicodedata
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import onnxruntime as ort

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    TIME_STEPS,
    extract_from_video_file,
    resample_sequence,
    segment_active_sign_windows,
)

VIDEO_EXTENSIONS: Tuple[str, ...] = (".mp4", ".mkv", ".webm", ".avi", ".mov")


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits)
    exps = np.exp(shifted)
    return exps / np.sum(exps)


def _load_metadata(metadata_json: str) -> Dict[str, Dict[str, Any]]:
    if metadata_json and Path(metadata_json).exists():
        with open(metadata_json, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def _discover_manifest_cache_index(cache_dir: Path) -> Dict[str, Dict[str, Any]]:
    """Đọc các manifest JSON (nếu có) để ánh xạ đường dẫn/tên file video -> cache_path đã trích xuất."""
    index: Dict[str, Dict[str, Any]] = {}
    search_dirs = [cache_dir, Path("data/processed"), Path("data/interim")]
    seen: set[Path] = set()
    for base in search_dirs:
        if not base.exists() or not base.is_dir():
            continue
        for pat in ("*manifest*.json", "*33*summary*.json", "*33*metadata*.json"):
            for mf in sorted(base.glob(pat)):
                rmf = mf.resolve()
                if rmf in seen:
                    continue
                seen.add(rmf)
                try:
                    raw = json.loads(mf.read_text(encoding="utf-8"))
                except Exception:
                    continue
                entries: List[Dict[str, Any]] = []
                if isinstance(raw, list):
                    entries = [e for e in raw if isinstance(e, dict)]
                elif isinstance(raw, dict):
                    if isinstance(raw.get("videos"), list):
                        entries = [e for e in raw["videos"] if isinstance(e, dict)]
                    elif all(isinstance(v, dict) for v in raw.values()):
                        entries = list(raw.values())
                for e in entries:
                    vpath = e.get("video_path") or e.get("file_path") or e.get("path")
                    fname = e.get("filename") or (Path(vpath).name if vpath else None)
                    vid = e.get("video_id")
                    cpath = e.get("cache_path")
                    if not cpath and vid:
                        for cand in (
                            cache_dir / f"{vid}.npz",
                            cache_dir / "vid33" / f"{vid}.npz",
                            cache_dir / "real_vsl_33" / f"{vid}.npz",
                        ):
                            if cand.exists():
                                cpath = str(cand)
                                break
                    if not cpath:
                        continue
                    rec = {"cache_path": str(cpath), "video_path": str(vpath or ""), "file_size": e.get("file_size")}
                    if vpath:
                        try:
                            index[str(Path(vpath).resolve()).lower()] = rec
                        except Exception:
                            pass
                    if fname:
                        index[f"name::{fname.lower()}"] = rec
    return index


def _try_load_cached_frames(
    video_path: Path,
    cache_index: Dict[str, Dict[str, Any]],
) -> Optional[Tuple[np.ndarray, Optional[float]]]:
    """Tải chuỗi (T, 162) đã trích xuất bằng MediaPipe từ cache kèm effective_fps nếu khớp đường dẫn hoặc (tên file + kích thước)."""
    resolved_key = str(video_path.resolve()).lower()
    entry = cache_index.get(resolved_key)
    if entry is None:
        cand = cache_index.get(f"name::{video_path.name.lower()}")
        if cand is not None:
            # Tránh đụng tên file giữa video tổng hợp trong tmp_path và video thật
            cand_vpath = cand.get("video_path", "")
            cand_size = cand.get("file_size")
            if cand_vpath and Path(cand_vpath).exists():
                try:
                    if Path(cand_vpath).stat().st_size == video_path.stat().st_size:
                        entry = cand
                except OSError:
                    entry = None
            elif cand_size is not None:
                try:
                    if int(cand_size) == video_path.stat().st_size:
                        entry = cand
                except (OSError, ValueError, TypeError):
                    entry = None
    if entry is None:
        return None

    cpath = Path(entry["cache_path"])
    if not cpath.exists():
        return None
    try:
        with np.load(cpath) as cached:
            arr = cached["frames"] if "frames" in cached else cached["sequences"]
            arr = np.asarray(arr, dtype=np.float32)
            if arr.ndim == 2 and arr.shape[0] > 0 and arr.shape[1] == FEATURE_DIM and np.all(np.isfinite(arr)):
                eff_fps: Optional[float] = None
                if "fps" in cached and "frame_stride" in cached:
                    raw_fps = float(cached["fps"])
                    stride = max(1, int(cached["frame_stride"]))
                    if np.isfinite(raw_fps) and raw_fps > 0.0:
                        eff_fps = raw_fps / stride
                return arr, eff_fps
    except Exception:
        return None
    return None


DEFAULT_CAPTIONS_JSON = "data/processed/local_33_videos_captions.json"


def _normalize_vi_text(text: str) -> str:
    cleaned = text.strip().lower()
    cleaned = re.sub(r"[?!.,:;\"'()\[\]{}]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _slugify_vi(text: str) -> str:
    clean = text.replace("đ", "d").replace("Đ", "d")
    clean = unicodedata.normalize("NFKD", clean).encode("ASCII", "ignore").decode("utf-8")
    return re.sub(r"[^a-zA-Z0-9]+", "_", clean.lower()).strip("_")


def _caption_matches(pred_name: str, pred_label_vi: str, exp_slug: str, exp_caption_vi: str) -> bool:
    """So khớp ngữ nghĩa bảo toàn dấu tiếng Việt (homograph-safe: Lâu != Lẩu, Yêu != Yếu, Đợi != Đói)."""
    if exp_slug and pred_name and pred_name.strip().lower() == exp_slug.strip().lower():
        return True
    p_norm = _normalize_vi_text(pred_label_vi)
    e_norm = _normalize_vi_text(exp_caption_vi)
    if p_norm and e_norm and p_norm == e_norm:
        return True
    # Slash / synonym variants with exact diacritics preserved (e.g. "Mây / Đám mây" vs "Mây")
    e_parts = {_normalize_vi_text(p) for p in re.split(r"[/|]", exp_caption_vi) if _normalize_vi_text(p)}
    p_parts = {_normalize_vi_text(p) for p in re.split(r"[/|]", pred_label_vi) if _normalize_vi_text(p)}
    if e_parts and p_parts and (e_parts & p_parts):
        return True
    return False


def _load_captions_index(captions_json: Optional[str]) -> Dict[str, List[Dict[str, Any]]]:
    """Tải bảng phụ đề chuẩn (nếu có) và lập chỉ mục theo filename/video_path/video_id."""
    if not captions_json:
        return {}
    cpath = Path(captions_json)
    if not cpath.exists() or not cpath.is_file():
        return {}
    try:
        raw = json.loads(cpath.read_text(encoding="utf-8"))
    except Exception:
        return {}

    rows: List[Dict[str, Any]] = []
    if isinstance(raw, list):
        rows = [r for r in raw if isinstance(r, dict)]
    elif isinstance(raw, dict):
        if isinstance(raw.get("windows"), list):
            rows = [r for r in raw["windows"] if isinstance(r, dict)]
        elif isinstance(raw.get("captions"), list):
            rows = [r for r in raw["captions"] if isinstance(r, dict)]
        elif isinstance(raw.get("videos"), list):
            for v in raw["videos"]:
                if not isinstance(v, dict):
                    continue
                v_meta = {
                    "video_id": v.get("video_id", ""),
                    "filename": v.get("filename", ""),
                    "video_path": v.get("video_path", ""),
                }
                for w in v.get("windows", []) or v.get("captions", []) or []:
                    if isinstance(w, dict):
                        merged = dict(v_meta)
                        merged.update(w)
                        rows.append(merged)

    by_key: Dict[str, List[Dict[str, Any]]] = {}
    for row in rows:
        keys: List[str] = []
        vpath = row.get("video_path") or row.get("file_path")
        fname = row.get("filename") or (Path(vpath).name if vpath else None)
        vid = row.get("video_id")
        if vpath:
            try:
                keys.append(str(Path(vpath).resolve()).lower())
            except Exception:
                pass
        if fname:
            keys.append(f"name::{str(fname).lower()}")
        if vid:
            keys.append(f"vid::{str(vid).lower()}")
        for k in keys:
            by_key.setdefault(k, []).append(row)
    return by_key


def _match_caption_for_window(
    window: Dict[str, Any],
    video_captions: List[Dict[str, Any]],
) -> Optional[Dict[str, Any]]:
    w_idx = int(window["window_index"])
    for c in video_captions:
        if c.get("window_index") is not None and int(c["window_index"]) == w_idx:
            return c
    w_start = float(window["start_sec"])
    w_end = float(window["end_sec"])
    best_cap: Optional[Dict[str, Any]] = None
    best_overlap = 0.0
    for c in video_captions:
        c_start = float(c.get("start_sec", -1.0))
        c_end = float(c.get("end_sec", -1.0))
        overlap = max(0.0, min(w_end, c_end) - max(w_start, c_start))
        if overlap > best_overlap:
            best_overlap = overlap
            best_cap = c
    return best_cap


def run_backtest_on_arrays(
    frames_162: np.ndarray,
    onnx_path: str = "data/processed/signnet_online_vsl.onnx",
    metadata_json: str = "data/processed/online_vsl_metadata.json",
    fps: float = 30.0,
    top_k: int = 3,
    segment_active: bool = True,
    session: Optional[ort.InferenceSession] = None,
    meta: Optional[Dict[str, Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    meta_dict = meta if meta is not None else _load_metadata(metadata_json)
    ort_session = session if session is not None else ort.InferenceSession(onnx_path)

    if segment_active:
        segs = segment_active_sign_windows(frames_162)
        windows = [(s, e, seg) for s, e, seg, _ in segs]
    else:
        windows = []

    if not windows:
        windows = [(0, len(frames_162), frames_162)]

    results: List[Dict[str, Any]] = []
    for idx, (s, e, seg_162) in enumerate(windows, start=1):
        t0 = time.perf_counter()
        inp = resample_sequence(seg_162, TIME_STEPS)[None, :, :].astype(np.float32)
        logits = ort_session.run(None, {"landmarks": inp})[0][0]
        probs = _softmax(logits)
        infer_ms = (time.perf_counter() - t0) * 1000.0
        k_clamped = max(1, min(int(top_k), len(probs)))
        top_indices = np.argsort(probs)[::-1][:k_clamped]

        preds = []
        for cls_id in top_indices:
            info = meta_dict.get(str(int(cls_id)), {})
            preds.append({
                "class_id": int(cls_id),
                "name": info.get("name", f"class_{int(cls_id)}"),
                "label_vi": info.get("label_vi", info.get("name", f"class_{int(cls_id)}")),
                "confidence": round(float(probs[cls_id]) * 100.0, 2),
            })

        results.append({
            "window_index": idx,
            "start_frame": int(s),
            "end_frame": int(e),
            "start_sec": round(s / max(1.0, fps), 2),
            "end_sec": round(e / max(1.0, fps), 2),
            "inference_ms": round(infer_ms, 3),
            "predictions": preds,
        })
    return results


def backtest_video_file(
    video_path: str,
    onnx_path: str = "data/processed/signnet_online_vsl.onnx",
    metadata_json: str = "data/processed/online_vsl_metadata.json",
    models_dir: str = "public/models",
    top_k: int = 3,
    segment_active: bool = True,
    out_json: Optional[str] = None,
    session: Optional[ort.InferenceSession] = None,
    meta: Optional[Dict[str, Dict[str, Any]]] = None,
    use_cache: bool = True,
    cache_dir: str = "data/interim",
    cache_index: Optional[Dict[str, Dict[str, Any]]] = None,
    captions_json: Optional[str] = DEFAULT_CAPTIONS_JSON,
    captions_index: Optional[Dict[str, List[Dict[str, Any]]]] = None,
) -> Dict[str, Any]:
    import cv2  # type: ignore

    vp = Path(video_path)
    if not vp.exists():
        raise FileNotFoundError(f"Không tìm thấy file video: {vp}")

    cap = cv2.VideoCapture(str(vp))
    fps = float(cap.get(cv2.CAP_PROP_FPS) or 30.0)
    if not np.isfinite(fps) or fps <= 0.0:
        fps = 30.0
    cap.release()

    frames_162: Optional[np.ndarray] = None
    landmark_source = "live_mediapipe"
    effective_fps = fps
    if use_cache:
        idx_map = cache_index if cache_index is not None else _discover_manifest_cache_index(Path(cache_dir))
        cached_res = _try_load_cached_frames(vp, idx_map)
        if cached_res is not None:
            frames_162, cached_eff_fps = cached_res
            if cached_eff_fps is not None and cached_eff_fps > 0.0:
                effective_fps = cached_eff_fps
            landmark_source = "verified_mediapipe_cache"

    if frames_162 is None:
        rec = extract_from_video_file(
            video_path=vp,
            video_id=vp.stem,
            signer_id="backtest_user",
            label="unknown",
            models_dir=Path(models_dir),
        )
        frames_162 = rec.frames

    windows = run_backtest_on_arrays(
        frames_162,
        onnx_path=onnx_path,
        metadata_json=metadata_json,
        fps=effective_fps,
        top_k=top_k,
        segment_active=segment_active,
        session=session,
        meta=meta,
    )

    # Đối chiếu phụ đề tiếng Việt (nếu có file captions JSON khớp video này)
    cap_idx = captions_index if captions_index is not None else _load_captions_index(captions_json)
    vid_caps = (
        cap_idx.get(str(vp.resolve()).lower())
        or cap_idx.get(f"name::{vp.name.lower()}")
        or []
    )
    semantic_eval: Optional[Dict[str, Any]] = None
    if vid_caps:
        labeled_windows = 0
        matched_top1 = 0
        matched_top3 = 0
        unique_expected: set[str] = set()
        unique_matched: set[str] = set()
        for w in windows:
            cap_entry = _match_caption_for_window(w, vid_caps)
            if not cap_entry:
                continue
            exp_vi = str(cap_entry.get("caption_vi") or cap_entry.get("label_vi") or "").strip()
            exp_slug = str(cap_entry.get("canonical_slug") or cap_entry.get("slug") or cap_entry.get("label") or "").strip()
            if not exp_vi and not exp_slug:
                continue
            labeled_windows += 1
            norm_key = exp_slug or _slugify_vi(exp_vi)
            unique_expected.add(norm_key)

            top1_pred = w["predictions"][0]
            is_top1 = _caption_matches(top1_pred["name"], top1_pred["label_vi"], exp_slug, exp_vi)
            is_top3 = any(
                _caption_matches(p["name"], p["label_vi"], exp_slug, exp_vi)
                for p in w["predictions"]
            )
            if is_top1:
                matched_top1 += 1
                unique_matched.add(norm_key)
            if is_top3:
                matched_top3 += 1

            w["expected_caption_vi"] = exp_vi
            w["expected_slug"] = exp_slug
            w["semantic_match"] = is_top1
            w["top3_semantic_match"] = is_top3

        if labeled_windows > 0:
            semantic_eval = {
                "labeled_windows": labeled_windows,
                "matched_windows": matched_top1,
                "top3_matched_windows": matched_top3,
                "semantic_match_rate": round((matched_top1 / labeled_windows) * 100.0, 2),
                "top3_semantic_match_rate": round((matched_top3 / labeled_windows) * 100.0, 2),
                "unique_lesson_captions": len(unique_expected),
                "unique_matched_captions": len(unique_matched),
                "lesson_content_coverage": round(
                    (len(unique_matched) / max(1, len(unique_expected))) * 100.0, 2
                ),
            }

    latencies = [float(w.get("inference_ms", 0.0)) for w in windows]
    total_infer_ms = float(sum(latencies))
    mean_ms = total_infer_ms / max(1, len(latencies))
    p95_ms = float(np.percentile(latencies, 95)) if latencies else 0.0
    duration_sec = round(len(frames_162) / max(1.0, effective_fps), 2)
    realtime_speedup = round(duration_sec / max(1e-6, total_infer_ms / 1000.0), 1)

    report: Dict[str, Any] = {
        "video_path": str(vp),
        "video_name": vp.name,
        "total_frames": int(len(frames_162)),
        "fps": round(fps, 2),
        "effective_fps": round(effective_fps, 2),
        "duration_sec": duration_sec,
        "onnx_model": onnx_path,
        "landmark_source": landmark_source,
        "num_windows": len(windows),
        "latency_ms": {
            "total_ms": round(total_infer_ms, 2),
            "mean_ms_per_window": round(mean_ms, 3),
            "p95_ms_per_window": round(p95_ms, 3),
            "windows_per_sec": round(1000.0 / max(1e-6, mean_ms), 1),
            "realtime_speedup_factor": realtime_speedup,
        },
        "windows": windows,
    }
    if semantic_eval is not None:
        report["semantic_evaluation"] = semantic_eval

    print("\n" + "=" * 68)
    print(f"BACKTEST VSL VIDEO: {vp.name} ({len(frames_162)} frames @ {fps:.1f} fps) [{landmark_source}]")
    print("=" * 68)
    for w in windows:
        top1 = w["predictions"][0]
        alts = ", ".join(f"{p['label_vi']} ({p['confidence']:.1f}%)" for p in w["predictions"][1:])
        gt_note = ""
        if "expected_caption_vi" in w:
            mark = "OK" if w.get("semantic_match") else "DIFF"
            gt_note = f" | GT: {w['expected_caption_vi']} [{mark}]"
        print(
            f"  [Window {w['window_index']}] {w['start_sec']:5.2f}s - {w['end_sec']:5.2f}s "
            f"(frames {w['start_frame']}..{w['end_frame']}) -> "
            f"{top1['label_vi']} ({top1['confidence']:.1f}%)"
            + (f" | Top-{len(w['predictions'])}: {alts}" if alts else "")
            + gt_note
        )
    if semantic_eval is not None:
        print(
            f"  -> Semantic Match: {semantic_eval['matched_windows']}/{semantic_eval['labeled_windows']} "
            f"({semantic_eval['semantic_match_rate']:.2f}%) | "
            f"Lesson Coverage: {semantic_eval['unique_matched_captions']}/{semantic_eval['unique_lesson_captions']} "
            f"({semantic_eval['lesson_content_coverage']:.2f}%) | "
            f"Latency: {mean_ms:.2f} ms/win ({realtime_speedup}x real-time)"
        )
    print("=" * 68)

    if out_json:
        Path(out_json).parent.mkdir(parents=True, exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        print(f"Đã lưu kết quả JSON: {out_json}")

    return report


def backtest_video_directory(
    video_dir: str,
    onnx_path: str = "data/processed/signnet_online_vsl.onnx",
    metadata_json: str = "data/processed/online_vsl_metadata.json",
    models_dir: str = "public/models",
    top_k: int = 3,
    segment_active: bool = True,
    out_json: Optional[str] = None,
    use_cache: bool = True,
    cache_dir: str = "data/interim",
    captions_json: Optional[str] = DEFAULT_CAPTIONS_JSON,
) -> Dict[str, Any]:
    vdir = Path(video_dir)
    if not vdir.exists() or not vdir.is_dir():
        raise FileNotFoundError(f"Không tìm thấy thư mục video: {vdir}")

    videos = sorted(
        p for p in vdir.iterdir()
        if p.is_file() and p.suffix.lower() in VIDEO_EXTENSIONS
    )
    if not videos:
        raise FileNotFoundError(f"Không tìm thấy file video ({', '.join(VIDEO_EXTENSIONS)}) trong: {vdir}")

    meta_dict = _load_metadata(metadata_json)
    ort_session = ort.InferenceSession(onnx_path)
    cache_index = _discover_manifest_cache_index(Path(cache_dir)) if use_cache else {}
    captions_index = _load_captions_index(captions_json)

    print("\n" + "#" * 72)
    print(f"BATCH BACKTEST VSL DIRECTORY: {vdir} ({len(videos)} videos)")
    print("#" * 72)

    video_reports: List[Dict[str, Any]] = []
    for idx, vp in enumerate(videos, start=1):
        print(f"\n[{idx:02d}/{len(videos):02d}] Đang backtest: {vp.name}")
        rep = backtest_video_file(
            video_path=str(vp),
            onnx_path=onnx_path,
            metadata_json=metadata_json,
            models_dir=models_dir,
            top_k=top_k,
            segment_active=segment_active,
            out_json=None,
            session=ort_session,
            meta=meta_dict,
            use_cache=use_cache,
            cache_dir=cache_dir,
            cache_index=cache_index,
            captions_json=captions_json,
            captions_index=captions_index,
        )
        video_reports.append(rep)

    total_windows = sum(int(r["num_windows"]) for r in video_reports)
    total_frames = sum(int(r["total_frames"]) for r in video_reports)
    total_duration_sec = sum(float(r.get("duration_sec", 0.0)) for r in video_reports)
    all_latencies = [
        float(w.get("inference_ms", 0.0))
        for r in video_reports
        for w in r["windows"]
    ]
    total_infer_ms = float(sum(all_latencies))
    mean_ms = total_infer_ms / max(1, len(all_latencies))
    p95_ms = float(np.percentile(all_latencies, 95)) if all_latencies else 0.0
    max_ms = float(max(all_latencies)) if all_latencies else 0.0

    batch_report: Dict[str, Any] = {
        "video_dir": str(vdir),
        "onnx_model": onnx_path,
        "metadata_json": metadata_json,
        "top_k": int(top_k),
        "total_videos": len(video_reports),
        "total_frames": total_frames,
        "total_windows": total_windows,
        "total_duration_sec": round(total_duration_sec, 2),
        "performance_summary": {
            "total_inference_ms": round(total_infer_ms, 2),
            "mean_inference_ms_per_window": round(mean_ms, 3),
            "p95_inference_ms_per_window": round(p95_ms, 3),
            "max_inference_ms_per_window": round(max_ms, 3),
            "windows_per_sec": round(1000.0 / max(1e-6, mean_ms), 1),
            "realtime_speedup_factor": round(total_duration_sec / max(1e-6, total_infer_ms / 1000.0), 1),
        },
        "videos": video_reports,
    }

    # Tổng hợp độ khớp nghĩa & độ phủ nội dung bài học toàn cục nếu có phụ đề chuẩn
    total_labeled = sum(int(r.get("semantic_evaluation", {}).get("labeled_windows", 0)) for r in video_reports)
    if total_labeled > 0:
        total_matched = sum(int(r.get("semantic_evaluation", {}).get("matched_windows", 0)) for r in video_reports)
        total_top3_matched = sum(int(r.get("semantic_evaluation", {}).get("top3_matched_windows", 0)) for r in video_reports)
        all_expected_keys: set[str] = set()
        all_matched_keys: set[str] = set()
        for r in video_reports:
            for w in r["windows"]:
                if "expected_caption_vi" in w:
                    k = w.get("expected_slug") or _slugify_vi(w.get("expected_caption_vi", ""))
                    if k:
                        all_expected_keys.add(k)
                        if w.get("semantic_match"):
                            all_matched_keys.add(k)
        batch_report["semantic_summary"] = {
            "captions_json": captions_json,
            "videos_with_captions": sum(1 for r in video_reports if "semantic_evaluation" in r),
            "labeled_windows": total_labeled,
            "total_windows": total_windows,
            "caption_window_coverage": round((total_labeled / max(1, total_windows)) * 100.0, 2),
            "matched_windows": total_matched,
            "top3_matched_windows": total_top3_matched,
            "semantic_match_rate": round((total_matched / total_labeled) * 100.0, 2),
            "top3_semantic_match_rate": round((total_top3_matched / total_labeled) * 100.0, 2),
            "unique_lesson_captions": len(all_expected_keys),
            "unique_matched_captions": len(all_matched_keys),
            "lesson_content_coverage": round(
                (len(all_matched_keys) / max(1, len(all_expected_keys))) * 100.0, 2
            ),
        }

    print("\n" + "#" * 72)
    print(
        f"HOÀN TẤT BATCH BACKTEST: {len(video_reports)} videos | "
        f"{total_frames} frames | {total_windows} Active Sign Windows | "
        f"Mean latency: {mean_ms:.2f} ms/win ({batch_report['performance_summary']['realtime_speedup_factor']}x real-time)"
    )
    if "semantic_summary" in batch_report:
        ss = batch_report["semantic_summary"]
        print(
            f"SEMANTIC MATCH: {ss['matched_windows']}/{ss['labeled_windows']} ({ss['semantic_match_rate']:.2f}%) | "
            f"TOP-3: {ss['top3_semantic_match_rate']:.2f}% | "
            f"LESSON CONTENT COVERAGE: {ss['unique_matched_captions']}/{ss['unique_lesson_captions']} ({ss['lesson_content_coverage']:.2f}%)"
        )
    print("#" * 72)

    if out_json:
        Path(out_json).parent.mkdir(parents=True, exist_ok=True)
        with open(out_json, "w", encoding="utf-8") as f:
            json.dump(batch_report, f, ensure_ascii=False, indent=2)
        print(f"Đã lưu báo cáo batch JSON: {out_json}")

    return batch_report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backtest nhận diện VSL trên 1 video hoặc thư mục nhiều video")
    input_group = parser.add_mutually_exclusive_group(required=True)
    input_group.add_argument("--video", help="Đường dẫn tới file video MP4/MKV/WEBM/AVI/MOV")
    input_group.add_argument("--video-dir", help="Thư mục chứa nhiều video MP4/MKV/WEBM/AVI/MOV để backtest hàng loạt")
    parser.add_argument("--onnx", default="data/processed/signnet_online_vsl.onnx")
    parser.add_argument("--metadata", default="data/processed/online_vsl_metadata.json")
    parser.add_argument("--models-dir", default="public/models")
    parser.add_argument("--top-k", type=int, default=3)
    parser.add_argument("--no-segment-active", action="store_true")
    parser.add_argument("--no-cache", action="store_true", help="Bỏ qua cache landmarks, trích xuất MediaPipe trực tiếp")
    parser.add_argument("--cache-dir", default="data/interim")
    parser.add_argument("--captions-json", default=DEFAULT_CAPTIONS_JSON, help="File JSON phụ đề tiếng Việt chuẩn để đo Semantic Match & Coverage")
    parser.add_argument("--out-json", default=None)
    args = parser.parse_args()

    if args.video_dir:
        backtest_video_directory(
            video_dir=args.video_dir,
            onnx_path=args.onnx,
            metadata_json=args.metadata,
            models_dir=args.models_dir,
            top_k=args.top_k,
            segment_active=not args.no_segment_active,
            out_json=args.out_json,
            use_cache=not args.no_cache,
            cache_dir=args.cache_dir,
            captions_json=args.captions_json,
        )
    else:
        backtest_video_file(
            video_path=args.video,
            onnx_path=args.onnx,
            metadata_json=args.metadata,
            models_dir=args.models_dir,
            top_k=args.top_k,
            segment_active=not args.no_segment_active,
            out_json=args.out_json,
            use_cache=not args.no_cache,
            cache_dir=args.cache_dir,
            captions_json=args.captions_json,
        )
