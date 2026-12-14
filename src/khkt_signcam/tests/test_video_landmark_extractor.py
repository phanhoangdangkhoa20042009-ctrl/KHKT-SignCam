from pathlib import Path

import numpy as np
import pytest

from src.khkt_signcam.data.download_real_vsl import convert_frame_1605_to_162
from src.khkt_signcam.data.video_landmark_extractor import (
    FEATURE_DIM,
    NMM_DIM,
    TIME_STEPS,
    VideoSampleRecord,
    assign_hands_by_pose_proximity,
    assign_video_splits,
    build_frame_vectors,
    check_gate3_window_quality,
    detect_active_sign_windows,
    extract_active_segments_from_video_file,
    extract_dual_from_video_file,
    extract_hand_69,
    extract_observer_arm_features,
    normalize_3d_landmarks_chest_frame,
    resample_sequence,
    save_dual_npz,
    save_extracted_npz,
    segment_active_sign_windows,
    smooth_3d_sequence,
)
from src.khkt_signcam.ml.datasets.vsl_dataset import VSLDataset


def _dummy_hand(offset_x: float = 0.5, spread: float = 0.01):
    pts = []
    for i in range(21):
        pts.append([
            offset_x + (i % 5) * spread,
            0.5 + (i // 5) * spread + (0.04 if i == 9 else 0.0),
            -0.01 * (i % 4),
        ])
    # Ensure wrist [0] -> middle_mcp [9] is non-trivial
    pts[9] = [offset_x + 0.02, 0.42, -0.02]
    return pts


def _dummy_pose():
    pts = [[0.5, 0.3, 0.0] for _ in range(33)]
    pts[11] = [0.35, 0.35, 0.0]
    pts[12] = [0.65, 0.35, 0.0]
    pts[13] = [0.30, 0.50, -0.05]
    pts[14] = [0.70, 0.50, -0.05]
    pts[15] = [0.32, 0.42, -0.12]
    pts[16] = [0.68, 0.42, -0.12]
    return pts


def _make_canonical_hand_frame(
    wrist_rel_x: float = 0.0,
    left: bool = False,
    tip_scale: float = 1.0,
    arm_wrist_xy: tuple[float, float] = (0.0, 0.0),
) -> np.ndarray:
    vec = np.zeros(FEATURE_DIM, dtype=np.float32)
    if left:
        vec[0] = 1.0
        vec[5], vec[6] = arm_wrist_xy
        base = 20
        pres_idx = 88
    else:
        vec[10] = 1.0
        vec[15], vec[16] = arm_wrist_xy
        base = 89
        pres_idx = 157

    # Normalized landmark 1..20 (landmark 0 stays [0, 0, 0])
    for i in range(1, 21):
        vec[base + i * 3] = wrist_rel_x + 0.02 * i
        vec[base + i * 3 + 1] = 0.05 * i
        vec[base + i * 3 + 2] = -0.01 * i
    # 5 fingertip distances at local [63:68]
    vec[base + 63 : base + 68] = np.array([0.8, 1.1, 1.2, 1.1, 0.9], dtype=np.float32) * tip_scale
    vec[pres_idx] = 1.0
    return vec


def test_build_frame_vectors_shape_and_zero_nan():
    v162, v16 = build_frame_vectors(
        _dummy_pose(),
        _dummy_hand(0.3),
        _dummy_hand(0.65),
        {"browInnerUp": 0.75, "jawOpen": 0.4},
    )
    assert v162.shape == (FEATURE_DIM,)
    assert v16.shape == (NMM_DIM,)
    assert np.isfinite(v162).all()
    assert np.isfinite(v16).all()
    assert abs(float(v16[0]) - 0.75) < 1e-5
    assert float(v162[0]) == 1.0   # left arm present
    assert float(v162[10]) == 1.0  # right arm present
    assert float(v162[88]) == 1.0  # left hand presence at canonical index 88
    assert float(v162[157]) == 1.0 # right hand presence at canonical index 157
    assert np.allclose(v162[20:23], [0.0, 0.0, 0.0], atol=1e-6)
    assert np.allclose(v162[89:92], [0.0, 0.0, 0.0], atol=1e-6)


def test_canonical_162_parity_with_download_real_vsl():
    pose = _dummy_pose()
    lh = _dummy_hand(0.28, spread=0.012)
    rh = _dummy_hand(0.66, spread=0.014)

    # Case 1: Two hands + pose
    raw_1605 = np.zeros(1605, dtype=np.float32)
    raw_1605[0:75] = np.asarray(pose[:25], dtype=np.float32).reshape(-1)
    raw_1605[1479:1542] = np.asarray(lh, dtype=np.float32).reshape(-1)
    raw_1605[1542:1605] = np.asarray(rh, dtype=np.float32).reshape(-1)
    ref_two = np.asarray(convert_frame_1605_to_162(raw_1605), dtype=np.float32)
    got_two, _ = build_frame_vectors(pose, lh, rh)
    assert np.allclose(got_two, ref_two, atol=1e-5)

    # Case 2: Left hand only -> right hand [89:158] == 0, inter-hand [158:162] == 0
    raw_one = raw_1605.copy()
    raw_one[1542:1605] = 0.0
    ref_one = np.asarray(convert_frame_1605_to_162(raw_one), dtype=np.float32)
    got_one, _ = build_frame_vectors(pose, lh, None)
    assert np.allclose(got_one, ref_one, atol=1e-5)
    assert np.all(got_one[89:158] == 0.0)
    assert np.all(got_one[158:162] == 0.0)

    # Case 3: Missing pose and hands -> all zeros
    got_empty, got_nmm_empty = build_frame_vectors(None, None, None, None)
    assert np.all(got_empty == 0.0)
    assert np.all(got_nmm_empty == 0.0)


def test_zero_nan_inf_and_degenerate_inputs():
    # Degenerate collapsed hand (wrist == middle_mcp -> palm_scale == 0 -> fallback 0.1)
    collapsed_hand = [[0.5, 0.5, -0.1] for _ in range(21)]
    collapsed_hand[8] = [0.6, 0.5, -0.1]
    vec_69 = extract_hand_69(collapsed_hand)
    assert len(vec_69) == 69
    assert vec_69[68] == 1.0
    assert np.isfinite(vec_69).all()
    assert abs(vec_69[8 * 3] - 1.0) < 1e-5  # (0.6 - 0.5) / 0.1 == 1.0

    # All-zero hand treated as missing
    assert extract_hand_69([[0.0, 0.0, 0.0] for _ in range(21)]) == [0.0] * 69

    # Low visibility wrist in arm features -> [0.0] * 10
    assert extract_observer_arm_features([0.3, 0.3, 0.0, 0.9], [0.3, 0.4, 0.0, 0.9], [0.3, 0.5, 0.0, 0.1]) == [0.0] * 10

    # NaN / Inf in pose, hands, and blendshapes
    bad_pose = _dummy_pose()
    bad_pose[15] = [float("nan"), float("inf"), -0.1]
    bad_hand = _dummy_hand(0.4)
    bad_hand[5] = [float("-inf"), 0.5, float("nan")]
    v162, v16 = build_frame_vectors(
        bad_pose,
        bad_hand,
        _dummy_hand(0.6),
        {"browInnerUp": float("nan"), "jawOpen": float("inf")},
    )
    assert np.isfinite(v162).all()
    assert np.isfinite(v16).all()
    assert float(v162[88]) == 0.0  # bad left hand rejected safely
    assert float(v162[157]) == 1.0

    # Resample T=1 with NaN/Inf
    seq_t1 = np.full((1, FEATURE_DIM), float("nan"), dtype=np.float32)
    seq_t1[0, 157] = 1.0
    res = resample_sequence(seq_t1, TIME_STEPS)
    assert res.shape == (TIME_STEPS, FEATURE_DIM)
    assert np.isfinite(res).all()

    # NaN/Inf in detect_active_sign_windows and segment_active_sign_windows
    seq = np.stack([_make_canonical_hand_frame(arm_wrist_xy=(0.05 * t, 0.1)) for t in range(20)])
    seq[5, 15] = float("nan")
    seq[6, 95] = float("inf")
    nmm = np.full((20, NMM_DIM), float("nan"), dtype=np.float32)
    segs = segment_active_sign_windows(seq, nmm, min_frames=8, motion_threshold=0.005)
    assert len(segs) >= 1
    for _s, _e, s162, s16 in segs:
        assert np.isfinite(s162).all()
        assert s16 is not None and np.isfinite(s16).all()


def test_assign_video_splits_zero_data_leakage(tmp_path):
    records = []
    for vid_idx in range(30):
        vid = f"video_{vid_idx:03d}"
        signer = f"signer_{vid_idx % 10:02d}"
        # Nhiều đoạn cắt từ cùng 1 video phải rơi vào đúng 1 split duy nhất
        for _seg in range(3):
            f162 = np.random.randn(24, FEATURE_DIM).astype(np.float32)
            f16 = np.random.rand(24, NMM_DIM).astype(np.float32)
            records.append(
                VideoSampleRecord(
                    video_id=vid,
                    signer_id=signer,
                    label=f"word_{vid_idx % 5}",
                    frames=f162,
                    nmm_frames=f16,
                )
            )

    split_records = assign_video_splits(records, val_ratio=0.15, test_ratio=0.15)
    by_video = {}
    by_signer = {}
    split_videos = {"train": set(), "val": set(), "test": set()}
    split_signers = {"train": set(), "val": set(), "test": set()}
    for r in split_records:
        by_video.setdefault(r.video_id, set()).add(r.split)
        by_signer.setdefault(r.signer_id, set()).add(r.split)
        split_videos[r.split].add(r.video_id)
        split_signers[r.split].add(r.signer_id)

    # Mỗi video và mỗi signer chỉ thuộc đúng 1 split
    assert all(len(s) == 1 for s in by_video.values())
    assert all(len(s) == 1 for s in by_signer.values())
    assert split_videos["train"].isdisjoint(split_videos["val"])
    assert split_videos["train"].isdisjoint(split_videos["test"])
    assert split_videos["val"].isdisjoint(split_videos["test"])
    assert split_signers["train"].isdisjoint(split_signers["val"])
    assert split_signers["train"].isdisjoint(split_signers["test"])
    assert split_signers["val"].isdisjoint(split_signers["test"])

    saved = save_extracted_npz(split_records, tmp_path)
    assert "train" in saved and "val" in saved and "test" in saved
    tr = np.load(saved["train"])
    va = np.load(saved["val"])
    te = np.load(saved["test"])
    assert tr["sequences"].shape[1:] == (TIME_STEPS, FEATURE_DIM)
    assert tr["nmm_sequences"].shape[1:] == (TIME_STEPS, NMM_DIM)
    assert np.issubdtype(tr["labels"].dtype, np.integer)
    assert "label_names" in tr
    assert set(tr["video_ids"].tolist()).isdisjoint(set(te["video_ids"].tolist()))
    assert set(tr["signer_ids"].tolist()).isdisjoint(set(te["signer_ids"].tolist()))
    assert set(tr["signer_ids"].tolist()).isdisjoint(set(va["signer_ids"].tolist()))
    assert set(va["signer_ids"].tolist()).isdisjoint(set(te["signer_ids"].tolist()))

    # Compatible with VSLDataset
    ds = VSLDataset(str(saved["train"]))
    assert len(ds) == len(tr["labels"])


def test_assign_video_splits_single_signer_and_invalid_ids():
    single_signer_recs = [
        VideoSampleRecord(
            video_id=f"vid_{i}",
            signer_id="only_signer",
            label="word_0",
            frames=np.zeros((10, FEATURE_DIM), dtype=np.float32),
            nmm_frames=np.zeros((10, NMM_DIM), dtype=np.float32),
        )
        for i in range(5)
    ]
    out = assign_video_splits(single_signer_recs)
    assert {r.split for r in out} == {"train"}

    with pytest.raises(ValueError):
        assign_video_splits(single_signer_recs, require_all_splits=True)

    with pytest.raises(ValueError):
        assign_video_splits([
            VideoSampleRecord(
                video_id="vid_0",
                signer_id="  ",
                label="word_0",
                frames=np.zeros((10, FEATURE_DIM), dtype=np.float32),
                nmm_frames=np.zeros((10, NMM_DIM), dtype=np.float32),
            )
        ])


def test_detect_active_sign_windows_splits_two_signs_and_bridges_short_gap():
    T = 80
    seq = np.zeros((T, FEATURE_DIM), dtype=np.float32)
    nmm = np.zeros((T, NMM_DIM), dtype=np.float32)

    # Cửa sổ 1: frames 10..25 có tay phải chuyển động (có 2 frame nghỉ ở 17..18)
    for t in range(10, 25):
        arm_xy = (0.05 * (16 if t in (17, 18) else t), 0.1)
        seq[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=arm_xy)

    # Nhiễu ngắn 3 frame ở 38..41 (< min_frames=8) -> phải bị bỏ qua
    for t in range(38, 41):
        seq[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.08 * t, 0.2))

    # Cửa sổ 2: frames 55..70 có tay trái chuyển động
    for t in range(55, 70):
        seq[t] = _make_canonical_hand_frame(left=True, arm_wrist_xy=(0.05 * t, 0.2))

    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=4, motion_threshold=0.005, padding_frames=2)
    assert len(windows) == 2
    assert windows[0][0] <= 11 and windows[0][1] >= 24
    assert windows[1][0] <= 56 and windows[1][1] >= 69

    segments = segment_active_sign_windows(seq, nmm, min_frames=8, max_gap_frames=4, motion_threshold=0.005, padding_frames=2)
    assert len(segments) == 2
    for s, e, seg_162, seg_16 in segments:
        assert seg_162.shape == (e - s, FEATURE_DIM)
        assert seg_16 is not None and seg_16.shape == (e - s, NMM_DIM)


