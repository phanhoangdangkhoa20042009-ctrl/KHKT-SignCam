"""
Unit & Integration Tests for s07_robot_compile (3D Robot Kinematics Compiler, Gate 4 & Q6 Round-Trip Verifier).
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pytest

from src.khkt_signcam.data.motion_builder.quaternion_math import (
    quat_from_axis_angle,
    quat_mul,
    quat_rotate_vec,
)
from src.khkt_signcam.pipeline.s07_robot_compile import (
    REST_BONE_AXIS,
    REST_PALM_NORMAL,
    arm_fk_unclamped,
    compile_verified_window_to_robot_clip,
    enforce_arm_constraints_fk,
    enforce_quaternion_hemisphere_continuity,
    euler_xyz_to_quat,
    evaluate_clip_roundtrip_q6,
    quat_slerp,
    quat_to_euler_xyz,
    run_s07_robot_compile_pipeline,
    sample_clip_slerp,
    validate_motion_clip_gate4,
    validate_motion_library_gate4,
)

ROOT = Path(__file__).resolve().parents[3]


def _make_open_hand_3d(facing_viewer: bool = True, side: int = 1) -> np.ndarray:
    pts = np.zeros((21, 3), dtype=np.float32)
    pts[0] = [0.0, 0.0, 0.0]
    x_dir = -1.0 if (facing_viewer and side >= 0) or (not facing_viewer and side < 0) else 1.0
    pts[1] = [x_dir * 0.04, 0.02, 0.01]
    pts[2] = [x_dir * 0.07, 0.05, 0.015]
    pts[3] = [x_dir * 0.10, 0.08, 0.018]
    pts[4] = [x_dir * 0.12, 0.11, 0.02]
    xs = [x_dir * 0.05, x_dir * 0.015, x_dir * -0.02, x_dir * -0.055]
    for fx, b in zip(xs, (5, 9, 13, 17)):
        pts[b] = [fx, 0.10, 0.0]
        pts[b + 1] = [fx * 1.05, 0.15, 0.0]
        pts[b + 2] = [fx * 1.10, 0.19, 0.0]
        pts[b + 3] = [fx * 1.15, 0.23, 0.0]
    return pts


def _make_synthetic_wave_window(T: int = 20, two_handed: bool = False) -> dict:
    pose_3d = np.zeros((T, 33, 3), dtype=np.float32)
    lh_3d = np.zeros((T, 21, 3), dtype=np.float32)
    rh_3d = np.zeros((T, 21, 3), dtype=np.float32)
    nmm = np.zeros((T, 16), dtype=np.float32)
    hp = np.zeros((T, 2), dtype=bool)

    r_hand = _make_open_hand_3d(facing_viewer=True, side=1)
    l_hand = _make_open_hand_3d(facing_viewer=True, side=-1)

    for t in range(T):
        wave_x = 0.18 * math.sin(2.0 * math.pi * t / max(1, T - 1))
        pose_3d[t, 0] = [0.0, 0.72, 0.12]
        pose_3d[t, 7] = [-0.24, 0.70, 0.0]
        pose_3d[t, 8] = [0.24, 0.70, 0.0]
        pose_3d[t, 11] = [-0.50, 0.0, 0.0]
        pose_3d[t, 12] = [0.50, 0.0, 0.0]
        pose_3d[t, 13] = [-0.68, -0.34, 0.14]
        pose_3d[t, 14] = [0.68, -0.34, 0.14]
        pose_3d[t, 15] = [-0.72 - wave_x, 0.14, 0.38]
        pose_3d[t, 16] = [0.72 + wave_x, 0.14, 0.38]
        rh_3d[t] = r_hand + pose_3d[t, 16]
        hp[t, 1] = True
        if two_handed:
            lh_3d[t] = l_hand + pose_3d[t, 15]
            hp[t, 0] = True
        nmm[t, 9] = 0.45
        nmm[t, 10] = 0.45

    return {
        "pose_3d": pose_3d,
        "left_hand_3d": lh_3d,
        "right_hand_3d": rh_3d,
        "nmm_frames": nmm,
        "hand_present": hp,
        "duration_sec": 1.6,
    }


def test_forward_kinematics_slerp_euler_and_palm_plus_z():
    # Rest pose palm faces +Z and rest bone points -Y
    fk = arm_fk_unclamped(
        {
            "shoulderQ": [0.0, 0.0, 0.0, 1.0],
            "elbowQ": [0.0, 0.0, 0.0, 1.0],
            "forearmTwistY": 0.0,
            "wristQ": [0.0, 0.0, 0.0, 1.0],
        }
    )
    assert np.allclose(fk["upper_dir"], REST_BONE_AXIS, atol=1e-6)
    assert np.allclose(fk["forearm_dir"], REST_BONE_AXIS, atol=1e-6)
    assert np.allclose(fk["palm_normal"], REST_PALM_NORMAL, atol=1e-6)

    # Euler XYZ round-trip matches Three.js intrinsic XYZ
    for rx, ry, rz in [(-1.1, 0.35, -0.22), (-0.45, -0.60, 0.40), (-1.85, 0.0, 0.0)]:
        q = euler_xyz_to_quat(rx, ry, rz)
        ex, ey, ez = quat_to_euler_xyz(q)
        assert abs(ex - rx) < 1e-5
        assert abs(ey - ry) < 1e-5
        assert abs(ez - rz) < 1e-5

    # SLERP shortest-arc when q1 is in opposite hemisphere (-q1)
    q0 = quat_from_axis_angle([1.0, 0.0, 0.0], -0.4)
    q1 = quat_from_axis_angle([1.0, 0.0, 0.0], -1.0)
    q_mid_pos = quat_slerp(q0, q1, 0.5)
    q_mid_neg = quat_slerp(q0, -q1, 0.5)
    assert abs(float(np.dot(q_mid_pos, q_mid_neg))) > 0.99999
    ex_mid, _, _ = quat_to_euler_xyz(q_mid_pos)
    assert abs(ex_mid - (-0.7)) < 1e-4


def test_enforce_arm_constraints_fk_prevents_cua_ai_wrist_clip():
    # Exact regression frame from cua_ai:kf[5] where yawed shoulder + deeply flexed elbow previously dipped z < 0.12
    cua_ai_kf5 = {
        "shoulderQ": [0.096, 0.587, 0.271, 0.757],
        "elbowQ": [-0.913, 0.0, 0.0, 0.408],
        "forearmTwistY": 0.0,
        "wristQ": [0.0, 0.0, 0.0, 1.0],
        "fingers": [0.25, 0.25, 0.25, 0.25, 0.25],
    }
    fk = enforce_arm_constraints_fk(cua_ai_kf5, side=1)
    assert fk["torso_clipped"] is False
    assert float(fk["wrist_world"][2]) >= 0.12
    assert fk["elbow_z"] == 0.0


def test_compile_and_q6_roundtrip_fidelity_exceeds_90_percent():
    win = _make_synthetic_wave_window(T=20, two_handed=True)
    clip, g4, q6 = compile_verified_window_to_robot_clip(
        pose_key="chao_ban",
        slug="xin_chao_test",
        label_vi="Xin chào",
        source_video_id="synthetic_wave_01",
        window_data=win,
        quality_score=0.96,
        num_keyframes=10,
    )

    assert g4["passed"] is True
    assert g4["nan_violations"] == 0
    assert g4["rom_violations"] == 0
    assert g4["elbow_z_violations"] == 0
    assert g4["wrist_clip_violations"] == 0

    assert q6["passed_q6_90pct"] is True
    assert q6["overall_fidelity_pct"] >= 92.0
    assert q6["angle_fidelity_pct"] >= 92.0
    assert q6["position_fidelity_pct"] >= 92.0
    assert q6["finger_fidelity_pct"] is not None and q6["finger_fidelity_pct"] >= 95.0
    assert q6["hemisphere_flips"] == 0

    # SLERP interpolation produces finite unit quaternions at arbitrary phase u
    mid = sample_clip_slerp(clip, 0.37)
    assert mid is not None and mid["rightArm"] is not None and mid["leftArm"] is not None
    assert abs(float(np.linalg.norm(mid["rightArm"]["shoulderQ"])) - 1.0) < 1e-4


def test_hemisphere_continuity_and_adversarial_q6_gate4_rejection():
    win = _make_synthetic_wave_window(T=16, two_handed=False)
    clip, _, _ = compile_verified_window_to_robot_clip(
        pose_key="chao_ban",
        slug="xin_chao_flip",
        label_vi="Xin chào",
        source_video_id="synthetic_flip",
        window_data=win,
        num_keyframes=8,
    )

    # Deliberately flip sign of keyframe[3] shoulderQ (represents same 3D rotation, opposite hemisphere)
    orig_q3 = list(clip["keyframes"][3]["rightArm"]["shoulderQ"])
    clip["keyframes"][3]["rightArm"]["shoulderQ"] = [-v for v in orig_q3]
    fixed_clip, flips_fixed = enforce_quaternion_hemisphere_continuity(clip)
    assert flips_fixed >= 1
    q6_after = evaluate_clip_roundtrip_q6("xin_chao_flip", fixed_clip, win)
    assert q6_after["hemisphere_flips"] == 0
    assert q6_after["passed_q6_90pct"] is True

    # Adversarial corrupted clip: inverted quaternions must FAIL Q6 (< 90%)
    corrupted = json.loads(json.dumps(fixed_clip))
    for kf in corrupted["keyframes"]:
        kf["rightArm"]["shoulderQ"] = [0.0, 0.0, 0.707, 0.707]
        kf["rightArm"]["elbowQ"] = [-0.2, 0.0, 0.0, 0.98]
        kf["rightArm"]["fingers"] = [1.0, 1.0, 1.0, 1.0, 1.0]
    q6_bad = evaluate_clip_roundtrip_q6("corrupted", corrupted, win)
    assert q6_bad["passed_q6_90pct"] is False
    assert q6_bad["overall_fidelity_pct"] < 85.0

    # Adversarial Gate 4 check: NaN + elbow.z violation must be flagged
    bad_g4_clip = json.loads(json.dumps(fixed_clip))
    bad_g4_clip["keyframes"][1]["rightArm"]["shoulderQ"][0] = float("nan")
    bad_g4_clip["keyframes"][2]["rightArm"]["elbowQ"] = [0.0, 0.0, 0.5, 0.866]
    g4_bad = validate_motion_clip_gate4("bad_g4", bad_g4_clip)
    assert g4_bad["passed"] is False
    assert g4_bad["nan_violations"] >= 1
    assert g4_bad["elbow_z_violations"] >= 1


def test_compile_accepts_11_joint_pose_upper_3d_schema():
    win = _make_synthetic_wave_window(T=14, two_handed=False)
    mapping = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24]
    pose_upper = win["pose_3d"][:, mapping, :]
    win_upper = {
        "pose_upper_3d": pose_upper,
        "left_hand_3d": win["left_hand_3d"],
        "right_hand_3d": win["right_hand_3d"],
        "face_nmm": win["nmm_frames"][:, :10],
        "duration_sec": 1.4,
    }
    clip, g4, q6 = compile_verified_window_to_robot_clip(
        pose_key="chao_ban",
        slug="upper_pose_test",
        label_vi="Xin chào",
        source_video_id="shard_upper_01",
        window_data=win_upper,
        num_keyframes=8,
    )
    assert len(clip["keyframes"]) == 8
    assert g4["passed"] is True
    assert q6["passed_q6_90pct"] is True


def test_public_motion_library_passes_full_gate4_zero_violations():
    ml_path = ROOT / "public/models/vsl_robot_motion_library.json"
    motion_lib = json.loads(ml_path.read_text(encoding="utf-8"))
    g4 = validate_motion_library_gate4(motion_lib)
    assert g4["total_signs"] >= 379
    assert g4["nan_violations"] == 0
    assert g4["unit_norm_violations"] == 0
    assert g4["rom_violations"] == 0
    assert g4["elbow_z_violations"] == 0
    assert g4["wrist_clip_violations"] == 0
    assert g4["palm_z_rest_ok"] is True
    assert g4["passed"] is True


def test_s07_pipeline_end_to_end_with_verified_dir_preserves_invariants(tmp_path: Path):
    # Copy lightweight mock library + templates + seed into tmp_path and inject a pipeline_verified .npz
    win = _make_synthetic_wave_window(T=18, two_handed=False)
    verified_dir = tmp_path / "verified"
    verified_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        verified_dir / "xin_chao_verified.npz",
        pose_3d=win["pose_3d"],
        left_hand_3d=win["left_hand_3d"],
        right_hand_3d=win["right_hand_3d"],
        nmm_frames=win["nmm_frames"],
        hand_present=win["hand_present"],
        timestamps_sec=np.linspace(0.0, 1.5, 18, dtype=np.float32),
        label=np.array("mua_xuan"),
        youtube_id=np.array("yt_verified_01"),
    )

    ml_copy = tmp_path / "vsl_robot_motion_library.json"
    lt_copy = tmp_path / "lesson_templates.json"
    seed_copy = tmp_path / "web_curriculum_db_seed.json"
    report_out = tmp_path / "q6_report.json"

    ml_copy.write_text((ROOT / "public/models/vsl_robot_motion_library.json").read_text(encoding="utf-8"), encoding="utf-8")
    lt_copy.write_text((ROOT / "public/models/lesson_templates.json").read_text(encoding="utf-8"), encoding="utf-8")
    seed_copy.write_text((ROOT / "data/processed/web_curriculum_db_seed.json").read_text(encoding="utf-8"), encoding="utf-8")

    report = run_s07_robot_compile_pipeline(
        motion_lib_path=ml_copy,
        templates_path=lt_copy,
        web_seed_path=seed_copy,
        verified_dir=verified_dir,
        interim_3d_dir=tmp_path / "no_interim",
        captions_json=tmp_path / "no_caps.json",
        corpus_lessons_js=tmp_path / "no_lessons.js",
        yt_3d_dir=tmp_path / "no_yt",
        report_out=report_out,
        write_artifacts=True,
    )

    assert report_out.exists()
    assert report["gate4"]["passed"] is True
    assert report["q6_roundtrip"]["summary"]["passed"] is True
    assert report["q6_roundtrip"]["summary"]["mean_overall_fidelity_pct"] >= 90.0
    assert report["artifacts"]["motion_library_signs_total"] == 379
    assert report["artifacts"]["motion_library_valid_slugs"] == 321
    assert report["artifacts"]["motion_library_legacy_aliases"] == 58
    assert report["artifacts"]["upgraded_clips_from_verified"] == 1
    assert report["artifacts"]["upgraded_templates_from_verified"] == 1
    assert report["artifacts"]["web_curriculum_core_lessons"] == 24
    assert report["artifacts"]["web_curriculum_with_templates"] == 24
    assert report["overall_passed"] is True


def test_auditor_verified_observer_162_contract_compiles_with_q6_and_gate4(tmp_path: Path):
    """Verify direct alignment with @auditor's verified_train.npz Observer-162 + verified_metadata.json contract."""
    from src.khkt_signcam.data.landmark_extractor.feature_encoders import build_frame_vectors

    T = 35
    seq_162 = np.zeros((T, 162), dtype=np.float32)
    nmm_16 = np.zeros((T, 16), dtype=np.float32)
    # Build anatomically valid open right hand in MediaPipe image coordinates (X_img=-X_three, Y_img=-Y_three, Z_img=-Z_three)
    hand_three = _make_open_hand_3d(facing_viewer=True, side=1)
    hand_img_rel = (-hand_three * 0.45).astype(np.float64)
    for t in range(T):
        wx = 0.35 + 0.04 * math.sin(2.0 * math.pi * t / (T - 1))
        pose = [[0.5, 0.25, 0.0, 1.0]] * 33
        pose[11] = [0.62, 0.38, 0.0, 1.0]
        pose[12] = [0.38, 0.38, 0.0, 1.0]
        pose[13] = [0.66, 0.56, -0.05, 1.0]
        pose[14] = [0.32, 0.56, -0.05, 1.0]
        pose[15] = [0.64, 0.72, -0.10, 1.0]
        pose[16] = [wx, 0.52, -0.14, 1.0]
        wrist_pt = np.array([wx, 0.52, -0.14], dtype=np.float64)
        rhand = (hand_img_rel + wrist_pt[None, :]).tolist()
        v162, v16 = build_frame_vectors(pose, None, rhand, {"mouthSmileLeft": 0.4, "mouthSmileRight": 0.4})
        seq_162[t] = v162
        nmm_16[t] = v16

    verified_dir = tmp_path / "verified"
    verified_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        verified_dir / "verified_train.npz",
        sequences=seq_162[None, ...],
        nmm_sequences=nmm_16[None, ...],
        labels=np.array([0], dtype=np.int64),
        label_names=np.array(["gia_dinh"]),
        video_ids=np.array(["vid_auditor_01"]),
        signer_ids=np.array(["signer_01"]),
        hand_fidelity_scores=np.array([0.96], dtype=np.float32),
    )
    (verified_dir / "verified_metadata.json").write_text(
        json.dumps({"classes": {"0": {"label": "gia_dinh"}}}),
        encoding="utf-8",
    )

    ml_copy = tmp_path / "vsl_robot_motion_library.json"
    lt_copy = tmp_path / "lesson_templates.json"
    seed_copy = tmp_path / "web_curriculum_db_seed.json"
    report_out = tmp_path / "q6_auditor_contract.json"
    ml_copy.write_text((ROOT / "public/models/vsl_robot_motion_library.json").read_text(encoding="utf-8"), encoding="utf-8")
    lt_copy.write_text((ROOT / "public/models/lesson_templates.json").read_text(encoding="utf-8"), encoding="utf-8")
    seed_copy.write_text((ROOT / "data/processed/web_curriculum_db_seed.json").read_text(encoding="utf-8"), encoding="utf-8")

    report = run_s07_robot_compile_pipeline(
        motion_lib_path=ml_copy,
        templates_path=lt_copy,
        web_seed_path=seed_copy,
        verified_dir=verified_dir,
        interim_3d_dir=tmp_path / "no_interim",
        captions_json=tmp_path / "no_caps.json",
        corpus_lessons_js=tmp_path / "no_lessons.js",
        yt_3d_dir=tmp_path / "no_yt",
        report_out=report_out,
        write_artifacts=True,
    )
    assert report["artifacts"]["upgraded_clips_from_verified"] == 1
    assert report["gate4"]["passed"] is True
    assert report["q6_roundtrip"]["summary"]["passed"] is True
    assert report["q6_roundtrip"]["summary"]["mean_overall_fidelity_pct"] >= 90.0


