import math
from pathlib import Path

import numpy as np

from src.khkt_signcam.data.vsl_motion_library_builder import (
    ELBOW_X_MAX,
    ELBOW_X_MIN,
    FOREARM_TWIST_MAX,
    FOREARM_TWIST_MIN,
    WRIST_X_MAX,
    WRIST_X_MIN,
    WRIST_Z_MAX,
    WRIST_Z_MIN,
    compile_lesson_template_entry,
    compile_sign_motion_entry,
    compute_finger_curls_and_spread,
    compute_palm_normal,
    parse_corpus_lessons_mapping,
    quat_from_two_vectors,
    quat_rotate_vec,
    solve_arm_pose_3d,
)


def _make_open_hand_3d(facing_viewer: bool = True, side: int = 1) -> np.ndarray:
    """
    Tạo bàn tay mở thẳng (fingers hướng +Y) trong hệ Three.js viewer-mirrored.
    Khi `facing_viewer=True` với `side=+1` (rightArm):
    - ngón cái/trỏ ở mép trong (-X), ngón út ở mép ngoài (+X) -> palmNormal == (0, 0, +1)!
    """
    pts = np.zeros((21, 3), dtype=np.float32)
    pts[0] = [0.0, 0.0, 0.0]  # wrist
    # X sign for index -> pinky
    x_dir = -1.0 if (facing_viewer and side >= 0) or (not facing_viewer and side < 0) else 1.0
    # Thumb (1..4)
    pts[1] = [x_dir * 0.04, 0.02, 0.01]
    pts[2] = [x_dir * 0.07, 0.05, 0.015]
    pts[3] = [x_dir * 0.10, 0.08, 0.018]
    pts[4] = [x_dir * 0.12, 0.11, 0.02]
    # 4 straight fingers pointing +Y
    xs = [x_dir * 0.05, x_dir * 0.015, x_dir * -0.02, x_dir * -0.055]
    bases = [5, 9, 13, 17]
    for fx, b in zip(xs, bases):
        pts[b] = [fx, 0.10, 0.0]
        pts[b + 1] = [fx * 1.05, 0.15, 0.0]
        pts[b + 2] = [fx * 1.10, 0.19, 0.0]
        pts[b + 3] = [fx * 1.15, 0.23, 0.0]
    return pts


def _make_fist_hand_3d() -> np.ndarray:
    """Tạo bàn tay nắm chặt (các đốt gập mạnh về lòng bàn tay)."""
    pts = _make_open_hand_3d(facing_viewer=True, side=1)
    # Gập ngón cái ngang lòng bàn tay
    pts[3] = [0.02, 0.07, 0.04]
    pts[4] = [-0.03, 0.06, 0.05]
    # Gập 4 ngón: PIP ra trước (+Z), DIP & TIP quay ngược xuống (-Y) về sát cổ tay
    for b in (5, 9, 13, 17):
        mcp = pts[b]
        pts[b + 1] = [mcp[0], mcp[1] + 0.02, 0.045]
        pts[b + 2] = [mcp[0], mcp[1] - 0.02, 0.040]
        pts[b + 3] = [mcp[0], mcp[1] - 0.05, 0.015]
    return pts


def _quat_to_euler_xyz(q):
    """Chuyển quaternion [x, y, z, w] sang góc xoay trục X (cho elbow pure-X) & kiểm tra norm."""
    x, y, z, w = q
    norm = math.sqrt(x * x + y * y + z * z + w * w)
    # Roll (X), Pitch (Y), Yaw (Z) cho pure-X / XZ
    sinr_cosp = 2.0 * (w * x + y * z)
    cosr_cosp = 1.0 - 2.0 * (x * x + y * y)
    rx = math.atan2(sinr_cosp, cosr_cosp)
    sinp = max(-1.0, min(1.0, 2.0 * (w * y - z * x)))
    ry = math.asin(sinp)
    siny_cosp = 2.0 * (w * z + x * y)
    cosy_cosp = 1.0 - 2.0 * (y * y + z * z)
    rz = math.atan2(siny_cosp, cosy_cosp)
    return norm, rx, ry, rz


def test_quat_from_two_vectors_handles_antiparallel_and_identity():
    q_id = quat_from_two_vectors(np.array([0.0, -1.0, 0.0]), np.array([0.0, -1.0, 0.0]))
    assert np.allclose(q_id, [0.0, 0.0, 0.0, 1.0], atol=1e-6)

    q_anti = quat_from_two_vectors(np.array([0.0, -1.0, 0.0]), np.array([0.0, 1.0, 0.0]))
    assert np.isfinite(q_anti).all()
    assert abs(float(np.linalg.norm(q_anti)) - 1.0) < 1e-6
    rot = quat_rotate_vec(q_anti, np.array([0.0, -1.0, 0.0]))
    assert np.allclose(rot, [0.0, 1.0, 0.0], atol=1e-5)


