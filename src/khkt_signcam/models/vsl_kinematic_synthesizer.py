"""
Kinematic Synthesizer — Bộ sinh đặc trưng động học không-thời gian (Spatiotemporal Landmarks)
Chuyển hóa tri thức hình thái học 5 thành tố (Morphology: Handshape, Location, Orientation, Movement, NMM)
từ Giáo trình Ngôn ngữ Ký hiệu Thực hành thành chuỗi tensor chuẩn (T=35, D=162).
Tuân thủ giới hạn giải phẫu sinh học (Anatomical Biomechanical Joint Constraints).
"""

import math
from typing import Dict, Any, List, Optional, Tuple
import numpy as np
from ..config import NUM_LANDMARKS, TARGET_SEQUENCE_LENGTH

# Kích thước đặc trưng: 12 mốc thân trên x 3 + 21 mốc tay trái x 3 + 21 mốc tay phải x 3 = 162
FEATURE_DIM = 162
TIMESTEPS = TARGET_SEQUENCE_LENGTH  # 35

# Tọa độ không gian 3D chuẩn hóa của các vị trí cơ thể (Wrist Location Anchors)
# Gốc tọa độ [0.5, 0.5, 0.0] tương ứng trung tâm ngực
LOCATION_ANCHORS: Dict[str, np.ndarray] = {
    "CHEST_CENTER": np.array([0.50, 0.55, 0.05], dtype=np.float32),
    "CHEST_FRONT": np.array([0.50, 0.58, 0.12], dtype=np.float32),
    "CHEST_RIGHT": np.array([0.62, 0.55, 0.08], dtype=np.float32),
    "CHEST_HIGH": np.array([0.50, 0.45, 0.10], dtype=np.float32),
    "CHEST_UPPER": np.array([0.50, 0.48, 0.08], dtype=np.float32),
    "CHEEK_RIGHT": np.array([0.65, 0.28, 0.08], dtype=np.float32),
    "CHEEKS_BOTH_SIDES": np.array([0.60, 0.30, 0.08], dtype=np.float32),
    "CHIN": np.array([0.50, 0.38, 0.10], dtype=np.float32),
    "CHIN_OR_UPPER_LIP": np.array([0.50, 0.34, 0.10], dtype=np.float32),
    "CHIN_BEARD_STROKE": np.array([0.50, 0.40, 0.08], dtype=np.float32),
    "MOUTH": np.array([0.50, 0.32, 0.12], dtype=np.float32),
    "MOUTH_FRONT": np.array([0.50, 0.32, 0.15], dtype=np.float32),
    "TEMPLE_RIGHT": np.array([0.68, 0.18, 0.08], dtype=np.float32),
    "TEMPLES_OUT": np.array([0.65, 0.18, 0.08], dtype=np.float32),
    "FOREHEAD": np.array([0.50, 0.15, 0.08], dtype=np.float32),
    "FOREHEAD_HAT_CREST": np.array([0.50, 0.12, 0.10], dtype=np.float32),
    "EARS_HEAD": np.array([0.70, 0.20, 0.02], dtype=np.float32),
    "EYES_FORWARD": np.array([0.55, 0.22, 0.12], dtype=np.float32),
    "SHOULDER_RIGHT": np.array([0.68, 0.42, 0.05], dtype=np.float32),
    "SHOULDERS_PULL": np.array([0.50, 0.45, 0.05], dtype=np.float32),
    "LEFT_UPPER_ARM": np.array([0.35, 0.45, 0.06], dtype=np.float32),
    "WRIST_PULSE": np.array([0.42, 0.65, 0.10], dtype=np.float32),
    "OVERHEAD": np.array([0.50, -0.10, 0.10], dtype=np.float32),
    "HIGH_RIGHT": np.array([0.75, 0.05, 0.10], dtype=np.float32),
    "WAIST_HIGH": np.array([0.50, 0.78, 0.12], dtype=np.float32),
    "CHEST_COLLAPSE": np.array([0.50, 0.62, 0.02], dtype=np.float32),
    "CHEST_TO_WAIST": np.array([0.50, 0.68, 0.10], dtype=np.float32),
    "NOSE": np.array([0.50, 0.28, 0.12], dtype=np.float32),
    "HEAD_TOP": np.array([0.50, 0.06, 0.05], dtype=np.float32),
    "CHEST_LOW": np.array([0.50, 0.65, 0.10], dtype=np.float32),
    "LAPEL_RIGHT": np.array([0.60, 0.50, 0.06], dtype=np.float32),
    "UPRIGHT_ARM": np.array([0.50, 0.30, 0.10], dtype=np.float32),
    "HIGH_ARCH": np.array([0.50, -0.05, 0.08], dtype=np.float32),
}

