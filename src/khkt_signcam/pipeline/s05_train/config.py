"""Reproducible configuration schema for SignNetGeo training & experiment branches."""

from __future__ import annotations

import hashlib
import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


@dataclass(frozen=True)
class ExperimentConfig:
    """Immutable, JSON-serializable training configuration."""

    experiment_name: str = "signnet_geo_v5"
    # Dataset paths (supports both data/processed/online_vsl_* and data/pipeline/verified/*)
    train_npz: str = "data/processed/online_vsl_train.npz"
    val_npz: str = "data/processed/online_vsl_val.npz"
    test_npz: str = "data/processed/online_vsl_test.npz"
    metadata_json: str = "data/processed/online_vsl_metadata.json"
    extra_train_npz: Optional[str] = "data/processed/web_lecture_extra_train.npz"
    output_dir: str = "data/pipeline/experiments"

    # Architecture
    architecture: str = "signnet_geo_tcn"  # "signnet_geo_tcn" | "signnet_geo_bigru"
    input_dim: int = 162
    seq_len: int = 35
    hidden_dim: int = 96
    dropout: float = 0.25
    cosine_scale_init: float = 12.0
    canonicalize_single_left: bool = True

    # Training
    epochs: int = 110
    batch_size: int = 32
    repeats_per_epoch: int = 10
    lr: float = 1.5e-3
    weight_decay: float = 2e-2
    label_smoothing: float = 0.10
    seed: int = 42

    # Multi-task loss weights
    lambda_dynamic: float = 0.35
    lambda_static: float = 0.35
    lambda_view_consistency: float = 0.25
    hard_negative_gamma: float = 1.0  # >0 enables focal-style upweighting of hard samples

    # Dual-view & invariance augmentations
    pov_prob: float = 0.45
    static_hold_prob: float = 0.18
    left_mirror_prob: float = 0.30
    scale_aug_range: Tuple[float, float] = (0.55, 1.85)
    noise_std_range: Tuple[float, float] = (0.015, 0.09)
    fps_drop_prob: float = 0.45
    pitch_range: Tuple[float, float] = (30.0, 65.0)
    pov_pool_per_sample: int = 12

    # Export & evaluation
    max_abs_tol: float = 1e-3
    min_int8_cosine: float = 0.999
    max_int8_size_mb: float = 3.0
    max_cpu_latency_ms: float = 14.5
    notes: str = ""
    tags: Tuple[str, ...] = field(default_factory=tuple)

    def to_dict(self) -> Dict[str, Any]:
        data = asdict(self)
        data["scale_aug_range"] = list(self.scale_aug_range)
        data["noise_std_range"] = list(self.noise_std_range)
        data["pitch_range"] = list(self.pitch_range)
        data["tags"] = list(self.tags)
        return data

    def config_hash(self) -> str:
        canonical = json.dumps(self.to_dict(), sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:12]

    def save_json(self, path: Path) -> Path:
        out = Path(path)
        out.parent.mkdir(parents=True, exist_ok=True)
        payload = self.to_dict()
        payload["config_hash"] = self.config_hash()
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        return out

    @classmethod
    def from_dict(cls, raw: Dict[str, Any]) -> "ExperimentConfig":
        cleaned = dict(raw)
        cleaned.pop("config_hash", None)
        for pair_key in ("scale_aug_range", "noise_std_range", "pitch_range"):
            if pair_key in cleaned and isinstance(cleaned[pair_key], list):
                cleaned[pair_key] = (float(cleaned[pair_key][0]), float(cleaned[pair_key][1]))
        if "tags" in cleaned and isinstance(cleaned["tags"], list):
            cleaned["tags"] = tuple(str(t) for t in cleaned["tags"])
        valid_fields = {f.name for f in cls.__dataclass_fields__.values()}
        filtered = {k: v for k, v in cleaned.items() if k in valid_fields}
        return cls(**filtered)

    @classmethod
    def load_json(cls, path: Path) -> "ExperimentConfig":
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        return cls.from_dict(data)
