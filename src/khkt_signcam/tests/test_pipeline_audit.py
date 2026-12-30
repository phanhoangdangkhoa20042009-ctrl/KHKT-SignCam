"""
Comprehensive Unit & Integration Tests for Pipeline Stages s01..s04:
- s01_ingest: Polite ingest guardrails, anti-cookie enforcement, verify-before-delete gate
- s02_geometry: Torso-normalized coords, 15 finger flexion angles, 4 spread angles,
  palm normal, wrist RPY + unit quaternion, static pose-only detection, left-hand mirror
  invariance, OV5647 POV 35/45/55 deg projections
- s03_sub_align: VTT parsing, motion energy, idle talking frame trimming, <=0.30s boundary error
- s04_query_audit: Adversarial Q1..Q4 checks, quarantine rejection of NaN/corrupted/leaked windows
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import pytest

from src.khkt_signcam.pipeline import GEOMETRY_DIM, OBSERVER_DIM, STATIC_POSE_DIM, TIME_STEPS
from src.khkt_signcam.pipeline.s01_ingest import (
    IngestConfig,
    build_polite_yt_dlp_command,
    is_bot_block_error,
    list_leftover_media_files,
    safe_delete_raw_after_verify,
    verify_npz_before_delete,
)
from src.khkt_signcam.pipeline.s02_geometry import (
    canonicalize_single_left_hand_3d,
    compute_finger_flexion_angles_15,
    compute_finger_spread_angles_4,
    compute_hand_orientation,
    extract_geometry_from_3d,
    extract_geometry_from_observer_162,
    extract_ov5647_multiview_pov,
    mirror_hand_3d_x,
    mirror_observer_162_single_left,
)
from src.khkt_signcam.pipeline.s03_sub_align import (
    align_all_subtitles,
    align_subtitle_segment_to_frames,
    compute_hand_motion_energy,
    parse_vtt_subtitles,
)
from src.khkt_signcam.pipeline.s04_query_audit import (
    audit_q1_window,
    audit_q2_window,
    audit_q3_class_geometry,
    audit_q4_zero_leakage_and_signers,
    normalize_vsl_slug,
)

ROOT = Path(__file__).resolve().parents[3]


def _make_anatomical_hand_3d(
    wrist=(0.40, 0.55, 0.0),
    curled: bool = False,
    handedness: str = "right",
) -> np.ndarray:
    """Create a realistic 21x3 anatomical hand pose (straight open palm or curled fist)."""
    wx, wy, wz = wrist
    sign = 1.0 if handedness == "right" else -1.0
    pts = np.zeros((21, 3), dtype=np.float32)
    pts[0] = [wx, wy, wz]

    # Thumb: 1..4
    pts[1] = [wx + sign * 0.030, wy - 0.020, wz - 0.005]
    pts[2] = [wx + sign * 0.055, wy - 0.045, wz - 0.010]
    pts[3] = [wx + sign * 0.070, wy - 0.070, wz - 0.012]
    pts[4] = [wx + sign * 0.082, wy - 0.090, wz - 0.014]

    # Four fingers: Index(5..8), Middle(9..12), Ring(13..16), Pinky(17..20)
    x_offsets = [0.028, 0.004, -0.020, -0.042]
    lengths = [0.090, 0.095, 0.088, 0.075]
    for f_idx, (xo, flen) in enumerate(zip(x_offsets, lengths)):
        base = 5 + f_idx * 4
        mcp = np.array([wx + sign * xo, wy - 0.085, wz], dtype=np.float32)
        pts[base] = mcp
        if not curled:
            pts[base + 1] = mcp + np.array([sign * xo * 0.15, -flen * 0.42, 0.0], dtype=np.float32)
            pts[base + 2] = pts[base + 1] + np.array([sign * xo * 0.10, -flen * 0.32, 0.0], dtype=np.float32)
            pts[base + 3] = pts[base + 2] + np.array([sign * xo * 0.05, -flen * 0.26, 0.0], dtype=np.float32)
        else:
            # Flexed forward & down toward palm (~90 deg at MCP and PIP)
            pts[base + 1] = mcp + np.array([0.0, -flen * 0.18, -flen * 0.38], dtype=np.float32)
            pts[base + 2] = pts[base + 1] + np.array([0.0, flen * 0.28, -flen * 0.12], dtype=np.float32)
            pts[base + 3] = pts[base + 2] + np.array([0.0, flen * 0.20, flen * 0.18], dtype=np.float32)
    return pts


def _make_pose_33() -> np.ndarray:
    pose = np.zeros((33, 3), dtype=np.float32)
    pose[0] = [0.50, 0.22, 0.0]   # nose
    pose[9] = [0.48, 0.27, 0.0]   # mouth left
    pose[10] = [0.52, 0.27, 0.0]  # mouth right
    pose[11] = [0.62, 0.36, 0.0]  # left shoulder
    pose[12] = [0.38, 0.36, 0.0]  # right shoulder
    pose[13] = [0.68, 0.52, 0.0]  # left elbow
    pose[14] = [0.32, 0.52, 0.0]  # right elbow
    pose[15] = [0.60, 0.55, 0.0]  # left wrist
    pose[16] = [0.40, 0.55, 0.0]  # right wrist
    return pose


def _sample_real_observer_seq() -> np.ndarray:
    with np.load(ROOT / "data/processed/online_vsl_train.npz", allow_pickle=False) as d:
        return d["sequences"][0].astype(np.float32)


# ---------------------------------------------------------------------------
# s01_ingest tests
# ---------------------------------------------------------------------------


def test_s01_ingest_forbids_cookies_and_builds_polite_cmd():
    with pytest.raises(ValueError, match="forbidden"):
        IngestConfig(allow_cookies=True)
    cmd = build_polite_yt_dlp_command("https://www.youtube.com/watch?v=abc123", "out/%(id)s.%(ext)s")
    assert "--cookies" not in cmd
    assert "--cookies-from-browser" not in cmd
    assert "--write-sub" in cmd
    assert "35M" in cmd
    assert is_bot_block_error("HTTP Error 429: Too Many Requests")


def test_s01_verify_before_delete_blocks_corrupt_npz_and_protects_gitignore(tmp_path: Path):
    raw_mp4 = tmp_path / "demo.mp4"
    raw_mp4.write_bytes(b"0" * 1024)
    gi = tmp_path / ".gitignore"
    gi.write_text("*\n!.gitignore\n", encoding="utf-8")

    # 1. Corrupt NPZ with NaN must fail verification and refuse deletion
    bad_npz = tmp_path / "bad_frames.npz"
    bad_arr = np.zeros((10, OBSERVER_DIM), dtype=np.float32)
    bad_arr[3, 10] = np.nan
    np.savez(bad_npz, observer_162=bad_arr)

    res_bad = verify_npz_before_delete(bad_npz, required_keys=("observer_162",), min_frames=5)
    assert not res_bad.ok
    assert any("non_finite" in r for r in res_bad.reasons)
    with pytest.raises(RuntimeError, match="Refusing to delete"):
        safe_delete_raw_after_verify([raw_mp4, gi], res_bad)
    assert raw_mp4.exists()

    # 2. Clean NPZ passes verification and deletes mp4 while preserving .gitignore
    good_npz = tmp_path / "good_frames.npz"
    good_arr = np.zeros((12, OBSERVER_DIM), dtype=np.float32)
    good_arr[:, 157] = 1.0
    np.savez(good_npz, observer_162=good_arr)

    res_good = verify_npz_before_delete(
        good_npz, required_keys=("observer_162",), min_frames=5, min_hand_presence_pct=85.0
    )
    assert res_good.ok
    assert res_good.num_frames == 12
    assert res_good.hand_valid_pct == 100.0
    assert len(res_good.sha256) == 64

    del_summary = safe_delete_raw_after_verify([raw_mp4, gi], res_good)
    assert del_summary["deleted_count"] == 1
    assert del_summary["raw_bytes_freed"] == 1024
    assert not raw_mp4.exists()
    assert gi.exists(), ".gitignore must NEVER be deleted"
    assert list_leftover_media_files(tmp_path) == []


# ---------------------------------------------------------------------------
# s02_geometry tests
# ---------------------------------------------------------------------------


def test_s02_finger_flexion_open_vs_curled_and_unit_orientation():
    open_hand = _make_anatomical_hand_3d(curled=False, handedness="right")
    curled_hand = _make_anatomical_hand_3d(curled=True, handedness="right")

    flex_open = compute_finger_flexion_angles_15(open_hand)
    flex_curled = compute_finger_flexion_angles_15(curled_hand)
    assert flex_open.shape == (15,) and np.isfinite(flex_open).all()
    assert flex_curled.shape == (15,) and np.isfinite(flex_curled).all()
    # Curled fingers (indices 3..14) must have significantly larger flexion angles than straight fingers
    assert float(np.mean(flex_curled[3:])) > float(np.mean(flex_open[3:])) + 0.5

    spread = compute_finger_spread_angles_4(open_hand)
    assert spread.shape == (4,) and np.all(spread >= 0.0) and np.all(spread <= math.pi)

    palm_n, rpy, quat = compute_hand_orientation(open_hand, handedness="right")
    assert abs(float(np.linalg.norm(palm_n)) - 1.0) < 1e-5
    assert abs(float(np.linalg.norm(quat)) - 1.0) < 1e-5
    assert quat[3] >= 0.0
    assert rpy.shape == (3,) and np.isfinite(rpy).all()


def test_s02_left_hand_mirror_invariance():
    rh = _make_anatomical_hand_3d(wrist=(0.40, 0.55, 0.0), curled=False, handedness="right")
    lh_mirrored = mirror_hand_3d_x(rh, mirror_center_x=0.5)
    assert lh_mirrored is not None

    # Canonicalizing single left hand should recover exact right-hand angles & quaternion
    eff_l, eff_r, was_mirrored = canonicalize_single_left_hand_3d(lh_mirrored, None, mirror_center_x=0.5)
    assert was_mirrored is True and eff_l is None and eff_r is not None
    assert np.allclose(eff_r, rh, atol=1e-5)

    pose_seq = np.repeat(_make_pose_33()[None, ...], 12, axis=0)
    rh_seq = np.repeat(rh[None, ...], 12, axis=0)
    lh_seq = np.repeat(lh_mirrored[None, ...], 12, axis=0)
    zeros = np.zeros_like(rh_seq)

    g_right = extract_geometry_from_3d(zeros, rh_seq, pose_seq, canonicalize_single_left=True)
    g_left = extract_geometry_from_3d(lh_seq, zeros, pose_seq, canonicalize_single_left=True)

    assert np.allclose(g_right["geometry"][:, 48:63], g_left["geometry"][:, 48:63], atol=1e-4)
    assert np.allclose(g_right["geometry"][:, 63:67], g_left["geometry"][:, 63:67], atol=1e-4)
    assert np.allclose(g_right["geometry"][:, 73:77], g_left["geometry"][:, 73:77], atol=1e-4)
    assert g_right["is_static_pose"] is True
    assert g_left["is_static_pose"] is True


def test_s02_observer_162_geometry_and_ov5647_pov_35_45_55():
    seq = _sample_real_observer_seq()
    g_out = extract_geometry_from_observer_162(seq)
    assert g_out["geometry"].shape == (TIME_STEPS, GEOMETRY_DIM)
    assert g_out["static_pose"].shape == (STATIC_POSE_DIM,)
    assert np.isfinite(g_out["geometry"]).all()
    assert np.isfinite(g_out["static_pose"]).all()

    mirrored = mirror_observer_162_single_left(seq)
    assert mirrored.shape == seq.shape and np.isfinite(mirrored).all()

    views = extract_ov5647_multiview_pov(seq)
    assert set(views.keys()) == {"pov35", "pov45", "pov55"}
    for v in views.values():
        assert v.shape == (TIME_STEPS, OBSERVER_DIM)
        assert np.isfinite(v).all()


# ---------------------------------------------------------------------------
# s03_sub_align tests
# ---------------------------------------------------------------------------


def test_s03_vtt_parse_and_idle_frame_trimming():
    vtt = """WEBVTT