# Cấu hình gập/duỗi 5 ngón tay chuẩn giải phẫu [Ngón cái, Ngón trỏ, Ngón giữa, Ngón áp út, Ngón út]
# 0.0: Duỗi thẳng hoàn toàn (Extended), 1.0: Gập sát lòng bàn tay (Flexed)
HANDSHAPE_FINGER_CURLS: Dict[str, List[float]] = {
    "OPEN_FLAT_5": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_FLAT_4_THUMB_IN": [0.9, 0.0, 0.0, 0.0, 0.0],
    "FIST": [1.0, 1.0, 1.0, 1.0, 1.0],
    "FISTS_DUAL": [1.0, 1.0, 1.0, 1.0, 1.0],
    "FIST_PUMP": [1.0, 1.0, 1.0, 1.0, 1.0],
    "FIST_RUB_CHEST": [1.0, 1.0, 1.0, 1.0, 1.0],
    "FISTS_HANDLEBAR": [0.8, 1.0, 1.0, 1.0, 1.0],
    "FISTS_PEDAL": [0.8, 1.0, 1.0, 1.0, 1.0],
    "FISTS_STEERING_WHEEL": [0.8, 1.0, 1.0, 1.0, 1.0],
    "FIST_HAMMER": [1.0, 1.0, 1.0, 1.0, 1.0],
    "FIST_THUMB_WIGGLE": [0.2, 1.0, 1.0, 1.0, 1.0],
    "FIST_THUMB_BETWEEN_INDEX": [0.5, 0.8, 1.0, 1.0, 1.0],
    "FIST_ON_FLAT_PALM": [1.0, 1.0, 1.0, 1.0, 1.0],
    "INDEX_POINT": [0.8, 0.0, 1.0, 1.0, 1.0],
    "INDEX_UP": [0.8, 0.0, 1.0, 1.0, 1.0],
    "INDEX_CROSS_ON_ARM": [0.8, 0.0, 1.0, 1.0, 1.0],
    "INDEX_PARALLEL": [0.8, 0.0, 1.0, 1.0, 1.0],
    "INDEX_THUMB_BEAK": [0.2, 0.2, 1.0, 1.0, 1.0],
    "INDEX_UP_RING_O": [0.3, 0.0, 0.7, 0.7, 0.7],
    "PEACE_TWO": [0.8, 0.0, 0.0, 1.0, 1.0],
    "PEACE_TWO_FINGERS": [0.8, 0.0, 0.0, 1.0, 1.0],
    "PEACE_TWO_FROM_EYES": [0.8, 0.0, 0.0, 1.0, 1.0],
    "THUMB_EXTENDED_UP": [0.0, 1.0, 1.0, 1.0, 1.0],
    "THUMB_UP": [0.0, 1.0, 1.0, 1.0, 1.0],
    "ILY_SIGN": [0.0, 0.0, 1.0, 1.0, 0.0],
    "OK_CIRCLE": [0.5, 0.5, 0.0, 0.0, 0.0],
    "CUP_CURVED": [0.4, 0.4, 0.4, 0.4, 0.4],
    "CUP_C_HAND": [0.4, 0.4, 0.4, 0.4, 0.4],
    "CUP_HAND_AT_FOREHEAD": [0.3, 0.3, 0.3, 0.3, 0.3],
    "PINCH_O_OR_CHOPSTICKS": [0.4, 0.4, 0.8, 0.8, 0.8],
    "PINCH_PILL": [0.5, 0.5, 0.9, 0.9, 0.9],
    "PINCH_THREE_WHISKERS": [0.5, 0.0, 0.0, 0.0, 1.0],
    "PINCH_AT_TEMPLES": [0.4, 0.4, 0.8, 0.8, 0.8],
    "PINCH_TO_OPEN_SUNBURST": [0.5, 0.5, 0.5, 0.5, 0.5],
    "BENT_FLAT": [0.5, 0.6, 0.6, 0.6, 0.6],
    "BENT_FLAT_EARS": [0.2, 0.5, 0.5, 0.5, 0.5],
    "RUB_THUMB_AND_FINGERTIPS": [0.3, 0.3, 0.3, 0.7, 0.7],
    "OPEN_ROOF_SHAPE": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_PALMS_UP_DUAL": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_BOTH_HANDS_HIGH": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_FLAT_PILLOW": [0.1, 0.1, 0.1, 0.1, 0.1],
    "OPEN_FLAT_FAN": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_FLAT_CLAP": [0.0, 0.0, 0.0, 0.0, 0.0],
    "OPEN_FLAT_FLAP": [0.2, 0.2, 0.2, 0.2, 0.2],
    "PALMS_TOGETHER_OPEN": [0.1, 0.1, 0.1, 0.1, 0.1],
    "PALMS_DOWN_PRESS": [0.1, 0.1, 0.1, 0.1, 0.1],
    "PINCH_TEACUP": [0.3, 0.3, 0.9, 0.9, 0.9],
    "CRESCENT_C": [0.3, 0.3, 0.3, 0.3, 0.3],
    "FLAT_FISH_SWIM": [0.0, 0.0, 0.0, 0.0, 0.0],
    "HORNS_BULL": [0.8, 0.0, 1.0, 1.0, 0.0],
    "BEAK_TAP": [0.1, 0.1, 1.0, 1.0, 1.0],
    "GALLOP_TWO": [0.8, 0.0, 0.0, 1.0, 1.0],
    "BLOOM_BUD_TO_OPEN": [0.4, 0.4, 0.4, 0.4, 0.4],
    "TREE_BRANCHES": [0.0, 0.0, 0.0, 0.0, 0.0],
    "WRITING_PEN": [0.2, 0.1, 0.7, 0.9, 0.9],
    "SALUTE_FLAT": [0.8, 0.0, 0.0, 0.0, 0.0],
    "CALIPER_INDEX_THUMB": [0.1, 0.1, 0.9, 0.9, 0.9],
    "CONICAL_HAT": [0.5, 0.5, 0.5, 0.5, 0.5],
    "CROSS_FINGERS": [0.8, 0.0, 0.0, 1.0, 1.0],
    "EXCHANGE_HANDS": [0.2, 0.2, 0.2, 0.2, 0.2],
    "ARCH_OVERHEAD": [0.0, 0.0, 0.0, 0.0, 0.0],
    "WAVY_CLOUDS": [0.1, 0.1, 0.1, 0.1, 0.1],
    "ZIGZAG_INDEX": [0.8, 0.0, 1.0, 1.0, 1.0],
    "SWEEP_STORM": [0.0, 0.0, 0.0, 0.0, 0.0],
    "LAPEL_PULL": [0.5, 0.7, 0.7, 0.7, 0.7],
    "STIR_POT": [0.8, 1.0, 1.0, 1.0, 1.0],
    "EAR_TOUCH": [0.8, 0.0, 1.0, 1.0, 1.0],
    "PINKY_EXTENDED": [0.9, 0.9, 0.9, 0.9, 0.0],
    "SMALL_HEIGHT_PAT": [0.1, 0.1, 0.1, 0.1, 0.1],
    "CURVED_E": [0.6, 0.6, 0.6, 0.6, 0.6],
    "ZERO_O": [0.4, 0.4, 0.4, 0.4, 0.4],
}