def test_public_robot_artifacts_have_zero_blind_holdout_leakage():
    blind_path = ROOT / "data/pipeline/backtest_blind/blind_holdout_ids.json"
    if not blind_path.exists():
        pytest.skip("blind_holdout_ids.json not present")
    from src.khkt_signcam.pipeline.s07_robot_compile.robot_compiler import (
        _is_blind_holdout_source,
        _load_blind_holdout_id_set,
    )

    blind_ids = _load_blind_holdout_id_set(blind_path)
    assert len(blind_ids) >= 5
    ml = json.loads((ROOT / "public/models/vsl_robot_motion_library.json").read_text(encoding="utf-8"))
    lt = json.loads((ROOT / "public/models/lesson_templates.json").read_text(encoding="utf-8"))
    assert all(not _is_blind_holdout_source(str(c.get("sourceVideoId") or ""), blind_ids) for c in ml["signs"].values())
    assert all(not _is_blind_holdout_source(str(c.get("sourceVideoId") or ""), blind_ids) for c in ml.get("sentences", {}).values())
    assert all(not _is_blind_holdout_source(str(t.get("sourceVideoId") or ""), blind_ids) for t in lt["templates"].values())


def test_track_b_whole_sentence_library_and_distinct_motion_variance():
    from src.khkt_signcam.pipeline.s07_robot_compile.lecture_parity_auditor import (
        audit_distinct_inter_sign_motion_variance,
    )

    ml_path = ROOT / "public/models/vsl_robot_motion_library.json"
    ml = json.loads(ml_path.read_text(encoding="utf-8"))
    assert ml_path.stat().st_size < 2_000_000
    assert isinstance(ml.get("sentences"), dict) and len(ml["sentences"]) >= 5
    # Verify curated whole-sentence aliases exist on everyday multi-word entries
    assert "bún đậu mắm tôm" in ml["signs"]["bun_dau"].get("phrases", [])
    assert "tôi tên là" in ml["signs"]["ten_ky_hieu_cua_toi_la"].get("phrases", [])

    # Verify Gate 4 passes across ALL signs + sentences combined
    g4 = validate_motion_library_gate4(
        {"signs": {**ml["signs"], **{f"sentence:{k}": v for k, v in ml["sentences"].items()}}}
    )
    assert g4["passed"] is True
    assert g4["nan_violations"] == 0
    assert g4["rom_violations"] == 0
    assert g4["wrist_clip_violations"] == 0

    # Verify distinct inter-sign motion variance (>= 95% distinct)
    var_audit = audit_distinct_inter_sign_motion_variance(ml["signs"], ml["sentences"])
    assert var_audit["passed"] is True
    assert var_audit["distinct_motion_rate_pct"] >= 95.0

    # Section D Q1: Verify 24/24 core lessons match their exact lecture video 1-to-1 with mean Q6 >= 95%
    seed = json.loads((ROOT / "data/processed/web_curriculum_db_seed.json").read_text(encoding="utf-8"))
    for lesson in seed["lessons"]:
        sk = lesson["sign_key"]
        expected_src = f"yt_{lesson['youtube_id']}"
        clip = ml["signs"].get(sk) or ml["sentences"].get(sk)
        assert clip is not None, f"Missing 1:1 clip for {lesson['id']} ({sk})"
        assert clip.get("sourceVideoId") == expected_src, (
            f"Lecture parity mismatch for {lesson['id']} ({sk}): got {clip.get('sourceVideoId')}, expected {expected_src}"
        )
    report = json.loads((ROOT / "data/pipeline/reports/q6_robot_kinematics_report.json").read_text(encoding="utf-8"))
    assert report["lecture_parity_1to1"]["parity_1to1_verified_count"] == 24
    assert report["lecture_parity_1to1"]["mean_core_lecture_q6_pct"] >= 95.0
