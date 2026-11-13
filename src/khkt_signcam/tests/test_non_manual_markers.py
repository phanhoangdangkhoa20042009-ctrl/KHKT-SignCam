"""
Tests for Non-Manual Markers (NMM) Machine Learning Training Pipeline
"""

import json
from pathlib import Path
import numpy as np
import pytest
from src.khkt_signcam.models.train_non_manual_markers import (
    generate_synthetic_nmm_dataset,
    train_and_evaluate_nmm_model,
    export_nmm_model_to_javascript,
    NMM_CLASSES,
    NMM_FEATURE_NAMES
)

def test_nmm_dataset_generation():
    samples_per_class = 50
    X, y = generate_synthetic_nmm_dataset(samples_per_class=samples_per_class, random_seed=123)
    
    expected_total = len(NMM_CLASSES) * samples_per_class
    assert X.shape == (expected_total, len(NMM_FEATURE_NAMES))
    assert len(y) == expected_total
    assert np.all(np.isfinite(X))
    assert set(np.unique(y)) == set(range(len(NMM_CLASSES)))

def test_nmm_training_pipeline_and_export(tmp_path):
    model_payload = train_and_evaluate_nmm_model()
    
    assert model_payload["total_samples"] == 1200
    assert model_payload["train_samples"] == 840
    assert model_payload["test_samples"] == 360
    assert model_payload["test_accuracy"] >= 0.95
    assert len(model_payload["classes"]) == len(NMM_CLASSES)
    assert len(model_payload["feature_names"]) == len(NMM_FEATURE_NAMES)
    
    # Check JS file exists
    js_path = Path("src/recognition/features/nonManualGrammarModel.js")
    assert js_path.exists()
    content = js_path.read_text(encoding="utf-8")
    assert "export function predictNonManualMarker" in content
    assert "export const NMM_TARGET_CLASSES" in content
