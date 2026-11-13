"""
Trích xuất đặc trưng hình học bàn tay 21 điểm (Finger distances, angles, kinetic energy)
"""

import math

def extract_hand_features(landmarks):
    """
    Trích xuất vector đặc trưng hình học từ 21 điểm landmarks MediaPipe
    """
    if not landmarks or len(landmarks) < 21:
        return []

    wrist = landmarks[0]
    features = []

    # Khoảng cách từ cổ tay tới 5 đầu ngón tay
    fingertip_indices = [4, 8, 12, 16, 20]
    for idx in fingertip_indices:
        tip = landmarks[idx]
        dist = math.hypot(tip['x'] - wrist['x'], tip['y'] - wrist['y'])
        features.append(round(dist, 4))

    return features