def test_detect_active_sign_windows_multi_window_flicker_and_stationary_fallback():
    # 1) 3 distinct signs separated by pauses + drop-in/drop-out flicker frames that shouldn't spike
    T = 130
    seq = np.zeros((T, FEATURE_DIM), dtype=np.float32)

    for t in range(8, 24):
        seq[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.04 * t, 0.1))

    # Single-frame static hand flicker at t=33 (drop-in then drop-out) -> must NOT trigger active window
    seq[33] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.1, 0.1))

    for t in range(44, 62):
        seq[t] = _make_canonical_hand_frame(left=True, arm_wrist_xy=(0.04 * t, 0.15))

    for t in range(82, 102):
        seq[t] = _make_canonical_hand_frame(left=False, tip_scale=0.5 + 0.08 * (t - 82))

    windows = detect_active_sign_windows(seq, min_frames=8, max_gap_frames=4, motion_threshold=0.008, padding_frames=2)
    assert len(windows) == 3
    for i in range(len(windows) - 1):
        assert windows[i][1] <= windows[i + 1][0]

    # 2) Padding clamping: two windows separated by 6 frames (> max_gap_frames=4) with padding=4 must stay separate
    seq_sep = np.zeros((50, FEATURE_DIM), dtype=np.float32)
    for t in range(5, 16):
        seq_sep[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.04 * t, 0.1))
    for t in range(23, 35):
        seq_sep[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.04 * t, 0.2))
    sep_windows = detect_active_sign_windows(seq_sep, min_frames=8, max_gap_frames=4, motion_threshold=0.008, padding_frames=5)
    assert len(sep_windows) == 2
    assert sep_windows[0][1] <= sep_windows[1][0]

    # 3) Stationary multi-span fallback: 2 distinct static hand spans >= min_frames -> returns BOTH spans
    seq_static = np.zeros((60, FEATURE_DIM), dtype=np.float32)
    for t in range(5, 17):
        seq_static[t] = _make_canonical_hand_frame(left=False, arm_wrist_xy=(0.2, 0.2))
    for t in range(30, 44):
        seq_static[t] = _make_canonical_hand_frame(left=True, arm_wrist_xy=(0.3, 0.2))
    static_windows = detect_active_sign_windows(seq_static, min_frames=8, max_gap_frames=4, motion_threshold=0.05, padding_frames=1)
    assert len(static_windows) == 2


