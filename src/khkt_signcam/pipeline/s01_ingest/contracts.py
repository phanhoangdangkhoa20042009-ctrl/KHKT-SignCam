"""
Stage 01 — Polite Ingest & Verify-Before-Delete Contracts.

Guarantees:
- Never uses browser cookies, proxies, or any CAPTCHA/anti-bot bypass.
- Stops on consecutive bot/429 blocks.
- Verifies saved `.npz` files (reload via allow_pickle=False, shapes, 0 NaN/Inf, SHA-256)
  BEFORE permitting deletion of temporary raw video/subtitle files.
- Never deletes `.gitignore`.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

from src.khkt_signcam.data.youtube_vsl_harvester import is_bot_block_error

MEDIA_EXTENSIONS = (".mp4", ".mkv", ".webm", ".part", ".m4a", ".ts", ".mov", ".avi", ".vtt", ".srt")
VIDEO_EXTENSIONS = (".mp4", ".mkv", ".webm", ".part", ".mov", ".avi")


@dataclass(frozen=True)
class IngestConfig:
    """Polite, bounded video ingest parameters (strictly anti-bot compliant)."""

    max_height: int = 480
    max_filesize_mb: int = 35
    per_video_timeout_sec: int = 45
    polite_sleep_sec: float = 2.0
    max_consecutive_bot_blocks: int = 3
    subtitle_langs: Tuple[str, ...] = ("vi",)
    allow_cookies: bool = False

    def __post_init__(self) -> None:
        if self.allow_cookies:
            raise ValueError("allow_cookies=True is forbidden by anti-bot safety policy")
        if self.max_height <= 0 or self.max_filesize_mb <= 0:
            raise ValueError("max_height and max_filesize_mb must be positive")
        if self.per_video_timeout_sec < 5:
            raise ValueError("per_video_timeout_sec must be >= 5")


@dataclass
class VerifyBeforeDeleteResult:
    """Structured result of reloading and validating an extracted NPZ before raw cleanup."""

    npz_path: str
    ok: bool
    sha256: str = ""
    num_frames: int = 0
    hand_valid_pct: float = 0.0
    array_shapes: Dict[str, List[int]] = field(default_factory=dict)
    reasons: List[str] = field(default_factory=list)


@dataclass
class ShardManifestSummary:
    """Normalized view of a shard manifest and its verified NPZ artifacts."""

    shard_id: str
    manifest_path: str
    videos: List[Dict[str, Any]]
    window_npz_files: List[str]
    frame_npz_files: List[str]
    ok_count: int
    bot_blocked_count: int
    raw_bytes_freed: int


def compute_file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def build_polite_yt_dlp_command(
    url: str,
    out_template: str,
    config: Optional[IngestConfig] = None,
    yt_dlp_exe: str = "yt-dlp",
) -> List[str]:
    """Build a polite, cookie-free yt-dlp command with strict size & timeout bounds."""
    cfg = config or IngestConfig()
    langs = ",".join(cfg.subtitle_langs)
    fmt = (
        f"bv*[height<={cfg.max_height}][ext=mp4]/b[height<={cfg.max_height}][ext=mp4]/"
        f"worst[ext=mp4]/worst"
    )
    return [
        yt_dlp_exe,
        "--no-playlist",
        "--no-warnings",
        "--socket-timeout",
        "15",
        "--retries",
        "1",
        "--max-filesize",
        f"{cfg.max_filesize_mb}M",
        "--write-sub",
        "--write-auto-sub",
        "--sub-lang",
        langs,
        "--convert-subs",
        "vtt",
        "-f",
        fmt,
        "-o",
        out_template,
        url,
    ]


def verify_npz_before_delete(
    npz_path: Path,
    required_keys: Sequence[str] = ("observer_162",),
    min_frames: int = 1,
    min_hand_presence_pct: float = 0.0,
) -> VerifyBeforeDeleteResult:
    """
    Reload a saved `.npz` file with `allow_pickle=False` and assert finite values,
    required keys, non-empty frame count, and hand presence rate before deleting raw video.
    """
    path = Path(npz_path)
    reasons: List[str] = []
    if not path.exists() or not path.is_file():
        return VerifyBeforeDeleteResult(
            npz_path=str(path.as_posix()),
            ok=False,
            reasons=["npz_missing"],
        )
    if path.stat().st_size == 0:
        return VerifyBeforeDeleteResult(
            npz_path=str(path.as_posix()),
            ok=False,
            reasons=["npz_empty_file"],
        )

    shapes: Dict[str, List[int]] = {}
    num_frames = 0
    hand_valid_pct = 0.0

    try:
        with np.load(path, allow_pickle=False) as data:
            keys = set(data.files)
            for rk in required_keys:
                if rk not in keys:
                    reasons.append(f"missing_key:{rk}")

            for k in data.files:
                arr = data[k]
                shapes[k] = list(arr.shape)
                if np.issubdtype(arr.dtype, np.floating) or np.issubdtype(arr.dtype, np.integer):
                    if arr.size > 0 and not np.isfinite(arr).all():
                        reasons.append(f"non_finite:{k}")

            # Infer frame count & hand validity from canonical keys
            seq_key = None
            for cand in ("observer_162", "frames", "sequences"):
                if cand in keys:
                    seq_key = cand
                    break

            if seq_key is not None:
                seq = np.asarray(data[seq_key], dtype=np.float32)
                if seq.ndim == 2 and seq.shape[1] == 162:
                    num_frames = int(seq.shape[0])
                    if num_frames > 0:
                        any_hand = (seq[:, 88] > 0.5) | (seq[:, 157] > 0.5)
                        hand_valid_pct = float(np.mean(any_hand) * 100.0)
                elif seq.ndim == 3 and seq.shape[2] == 162:
                    num_frames = int(seq.shape[0] * seq.shape[1])
                    if num_frames > 0:
                        any_hand = (seq[:, :, 88] > 0.5) | (seq[:, :, 157] > 0.5)
                        hand_valid_pct = float(np.mean(any_hand) * 100.0)
                else:
                    reasons.append(f"unexpected_seq_shape:{seq_key}={list(seq.shape)}")
            elif "hand_conf" in keys:
                hc = np.asarray(data["hand_conf"], dtype=np.float32)
                num_frames = int(hc.size)
                if num_frames > 0:
                    hand_valid_pct = float(np.mean(hc >= 0.5) * 100.0)

            if num_frames < min_frames:
                reasons.append(f"too_few_frames:{num_frames}<{min_frames}")
            if hand_valid_pct < min_hand_presence_pct:
                reasons.append(f"low_hand_presence:{hand_valid_pct:.2f}%<{min_hand_presence_pct:.2f}%")
    except Exception as exc:
        return VerifyBeforeDeleteResult(
            npz_path=str(path.as_posix()),
            ok=False,
            reasons=[f"load_error:{type(exc).__name__}:{exc}"],
        )

    sha256 = compute_file_sha256(path)
    return VerifyBeforeDeleteResult(
        npz_path=str(path.as_posix()),
        ok=len(reasons) == 0,
        sha256=sha256,
        num_frames=num_frames,
        hand_valid_pct=round(hand_valid_pct, 2),
        array_shapes=shapes,
        reasons=reasons,
    )


def list_leftover_media_files(
    directory: Path,
    extensions: Sequence[str] = VIDEO_EXTENSIONS,
) -> List[Path]:
    """List any leftover raw video/part files under `directory` recursively."""
    root = Path(directory)
    if not root.exists():
        return []
    ext_set = {e.lower() for e in extensions}
    found: List[Path] = []
    for p in root.rglob("*"):
        if p.is_file() and p.suffix.lower() in ext_set:
            found.append(p)
    return sorted(found)


def safe_delete_raw_after_verify(
    raw_files: Iterable[Path],
    verify_result: VerifyBeforeDeleteResult,
    protected_names: Sequence[str] = (".gitignore",),
) -> Dict[str, Any]:
    """
    Delete raw temporary media files ONLY IF `verify_result.ok` is True.
    Protected files (like `.gitignore`) are never deleted.
    """
    if not verify_result.ok:
        raise RuntimeError(
            f"Refusing to delete raw media because NPZ verification failed: {verify_result.reasons}"
        )

    protected = {name.lower() for name in protected_names}
    deleted: List[str] = []
    bytes_freed = 0
    for fpath in raw_files:
        p = Path(fpath)
        if not p.exists() or not p.is_file():
            continue
        if p.name.lower() in protected:
            continue
        if p.suffix.lower() not in MEDIA_EXTENSIONS:
            continue
        size = p.stat().st_size
        p.unlink()
        deleted.append(str(p.as_posix()))
        bytes_freed += size

    return {
        "deleted_files": deleted,
        "deleted_count": len(deleted),
        "raw_bytes_freed": bytes_freed,
        "verified_npz": verify_result.npz_path,
        "verified_sha256": verify_result.sha256,
    }


def discover_shard_artifacts(shards_dir: Path = Path("data/pipeline/shards")) -> List[ShardManifestSummary]:
    """Discover completed shard manifests and their NPZ files under `data/pipeline/shards/`."""
    root = Path(shards_dir)
    if not root.exists():
        return []

    summaries: List[ShardManifestSummary] = []
    for shard_folder in sorted(p for p in root.iterdir() if p.is_dir()):
        shard_id = shard_folder.name
        manifest_candidates = list(shard_folder.glob("*_manifest.json")) + list(
            shard_folder.glob("manifest.json")
        )
        manifest_path = manifest_candidates[0] if manifest_candidates else shard_folder / f"{shard_id}_manifest.json"
        videos: List[Dict[str, Any]] = []
        raw_bytes_freed = 0
        if manifest_path.exists():
            try:
                raw_data = json.loads(manifest_path.read_text(encoding="utf-8"))
                if isinstance(raw_data, list):
                    videos = [v for v in raw_data if isinstance(v, dict)]
                elif isinstance(raw_data, dict):
                    videos = [
                        v
                        for v in raw_data.get("videos", raw_data.get("items", raw_data.get("entries", [])))
                        if isinstance(v, dict)
                    ]
                    raw_bytes_freed = int(raw_data.get("raw_bytes_freed", 0) or 0)
            except Exception:
                videos = []

        if raw_bytes_freed == 0:
            raw_bytes_freed = sum(int(v.get("raw_bytes_freed", 0) or 0) for v in videos)

        ok_count = sum(1 for v in videos if str(v.get("status", "")).upper() == "OK")
        bot_count = sum(1 for v in videos if "BOT" in str(v.get("status", "")).upper())

        win_files = sorted(str(p.as_posix()) for p in shard_folder.glob("*_windows.npz"))
        frame_files = sorted(str(p.as_posix()) for p in shard_folder.glob("*_frames.npz"))

        summaries.append(
            ShardManifestSummary(
                shard_id=shard_id,
                manifest_path=str(manifest_path.as_posix()),
                videos=videos,
                window_npz_files=win_files,
                frame_npz_files=frame_files,
                ok_count=ok_count,
                bot_blocked_count=bot_count,
                raw_bytes_freed=raw_bytes_freed,
            )
        )
    return summaries


__all__ = [
    "IngestConfig",
    "MEDIA_EXTENSIONS",
    "ShardManifestSummary",
    "VIDEO_EXTENSIONS",
    "VerifyBeforeDeleteResult",
    "build_polite_yt_dlp_command",
    "compute_file_sha256",
    "discover_shard_artifacts",
    "is_bot_block_error",
    "list_leftover_media_files",
    "safe_delete_raw_after_verify",
    "verify_npz_before_delete",
]
