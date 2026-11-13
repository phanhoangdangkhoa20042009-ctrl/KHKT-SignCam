"""
Thuật toán tính điểm ưu tiên bám người chính PrimarySignerTracker và Pose Wrist-Face Affinity
Giải quyết triệt để trường hợp 2 người đứng sát nhau có cùng chiều cao & cự ly camera.
"""

import math

def compute_signer_score(stats, points, expected_side, prev_anchor=None, pose_context=None,
                         w_center=0.45, w_area=0.35, w_temporal=0.20):
    # 1. Điểm cự ly gần tâm
    dist_center = math.hypot(stats['cx'] - 0.5, stats['cy'] - 0.5)
    center_score = max(0.0, 1.0 - dist_center * 1.8)

    # 2. Điểm diện tích (gần ống kính thì tay to hơn người hậu cảnh)
    area_score = min(1.0, stats['area'] / 0.06)

    # 3. Điểm bám dính thời gian
    temporal_score = 0.5
    if prev_anchor:
        dist_prev = math.hypot(stats['cx'] - prev_anchor['x'], stats['cy'] - prev_anchor['y'])
        temporal_score = max(0.0, 1.0 - dist_prev * 2.5)

    base_score = center_score * w_center + area_score * w_area + temporal_score * w_temporal

    # 4. Liên kết Pose cổ tay & Mũi trung tâm
    if pose_context and points and len(points) > 0:
        hand_wrist = points[0]
        target_wrist = pose_context['left_wrist'] if expected_side == 'Left' else pose_context['right_wrist']
        if target_wrist:
            wrist_dist = math.hypot(hand_wrist['x'] - target_wrist['x'], hand_wrist['y'] - target_wrist['y'])
            pose_affinity = max(0.0, 1.0 - wrist_dist / 0.15)
            if pose_affinity > 0.5:
                return min(1.0, base_score * 0.65 + pose_affinity * 0.35 + 0.10)
            else:
                return base_score * 0.40

    return base_score