def test_detect_active_sign_windows_on_canonical_real_vsl_npz():
    npz_path = Path("data/processed/real_vsl_train.npz")
    if not npz_path.exists():
        pytest.skip("data/processed/real_vsl_train.npz not present")
    with np.load(npz_path) as data:
        seqs = data["sequences"]
    # Verify real canonical sequences yield active windows on at least one sample
    detected_counts = [len(detect_active_sign_windows(seqs[i], min_frames=6)) for i in range(min(20, len(seqs)))]
    assert any(c >= 1 for c in detected_counts)


def test_extract_active_segments_from_real_video_smoke():
    clip_path = Path("data/raw/online_vsl/khong_quen/D0109N.mp4")
    models_dir = Path("public/models")
    if not clip_path.exists() or not (models_dir / "hand_landmarker.task").exists():
        pytest.skip("Local sample clip D0109N.mp4 or MediaPipe models not present")
    pytest.importorskip("cv2")
    pytest.importorskip("mediapipe")

    records = extract_active_segments_from_video_file(
        video_path=clip_path,
        video_id="D0109N",
        signer_id="qipedc_N",
        label="khong_quen",
        models_dir=models_dir,
    )
    assert len(records) >= 1
    for rec in records:
        assert rec.video_id == "D0109N"
        assert rec.signer_id == "qipedc_N"
        assert rec.label == "khong_quen"
        assert rec.frames.ndim == 2 and rec.frames.shape[1] == FEATURE_DIM
        assert rec.nmm_frames.shape == (len(rec.frames), NMM_DIM)
        assert np.isfinite(rec.frames).all()
        assert np.isfinite(rec.nmm_frames).all()
        assert bool((rec.frames[:, 88] > 0.5).any() or (rec.frames[:, 157] > 0.5).any())