def test_finger_curls_open_vs_fist_and_palm_normal():
    open_hand = _make_open_hand_3d(facing_viewer=True, side=1)
    curls_open, opp_open, spread_open = compute_finger_curls_and_spread(open_hand)
    assert len(curls_open) == 5
    assert all(0.0 <= c <= 0.25 for c in curls_open)
    assert 0.0 <= opp_open <= 1.0 and 0.0 <= spread_open <= 1.0

    fist_hand = _make_fist_hand_3d()
    curls_fist, _, _ = compute_finger_curls_and_spread(fist_hand)
    assert all(0.65 <= c <= 1.0 for c in curls_fist[1:])
    assert curls_fist[0] > curls_open[0]

    # Bàn tay phải vẫy chào hướng mặt vào camera -> palmNormal.z > 0.9
    n_front = compute_palm_normal(open_hand, side=1)
    assert abs(float(np.linalg.norm(n_front)) - 1.0) < 1e-5
    assert n_front[2] > 0.9

    # Quay ngược lưng bàn tay về camera -> palmNormal.z < -0.9
    back_hand = _make_open_hand_3d(facing_viewer=False, side=1)
    n_back = compute_palm_normal(back_hand, side=1)
    assert n_back[2] < -0.9


def test_solve_arm_pose_3d_enforces_biomechanical_rom_and_unit_quats():
    # Trường hợp 1: Cánh tay phải giơ chào (khuỷu gập, lòng bàn tay hướng +Z về phía người xem)
    sh = np.array([0.5, 0.0, 0.0])
    el = np.array([0.75, -0.35, 0.15])
    wr = np.array([0.80, 0.15, 0.35])
    hand = _make_open_hand_3d(facing_viewer=True, side=1) + wr

    arm = solve_arm_pose_3d(sh, el, wr, hand_3d=hand, side=1)
    for q_key in ("shoulderQ", "elbowQ", "wristQ"):
        q = arm[q_key]
        assert len(q) == 4 and all(math.isfinite(v) for v in q)
        norm = math.sqrt(sum(v * v for v in q))
        assert abs(norm - 1.0) < 1e-2

    # Elbow: pure X flexion, elbow.z == 0, elbow.x in [-2.30, -0.15]
    _, ex, ey, ez = _quat_to_euler_xyz(arm["elbowQ"])
    assert ELBOW_X_MIN - 0.02 <= ex <= ELBOW_X_MAX + 0.02
    assert abs(ey) < 1e-3 and abs(ez) < 1e-3

    # Forearm twist trong [-0.40, 3.14] và pronate mạnh để lòng bàn tay hướng +Z
    assert FOREARM_TWIST_MIN <= arm["forearmTwistY"] <= FOREARM_TWIST_MAX
    assert arm["forearmTwistY"] > 1.5

    # Wrist trong ROM
    _, wx, _, wz = _quat_to_euler_xyz(arm["wristQ"])
    assert WRIST_X_MIN - 0.05 <= wx <= WRIST_X_MAX + 0.05
    assert WRIST_Z_MIN - 0.05 <= wz <= WRIST_Z_MAX + 0.05

    # Fingers trong [0, 1]
    assert len(arm["fingers"]) == 5 and all(0.0 <= c <= 1.0 for c in arm["fingers"])
    assert 0.0 <= arm["thumbOpposition"] <= 1.0
    assert 0.0 <= arm["spread"] <= 1.0

    # Trường hợp 2: Tọa độ cực đoan / NaN -> vẫn nằm gọn trong ROM, ZERO NaN
    extreme_arm = solve_arm_pose_3d(
        np.array([0.5, 0.0, 0.0]),
        np.array([0.5, 1.0, -2.0]),
        np.array([0.5, -5.0, -5.0]),
        hand_3d=np.full((21, 3), float("nan")),
        side=-1,
    )
    for q_key in ("shoulderQ", "elbowQ", "wristQ"):
        q = extreme_arm[q_key]
        assert all(math.isfinite(v) for v in q)
        assert abs(math.sqrt(sum(v * v for v in q)) - 1.0) < 1e-2
    _, ex2, ey2, ez2 = _quat_to_euler_xyz(extreme_arm["elbowQ"])
    assert ELBOW_X_MIN - 0.02 <= ex2 <= ELBOW_X_MAX + 0.02
    assert abs(ey2) < 1e-3 and abs(ez2) < 1e-3