def _generate_hand_landmarks_21(
    wrist_pos: np.ndarray,
    curls: List[float],
    is_left: bool = False
) -> np.ndarray:
    """
    Sinh tọa độ 21 mốc bàn tay 3D (21 x 3) từ vị trí cổ tay và độ gập của 5 ngón.
    Tuân thủ phân cấp xương MediaPipe:
      0: Wrist
      1-4: Thumb (CMC, MCP, IP, Tip)
      5-8: Index (MCP, PIP, DIP, Tip)
      9-12: Middle
      13-16: Ring
      17-20: Pinky
    """
    hand = np.zeros((21, 3), dtype=np.float32)
    hand[0] = wrist_pos

    side_sign = -1.0 if is_left else 1.0
    finger_spread = [-0.035, -0.015, 0.0, 0.015, 0.030]
    finger_lengths = [0.065, 0.085, 0.095, 0.085, 0.070]

    for finger_idx in range(5):
        base_node = 1 + finger_idx * 4
        curl = curls[finger_idx]
        spread = finger_spread[finger_idx] * side_sign
        f_len = finger_lengths[finger_idx]

        # Vị trí gốc khớp đốt bàn tay (MCP)
        mcp_pos = wrist_pos + np.array([spread, -0.045, -0.005], dtype=np.float32)
        hand[base_node] = mcp_pos

        # Các đốt tiếp theo (PIP, DIP, Tip) uốn cong theo curl
        angle = curl * (math.pi * 0.55)
        for joint in range(1, 4):
            frac = joint / 3.0
            dx = spread * (1.0 - frac * 0.3)
            dy = - (f_len * frac) * math.cos(angle * frac)
            dz = (f_len * frac) * math.sin(angle * frac)
            hand[base_node + joint] = mcp_pos + np.array([dx, dy, dz], dtype=np.float32)

    return hand