def test_detect_active_sign_windows_with_wrist_coords_and_zero_hand_fallback(monkeypatch, tmp_path):
    # Rigid hand without pose landmarks -> wrist_coords drives motion detection
    seq = np.stack([_make_canonical_hand_frame(left=False) for _ in range(30)])
    wrists = np.zeros((30, 2, 3), dtype=np.float32)
    for t in range(8, 22):
        wrists[t, 1] = [0.2 + 0.04 * t, 0.5, 0.0]
    windows = detect_active_sign_windows(
        seq,
        min_frames=8,
        max_gap_frames=3,
        motion_threshold=0.015,
        padding_frames=1,
        wrist_coords=wrists,
    )
    assert len(windows) == 1
    assert windows[0][0] <= 9 and windows[0][1] >= 21

    # Zero-hand video returns [] when fallback_on_empty=False, and [raw] when True
    zero_raw = VideoSampleRecord(
        video_id="blank_vid",
        signer_id="s0",
        label="blank",
        frames=np.zeros((25, FEATURE_DIM), dtype=np.float32),
        nmm_frames=np.zeros((25, NMM_DIM), dtype=np.float32),
    )
    monkeypatch.setattr(
        "src.khkt_signcam.data.video_landmark_extractor.extract_from_video_file",
        lambda **kwargs: zero_raw,
    )
    assert extract_active_segments_from_video_file(tmp_path / "x.mp4", "blank_vid", "s0", "blank") == []
    fb = extract_active_segments_from_video_file(
        tmp_path / "x.mp4", "blank_vid", "s0", "blank", fallback_on_empty=True
    )
    assert len(fb) == 1