def test_compile_sign_motion_and_lesson_template_schemas():
    T = 18
    pose_3d = np.zeros((T, 33, 3), dtype=np.float32)
    lh_3d = np.zeros((T, 21, 3), dtype=np.float32)
    rh_3d = np.zeros((T, 21, 3), dtype=np.float32)
    nmm = np.zeros((T, 16), dtype=np.float32)
    hp = np.zeros((T, 2), dtype=bool)

    base_hand = _make_open_hand_3d(facing_viewer=True, side=1)
    for t in range(T):
        wave_x = 0.20 * math.sin(2.0 * math.pi * t / T)
        pose_3d[t, 0] = [0.0, 0.7, 0.1]
        pose_3d[t, 7] = [-0.25, 0.7, 0.0]
        pose_3d[t, 8] = [0.25, 0.7, 0.0]
        pose_3d[t, 11] = [-0.5, 0.0, 0.0]
        pose_3d[t, 12] = [0.5, 0.0, 0.0]
        pose_3d[t, 13] = [-0.6, -0.5, 0.1]
        pose_3d[t, 14] = [0.7, -0.3, 0.15]
        pose_3d[t, 15] = [-0.5, -0.7, 0.2]
        pose_3d[t, 16] = [0.75 + wave_x, 0.15, 0.4]
        rh_3d[t] = base_hand + pose_3d[t, 16]
        hp[t, 1] = True
        nmm[t, 0] = 0.35  # browInnerUp
        nmm[t, 9] = 0.50  # mouthSmileLeft
        nmm[t, 10] = 0.50

    win = {
        "pose_3d": pose_3d,
        "left_hand_3d": lh_3d,
        "right_hand_3d": rh_3d,
        "nmm_frames": nmm,
        "hand_present": hp,
        "duration_sec": 2.0,
    }

    motion = compile_sign_motion_entry(
        pose_key="chao_ban",
        slug="xin_chao",
        label_vi="Xin chào",
        source_video_id="vid_test_01",
        window_data=win,
        quality_score=0.92,
        num_keyframes=12,
    )
    assert motion["poseKey"] == "chao_ban"
    assert motion["slug"] == "xin_chao"
    assert motion["twoHanded"] is False
    assert len(motion["keyframes"]) == 12
    assert motion["keyframes"][0]["t"] == 0.0
    assert motion["keyframes"][-1]["t"] == 1.0
    for kf in motion["keyframes"]:
        assert kf["leftArm"] is None
        ra = kf["rightArm"]
        assert abs(math.sqrt(sum(v * v for v in ra["shoulderQ"])) - 1.0) < 1e-2
        assert abs(math.sqrt(sum(v * v for v in ra["elbowQ"])) - 1.0) < 1e-2
        assert abs(math.sqrt(sum(v * v for v in ra["wristQ"])) - 1.0) < 1e-2
        assert FOREARM_TWIST_MIN <= ra["forearmTwistY"] <= FOREARM_TWIST_MAX
        assert all(0.0 <= c <= 1.0 for c in ra["fingers"])
        assert set(kf["nmm"].keys()) == {
            "browRaise", "browFurrow", "smile", "mouthOpen", "cheekPuff", "headYaw", "headPitch", "headRoll"
        }

    tmpl = compile_lesson_template_entry(
        pose_key="chao_ban",
        slug="xin_chao",
        source_video_id="vid_test_01",
        window_data=win,
        resample_len=20,
    )
    assert tmpl["poseKey"] == "chao_ban"
    assert tmpl["isDynamic"] is True
    assert tmpl["motionEnergy"] > 0.35
    assert len(tmpl["trajectory"]) == 20
    assert all(len(row) == 11 and all(math.isfinite(v) for v in row) for row in tmpl["trajectory"])
    assert abs(math.sqrt(sum(v * v for v in tmpl["targetPalmNormal"])) - 1.0) < 1e-2
    assert tmpl["targetPalmNormal"][2] > 0.8


def test_parse_corpus_lessons_mapping_covers_139_lessons():
    js_path = Path("src/data/curriculum/vslCorpusLessons.js")
    lessons = parse_corpus_lessons_mapping(js_path)
    assert len(lessons) == 139
    assert all(l["slug"] and l["poseKey"] and l["windowId"].startswith("W") for l in lessons)
