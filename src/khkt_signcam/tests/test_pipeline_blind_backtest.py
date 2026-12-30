"""
Comprehensive Unit & End-to-End Tests for Stage 08 — Blind Long-Video & Multi-Angle Backtest:
- Strict Blind Protocol enforcement (AST import guard + signature check + runtime isolation)
- BlindSequenceRecord validation (allow_pickle=False, 0 NaN/Inf) & Fail-Closed Zero-Leakage Wall
- 6-View Multi-Angle Stress Matrix (front 0, yaw +-20/+-30, OV5647 POV45 + 5-15% pose noise)
- Continuous long-video segmentation (uninterrupted signing split, static holds, tracking dropouts)
- Exact Levenshtein WER, diacritic-preserving Vietnamese token recall & semantic match
- Deterministic verification of ALL 6 root-cause attribution classes
- Full 3-video x 6-angle end-to-end runner + atomic JSON report + real ONNX/template smoke check
"""

from __future__ import annotations

import ast
import inspect
import json
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
import pytest

from src.khkt_signcam.pipeline.s08_blind_backtest import ROOT_CAUSE_TAXONOMY
from src.khkt_signcam.pipeline.s08_blind_backtest.blind_decoder import (
    BlindContinuousVSLDecoder,
    BlindDecodeResult,
    DecodedWindowPrediction,
    OpenVocabBlindClassifier,
    TrackingMetrics,
    compute_tracking_metrics,
    segment_continuous_signing,
)
from src.khkt_signcam.pipeline.s08_blind_backtest.blind_loader import (
    load_blind_sequence,
    verify_zero_leakage_against_training,
)
from src.khkt_signcam.pipeline.s08_blind_backtest.multi_angle_views import (
    DEFAULT_SIX_VIEWPOINTS,
    generate_six_view_matrix,
)
from src.khkt_signcam.pipeline.s08_blind_backtest.runner import run_blind_multi_angle_backtest
from src.khkt_signcam.pipeline.s08_blind_backtest.scorer import (
    GroundTruthCue,
    attribute_cue_errors,
    build_actionable_diagnostics,
    compute_semantic_match,
    compute_token_recall,
    compute_wer,
    load_hidden_subtitles,
    tokenize_vi,
)


def _make_hand_frame(phase: float, class_bias: float = 0.0, present: bool = True) -> np.ndarray:
    """Create one anatomically valid Observer-162 frame."""
    vec = np.zeros(162, dtype=np.float32)
    if not present:
        return vec

    pts = np.zeros((21, 3), dtype=np.float32)
    for f in range(5):
        fx = (f - 2.0) * 0.28 + 0.10 * np.sin(class_bias + f)
        for j in range(4):
            idx = 1 + f * 4 + j
            bend = 0.15 * j * (1.0 + 0.25 * np.cos(class_bias + f))
            pts[idx] = [
                fx * (1.0 + 0.10 * j) + 0.08 * np.sin(2.0 * np.pi * phase + class_bias),
                -(0.45 + 0.35 * j) + 0.05 * np.cos(2.0 * np.pi * phase),
                -0.06 * j + bend * 0.05,
            ]
    palm = float(np.linalg.norm(pts[9] - pts[0]))
    pts /= max(palm, 1e-4)
    pts[0] = 0.0

    # Right arm + right hand
    vec[10] = 1.0
    vec[11:20] = [0.40, 0.45, -0.05, 0.14, 0.04 * np.cos(2.0 * np.pi * phase), -0.08, 0.42, 0.56, 0.40]
    vec[89 : 89 + 63] = pts.reshape(-1)
    for k, tip in enumerate((4, 8, 12, 16, 20)):
        vec[89 + 63 + k] = float(np.linalg.norm(pts[tip]))
    vec[157] = 1.0
    return vec


