"""
Dự đoán cử chỉ ký hiệu từ chuỗi landmarks
"""

from ..features.dtw_clustering import sakoe_chiba_distance

def predict_gesture(sequence_features, templates):
    best_match = None
    min_dist = float('inf')

    for name, template_seq in templates.items():
        dist = sakoe_chiba_distance(sequence_features, template_seq)
        if dist < min_dist:
            min_dist = dist
            best_match = name

    confidence = max(0.0, 1.0 - min_dist / 10.0)
    return {
        "gesture": best_match,
        "confidence": round(confidence, 3),
        "distance": round(min_dist, 3)
    }
