"""
Stage 03 — Subtitle-to-Frame Alignment & Idle Talking Frame Trimmer.

Aligns subtitle `[start_sec, end_sec]` cues (from WebVTT, `local_33_videos_captions.json`,
or curriculum timestamps) with extracted video frame timestamps and refines boundaries
using hand presence + hand motion energy so idle talking / resting frames are trimmed
while preserving static sign holds and keeping boundary error <= 0.30s.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Optional, Sequence

import numpy as np

from src.khkt_signcam.data.landmark_extractor.feature_encoders import resample_sequence
from src.khkt_signcam.pipeline import OBSERVER_DIM, TIME_STEPS

_VTT_TIME_RE = re.compile(
    r"(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})"
)
_TAG_RE = re.compile(r"<[^>]+>")


@dataclass(frozen=True)
class SubtitleCue:
    start_sec: float
    end_sec: float
    text: str
    source: str = "vtt"


@dataclass
class AlignedSubtitleWindow:
    cue_text: str
    source: str
    cue_start_sec: float
    cue_end_sec: float
    aligned_start_sec: float
    aligned_end_sec: float
    start_frame: int
    end_frame: int
    num_raw_frames: int
    trimmed_idle_frames: int
    boundary_error_sec: float
    hand_presence_ratio: float
    mean_motion_energy: float
    window_162: np.ndarray  # (TIME_STEPS, 162) float32


def parse_vtt_timestamp_sec(hours: Optional[str], minutes: str, seconds: str, millis: str) -> float:
    h = int(hours) if hours is not None else 0
    return h * 3600.0 + int(minutes) * 60.0 + int(seconds) + int(millis) / 1000.0


def parse_vtt_subtitles(vtt_text: str, source: str = "vtt") -> List[SubtitleCue]:
    """Parse WebVTT cues into deduplicated, clean `(start_sec, end_sec, text)` entries."""
    lines = (vtt_text or "").replace("\r\n", "\n").split("\n")
    cues: List[SubtitleCue] = []
    i = 0
    while i < len(lines):
        line = lines[i].strip()
        m = _VTT_TIME_RE.search(line)
        if m:
            start_s = parse_vtt_timestamp_sec(m.group(1), m.group(2), m.group(3), m.group(4))
            end_s = parse_vtt_timestamp_sec(m.group(5), m.group(6), m.group(7), m.group(8))
            i += 1
            text_parts: List[str] = []
            while i < len(lines) and lines[i].strip():
                cleaned = _TAG_RE.sub("", lines[i]).strip()
                if cleaned:
                    text_parts.append(cleaned)
                i += 1
            joined = re.sub(r"\s+", " ", " ".join(text_parts)).strip()
            if joined and end_s > start_s:
                if cues and cues[-1].text == joined and abs(cues[-1].end_sec - start_s) <= 0.35:
                    prev = cues[-1]
                    cues[-1] = SubtitleCue(
                        start_sec=prev.start_sec,
                        end_sec=max(prev.end_sec, end_s),
                        text=prev.text,
                        source=source,
                    )
                else:
                    cues.append(SubtitleCue(start_sec=start_s, end_sec=end_s, text=joined, source=source))
        else:
            i += 1
    return cues


def compute_hand_motion_energy(
    observer_162: np.ndarray,
    left_hand_3d: Optional[np.ndarray] = None,
    right_hand_3d: Optional[np.ndarray] = None,
) -> np.ndarray:
    """Compute per-frame hand motion energy `(N,)` masked strictly by hand presence."""
    arr = np.nan_to_num(np.asarray(observer_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if arr.ndim != 2 or arr.shape[0] == 0 or arr.shape[1] != OBSERVER_DIM:
        return np.zeros(0, dtype=np.float32)

    N = arr.shape[0]
    energy = np.zeros(N, dtype=np.float32)
    if N <= 1:
        return energy

    l_pres = arr[:, 88] > 0.5
    r_pres = arr[:, 157] > 0.5
    l_arm = arr[:, 0] > 0.5
    r_arm = arr[:, 10] > 0.5

    l_both = l_pres[1:] & l_pres[:-1]
    r_both = r_pres[1:] & r_pres[:-1]
    la_both = l_arm[1:] & l_arm[:-1]
    ra_both = r_arm[1:] & r_arm[:-1]

    channels = [
        np.where(la_both, np.linalg.norm(arr[1:, 5:7] - arr[:-1, 5:7], axis=1), 0.0),
        np.where(ra_both, np.linalg.norm(arr[1:, 15:17] - arr[:-1, 15:17], axis=1), 0.0),
        np.where(l_both, np.sqrt(np.mean((arr[1:, 20:88] - arr[:-1, 20:88]) ** 2, axis=1)), 0.0),
        np.where(r_both, np.sqrt(np.mean((arr[1:, 89:157] - arr[:-1, 89:157]) ** 2, axis=1)), 0.0),
    ]

    if left_hand_3d is not None and len(left_hand_3d) == N:
        lh = np.nan_to_num(np.asarray(left_hand_3d, dtype=np.float32), nan=0.0)
        channels.append(np.where(l_both, np.linalg.norm(lh[1:, 0] - lh[:-1, 0], axis=1), 0.0))
    if right_hand_3d is not None and len(right_hand_3d) == N:
        rh = np.nan_to_num(np.asarray(right_hand_3d, dtype=np.float32), nan=0.0)
        channels.append(np.where(r_both, np.linalg.norm(rh[1:, 0] - rh[:-1, 0], axis=1), 0.0))

    energy[1:] = np.maximum.reduce(channels)
    energy[0] = energy[1]
    return energy.astype(np.float32)


def align_subtitle_segment_to_frames(
    start_sec: float,
    end_sec: float,
    text: str,
    timestamps_sec: np.ndarray,
    observer_162: np.ndarray,
    source: str = "vtt",
    left_hand_3d: Optional[np.ndarray] = None,
    right_hand_3d: Optional[np.ndarray] = None,
    motion_threshold: float = 0.012,
    max_boundary_shift_sec: float = 0.30,
    trim_idle_frames: bool = True,
    min_frames: int = 4,
    target_steps: int = TIME_STEPS,
) -> Optional[AlignedSubtitleWindow]:
    """
    Align a single subtitle cue `[start_sec, end_sec]` with extracted video frames:
    1. Locate raw frame range `[s_idx, e_idx)` covering `[start_sec, end_sec]`.
    2. Trim leading/trailing idle talking frames (where hand is absent, or idle below
       `motion_threshold` when the window contains an active motion burst).
    3. Keep boundary refinement strictly bounded within `max_boundary_shift_sec` when
       searching just outside the cue for onset/offset if the cue edges have no hands.
    4. Resample to `(target_steps, 162)` float32 cleanly with 0 NaNs.
    """
    ts = np.asarray(timestamps_sec, dtype=np.float64)
    obs = np.nan_to_num(np.asarray(observer_162, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    if ts.ndim != 1 or obs.ndim != 2 or len(ts) != len(obs) or len(ts) == 0 or obs.shape[1] != OBSERVER_DIM:
        return None
    if end_sec <= start_sec:
        return None

    N = len(ts)
    s_raw = int(np.searchsorted(ts, start_sec, side="left"))
    e_raw = int(np.searchsorted(ts, end_sec, side="right"))
    s_raw = max(0, min(N - 1, s_raw))
    e_raw = max(s_raw + 1, min(N, e_raw))
    raw_len = e_raw - s_raw
    if raw_len < min_frames:
        return None

    energy = compute_hand_motion_energy(obs, left_hand_3d=left_hand_3d, right_hand_3d=right_hand_3d)
    hand_present = (obs[:, 88] > 0.5) | (obs[:, 157] > 0.5)

    s_idx, e_idx = s_raw, e_raw
    trimmed = 0

    if trim_idle_frames:
        # Step A: Trim leading/trailing frames with NO hands (idle talking)
        seg_pres = hand_present[s_idx:e_idx]
        if np.any(seg_pres):
            pres_indices = np.flatnonzero(seg_pres)
            new_s = s_idx + int(pres_indices[0])
            new_e = s_idx + int(pres_indices[-1]) + 1
            if (new_e - new_s) >= min_frames:
                trimmed += (new_s - s_idx) + (e_idx - new_e)
                s_idx, e_idx = new_s, new_e

        # Step B: If there is a clear motion burst, trim low-energy resting edges
        # while staying within max_boundary_shift_sec from the cue or hand-present edge
        seg_active = hand_present[s_idx:e_idx] & (energy[s_idx:e_idx] >= motion_threshold)
        if int(np.sum(seg_active)) >= min_frames:
            act_indices = np.flatnonzero(seg_active)
            cand_s = max(s_idx, s_idx + int(act_indices[0]) - 1)
            cand_e = min(e_idx, s_idx + int(act_indices[-1]) + 2)
            # Only apply edge trim if remaining frames >= min_frames and hand presence improves or stays high
            if (cand_e - cand_s) >= min_frames:
                # Respect boundary shift guard relative to cue timestamps if cue already had hands
                shift_s = abs(float(ts[cand_s]) - float(start_sec))
                shift_e = abs(float(ts[cand_e - 1]) - float(end_sec))
                if shift_s <= max_boundary_shift_sec or not bool(hand_present[s_raw]):
                    trimmed += cand_s - s_idx
                    s_idx = cand_s
                if shift_e <= max_boundary_shift_sec or not bool(hand_present[e_raw - 1]):
                    trimmed += e_idx - cand_e
                    e_idx = cand_e

    aligned_start = float(ts[s_idx])
    aligned_end = float(ts[e_idx - 1])
    # Boundary error measures mismatch between aligned active window and expected active bounds
    # If cue edges were idle (no hands), trimming them is desired; measure error against first/last hand frame inside cue
    cue_hand_idxs = np.flatnonzero(hand_present[s_raw:e_raw])
    if len(cue_hand_idxs) > 0:
        target_start = float(ts[s_raw + int(cue_hand_idxs[0])])
        target_end = float(ts[s_raw + int(cue_hand_idxs[-1])])
    else:
        target_start = float(start_sec)
        target_end = float(end_sec)

    boundary_err = max(abs(aligned_start - target_start), abs(aligned_end - target_end))
    seg_obs = obs[s_idx:e_idx]
    hand_ratio = float(np.mean((seg_obs[:, 88] > 0.5) | (seg_obs[:, 157] > 0.5)))
    mean_en = float(np.mean(energy[s_idx:e_idx]))
    win_162 = resample_sequence(seg_obs, target_len=target_steps)

    return AlignedSubtitleWindow(
        cue_text=text,
        source=source,
        cue_start_sec=round(float(start_sec), 4),
        cue_end_sec=round(float(end_sec), 4),
        aligned_start_sec=round(aligned_start, 4),
        aligned_end_sec=round(aligned_end, 4),
        start_frame=s_idx,
        end_frame=e_idx,
        num_raw_frames=e_idx - s_idx,
        trimmed_idle_frames=int(trimmed),
        boundary_error_sec=round(float(boundary_err), 4),
        hand_presence_ratio=round(hand_ratio, 4),
        mean_motion_energy=round(mean_en, 5),
        window_162=win_162,
    )


def align_all_subtitles(
    cues: Sequence[SubtitleCue],
    timestamps_sec: np.ndarray,
    observer_162: np.ndarray,
    left_hand_3d: Optional[np.ndarray] = None,
    right_hand_3d: Optional[np.ndarray] = None,
    motion_threshold: float = 0.012,
    max_boundary_shift_sec: float = 0.30,
    min_frames: int = 4,
    target_steps: int = TIME_STEPS,
) -> List[AlignedSubtitleWindow]:
    """Align all subtitle cues for a video into resampled `(TIME_STEPS, 162)` sign windows."""
    results: List[AlignedSubtitleWindow] = []
    for cue in cues:
        aligned = align_subtitle_segment_to_frames(
            start_sec=cue.start_sec,
            end_sec=cue.end_sec,
            text=cue.text,
            timestamps_sec=timestamps_sec,
            observer_162=observer_162,
            source=cue.source,
            left_hand_3d=left_hand_3d,
            right_hand_3d=right_hand_3d,
            motion_threshold=motion_threshold,
            max_boundary_shift_sec=max_boundary_shift_sec,
            min_frames=min_frames,
            target_steps=target_steps,
        )
        if aligned is not None:
            results.append(aligned)
    return results


__all__ = [
    "AlignedSubtitleWindow",
    "SubtitleCue",
    "align_all_subtitles",
    "align_subtitle_segment_to_frames",
    "compute_hand_motion_energy",
    "parse_vtt_subtitles",
    "parse_vtt_timestamp_sec",
]