def _make_long_continuous_video(
    num_frames: int = 160,
    fps: float = 10.0,
    active_segments: List[Tuple[int, int, float]] | None = None,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Synthesize a long continuous signing sequence (T, 162) with specified active spans."""
    obs = np.zeros((num_frames, 162), dtype=np.float32)
    ts = np.arange(num_frames, dtype=np.float64) / float(fps)
    hc = np.zeros(num_frames, dtype=np.float32)
    segs = active_segments or [(10, 45, 0.5), (50, 95, 2.0), (105, 145, 3.5)]
    for s, e, bias in segs:
        span = max(1, e - s)
        for t in range(max(0, s), min(num_frames, e)):
            phase = (t - s) / float(span)
            obs[t] = _make_hand_frame(phase=phase, class_bias=bias, present=True)
            hc[t] = 0.95
    return obs, ts, hc


def test_strict_blind_protocol_static_and_runtime_isolation() -> None:
    """Decoder & loader modules must NEVER import scorer or reference hidden_subs."""
    pkg_dir = Path("src/khkt_signcam/pipeline/s08_blind_backtest")
    for fname in ("blind_loader.py", "multi_angle_views.py", "blind_decoder.py"):
        source = (pkg_dir / fname).read_text(encoding="utf-8")
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom) and node.module and "scorer" in node.module:
                pytest.fail(f"{fname} must not import scorer")
            if isinstance(node, ast.Import):
                for alias in node.names:
                    if "scorer" in alias.name:
                        pytest.fail(f"{fname} must not import scorer")
        assert "load_hidden_subtitles" not in source
        # Exclude docstring comment mentions by verifying no path/string literal accesses hidden_subs in code nodes
        for node in ast.walk(tree):
            if isinstance(node, ast.Call):
                call_src = ast.unparse(node)
                assert "hidden_subs" not in call_src, f"{fname} accessed hidden_subs in call: {call_src}"

    # Verify decode_sequence signature takes zero subtitle/text arguments
    sig = inspect.signature(BlindContinuousVSLDecoder.decode_sequence)
    param_names = set(sig.parameters.keys())
    forbidden = {"subs", "subtitles", "hidden_subs", "ground_truth", "cues", "reference_text"}
    assert param_names.isdisjoint(forbidden)


def test_blind_loader_and_fail_closed_zero_leakage(tmp_path: Path) -> None:
    obs, ts, hc = _make_long_continuous_video(num_frames=60)
    seq_path = tmp_path / "blind_vid_alpha_frames.npz"
    np.savez_compressed(seq_path, observer_162=obs, timestamps_sec=ts, hand_conf=hc, fps=np.float32(10.0))

    rec = load_blind_sequence(seq_path)
    assert rec.video_id == "blind_vid_alpha"
    assert rec.observer_162.shape == (60, 162)
    assert len(rec.sha256) == 64

    # Corrupt NaN sequence must fail closed
    bad_obs = obs.copy()
    bad_obs[5, 25] = np.nan
    bad_path = tmp_path / "bad_frames.npz"
    np.savez_compressed(bad_path, observer_162=bad_obs, timestamps_sec=ts)
    with pytest.raises(ValueError, match="NaN/Inf"):
        load_blind_sequence(bad_path)

    # Disjoint training NPZ passes zero-leakage check
    train_ok = tmp_path / "train_ok.npz"
    np.savez_compressed(train_ok, video_ids=np.array(["train_vid_1", "train_vid_2"]))
    audit_ok = verify_zero_leakage_against_training(
        blind_video_ids=["blind_vid_alpha"],
        training_npz_paths=[train_ok],
        fail_closed=True,
    )
    assert audit_ok["passed"] is True
    assert audit_ok["leaks"] == []

    # Leaking blind ID (including bare YouTube ID stripped of blind_ prefix) MUST raise ValueError
    train_leak = tmp_path / "train_leak.npz"
    np.savez_compressed(train_leak, video_ids=np.array(["train_vid_1", "ytABC123"]))
    with pytest.raises(ValueError, match="ZERO-LEAKAGE WALL VIOLATION"):
        verify_zero_leakage_against_training(
            blind_video_ids=["blind_ytABC123"],
            training_npz_paths=[train_leak],
            fail_closed=True,
        )

    # Holdout manifest using blind_youtube_ids, blind_video_ids & videos[{video_id, youtube_id}] must extract BOTH
    from src.khkt_signcam.pipeline.s08_blind_backtest.blind_loader import load_blind_holdout_ids

    manifest_p = tmp_path / "blind_holdout_ids.json"
    manifest_p.write_text(
        json.dumps(
            {
                "blind_youtube_ids": ["ytAAA111"],
                "blind_video_ids": ["blind_ytBBB222"],
                "videos": [{"video_id": "blind_ytCCC333", "youtube_id": "ytCCC333"}],
            }
        ),
        encoding="utf-8",
    )
    loaded_ids = load_blind_holdout_ids(manifest_p)
    assert {"ytAAA111", "blind_ytBBB222", "blind_ytCCC333", "ytCCC333"}.issubset(loaded_ids)


def test_six_view_multi_angle_stress_matrix_geometry_and_determinism() -> None:
    obs, _, _ = _make_long_continuous_video(num_frames=50)
    mat_a = generate_six_view_matrix(obs, viewpoints=DEFAULT_SIX_VIEWPOINTS, seed=123)
    mat_b = generate_six_view_matrix(obs, viewpoints=DEFAULT_SIX_VIEWPOINTS, seed=123)

    expected_views = {"front_0deg", "yaw_p20deg", "yaw_m20deg", "yaw_p30deg", "yaw_m30deg", "ov5647_pov45"}
    assert set(mat_a.keys()) == expected_views

    for name, arr in mat_a.items():
        assert arr.shape == obs.shape
        assert arr.dtype == np.float32
        assert np.isfinite(arr).all()
        np.testing.assert_allclose(arr, mat_b[name], atol=1e-6)
        # Active frame presence preserved
        np.testing.assert_array_equal(arr[:, 157] > 0.5, obs[:, 157] > 0.5)

    # Rotated & POV views must genuinely differ from front_0deg and from each other
    np.testing.assert_allclose(mat_a["front_0deg"], obs, atol=1e-6)
    assert float(np.mean(np.abs(mat_a["yaw_p20deg"] - mat_a["front_0deg"]))) > 0.01
    assert float(np.mean(np.abs(mat_a["yaw_p30deg"] - mat_a["yaw_m30deg"]))) > 0.02
    assert float(np.mean(np.abs(mat_a["ov5647_pov45"] - mat_a["front_0deg"]))) > 0.05

    # Extended 8-view suite adds explicit +-10 deg camera yaw viewpoints (C9 interrogation)
    from src.khkt_signcam.pipeline.s08_blind_backtest.multi_angle_views import EXTENDED_EIGHT_VIEWPOINTS

    mat8 = generate_six_view_matrix(obs, viewpoints=EXTENDED_EIGHT_VIEWPOINTS, seed=123)
    assert set(mat8.keys()) == expected_views | {"yaw_p10deg", "yaw_m10deg"}
    for nm in ("yaw_p10deg", "yaw_m10deg"):
        assert mat8[nm].shape == obs.shape and np.isfinite(mat8[nm]).all()
        assert float(np.mean(np.abs(mat8[nm] - mat8["front_0deg"]))) > 0.005


def test_continuous_segmentation_splits_long_uninterrupted_talk_and_tracks_dropouts() -> None:
    # 12 seconds uninterrupted continuous signing (120 frames @ 10 fps) + 4-frame tracking dropout
    obs, ts, hc = _make_long_continuous_video(num_frames=140, fps=10.0, active_segments=[(10, 130, 1.0)])
    # Introduce a 5-frame dropout in the middle
    obs[65:70] = 0.0
    hc[65:70] = 0.0

    tm = compute_tracking_metrics(obs, hand_conf=hc)
    assert tm.total_frames == 140
    assert tm.active_frames == 115
    assert tm.dropout_count == 1
    assert tm.longest_dropout_frames == 5
    assert 90.0 < tm.tracking_continuity_pct < 97.0

    windows = segment_continuous_signing(obs, ts, fps=10.0, min_seg_sec=0.75, max_seg_sec=2.40)
    # 12s uninterrupted signing MUST be split into multiple sign-level windows (not 1 collapsed window!)
    assert len(windows) >= 4
    for w in windows:
        assert w.sequence_35x162.shape == (35, 162)
        assert np.isfinite(w.sequence_35x162).all()
        assert (w.end_sec - w.start_sec) <= 2.60


def test_wer_token_recall_and_diacritic_safe_semantic_match() -> None:
    # Exact match
    w0 = compute_wer(tokenize_vi("Chào mọi người tôi yêu bạn"), tokenize_vi("Chào mọi người tôi yêu bạn"))
    assert w0["wer_pct"] == 0.0
    assert w0["word_accuracy_pct"] == 100.0

    # 1 substitution + 1 deletion out of 4 words => WER = 50%
    w1 = compute_wer(["xin", "chào", "mọi", "người"], ["chào", "mọi", "bạn"])
    assert w1["wer_pct"] == 50.0
    assert w1["deletions"] == 1
    assert w1["substitutions"] == 1

    # Homograph safety: "yêu" != "yếu", "lâu" != "lẩu"
    rec_homo = compute_token_recall(tokenize_vi("tôi yêu bạn lâu"), tokenize_vi("tôi yếu bạn lẩu"))
    assert rec_homo["token_recall_pct"] == 50.0

    sem_perfect = compute_semantic_match("chào mọi người cảm ơn bạn", "chào mọi người cảm ơn bạn", [1.0, 1.0])
    assert sem_perfect["semantic_match_pct"] == 100.0

    sem_zero = compute_semantic_match("con gà con vịt", "bệnh viện mua sắm", [0.0, 0.0])
    assert sem_zero["semantic_match_pct"] < 15.0


def test_all_six_root_cause_attribution_categories() -> None:
    """Deterministically verify EVERY single error root-cause label fires for its exact cause."""
    obs, ts, _ = _make_long_continuous_video(num_frames=120, fps=10.0, active_segments=[(0, 120, 1.0)])
    # Cue 0 [0.0..1.5s]: zero hands -> TRACKING_DROP
    obs[0:16] = 0.0

    cues = [
        GroundTruthCue(0.0, 1.5, "chào mọi người"),    # 0: TRACKING_DROP (no hands)
        GroundTruthCue(2.0, 3.5, "tạm biệt"),          # 1: SEGMENTATION_MISS (hands present, no overlapping window)
        GroundTruthCue(4.0, 5.5, "bệnh viện cấp cứu"), # 2: OUT_OF_VOCAB (tracked & segmented, not in vocab)
        GroundTruthCue(6.0, 7.5, "tôi yêu bạn"),       # 3: ANGLE_SENSITIVITY (matched on front_0deg, wrong on yaw_p30deg)
        GroundTruthCue(8.0, 9.5, "bánh mì"),           # 4: CLASSIFIER_CONFUSION (wrong even on front_0deg)
        GroundTruthCue(10.0, 11.5, "giúp đỡ"),         # 5: SENTENCE_DECODER_ERROR (raw top1 right, dropped from decoded)
    ]

    vocab_vi = {
        "chao_moi_nguoi": "chào mọi người",
        "tam_biet": "tạm biệt",
        "toi_yeu_ban": "tôi yêu bạn",
        "banh_mi": "bánh mì",
        "giup_do": "giúp đỡ",
        "con_ga": "con gà",
    }

    # Simulate rotated viewpoint `yaw_p30deg` decode result
    raw_preds = [
        # Overlapping cue 2 (OOV)
        DecodedWindowPrediction(0, 4.1, 5.4, "con_ga", "con gà", 0.70, [{"slug": "con_ga", "label_vi": "con gà", "confidence": 0.70}], True, "mock"),
        # Overlapping cue 3 (ANGLE_SENSITIVITY: predicted wrong on yaw_p30deg while front_0deg matched!)
        DecodedWindowPrediction(1, 6.1, 7.4, "con_ga", "con gà", 0.60, [{"slug": "con_ga", "label_vi": "con gà", "confidence": 0.60}], True, "mock"),
        # Overlapping cue 4 (CLASSIFIER_CONFUSION: wrong on both front & yaw)
        DecodedWindowPrediction(2, 8.1, 9.4, "con_ga", "con gà", 0.65, [{"slug": "con_ga", "label_vi": "con gà", "confidence": 0.65}], True, "mock"),
        # Overlapping cue 5 (SENTENCE_DECODER_ERROR: raw top1 == "giúp đỡ" right, but not accepted into decoded_tokens!)
        DecodedWindowPrediction(3, 10.1, 11.4, "giup_do", "giúp đỡ", 0.20, [{"slug": "giup_do", "label_vi": "giúp đỡ", "confidence": 0.20}], False, "mock"),
    ]
    decoded_tokens = [
        {"window_id": 0, "start_sec": 4.1, "end_sec": 5.4, "slug": "con_ga", "text_vi": "con gà", "confidence": 0.70},
        {"window_id": 1, "start_sec": 6.1, "end_sec": 7.4, "slug": "con_ga", "text_vi": "con gà", "confidence": 0.60},
        {"window_id": 2, "start_sec": 8.1, "end_sec": 9.4, "slug": "con_ga", "text_vi": "con gà", "confidence": 0.65},
    ]

    decode_res = BlindDecodeResult(
        video_id="diag_vid",
        viewpoint="yaw_p30deg",
        duration_sec=12.0,
        tracking=compute_tracking_metrics(obs),
        windows_segmented=len(raw_preds),
        raw_window_predictions=raw_preds,
        decoded_tokens=decoded_tokens,
        decoded_sentence_vi="con gà con gà con gà",
        inference_latency_ms_per_window=1.0,
        vocabulary_size=len(vocab_vi),
        vocabulary_slugs=list(vocab_vi.keys()),
        vocabulary_vi=vocab_vi,
        backend_summary="mock",
    )

    # Front baseline matched ONLY cue 3 ("tôi yêu bạn")
    front_baseline = [{"cue_index": i, "matched": (i == 3)} for i in range(6)]

    cue_reports, counts = attribute_cue_errors(
        cues=cues,
        decode_result=decode_res,
        observer_162=obs,
        timestamps_sec=ts,
        front_baseline_cue_results=front_baseline,
    )

    expected_causes = [
        "TRACKING_DROP",
        "SEGMENTATION_MISS",
        "OUT_OF_VOCAB",
        "ANGLE_SENSITIVITY",
        "CLASSIFIER_CONFUSION",
        "SENTENCE_DECODER_ERROR",
    ]
    assert [r["root_cause"] for r in cue_reports] == expected_causes
    for cause in ROOT_CAUSE_TAXONOMY:
        assert counts[cause] == 1

    diags = build_actionable_diagnostics(
        overall_semantic_match_pct=20.0,
        root_cause_totals=counts,
        per_angle_summary={"front_0deg": {"mean_semantic_match_pct": 50.0}, "yaw_p30deg": {"mean_semantic_match_pct": 20.0}},
    )
    assert len(diags) == 6
    assert all(d["targets"] for d in diags)


def test_end_to_end_three_video_six_angle_blind_backtest(tmp_path: Path) -> None:
    """Full end-to-end 3 unseen long videos x 6 viewpoints = 18 blind runs + JSON report."""
    seq_dir = tmp_path / "sequences"
    subs_dir = tmp_path / "hidden_subs"
    report_path = tmp_path / "reports" / "blind_backtest_report.json"
    holdout_path = tmp_path / "blind_holdout_ids.json"
    train_npz = tmp_path / "train_only.npz"
    seq_dir.mkdir(parents=True)
    subs_dir.mkdir(parents=True)

    np.savez_compressed(train_npz, video_ids=np.array(["train_existing_01", "train_existing_02"]))
    blind_ids = ["blind_talk_01", "blind_talk_02", "blind_talk_03"]
    holdout_path.write_text(json.dumps({"blind_holdout_ids": blind_ids}), encoding="utf-8")

    # Write 3 synthetic unseen blind videos + strictly isolated hidden subtitles
    for idx, vid in enumerate(blind_ids):
        obs, ts, hc = _make_long_continuous_video(
            num_frames=120,
            fps=10.0,
            active_segments=[(5, 35, 0.3 + idx), (45, 75, 1.8 + idx), (85, 115, 3.1 + idx)],
        )
        np.savez_compressed(seq_dir / f"{vid}_frames.npz", observer_162=obs, timestamps_sec=ts, hand_conf=hc, fps=np.float32(10.0))
        subs = {
            "video_id": vid,
            "segments": [
                {"start_sec": 0.5, "end_sec": 3.5, "text_vi": "Chào mọi người", "slug": "chao_moi_nguoi"},
                {"start_sec": 4.5, "end_sec": 7.5, "text_vi": "Tôi yêu bạn", "slug": "toi_yeu_ban"},
                {"start_sec": 8.5, "end_sec": 11.5, "text_vi": "Tạm biệt", "slug": "tam_biet"},
            ],
        }
        (subs_dir / f"{vid}_subs.json").write_text(json.dumps(subs, ensure_ascii=False), encoding="utf-8")

    # Deterministic mock open-vocab classifier decoding the 3 sequential segments accurately
    slugs = ["chao_moi_nguoi", "toi_yeu_ban", "tam_biet"]
    vi_map = {"chao_moi_nguoi": "Chào mọi người", "toi_yeu_ban": "Tôi yêu bạn", "tam_biet": "Tạm biệt"}

    def _mock_scorer(batch: np.ndarray) -> Tuple[List[str], np.ndarray, Dict[str, str]]:
        probs = np.full((len(batch), len(slugs)), 0.05, dtype=np.float32)
        for i in range(len(batch)):
            probs[i, i % len(slugs)] = 0.90
        return slugs, probs, vi_map

    clf = OpenVocabBlindClassifier(custom_scorer=_mock_scorer)
    report = run_blind_multi_angle_backtest(
        sequences_dir=seq_dir,
        hidden_subs_dir=subs_dir,
        report_out_json=report_path,
        holdout_ids_path=holdout_path,
        training_npz_paths=[train_npz],
        classifier=clf,
    )

    assert report_path.exists()
    loaded = json.loads(report_path.read_text(encoding="utf-8"))
    assert loaded["blind_protocol"]["strict_blind_decode"] is True
    assert loaded["blind_protocol"]["zero_leakage_wall_passed"] is True
    assert loaded["overall_summary"]["videos_evaluated"] == 3
    assert loaded["overall_summary"]["viewpoints_evaluated"] == 6
    assert loaded["overall_summary"]["total_video_angle_runs"] == 18
    assert loaded["overall_summary"]["mean_semantic_match_pct"] >= 90.0
    assert loaded["overall_summary"]["meets_target"] is True
    assert set(loaded["per_angle_summary"].keys()) == {vp.name for vp in DEFAULT_SIX_VIEWPOINTS}


def test_real_public_onnx_and_templates_smoke() -> None:
    """Verify BlindContinuousVSLDecoder runs cleanly on the live public ONNX + templates bundle."""
    onnx_p = Path("public/models/signnet_vsl_int8.onnx")
    manifest_p = Path("public/models/signnet_vsl_manifest.json")
    templates_p = Path("public/models/vsl_clean_templates.json")
    if not (onnx_p.exists() and manifest_p.exists() and templates_p.exists()):
        pytest.skip("Public ONNX/manifest/templates not present in workspace")

    clf = OpenVocabBlindClassifier(
        onnx_path=onnx_p,
        manifest_path=manifest_p,
        templates_json=templates_p,
    )
    decoder = BlindContinuousVSLDecoder(classifier=clf, min_confidence=0.10)
    obs, ts, hc = _make_long_continuous_video(num_frames=80, fps=10.0)
    res = decoder.decode_sequence("smoke_vid", "front_0deg", obs, ts, fps=10.0, hand_conf=hc)

    assert res.vocabulary_size >= 36
    assert res.windows_segmented >= 1
    assert res.tracking.tracking_coverage_pct > 50.0
    assert res.inference_latency_ms_per_window >= 0.0
    assert all(len(p.top5_candidates) == 5 for p in res.raw_window_predictions)


def test_neural_embedding_and_manifest_prototype_matching() -> None:
    """Verify PrototypeBankMatcher supports manifest neural prototypes with cosine alignment."""
    from src.khkt_signcam.pipeline.s08_blind_backtest.blind_decoder import PrototypeBankMatcher

    manifest = {
        "labelsVi": {"cam_on": "cảm ơn", "xin_loi": "xin lỗi"},
        "prototypes": {
            "cam_on": [1.0, 0.0, 0.0, 0.0],
            "xin_loi": [0.0, 1.0, 0.0, 0.0],
        },
    }
    bank = PrototypeBankMatcher.from_manifest_prototypes(manifest)
    assert bank.is_ready
    dummy_windows = np.zeros((2, 35, 162), dtype=np.float32)
    query_embs = np.array([[0.95, 0.05, 0.0, 0.0], [0.02, 0.98, 0.0, 0.0]], dtype=np.float32)
    slugs, sims = bank.score_batch(dummy_windows, model_embeddings=query_embs)
    assert slugs == ["cam_on", "xin_loi"]
    assert slugs[int(np.argmax(sims[0]))] == "cam_on"
    assert slugs[int(np.argmax(sims[1]))] == "xin_loi"

    # Also verify dict-form `classes` metadata parsing (open_vocab_metadata.json schema)
    from src.khkt_signcam.pipeline.s08_blind_backtest.blind_decoder import _parse_label_maps

    id_map, vi_map = _parse_label_maps(
        {"classes": {"0": {"name": "chao_moi_nguoi", "label_vi": "Chào mọi người"}, "42": {"name": "benh_vien", "label_vi": "bệnh viện"}}}
    )
    assert id_map[0] == "chao_moi_nguoi" and id_map[42] == "benh_vien"
    assert vi_map["benh_vien"] == "bệnh viện"

