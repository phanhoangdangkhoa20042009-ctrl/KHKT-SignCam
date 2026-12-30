"""Stage 03: Subtitle [start_sec, end_sec] + hand motion energy boundary alignment."""

from src.khkt_signcam.pipeline.s03_sub_align.subtitle_aligner import (
    AlignedSubtitleWindow,
    SubtitleCue,
    align_all_subtitles,
    align_subtitle_segment_to_frames,
    compute_hand_motion_energy,
    parse_vtt_subtitles,
    parse_vtt_timestamp_sec,
)

__all__ = [
    "AlignedSubtitleWindow",
    "SubtitleCue",
    "align_all_subtitles",
    "align_subtitle_segment_to_frames",
    "compute_hand_motion_energy",
    "parse_vtt_subtitles",
    "parse_vtt_timestamp_sec",
]
