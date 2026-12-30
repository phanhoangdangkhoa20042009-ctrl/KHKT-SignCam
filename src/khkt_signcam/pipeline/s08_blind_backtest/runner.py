"""
End-to-End Orchestrator for Stage 08 — Blind Long-Video & Multi-Angle Backtest.

Execution phases (strictly separated to enforce zero cheating):
  Phase 1 — Zero-Leakage Wall: verify 0 overlap between blind holdout video IDs
            and any training dataset/metadata artifact.
  Phase 2 — Strictly Blind Multi-Angle Decode: load ONLY `sequences/*.npz`,
            render all 6 camera viewpoints (`front_0deg`, `yaw_p20deg`, `yaw_m20deg`,
            `yaw_p30deg`, `yaw_m30deg`, `ov5647_pov45`), and run `BlindContinuousVSLDecoder`
            without ever opening `hidden_subs/`.
  Phase 3 — Post-Decode Subtitle Unlock & Scoring: unlock `hidden_subs/<yt_id>_subs.json`
            exclusively inside `scorer.py` after all blind predictions are frozen.
  Phase 4 — Reproducible Atomic JSON Report: write `blind_backtest_report.json`.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

from . import (
    BLIND_HIDDEN_SUBS_DIR,
    BLIND_HOLDOUT_IDS_JSON,
    BLIND_SEQUENCES_DIR,
    DEFAULT_BLIND_REPORT_JSON,
    ROOT_CAUSE_TAXONOMY,
)
from .blind_decoder import (
    BlindContinuousVSLDecoder,
    BlindDecodeResult,
    OpenVocabBlindClassifier,
)
from .blind_loader import (
    BlindSequenceRecord,
    discover_blind_sequences,
    load_blind_sequence,
    verify_zero_leakage_against_training,
)
from .multi_angle_views import (
    DEFAULT_SIX_VIEWPOINTS,
    ViewpointSpec,
    generate_six_view_matrix,
)
from .scorer import (
    build_actionable_diagnostics,
    load_hidden_subtitles,
    score_blind_decode_result,
)


def _find_hidden_subs_path(
    hidden_subs_dir: Path,
    video_id: str,
    source_path: str = "",
) -> Path:
    stem_candidates: List[str] = [video_id]
    if video_id.startswith("blind_") and len(video_id) > 6:
        stem_candidates.append(video_id[6:])
    if source_path:
        raw_stem = Path(source_path).stem
        for suffix in ("_frames", "_seq", "_sequence", "_landmarks"):
            if raw_stem.endswith(suffix) and len(raw_stem) > len(suffix):
                raw_stem = raw_stem[: -len(suffix)]
                break
        if raw_stem and raw_stem not in stem_candidates:
            stem_candidates.append(raw_stem)

    checked: List[str] = []
    for base in stem_candidates:
        for name in (f"{base}_subs.json", f"{base}.json", f"{base}_subtitles.json"):
            cand = hidden_subs_dir / name
            checked.append(name)
            if cand.exists() and cand.is_file():
                return cand
    raise FileNotFoundError(
        f"Hidden subtitle file for blind video '{video_id}' not found in '{hidden_subs_dir}' "
        f"(checked: {checked})."
    )


def _atomic_write_json(path: Path, payload: Dict[str, Any]) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)
    return path


def run_blind_multi_angle_backtest(
    sequences_dir: Path = BLIND_SEQUENCES_DIR,
    hidden_subs_dir: Path = BLIND_HIDDEN_SUBS_DIR,
    report_out_json: Path = DEFAULT_BLIND_REPORT_JSON,
    holdout_ids_path: Optional[Path] = BLIND_HOLDOUT_IDS_JSON,
    training_npz_paths: Sequence[Path] = (),
    training_json_paths: Sequence[Path] = (),
    onnx_path: Optional[Path] = None,
    manifest_path: Optional[Path] = None,
    prototypes_npz: Optional[Path] = None,
    templates_json: Optional[Path] = None,
    metadata_json: Optional[Path] = None,
    classifier: Optional[OpenVocabBlindClassifier] = None,
    viewpoints: Sequence[ViewpointSpec] = DEFAULT_SIX_VIEWPOINTS,
    min_confidence: float = 0.25,
    target_semantic_pct: float = 90.0,
    seed: int = 2026,
    fail_on_leakage: bool = True,
) -> Dict[str, Any]:
    """
    Execute the complete Blind Long-Video & Multi-Angle End-to-End Backtest and
    write the reproducible JSON report to `report_out_json`.
    """
    seq_files = discover_blind_sequences(Path(sequences_dir))
    if not seq_files:
        raise FileNotFoundError(f"No blind sequence .npz files found in '{sequences_dir}'.")

    # Load all blind sequences (strictly zero subtitle reads)
    records: List[BlindSequenceRecord] = [load_blind_sequence(p) for p in seq_files]
    blind_ids = [r.video_id for r in records]

    # Phase 1: Zero-Leakage Wall
    leakage_audit = verify_zero_leakage_against_training(
        blind_video_ids=blind_ids,
        holdout_ids_path=holdout_ids_path,
        training_npz_paths=training_npz_paths,
        training_json_paths=training_json_paths,
        fail_closed=fail_on_leakage,
    )

    # Initialize strictly blind classifier & decoder
    active_classifier = classifier or OpenVocabBlindClassifier(
        onnx_path=onnx_path,
        manifest_path=manifest_path,
        prototypes_npz=prototypes_npz,
        templates_json=templates_json,
        metadata_json=metadata_json,
    )
    decoder = BlindContinuousVSLDecoder(
        classifier=active_classifier,
        min_confidence=min_confidence,
    )

    # Phase 2: STRICTLY BLIND DECODING across all (video, 6 viewpoints)
    # Hidden subtitles are NOT touched anywhere in this loop!
    frozen_blind_outputs: Dict[str, Dict[str, Tuple[BlindDecodeResult, np.ndarray]]] = {}
    for vid_idx, rec in enumerate(records):
        view_matrix = generate_six_view_matrix(
            rec.observer_162,
            viewpoints=viewpoints,
            seed=int(seed) + vid_idx * 1009,
        )
        per_view: Dict[str, Tuple[BlindDecodeResult, np.ndarray]] = {}
        for vp in viewpoints:
            vp_seq = view_matrix[vp.name]
            decode_res = decoder.decode_sequence(
                video_id=rec.video_id,
                viewpoint=vp.name,
                observer_162=vp_seq,
                timestamps_sec=rec.timestamps_sec,
                fps=rec.fps,
                hand_conf=rec.hand_conf,
            )
            per_view[vp.name] = (decode_res, vp_seq)
        frozen_blind_outputs[rec.video_id] = per_view

    # Phase 3: POST-DECODE UNLOCK & SCORING (ONLY NOW open hidden_subs/)
    per_video_results: List[Dict[str, Any]] = []
    angle_buckets: Dict[str, List[Dict[str, Any]]] = {vp.name: [] for vp in viewpoints}
    total_root_causes: Dict[str, int] = {k: 0 for k in ROOT_CAUSE_TAXONOMY}

    for rec in records:
        subs_path = _find_hidden_subs_path(Path(hidden_subs_dir), rec.video_id, source_path=rec.source_path)
        cues = load_hidden_subtitles(subs_path)
        per_view = frozen_blind_outputs[rec.video_id]

        # Score front_0deg first so ANGLE_SENSITIVITY compares every rotated/POV view against 0 deg baseline
        front_cue_results: Optional[List[Dict[str, Any]]] = None
        view_scores: Dict[str, Dict[str, Any]] = {}

        ordered_names = [vp.name for vp in viewpoints]
        if "front_0deg" in ordered_names:
            ordered_names = ["front_0deg"] + [n for n in ordered_names if n != "front_0deg"]

        for vp_name in ordered_names:
            decode_res, vp_seq = per_view[vp_name]
            scored = score_blind_decode_result(
                decode_result=decode_res,
                cues=cues,
                observer_162=vp_seq,
                timestamps_sec=rec.timestamps_sec,
                front_baseline_cue_results=None if vp_name == "front_0deg" else front_cue_results,
            )
            if vp_name == "front_0deg":
                front_cue_results = scored["cue_details"]
            view_scores[vp_name] = scored
            angle_buckets[vp_name].append(scored)
            for rk, rv in scored["root_cause_counts"].items():
                total_root_causes[rk] = total_root_causes.get(rk, 0) + int(rv)

        per_video_results.append(
            {
                "video_id": rec.video_id,
                "sequence_path": rec.source_path,
                "sequence_sha256": rec.sha256,
                "num_frames": int(len(rec.observer_162)),
                "fps": round(float(rec.fps), 3),
                "duration_sec": round(float(rec.timestamps_sec[-1] - rec.timestamps_sec[0]), 3) if len(rec.timestamps_sec) >= 2 else 0.0,
                "ground_truth_cue_count": len(cues),
                "viewpoints": view_scores,
            }
        )

    # Phase 4: Aggregate Multi-Angle Stress Matrix Summary & Actionable Diagnostics
    per_angle_summary: Dict[str, Dict[str, Any]] = {}
    all_runs: List[Dict[str, Any]] = []
    for vp in viewpoints:
        runs = angle_buckets[vp.name]
        all_runs.extend(runs)
        vp_causes = {k: sum(int(r["root_cause_counts"].get(k, 0)) for r in runs) for k in ROOT_CAUSE_TAXONOMY}
        # Measure cross-angle top-1 prediction agreement vs front_0deg across active cues
        agree_same = 0
        agree_total = 0
        for v_res in per_video_results:
            f_view = v_res["viewpoints"].get("front_0deg")
            cur_view = v_res["viewpoints"].get(vp.name)
            if f_view and cur_view:
                for fc, cc in zip(f_view["cue_details"], cur_view["cue_details"]):
                    if fc["raw_top1_vi"] and cc["raw_top1_vi"]:
                        agree_total += 1
                        if fc["raw_top1_vi"] == cc["raw_top1_vi"]:
                            agree_same += 1
        cross_angle_consistency_pct = (
            100.0 if vp.name == "front_0deg" else (round(agree_same / agree_total * 100.0, 2) if agree_total > 0 else 0.0)
        )
        per_angle_summary[vp.name] = {
            "spec": vp.to_dict(),
            "videos_evaluated": len(runs),
            "mean_tracking_coverage_pct": round(float(np.mean([r["tracking"]["tracking_coverage_pct"] for r in runs])), 2) if runs else 0.0,
            "mean_tracking_continuity_pct": round(float(np.mean([r["tracking"]["tracking_continuity_pct"] for r in runs])), 2) if runs else 0.0,
            "mean_wer_pct": round(float(np.mean([r["wer"]["wer_pct"] for r in runs])), 2) if runs else 0.0,
            "mean_token_recall_pct": round(float(np.mean([r["token_metrics"]["token_recall_pct"] for r in runs])), 2) if runs else 0.0,
            "mean_semantic_match_pct": round(float(np.mean([r["semantic_metrics"]["semantic_match_pct"] for r in runs])), 2) if runs else 0.0,
            "mean_cue_match_recall_pct": round(float(np.mean([r["cue_match_recall_pct"] for r in runs])), 2) if runs else 0.0,
            "cross_angle_top1_consistency_pct": cross_angle_consistency_pct,
            "mean_latency_ms_per_window": round(float(np.mean([r["inference_latency_ms_per_window"] for r in runs])), 3) if runs else 0.0,
            "root_cause_counts": vp_causes,
        }

    overall_semantic_pct = round(float(np.mean([r["semantic_metrics"]["semantic_match_pct"] for r in all_runs])), 2) if all_runs else 0.0
    overall_summary = {
        "videos_evaluated": len(records),
        "viewpoints_evaluated": len(viewpoints),
        "total_video_angle_runs": len(all_runs),
        "backend_summary": active_classifier.backend_summary,
        "vocabulary_size": int(all_runs[0]["vocabulary_size"]) if all_runs else 0,
        "mean_tracking_coverage_pct": round(float(np.mean([r["tracking"]["tracking_coverage_pct"] for r in all_runs])), 2) if all_runs else 0.0,
        "mean_tracking_continuity_pct": round(float(np.mean([r["tracking"]["tracking_continuity_pct"] for r in all_runs])), 2) if all_runs else 0.0,
        "mean_wer_pct": round(float(np.mean([r["wer"]["wer_pct"] for r in all_runs])), 2) if all_runs else 0.0,
        "mean_token_recall_pct": round(float(np.mean([r["token_metrics"]["token_recall_pct"] for r in all_runs])), 2) if all_runs else 0.0,
        "mean_semantic_match_pct": overall_semantic_pct,
        "mean_cue_match_recall_pct": round(float(np.mean([r["cue_match_recall_pct"] for r in all_runs])), 2) if all_runs else 0.0,
        "mean_latency_ms_per_window": round(float(np.mean([r["inference_latency_ms_per_window"] for r in all_runs])), 3) if all_runs else 0.0,
        "target_semantic_match_pct": float(target_semantic_pct),
        "meets_target": bool(overall_semantic_pct >= target_semantic_pct),
        "root_cause_totals": total_root_causes,
    }

    diagnostics = build_actionable_diagnostics(
        overall_semantic_match_pct=overall_semantic_pct,
        root_cause_totals=total_root_causes,
        per_angle_summary=per_angle_summary,
        target_pct=target_semantic_pct,
    )

    report: Dict[str, Any] = {
        "schema_version": "1.0.0-blind-multi-angle-backtest",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "blind_protocol": {
            "strict_blind_decode": True,
            "hidden_subs_unlocked_post_decode_only": True,
            "zero_leakage_wall_passed": bool(leakage_audit["passed"]),
            "seed": int(seed),
        },
        "zero_leakage_audit": leakage_audit,
        "overall_summary": overall_summary,
        "per_angle_summary": per_angle_summary,
        "actionable_diagnostics": diagnostics,
        "per_video_results": per_video_results,
    }

    _atomic_write_json(Path(report_out_json), report)
    return report