def test_detect_active_sign_windows_empty_or_idle():
    assert detect_active_sign_windows(np.zeros((0, FEATURE_DIM), dtype=np.float32)) == []
    assert detect_active_sign_windows(np.zeros((30, FEATURE_DIM), dtype=np.float32)) == []
    assert detect_active_sign_windows(np.zeros((30, 10), dtype=np.float32)) == []


def test_assign_hands_by_pose_proximity_fixes_youtube_mirror_swap():
    # Video YouTube chưa lật gương: người ký hiệu đối diện camera
    # Vai/cổ tay PHẢI giải phẫu (pose[16]) nằm ở bên TRÁI ảnh (x=0.32)
    # Vai/cổ tay TRÁI giải phẫu (pose[15]) nằm ở bên PHẢI ảnh (x=0.68)
    pose = [[0.5, 0.3, 0.0, 0.95] for _ in range(33)]
    pose[11] = [0.65, 0.35, 0.0, 0.95]  # L shoulder (right side of image)
    pose[12] = [0.35, 0.35, 0.0, 0.95]  # R shoulder (left side of image)
    pose[15] = [0.68, 0.45, -0.1, 0.95] # L wrist
    pose[16] = [0.32, 0.45, -0.1, 0.95] # R wrist

    hand_near_r_wrist = _dummy_hand(offset_x=0.31)
    hand_near_r_wrist[0] = [0.32, 0.46, 0.0]
    hand_near_l_wrist = _dummy_hand(offset_x=0.67)
    hand_near_l_wrist[0] = [0.68, 0.46, 0.0]

    # Case 1: 1 tay phải bị MediaPipe gán nhầm "Left" -> phải được sửa thành right_hand
    l_out, r_out = assign_hands_by_pose_proximity([(hand_near_r_wrist, "Left")], pose)
    assert l_out is None
    assert r_out is not None and abs(r_out[0][0] - 0.32) < 1e-6

    # Case 2: 2 tay đều bị MediaPipe đảo ngược nhãn -> ghép đúng 1-1 theo pose[15]/pose[16]
    l_out2, r_out2 = assign_hands_by_pose_proximity(
        [(hand_near_r_wrist, "Left"), (hand_near_l_wrist, "Right")],
        pose,
    )
    assert l_out2 is not None and abs(l_out2[0][0] - 0.68) < 1e-6
    assert r_out2 is not None and abs(r_out2[0][0] - 0.32) < 1e-6

    # Case 3: Không có Pose -> fallback an toàn về nhãn MediaPipe
    l_fb, r_fb = assign_hands_by_pose_proximity([(hand_near_r_wrist, "Left")], None)
    assert l_fb is not None and r_fb is None