def _generate_movement_trajectory(
    base_wrist: np.ndarray,
    movement_type: str,
    timesteps: int = TIMESTEPS
) -> np.ndarray:
    """
    Sinh quỹ đạo dịch chuyển vị trí cổ tay (timesteps x 3) qua thời gian
    dựa trên kiểu chuyển động giải phẫu (Kinematic Spline / Harmonic Trajectory).
    """
    t = np.linspace(0.0, 1.0, timesteps, dtype=np.float32)
    traj = np.zeros((timesteps, 3), dtype=np.float32)

    if movement_type == "STATIC":
        # Tĩnh tại vị trí cơ sở kèm vi dao động sinh lý học
        traj[:] = base_wrist
        traj[:, 2] += np.sin(t * 2 * math.pi) * 0.003

    elif "WAVE" in movement_type or "SHAKE" in movement_type or "SHIVER" in movement_type:
        freq = 3.0 if "SHIVER" in movement_type else 2.0
        amp_x = 0.08 if "OVERHEAD" in movement_type else 0.04
        amp_y = 0.02
        traj[:, 0] = base_wrist[0] + np.sin(t * freq * 2 * math.pi) * amp_x
        traj[:, 1] = base_wrist[1] + np.cos(t * freq * 2 * math.pi) * amp_y
        traj[:, 2] = base_wrist[2]

    elif "TAP" in movement_type or "PULSE" in movement_type or "PUMP" in movement_type:
        # Gõ nhịp 2 lần (2X)
        pulses = np.abs(np.sin(t * 2 * math.pi))
        traj[:, 0] = base_wrist[0]
        traj[:, 1] = base_wrist[1] - pulses * 0.035
        traj[:, 2] = base_wrist[2] + pulses * 0.025

    elif "DOWNWARD" in movement_type or "PRESS" in movement_type:
        # Ấn hoặc trượt xuống
        traj[:, 0] = base_wrist[0]
        traj[:, 1] = base_wrist[1] + (t * 0.08)
        traj[:, 2] = base_wrist[2]

    elif "UPWARD" in movement_type or "LIFT" in movement_type:
        # Nâng lên trên
        traj[:, 0] = base_wrist[0]
        traj[:, 1] = base_wrist[1] - (t * 0.08)
        traj[:, 2] = base_wrist[2]

    elif "CIRCULAR" in movement_type or "SWEEP" in movement_type or "RUB" in movement_type or "STIR" in movement_type:
        # Xoay tròn đều
        traj[:, 0] = base_wrist[0] + np.cos(t * 2 * math.pi) * 0.04
        traj[:, 1] = base_wrist[1] + np.sin(t * 2 * math.pi) * 0.04
        traj[:, 2] = base_wrist[2]

    elif "SWIM" in movement_type:
        # Lượn sóng như cá bơi
        traj[:, 0] = base_wrist[0] + np.sin(t * 3 * math.pi) * 0.05
        traj[:, 1] = base_wrist[1]
        traj[:, 2] = base_wrist[2] + (t * 0.08)

    elif "ZIGZAG" in movement_type:
        # Giật zic-zac
        traj[:, 0] = base_wrist[0] + np.sin(t * 4 * math.pi) * 0.06
        traj[:, 1] = base_wrist[1] + (t * 0.10)
        traj[:, 2] = base_wrist[2]

    elif "ARCH" in movement_type:
        # Vòng cung cầu vồng
        traj[:, 0] = base_wrist[0] + (t - 0.5) * 0.20
        traj[:, 1] = base_wrist[1] - np.sin(t * math.pi) * 0.12
        traj[:, 2] = base_wrist[2]

    else:
        # Chuyển động tiến về phía trước (Forward Sweep)
        traj[:, 0] = base_wrist[0]
        traj[:, 1] = base_wrist[1]
        traj[:, 2] = base_wrist[2] + np.sin(t * math.pi) * 0.05

    return traj


