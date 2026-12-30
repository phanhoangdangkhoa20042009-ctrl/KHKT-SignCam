"""
CLI Entrypoint for Stage 08 — Blind Long-Video & Multi-Angle End-to-End Backtest.

Usage:
  python -m src.khkt_signcam.pipeline.s08_blind_backtest.cli \
      --sequences-dir data/pipeline/backtest_blind/sequences \
      --hidden-subs-dir data/pipeline/backtest_blind/hidden_subs \
      --onnx public/models/signnet_vsl_int8.onnx \
      --manifest public/models/signnet_vsl_manifest.json \
      --templates public/models/vsl_clean_templates.json \
      --report-out data/pipeline/backtest_blind/reports/blind_backtest_report.json
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import List, Optional

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8")

from . import (
    BLIND_HIDDEN_SUBS_DIR,
    BLIND_HOLDOUT_IDS_JSON,
    BLIND_SEQUENCES_DIR,
    DEFAULT_BLIND_REPORT_JSON,
)
from .multi_angle_views import DEFAULT_SIX_VIEWPOINTS, EXTENDED_EIGHT_VIEWPOINTS
from .runner import run_blind_multi_angle_backtest


def _apply_low_cpu_impact() -> None:
    """Best-effort Windows BelowNormal process priority + low thread footprint."""
    import os

    os.environ.setdefault("OMP_NUM_THREADS", "1")
    os.environ.setdefault("MKL_NUM_THREADS", "1")
    if sys.platform == "win32":
        try:
            import ctypes

            kernel32 = ctypes.windll.kernel32
            handle = kernel32.GetCurrentProcess()
            kernel32.SetPriorityClass(handle, 0x00004000)  # BELOW_NORMAL_PRIORITY_CLASS
        except Exception:
            pass


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Run Stage 08 Blind Long-Video & Multi-Angle End-to-End Backtest."
    )
    parser.add_argument("--sequences-dir", type=Path, default=BLIND_SEQUENCES_DIR)
    parser.add_argument("--hidden-subs-dir", type=Path, default=BLIND_HIDDEN_SUBS_DIR)
    parser.add_argument("--holdout-ids", type=Path, default=BLIND_HOLDOUT_IDS_JSON)
    parser.add_argument("--report-out", type=Path, default=DEFAULT_BLIND_REPORT_JSON)
    parser.add_argument("--onnx", type=Path, default=Path("public/models/signnet_vsl_int8.onnx"))
    parser.add_argument("--manifest", type=Path, default=Path("public/models/signnet_vsl_manifest.json"))
    parser.add_argument("--prototypes-npz", type=Path, default=Path("data/pipeline/open_vocab/open_vocab_prototypes.npz"))
    parser.add_argument("--templates", type=Path, default=Path("public/models/vsl_clean_templates.json"))
    parser.add_argument("--metadata", type=Path, default=Path("data/pipeline/open_vocab/open_vocab_metadata.json"))
    parser.add_argument("--min-confidence", type=float, default=0.25)
    parser.add_argument("--target-semantic-pct", type=float, default=90.0)
    parser.add_argument("--seed", type=int, default=2026)
    parser.add_argument("--view-suite", choices=("six", "eight"), default="eight")
    parser.add_argument("--train-npz", type=Path, action="append", default=[])
    parser.add_argument("--train-json", type=Path, action="append", default=[])
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    _apply_low_cpu_impact()
    args = build_arg_parser().parse_args(argv)

    default_train_npzs = [
        Path("data/pipeline/open_vocab_500/open_vocab_500_train.npz"),
        Path("data/pipeline/open_vocab/open_vocab_train.npz"),
        Path("data/pipeline/verified/verified_train.npz"),
        Path("data/pipeline/verified/verified_shard_pool.npz"),
        Path("data/pipeline/verified/verified_gallery.npz"),
    ]
    default_train_jsons = [
        Path("data/pipeline/open_vocab_500/open_vocab_500_metadata.json"),
        Path("data/pipeline/open_vocab/open_vocab_metadata.json"),
        Path("data/pipeline/verified/verified_metadata.json"),
        Path("data/manifests/vsl_external_sources.json"),
    ]
    train_npzs = list(args.train_npz) if args.train_npz else [p for p in default_train_npzs if p.exists()]
    train_jsons = list(args.train_json) if args.train_json else [p for p in default_train_jsons if p.exists()]
    selected_viewpoints = EXTENDED_EIGHT_VIEWPOINTS if args.view_suite == "eight" else DEFAULT_SIX_VIEWPOINTS

    report = run_blind_multi_angle_backtest(
        sequences_dir=args.sequences_dir,
        hidden_subs_dir=args.hidden_subs_dir,
        report_out_json=args.report_out,
        holdout_ids_path=args.holdout_ids if args.holdout_ids.exists() else None,
        training_npz_paths=train_npzs,
        training_json_paths=train_jsons,
        onnx_path=args.onnx if args.onnx.exists() else None,
        manifest_path=args.manifest if args.manifest.exists() else None,
        prototypes_npz=args.prototypes_npz if args.prototypes_npz.exists() else None,
        templates_json=args.templates if args.templates.exists() else None,
        metadata_json=args.metadata if args.metadata.exists() else None,
        viewpoints=selected_viewpoints,
        min_confidence=args.min_confidence,
        target_semantic_pct=args.target_semantic_pct,
        seed=args.seed,
    )

    ov = report["overall_summary"]
    print(f"[s08_blind_backtest] Report saved: {args.report_out}")
    print(
        f"Videos={ov['videos_evaluated']} | Viewpoints={ov['viewpoints_evaluated']} | "
        f"Backend={ov['backend_summary']} | Vocab={ov['vocabulary_size']}"
    )
    print(
        f"Tracking Cov={ov['mean_tracking_coverage_pct']:.2f}% (Cont={ov['mean_tracking_continuity_pct']:.2f}%) | "
        f"WER={ov['mean_wer_pct']:.2f}% | TokenRecall={ov['mean_token_recall_pct']:.2f}% | "
        f"SemanticMatch={ov['mean_semantic_match_pct']:.2f}% | Latency={ov['mean_latency_ms_per_window']:.3f}ms/win"
    )
    print(f"Root causes: {ov['root_cause_totals']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