def test_normalize_3d_landmarks_chest_frame_axes_and_invariance():
    # Unflipped signer: pose[12] (right shoulder) at x=0.35, pose[11] (left shoulder) at x=0.65 -> span=0.30
    pose = np.zeros((33, 3), dtype=np.float32)
    pose[0] = [0.50, 0.15, -0.05]   # nose above shoulders (smaller y_mp)
    pose[11] = [0.65, 0.35, 0.0]    # anatomical L shoulder
    pose[12] = [0.35, 0.35, 0.0]    # anatomical R shoulder
    pose[15] = [0.68, 0.45, -0.15]  # anatomical L wrist in front of chest (z_mp < 0)
    pose[16] = [0.32, 0.45, -0.15]  # anatomical R wrist in front of chest (z_mp < 0)

    lh = np.zeros((21, 3), dtype=np.float32)
    rh = np.zeros((21, 3), dtype=np.float32)
    rh[0] = [0.32, 0.45, 0.0]
    rh[9] = [0.32, 0.35, -0.02]

    p_n, lh_n, rh_n = normalize_3d_landmarks_chest_frame(pose, lh, rh)
    assert p_n.shape == (33, 3) and rh_n.shape == (21, 3)
    assert np.isfinite(p_n).all() and np.isfinite(rh_n).all()

    # Origin = shoulder midpoint -> (p_n[11] + p_n[12]) / 2 == [0, 0, 0]
    assert np.allclose(0.5 * (p_n[11] + p_n[12]), [0.0, 0.0, 0.0], atol=1e-5)
    # Signer's anatomical RIGHT shoulder maps to +X (viewer-mirrored rightArm)
    assert p_n[12, 0] > 0.49 and p_n[11, 0] < -0.49
    # Head above shoulders maps to +Y
    assert p_n[0, 1] > 0.5
    # Wrist in front of chest (z_mp < 0) maps to +Z
    assert p_n[16, 2] > 0.4 and rh_n[0, 2] > 0.4
    # Missing left hand stays zero
    assert np.allclose(lh_n, 0.0)

    # Minimum shoulder span clamp >= 0.15
    tiny_pose = pose.copy()
    tiny_pose[11] = [0.51, 0.35, 0.0]
    tiny_pose[12] = [0.49, 0.35, 0.0]
    p_tiny, _, _ = normalize_3d_landmarks_chest_frame(tiny_pose, lh, rh)
    assert abs(float(p_tiny[12, 0]) - (0.01 / 0.15)) < 1e-4


