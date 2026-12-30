"""
Stage 08 — Blind Long-Video & Multi-Angle End-to-End Backtest Engine.

Strict Blind Protocol:
- `blind_loader.py`, `multi_angle_views.py`, and `blind_decoder.py` NEVER read or receive
  ground-truth subtitles (`hidden_subs/`).
- Ground-truth subtitles are unlocked EXCLUSIVELY inside `scorer.py` AFTER blind decoding
  across all 6 camera viewpoints has completely finished.
"""

from __future__ import annotations

from pathlib import Path

BLIND_BACKTEST_ROOT = Path("data/pipeline/backtest_blind")
BLIND_SEQUENCES_DIR = BLIND_BACKTEST_ROOT / "sequences"
BLIND_HIDDEN_SUBS_DIR = BLIND_BACKTEST_ROOT / "hidden_subs"
BLIND_REPORTS_DIR = BLIND_BACKTEST_ROOT / "reports"
BLIND_HOLDOUT_IDS_JSON = BLIND_BACKTEST_ROOT / "blind_holdout_ids.json"
DEFAULT_BLIND_REPORT_JSON = BLIND_REPORTS_DIR / "blind_backtest_report.json"

ROOT_CAUSE_TAXONOMY = (
    "TRACKING_DROP",
    "SEGMENTATION_MISS",
    "OUT_OF_VOCAB",
    "ANGLE_SENSITIVITY",
    "CLASSIFIER_CONFUSION",
    "SENTENCE_DECODER_ERROR",
)

__all__ = [
    "BLIND_BACKTEST_ROOT",
    "BLIND_HIDDEN_SUBS_DIR",
    "BLIND_HOLDOUT_IDS_JSON",
    "BLIND_REPORTS_DIR",
    "BLIND_SEQUENCES_DIR",
    "DEFAULT_BLIND_REPORT_JSON",
    "ROOT_CAUSE_TAXONOMY",
]
