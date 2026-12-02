"""
Unit test kiểm thử Non-Manual Markers (NMM) Engine
"""

import pytest
from src.khkt_signcam.models.vsl_nmm_engine import analyze_facial_blendshapes


def test_nmm_eyebrow_raise_yes_no_question():
    blendshapes = {
        "browOuterUpLeft": 0.65,
        "browOuterUpRight": 0.60,
        "browInnerUp": 0.55,
        "browDownLeft": 0.05,
        "browDownRight": 0.05
    }
    res = analyze_facial_blendshapes(blendshapes)
    assert res["question_type"] == "YES_NO_QUESTION"
    assert res["is_grammatical_marker_active"] is True


def test_nmm_eyebrow_furrow_wh_question():
    blendshapes = {
        "browOuterUpLeft": 0.05,
        "browOuterUpRight": 0.05,
        "browInnerUp": 0.10,
        "browDownLeft": 0.60,
        "browDownRight": 0.58
    }
    res = analyze_facial_blendshapes(blendshapes)
    assert res["question_type"] == "WH_QUESTION"
    assert res["is_grammatical_marker_active"] is True


def test_nmm_head_shake_negation():
    blendshapes = {"mouthSmileLeft": 0.0, "mouthSmileRight": 0.0}
    head_euler = {"yaw": -22.0}  # Lắc đầu sang trái
    res = analyze_facial_blendshapes(blendshapes, head_euler)
    assert res["polarity"] == "NEGATION"
    assert res["is_grammatical_marker_active"] is True


def test_nmm_neutral():
    blendshapes = {
        "browOuterUpLeft": 0.10,
        "browOuterUpRight": 0.10,
        "browDownLeft": 0.10,
        "browDownRight": 0.10,
        "mouthSmileLeft": 0.10,
        "mouthSmileRight": 0.10
    }
    res = analyze_facial_blendshapes(blendshapes)
    assert res["question_type"] == "NONE"
    assert res["polarity"] == "NEUTRAL"
    assert res["is_grammatical_marker_active"] is False


def test_nmm_resilient_to_missing_keys():
    # Không ném ngoại lệ khi truyền dict rỗng hoặc None
    res1 = analyze_facial_blendshapes({})
    assert res1["question_type"] == "NONE"

    res2 = analyze_facial_blendshapes(None, None)
    assert res2["polarity"] == "NEUTRAL"