def test_smooth_3d_sequence_gap_fill_and_jitter_reduction():
    T = 25
    t_axis = np.linspace(0.0, 1.0, T, dtype=np.float32)
    clean = np.stack([np.sin(2.0 * np.pi * t_axis), np.cos(2.0 * np.pi * t_axis), t_axis], axis=-1)[:, None, :]
    rng = np.random.default_rng(42)
    noisy = clean + rng.normal(0.0, 0.05, size=clean.shape).astype(np.float32)

    present = np.ones(T, dtype=bool)
    # Khoảng trống ngắn 2 frame (<= 3) phải được lấp tuyến tính
    present[6:8] = False
    noisy[6:8] = 0.0
    # Khoảng trống dài 5 frame (> 3) KHÔNG được bắc cầu
    present[14:19] = False
    noisy[14:19] = 0.0

    sm_sg = smooth_3d_sequence(noisy, present_mask=present, max_gap_frames=3, method="savgol", window_length=5, polyorder=2)
    sm_oe = smooth_3d_sequence(noisy, present_mask=present, max_gap_frames=3, method="one_euro", fps=10.0)

    assert sm_sg.shape == noisy.shape and np.isfinite(sm_sg).all()
    assert sm_oe.shape == noisy.shape and np.isfinite(sm_oe).all()
    # Short gap filled non-zero
    assert np.linalg.norm(sm_sg[6]) > 0.1 and np.linalg.norm(sm_sg[7]) > 0.1
    # Long gap remains strictly zero
    assert np.allclose(sm_sg[14:19], 0.0)
    assert np.allclose(sm_oe[14:19], 0.0)
    # Jitter reduced on valid segment [0..13]
    err_noisy = float(np.mean(np.abs(noisy[:13][present[:13]] - clean[:13][present[:13]])))
    err_sg = float(np.mean(np.abs(sm_sg[:13][present[:13]] - clean[:13][present[:13]])))
    assert err_sg < err_noisy


