"""
KHKT SignCam Modular VSL Data, Geometry, Audit, Training & Robot Pipeline.

Shared constants and data contract paths aligned across:
- s01_ingest: Polite ingest & verify-before-delete contracts
- s02_geometry: 3D torso-normalized hand/arm geometry, 15 finger flexion angles,
  palm normal, wrist RPY + quaternion, static pose-only flags, left-hand mirror,
  and OV5647 POV 35/45/55 deg projections
- s03_sub_align: Subtitle [start_sec, end_sec] + hand motion energy alignment
- s04_query_audit: Adversarial Query Verification Engine (Q1..Q4) & dataset merge
"""

from __future__ import annotations

from pathlib import Path

PIPELINE_VERSION = "2.0.0-verified-geometry"

TIME_STEPS = 35
OBSERVER_DIM = 162
POV_DIM = 162
NMM_DIM = 16
HAND_GEOM_DIM = 39
INTER_HAND_GEOM_DIM = 6
KINEMATICS_FLAG_DIM = 8
GEOMETRY_DIM = HAND_GEOM_DIM * 2 + INTER_HAND_GEOM_DIM + KINEMATICS_FLAG_DIM  # 92
STATIC_POSE_DIM = HAND_GEOM_DIM * 2 + INTER_HAND_GEOM_DIM  # 84

OV5647_POV_PITCHES_DEG = (35.0, 45.0, 55.0)
OV5647_CANONICAL_PITCH_DEG = 45.0

PIPELINE_DATA_ROOT = Path("data/pipeline")
SHARDS_DIR = PIPELINE_DATA_ROOT / "shards"
VERIFIED_DIR = PIPELINE_DATA_ROOT / "verified"
QUARANTINE_DIR = PIPELINE_DATA_ROOT / "quarantine"
REPORTS_DIR = PIPELINE_DATA_ROOT / "reports"
EXPERIMENTS_DIR = PIPELINE_DATA_ROOT / "experiments"

VERIFIED_TRAIN_NPZ = VERIFIED_DIR / "verified_train.npz"
VERIFIED_VAL_NPZ = VERIFIED_DIR / "verified_val.npz"
VERIFIED_TEST_NPZ = VERIFIED_DIR / "verified_test.npz"
VERIFIED_GALLERY_NPZ = VERIFIED_DIR / "verified_gallery.npz"
VERIFIED_SHARD_POOL_NPZ = VERIFIED_DIR / "verified_shard_pool.npz"
VERIFIED_METADATA_JSON = VERIFIED_DIR / "verified_metadata.json"
QUERY_AUDIT_REPORT_JSON = REPORTS_DIR / "query_audit_q1_q4.json"

__all__ = [
    "EXPERIMENTS_DIR",
    "GEOMETRY_DIM",
    "HAND_GEOM_DIM",
    "INTER_HAND_GEOM_DIM",
    "KINEMATICS_FLAG_DIM",
    "NMM_DIM",
    "OBSERVER_DIM",
    "OV5647_CANONICAL_PITCH_DEG",
    "OV5647_POV_PITCHES_DEG",
    "PIPELINE_DATA_ROOT",
    "PIPELINE_VERSION",
    "POV_DIM",
    "QUARANTINE_DIR",
    "QUERY_AUDIT_REPORT_JSON",
    "REPORTS_DIR",
    "SHARDS_DIR",
    "STATIC_POSE_DIM",
    "TIME_STEPS",
    "VERIFIED_DIR",
    "VERIFIED_GALLERY_NPZ",
    "VERIFIED_METADATA_JSON",
    "VERIFIED_SHARD_POOL_NPZ",
    "VERIFIED_TEST_NPZ",
    "VERIFIED_TRAIN_NPZ",
    "VERIFIED_VAL_NPZ",
]