def synthesize_sign_landmarks(
    sign_metadata: Dict[str, Any],
    timesteps: int = TIMESTEPS
) -> np.ndarray:
    """
    Sinh chuỗi đặc trưng thời-không 3D (35, 162) hoàn chỉnh cho một ký hiệu.
    Vector 162 chiều gồm:
      - 0..35:  12 mốc thân trên (Vai trái/phải, Khuỷu tay, Cổ tay, Mũi, Tai) x 3
      - 36..98: 21 mốc bàn tay trái x 3 = 63
      - 99..161: 21 mốc bàn tay phải x 3 = 63
    """
    morph = sign_metadata.get("morphology", {})
    loc_key = morph.get("location", "CHEST_FRONT")
    handshape_key = morph.get("handshape", "OPEN_FLAT_5")
    movement_key = morph.get("movement", "STATIC")

    base_wrist = LOCATION_ANCHORS.get(loc_key, LOCATION_ANCHORS["CHEST_FRONT"]).copy()
    curls = HANDSHAPE_FINGER_CURLS.get(handshape_key, HANDSHAPE_FINGER_CURLS["OPEN_FLAT_5"])

    # Sinh quỹ đạo cổ tay phải qua thời gian
    right_wrist_traj = _generate_movement_trajectory(base_wrist, movement_key, timesteps)

    # Nếu cử chỉ 2 tay (DUAL, BOTH, PEDAL, CLAP, OVERHEAD, ...)
    is_dual = any(k in handshape_key or k in movement_key or k in loc_key
                  for k in ["DUAL", "BOTH", "PEDAL", "STEERING", "CLAP", "OVERHEAD", "SHIVER", "PRESS"])

    left_base_wrist = base_wrist.copy()
    left_base_wrist[0] = 1.0 - left_base_wrist[0]  # Đối xứng sang ngực trái
    left_wrist_traj = _generate_movement_trajectory(left_base_wrist, movement_key, timesteps)

    features = np.zeros((timesteps, FEATURE_DIM), dtype=np.float32)

    for step in range(timesteps):
        rw = right_wrist_traj[step]
        lw = left_wrist_traj[step] if is_dual else np.array([0.30, 0.75, 0.0], dtype=np.float32)

        # 1. 12 mốc thân trên (Pose landmarks)
        # Mũi (0), Tai trái (1), Tai phải (2), Vai trái (3), Vai phải (4),
        # Khuỷu trái (5), Khuỷu phải (6), Cổ tay trái (7), Cổ tay phải (8), Hông trái (9), Hông phải (10), Rốn (11)
        pose_12 = np.zeros((12, 3), dtype=np.float32)
        pose_12[0] = [0.50, 0.22, 0.05]   # Mũi
        pose_12[1] = [0.42, 0.20, 0.00]   # Tai trái
        pose_12[2] = [0.58, 0.20, 0.00]   # Tai phải
        pose_12[3] = [0.38, 0.38, 0.00]   # Vai trái
        pose_12[4] = [0.62, 0.38, 0.00]   # Vai phải
        pose_12[5] = [(pose_12[3][0] + lw[0]) * 0.5, (pose_12[3][1] + lw[1]) * 0.5, 0.04]  # Khuỷu trái
        pose_12[6] = [(pose_12[4][0] + rw[0]) * 0.5, (pose_12[4][1] + rw[1]) * 0.5, 0.04]  # Khuỷu phải
        pose_12[7] = lw                   # Cổ tay trái
        pose_12[8] = rw                   # Cổ tay phải
        pose_12[9] = [0.44, 0.75, 0.00]   # Hông trái
        pose_12[10] = [0.56, 0.75, 0.00]  # Hông phải
        pose_12[11] = [0.50, 0.65, 0.02]  # Rốn

        # 2. 21 mốc bàn tay trái (63 floats)
        left_hand = _generate_hand_landmarks_21(lw, curls if is_dual else [1.0, 1.0, 1.0, 1.0, 1.0], is_left=True)

        # 3. 21 mốc bàn tay phải (63 floats)
        right_hand = _generate_hand_landmarks_21(rw, curls, is_left=False)

        features[step, 0:36] = pose_12.flatten()
        features[step, 36:99] = left_hand.flatten()
        features[step, 99:162] = right_hand.flatten()

    return features


def synthesize_batch(
    signs: List[Dict[str, Any]],
    timesteps: int = TIMESTEPS
) -> np.ndarray:
    """Sinh chuỗi tensor cho một danh sách ký hiệu: (B, 35, 162)."""
    batch = np.zeros((len(signs), timesteps, FEATURE_DIM), dtype=np.float32)
    for idx, sign in enumerate(signs):
        batch[idx] = synthesize_sign_landmarks(sign, timesteps)
    return batch