00:00:01.000 --> 00:00:04.000
<c>Xin chào</c> mọi người

00:00:04.200 --> 00:00:06.200
Tạm biệt
"""
    cues = parse_vtt_subtitles(vtt)
    assert len(cues) == 2
    assert cues[0].text == "Xin chào mọi người"
    assert abs(cues[0].start_sec - 1.0) < 1e-6

    # 80 frames @ 10 fps (0.0s .. 7.9s)
    ts = np.arange(80, dtype=np.float32) * 0.1
    obs = np.zeros((80, OBSERVER_DIM), dtype=np.float32)
    # Active signing ONLY in [1.5s..3.5s] (frames 15..35) and [4.4s..5.9s] (frames 44..59)
    # Cue 0 [1.0..4.0s] has 5 leading & 5 trailing idle talking frames to trim
    for f in range(15, 36):
        obs[f, 157] = 1.0
        obs[f, 89 + 27] = 0.2 + 0.05 * math.sin(f * 0.4)
    for f in range(44, 60):
        obs[f, 157] = 1.0
        obs[f, 89 + 27] = 0.4 + 0.05 * math.cos(f * 0.4)

    energy = compute_hand_motion_energy(obs)
    assert energy.shape == (80,) and float(np.max(energy)) > 0.0

    aligned = align_all_subtitles(cues, ts, obs)
    assert len(aligned) == 2
    assert aligned[0].trimmed_idle_frames >= 8
    assert aligned[0].hand_presence_ratio >= 0.95
    assert aligned[0].boundary_error_sec <= 0.30
    assert aligned[0].window_162.shape == (TIME_STEPS, OBSERVER_DIM)
    assert np.isfinite(aligned[0].window_162).all()


# ---------------------------------------------------------------------------
# s04_query_audit tests (Q1..Q4)
# ---------------------------------------------------------------------------


def test_s04_q1_and_q2_pass_clean_and_reject_corrupted():
    # Clean synthetic hand sequence -> should pass both Q1 and Q2 (>= 90% fidelity)
    pose_seq = np.repeat(_make_pose_33()[None, ...], TIME_STEPS, axis=0)
    rh = _make_anatomical_hand_3d(wrist=(0.40, 0.55, 0.0), curled=False, handedness="right")
    rh_seq = np.repeat(rh[None, ...], TIME_STEPS, axis=0)
    zeros = np.zeros_like(rh_seq)
    g = extract_geometry_from_3d(zeros, rh_seq, pose_seq)["geometry"]

    # Build matching clean observer_162 with hands present every frame
    clean_obs = np.zeros((TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    clean_obs[:, 157] = 1.0
    q1_ok = audit_q1_window(clean_obs, boundary_error_sec=0.12)
    assert q1_ok.passed is True
    assert q1_ok.hand_presence_ratio == 1.0

    q2_ok = audit_q2_window(clean_obs, geom_92=g)
    assert q2_ok.passed is True
    assert q2_ok.fidelity_pct >= 95.0
    assert q2_ok.nan_count == 0

    # Corrupt Q1: only 40% hand presence + 0.5s boundary error -> REJECT
    bad_q1_obs = clean_obs.copy()
    bad_q1_obs[:21, 157] = 0.0
    q1_bad = audit_q1_window(bad_q1_obs, boundary_error_sec=0.50)
    assert q1_bad.passed is False
    assert any("hand_presence" in r for r in q1_bad.reasons)
    assert any("boundary_error" in r for r in q1_bad.reasons)

    # Corrupt Q2: NaN injection -> REJECT
    nan_obs = clean_obs.copy()
    nan_obs[5, 25] = np.nan
    q2_nan = audit_q2_window(nan_obs, geom_92=g)
    assert q2_nan.passed is False
    assert q2_nan.nan_count >= 1


def test_s04_q3_detects_confusable_pair_and_q4_hard_fails_leakage():
    pose_seq = np.repeat(_make_pose_33()[None, ...], TIME_STEPS, axis=0)
    open_h = _make_anatomical_hand_3d(curled=False, handedness="right")
    curled_h = _make_anatomical_hand_3d(curled=True, handedness="right")
    zeros = np.zeros((TIME_STEPS, 21, 3), dtype=np.float32)

    g_open = extract_geometry_from_3d(zeros, np.repeat(open_h[None, ...], TIME_STEPS, axis=0), pose_seq)
    g_curled = extract_geometry_from_3d(zeros, np.repeat(curled_h[None, ...], TIME_STEPS, axis=0), pose_seq)

    # Make xin_chao and tam_biet nearly identical (confusable) vs cam_on distinct (curled)
    geoms = np.stack([g_open["geometry"], g_open["geometry"], g_curled["geometry"]], axis=0)
    statics = np.stack([g_open["static_pose"], g_open["static_pose"], g_curled["static_pose"]], axis=0)
    q3 = audit_q3_class_geometry(geoms, ["xin_chao", "tam_biet", "cam_on"], static_pose_84=statics)
    assert q3["confusable_pairs_count"] >= 1
    assert any(p["pair"] == ["xin_chao", "tam_biet"] and p["confusable_flag"] for p in q3["known_confusable_pair_checks"])

    # Q4 must hard-fail on signer leakage and flag classes with <3 signers as NEEDS_MORE_SIGNERS
    dummy_seq = np.ones((2, TIME_STEPS, OBSERVER_DIM), dtype=np.float32)
    leaked_splits = {
        "train": {"sequences": dummy_seq, "label_names": ["a", "b"], "signer_ids": ["s1", "s2"], "video_ids": ["v1", "v2"]},
        "val": {"sequences": dummy_seq * 2.0, "label_names": ["a", "b"], "signer_ids": ["s2", "s3"], "video_ids": ["v3", "v4"]},
        "test": {"sequences": dummy_seq * 3.0, "label_names": ["a", "b"], "signer_ids": ["s4", "s5"], "video_ids": ["v5", "v6"]},
    }
    with pytest.raises(RuntimeError, match="Q4 HARD FAIL"):
        audit_q4_zero_leakage_and_signers(leaked_splits, strict_raise=True)

    clean_splits = {
        "train": {"sequences": dummy_seq, "label_names": ["a", "b"], "signer_ids": ["s1", "s1"], "video_ids": ["v1", "v2"]},
        "val": {"sequences": dummy_seq * 2.0, "label_names": ["a", "b"], "signer_ids": ["s2", "s2"], "video_ids": ["v3", "v4"]},
        "test": {"sequences": dummy_seq * 3.0, "label_names": ["a"], "signer_ids": ["s3"], "video_ids": ["v5"]},
    }
    q4_ok = audit_q4_zero_leakage_and_signers(clean_splits, min_independent_signers=3, strict_raise=True)
    assert q4_ok["zero_leakage_passed"] is True
    assert q4_ok["needs_more_signers_count"] == 1
    assert q4_ok["needs_more_signers"][0]["class"] == "b"
    assert q4_ok["needs_more_signers"][0]["status"] == "NEEDS_MORE_SIGNERS"
    assert normalize_vsl_slug("Chào mọi người!") == "chao_moi_nguoi"


def test_s04_robot_3d_export_schema_compatible_with_s07(tmp_path: Path):
    """Verify exported robot_3d_windows + verified_3d_manifest.json load cleanly in s07_robot_compile."""
    import json
    from src.khkt_signcam.pipeline.s07_robot_compile.robot_compiler import _load_pipeline_verified_dir_windows

    rdir = tmp_path / "robot_3d_windows"
    rdir.mkdir(parents=True)
    pose_seq = np.repeat(_make_pose_33()[None, ...], TIME_STEPS, axis=0)
    rh_seq = np.repeat(_make_anatomical_hand_3d(curled=False, handedness="right")[None, ...], TIME_STEPS, axis=0)
    lh_seq = np.zeros_like(rh_seq)
    hp = np.zeros((TIME_STEPS, 2), dtype=np.bool_)
    hp[:, 1] = True
    np.savez_compressed(
        rdir / "xin_chao.npz",
        pose_3d=pose_seq,
        left_hand_3d=lh_seq,
        right_hand_3d=rh_seq,
        hand_present=hp,
        nmm_frames=np.zeros((TIME_STEPS, 16), dtype=np.float32),
        timestamps_sec=np.linspace(0.0, 2.0, TIME_STEPS, dtype=np.float32),
        label=np.asarray("xin_chao"),
        youtube_id=np.asarray("demo_yt_01"),
    )
    (tmp_path / "verified_3d_manifest.json").write_text(
        json.dumps({
            "version": "2.0.0-verified-geometry",
            "windows": [{
                "file": "xin_chao.npz",
                "slug": "xin_chao",
                "pose_key": "xin_chao",
                "label_vi": "Xin chào",
                "source_video_id": "yt_demo_yt_01",
                "signer_id": "demo_signer",
                "quality_score": 0.96,
            }],
        }),
        encoding="utf-8",
    )
    loaded = _load_pipeline_verified_dir_windows(tmp_path)
    assert "xin_chao" in loaded
    assert loaded["xin_chao"]["label_vi"] == "Xin chào"
    assert loaded["xin_chao"]["window_data"]["pose_3d"].shape == (TIME_STEPS, 33, 3)


def test_s04_match_benchmark_class_precision_and_long_sentence_guard():
    from src.khkt_signcam.pipeline.s04_query_audit import match_benchmark_class

    name_to_idx = {
        "chao_moi_nguoi": 5,
        "con_ga": 6,
        "buoi_trua": 2,
        "hoi": 16,
    }
    assert match_benchmark_class("Xin chào các bạn!", name_to_idx) == ("chao_moi_nguoi", 5)
    assert match_benchmark_class("Chào buổi trưa nhé", name_to_idx) == ("buoi_trua", 2)
    assert match_benchmark_class("con_ga_trong", name_to_idx) == ("con_ga", 6)
    # Long sentence (> 5 words) must NOT be falsely matched to a short phrase
    _, idx_long = match_benchmark_class(
        "Hôm nay tôi muốn hỏi bạn về buổi trưa ăn gì ngon không", name_to_idx
    )
    assert idx_long == -1


def test_s02_multi_angle_3d_rotation_and_user_variance():
    from src.khkt_signcam.pipeline.s02_geometry import (
        apply_user_pose_variance_162,
        generate_multi_angle_views_162,
        rotate_observer_162_camera_3d,
    )

    seq = _sample_real_observer_seq()
    rot_p30 = rotate_observer_162_camera_3d(seq, yaw_deg=30.0, pitch_deg=10.0, roll_deg=-5.0)
    assert rot_p30.shape == seq.shape and np.isfinite(rot_p30).all()
    for idx in (0, 10, 88, 157):
        assert np.array_equal(rot_p30[:, idx] > 0.5, seq[:, idx] > 0.5)

    rng = np.random.default_rng(123)
    var_seq = apply_user_pose_variance_162(seq, rng, variance_level=0.15)
    assert var_seq.shape == seq.shape and np.isfinite(var_seq).all()

    views = generate_multi_angle_views_162(seq, include_pov35_55=True)
    assert set(views.keys()) == {"front_0", "yaw_p20", "yaw_m20", "yaw_p30", "yaw_m30", "pov45", "pov35", "pov55"}
    for arr in views.values():
        assert arr.shape == seq.shape and np.isfinite(arr).all()


def test_s04_open_vocab_slug_filter_and_blind_exclusion(tmp_path: Path):
    import json
    from src.khkt_signcam.pipeline.s04_query_audit import (
        is_clean_everyday_vsl_slug,
        load_blind_holdout_exclusions,
    )

    assert is_clean_everyday_vsl_slug("thoi_gian")
    assert is_clean_everyday_vsl_slug("cam_on")
    assert is_clean_everyday_vsl_slug("so_5")
    assert not is_clean_everyday_vsl_slug("active_window_abc_1")
    assert not is_clean_everyday_vsl_slug("5_ky_hieu_moi_ngay")
    assert not is_clean_everyday_vsl_slug("37_chu_de_benh_seg_02")
    assert not is_clean_everyday_vsl_slug("cuu_hoa_42")
    assert not is_clean_everyday_vsl_slug("am_nhac_o0o")
    assert not is_clean_everyday_vsl_slug("o0o_u_u")
    assert not is_clean_everyday_vsl_slug("chau_gt_gt_am_nhac")
    assert not is_clean_everyday_vsl_slug("x_x_x_d")
    assert not is_clean_everyday_vsl_slug("tu_so_12")

    blind_json = tmp_path / "blind_holdout_ids.json"
    blind_json.write_text(
        json.dumps({"videos": [{"youtube_id": "BLIND_01", "signer_id": "blind_s1"}]}),
        encoding="utf-8",
    )
    vids, sids = load_blind_holdout_exclusions(blind_json)
    assert "BLIND_01" in vids and "yt_BLIND_01" in vids and "blind_s1" in sids


def test_s04_open_vocab_500_sentence_filter():
    from src.khkt_signcam.pipeline.s04_query_audit import is_clean_sentence_or_phrase_slug

    assert is_clean_sentence_or_phrase_slug("bun_dau_mam_tom")
    assert is_clean_sentence_or_phrase_slug("toi_muon_uong_nuoc_loc_ngay_bay_gio")
    assert not is_clean_sentence_or_phrase_slug("a_a_la_so_chia_co_hai_cach_de_ky_hieu")
    assert not is_clean_sentence_or_phrase_slug("xin_loi_tu_so_ba")
    assert not is_clean_sentence_or_phrase_slug("cuu_hoa_42")


def test_s04_targeted_provenance_blocks_label_poisoning():
    from src.khkt_signcam.pipeline.s04_query_audit.open_vocab_builder import (
        verify_targeted_window_provenance,
    )

    # Exact poisoning cases caught by interrogator-1 (#147) MUST be rejected
    ok1, _ = verify_targeted_window_provenance(
        "my_tom", cue_text="Cơm. Xôi.", subtitle_source="vtt", video_title="Các món ăn"
    )
    assert ok1 is False
    ok2, _ = verify_targeted_window_provenance(
        "khong_nghe_loi", cue_text="[âm nhạc] [Vỗ tay]", subtitle_source="vtt", video_title="Cover Nhật Ký của mẹ"
    )
    assert ok2 is False
    ok3, _ = verify_targeted_window_provenance(
        "mua_dong", cue_text="", subtitle_source="active_motion_window", video_title="Bốn mùa trong năm", video_window_count=8
    )
    assert ok3 is False

    # Genuine VTT cue matching target phrase MUST pass
    ok4, r4 = verify_targeted_window_provenance(
        "con_rua", cue_text="Con này là con rùa. Rùa.", subtitle_source="vtt", video_title="Động vật"
    )
    assert ok4 is True and r4 == "verified_vtt_cue_match"

    # Dedicated single-sign video title matching target MUST pass
    ok5, r5 = verify_targeted_window_provenance(
        "mua_dong", cue_text="", subtitle_source="active_motion_window", video_title="Ngôn ngữ ký hiệu: Mùa đông", video_window_count=2
    )
    assert ok5 is True and r5 == "verified_dedicated_single_sign_title"

    # Benign YouTube [âm nhạc] bracket inside genuine VTT sentence MUST pass (#171)
    ok6, r6 = verify_targeted_window_provenance(
        "mua_dong", cue_text="cha, quan trọng nhất [âm nhạc] là mùa đông đang tới.", subtitle_source="vtt"
    )
    assert ok6 is True and r6 == "verified_vtt_cue_match"

    # Natural Vietnamese stem ("rùa", "vịt") & manifest-verified VTT MUST pass (#171)
    ok7, _ = verify_targeted_window_provenance(
        "con_rua", cue_text="rùa và thỏ thi chạy", subtitle_source="vtt"
    )
    assert ok7 is True
    ok8, r8 = verify_targeted_window_provenance(
        "con_ga", cue_text="", subtitle_source="vtt_target_match"
    )
    assert ok8 is True and r8 == "verified_manifest_vtt_target_match"