def test_check_gate3_window_quality_accepts_clean_and_rejects_bad():
    T = 16
    pose_3d = np.zeros((T, 33, 3), dtype=np.float32)
    pose_3d[:, 11] = [-0.5, 0.0, 0.0]
    pose_3d[:, 12] = [0.5, 0.0, 0.0]
    pose_3d[:, 13] = [-0.6, -0.5, 0.2]
    pose_3d[:, 14] = [0.6, -0.5, 0.2]
    pose_3d[:, 15] = [-0.4, -0.2, 0.5]
    pose_3d[:, 16] = [0.4, -0.2, 0.5]
    pose_vis = np.full((T, 33), 0.85, dtype=np.float32)
    hp = np.zeros((T, 2), dtype=bool)
    hp[:, 1] = True

    good = check_gate3_window_quality({"pose_3d": pose_3d, "pose_vis": pose_vis, "hand_present": hp})
    assert good["passed"] is True
    assert good["reasons"] == []
    assert good["quality_score"] > 0.6

    # Reject low hand ratio (< 0.35)
    hp_low = np.zeros((T, 2), dtype=bool)
    hp_low[:2, 1] = True
    bad_hand = check_gate3_window_quality({"pose_3d": pose_3d, "pose_vis": pose_vis, "hand_present": hp_low})
    assert bad_hand["passed"] is False
    assert any("low_hand_ratio" in r for r in bad_hand["reasons"])

    # Reject low pose vis (< 0.45)
    bad_vis = check_gate3_window_quality(
        {"pose_3d": pose_3d, "pose_vis": np.full((T, 33), 0.2, dtype=np.float32), "hand_present": hp}
    )
    assert bad_vis["passed"] is False
    assert any("low_pose_vis" in r for r in bad_vis["reasons"])

    # Reject teleport outlier jumps
    jumpy = pose_3d.copy()
    for t in range(0, T, 2):
        jumpy[t, 16] = [3.5, 2.5, 0.5]
    bad_jump = check_gate3_window_quality({"pose_3d": jumpy, "pose_vis": pose_vis, "hand_present": hp})
    assert bad_jump["passed"] is False
    assert any("high_outlier_ratio" in r for r in bad_jump["reasons"])

    # Reject NaN
    nan_pose = pose_3d.copy()
    nan_pose[3, 16, 0] = float("nan")
    bad_nan = check_gate3_window_quality({"pose_3d": nan_pose, "pose_vis": pose_vis, "hand_present": hp})
    assert bad_nan["passed"] is False
    assert "non_finite_values" in bad_nan["reasons"]


def test_extract_dual_from_video_file_real_smoke(tmp_path):
    clip_path = Path("data/raw/online_vsl/khong_quen/D0109N.mp4")
    models_dir = Path("public/models")
    if not clip_path.exists() or not (models_dir / "hand_landmarker.task").exists():
        pytest.skip("Local sample clip D0109N.mp4 or MediaPipe models not present")
    pytest.importorskip("cv2")
    pytest.importorskip("mediapipe")

    res = extract_dual_from_video_file(
        video_path=clip_path,
        video_id="D0109N",
        signer_id="qipedc_N",
        label="khong_quen",
        models_dir=models_dir,
        frame_stride=3,
    )
    T = res["extracted_frames"]
    assert T >= 5
    assert res["frames"].shape == (T, FEATURE_DIM)
    assert res["nmm_frames"].shape == (T, NMM_DIM)
    assert res["pose_3d"].shape == (T, 33, 3)
    assert res["left_hand_3d"].shape == (T, 21, 3)
    assert res["right_hand_3d"].shape == (T, 21, 3)
    assert res["pose_vis"].shape == (T, 33)
    assert res["hand_present"].shape == (T, 2)
    assert np.isfinite(res["frames"]).all()
    assert np.isfinite(res["pose_3d"]).all()
    assert np.isfinite(res["right_hand_3d"]).all()
    assert bool(res["hand_present"].any())

    out_npz = save_dual_npz(res, tmp_path / "D0109N.npz")
    assert out_npz.exists()
    with np.load(out_npz) as loaded:
        for k in ("frames", "nmm_frames", "pose_3d", "left_hand_3d", "right_hand_3d", "pose_vis", "hand_present"):
            assert k in loaded


